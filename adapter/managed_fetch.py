"""ManagedFetchClient: a finished page from a rendering service, whatever that service calls its options.

A Mapping says how the service wants to hear each thing (url, render_js, premium_proxy, session_id, headers).
There is one ready for ZenRows, ScrapingBee and Cloudflare Browser Rendering, and a plain one for others, which can
be changed with a few words of JSON. Options for getting past robot checks aren't mapped.

With use_vpn a page is only asked for if the service can use an address other than its own servers' (premium_proxy)
and the call itself goes through the gateway. If either can't be done it raises NoPage: never another way.
"""
import asyncio
import hashlib
import json
import random
import re
import time
from dataclasses import dataclass, field, replace
from urllib.parse import quote, urljoin, urlsplit

from curl_cffi.requests.exceptions import ConnectTimeout, RequestException, Timeout

# What a robot check gave to one browser. It's no use to another, and isn't passed around.
CHECKS = re.compile(r"^(cf_clearance|__cf_bm|_cfuvid|cf_chl_.*|datadome|_abck|bm_.*|ak_bmsc|_px.*|reese84|incap_ses_.*|visid_incap_.*|aws-waf-token)$", re.I)


class NoPage(Exception):
    """status: what to answer. again: the next tier may do better."""

    def __init__(self, status, text, again=False):
        super().__init__(text)
        self.status, self.again = status, again


@dataclass(frozen=True)
class Mapping:
    """The service's own names. An empty one: it has no such option."""
    method: str = "POST"            # GET: options in the address. POST: as JSON
    key: str = ""                   # the option the key goes in; empty: "Authorization: Bearer"
    url: str = "url"
    render_js: str = "render_js"
    premium_proxy: str = ""
    session_id: str = ""
    session_most: int = 0           # it wants a number below this; 0: any text
    custom_headers: str = "headers"  # POST: the option with the headers. GET: the switch that has them passed on
    header_prefix: str = ""         # GET: what the passed on ones start with
    user_agent: str = ""            # an option of its own, instead of among the headers
    reply_prefix: str = ""          # how the site's own headers come back
    more: dict = field(default_factory=dict)


SERVICES = {
    "zenrows": Mapping("GET", key="apikey", render_js="js_render", premium_proxy="premium_proxy", session_id="session_id",
                       session_most=10000, custom_headers="custom_headers", reply_prefix="zr-"),
    "scrapingbee": Mapping("GET", premium_proxy="premium_proxy", session_id="session_id", session_most=10000,
                           custom_headers="forward_headers", header_prefix="Spb-", reply_prefix="spb-"),
    "cloudflare": Mapping(render_js="", custom_headers="setExtraHTTPHeaders", user_agent="userAgent"),
    "plain": Mapping(),
}


def service_for(address):
    host = urlsplit(address).hostname or ""
    return next((name for name in ("zenrows", "scrapingbee") if host.endswith(name + ".com")),
                "cloudflare" if host == "api.cloudflare.com" else "plain")


def without_checks(cookies):
    return "; ".join(p.strip() for p in (cookies or "").split(";") if "=" in p and not CHECKS.match(p.split("=")[0].strip()))


class ManagedFetchClient:
    def __init__(self, address, key, *, service="", mapping=None, more=None, send_cookies=False, direct=None, gateway=None,
                 try_time=30, whole_time=40, tries=3, first_pause=0.8):
        """direct and gateway: the AsyncSessions its calls go through without and with the VPN (gateway None: there is none).
        try_time, whole_time: seconds for one try and for all together. tries: how many at most, for trouble that passes."""
        if not re.match(r"https://|http://(127\.0\.0\.1|localhost)[:/]", address):
            raise ValueError("the service's address has to start with https://: the key never travels unencrypted")
        self.address, self.key, self.send_cookies = address, key, send_cookies
        self.map = replace(SERVICES[service or service_for(address)], **(mapping or {}))
        self.more, self.direct, self.gateway = more or {}, direct, gateway
        self.try_time, self.whole_time, self.tries, self.first_pause = try_time, whole_time, max(1, tries), first_pause

    def why_not(self, use_vpn):
        """Why the VPN can't be kept to, or an empty text."""
        if not use_vpn:
            return ""
        if not self.gateway:
            return "the VPN is on, but there is no gateway to reach the rendering service through"
        return "" if self.map.premium_proxy else "the VPN is on, but this rendering service only opens pages from its own servers"

    def request_for(self, url, *, render_js=True, use_vpn=False, session="", user_agent="", languages="", cookies=""):
        """(method, address, what to give curl_cffi) for one page."""
        m, options, headers = self.map, {**self.map.more, **self.more}, {}
        if user_agent and not m.user_agent:
            headers["User-Agent"] = user_agent
        if languages:
            headers["Accept-Language"] = languages
        cookies = without_checks(cookies) if self.send_cookies else ""
        if cookies:
            headers["Cookie"] = cookies
        for name, value in ((m.url, url), (m.render_js, bool(render_js)), (m.premium_proxy, bool(use_vpn)), (m.user_agent, user_agent)):
            if name and value != "":
                options[name] = value
        if m.session_id and session:
            # VPN and direct never share one, and the service doesn't get to see SP's own id
            digest = hashlib.sha256(f"{session} {'vpn' if use_vpn else 'direct'}".encode()).hexdigest()
            options[m.session_id] = int(digest, 16) % m.session_most if m.session_most else digest[:16]
        own = {"Accept": "text/html, application/json"}
        if m.key:
            options[m.key] = self.key
        else:
            own["Authorization"] = f"Bearer {self.key}"
        if m.method == "GET":
            if m.custom_headers and headers:
                options[m.custom_headers] = True
                own.update({m.header_prefix + k: v for k, v in headers.items()})
            text = lambda v: str(v).lower() if isinstance(v, bool) else v if isinstance(v, str) else json.dumps(v)
            asked = "&".join(f"{quote(k, safe='')}={quote(text(v), safe='')}" for k, v in options.items())
            return "GET", self.address + ("&" if "?" in self.address else "?") + asked, {"headers": own}
        if m.custom_headers and headers:
            options[m.custom_headers] = headers
        return "POST", self.address, {"headers": own, "json": options}

    async def fetch(self, url, *, use_vpn=False, **about):
        """{ html, finalUrl, statusCode, cookies, fresh }, or NoPage."""
        why = self.why_not(use_vpn)
        if why:
            raise NoPage(503, why)
        method, address, rest = self.request_for(url, use_vpn=use_vpn, **about)
        client, end, trouble, reply = self.gateway if use_vpn else self.direct, time.monotonic() + self.whole_time, None, None
        for n in range(self.tries):
            if n:           # 0.8 s, 1.6 s, ... give or take a fifth, so that many at once don't all come back together
                pause = self.first_pause * 2 ** (n - 1) * random.uniform(0.8, 1.2)
                if time.monotonic() + pause + 1 > end:
                    break
                await asyncio.sleep(pause)
            limit = min(self.try_time, end - time.monotonic())
            try:
                reply = await asyncio.wait_for(client.request(method, address, timeout=limit, **rest), limit + 1)
            except (RequestException, asyncio.TimeoutError) as error:       # (its text could have the key in it)
                trouble = NoPage(504, "the rendering service wasn't reached" + (" through the gateway" if use_vpn else ""))
                if isinstance(error, (Timeout, asyncio.TimeoutError)) and not isinstance(error, ConnectTimeout):
                    trouble = NoPage(504, "the rendering service didn't answer in time")
                    break           # it may have done the work and counted it: not asked again
                continue
            if 200 <= reply.status_code < 300:
                break
            trouble = NoPage(429 if reply.status_code == 429 else 502, f"the rendering service answered {reply.status_code}")
            if reply.status_code not in (500, 502, 503, 504):
                raise trouble       # the key, the plan or the page: the same again next time
            reply = None
        if not reply:
            raise trouble
        page = self.read(reply, url)
        page["fresh"] = self.send_cookies and bool(self.map.custom_headers) and bool(without_checks(about.get("cookies")))
        return page

    def read(self, reply, url):
        html, at, status, cookies = reply.text, "", 0, []
        if "json" in reply.headers.get("content-type", ""):
            try:
                said = json.loads(html)
            except ValueError:
                raise NoPage(502, "the rendering service's answer can't be read") from None
            parts = [p for p in (said, *(said.get(k) for k in ("data", "result", "solution"))) if isinstance(p, dict)] if isinstance(said, dict) else []
            first = lambda names, kind: next((p[n] for p in parts for n in names if isinstance(p.get(n), kind)), None)
            html = said if isinstance(said, str) else first(("html", "content", "body", "data", "result", "response"), str) or ""
            at, status = first(("finalUrl", "final_url", "resolved_url", "url"), str) or "", first(("statusCode", "status_code"), int) or 0
            cookies = [self.cookie(c) for c in first(("cookies",), list) or []]
        pre = self.map.reply_prefix
        if pre:
            for name, value in reply.headers.multi_items():
                name = name.lower()
                if name == pre + "set-cookie":
                    cookies.append(value)
                elif name == pre + "cookies":
                    cookies += [c.strip() + "; Path=/" for c in value.split(";") if "=" in c]
                elif name in (pre + "final-url", pre + "resolved-url"):
                    at = value
        if not html.strip():
            raise NoPage(502, "the rendering service sent an empty page")
        at = urljoin(url, at) if at else url
        return {"html": html, "finalUrl": at if urlsplit(at).scheme in ("http", "https") else url, "statusCode": status if 200 <= status <= 599 else 200,
                "cookies": [c for c in cookies if c and not CHECKS.match(c.split("=")[0].strip())]}

    @staticmethod
    def cookie(c):
        if isinstance(c, str):
            return c
        if not isinstance(c, dict) or not c.get("name"):
            return ""
        domain = str(c.get("domain") or "")
        return (f"{c['name']}={c.get('value', '')}; Path={c.get('path') or '/'}" + (f"; Domain={domain[1:]}" if domain.startswith(".") else "")
                + ("; Secure" if c.get("secure") else "") + ("; HttpOnly" if c.get("httpOnly") else ""))
