// Makes a public game page (Madalin Stunt Cars 2 or 3, or Madalin Cars Multiplayer) from the built
// Simple Proxy file: no password, uses the server's game-only relay, and downloads the game's
// files through the server's fast game-file door (kept in the browser after the first time).
// Usage: node tools/make-game-page.js . <output file> [server address] [msc2|msc3|mcm]
//        (run "node tools/build.js" first)
// The server needs GAME_SITES set to the address the page will run from.
'use strict';
const fs = require('fs');
const path = require('path');
const [repo, outFile, serverArg, gameArg] = process.argv.slice(2);
const SERVER = (serverArg || 'https://simple-proxy-production-d7b6cc76.up.railway.app').replace(/\/+$/, '');

const GAMES = {
  msc2: {
    name: 'Madalin Stunt Cars 2',
    url: 'https://www.madalingames.com/wp-content/uploads/games/webgl/M/MSC2-files/041/MSC2-WEBGL/',
    files: String.raw`/^https:\/\/www\.madalingames\.com\/wp-content\/uploads\/games\/webgl\//i`,
    cache: 'msc2-files-v3', oldCaches: ['msc2-files-v1', 'msc2-files-v2'], keys: 'game',
    play: 'https://madalin-cars.vercel.app/msc2',
    file: 'https://raw.githubusercontent.com/pratheek3567/Madalin-Cars/main/Madalin%20Stunt%20Cars%202.html',
  },
  msc3: {
    name: 'Madalin Stunt Cars 3',
    url: 'https://www.madalingames.com/wp-content/uploads/games/webgl/M/msc3-files/005/msc3-webgl/',
    files: String.raw`/^https:\/\/www\.madalingames\.com\/wp-content\/uploads\/games\/webgl\//i`,
    cache: 'msc3-files-v1', oldCaches: [], keys: 'msc3',
    // The main one ("USE THIS VERSION", at the main address).
    play: 'https://madalin-cars.vercel.app/',
    file: 'https://raw.githubusercontent.com/pratheek3567/Madalin-Cars/main/Madalin%20Stunt%20Cars%20(USE%20THIS%20VERSION).html',
  },
  mcm: {
    name: 'Madalin Cars Multiplayer',
    url: 'https://madalin-cars-multiplayer.netlify.app/',
    files: String.raw`/^https:\/\/madalin-cars-multiplayer\.netlify\.app\/Build\//i`,
    cache: 'mcm-files-v1', oldCaches: [], keys: 'mcm',
    // A friend's copy of the game. The page around it has the same settings as the other one.
    by: 'a friend',
    file: 'https://raw.githubusercontent.com/pratheek3567/Madalin-Cars/main/Madalin%20Cars%20multiplayer.html',
  },
};
const G = GAMES[gameArg || 'msc2'];
if (!G) throw new Error('unknown game: ' + gameArg);
const GAME = process.env.TEST_GAME || G.url;
const PLAY_URL = process.env.PLAY_URL === undefined ? (G.play || '') : process.env.PLAY_URL;
const NAME = G.name;
let s = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');

function swap(from, to, all) {
  const n = s.split(from).length - 1;
  if (!n || (!all && n !== 1)) throw new Error('hook not found once: ' + from.slice(0, 80));
  s = s.split(from).join(to);
}

/* ---- just the game: no tabs or menus, opens straight into it ---- */
swap('<title>Simple Proxy</title>', '<title>' + NAME + '</title>');
swap('</style>',
  'body.only #chrome{display:none!important}\n' +
  'body.only #playBtn{display:none!important}\n' +
  '#credit{position:fixed;left:0;right:0;bottom:0;z-index:40;padding:6px 10px;text-align:center;font:12px system-ui,sans-serif;color:#ccc;' +
  'background:rgba(0,0,0,.55);transition:opacity .6s;pointer-events:none}\n' +
  '#credit a{color:#8ab4ff;pointer-events:auto}\n' +
  '#gq{position:fixed;top:8px;right:8px;z-index:45;display:flex;gap:4px;align-items:center;padding:4px 6px;border-radius:8px;' +
  'background:rgba(20,20,24,.85);color:#ddd;font:12px system-ui,sans-serif;transition:opacity .6s}\n' +
  '#gq button{font:inherit;color:#ddd;background:#2a2a30;border:1px solid #444;border-radius:6px;padding:3px 8px;cursor:pointer}\n' +
  '#gq button.on{background:#3b6ff5;border-color:#3b6ff5;color:#fff}\n' +
  '#gq small{opacity:.6;margin-left:4px}\n' +
  '.fade{opacity:0;pointer-events:none!important}\n</style>');
swap('<div class="toast" id="toast" hidden></div>',
  '<div class="toast" id="toast" hidden></div>\n' +
  '<noscript><div style="font:16px/1.5 system-ui,sans-serif;color:#fff;background:#111;padding:24px;position:fixed;inset:0;z-index:99">' +
  '<p><b>' + NAME + " can't start here: JavaScript is off for this file.</b></p>" +
  (PLAY_URL ? '<p>Play it online instead: <a style="color:#8ab4ff" href="' + PLAY_URL + '">' + PLAY_URL.replace(/^https?:\/\//, '') + '</a></p>' : '') +
  '<p>On a Chromebook, a file opened from the Files app\'s preview never runs JavaScript. Open the file in Chrome instead: ' +
  'right-click it in Files, then <b>Open with</b> → <b>Chrome</b>.</p></div></noscript>\n' +
  '<div id="gq" class="fade" title="How sharp the game looks. Sharper is slower.">Graphics' +
  '<button type="button" data-q="fast">Fast</button><button type="button" data-q="normal">Normal</button>' +
  '<button type="button" data-q="sharp">Sharp</button><button type="button" id="gqSug" title="Suggest new features or maps">💡 Suggest</button>' +
  '<small><span class="kname" data-act="graphics">Alt+G</span> · <span class="kname" data-act="settings">Alt+S</span> settings</small></div>\n' +
  '<div id="credit">Unofficial launcher. ' + (G.by ? NAME + ' is from ' + G.by + ', based on Madalin Games. ' : NAME + ' is made by Madalin Games. ') +
  '<a href="https://www.madalingames.com/" target="_blank" rel="noopener">madalingames.com</a>' +
  ' · Got an idea? <a href="#" id="credSug">Suggest a new feature or map</a></div>');
swap("full: 'simpleProxyCurl.full', history: 'simpleProxyCurl.history'",
     "full: 'simpleProxyCurl." + G.keys + "Full', history: 'simpleProxyCurl." + G.keys + "History'");
swap('Full screen. Press Alt+F to show the tabs again.', 'Full screen. Press Esc to leave it.', true);
swap("if ($('blackout').hidden) document.title = title;", "if ($('blackout').hidden) document.title = " + JSON.stringify(NAME) + ';');
// Settings saved by the Simple Proxy file (same storage when both open from the computer)
// must not change how the game opens.
swap("var runScripts = load(KEY.scripts) !== '0';", 'var runScripts = true;');
// The game page leaves the game's own requests alone and doesn't look for app updates.
swap("var adblockOn = load(KEY.adblock) !== '0';", 'var adblockOn = false;');
swap('var UPDATE_AUTO = true;', 'var UPDATE_AUTO = false;');
swap("var expEngine = EXP_NAMES[load(KEY_EXP)] ? load(KEY_EXP) : '';", "var expEngine = '';");
swap("var keepTabs = load('simpleProxyCurl.keepTabs') !== '0'", 'var keepTabs = false');
swap('if (!tabs.length && !restoreTabs()) newTab(); else render();',
  'document.body.classList.add("only");' +
  // Always just the game: tabs saved from an earlier visit are dropped.
  'while (tabs.length) { var old = tabs.pop(); if (old.el) old.el.remove(); if (old.frame) old.frame.remove(); }' +
  'newTab(' + JSON.stringify(GAME) + ', "curl"); gameOnly = true;' +
  'setTimeout(function () { $("credit").classList.add("fade"); }, 8000);' +
  'showQuality(12000);');

/* ---- only the game: home screen, settings, new tabs and the address bar do nothing ---- */
swap('  function showHome(t) {\n', '  function showHome(t) {\n    if (gameOnly) return;\n');
// Settings (Alt+S): graphics, shortcuts and the hide screen, suggestions, and updates.
swap('</style>', '#snav [data-pane=general], #snav [data-pane=tech], #snav [data-pane=exp] { display:none!important }\n' +
  'body.only #settingsPage { z-index:50 }\n#appleCard { display:none!important }\n' +
  '.qrow { display:flex; gap:6px; flex-wrap:wrap }\n.qrow button.on { background:var(--accent); border-color:var(--accent); color:#fff }\n</style>');
swap('<button type="button" data-pane="general" class="on">General</button>',
  '<button type="button" data-pane="graphics" class="on">Graphics</button>\n        <button type="button" data-pane="general">General</button>');
swap('        <section class="spane" data-pane="general">',
`        <section class="spane" data-pane="graphics">
          <h3>Graphics</h3><p class="note">How sharp the game looks. Sharper is slower: on a slow computer, pick Fast.</p>
          <div class="scard"><h4>Sharpness</h4>
            <div class="srow"><div class="what"><b>Graphics</b><span><span class="kname" data-act="graphics">Alt+G</span> switches between them while you play.</span></div>
              <div class="qrow" id="setQuality"><button type="button" class="ghost" data-q="fast">Fast</button><button type="button" class="ghost" data-q="normal">Normal</button><button type="button" class="ghost" data-q="sharp">Sharp</button></div></div>
          </div>
          <div class="scard"><h4>Screen and sound</h4>
            <div class="srow"><div class="what"><b>Full screen</b><span><span class="kname" data-act="full">Alt+F</span>. Esc leaves it.</span></div>
              <button type="button" class="ghost" id="setFull">Full screen</button></div>
            <div class="srow"><div class="what"><b>Sound</b><span><span class="kname" data-act="mute">Alt+M</span> mutes or unmutes the game.</span></div>
              <button type="button" class="ghost" id="setMute">Mute</button></div>
          </div>
        </section>
        <section class="spane" data-pane="general" hidden>`);
swap("  var currentPane = 'general';", "  var currentPane = 'graphics';");
// Done (or Alt+S again) goes back to the game, with the keyboard.
swap('  function closeSettings() {\n', '  function closeSettings() {\n' +
  '    if (gameOnly && settingsOpen) setTimeout(function () { tabs.forEach(function (t) { try { if (t.frame) t.frame.contentWindow.focus(); } catch (x) {} }); }, 0);\n');
// Updates come from where this page is published.
swap("var UPDATE_FROM = '';", 'var UPDATE_FROM = ' + JSON.stringify(G.file || '') + ';');
// Suggestions say which page they came from.
swap("var SUGGEST_FROM = 'proxy';", 'var SUGGEST_FROM = ' + JSON.stringify(G.keys) + ';');
// Says it's open, so the owner's Admin View shows who's playing.
swap("var HERE_APP = 'sp';", "var HERE_APP = 'msc';");
// The suggestions pane is about the game: new features, maps, problems.
swap('<h3>Suggestions</h3><p class="note">Ideas, problems, a site that doesn\'t work: write it here and it goes straight to the owner.</p>',
  '<h3>Suggestions</h3><p class="note">Ideas for <b>new features</b>, <b>new maps or cars</b>, or a problem you found: write it here and it goes straight to the owner. Every suggestion is read.</p>');
swap('placeholder="Your suggestion or the problem you found. For a site that doesn\'t work, put its address."',
  'placeholder="Example: a map with a giant loop, or a button to restart the race"');
swap('  function open(input) {\n', '  function open(input) {\n    if (gameOnly) return;\n');
swap('  function closeTab(t) {\n', '  function closeTab(t) {\n    if (gameOnly) return;\n');
swap('  function newTab(input, tabMode, background) {\n',
  '  var gameOnly = false;\n  function newTab(input, tabMode, background) {\n    if (gameOnly && tabs.length) return active();\n');
// Its own name instead of the app's.
s = s.replace(/<!--\n  Simple Proxy: one self-contained file\.[\s\S]*?-->/, '<!-- ' + NAME + ' launcher -->');
if (/Simple Proxy: one self-contained file/.test(s)) throw new Error('header comment not replaced');
swap(`renderMessage(t, "Couldn't load that page",
        (err && err.message ? err.message : String(err)) +
        '. If this keeps happening, check the server and password with "Change server" in Settings (Alt+S) → Technical.');`,
  `renderMessage(t, "The game couldn't start",
        'Refresh the page to try again. If the game server is down, the page uses a public relay instead, which can take a few tries. (' +
        (err && err.message ? err.message : String(err)) + ')');`);
swap('<h1>Simple Proxy</h1>', '<h1>' + NAME + '</h1>');
s = s.replace(/<a class="gh"[^>]*href="https:\/\/github\.com\/pratheek3567\/Simple-Proxy"[\s\S]*?<\/a>/g, '');
swap("(t.title ? t.title + ' · ' : '') + 'Simple Proxy'", JSON.stringify(NAME));
swap('Simple Proxy opens websites inside this page.', NAME + '.');
swap("Enter your Simple Proxy server's address", "Enter the server's address");
swap('your Simple Proxy server.', 'the server.');
swap("'A new version of Simple Proxy is out. Settings (Alt+S) → About to update.'", "''");
swap("var name = 'Simple Proxy.html';", 'var name = ' + JSON.stringify(NAME + '.html') + ';');
// The game page never loads the experimental engines, so their credit line isn't needed here.
s = s.replace(/<div class="srow"><div class="what"><b>Experimental engines<\/b>.*?Simple Proxy repository\.<\/span><\/div><\/div>/, '');
s = s.replace('placeholder="https://simple-proxy-xxxx.onrender.com (or empty)"', 'placeholder="https://"');
if (/Simple Proxy|Simple-Proxy/.test(s)) {
  const m = s.match(/.{0,60}Simple.Proxy.{0,60}/);
  throw new Error('still mentions the app: ' + (m && m[0]));
}

/* ---- graphics and shortcuts ---- */
// Shortcuts here: hide screen, full screen, mute, settings and graphics, each one changeable
// in Settings → Keyboard shortcuts. No tabs, home screen or address bar.
swap("    ['hide', 'b', 'Hide screen (choose what it does below)'],\n  ];",
     "    ['hide', 'b', 'Hide screen (choose what it does below)'],\n    ['graphics', 'g', 'Graphics: Fast, Normal or Sharp'],\n  ];");
swap('  var KEYS_ONLY = null;', "  var KEYS_ONLY = ['hide', 'full', 'mute', 'settings', 'graphics'];");
swap('  var KEYS_TABS = true;', '  var KEYS_TABS = false;');
swap("    ['mute', 'm', 'Mute or unmute the tab'],", "    ['mute', 'm', 'Mute or unmute the game'],");
swap("w2.textContent = 'Close Settings, Owner games or Apple Catcher';", "w2.textContent = 'Close Settings';");
// The hide screen's website opens in place of this page (there are no other tabs here).
swap("if (hide.action === 'url' && hide.url.trim() && configured) { open(hide.url.trim()); return; }",
  "if (hide.action === 'url' && hide.url.trim()) { var hu = hide.url.trim(); location.href = /^https?:\\/\\//i.test(hu) ? hu : 'https://' + hu; return; }");
swap("var hit = (ctrl && !alt && (low === 'l' || low === 'f')) ||", 'var hit =');
const QKEY = 'simpleProxyCurl.' + G.keys + 'Quality';
swap('  // What each shortcut does. A copy of this file made for one game adds its own.\n',
`  var QUALITY = { fast: 0.75, normal: 1, sharp: Math.max(1.5, window.devicePixelRatio || 1) };
  // Chromebooks and other low-power computers start on Fast (it can be changed any time).
  var LOW_DEVICE = /CrOS/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  var quality = QUALITY[load(${JSON.stringify(QKEY)})] ? load(${JSON.stringify(QKEY)}) : LOW_DEVICE ? 'fast' : 'normal';
  window.__spGameDpr = QUALITY[quality];
  var qTimer = 0;
  function showQuality(ms) {
    var box = $('gq');
    document.querySelectorAll('#gq button, #setQuality button').forEach(function (b) { b.classList.toggle('on', b.dataset.q === quality); });
    box.classList.remove('fade');
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { box.classList.add('fade'); }, ms || 4000);
  }
  function setQuality(q) {
    if (!QUALITY[q]) return;
    quality = q; store(${JSON.stringify(QKEY)}, q);
    window.__spGameDpr = QUALITY[q];
    tabs.forEach(function (t) { if (t.doc && t.doc.alive) t.doc.send({ sp: t.doc.token, op: 'dpr', v: QUALITY[q] }); });
    showQuality();
    toast('Graphics: ' + q.charAt(0).toUpperCase() + q.slice(1) + (q === 'sharp' ? '. If it lags, pick Normal or Fast.' : ''));
  }
  function gameKeyboard() { tabs.forEach(function (t) { try { if (t.frame) t.frame.contentWindow.focus(); } catch (x) {} }); }
  $('gq').addEventListener('click', function (e) {
    var q = e.target && e.target.dataset && e.target.dataset.q;
    if (!q) return;
    setQuality(q);
    gameKeyboard();
  });
  function openSuggest(e) { if (e) e.preventDefault(); openSettings('suggest'); setTimeout(function () { var t = $('suggText'); if (t) t.focus(); }, 50); }
  $('gqSug').addEventListener('click', openSuggest);
  $('credSug').addEventListener('click', openSuggest);
  $('setQuality').addEventListener('click', function (e) { var q = e.target && e.target.dataset && e.target.dataset.q; if (q) setQuality(q); });
  $('setFull').addEventListener('click', function () { closeSettings(); toggleFull(); });
  $('setMute').addEventListener('click', function () { var t = active(); setMuted(t, !(t || {}).muted); this.textContent = (t || {}).muted ? 'Unmute' : 'Mute'; });
  // What each shortcut does. A copy of this file made for one game adds its own.
`);
swap('    hide: function () { hideScreen(); },\n  };',
     "    hide: function () { hideScreen(); },\n    graphics: function () { var order = ['fast', 'normal', 'sharp']; setQuality(order[(order.indexOf(quality) + 1) % order.length]); },\n  };");
swap('topUrl: top.url, topOrigin: top.origin,', 'topUrl: top.url, topOrigin: top.origin, dpr: window.__spGameDpr || 0, lite: LOW_DEVICE ? 1 : 0,');
swap("else if (d.op === 'inspect') inspectPage(String(d.src), typeof d.code === 'string' ? d.code : '');",
  "else if (d.op === 'inspect') inspectPage(String(d.src), typeof d.code === 'string' ? d.code : '');\n" +
  "      else if (d.op === 'dpr') { spDpr = +d.v || 0; try { W.dispatchEvent(new Event('resize')); } catch (e) {} }");

/* ---- inside the game's page ---- */
swap('    var EP = Event.prototype, realPD = EP.preventDefault;',
`    // The game draws at the chosen sharpness (window.devicePixelRatio is what it reads).
    var spDpr = +CFG.dpr || 0;
    // On low-power computers: no edge smoothing, and ask for the faster graphics chip.
    if (CFG.lite) try {
      var realGC = W.HTMLCanvasElement.prototype.getContext;
      W.HTMLCanvasElement.prototype.getContext = function (kind, o) {
        if (/^(webgl2?|experimental-webgl)$/.test(kind)) o = Object.assign({}, o || {}, { antialias: false, powerPreference: 'high-performance' });
        return realGC.call(this, kind, o);
      };
    } catch (e) {}
    try {
      var dprDesc = Object.getOwnPropertyDescriptor(W, 'devicePixelRatio') || Object.getOwnPropertyDescriptor(Object.getPrototypeOf(W), 'devicePixelRatio');
      var realDpr = function () { try { return dprDesc && dprDesc.get ? dprDesc.get.call(W) : 1; } catch (e) { return 1; } };
      defProp(W, 'devicePixelRatio', { get: function () { return spDpr || realDpr(); }, configurable: true });
    } catch (e) {}
    // Keys can get stuck held down when a key-up never arrives (the page lost the keyboard
    // for a moment), so the car keeps braking or reversing. Let go of every key the game
    // thinks is held whenever the page loses the keyboard.
    (function () {
      var held = new Map();
      W.addEventListener('keydown', function (e) {
        if (e.isTrusted) held.set(e.code || e.key, { key: e.key, code: e.code, keyCode: e.keyCode, target: e.target });
      }, true);
      W.addEventListener('keyup', function (e) { held.delete(e.code || e.key); }, true);
      function letGo() {
        if (!held.size) return;
        var keys = Array.from(held.values()); held.clear();
        keys.forEach(function (k) {
          var ev = new KeyboardEvent('keyup', { key: k.key, code: k.code, bubbles: true, cancelable: true });
          try { Object.defineProperty(ev, 'keyCode', { get: function () { return k.keyCode; } }); Object.defineProperty(ev, 'which', { get: function () { return k.keyCode; } }); } catch (e) {}
          try { (k.target && k.target.isConnected ? k.target : W).dispatchEvent(ev); } catch (e) {}
        });
      }
      W.addEventListener('blur', letGo);
      D.addEventListener('visibilitychange', function () { if (D.hidden) letGo(); });
    })();
    var EP = Event.prototype, realPD = EP.preventDefault;`);

/* ---- public: no password, the server's game-only relay ---- */
// Online play uses ports other than 80 and 443: public relays that allow them come first.
swap('var PREFER_ALL_PORTS = false;', 'var PREFER_ALL_PORTS = true;');
swap('  var configured = !!server && !!token;',
  '  // Public game page: no password. The server only lets this page reach the game.\n' +
  '  server = ' + JSON.stringify(SERVER) + '; token = "";\n' +
  '  relayCustom = ' + JSON.stringify(SERVER.replace(/^http/, 'ws') + '/wisp/game/') + ';\n' +
  '  var configured = true;');
swap('pwGate = checkPassword(server, token, OFFLINE)', 'pwGate = Promise.resolve(null)');
// A VPN set up in the main proxy file (same storage when both open from the computer) isn't used here.
swap('var proxy = opts.proxy !== undefined ? opts.proxy : await vpnProxy();', 'var proxy = null;');

/* ---- fast downloads of the game's own files, kept in the browser after the first time ---- */
swap('  async function curlFetch(url, opts, retried) {\n',
`  var GAME_FILES = ${G.files};
  var GAME_CACHE = ${JSON.stringify(G.cache)};
  // Copies saved by older versions could still be packed; throw them away.
  try { if (window.caches) ${JSON.stringify(G.oldCaches)}.forEach(function (n) { caches.delete(n).catch(function () {}); }); } catch (e) {}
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
    if (GAME_FILES.test(url)) await ensureServer();
    if (!serverDown && GAME_FILES.test(url) && !(opts && opts.method && !/^GET$/i.test(opts.method)) && !(opts && opts.headers && (opts.headers.Range || opts.headers.range))) {
      try { return await fastFetch(url); } catch (e) {
        if (DEBUG) console.log('[simple-proxy] fast download failed, using the relay:', e && e.message);
        // The server used up its monthly game allowance: use a public relay instead.
        if (e && /limit/i.test(e.message)) { markServerDown('game limit'); await refreshTicket(); }
      }
    }
`);

// For testing against a pretend game on this computer.
if (process.env.TEST_FILES) {
  const i = s.indexOf('var GAME_FILES = /'), j = s.indexOf('\n', i);
  if (i < 0) throw new Error('GAME_FILES not found');
  s = s.slice(0, i) + 'var GAME_FILES = { test: function (u) { return String(u).indexOf(' + JSON.stringify(process.env.TEST_FILES) + ') === 0; } };' + s.slice(j);
}
fs.writeFileSync(outFile, s);
console.log('written', outFile, (Buffer.byteLength(s) / 1048576).toFixed(2) + ' MB');
