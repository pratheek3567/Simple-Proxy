/* Service worker for Simple Proxy's experimental engines, Scramjet and Ultraviolet.
   Pages under /x/uv/service/ and /x/scram/service/ are fetched through the relay that
   the launcher page (/x/) chose; everything else goes to the network as usual. */
importScripts('/x/uv/uv.bundle.js', '/x/uv.config.js', '/x/uv/uv.sw.js', '/x/scram/scramjet.all.js');

// What Settings say, from the launcher: ?rtc=1 WebRTC is allowed, ?from=0 no Sec-Fetch and Referer.
const asked = new URL(self.location.href).searchParams, RTC_OK = asked.get('rtc') === '1', FROM = asked.get('from') !== '0';

/* app:start (copied from src/app.html by tools/build.js) */
  var SHARED_HOSTS = /(^|\.)(github\.io|gitlab\.io|vercel\.app|netlify\.app|pages\.dev|workers\.dev|web\.app|firebaseapp\.com|herokuapp\.com|onrender\.com|up\.railway\.app|fly\.dev|glitch\.me|replit\.app|repl\.co|surge\.sh|neocities\.org|blogspot\.com|appspot\.com|run\.app|cloudfront\.net|azurewebsites\.net|azureedge\.net|s3\.amazonaws\.com|wixsite\.com|weebly\.com|myshopify\.com|streamlit\.app|deno\.dev|k12\.[a-z]{2}\.us)$/;
  function suffixLabels(h) {
    var m = SHARED_HOSTS.exec(h), p = h.split('.'), n = p.length;
    if (m) return m[2].split('.').length;
    return n > 1 && /^[a-z]{2}$/.test(p[n - 1]) && /^(com?|net|org|gov|govt|gob|gouv|edu|ac|or|ne|go|nom|mil|sch|school|ltd|plc|nhs|gc)$/.test(p[n - 2]) ? 2 : 1;
  }
  function siteName(h) {
    h = String(h || '').toLowerCase().replace(/\.$/, '');
    return /^[\d.]+$|:/.test(h) ? h : h.split('.').slice(-suffixLabels(h) - 1).join('.');
  }
  function secureUrl(u) { return /^(https|wss):$/.test(u.protocol) || /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$|\.localhost$/.test(u.hostname); }
  function fetchSite(page, url) {
    try {
      var a = new URL(page), b = new URL(url);
      if (a.origin === b.origin) return 'same-origin';
      return a.protocol === b.protocol && siteName(a.hostname) === siteName(b.hostname) ? 'same-site' : 'cross-site';
    } catch (e) { return 'cross-site'; }
  }
/* app:end */

const uv = new UVServiceWorker();
// Scramjet says where a request comes from by itself, Ultraviolet only sends the Referer.
uv.on('request', (e) => {
  const c = e.data, h = c.headers, u = c.url;
  if (!FROM) { delete h.referer; return; }
  if (!u || !/^https?:$/.test(u.protocol) || !secureUrl(u)) return;
  const page = c.request.mode === 'navigate';
  h['sec-fetch-site'] = h.referer ? fetchSite(h.referer, u.href) : page ? 'none' : 'same-origin';
  h['sec-fetch-mode'] = c.request.mode;
  h['sec-fetch-dest'] = page ? 'document' : c.request.destination || 'empty';
});

// WebRTC connects straight from this computer, not through the relay, so a site could learn this
// computer's real address from it. Pages get this at their very start.
function blockRtc() {
  const names = ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection', 'RTCDataChannel', 'RTCSessionDescription', 'RTCIceCandidate'];
  const strip = (w) => names.forEach((n) => { try { if (n in w) Object.defineProperty(w, n, { value: undefined, writable: true, configurable: true }); } catch (e) {} });
  strip(window);
  // Blank frames a page makes have a WebRTC of their own.
  for (const k of ['contentWindow', 'contentDocument']) {
    const d = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, k);
    if (d && d.get) Object.defineProperty(HTMLIFrameElement.prototype, k, { configurable: true, enumerable: d.enumerable, get() {
      const v = d.get.call(this);
      try { const w = k === 'contentWindow' ? v : v && v.defaultView; if (w && w.RTCPeerConnection) strip(w); } catch (e) {}
      return v;
    } });
  }
}
// These cut a page off from the launcher around it, which then can't show its address and title
// (Teams sends the first one). The engines take away the other headers of that kind themselves.
const CUTS = ['document-isolation-policy', 'document-isolation-policy-report-only', 'origin-agent-cluster'];
async function guard(request, res) {
  if (request.mode !== 'navigate' || !res.body) return res;
  const headers = new Headers(res.headers), init = { status: res.status, statusText: res.statusText, headers };
  CUTS.forEach((n) => headers.delete(n));
  if (RTC_OK || !/html/i.test(res.headers.get('content-type') || '')) return new Response(res.body, init);
  const text = await res.text(), m = /<head(\s[^>]*)?>/i.exec(text) || /^\s*<!doctype[^>]*>/i.exec(text), at = m ? m.index + m[0].length : 0;
  return new Response(text.slice(0, at) + '<script>(' + blockRtc + ')();document.currentScript.remove()</script>' + text.slice(at), init);
}
// Scramjet opens its storage as soon as it starts, so it starts only when one of its
// pages is opened (the launcher has set the storage up by then).
let scramjetWorker = null;
function scramjetSW() {
  if (!scramjetWorker) scramjetWorker = new ($scramjetLoadWorker().ScramjetServiceWorker)();
  return scramjetWorker;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function handle(event) {
  if (uv.route(event)) return guard(event.request, await uv.fetch(event));
  // Scramjet keeps its settings in the browser's storage only after the launcher set
  // it up, so until then (or if Ultraviolet is the engine) it must not block anything.
  // Only its own pages are asked about: opening its storage any earlier would create
  // it empty, before the launcher can set it up.
  let sj = false;
  // Its WebAssembly, asked for as a script, comes wrapped as one.
  const at = new URL(event.request.url).pathname;
  if (at.startsWith('/x/scram/service/') || (at === '/x/scram/scramjet.wasm.wasm' && event.request.destination === 'script')) {
    try { await scramjetSW().loadConfig(); sj = scramjetSW().route(event); } catch (e) {}
  }
  if (sj) return guard(event.request, await scramjetSW().fetch(event));
  return fetch(event.request);
}
self.addEventListener('fetch', (event) => event.respondWith(handle(event)));
