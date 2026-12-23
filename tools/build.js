#!/usr/bin/env node
// Builds the app from src/app.html, with libcurl.js baked in, in these forms:
//   index.html             one self-contained file (USB drive, Desktop, GitHub Pages)
//   dist/embed.html        one <iframe> block to paste into a web page's HTML editor
//   dist/simple-proxy.js   the same app as one script, for CDNs such as jsDelivr,
//                          which serve .html files as plain text but .js files properly.
//                          Any page that loads it becomes the app.
//   dist/data-url.txt      the whole app as one data: link, to paste into the address bar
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
const appSrc = fs.readFileSync(path.join(root, 'src', 'app.html'), 'utf8');
if (appSrc.split(GAME_MARK).length !== 2) throw new Error(`src/app.html must contain ${GAME_MARK} exactly once`);
const withGame = appSrc.split(GAME_MARK).join(fs.readFileSync(path.join(root, 'src', 'games', 'apple_catcher.html')).toString('base64'));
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
// Full mode's page script uses the same "dark websites" code as Private mode.
{
  const from = appSrc.indexOf('  function spDarkFor(W, tell) {'), to = appSrc.indexOf("  var KEY_DARK = ", from);
  if (from < 0 || to < 0) throw new Error('src/app.html: spDarkFor not found');
  const file = path.join(root, 'public', 'client.js'), A = '/* spDark:start (copied from src/app.html by tools/build.js) */\n', B = '  /* spDark:end */';
  const js = fs.readFileSync(file, 'utf8'), a = js.indexOf(A), b = js.indexOf(B);
  if (a < 0 || b < a) throw new Error('public/client.js: the spDark marks are missing');
  const next = js.slice(0, a + A.length) + appSrc.slice(from, to) + js.slice(b);
  if (next !== js) { fs.writeFileSync(file, next); console.log('public/client.js updated'); }
}
const lib = fs.readFileSync(path.join(root, 'vendor', 'libcurl.js', 'libcurl_full.js'), 'utf8');
const mb = (s) => (Buffer.byteLength(s) / 1024 / 1024).toFixed(2) + ' MB';

const MARK = '/*LIBCURL_INLINE*/';
if (app.split(MARK).length !== 2) throw new Error(`src/app.html must contain ${MARK} exactly once`);
if (/<\/script/i.test(lib) || /<!--/.test(lib)) throw new Error('libcurl_full.js contains text that would break an inline <script>');

const banner = '/* libcurl.js 0.7.5, with one small patch (bad response header values no longer hang a request; see create_response). LGPL-3.0-or-later. Source and license: https://github.com/ading2210/libcurl.js */\n';

/* ---------------------------------------------------------------- index.html */

// Each version gets an ID from its contents, and the date it first appeared. The app
// compares its own with dist/version.json on your servers to tell you when there's a newer one.
const BUILD_MARK = "/*BUILD*/{ id: 'dev', date: '' }";
if (app.split(BUILD_MARK).length !== 2) throw new Error('src/app.html must contain ' + BUILD_MARK + ' exactly once');
const unstamped = app.split(MARK).join(banner + lib);
const buildId = require('crypto').createHash('sha256').update(unstamped).digest('hex').slice(0, 12);
const verFile = path.join(root, 'dist', 'version.json');
let buildTime = new Date().toISOString().slice(0, 16) + 'Z';
try { const old = JSON.parse(fs.readFileSync(verFile, 'utf8')); if (old.build === buildId && old.time) buildTime = old.time; } catch (e) {}
const buildDate = buildTime.slice(0, 10);
const out = unstamped.split(BUILD_MARK).join(JSON.stringify({ id: buildId, date: buildDate, time: buildTime }));
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(verFile, JSON.stringify({ build: buildId, date: buildDate, time: buildTime }) + '\n');
console.log('dist/version.json written (' + buildId + ', ' + buildDate + ')');
const header = '<!DOCTYPE html>\n<!-- Built from src/app.html by tools/build.js. Edit src/app.html, then run `npm run build`. -->';
fs.writeFileSync(path.join(root, 'index.html'), out.replace(/^<!DOCTYPE html>/i, header));
console.log(`index.html written (${mb(out)}, libcurl.js built in)`);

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
const body = between(app, '<body>', '<!-- libcurl.js', 'page markup').trim();
const scripts = app.slice(app.indexOf('<!-- libcurl.js'));
const appCode = between(scripts.slice(scripts.indexOf(MARK)), '<script>', '</script>', 'app script').trim();
const title = between(app, '<title>', '</title>', 'title');

const js = `/*!
 * Simple Proxy, as one script. Built from src/app.html by tools/build.js.
 * https://github.com/pratheek3567/Simple-Proxy
 * Load it in any page and that page becomes the app:
 *   <script src="https://cdn.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/dist/simple-proxy.js"></script>
 * The app is MIT licensed; libcurl.js, included below, is LGPL-3.0-or-later.
 */
${banner}${lib}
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
const packed = zlib.gzipSync(Buffer.from(out), { level: 9 }).toString('base64');
const UNPACK = 'function __spUnpack(z){var b=atob(z),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);' +
  "return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).text();}";
const loaderHead = '<!DOCTYPE html><meta charset="utf-8"><title>' + title + '</title>' +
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
// second copy if the first site is blocked.
const short = '<!DOCTYPE html><meta charset="utf-8"><title>' + title + '</title>' +
  '<body style="margin:0;background:#0f1115;color:#c9d1d9;font:15px system-ui,sans-serif">' +
  '<p id="m" style="margin:40px">Loading Simple Proxy...</p><script>' +
  'var u=["https://cdn.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/index.html",' +
  '"https://raw.githubusercontent.com/pratheek3567/Simple-Proxy/main/index.html"];' +
  '(function t(i){if(i>=u.length){document.getElementById("m").textContent="Couldn\'t download Simple Proxy. Check the internet connection, or use dist/data-url.txt, which needs no download.";return;}' +
  'fetch(u[i]).then(function(r){if(!r.ok)throw 0;return r.text();}).then(function(h){if(h.indexOf("simpleProxy")<0)throw 0;document.open();document.write(h);document.close();},function(){t(i+1);});})(0);' +
  '</script>';
const shortUrl = dataPrefix + encodeURIComponent(short);
fs.writeFileSync(path.join(root, 'dist', 'data-url-short.txt'), shortUrl);
console.log(`dist/data-url-short.txt written (${shortUrl.length} characters)`);

const launcher = `<!DOCTYPE html>
<!-- Built by tools/build.js. Opens Simple Proxy in an about:blank tab or as a blob: link,
     or copies it as a data: link. https://github.com/pratheek3567/Simple-Proxy -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open Simple Proxy</title>
<style>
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
