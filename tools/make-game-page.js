// Makes the public Madalin Stunt Cars page from the built Simple Proxy file: no password,
// uses the server's game-only relay, and downloads the game's files through the server's
// fast game-file door (cached in the browser after the first time).
// Usage: node tools/make-game-page.js . <output file> [server address]   (run "node tools/build.js" first)
// The server needs GAME_SITES set to the address the page will run from.
'use strict';
const fs = require('fs');
const path = require('path');
const [repo, outFile, serverArg] = process.argv.slice(2);
const SERVER = (serverArg || 'https://simple-proxy-xsjo.onrender.com').replace(/\/+$/, '');
let s = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');

const GAME = process.env.TEST_GAME || 'https://www.madalingames.com/wp-content/uploads/games/webgl/M/MSC2-files/041/MSC2-WEBGL/';
const NAME = 'Madalin Stunt Cars 2';

function swap(from, to, all) {
  const n = s.split(from).length - 1;
  if (!n || (!all && n !== 1)) throw new Error('hook not found once: ' + from.slice(0, 80));
  s = s.split(from).join(to);
}

/* ---- same look as the personal game file: game only, click to play full screen ---- */
swap('<title>Simple Proxy</title>', '<title>' + NAME + ' (unofficial launcher)</title>');
swap('</style>',
  'body.only #chrome{display:none!important}\n' +
  '#playFs{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;background:rgba(0,0,0,.6);' +
  'color:#fff;font:600 22px system-ui,sans-serif;cursor:pointer;border:0;width:100%}\n' +
  '#playFs small{font:400 12px system-ui,sans-serif;opacity:.75;max-width:520px;text-align:center;line-height:1.5}\n' +
  '#playFs a{color:#8ab4ff}\n</style>');
swap('<div class="toast" id="toast" hidden></div>',
  '<div class="toast" id="toast" hidden></div>\n<button type="button" id="playFs" hidden>Click to play full screen' +
  '<small>Unofficial launcher. ' + NAME + ' is made by Madalin Games and loads from their site, ' +
  '<a href="https://www.madalingames.com/" target="_blank" rel="noopener">madalingames.com</a>.</small></button>');
swap("full: 'simpleProxyCurl.full', history: 'simpleProxyCurl.history'",
     "full: 'simpleProxyCurl.gameFull', history: 'simpleProxyCurl.gameHistory'");
swap('Full screen. Press Alt+F to show the tabs again.', 'Full screen. Press Esc to leave it.', true);
swap("if ($('blackout').hidden) document.title = title;", "if ($('blackout').hidden) document.title = " + JSON.stringify(NAME) + ';');
swap('if (!tabs.length) newTab(); else render();',
  'document.body.classList.add("only");' +
  'if (!tabs.length) newTab(' + JSON.stringify(GAME) + ', "curl"); else render();' +
  'var pf = $("playFs"); if (!(document.fullscreenElement || document.webkitFullscreenElement)) pf.hidden = false;' +
  'pf.onclick = function (e) { if (e.target.tagName === "A") return; pf.hidden = true; setFull(true, true); };');

/* ---- public: no password, the server's game-only relay ---- */
swap('  var configured = !!server && !!token;',
  '  // Public game page: no password. The server only lets this page reach the game.\n' +
  '  server = ' + JSON.stringify(SERVER) + '; token = "";\n' +
  '  relayCustom = ' + JSON.stringify(SERVER.replace(/^http/, 'ws') + '/wisp/game/') + ';\n' +
  '  var configured = true;');
swap('pwGate = checkPassword(server, token, "Couldn\'t confirm your password with the server. Enter it again.")',
     'pwGate = Promise.resolve(null)');
// A VPN set up in the main proxy file (same storage when both open from the computer) isn't used here.
swap('var proxy = await vpnProxy();', 'var proxy = null;');

/* ---- fast downloads of the game's own files, kept in the browser after the first time ---- */
swap('  async function curlFetch(url, opts, retried) {\n',
`  var GAME_FILES = /^https:\\/\\/www\\.madalingames\\.com\\/wp-content\\/uploads\\/games\\/webgl\\//i;
  var GAME_CACHE = 'msc2-files-v3';
  // Copies saved by the first version could still be packed; throw them away.
  try { if (window.caches) ['msc2-files-v1', 'msc2-files-v2'].forEach(function (n) { caches.delete(n).catch(function () {}); }); } catch (e) {}
  async function gameCache() {
    try { return window.caches && window.isSecureContext ? await caches.open(GAME_CACHE) : null; } catch (e) { return null; }
  }
  function withUrl(r, url) { try { Object.defineProperty(r, 'url', { value: url }); } catch (e) {} return r; }
  // The server downloads the file itself and streams it here: much faster than decrypting
  // tens of megabytes inside the page.
  async function fastFetch(url) {
    var big = /\\/Build\\//.test(url);
    var cache = big ? await gameCache() : null;
    if (cache) {
      var hit = await cache.match(url).catch(function () { return null; });
      if (hit) { if (DEBUG) console.log('[simple-proxy] from the browser\\'s copy', url); return withUrl(hit, url); }
    }
    return new Promise(function (resolve, reject) {
      var ws = new WebSocket(server.replace(/^http/, 'ws') + '/wisp/gamefile/');
      ws.binaryType = 'arraybuffer';
      var ctrl = null, head = false, ended = false;
      var body = new ReadableStream({ start: function (c) { ctrl = c; }, cancel: function () { try { ws.close(); } catch (e) {} } });
      ws.onopen = function () { ws.send(JSON.stringify({ url: url })); };
      ws.onmessage = function (e) {
        if (typeof e.data !== 'string') { try { ctrl.enqueue(new Uint8Array(e.data)); } catch (x) {} return; }
        var m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.error) { if (!head) reject(new Error(m.error)); else try { ctrl.error(new Error(m.error)); } catch (x) {} ended = true; return ws.close(); }
        if (m.end) { ended = true; try { ctrl.close(); } catch (x) {} return ws.close(); }
        head = true;
        var stream = body, keep = null;
        if (cache && m.status === 200) { var two = body.tee(); stream = two[0]; keep = two[1]; }
        var none = m.status === 204 || m.status === 304;
        var r = withUrl(new Response(none ? null : stream, { status: m.status, statusText: m.statusText || '', headers: m.headers || {} }), m.url || url);
        if (keep) cache.put(url, new Response(keep, { status: 200, headers: m.headers || {} })).catch(function () {});
        resolve(r);
      };
      ws.onerror = ws.onclose = function () {
        if (!head) reject(new Error('fast download not available'));
        else if (!ended) { ended = true; try { ctrl.error(new Error('The connection broke off.')); } catch (x) {} }
      };
    });
  }
  async function curlFetch(url, opts, retried) {
    if (GAME_FILES.test(url) && !(opts && opts.method && !/^GET$/i.test(opts.method)) && !(opts && opts.headers && (opts.headers.Range || opts.headers.range))) {
      try { return await fastFetch(url); } catch (e) { if (DEBUG) console.log('[simple-proxy] fast download failed, using the relay:', e && e.message); }
    }
`);

/* ---- less lag on sharp screens: the game draws at normal resolution ---- */
swap('    var EP = Event.prototype, realPD = EP.preventDefault;',
  '    try { if ((W.devicePixelRatio || 1) > 1) defProp(W, "devicePixelRatio", { get: function () { return 1; }, configurable: true }); } catch (e) {}\n' +
  '    var EP = Event.prototype, realPD = EP.preventDefault;');

// For testing against a pretend game on this computer.
if (process.env.TEST_FILES) {
  const i = s.indexOf('var GAME_FILES = /'), j = s.indexOf('\n', i);
  if (i < 0) throw new Error('GAME_FILES not found');
  s = s.slice(0, i) + 'var GAME_FILES = { test: function (u) { return String(u).indexOf(' + JSON.stringify(process.env.TEST_FILES) + ') === 0; } };' + s.slice(j);
}
fs.writeFileSync(outFile, s);
console.log('written', outFile, (Buffer.byteLength(s) / 1048576).toFixed(2) + ' MB');
