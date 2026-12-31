"""Page renderer: opens a page in a real browser and gives back the finished page.

    pip install -r requirements.txt && playwright install chromium
    RENDER_KEY=<a long random text> RENDER_PROXY_PASSWORD=<Simple Proxy's password> python renderer.py

Then in Simple Proxy: Settings, Technical, Page renderer: http://localhost:8770/sp-render and the key.
(On your own computer, start-renderer.bat or start-renderer.sh does all of this.)
It is only asked for the sites chosen in Fix this site; everything else goes the usual, much faster way.

Made for small servers: one browser, one page at a time (the others wait in line), and each page in a new private
context that is closed as soon as the page is given back.

/stream (WebSocket) is the interactive browser: a page here, shown as pictures in a Simple Proxy tab, that takes that
tab's mouse and keyboard. Each connection has a private context of its own, closed with it, so nothing stays signed in.
What is typed there passes through this program: only use a renderer you run yourself. The first message has to be
{"type": "auth", "key": RENDER_KEY} (it isn't in the address, where it would end up in logs); otherwise it is closed with 4001.
Then {"type": ...}: goto (url), click / down / up / move (x, y, button), wheel (dx, dy), type (text), key (key), back,
forward, reload. It gives back: ready, frame (data: a JPEG in base64), url (url, title, back, forward), loading (on),
copied (text), say (text). Give it 1 GB of memory or more.

All its traffic goes through server.js (RENDER_PROXY), so it leaves by the same UPSTREAM_PROXY_URL as everything
else and private addresses stay blocked. If that isn't running, pages fail: they never go out another way.
Settings: RENDER_KEY (required), RENDER_HOST, RENDER_PORT, RENDER_PROXY, RENDER_PROXY_PASSWORD, MAX_BROWSER_CONTEXTS
(1: pages at the same time; each one more takes about 200 to 400 MB), CONTEXT_TTL (60: seconds until a browser nobody
needs is closed), MAX_STREAMS (2: interactive browsers at the same time, 0 for none), STREAM_IDLE (1200: seconds without a
click or a key until one is closed), RENDER_JS_MB (192: the most memory for one page's scripts), RENDER_CHANNEL (chrome: use the Chrome that is installed already), RENDER_NO_SANDBOX=1 (only for
containers, which don't allow the browser's own sandbox: it keeps pages away from the computer), RENDER_WAIT_FOR (JSON: what has to be on a site's page
before it counts as finished, as a CSS selector: {"example.com": "#results li"}; a request can also say it: "waitFor").
"""
import asyncio
import hmac
import json
import os
import re
import time
from contextlib import asynccontextmanager, suppress
from email.utils import formatdate
from urllib.parse import urlsplit
from zoneinfo import available_timezones

from aiohttp import WSMsgType, web
from playwright.async_api import Error as BrowserError, async_playwright

ENV = os.environ.get
KEY = ENV("RENDER_KEY", "")
HOST, PORT = ENV("RENDER_HOST", "127.0.0.1"), int(ENV("RENDER_PORT", "8770"))
PROXY, PROXY_PASSWORD = ENV("RENDER_PROXY", "http://127.0.0.1:3000"), ENV("RENDER_PROXY_PASSWORD", "")
MAX_CONTEXTS = max(1, int(ENV("MAX_BROWSER_CONTEXTS", "1")))
TTL = float(ENV("CONTEXT_TTL", "60"))
MAX_WAITING, LONGEST_WAIT = 4, 20      # in line, and for how many seconds
# To need less memory. (Not --single-process: with it a page that fails takes the whole browser along.)
SMALL = ["--disable-dev-shm-usage", "--disable-gpu", "--disable-extensions", f"--js-flags=--max-old-space-size={int(ENV('RENDER_JS_MB', '192'))}"]
MAX_STREAMS, STREAM_IDLE = int(ENV("MAX_STREAMS", "2")), float(ENV("STREAM_IDLE", "1200"))
SCREEN = {"width": 1280, "height": 720}
DESKTOP = {"width": 1440, "height": 900}
WAIT_FOR = json.loads(ENV("RENDER_WAIT_FOR") or "{}")
FINISH_LIMIT = 15               # seconds, after up to 25 for the page itself; Simple Proxy waits 45
LONGEST = 42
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


def session_of(ask):
    """The browsing session it's for, so the renderer leaves by the same address as that person's other pages."""
    session = str(ask.get("session") or "")
    return f"-{session}" if re.fullmatch(r"[a-z0-9]{8,40}", session) else ""


class Busy(Exception):
    pass


class Browser:
    """One browser for everyone. Each page gets a context of its own, which nobody else ever sees."""

    def __init__(self):
        self.driver = self.browser = None
        self.starting = asyncio.Lock()
        self.turn = asyncio.Semaphore(MAX_CONTEXTS)
        self.open = self.waiting = self.streams = 0
        self.used = time.monotonic()

    async def ready(self):
        async with self.starting:
            if self.browser and self.browser.is_connected():
                return self.browser
            self.driver = self.driver or await async_playwright().start()
            self.browser = await self.driver.chromium.launch(
                channel=ENV("RENDER_CHANNEL") or None, chromium_sandbox=ENV("RENDER_NO_SANDBOX") != "1",
                proxy=way_through("render"), args=[*SMALL, "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"])
            return self.browser

    @asynccontextmanager
    async def context(self, options, wait=True, gone=lambda: False):
        """In turn. wait=False: whoever asks has somewhere else to go, so not in line. gone: has whoever asked left?"""
        if self.turn.locked() and (not wait or self.waiting >= MAX_WAITING):
            raise Busy
        self.waiting += 1
        try:
            await asyncio.wait_for(self.turn.acquire(), LONGEST_WAIT)
        except asyncio.TimeoutError:
            raise Busy from None
        finally:
            self.waiting -= 1
        self.open += 1
        context = None
        try:
            if gone():
                raise Busy
            context = await (await self.ready()).new_context(**options)
            await context.add_init_script(NO_WAY_AROUND)
            await context.route("**/*", self.sift)
            yield context
        finally:
            try:
                if context:
                    await self.shut(context)
            finally:
                self.open -= 1
                self.used = time.monotonic()
                self.turn.release()

    @staticmethod
    async def sift(route):
        try:
            await (route.abort() if route.request.resource_type in SKIP else route.continue_())
        except BrowserError:
            pass                                # the page is gone

    @staticmethod
    async def shut(context):
        with suppress(BrowserError, asyncio.TimeoutError):
            await asyncio.wait_for(context.close(), 10)

    async def tidy(self):
        """The browser is closed when nobody needed it for a while."""
        while True:
            await asyncio.sleep(min(5, TTL / 2))
            async with self.starting:
                if self.browser and not self.open and not self.streams and time.monotonic() - self.used > TTL:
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
    crashed = asyncio.get_running_loop().create_future()
    page.on("crash", lambda _: crashed.done() or crashed.set_result(True))
    work = asyncio.ensure_future(read_page(context, page, url, sent, wait_for))
    try:
        # (What was asked of a page that crashed, or that is busy in a script without end, is never answered.)
        await asyncio.wait({work, crashed}, timeout=LONGEST, return_when=asyncio.FIRST_COMPLETED)
        if not work.done():
            raise BrowserError("The page needed more memory than there is" if crashed.done() else "The page never got ready")
        return work.result()
    finally:
        work.cancel()
        with suppress(BrowserError, asyncio.TimeoutError):
            await asyncio.wait_for(page.close(), 5)     # (its context is closed right after this)


async def read_page(context, page, url, sent, wait_for):
    loading = Loading(page)
    if sent:
        await context.add_cookies([{"name": n, "value": v, "url": url} for n, v in sent.items()])
    answer = await page.goto(url, wait_until="domcontentloaded", timeout=25000)
    try:
        await asyncio.wait_for(finish(page, loading, wait_for), FINISH_LIMIT)
    except (asyncio.TimeoutError, BrowserError):
        pass                                # what is there by now is given back
    cookies = [cookie_text(c) for c in await context.cookies(page.url) if not CHECKS.match(c["name"]) and sent.get(c["name"]) != c["value"]]
    return {"html": await page.content(), "finalUrl": page.url, "statusCode": answer.status if answer else 200, "cookies": cookies, "fresh": True}


KEYS = re.compile(r"((Control|Shift|Meta)\+){0,3}([!-~]|[A-Z][A-Za-z0-9]{1,20})")


class Stream:
    """One interactive browser: its context, the page on screen, and the pages under it (a sign-in window opens on top
    of the page it belongs to, and that page is back when it closes)."""

    def __init__(self, ws, context):
        self.ws, self.context, self.pages, self.cdp = ws, context, [], None
        self.turn, self.tasks = asyncio.Lock(), set()
        context.on("page", lambda page: self.soon(self.opened(page)))

    def soon(self, work):
        async def quietly():
            with suppress(BrowserError, ConnectionError, RuntimeError):     # the page or the connection is gone
                await work
        task = asyncio.create_task(quietly())
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)

    @property
    def page(self):
        return self.pages[-1] if self.pages else None

    async def send(self, kind, **more):
        if not self.ws.closed:
            await self.ws.send_str(json.dumps({"type": kind, **more}))

    async def opened(self, page):
        if page in self.pages:
            return
        self.pages.append(page)
        page.on("close", lambda _: self.soon(self.closed(page)))
        page.on("crash", lambda _: self.soon(self.send("say", text="This page needed more memory than there is. Reload to try again.")))
        page.on("dialog", lambda dialog: self.soon(self.asked(dialog)))
        page.on("framenavigated", lambda frame: self.soon(self.moved(page)) if frame == page.main_frame else None)
        page.on("domcontentloaded", lambda _: self.soon(self.moved(page)))
        page.on("load", lambda _: self.soon(self.moved(page, True)))
        await self.show(page)

    async def closed(self, page):
        if page not in self.pages:
            return
        shown = page is self.page
        self.pages.remove(page)
        if shown and self.pages:
            await self.show(self.page)
        elif not self.pages and not self.ws.closed:
            await self.ws.close(code=1000, message=b"The page closed itself")

    async def show(self, page):
        """Pictures of this page from now on. The next one is only asked for once this one is sent, so a slow
        connection gets fewer of them, not older ones."""
        async with self.turn:
            if page is not self.page:
                return
            if self.cdp:
                with suppress(BrowserError):
                    await self.cdp.detach()
            self.cdp = cdp = await self.context.new_cdp_session(page)

            async def frame(shot):
                if cdp is self.cdp:
                    await self.send("frame", data=shot["data"])
                await cdp.send("Page.screencastFrameAck", {"sessionId": shot["sessionId"]})

            cdp.on("Page.screencastFrame", lambda shot: self.soon(frame(shot)))
            await page.bring_to_front()
            await cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 65, "maxWidth": SCREEN["width"], "maxHeight": SCREEN["height"]})
        await self.moved(page)

    async def moved(self, page, done=False):
        if page is not self.page or not self.cdp:
            return
        past = await self.cdp.send("Page.getNavigationHistory")
        at, entries = past["currentIndex"], past["entries"]
        first = next((i for i, e in enumerate(entries) if e["url"] != "about:blank"), 0)
        await self.send("url", url=page.url, title=await page.title(), back=at > first, forward=at < len(entries) - 1)
        if done:
            await self.send("loading", on=False)

    async def asked(self, dialog):
        """alert, confirm and prompt: what it says is passed on. Leaving a page is allowed, everything else is "Cancel"."""
        if dialog.type == "beforeunload":
            return await dialog.accept()
        await dialog.dismiss()
        await self.send("say", text=dialog.message[:300])

    async def go(self, step):
        await self.send("loading", on=True)
        try:
            await step
        except BrowserError as error:
            why = str(error).splitlines()[0]
            if "ERR_ABORTED" not in why and "interrupted by another" not in why:
                await self.send("say", text="It didn't load: " + why.split(" at http")[0][-120:])
        await self.send("loading", on=False)

    async def take(self, ask):
        """One message from the tab. In order: a click and the letters after it arrive that way round."""
        page, kind = self.page, ask.get("type")
        if not page:
            return
        if kind in ("click", "down", "up", "move", "wheel"):
            x, y = (min(max(float(ask.get(k) or 0), 0), most) for k, most in (("x", SCREEN["width"]), ("y", SCREEN["height"])))
            button = ask.get("button") if ask.get("button") in ("left", "middle", "right") else "left"
            count = min(max(int(ask.get("count") or 1), 1), 3)
            await page.mouse.move(x, y)
            if kind == "click":
                await page.mouse.click(x, y, button=button, click_count=count)
            elif kind == "down":
                await page.mouse.down(button=button, click_count=count)
            elif kind == "up":
                await page.mouse.up(button=button, click_count=count)
            elif kind == "wheel":
                await page.mouse.wheel(*(min(max(float(ask.get(k) or 0), -3000), 3000) for k in ("dx", "dy")))
        elif kind == "type":
            text = str(ask.get("text") or "")[:20000]
            await (page.keyboard.type(text) if len(text) < 3 else page.keyboard.insert_text(text))
        elif kind == "key" and KEYS.fullmatch(str(ask.get("key"))):
            if ask["key"].lower() in ("control+c", "control+x", "meta+c", "meta+x"):
                text = await page.evaluate("""() => { const e = document.activeElement;
                    return e && e.type !== 'password' && typeof e.selectionStart === 'number' ? e.value.slice(e.selectionStart, e.selectionEnd) : String(getSelection()); }""")
                if text:
                    await self.send("copied", text=text[:100000])
            await page.keyboard.press(ask["key"])
        elif kind == "goto":
            where = urlsplit(str(ask.get("url")))
            if where.scheme in ("http", "https") and where.hostname:
                self.soon(self.go(page.goto(where.geturl(), wait_until="domcontentloaded", timeout=45000)))
        elif kind in ("back", "forward", "reload"):
            step = {"back": page.go_back, "forward": page.go_forward, "reload": page.reload}[kind]
            self.soon(self.go(step(wait_until="commit", timeout=45000)))

    async def end(self):
        for task in list(self.tasks):
            task.cancel()
        await Browser.shut(self.context)


async def stream(request):
    ws = web.WebSocketResponse(heartbeat=25, max_msg_size=256 * 1024)
    await ws.prepare(request)
    try:
        ask = json.loads(await ws.receive_str(timeout=10))
        right = ask.get("type") == "auth" and hmac.compare_digest(str(ask.get("key") or "").encode(), KEY.encode())
    except (asyncio.TimeoutError, TypeError, ValueError, AttributeError):
        right = False
    if not right:
        await ws.close(code=4001, message=b"Unauthorized")
        return ws
    browser = request.app[BROWSER]
    if browser.streams >= MAX_STREAMS:
        await ws.close(code=4008, message=b"Busy")
        return ws
    browser.streams += 1
    live = None
    try:
        settings = options_from(ask, request.headers)
        settings.update(viewport=SCREEN, screen=SCREEN, service_workers="allow")
        if isinstance(ask.get("use_vpn"), bool):
            settings["proxy"] = way_through(("vpn" if ask["use_vpn"] else "direct") + session_of(ask))
        context = await (await browser.ready()).new_context(**settings)
        live = Stream(ws, context)
        await context.add_init_script(NO_WAY_AROUND)
        await live.opened(await context.new_page())
        await live.send("ready", **SCREEN)
        used = time.monotonic()
        while not ws.closed:
            try:
                message = await ws.receive(timeout=max(1, STREAM_IDLE - (time.monotonic() - used)))
            except asyncio.TimeoutError:
                await ws.close(code=4009, message=b"Nobody used it for a while")
                break
            if message.type != WSMsgType.TEXT:
                break
            try:
                ask = json.loads(message.data)
                if ask.get("type") != "move":
                    used = time.monotonic()
                await live.take(ask)
            except (ValueError, TypeError, AttributeError, BrowserError):
                pass                            # not something this knows, or the page just went away
    except (BrowserError, ConnectionError) as error:
        if not ws.closed:
            await ws.close(code=1011, message=str(error).splitlines()[0][:100].encode()[:120])
    finally:
        # Only this one's context: the browser stays for the others. Signed-in sites are signed out with it.
        try:
            if live:
                await live.end()
        finally:
            browser.streams -= 1
            browser.used = time.monotonic()
    return ws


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
        options = options_from(ask, request.headers)
        sent = dict(p.strip().split("=", 1) for p in str(ask.get("cookies") or "").split(";") if "=" in p)     # yours, to be signed in
        if isinstance(ask.get("use_vpn"), bool):    # the VPN switch
            options["proxy"] = way_through(("vpn" if ask["use_vpn"] else "direct") + session_of(ask))
        wait_for = str(ask.get("waitFor") or WAIT_FOR.get(where.hostname.removeprefix("www."), ""))[:300]
    except (KeyError, ValueError, TypeError, AttributeError):
        return say(400, {"error": "bad request"})
    try:
        async with request.app[BROWSER].context(options, ask.get("wait") is not False, lambda: request.transport is None) as context:
            page = await open_page(context, url, sent, wait_for)
        return say(200, page)
    except Busy:
        return say(429, {"error": "busy"}, **{"Retry-After": "3"})
    except BrowserError as error:
        return say(502, {"error": str(error).splitlines()[0][:200]})


async def options(_request):
    return web.Response(status=204, headers=CORS)


async def health(request):
    b = request.app[BROWSER]
    return say(200, {"contexts": b.open, "most": MAX_CONTEXTS, "streams": b.streams, "mostStreams": MAX_STREAMS, "browser": bool(b.browser)})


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
    app.router.add_get("/stream", stream)
    app.router.add_get("/health", health)
    return app


if __name__ == "__main__":
    if len(KEY) < 16:
        raise SystemExit("Set RENDER_KEY to a long random text (16 letters or more).")
    web.run_app(make_app(), host=HOST, port=PORT, print=None, access_log=None)
