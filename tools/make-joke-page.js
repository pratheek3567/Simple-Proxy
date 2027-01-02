// Makes the "Totally Legit Proxy" joke page (not in any repo) from the built
// Simple Proxy file. It is the same app (tabs, home screen, bookmarks, history, shortcuts)
// with its own look and no Settings (everything stays as it is to begin with), except that every website opens a rickroll. The one site that really loads is
// taggame.io, through the server's taggame-only relay (no password; it can't reach anything else).
// Usage: node tools/make-joke-page.js . <output file> [server address]
//        (run "node tools/build.js" first)
'use strict';
const fs = require('fs');
const path = require('path');
const [repo, outFile, serverArg] = process.argv.slice(2);
const SERVER = (serverArg || 'https://simple-proxy-production-d7b6cc76.up.railway.app').replace(/\/+$/, '');
const NAME = 'Totally Legit Proxy';
const RICK_GIF = 'https://mybestproject.netlify.app/static/media/rickroll2.0d9d7c2a.gif';
const RICK_MP3 = 'https://mybestproject.netlify.app/static/media/rickroll.a05b51b1.mp3';
let s = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');

function swap(from, to, all) {
  const n = s.split(from).length - 1;
  if (!n || (!all && n !== 1)) throw new Error('hook not found once: ' + from.slice(0, 80));
  s = s.split(from).join(to);
}

/* ---- its own settings, so it never mixes with Simple Proxy opened from the same place ---- */
s = s.split('simpleProxyCurl.').join('legitProxy.');
s = s.split("'simpleProxy").join("'legitProxy");   // its databases too

/* ---- only taggame.io works, through the server's taggame relay ---- */
// This page has the tab strip too, so the address label sits in it like in Simple Proxy.
swap("    if (HERE_APP !== 'sp') { el.hidden = false; el.style.top = '8px'; return; }\n", '');
swap("var mode = load(KEY.mode) === 'server' ? 'server' : 'curl';", "var mode = 'curl';");
swap("var expEngine = EXP_NAMES[load(KEY_EXP)] ? load(KEY_EXP) : '';", "var expEngine = '';");
swap('  var configured = !!server && !!token;',
  '  // No password: the server\'s taggame relay only reaches taggame.io (and its fonts and scripts).\n' +
  '  server = ' + JSON.stringify(SERVER) + '; token = "";\n' +
  '  relayCustom = ' + JSON.stringify(SERVER.replace(/^http/, 'ws') + '/wisp/tag/') + ';\n' +
  '  var configured = true;');
swap('pwGate = checkServers(server, token, OFFLINE)', 'pwGate = Promise.resolve(null)');
swap('  async function vpnProxy(t) {\n', '  async function vpnProxy(t) {\n    return null;\n');
// Full mode, Ultraviolet and Scramjet would need the owner's password: everything opens in
// Private mode, where go() rickrolls every site but taggame.io.
swap('  function openServer(t, url) {\n',
  '  function openServer(t, url) {\n    t.mode = "curl"; t.exp = null; frameFor(t); render(); return go(t, { url: url }, true);\n');
swap('  function openIn(t, url, way) {\n', '  function openIn(t, url, way) {\n    way = "curl";\n');
// It isn't published anywhere, so it can't look for a newer copy of itself.
swap("var UPDATE_AUTO = true;", 'var UPDATE_AUTO = false;');
swap("var UPDATE_GIT = 'https://raw.githubusercontent.com/pratheek3567/Simple-Proxy/main/';", "var UPDATE_GIT = '';");
swap("var GIT_COPY = 'https://cdn.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/';", "var GIT_COPY = '';");
swap("})('', {\"id\":", "})('Legit', {\"id\":");   // (files opened from one computer share their storage)
swap('<button type="button" class="ghost" id="updBtn">Check for updates</button>', '<button type="button" class="ghost" id="updBtn" hidden></button>');
swap("var SUGGEST_FROM = 'proxy';", "var SUGGEST_FROM = 'tag';");
swap("var HERE_APP = 'sp';", "var HERE_APP = 'tag';");

/* ---- no Settings: everything is what it is to begin with ---- */
// What an older copy of this page saved there is forgotten.
swap("  var server = load(KEY.server) === null ? SERVERS[0] : normalizeServer(load(KEY.server));",
  "  'mode relay server scripts engine vpn adblock backup serverPin hide atOnce autoFix tabCache copies exp game gameAuto home keys keysOn letters light netLog pieces menu netWorker ocr ocrLang ownEngine pdf pictures webrtc servers several quick skin spell sw syncCode syncState transport way ua uaOwn fromHeaders keepData bmBar icons keepTabs boot snow'" +
  ".split(' ').forEach(function (k) { store('legitProxy.' + k, null); });\n" +
  "  var server = load(KEY.server) === null ? SERVERS[0] : normalizeServer(load(KEY.server));");
// Games have their own server first.
swap("var SERVERS = ['https://132-226-102-167.sslip.io', DEFAULT_SERVER, ", "var SERVERS = [DEFAULT_SERVER, 'https://132-226-102-167.sslip.io', ");
swap('  function openSettings(pane) {\n', '  function openSettings(pane) {\n    return;\n');
swap('  var KEYS_ONLY = null;', "  var KEYS_ONLY = SHORTCUTS.map(function (s) { return s[0]; }).filter(function (a) { return a !== 'settings' && a !== 'vpn'; });");
// Its buttons, the VPN's and the home screen's Customize. (The page's scripts look for them, so they're only hidden.)
swap('\n</style>\n</head>', '\n#setBtn, #setOpenHome, #vpnBtn, #homeCustom, #homeEdit, #newsLine, #settingsPage { display:none !important; }\n</style>\n</head>');
{ const i = s.indexOf('<p class="keys">Shortcuts: '), j = s.indexOf('</p>', i); if (i < 0 || j < 0) throw new Error('the shortcuts line is gone');
  const old = s.slice(i + '<p class="keys">'.length, j);
  s = s.slice(0, i) + '<p class="keys">Shortcuts: <kbd>Alt</kbd>+<kbd>T</kbd> new tab · <kbd>Alt</kbd>+<kbd>W</kbd> close tab · <kbd>Alt</kbd>+<kbd>B</kbd> hide screen<span hidden>' + old + '</span>' + s.slice(j); }
// The site buttons stay as they are: no Add, and a right click only opens one in a new tab.
swap('    box.appendChild(add);\n', '');
swap("], ['Change', '', false, function () { setSiteEdit(true); editSite(i); }], ['Remove', '', false, function () { l.splice(i, 1); saveSites(l); }]]", ']]');
// Messages leave out the sentence that sends you to Settings.
const noSet = (v) => '    ' + v + " = String(" + v + " || '').replace(/[^.!?]*\\bSettings\\b[^.!?]*[.!?]*/g, '').trim() || " + v + ";\n";
swap('  function toast(text, exact) {\n', '  function toast(text, exact) {\n' + noSet('text'));
swap('  function renderMessage(t, title, text) {\n', '  function renderMessage(t, title, text) {\n' + noSet('text'));
{ const n = s.length; s = s.replace(/\[\['Tell the owner', function \(\) \{ endFix\(true\); openSettings\('suggest'\);.*?\}\], (?=\['Close')/, '['); if (s.length === n) throw new Error('Tell the owner not found'); }

/* ---- the rickroll ---- */
swap('  async function go(t, req, push, how) {\n',
`  function legitOk(u) { try { return /(^|\\.)taggame\\.io$/i.test(new URL(u).hostname); } catch (e) { return false; } }
  var ROASTS = [
    'you really tried to go to "%" on a tag game proxy 💀',
    'breaking news: "%" is NOT taggame.io',
    'bro really typed "%" expecting something else',
    'attempt #N ("%"): still rickrolled. crazy how that works.',
    'there is literally a giant yellow button for taggame.io on the home screen',
  ];
  function rickroll(t, url, push) {
    var n = (+load('legitProxy.rolled') || 0) + 1; store('legitProxy.rolled', String(n));
    var shown = String(url).replace(/^https?:\\/\\//, '').replace(/\\/$/, '').slice(0, 60);
    var roast = ROASTS[n % ROASTS.length].replace('#N', '#' + n).replace('%', shown);
    freeBlobs(t);
    t.title = 'Never Gonna Give You Up'; t.rick = true;
    if (push) pushHistory(t, { url: url });
    render();
    setFrame(t, '<!DOCTYPE html><meta charset="utf-8"><body style="margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;' +
      'background:repeating-linear-gradient(45deg,#ff00cc 0 24px,#ffee00 24px 48px);font-family:Comic Sans MS,Chalkboard SE,Arial,sans-serif;text-align:center;padding:16px">' +
      '<h1 style="margin:0;font-size:34px;background:#000;color:#ffee00;padding:6px 16px;border:4px ridge #ff00cc">GET RICKROLLED 🕺</h1>' +
      '<p style="margin:0;background:#fff;border:3px dashed #000;padding:6px 12px;font-size:16px">' + esc(roast) + '</p>' +
      '<img src="${RICK_GIF}" alt="Never Gonna Give You Up" style="max-width:min(480px,90vw);border:6px outset #00ffff;background:#000">' +
      '<p style="margin:0;background:#000080;color:#fff;padding:4px 10px;font-size:13px">victims rickrolled on this computer: <b>' + n + '</b> · the only site that works here is taggame.io</p>' +
      '<a href="https://taggame.io/game/tag/" style="font-size:20px;font-weight:900;color:#000;background:linear-gradient(90deg,#ffdd00,#ff9900,#ffdd00);border:4px outset #fff066;padding:8px 18px;text-decoration:none">★ PLAY TAG GAME INSTEAD ★</a>' +
      '</body>', null);
    var a = $('legitRick');
    if (a && !t.muted) { try { a.currentTime = 0; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  }
  // The song stops when you leave the rickroll (another tab, Home, or a real page).
  setInterval(function () {
    var a = $('legitRick'), t = active();
    var on = t && t.rick && t.frame && !t.muted && document.body.contains(t.frame) && t.frame.offsetParent !== null;
    if (a && !on && !a.paused) a.pause();
  }, 400);
  async function go(t, req, push, how) {
    if (!legitOk(req.url)) { ++t.navId; t.url = req.url; setLoading(t, ''); return rickroll(t, req.url, push); }
    t.rick = false;
`);

/* ---- names ---- */
swap('<title>Simple Proxy</title>', '<title>TOTALLY LEGIT PROXY v0.0.1 (NOT A TRAP)</title>');
s = s.replace(/<!--\n  Simple Proxy: one self-contained file\.[\s\S]*?-->/, '<!-- Totally Legit Proxy (a joke: only taggame.io works, everything else is a rickroll) -->');
swap('<h1>Simple Proxy</h1>', '<h1>Totally Legit Proxy</h1>');
{ const i = s.indexOf('<div class="titlerow"><h1>Totally Legit Proxy</h1>'), j = s.indexOf('</div>', i) + 6; if (i < 0 || j < 6) throw new Error('titlerow not found');
  s = s.slice(0, j) + '\n    <button type="button" id="legitTag" title="The only site that actually works here">★ PLAY TAG GAME (taggame.io) — THE ONLY SITE THAT ACTUALLY WORKS ★</button>' + s.slice(j); }
swap("var name = 'Simple Proxy.html';", "var name = 'Totally Legit Proxy.html';");
swap('<b>Source code</b><span>Updates, instructions and the server.</span>', '<b>Tag Game</b><span>The one website that works here.</span>');
s = s.replace(/ *<div class="srow"><div class="what"><b>Experimental engines<\/b>.*\n/, '');   // not used here
s = s.split('https://github.com/pratheek3567/Simple-Proxy').join('https://github.com/pratheek3567/Tag-Game');
s = s.split('pratheek3567/Simple-Proxy').join('pratheek3567/Tag-Game');
s = s.split('Simple Proxy').join(NAME);
{ const m = s.match(/.{0,60}Simple[ -]Proxy.{0,60}/); if (m) throw new Error('still mentions the app: ' + m[0]); }
swap('<div class="toast" id="toast" hidden></div>',
  '<div class="toast" id="toast" hidden></div>\n' +
  '<div id="legitTicker"><span>✅ 100% legit ✅ totally safe ✅ every site works (trust) ✅ not a rickroll ✅ only taggame.io works but that\'s none of your business ✅ ' +
  'v0.0.1 ✅ made by a professional ✅</span></div>\n' +
  '<audio id="legitRick" loop preload="auto" src="' + RICK_MP3 + '"></audio>');
swap('  function open(input) {\n',
  '  $("legitTag").addEventListener("click", function () { open("https://taggame.io/game/tag/"); });\n  function open(input) {\n');

/* ---- the look: only the styles change ---- */
swap('\n</style>\n</head>', `
/* ===== Totally Legit Proxy look ===== */
:root, html[data-skin] { --bg:#c8c4bc; --card:#e4e0d8; --line:#7f7f7f; --hover:#ffff99; --text:#000; --muted:#333;
  --accent:#000080; --onaccent:#ffff00; --rail:#c0c0c0; --well:#fff; --paper:#ffff99; --ink:#000; --cord:#ff00cc; --ok:#007a00; --warn:#8a5a00; --bad:#c00000; --cs:light; color-scheme:light; }
html, body { font-family: "Comic Sans MS", "Chalkboard SE", "Trebuchet MS", Arial, sans-serif !important; }
body { background: #c8c4bc url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Crect width='4' height='4' fill='%23bdb8ae'/%3E%3C/svg%3E") !important; }
button, input, select, textarea { font-family: inherit !important; border-radius: 0 !important; }
button { background: #dfdfdf !important; color: #000 !important; border: 2px outset #fff !important; box-shadow: none !important; }
button:active { border-style: inset !important; }
button.ghost { background: #c0c0c0 !important; }
input, select, textarea { background: #fff !important; color: #000 !important; border: 2px inset #fff !important; font-family: "Courier New", monospace !important; }
#chrome, #tabs, #bar, .bar, #barForm { background: #c0c0c0 !important; color: #000 !important; border-color: #7f7f7f !important; }
#tabs .tab { background: #d4d0c8 !important; color: #000 !important; border: 2px outset #fff !important; border-radius: 0 !important; }
#tabs .tab.active { background: #ffff99 !important; border-style: inset !important; font-weight: bold; }
h1 { font-family: "Impact", "Arial Black", sans-serif !important; letter-spacing: 1px; color: #ff00cc !important;
  text-shadow: 2px 2px 0 #00ffff, 4px 4px 0 #000; }
main h1 { background: none !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; }
main h1::before, main h1::after { display: none !important; }
h2, h3, h4 { color: #000080 !important; }
a { color: #0000ee !important; }
.scard, .card, #settingsPage .spane, .toast, #tabMenu, #speedPanel { background: #e4e0d8 !important; color: #000 !important; border: 2px outset #fff !important; border-radius: 0 !important; }
#settingsPage .scard, #settingsPage .spane { padding: 8px 14px !important; }
.toast { background: #fff3cd !important; font-family: "Courier New", monospace !important; }
#legitTag { display: block; box-sizing: border-box; white-space: normal; line-height: 1.3; height: auto !important; margin: 10px auto; max-width: 640px; width: 100%; padding: 10px 16px !important; font-size: 17px !important; font-weight: 900;
  background: linear-gradient(90deg, #ffdd00, #ff9900, #ffdd00) !important; border: 3px outset #fff066 !important; cursor: pointer; }
#legitTag:hover { filter: brightness(1.06); }
#legitTicker { position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; background: #000080; color: #ffff00; font-size: 12px; padding: 2px 0;
  overflow: hidden; white-space: nowrap; pointer-events: none; }
#legitTicker span { display: inline-block; padding-left: 100%; animation: legitSlide 25s linear infinite; }
@keyframes legitSlide { from { transform: translateX(0); } to { transform: translateX(-100%); } }
</style>
</head>`);

fs.writeFileSync(outFile, s);
console.log('written', outFile, (Buffer.byteLength(s) / 1048576).toFixed(2) + ' MB');
