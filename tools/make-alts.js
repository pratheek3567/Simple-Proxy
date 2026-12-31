// Makes dist/Simple-Proxy-gz.html from index.html: the same page in one file, about a quarter smaller.
// It unpacks itself when it's opened and needs nothing from the internet for that.
// "npm run build" does this too. By itself:  node tools/make-alts.js [index.html] [output folder]
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const root = path.join(__dirname, '..');
const from = path.resolve(process.argv[2] || path.join(root, 'index.html'));
const out = path.join(path.resolve(process.argv[3] || path.join(root, 'dist')), 'Simple-Proxy-gz.html');

let page;
try { page = fs.readFileSync(from, 'utf8'); } catch (e) { stop('No ' + from + '. Run "npm run build" first.'); }
if (!/^<!doctype html>/i.test(page) || !/<\/html>\s*$/i.test(page)) stop(from + ' isn\'t the finished page. Run "npm run build" first.');

const title = (/<title>([^<]*)<\/title>/i.exec(page) || ['', 'Simple Proxy'])[1];
const icon = (/<link rel="icon"[^>]*>/i.exec(page) || [''])[0];
const packed = zlib.gzipSync(Buffer.from(page, 'utf8'), { level: 9 }).toString('base64');
const html = '<!DOCTYPE html><meta charset="utf-8"><title>' + title + '</title>' + icon +
  '<body style="margin:0;background:#0f1115;color:#c9d1d9;font:15px system-ui,sans-serif">' +
  '<p id="say" style="margin:40px">Starting ' + title + '...</p>' +
  '<script id="packed" type="text/plain">' + packed + '</script><script>(function(){' +
  'function no(e){document.getElementById("say").textContent="This browser can\'t unpack the page ("+e+"). Use a recent Chrome, Edge, Firefox or Safari, or the full file.";}' +
  'try{var b=atob(document.getElementById("packed").textContent),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);' +
  'new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip"))).text().then(function(h){document.open();document.write(h);document.close();}).catch(no);}catch(e){no(e);}' +
  '})();</script></body>\n';

// What was packed has to come out again letter for letter.
const again = zlib.gunzipSync(Buffer.from(/type="text\/plain">([^<]+)</.exec(html)[1], 'base64')).toString('utf8');
if (again !== page) stop('The packed page doesn\'t unpack to the same one.');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
console.log(path.relative(process.cwd(), out) + ' written (' + mb(html.length) + ', the full page is ' + mb(Buffer.byteLength(page)) + ')');

function stop(why) { console.error(why); process.exit(1); }
