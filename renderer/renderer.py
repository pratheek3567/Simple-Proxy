"""Page renderer: opens a page in a real browser and gives back the finished page.

    pip install -r requirements.txt && playwright install chromium
    RENDER_KEY=<a long random text> RENDER_PROXY_PASSWORD=<Simple Proxy's password> python renderer.py

Then in Simple Proxy: Settings, Technical, Page renderer: http://localhost:8770/sp-render and the key.
It is only asked for the sites chosen in Fix this site; everything else goes the usual, much faster way.

All its traffic goes through server.js (RENDER_PROXY), so it leaves by the same UPSTREAM_PROXY_URL as everything
else and private addresses stay blocked. If that isn't running, pages fail: they never go out another way.
Settings: RENDER_KEY (required), RENDER_HOST, RENDER_PORT, RENDER_PROXY, RENDER_PROXY_PASSWORD, MAX_BROWSER_CONTEXTS (2),
CONTEXT_TTL (60 seconds), RENDER_CHANNEL (chrome: use the Chrome that is installed already), RENDER_NO_SANDBOX=1
(for containers that don't allow the browser's own sandbox), RENDER_WAIT_FOR (JSON: what has to be on a site's page
before it counts as finished, as a CSS selector: {"example.com": "#results li"}; a request can also say it: "waitFor").
"""
import asyncio
import hmac
import json
import os
import re
import time
from contextlib import asynccontextmanager
from email.utils import formatdate
from urllib.parse import urlsplit
from zoneinfo import available_timezones

from aiohttp import web
from playwright.async_api import Error as BrowserError, async_playwright

ENV = os.environ.get
KEY = ENV("RENDER_KEY", "")
HOST, PORT = ENV("RENDER_HOST", "127.0.0.1"), int(ENV("RENDER_PORT", "8770"))
PROXY, PROXY_PASSWORD = ENV("RENDER_PROXY", "http://127.0.0.1:3000"), ENV("RENDER_PROXY_PASSWORD", "")
MAX_CONTEXTS = max(1, int(ENV("MAX_BROWSER_CONTEXTS", "2")))
TTL = float(ENV("CONTEXT_TTL", "60"))
MAX_WAITING = 8
DESKTOP = {"width": 1440, "height": 900}
WAIT_FOR = json.loads(ENV("RENDER_WAIT_FOR") or "{}")
FINISH_LIMIT = 15               # seconds, after up to 25 for the page itself; Simple Proxy waits 45
# The person's own browser gets these. (Pictures are loaded: pages change when one fails.)
SKIP = {"media", "font"}
# What a robot check gives to the browser that passed it. That was this one, so these stay here.
CHECKS = re.compile(r"^(cf_clearance|__cf_bm|_cfuvid|cf_chl_.*|datadome|_abck|bm_.*|ak_bmsc|_px.*|reese84|incap_ses_.*|visid_incap_.*|aws-waf-token)$", re.I)

# WebRTC and WebTransport don't go through the proxy. (Runs first in every page and frame.)
NO_WAY_AROUND = """for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'WebTransport']) delete globalThis[k];"""
# Done when nothing in the page has changed, and it has kept its height, for `quiet` ms.
# Two drawn frames: what just came into view has asked for its content by then, and what just arrived is on the page.
FRAMES = "() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))"
FURTHER = """() => {
  const before = scrollY; scrollBy({ top: Math.max(300, innerHeight * 0.8), behavior: 'instant' });
  return scrollY > before;
}"""


def way_through(name):
    """Always server.js. The name tells it which way to go on: vpn-<session>, direct-<session>, or its usual way."""
    # (localhost too: without the bypass text the browser would go there itself)
    return {"server": PROXY, "bypass": "<-loopback>", "username": name, "password": PROXY_PASSWORD or "none"}


class Busy(Exception):
    pass


class Browser:
    """One browser with a few contexts. A context belongs to one browsing session and is never handed to another."""

    def __init__(self):
        self.driver = self.browser = None
        self.starting = asyncio.Lock()
        self.kept = {}                          # who -> [context, last used]; not in use now
        self.open = self.waiting = 0
        self.change = asyncio.Condition()
        self.used = time.monotonic()

    async def ready(self):
        async with self.starting:
            if self.browser and self.browser.is_connected():
                return self.browser
            self.kept.clear()
            self.driver = self.driver or await async_playwright().start()
            self.browser = await self.driver.chromium.launch(
                channel=ENV("RENDER_CHANNEL") or None, chromium_sandbox=ENV("RENDER_NO_SANDBOX") != "1",
                proxy=way_through("render"),
                args=["--disable-dev-shm-usage", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"])
            return self.browser

    @asynccontextmanager
    async def context(self, who, options, wait=True):
        if not wait and who not in self.kept and self.open >= MAX_CONTEXTS and not self.kept:
            raise Busy                          # whoever asks has somewhere else to go
        if self.waiting >= MAX_WAITING:
            raise Busy
        self.waiting += 1
        try:
            async with self.change:
                while who not in self.kept and self.open >= MAX_CONTEXTS and not self.kept:
                    await self.change.wait()
                old = None
                if who in self.kept:
                    context = self.kept.pop(who)[0]
                else:
                    context = None
                    if self.open >= MAX_CONTEXTS:
                        old = self.kept.pop(min(self.kept, key=lambda k: self.kept[k][1]))[0]
                    else:
                        self.open += 1
        finally:
            self.waiting -= 1
        keep = False
        try:
            if old:
                await self.shut(old)
            browser = await self.ready()
            if context is None:
                context = await browser.new_context(**options)
                await context.add_init_script(NO_WAY_AROUND)
                await context.route("**/*", self.sift)
            yield context
            keep = bool(who[0]) and browser.is_connected()
        finally:
            self.used = time.monotonic()
            keep = keep and who not in self.kept
            if context and not keep:
                await self.shut(context)
            async with self.change:
                if keep:
                    self.kept[who] = [context, self.used]
                else:
                    self.open -= 1
                self.change.notify_all()

    @staticmethod
    async def sift(route):
        try:
            await (route.abort() if route.request.resource_type in SKIP else route.continue_())
        except BrowserError:
            pass                                # the page is gone

    @staticmethod
    async def shut(context):
        try:
            await context.close()
        except BrowserError:
            pass

    async def tidy(self):
        """Contexts nobody used for a while are closed, and the browser too when nothing needs it."""
        while True:
            await asyncio.sleep(min(5, TTL / 2))
            now, late = time.monotonic(), []
            async with self.change:
                for who in [w for w, k in self.kept.items() if now - k[1] > TTL]:
                    late.append(self.kept.pop(who)[0])
                    self.open -= 1
                if late:
                    self.change.notify_all()
            for context in late:
                await self.shut(context)
            async with self.starting:
                if self.browser and not self.open and now - self.used > TTL:
                    await self.browser.close()
                    self.browser = None

    async def stop(self):
        if self.browser:
            await self.browser.close()
        if self.driver:
            await self.driver.stop()


def options_from(ask, headers):
    """A desktop window wide enough for sites' full layouts, and the person's language and time zone, all with
    Playwright's options for that. Chromium itself is left as it comes: its name, drawing and scripts' view of it."""
    languages = str(ask.get("languages") or headers.get("Accept-Language") or "en-US")[:200]
    locale = re.split(r"[,;]", languages)[0].strip()
    options = {"locale": locale if re.fullmatch(r"[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*", locale) else "en-US",
               "viewport": DESKTOP, "screen": DESKTOP, "device_scale_factor": 1, "is_mobile": False, "has_touch": False,
               "accept_downloads": False, "service_workers": "block"}
    if ask.get("timezone") in available_timezones():
        options["timezone_id"] = ask["timezone"]
    return options


def cookie_text(c):
    """A cookie the way a site would set it."""
    text = f"{c['name']}={c['value']}; Path={c['path']}"
    if c["domain"].startswith("."):
        text += f"; Domain={c['domain'][1:]}"
    if c.get("expires", -1) > 0:
        text += f"; Expires={formatdate(c['expires'], usegmt=True)}"
    return text + ("; Secure" if c["secure"] else "") + ("; HttpOnly" if c["httpOnly"] else "") + f"; SameSite={c['sameSite']}"


class Loading:
    """What the page is still asking for. Playwright's networkidle comes once for each page, so what scrolling
    starts is followed here with its request events."""

    def __init__(self, page):
        self.page, self.under_way, self.asked = page, set(), 0
        self.none = asyncio.Event()
        self.none.set()
        page.on("request", self.began)
        page.on("requestfinished", self.ended)
        page.on("requestfailed", self.ended)

    def began(self, request):
        if request.resource_type not in ("eventsource", "ping"):    # those stay open, or nothing waits for them
            self.asked += 1
            self.under_way.add(request)
            self.none.clear()

    def ended(self, request):
        self.under_way.discard(request)
        if not self.under_way:
            self.none.set()

    async def over(self):
        while True:
            asked = self.asked
            await self.none.wait()
            await self.page.evaluate(FRAMES)
            if self.none.is_set() and self.asked == asked:
                return


async def finish(page, loading, wait_for):
    """Waits for the page's content, scrolls through it so that late parts load, and waits for those. Nothing here
    is a fixed pause: each step ends when what it waits for happens. The numbers are only the longest it may take."""
    async def up_to(seconds, step):
        try:
            await asyncio.wait_for(step, seconds)
        except (asyncio.TimeoutError, BrowserError):
            pass                                # some sites never stop asking

    await up_to(8, page.wait_for_load_state("networkidle"))
    if wait_for:
        await up_to(8, page.wait_for_selector(wait_for, state="visible"))
    await up_to(3, page.wait_for_selector('[aria-busy="true"]:visible', state="hidden"))    # "still loading", in pages' own words
    for _ in range(15):
        if not await page.evaluate(FURTHER):
            break
        await up_to(1.5, loading.over())
    await up_to(4, loading.over())
    await page.evaluate("() => scrollTo({ top: 0, behavior: 'instant' })")
    await up_to(2, loading.over())


async def open_page(context, url, sent, wait_for=""):
    page = await context.new_page()
    loading = Loading(page)
    try:
        if sent:
            await context.add_cookies([{"name": n, "value": v, "url": url} for n, v in sent.items()])
        answer = await page.goto(url, wait_until="domcontentloaded", timeout=25000)
        try:
            await asyncio.wait_for(finish(page, loading, wait_for), FINISH_LIMIT)
        except (asyncio.TimeoutError, BrowserError):
            pass                                # what is there by now is given back
        cookies = [cookie_text(c) for c in await context.cookies(page.url) if not CHECKS.match(c["name"]) and sent.get(c["name"]) != c["value"]]
        return {"html": await page.content(), "finalUrl": page.url, "statusCode": answer.status if answer else 200, "cookies": cookies, "fresh": True}
    finally:
        try:
            await page.close()
        except BrowserError:
            pass


CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "authorization, content-type",
        "Access-Control-Allow-Private-Network": "true", "Cache-Control": "no-store"}
BROWSER = web.AppKey("browser", Browser)


def say(status, data, **headers):
    return web.json_response(data, status=status, headers={**CORS, **headers})


async def render(request):
    if not hmac.compare_digest(request.headers.get("Authorization", "").encode(), f"Bearer {KEY}".encode()):
        return say(401, {"error": "wrong key"})
    try:
        ask = json.loads(await request.text())
        url, where = ask["url"], urlsplit(ask["url"])
        if ask.get("external"):
            return say(424, {"error": "an outside service needs the adapter"})
        if where.scheme not in ("http", "https") or not where.hostname:
            raise ValueError
        options, session = options_from(ask, request.headers), str(ask.get("session") or "")
        if not re.fullmatch(r"[a-z0-9]{8,40}", session):
            session = ""
        sent = dict(p.strip().split("=", 1) for p in str(ask.get("cookies") or "").split(";") if "=" in p)     # yours, to be signed in
        if isinstance(ask.get("use_vpn"), bool):    # the VPN switch; each way has contexts of its own
            options["proxy"] = way_through(("vpn" if ask["use_vpn"] else "direct") + (f"-{session}" if session else ""))
        wait_for = str(ask.get("waitFor") or WAIT_FOR.get(where.hostname.removeprefix("www."), ""))[:300]
    except (KeyError, ValueError, TypeError, AttributeError):
        return say(400, {"error": "bad request"})
    try:
        async with request.app[BROWSER].context((session, json.dumps(options, sort_keys=True)), options, ask.get("wait") is not False) as context:
            return say(200, await open_page(context, url, sent, wait_for))
    except Busy:
        return say(429, {"error": "busy"}, **{"Retry-After": "3"})
    except BrowserError as error:
        return say(502, {"error": str(error).splitlines()[0][:200]})


async def options(_request):
    return web.Response(status=204, headers=CORS)


async def health(request):
    b = request.app[BROWSER]
    return say(200, {"contexts": b.open, "most": MAX_CONTEXTS, "browser": bool(b.browser)})


async def running(app):
    app[BROWSER] = Browser()
    tidy = asyncio.create_task(app[BROWSER].tidy())
    yield
    tidy.cancel()
    await app[BROWSER].stop()


def make_app():
    app = web.Application(client_max_size=64 * 1024)
    app.cleanup_ctx.append(running)
    app.router.add_post("/sp-render", render)
    app.router.add_options("/sp-render", options)
    app.router.add_get("/health", health)
    return app


if __name__ == "__main__":
    if len(KEY) < 16:
        raise SystemExit("Set RENDER_KEY to a long random text (16 letters or more).")
    web.run_app(make_app(), host=HOST, port=PORT, print=None, access_log=None)
