// Makes a public game page (Madalin Stunt Cars 2 or 3, or Madalin Cars Multiplayer) from the built
// Simple Proxy file: no password, uses the server's game-only relay, and downloads the game's
// files through the server's fast game-file door (kept in the browser after the first time).
// Usage: node tools/make-game-page.js . <output file> [server address] [msc2|msc3|mcm]
//        (run "node tools/build.js" first)
// The server needs GAME_SITES set to the address the page will run from.
'use strict';
const fs = require('fs');
const path = require('path');
const { icons } = require('./icons');
const { withoutEpoxy, withoutPdf } = require('./engines');
const [repo, outFile, serverArg, gameArg] = process.argv.slice(2);
const SERVER = (serverArg || 'https://simple-proxy-production-d7b6cc76.up.railway.app').replace(/\/+$/, '');

const GAMES = {
  msc2: {
    name: 'Madalin Stunt Cars 2',
    url: 'https://www.madalingames.com/wp-content/uploads/games/webgl/M/MSC2-files/041/MSC2-WEBGL/',
    files: String.raw`/^https:\/\/www\.madalingames\.com\/wp-content\/uploads\/games\/webgl\//i`,
    cache: 'msc2-files-v3', oldCaches: ['msc2-files-v1', 'msc2-files-v2'], keys: 'game',
    auto: 'AutoGraphics',   // "simpleProxyCurl.gameAuto" is Simple Proxy's own: its Apple Catcher setting
    play: 'https://madalin-cars.vercel.app/msc2',
    file: 'https://raw.githubusercontent.com/pratheek3567/Madalin-Cars/main/Madalin%20Stunt%20Cars%202.html',
  },
  msc3: {
    name: 'Madalin Stunt Cars 3',
    url: 'https://www.madalingames.com/wp-content/uploads/games/webgl/M/msc3-files/005/msc3-webgl/',
    files: String.raw`/^https:\/\/www\.madalingames\.com\/wp-content\/uploads\/games\/webgl\//i`,
    cache: 'msc3-files-v1', oldCaches: [], keys: 'msc3',
    // Fetched while the menu is up, in this order: what the garage needs, then the first map.
    ahead: '[/duplicateassetisolation/, /unitybuiltinshaders/, /scene1game/]',
    // The main one ("USE THIS VERSION", at the main address).
    play: 'https://madalin-cars.vercel.app/',
    file: 'https://raw.githubusercontent.com/pratheek3567/Madalin-Cars/main/Madalin%20Stunt%20Cars%20(USE%20THIS%20VERSION).html',
  },
  mcm: {
    name: 'Madalin Cars Multiplayer',
    url: 'https://madalin-cars-multiplayer.netlify.app/',
    files: String.raw`/^https:\/\/madalin-cars-multiplayer\.netlify\.app\//i`,
    cache: 'mcm-files-v1', oldCaches: [], keys: 'mcm',
    // A friend's copy of the game. The page around it has the same settings as the other one.
    by: 'a friend',
    file: 'https://raw.githubusercontent.com/pratheek3567/Madalin-Cars/main/Madalin%20Cars%20multiplayer.html',
  },
};
// What the controller's buttons press, from each game's own key list (its keyboard button on a map):
// [name, what it does, the key, the button it's on to begin with]. Buttons: 0 A, 1 B, 2 X, 3 Y,
// 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 and 11 the sticks, 12 to 15 the D-pad.
const MSC_KEYS = [
  ['nitro', 'Nitro', 'ShiftLeft', 0], ['hand', 'Handbrake', 'Space', 1], ['reset', 'Reset the car', 'KeyR', 2], ['camera', 'Camera', 'KeyC', 3],
  ['gearDown', 'Gear down (manual gears)', 'PageDown', 4], ['gearUp', 'Gear up (manual gears)', 'PageUp', 5], ['gears', 'Automatic or manual gears', 'KeyG', null],
  ['start', 'Back to the start', 'KeyY', 13], ['police', 'Police lights', 'KeyH', 12], ['mirror', 'Rear view mirror', 'KeyM', 10],
  ['top', 'Top view', 'KeyT', null], ['engine', 'Engine sound', 'KeyJ', null],
];
const PAD_KEYS = {
  msc2: MSC_KEYS, msc3: MSC_KEYS,
  mcm: [
    ['nitro', 'Nitro', 'KeyF', 0], ['hand', 'Handbrake', 'Space', 1], ['reset', 'Reset the car', 'KeyR', 2], ['camera', 'Camera', 'KeyC', 3],
    ['gearDown', 'Gear down', 'ControlLeft', 4], ['gearUp', 'Gear up', 'ShiftLeft', 5],
    ['start', 'Back to the start', 'KeyB', 13], ['police', 'Police lights', 'KeyH', 12], ['mirror', 'Rear view mirror', 'KeyM', 10],
    ['top', 'Map from above', 'KeyT', null], ['engine', 'Engine on or off', 'KeyI', null], ['sound', 'Engine sound', 'KeyJ', null], ['units', 'KM/H or MPH', 'KeyU', null],
  ],
};
// The new parts, each in its own file in tools/game/.
const part = (n) => icons(fs.readFileSync(path.join(__dirname, 'game', n), 'utf8').replace(/\r\n/g, '\n'));
const G = GAMES[gameArg || 'msc2'];
if (!G) throw new Error('unknown game: ' + gameArg);
const GAME = process.env.TEST_GAME || G.url;
const PLAY_URL = process.env.PLAY_URL === undefined ? (G.play || '') : process.env.PLAY_URL;
const NAME = G.name;
// These pages only carry curl with OpenSSL: the game's files come through the server's own door anyway.
let s = withoutPdf(withoutEpoxy(fs.readFileSync(path.join(repo, 'index.html'), 'utf8')));

function swap(from, to, all) {
  const n = s.split(from).length - 1;
  if (!n || (!all && n !== 1)) throw new Error('hook not found once: ' + from.slice(0, 80));
  s = s.split(from).join(to);
}

// Left out: the PDF viewer, reading text in pictures, Apple Catcher, and the app's own letters and password.
const drop = (what, put) => { const n = s.length; s = s.replace(what, () => put); if (s.length === n) throw new Error('nothing to leave out: ' + what); };
drop(/var PDF_VIEWER = "(?:[^"\\]|\\.)*";/, "var PDF_VIEWER = '';");
drop(/var OCR_LANGS = \[.*\];/, 'var OCR_LANGS = [];');
drop(/var GAME_APPLE = '[A-Za-z0-9+/=]+';/, "var GAME_APPLE = '';");
drop(/  @font-face \{ font-family:"Space Grotesk";[^}]*\}\n/, '');
drop(/var PW_CHECK = \{[^}]*\};/, 'var PW_CHECK = null;');
swap("pdfOwn = load(KEY_PDF) !== '0'", 'pdfOwn = false');
swap("ocrOn = load(KEY_OCR) !== '0'", 'ocrOn = false');
swap("var gameOn = load(KEY_GAME) !== '0';", 'var gameOn = false;');

/* ---- just the game: no tabs or menus, opens straight into it ---- */
swap('<title>Simple Proxy</title>', '<title>' + NAME + '</title>');
drop(/<link rel="icon"[^>]*>/, "<link rel=\"icon\" href=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%235b8cff'/%3E%3Cpath d='M9 23V9l7 8 7-8v14' fill='none' stroke='%23fff' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\">");
swap('\n</style>',
  '\nbody.only #chrome{display:none!important}\n' +
  'body.only #playBtn{display:none!important}\n' +
  '#credit{position:fixed;left:0;right:0;bottom:0;z-index:40;padding:6px 10px;text-align:center;font:12px system-ui,sans-serif;color:#ccc;' +
  'background:rgba(0,0,0,.55);transition:opacity .6s;pointer-events:none}\n' +
  '#credit a{color:#8ab4ff;pointer-events:auto}\n' +
  part('style.css').replace('__FPSLEFT__', gameArg === 'mcm' ? '96' : '42') +
  '.fade{opacity:0;pointer-events:none!important}\n</style>');
swap('<div class="toast" id="toast" hidden></div>',
  '<div class="toast" id="toast" hidden></div>\n' +
  '<noscript><div style="font:16px/1.5 system-ui,sans-serif;color:#fff;background:#111;padding:24px;position:fixed;inset:0;z-index:99">' +
  '<p><b>' + NAME + " can't start here: JavaScript is off for this file.</b></p>" +
  (PLAY_URL ? '<p>Play it online instead: <a style="color:#8ab4ff" href="' + PLAY_URL + '">' + PLAY_URL.replace(/^https?:\/\//, '') + '</a></p>' : '') +
  '<p>On a Chromebook, a file opened from the Files app\'s preview never runs JavaScript. Open the file in Chrome instead: ' +
  'right-click it in Files, then <b>Open with</b> → <b>Chrome</b>.</p></div></noscript>\n' +
  part('page.html') +
  '<div id="credit">Unofficial launcher. ' + (G.by ? NAME + ' is from ' + G.by + ', based on Madalin Games. ' : NAME + ' is made by Madalin Games. ') +
  '<a href="https://www.madalingames.com/" target="_blank" rel="noopener">madalingames.com</a>' +
  ' · <a href="#" id="credSug">Suggest a new feature or map</a> · <a href="#" id="credNews">What\'s new</a></div>');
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
swap('\n</style>', '\n#snav [data-pane=general], #snav [data-pane=tech], #snav [data-pane=exp], #snav [data-pane=privacy], #snav [data-pane=files], #setFind { display:none!important }\n' +
  'body.only #settingsPage { z-index:50 }\n#appleCard { display:none!important }\n' +
  '.qrow { display:flex; gap:6px; flex-wrap:wrap }\n.qrow button.on { background:var(--accent); border-color:var(--accent); color:#fff }\n</style>');
swap('<button type="button" data-pane="general" class="on">General</button>',
  '<button type="button" data-pane="graphics" class="on">Game</button>\n        <button type="button" data-pane="general">General</button>');
swap('        <section class="spane" data-pane="general">', part('settings.html') + '        <section class="spane" data-pane="general" hidden>');
// What's new: the game page's own list (tools/game/news.js).
swap('What was added to Simple Proxy, newest first.', 'What was added to this page, newest first.');
{
  const a = s.indexOf('  // Newest first. n goes up by one with each new entry'), b = s.indexOf('  var KEY_NEWS = ', a);
  if (a < 0 || b < 0) throw new Error('no news list');
  s = s.slice(0, a) + part('news.js') + s.slice(b);
}
swap("'simpleProxyCurl.newsSeen'", "'simpleProxyCurl." + G.keys + "NewsSeen'");
swap("    if (bookmarks.length || loadJson(KEY.history).length) return NEWS[0].n - 1;\n    store(KEY_NEWS, String(NEWS[0].n)); return NEWS[0].n;", "    return NEWS[0].n - 1;");
swap("  $('newsText').textContent = NEWS[0].line;\n", '');
swap("  var currentPane = 'general';", "  var currentPane = 'graphics';");
// Done (or Alt+S again) goes back to the game, with the keyboard.
swap('  function closeSettings() {\n', '  function closeSettings() {\n' +
  '    if (gameOnly && settingsOpen) setTimeout(function () { tabs.forEach(function (t) { try { if (t.frame) t.frame.contentWindow.focus(); } catch (x) {} }); }, 0);\n');
// Updates come from where this page is published.
swap("var UPDATE_FROM = '';", 'var UPDATE_FROM = ' + JSON.stringify(G.file || '') + ';');
swap("var UPDATE_GIT = 'https://raw.githubusercontent.com/pratheek3567/Simple-Proxy/main/';", "var UPDATE_GIT = '';");
swap("var UPDATE_API = 'https://api.github.com/repos/pratheek3567/Simple-Proxy/contents/';", "var UPDATE_API = '';");
swap("each time you open Simple Proxy.", "each time you open this page.");
swap("keep using Simple Proxy, and", "keep using this page, and");
swap("var GIT_COPY = 'https://cdn.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/';", "var GIT_COPY = '';");
// An update is kept in the browser under this game's own name (files opened from one computer share their storage).
swap("})('', {\"id\":", "})('" + G.keys + "', {\"id\":");
swap("dropDb('simpleProxyNewer'));\n", "dropDb('simpleProxyNewer'));\n    if (GAME.keys) jobs.push(dropDb('simpleProxyNewer' + GAME.keys));\n");
// Suggestions say which page they came from.
swap("var SUGGEST_FROM = 'proxy';", 'var SUGGEST_FROM = ' + JSON.stringify(G.keys) + ';');
// The address label sat on the game's "Back To CarSelect" button: here it goes to the bottom left,
// next to the FPS counter (Madalin Cars Multiplayer has a button of its own in that corner).
swap("if (HERE_APP !== 'sp') { el.hidden = false; el.style.top = '8px'; return; }",
  "el.hidden = false; el.style.top = 'auto'; el.style.bottom = '8px'; el.style.left = '" + (gameArg === 'mcm' ? 62 : 8) + "px'; return;");
// Says it's open.
swap("var HERE_APP = 'sp';", "var HERE_APP = 'msc';");
// The suggestions pane is about the game: new features, maps, problems.
swap('<h3>Suggestions</h3><p class="note">Ideas, problems, a site that doesn\'t work: write it here and it goes straight to the owner.</p>',
  '<h3>Suggestions</h3><p class="note">Ideas for <b>new features</b>, <b>new maps or cars</b>, or a problem you found: write it here and it goes straight to the owner. Every suggestion is read.</p>');
swap('placeholder="Your suggestion or the problem you found. For a site that doesn\'t work, put its address."',
  'placeholder="Example: a map with a giant loop, or a button to restart the race"');
swap('  function open(input) {\n', '  function open(input) {\n    if (gameOnly) return;\n');
swap('  function closeTab(t) {\n', '  function closeTab(t) {\n    if (gameOnly) return;\n');
swap('  function newTab(input, tabMode, background, exp) {\n',
  '  var gameOnly = false;\n  function newTab(input, tabMode, background, exp) {\n    if (gameOnly && tabs.length) return active();\n');
// Its own name instead of the app's.
s = s.replace(/<!--\n  Simple Proxy: one self-contained file\.[\s\S]*?-->/, '<!-- ' + NAME + ' launcher -->');
if (/Simple Proxy: one self-contained file/.test(s)) throw new Error('header comment not replaced');
swap(`renderMessage(t, "Couldn't load that page",
        (err && err.message ? err.message : String(err)) +
        (relayCustom && !relayOnServer() ? '. Try again in a moment. If this keeps happening, pick another relay in Settings (Alt+S) → Technical.'
          : '. If this keeps happening, check the server and password with "Change server" in Settings (Alt+S) → Technical.'));`,
  `renderMessage(t, "The game couldn't start",
        'Try again in a moment. If the game server is down, the page uses a public relay instead, and that can take a few tries. (' +
        (err && err.message ? err.message : String(err)) + ')');`);
swap('<h1>Simple Proxy</h1>', '<h1>' + NAME + '</h1>');
// The app's notes over a page (robot checks, "try Full mode", empty pages) are about websites.
// Here only one thing can go wrong: the game didn't load. Then there's a button to try again.
swap("  function offerOthers(t, url, failed, why, ask) {\n", "  function offerOthers(t, url, failed, why, ask) {\n    return;\n");
swap("  function showNote(t, title, text, btns) {\n", "  function showNote(t, title, text, btns) {\n    return;\n");
swap("    setFrame(t, slipPage(title, '<p>' + esc(text) + '</p>'), null);",
  "    setFrame(t, slipPage(title, '<p>' + esc(text) + '</p>'), null);\n    $('again').hidden = false;");
s = s.replace(/<a class="gh"[^>]*href="https:\/\/github\.com\/pratheek3567\/Simple-Proxy"[\s\S]*?<\/a>/g, '');
swap("(t.title ? t.title + ' · ' : '') + 'Simple Proxy'", JSON.stringify(NAME));
swap('Simple Proxy opens websites inside this page.', NAME + '.');
swap("Enter your Simple Proxy server's address", "Enter the server's address");
swap('your Simple Proxy server.', 'the server.');
swap("'A new version of Simple Proxy is out. Settings (Alt+S) → About to update.'", "''");
swap("var name = 'Simple Proxy.html';", 'var name = ' + JSON.stringify(NAME + '.html') + ';');
// Settings → About: what isn't in these pages needs no credit here.
const row = (name, put) => {
  const at = s.indexOf('<div class="srow"><div class="what"><b>' + name), end = s.indexOf('\n            <div class="srow">', at), last = s.indexOf('\n          </div>\n', at);
  if (at < 0 || last < 0) throw new Error('not in About: ' + name);
  const to = end > 0 && end < last ? end : last;
  s = s.slice(0, at) + (put || '') + s.slice(to);
};
['Apple Catcher', 'Epoxy', 'pdf.js', 'Tesseract', 'Experimental engines'].forEach((n) => row(n));
row('Letters and icons', '<div class="srow"><div class="what"><b>Letters and icons</b><span>JetBrains Mono (SIL Open Font License 1.1), icons from Font Awesome Free (CC BY 4.0).</span></div></div>');
row('Source code', '<div class="srow"><div class="what"><b>Source code</b><span>This page and the other games.</span></div>\n' +
  '              <a class="gh" href="https://github.com/pratheek3567/Madalin-Cars" target="_blank" rel="noopener noreferrer">pratheek3567/Madalin-Cars</a></div>');
// Full reset: only what these pages saved.
swap('/*RESET_GAME*/{}', JSON.stringify({ keys: G.keys, name: NAME, cache: G.cache }));
swap("NAME = GAME.name || 'Simple Proxy';", 'NAME = GAME.name;');
swap('// A game page opened as a file shares the rest with Simple Proxy: not its to delete.', '// Opened as a file, the rest is shared with the app this page is made from: not its to delete.');
swap("toast('Simple Proxy was reset in another window. Reload this one to go on.');", 'toast(' + JSON.stringify(NAME + ' was reset in another window. Reload this one to go on.') + ');');
s = s.replace('placeholder="https://simple-proxy-xxxx.onrender.com (or empty)"', 'placeholder="https://"');
swap('whatever is picked in Simple Proxy', 'whatever is picked elsewhere');
swap("'[Simple Proxy] '", JSON.stringify('[' + NAME + '] '), true);
if (/Simple Proxy|Simple-Proxy/.test(s)) {
  const m = s.match(/.{0,60}Simple.Proxy.{0,60}/);
  throw new Error('still mentions the app: ' + (m && m[0]));
}

/* ---- graphics and shortcuts ---- */
// Shortcuts here: hide screen, full screen, mute, settings and graphics, each one changeable
// in Settings → Keyboard shortcuts. No tabs, home screen or address bar.
swap("    ['hide', 'b', 'Hide screen (choose what it does below)'],\n  ];",
     "    ['hide', 'b', 'Hide screen (choose what it does below)'],\n    ['graphics', 'g', 'Graphics: Fastest, Fast, Normal or Sharp'],\n" +
     "    ['fps', 'x', 'FPS counter on or off'],\n    ['snap', 'p', 'Take a picture of the game'],\n    ['record', 'r', 'Record a clip, or stop and save it'],\n    ['last', 'j', 'Save the last 30 seconds'],\n" +
     "    ['keys', 'k', 'Show the keys you press, or hide them'],\n    ['leave', 'l', 'Quiet when you leave the tab, on or off'],\n  ];");
swap('  var KEYS_ONLY = null;', "  var KEYS_ONLY = ['hide', 'full', 'mute', 'settings', 'graphics', 'fps', 'snap', 'record', 'last', 'keys', 'leave'];");
swap('  var KEYS_TABS = true;', '  var KEYS_TABS = false;');
swap('They work everywhere in the app, including on open pages and games.', 'They work while you play.');
swap('Off: the Alt keys go to the page instead (Esc still closes things).', 'Off: every key goes to the game (Esc still closes Settings).');
swap("    ['mute', 'm', 'Mute or unmute the tab'],", "    ['mute', 'm', 'Mute or unmute the game'],");
swap("w2.textContent = 'Close Settings, Games or Apple Catcher';", "w2.textContent = 'Close Settings';");
// The hide screen's website opens in place of this page (there are no other tabs here).
swap("if (hide.action === 'url' && hide.url.trim() && configured) { open(hide.url.trim()); return; }",
  "if (hide.action === 'url' && hide.url.trim()) { var hu = hide.url.trim(); location.href = /^https?:\\/\\//i.test(hu) ? hu : 'https://' + hu; return; }");
swap("var hit = (ctrl && !alt && (low === 'l' || low === 'f')) ||", 'var hit =');
swap('  // What each shortcut does. A copy of this file made for one game adds its own.\n',
  part('launcher.js').split('__PREFIX__').join('simpleProxyCurl.' + G.keys).split('__AUTO__').join(G.auto || 'Auto').split('__NAME__').join(NAME).split('__PADKEYS__').join(JSON.stringify(PAD_KEYS[gameArg || 'msc2'])) +
  '  // What each shortcut does. A copy of this file made for one game adds its own.\n');
swap('    hide: function () { hideScreen(); },\n  };',
     "    hide: function () { hideScreen(); },\n    graphics: function () { setQuality(QORDER[(QORDER.indexOf(quality) + 1) % QORDER.length]); },\n" +
     "    fps: function () { setFps(!fpsOn); },\n    snap: function () { snap(); },\n    record: function () { record(); },\n    last: function () { saveLast(); },\n" +
     "    keys: function () { setKeys(!showKeys); },\n    leave: function () { setLeave(!leaveOn); },\n  };");
swap('topUrl: top.url, topOrigin: top.origin,', 'topUrl: top.url, topOrigin: top.origin, dpr: window.__spGameDpr || 0, lite: LOW_DEVICE ? 1 : 0, pad: 1,');
swap("else if (d.op === 'inspect') inspectPage(String(d.src), typeof d.code === 'string' ? d.code : '');",
  "else if (d.op === 'inspect') inspectPage(String(d.src), typeof d.code === 'string' ? d.code : '');\n" +
  "      else if (d.op === 'dpr') { spDpr = +d.v || 0; try { W.dispatchEvent(new Event('resize')); } catch (e) {} }\n" +
  "      else if (d.op === 'game') spGame(d);");
// What the game's page says back.
swap("      case 'dark': if (isTop) darkTold(t, doc, d.v); break;",
  "      case 'dark': if (isTop) darkTold(t, doc, d.v); break;\n      case 'gfps': case 'gshot': case 'grec': case 'gclip': if (isTop) gameSays(d); break;");
swap("      doc.up = true;                             // its scripts are running, so messages reach it\n",
  "      doc.up = true;                             // its scripts are running, so messages reach it\n      if (isTop) gameUp();\n");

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
${part('ingame.js')}    var EP = Event.prototype, realPD = EP.preventDefault;`);

/* ---- public: no password, the server's game-only relay ---- */
// Online play uses ports other than 80 and 443: public relays that allow them come first.
// Games have their own server first.
swap("var SERVERS = ['https://132-226-102-167.sslip.io', DEFAULT_SERVER, ", "var SERVERS = [DEFAULT_SERVER, 'https://132-226-102-167.sslip.io', ");
swap('var PREFER_ALL_PORTS = false;', 'var PREFER_ALL_PORTS = true;');
swap('  var configured = !!server && !!token;',
  '  // Public game page: no password. The server only lets this page reach the game.\n' +
  '  server = ' + JSON.stringify(SERVER) + '; token = "";\n' +
  '  relayCustom = ' + JSON.stringify(SERVER.replace(/^http/, 'ws') + '/wisp/game/') + ';\n' +
  '  var configured = true;');
swap('pwGate = checkServers(server, token, OFFLINE)', 'pwGate = Promise.resolve(null)');
// A VPN set up in the main proxy file (same storage when both open from the computer) isn't used here.
swap('  async function vpnProxy(t) {\n', '  async function vpnProxy(t) {\n    return null;\n');

/* ---- fast downloads of the game's own files, kept in the browser after the first time ---- */
swap('  async function curlFetch(url, opts) {\n',
`  var GAME_FILES = ${G.files};
  var GAME_CACHE = ${JSON.stringify(G.cache)};
  // Copies saved by older versions could still be packed; throw them away.
  try { if (window.caches) ${JSON.stringify(G.oldCaches)}.forEach(function (n) { caches.delete(n).catch(function () {}); }); } catch (e) {}
  async function gameCache() {
    try { return window.caches && window.isSecureContext ? await caches.open(GAME_CACHE) : null; } catch (e) { return null; }
  }
  function withUrl(r, url) { try { Object.defineProperty(r, 'url', { value: url }); } catch (e) {} return r; }
  // Something of the game itself wasn't kept yet: it may be a new version. The old files and maps
  // (30 to 130 MB each) are thrown away once everything new is here.
  var filesUsed = {}, dropping = 0;
  function dropOld(cache) {
    clearTimeout(dropping);
    dropping = setTimeout(function () {
      cache.keys().then(function (all) { all.forEach(function (r) { if (!filesUsed[r.url]) cache.delete(r); }); }).catch(function () {});
    }, 180000);
  }
  // The server downloads the file itself and streams it here: much faster than decrypting
  // tens of megabytes inside the page.
  // ahead: true = only into the browser's copy, 'early' = the game takes it over when it asks.
  var filesComing = {}, filesEarly = {}, filesKept = {};
  async function fastFetch(url, ahead) {
    // The game itself and its maps (.bundle) are kept: their names change when they do.
    var big = /\\/Build\\/|\\.bundle$/.test(url);
    var cache = big ? await gameCache() : null;
    filesUsed[url] = 1;
    if (filesEarly[url] && !ahead) { var early = filesEarly[url]; delete filesEarly[url]; return early; }
    if (filesComing[url] && !ahead) await filesComing[url];
    if (cache) {
      var hit = await cache.match(url).catch(function () { return null; });
      if (hit) { if (DEBUG) console.log('[simple-proxy] from the browser\\'s copy', url); return withUrl(hit, url); }
      if (/\\/Build\\//.test(url)) dropOld(cache);
    }
    return new Promise(function (resolve, reject) {
      var ws = new WebSocket(server.replace(/^http/, 'ws') + '/wisp/gamefile/');
      ws.binaryType = 'arraybuffer';
      var ctrl = null, head = false, ended = false, over, gone = new Promise(function (ok) { over = ok; });
      var body = new ReadableStream({ start: function (c) { ctrl = c; }, cancel: function () { try { ws.close(); } catch (e) {} } });
      ws.onopen = function () { ws.send(JSON.stringify({ url: url, packed: typeof DecompressionStream === 'function' ? 1 : 0 })); };
      ws.onmessage = function (e) {
        if (typeof e.data !== 'string') { try { ctrl.enqueue(new Uint8Array(e.data)); } catch (x) {} return; }
        var m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.error) { if (!head) reject(new Error(m.error)); else try { ctrl.error(new Error(m.error)); } catch (x) {} ended = true; return ws.close(); }
        if (m.end) { ended = true; try { ctrl.close(); } catch (x) {} return ws.close(); }
        head = true;
        var stream = body, keep = null;
        if (m.packed) stream = ungzipped(stream);
        if (cache && m.status === 200 && ahead !== true) { var two = stream.tee(); stream = two[0]; keep = two[1]; }
        var none = m.status === 204 || m.status === 304;
        var r = withUrl(new Response(none ? null : stream, { status: m.status, statusText: m.statusText || '', headers: m.headers || {} }), m.url || url);
        if (keep) filesKept[url] = cache.put(url, new Response(keep, { status: 200, headers: m.headers || {} })).then(function () { return true; }, function (e) {
          if (DEBUG) console.log('[simple-proxy] not kept in the browser:', e && e.message, url);
          return gone;                                  // (once it's all here, though the browser didn't keep it)
        });
        resolve(r);
      };
      ws.onerror = ws.onclose = function () {
        over(false);
        if (!head) reject(new Error('fast download not available'));
        else if (!ended) { ended = true; try { ctrl.error(new Error('The connection broke off.')); } catch (x) {} }
      };
    });
  }
  // A file that arrives as the .gz it is on the game's own site.
  function ungzipped(stream, again) {
    var r = stream.pipeThrough(new DecompressionStream('gzip')).getReader(), first = true;
    return new ReadableStream({
      pull: async function (c) {
        var x = await r.read();
        if (first) {
          first = false;
          var v = x.value, rest = r;
          // Packed twice: once more.
          if (v && v[0] === 0x1f && v[1] === 0x8b && !again) {
            r = ungzipped(new ReadableStream({ start: function (d) { d.enqueue(v); }, pull: function (d) { return rest.read().then(function (y) { if (y.done) d.close(); else d.enqueue(y.value); }); } }), true).getReader();
            x = await r.read();
          }
        }
        if (x.done) c.close(); else c.enqueue(x.value);
      },
      cancel: function (e) { return r.cancel(e); },
    });
  }
  // The game's start page names its big files: they start right away, not only once the game gets to them.
  // While it then starts up, the garage and the first map come, so they're there when you click them.
  async function startEarly(page, text) {
    if (!AHEAD || aheadDone) return;
    var base = page.replace(/[?#].*$/, '').replace(/[^\\/]*$/, '');
    var names = (text.match(/\\/[\\w.-]+\\.(?:loader\\.js|framework\\.js\\.gz|wasm\\.gz|data\\.gz)(?=")/g) || []);
    if (!names.length || !(await gameCache())) return;
    var urls = names.map(function (n) { return base + 'Build' + n; }).filter(function (u) { return !filesUsed[u]; });
    await Promise.all(urls.map(function (u) {
      var p = fastFetch(u, 'early');
      filesEarly[u] = p;
      return p.catch(function () { delete filesEarly[u]; });
    }));
    var kept = await Promise.all(urls.map(function (u) { return filesKept[u]; }));
    if (DEBUG) console.log('[simple-proxy] the main files are here');
    if (kept.indexOf(false) >= 0) { aheadDone = true; return; }        // no room in the browser: the rest wouldn't be kept either
    var list = base + 'StreamingAssets/aa/catalog.json', r = await fastFetch(list);
    if (r.status === 200) await fetchAhead(list, await r.text());
  }
  var AHEAD = ${G.ahead || 'null'}, aheadDone = false;
  async function fetchAhead(listUrl, text) {
    if (!AHEAD || aheadDone) return;
    aheadDone = true;
    var cache = await gameCache(), names = (text.match(/WebGL\\/[\\w.-]+?\\.bundle/g) || []).filter(function (n, i, a) { return a.indexOf(n) === i; });
    if (!cache || (navigator.connection && navigator.connection.saveData)) return;
    names = AHEAD.map(function (re) { return names.find(function (n) { return re.test(n); }); }).filter(Boolean);
    for (var i = 0; i < names.length; i++) {
      var u = listUrl.replace(/[^\\/]*$/, '') + names[i];
      try {
        if (filesUsed[u] || await cache.match(u)) { filesUsed[u] = 1; continue; }
        await (filesComing[u] = bring(cache, u));
      } catch (e) { if (DEBUG) console.log('[simple-proxy] not fetched ahead:', e && e.message); }
      delete filesComing[u];
    }
  }
  function bring(cache, u) {
    return fastFetch(u, true).then(function (r) { if (r.status === 200) return cache.put(u, r); }).then(function () { if (DEBUG) console.log('[simple-proxy] fetched ahead', u); })
      .catch(function (e) { if (DEBUG) console.log('[simple-proxy] not fetched ahead:', e && e.message); });
  }
  async function curlFetch(url, opts) {
    // Unity's usage tracking isn't part of the game, and it kept asking for a connection again and again.
    if (/^https:\\/\\/(config\\.uca|cdp)\\.cloud\\.unity3d\\.com\\//i.test(url)) return withUrl(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }), url);
    if (GAME_FILES.test(url)) await ensureServer();
    if (!serverDown && GAME_FILES.test(url) && !(opts && opts.method && !/^GET$/i.test(opts.method)) && !(opts && opts.headers && (opts.headers.Range || opts.headers.range))) {
      try {
        var got = await fastFetch(url);
        if (/\\/aa\\/catalog\\.json$/.test(url) && got.status === 200) {
          var words = await got.text();
          setTimeout(fetchAhead, 1500, url, words);
          got = withUrl(new Response(words, { status: 200, headers: { 'content-type': 'application/json' } }), url);
        }
        if (AHEAD && got.status === 200 && /\\/(index\\.html)?([?#].*)?$/.test(url)) {
          var html = await got.text(), type = got.headers.get('content-type') || 'text/html';
          startEarly(url, html).catch(function (e) { if (DEBUG) console.log('[simple-proxy] not started early:', e && e.message); });
          got = withUrl(new Response(html, { status: 200, headers: { 'content-type': type } }), url);
        }
        return got;
      } catch (e) {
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
// Never write a page with a blank left in it, or with code that doesn't even start.
swap('its graphics, controller, shortcut and page settings', 'its graphics, shortcut and page settings');
// The Christmas look is only for Simple Proxy.
swap("  function snowOn() {\n", "  function snowOn() {\n    return false;\n");
// Two functions of the same name would quietly replace each other: the app's own and one added here.
{
  const seen = {}, had = {}, names = (x, o) => { for (const m of x.matchAll(/^  (?:async )?function ([\w$]+)\(/gm)) o[m[1]] = (o[m[1]] || 0) + 1; };
  names(s, seen); names(fs.readFileSync(path.join(repo, 'index.html'), 'utf8'), had);
  const twice = Object.keys(seen).filter((n) => seen[n] > 1 && !(had[n] > 1));
  if (twice.length) throw new Error('two functions called ' + twice.join(', '));
}
const blank = s.match(/__(PREFIX|AUTO|NAME|PADKEYS|FPSLEFT)__|\{\{fa:/);
if (blank) throw new Error('not filled in: ' + blank[0]);
for (const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g)) new (require('vm').Script)(m[1], { filename: 'game page' });
fs.writeFileSync(outFile, s);
console.log('written', outFile, (Buffer.byteLength(s) / 1048576).toFixed(2) + ' MB');
