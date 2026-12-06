'use strict';
/**
 * Simple Proxy: a small proxy server for Node 18+.
 *
 * It works in two ways at once, on the same port:
 *   1. Web proxy: open http://localhost:8080, type a URL, browse through it.
 *   2. Forward proxy: set your computer's or browser's HTTP/HTTPS proxy to
 *      localhost:8080 and all of its traffic goes through this server.
 *
 * Settings come from environment variables (see README.md):
 *   PORT, HOST, PROXY_PASSWORD, ALLOW_PRIVATE
 */

const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns');
const { Readable } = require('stream');
const { fetch, Agent } = require('undici');

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const PASSWORD = process.env.PROXY_PASSWORD || '';
const ALLOW_PRIVATE = /^(1|true|yes)$/i.test(process.env.ALLOW_PRIVATE || '');
const PREFIX = '/p/';
const AUTH_COOKIE = '__proxy_auth';
const LAST_COOKIE = '__proxy_last';
const MAX_BODY = 25 * 1024 * 1024; // 25 MB upload limit through the web proxy

const sha = (s) => crypto.createHash('sha256').update(s).digest();
const AUTH_TOKEN = PASSWORD ? sha('simple-proxy:' + PASSWORD).toString('hex') : '';

const PUBLIC = path.join(__dirname, 'public');
const read = (f) => fs.readFileSync(path.join(PUBLIC, f), 'utf8');
const INDEX_HTML = read('index.html');
const LOGIN_HTML = read('login.html');
const CLIENT_JS = read('client.js');

// Headers that belong to a single connection and must not be forwarded.
const HOP_HEADERS = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'expect', 'host',
]);

// Response headers that would stop proxied pages from working.
const DROP_RESPONSE_HEADERS = new Set([
  'content-encoding', 'content-length', 'content-security-policy',
  'content-security-policy-report-only', 'x-frame-options', 'strict-transport-security',
  'cross-origin-embedder-policy', 'cross-origin-opener-policy', 'cross-origin-resource-policy',
  'alt-svc', 'set-cookie', 'report-to', 'nel',
]);

/* ------------------------------------------------------------------ helpers */

function safeEqual(a, b) {
  return crypto.timingSafeEqual(sha(String(a)), sha(String(b)));
}

function parseCookies(header) {
  const out = {};
  for (const part of (header || '').split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1)); } catch { /* bad encoding */ }
  }
  return out;
}

/* ------------------------------------------------- wrong-password lockout */

// After MAX_FAILS wrong passwords from one address within FAIL_WINDOW, that
// address is locked out for LOCK_TIME. Applies to every place a password is
// checked: the login page, the forward proxy and Private-mode relay tickets.
const MAX_FAILS = 10;
const FAIL_WINDOW = 15 * 60 * 1000;
const LOCK_TIME = 10 * 60 * 1000;
const failures = new Map(); // address -> { count, first, lockedUntil }
// Behind a hosting proxy (Render sets RENDER=true) the visitor's address is the
// last entry in X-Forwarded-For; anywhere else that header could be faked.
const TRUST_PROXY = /^(1|true|yes)$/i.test(process.env.TRUST_PROXY || process.env.RENDER || '');

function clientAddress(req) {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) {
    const list = String(req.headers['x-forwarded-for']).split(',').map((s) => s.trim()).filter(Boolean);
    if (list.length) return list[list.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}

/** Minutes left on a lockout, or 0 if this address may try a password. */
function lockedMinutes(req) {
  const f = failures.get(clientAddress(req));
  if (!f || !f.lockedUntil) return 0;
  const left = f.lockedUntil - Date.now();
  if (left <= 0) { failures.delete(clientAddress(req)); return 0; }
  return Math.ceil(left / 60000);
}

function recordFailure(req) {
  const key = clientAddress(req);
  const now = Date.now();
  let f = failures.get(key);
  if (!f || now - f.first > FAIL_WINDOW) f = { count: 0, first: now, lockedUntil: 0 };
  f.count++;
  if (f.count >= MAX_FAILS) {
    f.lockedUntil = now + LOCK_TIME;
    console.log(`Locked out ${key} for ${LOCK_TIME / 60000} minutes after ${f.count} wrong passwords.`);
  }
  failures.set(key, f);
}

function recordSuccess(req) { failures.delete(clientAddress(req)); }

setInterval(() => {
  const now = Date.now();
  for (const [key, f] of failures) {
    if ((f.lockedUntil && f.lockedUntil < now) || (!f.lockedUntil && now - f.first > FAIL_WINDOW)) failures.delete(key);
  }
}, 60 * 1000).unref();

/* ------------------------------------------- relay tickets (Private mode) */

// Private mode used to put its password-derived key in the relay's web address,
// where hosting logs can record it. Now the file sends the key in a request body
// (never logged) and gets back a random ticket that only works for TICKET_TIME.
const TICKET_TIME = 15 * 60 * 1000;
const tickets = new Map(); // ticket -> expiry time

function newTicket() {
  const t = crypto.randomBytes(24).toString('hex');
  tickets.set(t, Date.now() + TICKET_TIME);
  return t;
}

function validTicket(t) {
  const exp = tickets.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { tickets.delete(t); return false; }
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const [t, exp] of tickets) if (exp < now) tickets.delete(t);
}, 60 * 1000).unref();

/** Blocks localhost and private network addresses unless ALLOW_PRIVATE is set. */
function isBlockedHost(hostname) {
  if (ALLOW_PRIVATE) return false;
  const h = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true;
  if (net.isIP(h)) return isPrivateIp(h);
  return false;
}

// Addresses that aren't on the public internet: this machine, private and
// cloud-internal networks, and reserved ranges.
const PRIVATE_RANGES = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]].forEach(([a, p]) => PRIVATE_RANGES.addSubnet(a, p, 'ipv4'));
[['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['100::', 64],
  ['2001:db8::', 32]].forEach(([a, p]) => PRIVATE_RANGES.addSubnet(a, p, 'ipv6'));

function isPrivateIp(ip) {
  ip = String(ip).replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  // IPv4 written as IPv6 (::ffff:127.0.0.1 or ::ffff:7f00:1) is checked as IPv4.
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
  if (dotted) ip = dotted[1];
  else if (hex) {
    const n = (parseInt(hex[1], 16) << 16) | parseInt(hex[2], 16);
    ip = [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  }
  const type = net.isIPv4(ip) ? 'ipv4' : net.isIPv6(ip) ? 'ipv6' : null;
  return type ? PRIVATE_RANGES.check(ip, type) : true;
}

/**
 * A DNS lookup that refuses names pointing at private addresses. It runs at the
 * moment of connecting, so a name can't pass a check and then switch to an
 * internal address ("DNS rebinding"). Used for every outgoing connection.
 */
function safeLookup(hostname, options, callback) {
  if (typeof options === 'function') { callback = options; options = {}; }
  if (typeof options === 'number') options = { family: options };
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const bad = !ALLOW_PRIVATE && addresses.find((a) => isPrivateIp(a.address));
    if (bad) {
      const e = new Error(`${hostname} points to a private address (${bad.address})`);
      e.code = 'EPRIVATEADDR';
      return callback(e);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

const safeAgent = new Agent({ connect: { lookup: safeLookup } });
const PRIVATE_MESSAGE = 'Local and private network addresses are blocked. Set ALLOW_PRIVATE=true to allow them.';

/** "/p/https://example.com/a?b" -> URL("https://example.com/a?b") */
function decodeTarget(reqUrl) {
  let rest = reqUrl.slice(PREFIX.length);
  // Some browsers and servers squash "https://" into "https:/".
  rest = rest.replace(/^(https?|wss?):\/*/i, '$1://');
  if (!/^(https?|wss?):\/\//i.test(rest)) rest = 'https://' + rest;
  try { return new URL(rest); } catch { return null; }
}

/**
 * Decodes a page using its real character set: the BOM, then the Content-Type
 * header, then a <meta charset> (or CSS @charset) near the top. Falls back to
 * UTF-8. Pages are always sent on as UTF-8.
 */
function detectCharset(buf, contentType, isHtml) {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return 'utf-8';
  if (buf[0] === 0xff && buf[1] === 0xfe) return 'utf-16le';
  if (buf[0] === 0xfe && buf[1] === 0xff) return 'utf-16be';
  const header = /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType || '');
  if (header) return header[1];
  const start = buf.subarray(0, 4096).toString('latin1');
  const meta = isHtml
    ? /<meta[^>]+charset\s*=\s*["']?\s*([\w.:-]+)/i.exec(start)
    : /^@charset\s+["']([\w.:-]+)["']/i.exec(start);
  return meta ? meta[1] : 'utf-8';
}

function decodeText(buf, contentType, isHtml) {
  let label = detectCharset(buf, contentType, isHtml).toLowerCase();
  if (label.startsWith('utf-16') && !(buf[0] === 0xff || buf[0] === 0xfe)) label = 'utf-8'; // a meta tag can't really say UTF-16
  try { return new TextDecoder(label).decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}

/** Turns any link found in a page into a link that goes through the proxy. */
function toProxy(link, base) {
  if (link == null) return link;
  const t = String(link).trim();
  if (!t || /^(data:|blob:|javascript:|mailto:|tel:|about:|#)/i.test(t) || t.startsWith(PREFIX)) return link;
  let abs;
  try { abs = new URL(t.replace(/&amp;/g, '&'), base); } catch { return link; }
  if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return link;
  return PREFIX + abs.href;
}

function rewriteCss(css, base) {
  return css
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => `url(${q}${toProxy(u, base)}${q})`)
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, u) => `@import ${q}${toProxy(u, base)}${q}`);
}

function rewriteSrcset(value, base) {
  return value.split(',').map((part) => {
    const [u, ...desc] = part.trim().split(/\s+/);
    return [toProxy(u, base), ...desc].join(' ');
  }).join(', ');
}

const URL_ATTRS = /(\s(?:href|src|action|formaction|poster|background|data-src|data-href)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
const SRCSET_ATTR = /(\s(?:srcset|data-srcset)\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi;

function rewriteHtml(html, base) {
  // Rewrite URL attributes inside each tag.
  html = html.replace(/<[a-zA-Z][^>]*>/g, (tag) => {
    if (/^<meta\b/i.test(tag) && /http-equiv\s*=\s*["']?content-security-policy/i.test(tag)) return '';
    return tag
      .replace(/\s(integrity|nonce)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(URL_ATTRS, (m, pre, d, s, bare) => {
        const v = d ?? s ?? bare;
        const q = d != null ? '"' : s != null ? "'" : '"';
        return `${pre}${q}${toProxy(v, base)}${q}`;
      })
      .replace(SRCSET_ATTR, (m, pre, d, s) => {
        const q = d != null ? '"' : "'";
        return `${pre}${q}${rewriteSrcset(d ?? s, base)}${q}`;
      })
      .replace(/(<meta\b[^>]*content\s*=\s*["']\s*\d+\s*;\s*url=)([^"']+)/i, (m, pre, u) => pre + toProxy(u, base));
  });
  // Rewrite url(...) inside <style> blocks and style="" attributes.
  html = rewriteCss(html, base);
  // Inject the helper that catches links made by JavaScript.
  const inject = '<script src="/__proxy/client.js"></script>';
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (h) => h + inject);
  return inject + html;
}

function rewriteSetCookie(cookie, target, attrs) {
  const parts = cookie.split(';').map((p) => p.trim()).filter(Boolean);
  const out = [parts[0]];
  let cookiePath = '/';
  for (const p of parts.slice(1)) {
    const key = p.split('=')[0].toLowerCase();
    if (key === 'domain' || key === 'secure' || key === 'samesite' || key === 'partitioned') continue;
    if (key === 'path') { cookiePath = p.slice(p.indexOf('=') + 1) || '/'; continue; }
    out.push(p);
  }
  out.push(`Path=${PREFIX}${target.origin}${cookiePath.startsWith('/') ? cookiePath : '/' + cookiePath}`);
  return out.join('; ') + attrs;
}

/**
 * Cookie settings. Over HTTPS (or on localhost) cookies are made usable inside
 * a frame, so the downloaded index.html can show sites within itself.
 * "Partitioned" keeps them working in browsers that block third-party cookies.
 */
function cookieAttrs(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  return isSecureRequest(req) || local ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('Request body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendText(res, status, text, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...extra });
  res.end(text);
}

function errorPage(res, status, message) {
  const safe = String(message).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  sendText(res, status, `<!DOCTYPE html><meta charset="utf-8"><title>Proxy error</title>
<body style="font-family:system-ui;max-width:640px;margin:15vh auto;padding:0 20px;color:#222">
<h1 style="font-size:22px">Couldn't load that page</h1><p>${safe}</p><p><a href="/">Back to the proxy home page</a></p></body>`,
  'text/html; charset=utf-8');
}

function isSecureRequest(req) {
  return req.socket.encrypted || String(req.headers['x-forwarded-proto'] || '').startsWith('https');
}

/* ------------------------------------------------------------- web proxy */

function isLoggedIn(req) {
  if (!PASSWORD) return true;
  const c = parseCookies(req.headers.cookie)[AUTH_COOKIE];
  return !!c && safeEqual(c, AUTH_TOKEN);
}

/** Only allows a same-site path like "/go?url=..." as the page to return to after logging in. */
function safeNext(next) {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

function loginPage(next, error) {
  const esc = (s) => s.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));
  return LOGIN_HTML
    .replace('<!--ERROR-->', error ? `<p class="err">${esc(typeof error === 'string' ? error : 'Wrong password.')}</p>` : '')
    .replace('<!--NEXT-->', `<input type="hidden" name="next" value="${esc(safeNext(next))}">`);
}

const lockedText = (mins) => `Too many wrong passwords. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`;

async function handleLogin(req, res) {
  const body = (await readBody(req)).toString();
  const params = new URLSearchParams(body);
  const pw = params.get('password') || '';
  const next = safeNext(params.get('next'));
  const locked = lockedMinutes(req);
  if (locked) return sendText(res, 429, loginPage(next, lockedText(locked)), 'text/html; charset=utf-8');
  if (PASSWORD && safeEqual(pw, PASSWORD)) {
    recordSuccess(req);
    res.writeHead(303, {
      location: next,
      'set-cookie': `${AUTH_COOKIE}=${AUTH_TOKEN}; Path=/; HttpOnly; Max-Age=2592000${cookieAttrs(req)}`,
    });
    return res.end();
  }
  recordFailure(req);
  const nowLocked = lockedMinutes(req);
  sendText(res, nowLocked ? 429 : 401, loginPage(next, nowLocked ? lockedText(nowLocked) : true), 'text/html; charset=utf-8');
}

/**
 * Private mode asks for a relay ticket here, sending the password-derived key
 * in the body. Plain-text body, so browsers send it from file:// without a
 * preflight check.
 */
async function handleTicket(req, res) {
  const cors = { 'access-control-allow-origin': '*' };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' });
    return res.end();
  }
  if (req.method !== 'POST') return sendText(res, 405, 'Use POST', undefined, cors);
  if (!wisp) return sendText(res, 503, 'The relay is off on this server.', undefined, cors);
  if (!PASSWORD) return sendText(res, 200, 'open', undefined, cors); // no password: use /wisp/
  const locked = lockedMinutes(req);
  if (locked) return sendText(res, 429, lockedText(locked), undefined, cors);
  const key = (await readBody(req)).toString().trim();
  if (!/^[0-9a-f]{64}$/.test(key) || !safeEqual(key, AUTH_TOKEN)) {
    recordFailure(req);
    return sendText(res, 401, 'Wrong password.', undefined, cors);
  }
  recordSuccess(req);
  sendText(res, 200, newTicket(), undefined, cors);
}

function handleGo(req, res) {
  const q = (new URL(req.url, 'http://x').searchParams.get('url') || '').trim();
  if (!q) { res.writeHead(303, { location: '/' }); return res.end(); }
  let target;
  if (/^https?:\/\//i.test(q)) target = q;
  else if (/^[^\s]+\.[^\s]{2,}$/.test(q) || /^localhost(:\d+)?(\/|$)/i.test(q)) target = 'https://' + q;
  else target = 'https://duckduckgo.com/html/?q=' + encodeURIComponent(q);
  res.writeHead(303, { location: PREFIX + target });
  res.end();
}

async function handleWebProxy(req, res, target) {
  if (target.protocol === 'wss:') target.protocol = 'https:';
  if (target.protocol === 'ws:') target.protocol = 'http:';
  if (isBlockedHost(target.hostname)) {
    return errorPage(res, 403, PRIVATE_MESSAGE);
  }

  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    const key = k.toLowerCase();
    if (HOP_HEADERS.has(key) || key.startsWith('x-forwarded') || key === 'x-real-ip' ||
        key.startsWith('cf-') || key === 'accept-encoding') continue;
    headers[key] = Array.isArray(v) ? v.join(', ') : v;
  }
  if (headers.cookie) {
    const kept = headers.cookie.split(/;\s*/).filter((c) => c && !c.startsWith('__proxy_'));
    if (kept.length) headers.cookie = kept.join('; '); else delete headers.cookie;
  }
  if (headers.origin) headers.origin = target.origin;
  if (headers.referer) {
    const r = refererTarget(headers.referer);
    if (r) headers.referer = r.href; else delete headers.referer;
  }

  const method = req.method.toUpperCase();
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req);

  let upstream;
  try {
    upstream = await fetch(target, { method, headers, body, redirect: 'manual', dispatcher: safeAgent });
  } catch (err) {
    if (err.cause?.code === 'EPRIVATEADDR') {
      return errorPage(res, 403, `${target.hostname} points to a private address. ${PRIVATE_MESSAGE}`);
    }
    return errorPage(res, 502, `${target.host} could not be reached (${err.cause?.code || err.message}).`);
  }

  const attrs = cookieAttrs(req);
  const outHeaders = {};
  upstream.headers.forEach((value, key) => {
    if (!DROP_RESPONSE_HEADERS.has(key)) outHeaders[key] = value;
  });

  const setCookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
  const cookies = setCookies.map((c) => rewriteSetCookie(c, target, attrs));
  cookies.push(`${LAST_COOKIE}=${encodeURIComponent(target.origin)}; Path=/${attrs}`);
  outHeaders['set-cookie'] = cookies;

  if (outHeaders.location) outHeaders.location = toProxy(outHeaders.location, target);

  const type = (upstream.headers.get('content-type') || '').toLowerCase();
  const noBody = method === 'HEAD' || [101, 204, 205, 304].includes(upstream.status) || !upstream.body;

  if (noBody) {
    res.writeHead(upstream.status, outHeaders);
    return res.end();
  }

  if (type.includes('text/html') || type.includes('text/css')) {
    const text = decodeText(Buffer.from(await upstream.arrayBuffer()), type, type.includes('text/html'));
    const out = type.includes('text/html') ? rewriteHtml(text, target) : rewriteCss(text, target);
    outHeaders['content-type'] = type.includes('text/html') ? 'text/html; charset=utf-8' : 'text/css; charset=utf-8';
    res.writeHead(upstream.status, outHeaders);
    return res.end(out);
  }

  res.writeHead(upstream.status, outHeaders);
  Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
}

/** Works out which proxied site a page came from, using its Referer. */
function refererTarget(referer) {
  try {
    const r = new URL(referer);
    if (r.pathname.startsWith(PREFIX)) return decodeTarget(r.pathname + r.search);
  } catch { /* ignore */ }
  return null;
}

/**
 * A page asked for "/something" on the proxy itself (usually a script building
 * a root-relative URL). Send it on to the site the page came from.
 */
function handleStray(req, res) {
  const fromReferer = req.headers.referer && refererTarget(req.headers.referer);
  const origin = fromReferer ? fromReferer.origin : parseCookies(req.headers.cookie)[LAST_COOKIE];
  if (!origin) return errorPage(res, 404, 'Page not found.');
  res.writeHead(307, { location: PREFIX + origin + req.url, 'cache-control': 'no-store' });
  res.end();
}

async function handleRequest(req, res) {
  // Forward-proxy request for a plain http:// site ("GET http://site/ HTTP/1.1").
  if (/^https?:\/\//i.test(req.url)) return handleForwardHttp(req, res);

  const pathname = req.url.split('?')[0];

  if (pathname === '/__proxy/client.js') {
    return sendText(res, 200, CLIENT_JS, 'application/javascript; charset=utf-8', { 'cache-control': 'public, max-age=3600' });
  }
  if (pathname === '/__proxy/health') return sendText(res, 200, 'ok', undefined, { 'access-control-allow-origin': '*' });
  if (pathname === '/__proxy/login' && req.method === 'POST') return handleLogin(req, res);
  if (pathname === '/__proxy/wisp-ticket') return handleTicket(req, res);

  if (!isLoggedIn(req)) {
    // Show the login page here and come back to this address afterwards.
    if (req.method === 'GET' && (pathname === '/' || pathname === '/go' || req.url.startsWith(PREFIX))) {
      return sendText(res, 200, loginPage(req.url), 'text/html; charset=utf-8');
    }
    res.writeHead(303, { location: '/' });
    return res.end();
  }

  if (pathname === '/') return sendText(res, 200, INDEX_HTML, 'text/html; charset=utf-8');
  if (pathname === '/go') return handleGo(req, res);
  if (pathname === '/__proxy/logout') {
    res.writeHead(303, {
      location: '/',
      'set-cookie': [`${AUTH_COOKIE}=; Path=/; Max-Age=0`, `${AUTH_COOKIE}=; Path=/; Max-Age=0${cookieAttrs(req)}`],
    });
    return res.end();
  }

  if (req.url.startsWith(PREFIX)) {
    const target = decodeTarget(req.url);
    if (!target) return errorPage(res, 400, 'That address is not a valid URL.');
    return handleWebProxy(req, res, target);
  }

  return handleStray(req, res);
}

/* --------------------------------------------------------- forward proxy */

/** 'ok', 'locked' or 'denied'. A missing password isn't counted as a wrong one. */
function checkProxyAuth(req) {
  if (!PASSWORD) return 'ok';
  if (lockedMinutes(req)) return 'locked';
  const h = req.headers['proxy-authorization'] || '';
  const m = /^Basic\s+(.+)$/i.exec(h);
  if (!m) return 'denied';
  const decoded = Buffer.from(m[1], 'base64').toString();
  const pw = decoded.slice(decoded.indexOf(':') + 1);
  if (safeEqual(pw, PASSWORD)) { recordSuccess(req); return 'ok'; }
  recordFailure(req);
  return lockedMinutes(req) ? 'locked' : 'denied';
}

const PROXY_AUTH_REQUIRED = 'HTTP/1.1 407 Proxy Authentication Required\r\n' +
  'Proxy-Authenticate: Basic realm="Simple Proxy"\r\nContent-Length: 0\r\n\r\n';
const PROXY_LOCKED = 'HTTP/1.1 429 Too Many Requests\r\nContent-Length: 0\r\n\r\n';

function handleForwardHttp(req, res) {
  const auth = checkProxyAuth(req);
  if (auth === 'locked') { res.writeHead(429); return res.end('Too many wrong passwords. Try again later.'); }
  if (auth !== 'ok') {
    res.writeHead(407, { 'proxy-authenticate': 'Basic realm="Simple Proxy"' });
    return res.end();
  }
  let target;
  try { target = new URL(req.url); } catch { res.writeHead(400); return res.end(); }
  if (isBlockedHost(target.hostname)) { res.writeHead(403); return res.end('Blocked address'); }

  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (!HOP_HEADERS.has(k.toLowerCase())) headers[k] = v;
  }
  headers.host = target.host;

  const lib = target.protocol === 'https:' ? require('https') : http;
  const upstream = lib.request({
    lookup: safeLookup,
    hostname: target.hostname.replace(/^\[|\]$/g, ''),
    port: target.port || (target.protocol === 'https:' ? 443 : 80),
    path: target.pathname + target.search,
    method: req.method,
    headers,
  }, (up) => {
    const out = {};
    for (const [k, v] of Object.entries(up.headers)) if (!HOP_HEADERS.has(k)) out[k] = v;
    res.writeHead(up.statusCode, out);
    up.pipe(res);
  });
  upstream.on('error', (err) => {
    const blocked = err.code === 'EPRIVATEADDR';
    if (!res.headersSent) res.writeHead(blocked ? 403 : 502);
    res.end(blocked ? 'Blocked address' : undefined);
  });
  req.pipe(upstream);
}

function handleConnect(req, clientSocket, head) {
  clientSocket.on('error', () => {});
  const auth = checkProxyAuth(req);
  if (auth === 'locked') return clientSocket.end(PROXY_LOCKED);
  if (auth !== 'ok') return clientSocket.end(PROXY_AUTH_REQUIRED);

  const m = /^\[?([^\]]+?)\]?:(\d+)$/.exec(req.url);
  if (!m) return clientSocket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  const [, host, port] = m;
  if (isBlockedHost(host)) return clientSocket.end('HTTP/1.1 403 Forbidden\r\n\r\n');

  const upstream = net.connect({ port: Number(port), host, lookup: safeLookup }, () => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head && head.length) upstream.write(head);
    upstream.pipe(clientSocket);
    clientSocket.pipe(upstream);
  });
  upstream.on('error', (err) => clientSocket.end(err.code === 'EPRIVATEADDR'
    ? 'HTTP/1.1 403 Forbidden\r\n\r\n' : 'HTTP/1.1 502 Bad Gateway\r\n\r\n'));
  clientSocket.on('close', () => upstream.destroy());
}

/* ------------------------------------------------------ wisp (libcurl.js) */

// The Wisp relay lets libcurl.html run curl in the browser. The browser does
// the HTTPS encryption itself, so this server only passes encrypted data along.
// It's optional: without `npm install`, everything else still works.
let wisp = null;
try {
  wisp = require('@mercuryworkshop/wisp-js/server').server;
  Object.assign(wisp.options, {
    allow_private_ips: ALLOW_PRIVATE,
    allow_loopback_ips: ALLOW_PRIVATE,
    allow_udp_streams: false,
    stream_limit_total: 200,
  });
  require('@mercuryworkshop/wisp-js/server').logging.set_level(
    require('@mercuryworkshop/wisp-js/server').logging.WARN);
} catch { /* package not installed */ }

/* ------------------------------------------------ WebSockets (Full mode) */

// Sites that use WebSockets (chat, live updates, games) open
// "ws(s)://proxy/p/wss://site/path"; this connects to the real site and passes
// messages both ways.
let WS = null;
try { WS = require('ws'); } catch { /* package not installed */ }
const wsServer = WS && new WS.WebSocketServer({
  noServer: true,
  handleProtocols: (protocols, req) => req.upstreamProtocol || false,
});

function proxyWebSocket(req, socket, head) {
  if (!WS) return socket.destroy();
  if (!isLoggedIn(req)) return socket.end('HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n');
  const target = decodeTarget(req.url);
  if (!target || isBlockedHost(target.hostname)) return socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
  if (target.protocol === 'https:') target.protocol = 'wss:';
  if (target.protocol === 'http:') target.protocol = 'ws:';

  const protocols = String(req.headers['sec-websocket-protocol'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  const headers = { origin: target.origin.replace(/^ws/, 'http') };
  if (req.headers['user-agent']) headers['user-agent'] = req.headers['user-agent'];
  if (req.headers['accept-language']) headers['accept-language'] = req.headers['accept-language'];
  const cookie = String(req.headers.cookie || '').split(/;\s*/).filter((c) => c && !c.startsWith('__proxy_')).join('; ');
  if (cookie) headers.cookie = cookie;

  const upstream = new WS.WebSocket(target.href, protocols, { headers, lookup: safeLookup, handshakeTimeout: 15000 });
  const early = [];
  const onEarly = (data, isBinary) => early.push([data, isBinary]);
  upstream.on('message', onEarly);
  let upgraded = false;
  upstream.on('error', () => { if (!upgraded && !socket.destroyed) socket.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n'); });
  socket.on('close', () => { if (upstream.readyState < 2) upstream.terminate(); });

  upstream.on('open', () => {
    upgraded = true;
    req.upstreamProtocol = upstream.protocol || false;
    wsServer.handleUpgrade(req, socket, head, (client) => {
      upstream.off('message', onEarly);
      for (const [data, isBinary] of early) client.send(data, { binary: isBinary });
      upstream.on('message', (data, isBinary) => client.readyState === 1 && client.send(data, { binary: isBinary }));
      client.on('message', (data, isBinary) => upstream.readyState === 1 && upstream.send(data, { binary: isBinary }));
      const closeCode = (c) => (c >= 1000 && c < 5000 && c !== 1005 && c !== 1006 ? c : 1000);
      upstream.on('close', (code, reason) => client.close(closeCode(code), reason));
      client.on('close', (code, reason) => upstream.close(closeCode(code), reason));
      upstream.on('error', () => client.terminate());
      client.on('error', () => upstream.terminate());
    });
  });
}

/**
 * Upgrades: Full-mode WebSockets at /p/..., and the Wisp relay at
 * /wisp/t/<ticket>/ (or /wisp/ when there's no password).
 */
function handleUpgrade(req, socket, head) {
  socket.on('error', () => {});
  if (req.url.startsWith(PREFIX)) return proxyWebSocket(req, socket, head);
  const m = /^\/wisp\/(?:t\/([0-9a-f]{48})\/)?$/.exec(req.url.split('?')[0]);
  if (!wisp || !m) return socket.destroy();
  if (PASSWORD && !(m[1] && validTicket(m[1]))) {
    socket.end('HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  wisp.routeRequest(req, socket, head);
}

/* ------------------------------------------------------------------ start */

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) errorPage(res, 500, err.message);
    else res.destroy();
  });
});
server.on('connect', handleConnect);
server.on('upgrade', handleUpgrade);
server.on('clientError', (err, socket) => socket.destroy());

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`Simple Proxy is running.`);
  console.log(`  Web proxy:     http://${shown}:${PORT}`);
  console.log(`  Forward proxy: ${shown}:${PORT}  (use as your HTTP and HTTPS proxy)`);
  console.log(wisp ? '  Private-mode relay: on (/wisp/)' : '  Private-mode relay: off (run "npm install" to turn it on)');
  console.log(WS ? '  WebSockets in Full mode: on' : '  WebSockets in Full mode: off (run "npm install" to turn them on)');
  console.log(PASSWORD ? '  Password protection is ON.' : '  No password set. Set PROXY_PASSWORD before putting this online.');
});
