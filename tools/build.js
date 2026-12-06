#!/usr/bin/env node
// Builds the self-contained index.html: src/app.html with libcurl.js baked in,
// so the file works on its own (USB drive, Desktop, GitHub Pages) with no CDN.
// Usage: npm run build
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'src', 'app.html'), 'utf8');
const lib = fs.readFileSync(path.join(root, 'vendor', 'libcurl.js', 'libcurl_full.js'), 'utf8');

const MARK = '/*LIBCURL_INLINE*/';
if (app.split(MARK).length !== 2) throw new Error(`src/app.html must contain ${MARK} exactly once`);
if (/<\/script/i.test(lib) || /<!--/.test(lib)) throw new Error('libcurl_full.js contains text that would break an inline <script>');

const banner = '/* libcurl.js 0.7.5, unmodified. LGPL-3.0-or-later. Source and license: https://github.com/ading2210/libcurl.js */\n';
const out = app.split(MARK).join(banner + lib);
const header = '<!DOCTYPE html>\n<!-- Built from src/app.html by tools/build.js. Edit src/app.html, then run `npm run build`. -->';
fs.writeFileSync(path.join(root, 'index.html'), out.replace(/^<!DOCTYPE html>/i, header));
console.log(`index.html written (${(Buffer.byteLength(out) / 1024 / 1024).toFixed(2)} MB, libcurl.js built in)`);
