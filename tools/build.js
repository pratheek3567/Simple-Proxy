#!/usr/bin/env node
// Builds the app from src/app.html, with its two connection engines (tools/engines.js) baked in,
// in these forms:
//   index.html             one self-contained file (USB drive, Desktop, GitHub Pages)
//   dist/embed.html        one <iframe> block to paste into a web page's HTML editor
//   dist/simple-proxy.js   the same app as one script, for CDNs such as jsDelivr,
//                          which serve .html files as plain text but .js files properly.
//                          Any page that loads it becomes the app.
//   dist/data-url.txt      the app as one data: link, to paste into the address bar. A link holds
//                          2 MB at most, so it only has Epoxy inside; OpenSSL and the PDF viewer
//                          come from your server when they're needed
//   dist/data-url-short.txt a 1 KB data: link that downloads the app (needs internet)
//   dist/open.html         a launcher: opens the app in an about:blank tab or as a
//                          blob: link, or copies the data: link
// Usage: npm run build
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
// Games are baked in as base64, so their own <script> tags can't end the app's.
const GAME_MARK = '/*GAME_APPLE_B64*/';
const read = (...p) => fs.readFileSync(path.join(root, ...p));
// Icons ({{fa:house}}) and letters ({{font:jetbrains-mono}}) go into the file itself.
const { icons } = require('./icons');
const fill = (text) => icons(text)
  .replace(/\{\{font:([\w-]+)\}\}/g, (m, n) => read('vendor', 'fonts', n + '-latin.woff2').toString('base64'));
const once = (text, mark, value) => {
  if (text.split(mark).length !== 2) throw new Error('src/app.html must contain ' + mark + ' exactly once');
  return text.replace(mark, value);
};
// The PDF viewer is a page of its own (src/pdf-viewer.html), carried as text.
const viewer = JSON.stringify(fill(read('src', 'pdf-viewer.html').toString()).replace(/<!--[\s\S]*?-->\n?/g, '')).replace(/<(\/?script|!--)/gi, '<\\$1');
let appSrc = fill(read('src', 'app.html').toString());
appSrc = once(appSrc, "/*PDF_VIEWER*/''", () => viewer);
// The names of the js13kGames entries (src/games/js13k.txt).
appSrc = once(appSrc, "'/*JS13K_LIST*/'", () => JSON.stringify(read('src', 'games', 'js13k.txt').toString().replace(/\r/g, '')).replace(/<(\/?script|!--)/gi, '<\\$1'));
// The games on Poki, Coolmath Games and CrazyGames (src/games/web.txt).
appSrc = once(appSrc, "'/*WEB_LIST*/'", () => JSON.stringify(read('src', 'games', 'web.txt').toString().replace(/\r/g, '')));
// Pages from a rendering service: a file of its own, on purpose (src/managed-render.js).
appSrc = once(appSrc, '/*MANAGED_RENDER*/', () => read('src', 'managed-render.js').toString().replace(/\r/g, ''));
// The help chat and what it knows (src/help.js).
appSrc = once(appSrc, '/*HELP_CHAT*/', () => (read('src', 'help.js').toString() + read('src', 'help-more.js').toString()).replace(/\r/g, ''));
appSrc = once(appSrc, '/*OCR_LANGS*/[]', () => read('vendor', 'tessdata', 'languages.json').toString().replace(/\n/g, ''));
if (appSrc.split(GAME_MARK).length !== 2) throw new Error(`src/app.html must contain ${GAME_MARK} exactly once`);
const game = fs.readFileSync(path.join(root, 'src', 'games', 'apple_catcher.html'));
const withGame = appSrc.split(GAME_MARK).join(game.toString('base64'));
// The password the app checks itself (tools/set-password.js), so it's needed even without a server.
const PW_MARK = '/*PW_CHECK*/null';
if (withGame.split(PW_MARK).length !== 2) throw new Error('src/app.html must contain ' + PW_MARK + ' exactly once');
let pwCheck = 'null';
try {
  const p = JSON.parse(fs.readFileSync(path.join(root, 'password-check.json'), 'utf8'));
  if (!/^[0-9a-f]{32}$/.test(p.salt) || !/^[0-9a-f]{64}$/.test(p.hash) || !(p.rounds > 0)) throw new Error('password-check.json is damaged');
  pwCheck = JSON.stringify({ salt: p.salt, rounds: p.rounds, hash: p.hash });
} catch (e) { if (e.code !== 'ENOENT') throw e; console.warn('No password-check.json: the app will only be locked by your server. Run node tools/set-password.js'); }
const app = withGame.split(PW_MARK).join(pwCheck);
// Full mode's page script uses the same "dark websites" code as Private mode, and the same code for tabs in the background.
{
  const from = appSrc.indexOf('  function spDarkFor(W, tell) {'), to = appSrc.indexOf("  var KEY_DARK = ", from);
  if (from < 0 || to < 0) throw new Error('src/app.html: spDarkFor not found');
  const file = path.join(root, 'public', 'client.js'), A = '/* spDark:start (copied from src/app.html by tools/build.js) */\n', B = '  /* spDark:end */';
  const js = fs.readFileSync(file, 'utf8'), a = js.indexOf(A), b = js.indexOf(B);
  if (a < 0 || b < a) throw new Error('public/client.js: the spDark marks are missing');
  const next = js.slice(0, a + A.length) + appSrc.slice(from, to) + js.slice(b);
  if (next !== js) { fs.writeFileSync(file, next); console.log('public/client.js updated'); }
}
// Scramjet and Ultraviolet (public/x) use the app's own code for its two engines and for Sec-Fetch.
{
  const lines = appSrc.split('\n');
  const pick = (what) => {
    const at = lines.findIndex((l) => l.startsWith('  ' + what) && /[ (=]/.test(l[what.length + 2] || ''));
    if (at < 0) throw new Error('src/app.html: "' + what + '" not found');
    if (what.startsWith('var ')) return lines[at];
    const end = /\}\s*$/.test(lines[at]) ? at : lines.indexOf('  }', at);
    if (end < 0 || end - at > 400) throw new Error('src/app.html: the end of "' + what + '" not found');
    return lines.slice(at, end + 1).join('\n');
  };
  const share = (name, what, mark = 'app') => {
    const file = path.join(root, 'public', name), A = '/* ' + mark + ':start (copied from src/app.html by tools/build.js) */\n', B = '/* ' + mark + ':end */';
    const js = fs.readFileSync(file, 'utf8'), a = js.indexOf(A), b = js.indexOf(B);
    if (a < 0 || b < a) throw new Error('public/' + name + ': the ' + mark + ' marks are missing');
    const next = js.slice(0, a + A.length) + what.map(pick).join('\n') + '\n' + js.slice(js.lastIndexOf('\n', b) + 1);
    if (next !== js) { fs.writeFileSync(file, next); console.log('public/' + name + ' updated'); }
  };
  share('client.js', ['function spTabFor', 'function spMenuFor', 'function spWordsFor'], 'spTab');
  share('x/index.html', ['function spTabFor', 'function spMenuFor', 'function spWordsFor']);
  share('x/transport.mjs', ['function withHeaders', 'function joinBytes', 'function neverSent', 'function netCore']);
  share('x/sw.js', ['var SHARED_HOSTS', 'function suffixLabels', 'function siteName', 'function secureUrl', 'function fetchSite']);
}
const engines = require('./engines.js');
const lib = engines.script(['epoxy', 'openssl', 'pdf']), shortLib = engines.script(['epoxy']);
const mb = (s) => (Buffer.byteLength(s) / 1024 / 1024).toFixed(2) + ' MB';

const MARK = '/*ENGINES*/';
if (app.split(MARK).length !== 2) throw new Error(`src/app.html must contain ${MARK} exactly once`);

/* ---------------------------------------------------------------- index.html */

// Each version gets an ID from its contents, and the date it first appeared. The app
// compares its own with dist/version.json on your servers to tell you when there's a newer one.
const BUILD_MARK = "/*BUILD*/{ id: 'dev', date: '' }";
if (app.split(BUILD_MARK).length !== 3) throw new Error('src/app.html must contain ' + BUILD_MARK + ' twice (at the top, and in the app)');
const unstamped = app.split(MARK).join(lib);
const buildId = require('crypto').createHash('sha256').update(unstamped).digest('hex').slice(0, 12);
const verFile = path.join(root, 'dist', 'version.json');
let buildTime = new Date().toISOString().slice(0, 16) + 'Z';
try { const old = JSON.parse(fs.readFileSync(verFile, 'utf8')); if (old.build === buildId && old.time) buildTime = old.time; } catch (e) {}
const buildDate = buildTime.slice(0, 10);
const stamp = (text) => text.split(BUILD_MARK).join(JSON.stringify({ id: buildId, date: buildDate, time: buildTime }));
const out = stamp(unstamped);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const header = '<!DOCTYPE html>\n<!-- Built from src/app.html by tools/build.js. Edit src/app.html, then run `npm run build`. -->';
const index = Buffer.from(out.replace(/^<!DOCTYPE html>/i, header));
fs.writeFileSync(path.join(root, 'index.html'), index);
// What copies of the file read to see whether there's a newer one, and to check what they downloaded.
fs.writeFileSync(verFile, JSON.stringify({ build: buildId, date: buildDate, time: buildTime, size: index.length, sha256: require('crypto').createHash('sha256').update(index).digest('hex') }) + '\n');
console.log('dist/version.json written (' + buildId + ', ' + buildDate + ')');
console.log(`index.html written (${mb(out)}, both engines and the PDF viewer built in)`);

/* ------------------------------------------------------------- dist/embed.html */

// For pasting into a web page's HTML editor (site builders, blog editors, embed
// boxes): one <iframe> with the whole app in its srcdoc attribute. Plain HTML,
// nothing loaded from elsewhere, and the app can't clash with the page around it.
// Every special character in the attribute is escaped, so editors that re-save
// the HTML don't break it.
const attr = out.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const embed = '<!-- Simple Proxy: paste this whole block into an HTML editor. https://github.com/pratheek3567/Simple-Proxy -->\n' +
  '<iframe title="Simple Proxy" style="display:block;width:100%;height:85vh;min-height:520px;border:0;border-radius:8px;background:#0f1115" ' +
  'allow="fullscreen; clipboard-write; autoplay; encrypted-media; picture-in-picture" allowfullscreen ' +
  `srcdoc="${attr}"></iframe>\n`;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'embed.html'), embed);
console.log(`dist/embed.html written (${mb(embed)})`);

/* ------------------------------------------------------ dist/simple-proxy.js */

function between(text, start, end, what) {
  const a = text.indexOf(start);
  const b = text.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error(`couldn't find the ${what} in src/app.html`);
  return text.slice(a + start.length, b);
}
const css = between(app, '<style>', '</style>', 'styles');
const resetCode = between(between(app, '<!-- reset -->', '<!-- /reset -->', 'reset script'), '<script>', '</script>', 'reset script').trim();
const body = between(app, '<body>', '<!-- reset -->', 'page markup').trim();
const scripts = app.slice(app.indexOf('<!-- engines:'));
const appCode = between(scripts.slice(scripts.indexOf(MARK)), '<script>', '</script>', 'app script').trim();
const title = between(app, '<title>', '</title>', 'title');
const icon = '<link rel="icon"' + between(app, '<link rel="icon"', '>', 'icon') + '>';   // the picture on the browser's tab

const js = `/*!
 * Simple Proxy, as one script. Built from src/app.html by tools/build.js.
 * https://github.com/pratheek3567/Simple-Proxy
 * Load it in any page and that page becomes the app:
 *   <script src="https://cdn.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/dist/simple-proxy.js"></script>
 * The app is MIT licensed. Included below: Epoxy (AGPL-3.0-only), libcurl.js (LGPL-3.0-or-later) and
 * pdf.js (Apache-2.0).
 */
${lib}
;(function () {
  'use strict';
  var CSS = ${JSON.stringify(css)};
  var BODY = ${JSON.stringify(body)};
  function start() {
    if (window.__simpleProxyApp) return;
    window.__simpleProxyApp = true;
    var head = document.head || document.documentElement.insertBefore(document.createElement('head'), document.body);
    if (!document.querySelector('meta[charset]')) {
      var cs = document.createElement('meta'); cs.setAttribute('charset', 'utf-8'); head.appendChild(cs);
    }
    if (!document.querySelector('meta[name=viewport]')) {
      var vp = document.createElement('meta'); vp.name = 'viewport'; vp.content = 'width=device-width, initial-scale=1';
      head.appendChild(vp);
    }
    if (!document.title) document.title = ${JSON.stringify(title)};
    var style = document.createElement('style');
    style.textContent = CSS;
    head.appendChild(style);
    document.body.innerHTML = BODY;
${resetCode}
${appCode}
  }
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
`;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'simple-proxy.js'), js);
console.log(`dist/simple-proxy.js written (${mb(js)})`);

/* ------------------------------------------- dist/data-url.txt, dist/open.html */

// A data: link has to stay under 2 MB for Chrome, and the app is bigger than that,
// so the link holds the app gzipped, plus a few lines that unpack it and write it
// into the page. The launcher carries the same packed copy.
// Comments of the app on lines of their own, and the spaces lines start with, stay out of it: they take room and do nothing. The engines go in as they
// are. (It's only safe while no text in the app runs over several lines, so the build stops if a `template` does.)
const lean = stamp(app.replace(/(<script>)([\s\S]*?)(<\/script>)/g, (all, open, code, close) => {
  const left = code.replace(/^[ \t]*\/\/.*\r?\n/gm, '').replace(/^[ \t]+/gm, '');
  if (/[=(,:+?\s]`[^`\n]*\n/.test(left)) throw new Error('src/app.html has a template over several lines: see "lean" in tools/build.js');
  return open + left + close;
})
  // The same for the app's own styles, which come first in the page.
  .replace(/<style>[\s\S]*?<\/style>/, (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s+/gm, ''))
  // And the game goes in as plain text, which packs much smaller than base64.
  .split("'" + game.toString('base64') + "'").join('btoa(' + JSON.stringify(game.toString('latin1')).replace(/</g, '\\u003c') + ')')
  .split(MARK).join(shortLib));
const packed = zlib.gzipSync(Buffer.from(lean), { level: 9 }).toString('base64');
const UNPACK = 'function __spUnpack(z){var b=atob(z),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);' +
  "return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).text();}";
const loaderHead = '<!DOCTYPE html><meta charset="utf-8"><title>' + title + '</title>' + icon +
  '<body style="margin:0;background:#0f1115;color:#c9d1d9;font:15px system-ui,sans-serif">' +
  '<p id="__spMsg" style="margin:40px">Starting Simple Proxy...</p><script>var __spZ="';
const loaderTail = '";</script><script>' + UNPACK +
  '__spUnpack(__spZ).then(function(h){__spZ=null;document.open();document.write(h);document.close();},' +
  'function(e){document.getElementById("__spMsg").textContent="This browser can\'t unpack Simple Proxy ("+e+"). Use a recent Chrome, Edge, Firefox or Safari.";});</script>';
// Base64 is safe in a data: link as it is; only the few lines around it need escaping.
const dataPrefix = 'data:text/html;charset=utf-8,';
const dataUrl = dataPrefix + encodeURIComponent(loaderHead) + packed + encodeURIComponent(loaderTail);
if (dataUrl.length > 2 * 1024 * 1024) throw new Error('the data: link is over 2 MB, too long for Chrome');
fs.writeFileSync(path.join(root, 'dist', 'data-url.txt'), dataUrl);
console.log(`dist/data-url.txt written (${mb(dataUrl)})`);

// A short data: link that downloads the app instead of carrying it, small enough
// for a Google Doc, a note or a chat message. It needs the internet, and tries a
// second copy if the first site is down or slow. dist/start.html is the same as a page to put on a
// website: it keeps its address, so what's after # or ? in it reaches the app.
const servers = eval(between(app, 'var SERVERS = [', ';', 'servers').replace(/^/, '[').replace('DEFAULT_SERVER', JSON.stringify(between(app, "var DEFAULT_SERVER = '", "'", 'server'))));
const short = '<!DOCTYPE html><meta charset="utf-8"><title>' + title + '</title>' + icon +
  '<body style="margin:0;background:#0f1115;color:#c9d1d9;font:15px system-ui,sans-serif">' +
  '<p id="m" style="margin:40px">Loading Simple Proxy...</p><script>' +
  'var u=["https://cdn.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/index.html",' +
  '"https://raw.githubusercontent.com/pratheek3567/Simple-Proxy/main/index.html"],s=' + JSON.stringify(servers) + ',w=window;' +
  // Each copy gets 6 seconds to answer and 40 to arrive; one that doesn't start in 8 gives way to the next.
  'function say(t){var m=document.getElementById("m");if(m)m.textContent=t;}' +
  'function get(a,f){var c=new AbortController(),k=setTimeout(function(){c.abort();},6000);' +
  'return fetch(a,{signal:c.signal,credentials:"omit"}).then(function(r){clearTimeout(k);if(!r.ok)throw 0;k=setTimeout(function(){c.abort();},40000);return f(r);}).then(function(x){clearTimeout(k);return x;},function(e){clearTimeout(k);throw e;});}' +
  'function next(i){try{document.open();document.write("<!DOCTYPE html><meta charset=utf-8><body style=\\"margin:40px;background:#0f1115;color:#c9d1d9;font:15px system-ui\\"><p id=m>Trying another copy...</p>");document.close();}catch(e){}t(i+1);}' +
  'function t(i){if(i<u.length)return get(u[i],function(r){return r.text();}).then(function(h){if(h.indexOf("simpleProxy")<0||h.lastIndexOf("</html>")<h.length-20)throw 0;' +
  'w.__spStarted=0;document.open();document.write(h);document.close();setTimeout(function(){if(!w.__spStarted)next(i);},8000);}).catch(function(){t(i+1);});' +
  'var n=i-u.length;if(n<s.length){say("Trying the server...");return get(s[n]+"/__proxy/health",function(r){return r.text();}).then(function(x){if(x!=="ok")throw 0;var o=location;o.replace(s[n]+"/app"+(/^http/.test(o.protocol)?o.search:"")+(/^data/.test(o.protocol)?"":o.hash));}).catch(function(){t(i+1);});}' +
  'say("Simple Proxy could not be downloaded. Check the internet connection and reload, or use the full file, which needs no download.");}t(0);' +
  '</script>';
const shortUrl = dataPrefix + encodeURIComponent(short);
fs.writeFileSync(path.join(root, 'dist', 'data-url-short.txt'), shortUrl);
fs.writeFileSync(path.join(root, 'dist', 'start.html'), short + '\n');
console.log(`dist/data-url-short.txt written (${shortUrl.length} characters)`);

const launcher = `<!DOCTYPE html>
<!-- Built by tools/build.js. Opens Simple Proxy in an about:blank tab or as a blob: link,
     or copies it as a data: link. https://github.com/pratheek3567/Simple-Proxy -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open Simple Proxy</title>
${icon}
<style>
  @font-face {${between(css, '@font-face {', '}', 'letters')}}
  body { margin: 0; background: #0f1115; color: #c9d1d9; font: 15px/1.5 system-ui, sans-serif; }
  main { max-width: 560px; margin: 10vh auto; padding: 0 20px; }
  h1 { font-size: 22px; margin: 0 0 6px; color: #fff; }
  p { margin: 0 0 18px; color: #8b949e; }
  button { display: block; width: 100%; text-align: left; margin: 0 0 10px; padding: 12px 14px; border: 1px solid #30363d;
           border-radius: 8px; background: #161b22; color: #fff; font: inherit; cursor: pointer; }
  button:hover { border-color: #58a6ff; }
  button small { display: block; color: #8b949e; }
  #msg { min-height: 1.5em; color: #58a6ff; }
</style>
</head>
<body>
<main>
  <h1>Open Simple Proxy</h1>
  <p>The whole app is inside this file. Pick how to open it.</p>
  <button type="button" id="blank">Open in an about:blank tab<small>A new tab whose address shows about:blank.</small></button>
  <button type="button" id="blob">Open as a blob: link<small>A new tab with a blob: address.</small></button>
  <button type="button" id="data">Copy the data: link<small>Paste it into the address bar of any tab. Browsers don't let a page open data: links itself.</small></button>
  <p id="msg"></p>
</main>
<script>var __spZ="${packed}";</script>
<script>
${UNPACK}
(function () {
  var msg = document.getElementById('msg');
  function say(t) { msg.textContent = t; }
  function failed(e) { say("This browser can't unpack Simple Proxy (" + e + "). Use a recent Chrome, Edge, Firefox or Safari."); }
  // The tab has to be opened straight from the click, or popup blockers stop it.
  function newTab() {
    var w = window.open('about:blank', '_blank');
    if (!w) say('Your browser blocked the new tab. Allow pop-ups for this page and try again.');
    return w;
  }
  document.getElementById('blank').onclick = function () {
    var w = newTab(); if (!w) return;
    say('Opening...');
    __spUnpack(__spZ).then(function (h) {
      w.document.open(); w.document.write(h); w.document.close();
      say('Opened in a new about:blank tab.');
    }, function (e) { w.close(); failed(e); });
  };
  document.getElementById('blob').onclick = function () {
    var w = newTab(); if (!w) return;
    say('Opening...');
    __spUnpack(__spZ).then(function (h) {
      // Not revoked: the app keeps working after this tab closes, but reloading the
      // blob: tab needs this tab to still be open.
      w.location.href = URL.createObjectURL(new Blob([h], { type: 'text/html' }));
      say('Opened as a blob: link in a new tab. Keep this tab open if you want to reload that one.');
    }, function (e) { w.close(); failed(e); });
  };
  document.getElementById('data').onclick = function () {
    var link = ${JSON.stringify(dataPrefix + encodeURIComponent(loaderHead))} + __spZ + ${JSON.stringify(encodeURIComponent(loaderTail))};
    function done() { say('Copied (' + (link.length / 1048576).toFixed(1) + ' MB). Paste it into the address bar and press Enter.'); }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(link).then(done, fallback);
    else fallback();
    function fallback() {
      var t = document.createElement('textarea');
      t.value = link; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      t.remove();
      if (ok) done(); else say("Couldn't copy here. Use dist/data-url.txt from the project instead.");
    }
  };
})();
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(root, 'dist', 'open.html'), launcher);
console.log(`dist/open.html written (${mb(launcher)})`);
