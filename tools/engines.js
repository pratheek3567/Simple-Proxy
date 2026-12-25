// The two connection engines of Private mode, and the PDF viewer's library, as one script for
// tools/build.js to put in the app:
//   epoxy    vendor/epoxy       Epoxy (rustls and hyper compiled to WebAssembly)
//   openssl  vendor/libcurl.js  libcurl.js with OpenSSL linked in statically (built by vendor/libcurl.js/build)
//   pdf      vendor/pdfjs       pdf.js, for src/pdf-viewer.html
// Each engine is a function (spEpoxyMake, spCurlMake) that nothing calls until it's needed: the app puts
// its text into a worker (netStart in src/app.html). Its WebAssembly is gzipped here and unpacked there.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, 'vendor', ...p));

// epoxy.js is a module for bundlers; the app is one plain script, so its imports and exports go.
function epoxyScript() {
  let s = read('epoxy', 'epoxy.js').toString('utf8');
  const imp = /^import \{[^}]+\} from 'data:text\/javascript;base64,([A-Za-z0-9+/=]+)';\n/.exec(s);
  if (!imp) throw new Error('vendor/epoxy/epoxy.js: the first line is not the expected import');
  // (new Request("") has no address to start from in a worker made from a blob.)
  const helpers = Buffer.from(imp[1], 'base64').toString('utf8').replace(/^export /gm, '').replace(/new Request\(""/g, 'new Request("https://x.invalid/"');
  if (!helpers.includes('new Request("https://x.invalid/"')) throw new Error('vendor/epoxy/epoxy.js: new Request("") not found');
  s = s.slice(imp[0].length)
    .replace(/^export class /gm, 'class ').replace(/^export const info/m, 'const info')
    .replace(/^export default __wbg_init;$/m, '').replace(/^export \{[^}]*\};?$/gm, '')
    .replace("new URL('epoxy.wasm', import.meta.url)", "'epoxy.wasm'");
  if (/^(import|export) |import\.meta/m.test(s)) throw new Error('vendor/epoxy/epoxy.js: an import or export is left');
  // It opens its own connection to the relay. The app needs to see whether that's still alive, so
  // "WebSocket" in there is this function, which tells the app about each new one (onsocket).
  return 'function spEpoxyMake() {\nconst api = (function (WebSocket) {\n' + helpers + s + '\nreturn { init: __wbg_init, EpoxyClient, EpoxyClientOptions, EpoxyHandlers, info, onsocket: null };\n})(' +
    'function (url, protocols) {\n  const ws = protocols === undefined ? new WebSocket(url) : new WebSocket(url, protocols);\n  if (api.onsocket) api.onsocket(ws);\n  return ws;\n});\nreturn api;\n}\n';
}
const pack = (b) => zlib.gzipSync(b, { level: 9 });
// pdf.js, its worker, and the two fonts of symbols PDFs may use without carrying them, as one piece of JSON.
const pdfjs = (f) => read('pdfjs', f).toString('utf8'), PDFJS = /apiVersion:"([\d.]+)"/.exec(pdfjs('pdf.min.mjs'))[1];
const pdf = JSON.stringify({ lib: pdfjs('pdf.min.mjs'), worker: pdfjs('pdf.worker.min.mjs'),
  fonts: Object.fromEntries(['FoxitSymbol.pfb', 'FoxitDingbats.pfb'].map((f) => [f, read('pdfjs', f).toString('base64')])), about: pdfjs('LICENSE_FOXIT') });

const plain = { epoxy: read('epoxy', 'epoxy.wasm'), openssl: read('libcurl.js', 'libcurl.wasm'), pdf: Buffer.from(pdf) };
const packed = Object.fromEntries(Object.keys(plain).map((n) => [n, pack(plain[n])]));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// inside: which of them go into the file. One left out is asked from the user's
// own server when it's needed (server.js, /__proxy/engine) and checked against its fingerprint.
exports.script = function (inside) {
  const parts = [];
  for (const name of Object.keys(packed)) {
    const p = packed[name];
    parts.push(name + ': ' + (inside.includes(name) ? "'" + p.toString('base64') + "'" : JSON.stringify({ size: p.length, sha256: sha(plain[name]) })));
  }
  // Epoxy's license asks that whoever gets the file can get the source of this exact version: the
  // original's address, and what was changed in it.
  const v = JSON.parse(read('epoxy', 'version.json')), patch = read('epoxy', 'build', 'epoxy.patch').toString('utf8').replace(/\r/g, '');
  if (patch.includes('*/')) throw new Error('epoxy.patch would end the comment it is in');
  const out = '/*ENGINE epoxy*/ /* Epoxy ' + v.version + ', by Mercury Workshop, AGPL-3.0-only (license: https://www.gnu.org/licenses/agpl-3.0.txt).\n' +
    'Source: ' + v.source + '\nwith these changes, made for Simple Proxy in December 2026, and one in the script below: answers\nwith a status outside 200-599 come through (see "odd").\n\n' + patch + '*/\n' + epoxyScript() + '/*END epoxy*/\n' +
    '/*ENGINE openssl*/ /* libcurl.js 0.7.5 built with OpenSSL in place of Mbed TLS (vendor/libcurl.js/build), LGPL-3.0-or-later. Source and license: https://github.com/ading2210/libcurl.js */\n' +
    'function spCurlMake() {\n' + read('libcurl.js', 'libcurl.js').toString('utf8') + '\nreturn libcurl;\n}\n/*END openssl*/\n' +
    '/* pdf: pdf.js ' + PDFJS + ' by Mozilla, unchanged, Apache-2.0 (license: https://www.apache.org/licenses/LICENSE-2.0). Source: https://github.com/mozilla/pdf.js/tree/v' + PDFJS + ' */\n' +
    'var SP_ENGINES = { ' + parts.join(',\n') + ' };\n';
  if (/<\/script/i.test(out) || /<!--/.test(out)) throw new Error('the engines contain text that would break an inline <script>');
  return out;
};

// For pages made from the built file (the Madalin and joke pages): takes Epoxy out again, so they
// only carry curl with OpenSSL.
exports.withoutEpoxy = function (html) {
  const a = html.indexOf('/*ENGINE epoxy*/'), end = '/*END epoxy*/\n', b = html.indexOf(end);
  if (a < 0 || b < a) throw new Error('the marks around Epoxy are missing');
  const out = html.slice(0, a) + html.slice(b + end.length), n = out.length;
  const less = out.replace(/var SP_ENGINES = \{ epoxy: '[A-Za-z0-9+/=]+',\n/, 'var SP_ENGINES = { ');
  if (less.length === n) throw new Error('SP_ENGINES not found');
  return less;
};
// The same for the PDF viewer's library.
exports.withoutPdf = function (html) {
  const out = html.replace(/\/\* pdf: [^\n]* \*\/\n/, '').replace(/,\npdf: (?:'[A-Za-z0-9+/=]+'|\{[^}]*\}) \};\n/, ' };\n');
  if (html.length - out.length < 1000) throw new Error('pdf.js not found');
  return out;
};
