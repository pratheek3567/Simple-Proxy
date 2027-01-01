"""Internal HTTP adapter for server.js. Optional: server.js uses it only for the sites in ADAPTER_HOSTS.

    pip install -r requirements.txt
    ADAPTER_KEY=<a long random text> python adapter.py

It uses the library's own TLS and HTTP/2 defaults and doesn't pose as a browser. User-Agent, Accept and
Accept-Language are passed on as the person's browser sent them.
Settings: ADAPTER_KEY (required), ADAPTER_HOST, ADAPTER_PORT, ADAPTER_PER_SITE, ADAPTER_CA (extra certificate file),
ADAPTER_MAX_SESSIONS: how many AsyncSessions are kept, 32 if not set (see Pool).
Way out: UPSTREAM_PROXY_URL (http://host:port or socks5://host:port), PROXY_AUTH_USER, PROXY_AUTH_PASS. The same as server.js has,
also PROXY_APPEND_SESSION_ID: true puts the browsing session's id in the user name, false sends the login exactly as it is.
Not set: false for socks5:// and socks5h://. Every browsing session has its own AsyncSessions, whatever it is set to.
Cookies stay in the browser, which sends them with each request, so none are kept here.

Finished pages, for sites that need a browser: /fetch with render_js, or POST /sp-render (for Simple Proxy's "Page
renderer" setting: http://localhost:8765/sp-render, with ADAPTER_KEY as its key). In this order:
  1. everything that isn't asked for that way: AsyncSession, as above.
  2. the browser on this computer (renderer/): RENDER_URL (http://127.0.0.1:8770/sp-render) and RENDER_KEY.
  3. a rendering service: EXTERNAL_FETCH_API_URL and EXTERNAL_FETCH_API_KEY, both needed. Only when it is asked for
     ("external": true, a step in Fix this site), or, with ENABLE_EXTERNAL_FALLBACK=true (usually false), also by
     itself when 2 isn't running or is full. A site that refuses a page is never a reason.
     EXTERNAL_FETCH_API_KIND: zenrows, scrapingbee, cloudflare or plain (usually seen from the address).
     EXTERNAL_FETCH_API_MAP: JSON with the service's own option names, see Mapping in managed_fetch.py.
     EXTERNAL_FETCH_API_BODY: JSON with more options. EXTERNAL_FETCH_TIMEOUT: seconds for everything together (40).
     EXTERNAL_FETCH_SEND_COOKIES=true: it also gets your cookies for that site, so it can open pages as you.
use_vpn is kept to in all three, or there is an error.
"""
import asyncio
import base64
import hmac
import json
import os
import re
from collections import OrderedDict
from urllib.parse import unquote, urlsplit

from aiohttp import web
from curl_cffi import CurlOpt, ffi, lib
from curl_cffi.requests import AsyncSession
from curl_cffi.requests.exceptions import ConnectTimeout, ProxyError, RequestException

from managed_fetch import ManagedFetchClient, NoPage

KEY = os.environ.get("ADAPTER_KEY", "")
HOST = os.environ.get("ADAPTER_HOST", "127.0.0.1")
PORT = int(os.environ.get("ADAPTER_PORT", "8765"))
PER_SITE = int(os.environ.get("ADAPTER_PER_SITE", "32"))
CA = os.environ.get("ADAPTER_CA", "")
MAX_SESSIONS = max(1, int(os.environ.get("ADAPTER_MAX_SESSIONS") or "32"))
# The ciphers, curves and HTTP/2 settings are the library's own. Only the oldest version allowed is set here;
# TLS 1.3 is used wherever the site has it.
TLS_1_2_OR_NEWER = 6
MAX_BODY = 64 * 1024 * 1024
MAX_HEAD = 256 * 1024
# These belong to one connection, or change once the body is unpacked.
HOP = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "proxy-connection",
       "te", "trailer", "transfer-encoding", "upgrade", "content-length", "host"}
# These would tell a site whose request it is. (server.js takes them off too.)
ABOUT_YOU = re.compile(r"^(via|forwarded|x-forwarded(-.*)?|x-real-ip|(x-|true-|x-cluster-|fastly-)client-ip|cf-connecting-ip)$", re.I)


env, yes = os.environ.get, lambda name: os.environ.get(name, "").strip().lower() in ("1", "true", "yes", "on")
RENDER_URL, RENDER_KEY = env("RENDER_URL", ""), env("RENDER_KEY", "")
SERVICE_URL, SERVICE_KEY = env("EXTERNAL_FETCH_API_URL", ""), env("EXTERNAL_FETCH_API_KEY", "")
BY_ITSELF = yes("ENABLE_EXTERNAL_FALLBACK")


def way_out():
    """The proxy everything leaves through: (kind, host, port, user, password), or None."""
    text = (os.environ.get("UPSTREAM_PROXY_URL") or os.environ.get("EGRESS_PROXY") or "").strip()
    if not text:
        return None
    try:
        url = urlsplit(text)
        kind = {"http": "http", "socks5": "socks", "socks5h": "socks"}[url.scheme.lower()]
        port = url.port or (1080 if kind == "socks" else 80)
        if not url.hostname:
            raise ValueError
    except (KeyError, ValueError):
        raise SystemExit("UPSTREAM_PROXY_URL is not an address like socks5://host:port. Not starting without it.") from None
    user = os.environ.get("PROXY_AUTH_USER")
    if user:
        return kind, url.hostname, port, user, os.environ.get("PROXY_AUTH_PASS", "")
    return kind, url.hostname, port, unquote(url.username or ""), unquote(url.password or "")


EXIT = way_out()


def appends_id():
    if not EXIT or not EXIT[3]:
        return False
    said = os.environ.get("PROXY_APPEND_SESSION_ID", "").strip().lower()
    if said:
        return said in ("1", "true", "yes", "on")
    return EXIT[0] == "http" and "{session}" in EXIT[3]


APPEND_ID = appends_id()
EXIT_NAME = f"{EXIT[0]} {EXIT[1]} {EXIT[2]}" + (" each" if APPEND_ID else "") if EXIT else ""


def proxy_address():
    kind, host, port, *_ = EXIT
    return f"{'socks5' if kind == 'socks' else 'http'}://{f'[{host}]' if ':' in host else host}:{port}"


def user_for(user, who):
    if not APPEND_ID:
        return user
    return user.replace("{session}", who) if "{session}" in user else f"{user}-session-{who}"


def pack(value):
    return base64.b64encode(json.dumps(value).encode()).decode()


class Pool:
    """AsyncSessions with their open connections: each browsing session has its own, one for each site it uses.

    MAX_SESSIONS are kept. For a new one, the idle one that was used longest ago makes room. One with a request under way
    is never closed: if all of them have one, there are more for that long, and give_back brings them down again.
    """

    def __init__(self):
        self.sites = OrderedDict()      # key -> [session, requests under way, over], used longest ago first

    def drop(self, most):
        """Takes out idle ones until there are this many, for shut. (No await in here: nobody can start using one meanwhile.)"""
        idle = [k for k, s in self.sites.items() if not s[1]]
        return [self.sites.pop(k)[0] for k in idle[:max(0, len(self.sites) - most)]]

    @staticmethod
    async def shut(sessions):
        for session in sessions:
            await session.close()

    def take(self, url, ip, who, use_vpn):
        """(the site, what to shut before asking it anything)"""
        port = url.port or (443 if url.scheme == "https" else 80)
        key, gone = (url.scheme, url.hostname, port, ip, use_vpn, who), []
        if key not in self.sites:
            gone = self.drop(MAX_SESSIONS - 1)
            options = {
                # The address server.js looked up and checked: no second lookup that could say something else.
                CurlOpt.CONNECT_TO: ffi.gc(
                    lib.curl_slist_append(ffi.NULL, f"::{f'[{ip}]' if ':' in ip else ip}:{port}".encode()), lib.curl_slist_free_all),
                CurlOpt.SSLVERSION: TLS_1_2_OR_NEWER,
                CurlOpt.LOW_SPEED_LIMIT: 1, CurlOpt.LOW_SPEED_TIME: 60,
            }
            proxy = {}
            if use_vpn:                 # else straight there; the two never share a session
                *_, user, password = EXIT
                options[CurlOpt.HTTPPROXYTUNNEL] = 1        # the proxy only passes it on, for http:// sites too
                proxy = {"proxy": proxy_address()}
                if user:
                    proxy["proxy_auth"] = (user_for(user, who), password)
            self.sites[key] = [AsyncSession(
                **proxy,
                max_clients=PER_SITE, curl_options=options, default_headers=False,
                discard_cookies=True,       # cookies belong to whoever asked, never to the pool
                trust_env=False, verify=CA or True, allow_redirects=False, timeout=(10, 3600)), 0, False]
        self.sites.move_to_end(key)
        self.sites[key][1] += 1
        return self.sites[key], gone

    async def give_back(self, site):
        site[1] -= 1
        if site[2] and not site[1]:
            await site[0].close()
        await self.shut(self.drop(MAX_SESSIONS))

    async def forget(self, who):
        """This browsing session is over. What is still loading finishes first."""
        over = [self.sites.pop(k) for k in [k for k in self.sites if k[-1] == who]]
        for site in over:
            site[2] = True
        await self.shut([s[0] for s in over if not s[1]])

    async def close(self, _app=None):
        over = [s[0] for s in self.sites.values()]
        self.sites.clear()
        await self.shut(over)


POOL = web.AppKey("pool", Pool)
PLAIN, SERVICE = web.AppKey("plain", AsyncSession), web.AppKey("service", ManagedFetchClient)


def failed(status, text):
    return web.Response(status=status, headers={"x-adapter-error": pack(text)})


async def forward(request):
    if not hmac.compare_digest(request.headers.get("x-adapter-key", "").encode(), KEY.encode()):
        return failed(403, "wrong key")
    try:
        ask = json.loads(base64.b64decode(request.headers["x-adapter-ask"]))
        url, method, ip = urlsplit(ask["url"]), ask["method"], ask["ip"]
        headers = {k: v for k, v in ask["headers"].items() if k.lower() not in HOP and not ABOUT_YOU.match(k)}
        if url.scheme not in ("http", "https") or not url.hostname or not ip:
            raise ValueError
    except (KeyError, ValueError, TypeError, AttributeError):
        return failed(400, "bad request")
    if ask.get("exit", "") != EXIT_NAME:
        return failed(503, "the adapter and the server have different ways out")
    use_vpn = bool(ask.get("use_vpn"))
    if use_vpn and not EXIT:            # never another way
        return failed(503, "there is no gateway")
    if ask.get("render_js") and method == "GET":
        about = {"cookies": next((v for k, v in headers.items() if k.lower() == "cookie"), ""), "userAgent": next((v for k, v in headers.items() if k.lower() == "user-agent"), "")}
        try:
            page = await finished_page(request.app, {**about, **ask, "use_vpn": use_vpn})
        except NoPage as error:
            return failed(error.status, str(error))
        pairs = [["content-type", "text/html; charset=utf-8"], *(["set-cookie", c] for c in page["cookies"])]
        return web.Response(body=page["html"].encode("utf-8", "replace"), headers={"x-adapter-reply": pack([page["statusCode"], "", pairs]), "x-adapter-url": pack(page["finalUrl"])})
    body = await request.read()
    encodings = next((v for k, v in headers.items() if k.lower() == "accept-encoding"), None)
    headers = {k: v for k, v in headers.items() if k.lower() != "accept-encoding"}

    pool = request.app[POOL]
    (site, gone), reply, out = pool.take(url, ip, str(ask.get("session", "")), use_vpn), None, None
    try:
        await pool.shut(gone)
        reply = await site[0].request(method, ask["url"], headers=headers, data=body or None,
                                      accept_encoding=encodings, stream=True)
        pairs = [[k, v] for k, v in reply.headers.multi_items() if v is not None and k.lower() not in HOP]
        if encodings:                   # curl has unpacked it already
            pairs = [p for p in pairs if p[0].lower() != "content-encoding"]
        out = web.StreamResponse(headers={"x-adapter-reply": pack([reply.status_code, reply.reason or "", pairs])})
        await out.prepare(request)
        async for chunk in reply.aiter_content():
            await out.write(chunk)
        await out.write_eof()
        return out
    except (RequestException, ConnectionError) as error:
        if out is None or not out.prepared:
            # 504: it was the way out that didn't work, not the site.
            no_way = isinstance(error, (ProxyError, ConnectTimeout)) or re.search(r"CONNECT tunnel failed, response 50[234]", str(error))
            return failed(504 if no_way else 502, str(error)[:300])
        if request.transport:           # half of it is out: cut off, so it isn't taken for the whole
            request.transport.abort()
        return out
    finally:
        if reply is not None:
            await reply.aclose()
        await pool.give_back(site)


async def local_page(app, ask):
    if not RENDER_URL:
        raise NoPage(503, "there is no local browser", True)
    want = {k: ask[k] for k in ("url", "session", "use_vpn", "cookies", "userAgent", "languages", "timezone", "waitFor") if k in ask}
    want["wait"] = not (BY_ITSELF and SERVICE in app)           # full: wait only when there is nowhere else to go
    try:
        reply = await app[PLAIN].post(RENDER_URL, json=want, headers={"Authorization": f"Bearer {RENDER_KEY}"}, timeout=(3, 44))
    except RequestException as error:
        raise NoPage(503, "the local browser isn't running", True) from error
    if reply.status_code != 200:
        raise NoPage(reply.status_code if reply.status_code in (429, 502) else 503, "the local browser: " + reply.text[:200], reply.status_code == 429)
    return reply.json()


async def finished_page(app, ask):
    """Tier 2, then 3 if that may be used. A page that itself failed isn't tried again elsewhere."""
    if not ask.get("external"):
        try:
            return {**await local_page(app, ask), "tier": "local"}
        except NoPage as error:
            if not (error.again and BY_ITSELF and SERVICE in app) or app[SERVICE].why_not(ask.get("use_vpn")):
                raise
    if SERVICE not in app:
        raise NoPage(424, "no rendering service is set up")
    try:
        page = await app[SERVICE].fetch(ask["url"], use_vpn=bool(ask.get("use_vpn")), session=str(ask.get("session") or ""), cookies=str(ask.get("cookies") or ""),
                                        user_agent=str(ask.get("userAgent") or ""), languages=str(ask.get("languages") or ""))
    except NoPage as error:             # 424: whoever asked shouldn't try again by itself, that was done here
        raise NoPage(424, str(error)) from error
    return {**page, "tier": "service"}


CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "authorization, content-type",
        "Access-Control-Allow-Private-Network": "true", "Cache-Control": "no-store"}


async def sp_render(request):
    if request.method == "OPTIONS":
        return web.Response(status=204, headers=CORS)
    if not hmac.compare_digest(request.headers.get("Authorization", "").encode(), f"Bearer {KEY}".encode()):
        return web.json_response({"error": "wrong key"}, status=401, headers=CORS)
    try:
        ask = json.loads(await request.text())
        if urlsplit(ask["url"]).scheme not in ("http", "https"):
            raise ValueError
    except (KeyError, ValueError, TypeError, AttributeError):
        return web.json_response({"error": "bad request"}, status=400, headers=CORS)
    try:
        return web.json_response(await finished_page(request.app, ask), headers=CORS)
    except NoPage as error:
        return web.json_response({"error": str(error)}, status=error.status, headers=CORS)


async def clients(app):
    """What the local browser and the service are asked with. The gateway has one of its own."""
    usual = {"default_headers": False, "discard_cookies": True, "trust_env": False, "verify": CA or True, "allow_redirects": False}
    app[PLAIN] = AsyncSession(**usual)
    gateway = None
    if EXIT:
        *_, user, password = EXIT
        gateway = AsyncSession(**usual, proxy=proxy_address(), **({"proxy_auth": (user_for(user, "service"), password)} if user else {}))
    if SERVICE_URL and SERVICE_KEY:
        app[SERVICE] = ManagedFetchClient(
            SERVICE_URL, SERVICE_KEY, service=env("EXTERNAL_FETCH_API_KIND", ""), mapping=json.loads(env("EXTERNAL_FETCH_API_MAP") or "{}"),
            more=json.loads(env("EXTERNAL_FETCH_API_BODY") or "{}"), send_cookies=yes("EXTERNAL_FETCH_SEND_COOKIES"),
            whole_time=float(env("EXTERNAL_FETCH_TIMEOUT") or 40), direct=app[PLAIN], gateway=gateway)
    yield
    await app[PLAIN].close()
    if gateway:
        await gateway.close()


async def forget(request):
    if not hmac.compare_digest(request.headers.get("x-adapter-key", "").encode(), KEY.encode()):
        return failed(403, "wrong key")
    await request.app[POOL].forget(request.headers.get("x-adapter-session", ""))
    return web.Response(status=204)


def make_app():
    app = web.Application(client_max_size=MAX_BODY)
    app[POOL] = Pool()
    app.on_cleanup.append(app[POOL].close)
    app.router.add_post("/fetch", forward)
    app.cleanup_ctx.append(clients)
    app.router.add_route("*", "/sp-render", sp_render)
    app.router.add_post("/forget", forget)
    app.router.add_get("/health", lambda _r: _ok())
    return app


async def _ok():
    return web.Response(text="ok")


if __name__ == "__main__":
    if len(KEY) < 16:
        raise SystemExit("Set ADAPTER_KEY to a random text of at least 16 letters (the same one server.js has).")
    web.run_app(make_app(), host=HOST, port=PORT, max_line_size=MAX_HEAD, max_field_size=MAX_HEAD, print=None)
