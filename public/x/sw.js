/* Service worker for Simple Proxy's experimental engines, Scramjet and Ultraviolet.
   Pages under /x/uv/service/ and /x/scram/service/ are fetched through the relay that
   the launcher page (/x/) chose; everything else goes to the network as usual. */
importScripts('/x/uv/uv.bundle.js', '/x/uv.config.js', '/x/uv/uv.sw.js', '/x/scram/scramjet.all.js');

const uv = new UVServiceWorker();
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
  if (uv.route(event)) return uv.fetch(event);
  // Scramjet keeps its settings in the browser's storage only after the launcher set
  // it up, so until then (or if Ultraviolet is the engine) it must not block anything.
  // Only its own pages are asked about: opening its storage any earlier would create
  // it empty, before the launcher can set it up.
  let sj = false;
  if (new URL(event.request.url).pathname.startsWith('/x/scram/service/')) {
    try { await scramjetSW().loadConfig(); sj = scramjetSW().route(event); } catch (e) {}
  }
  if (sj) return scramjetSW().fetch(event);
  return fetch(event.request);
}
self.addEventListener('fetch', (event) => event.respondWith(handle(event)));
