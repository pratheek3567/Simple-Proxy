#!/usr/bin/env node
// Builds the app from src/app.html, with libcurl.js baked in, in two forms:
//   index.html             one self-contained file (USB drive, Desktop, GitHub Pages)
//   dist/simple-proxy.js   the same app as one script, for CDNs such as jsDelivr,
//                          which serve .html files as plain text but .js files properly.
//                          Any page that loads it becomes the app.
// Usage: npm run build
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'src', 'app.html'), 'utf8');
const lib = fs.readFileSync(path.join(root, 'vendor', 'libcurl.js', 'libcurl_full.js'), 'utf8');
const mb = (s) => (Buffer.byteLength(s) / 1024 / 1024).toFixed(2) + ' MB';

const MARK = '/*LIBCURL_INLINE*/';
if (app.split(MARK).length !== 2) throw new Error(`src/app.html must contain ${MARK} exactly once`);
if (/<\/script/i.test(lib) || /<!--/.test(lib)) throw new Error('libcurl_full.js contains text that would break an inline <script>');

const banner = '/* libcurl.js 0.7.5, unmodified. LGPL-3.0-or-later. Source and license: https://github.com/ading2210/libcurl.js */\n';

/* ---------------------------------------------------------------- index.html */

const out = app.split(MARK).join(banner + lib);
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
