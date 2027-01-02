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
 *   PORT, HOST, PROXY_PASSWORD, ADMIN_PASSWORD, ALLOW_PRIVATE
 *   ENCRYPTED_DNS: on (default), only (never the ordinary way), off
 *   IPV6: on (default: used first wherever this server can), off
 */

const http = require('http');
const net = require('net');
const dns = require('dns');
const https = require('https');
const tls = require('tls');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const zlib = require('zlib');
const { PassThrough, Readable, Transform, pipeline } = require('stream');

// Hosts that can't set environment variables (game-server panels): a .env file next to this
// one, with lines like PROXY_PASSWORD=..., fills in whatever isn't already set.
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  });
} catch (e) {}
// SERVER_PORT is what those panels give the server.
const PORT = Number(process.env.PORT) || Number(process.env.SERVER_PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const PASSWORD = process.env.PROXY_PASSWORD || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ALLOW_PRIVATE = /^(1|true|yes)$/i.test(process.env.ALLOW_PRIVATE || '');
// Public game pages (no password): the addresses they're allowed to run from, comma-separated,
// e.g. https://my-game.netlify.app. Left empty, the game doors stay shut.
const GAME_SITES = (process.env.GAME_SITES || '').split(',').map((s) => s.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean);
// The owner's Netlify copy of the game, wherever the game doors are open.
if (GAME_SITES.length && !GAME_SITES.includes('https://madaline-cars.netlify.app')) GAME_SITES.push('https://madaline-cars.netlify.app');
// A downloaded copy opened from the computer has no address ("null"); allowed unless turned off.
const GAME_FILES = !/^(0|false|no)$/i.test(process.env.GAME_ALLOW_FILES || '');
const PREFIX = '/p/';
const AUTH_COOKIE = '__proxy_auth';
const BROWSER_COOKIE = '__proxy_browser'; // made when it logs in (see checkKey)
const RTC_COOKIE = '__proxy_rtc';      // there when the app allows WebRTC (public/client.js reads it)
const LAST_COOKIE = '__proxy_last';
const MAX_BODY = 25 * 1024 * 1024; // 25 MB upload limit through the web proxy

const sha = (s) => crypto.createHash('sha256').update(s).digest();
const AUTH_TOKEN = PASSWORD ? sha('simple-proxy:' + PASSWORD).toString('hex') : '';
// Access the owner gives someone without the password.
// The key holds its id, when it ends and how many minutes of use it allows, signed with the
// password, so every server with the same password accepts it. Each server remembers how much
// of it was used and whether the owner took it back.
const grantState = new Map(); // id -> { address, until, useMin, usedMs, last, revoked, t }
function grantKey(id, untilMin, useMin) {
  const b = Buffer.alloc(14);
  Buffer.from(id, 'hex').copy(b, 0, 0, 8);
  b.writeUInt32BE(untilMin >>> 0, 8); b.writeUInt16BE(useMin & 0xffff, 12);
  const sig = crypto.createHmac('sha256', AUTH_TOKEN).update(b).digest().subarray(0, 18);
  return Buffer.concat([b, sig]).toString('hex');
}
/** The grant this key is, if it's real: { id, until, useMin, ended } (ended: over or taken back). */
function grantOf(key) {
  if (!PASSWORD || !/^[0-9a-f]{64}$/.test(key || '')) return null;
  const b = Buffer.from(key, 'hex'), id = b.subarray(0, 8).toString('hex');
  if (grantKey(id, b.readUInt32BE(8), b.readUInt16BE(12)) !== key) return null;
  const until = b.readUInt32BE(8) * 60000, useMin = b.readUInt16BE(12), st = grantState.get(id);
  const ended = !!(st && st.revoked) || (until && Date.now() > until) || (useMin && st && st.usedMs >= useMin * 60000);
  return { id, until, useMin, st, ended };
}
/** The password's key, or access the owner gave that hasn't ended. */
function keyOk(key) {
  if (!/^[0-9a-f]{64}$/.test(key || '')) return false;
  if (safeEqual(key, AUTH_TOKEN)) return true;
  const g = grantOf(key);
  return !!g && !g.ended;
}

const PUBLIC = path.join(__dirname, 'public');
const read = (f) => fs.readFileSync(path.join(PUBLIC, f), 'utf8');
const INDEX_HTML = read('index.html');
const ICON_SVG = decodeURIComponent((/rel="icon" href="data:image\/svg\+xml,([^"]*)"/.exec(INDEX_HTML) || [])[1] || '');
const LOGIN_HTML = read('login.html');
const CLIENT_JS = read('client.js');

// Added by the hosts in front of this server. They hold the visitor's own address, so they stay here.
const HOST_HEADERS = /^(via|forwarded|x-forwarded(-.*)?|x-real-ip|x-client-ip|x-cluster-client-ip|true-client-ip|fastly-client-ip|x-request-start|x-railway-.*|x-render-.*|rndr-id|x-vercel-.*|x-envoy-.*|fly-.*|cf-.*|cdn-loop)$/i;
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
const MAX_FAILS = 5;
const FAIL_WINDOW = 15 * 60 * 1000;
const LOCK_TIME = 5 * 60 * 1000;
// Browsers on one network are counted apart by an id they send themselves, so a network has a limit of its own too.
const MAX_NET_FAILS = 20;
const failures = new Map(); // address -> { count, first, lockedUntil }
// Behind a hosting proxy (Render sets RENDER=true) the visitor's address is the
// last entry in X-Forwarded-For; anywhere else that header could be faked.
const TRUST_PROXY = /^(1|true|yes)$/i.test(process.env.TRUST_PROXY || process.env.RENDER || '');

// Some networks (school Wi-Fi, mobile data) change a person's address every few minutes.
// Each page sends a lasting browser id with its check-in, so that browser keeps the
// address it was first seen with, and its new addresses count as that one for a while.
const devAddr = new Map(); // browser id -> the address it was first seen with
const addrAlias = new Map(); // newer address -> { to: first address, t }
const ALIAS_TIME = 30 * 60 * 1000;
function clientAddress(req) {
  // A check-in names its browser; Simple Proxy's own requests carry it in the spdev cookie.
  if (req._addr) return req._addr;
  const ck = /(?:^|;\s*)spdev=([a-z0-9]{8,32})/.exec(String(req.headers.cookie || ''));
  if (ck && devAddr.has('sp:' + ck[1])) return devAddr.get('sp:' + ck[1]);
  const raw = rawAddress(req), x = addrAlias.get(raw);
  return x && Date.now() - x.t < ALIAS_TIME ? x.to : raw;
}
/** Ties this check-in's browser id to one lasting address (see devAddr above). */
// Browsers that share one network (a school, a family) each get their own label: the
// first is the plain address, the next ones "address #2", "#3" and so on (per game or app).
function noteDevice(req, dev, app) {
  if (!/^[a-z0-9]{8,32}$/.test(dev || '')) return;
  const raw = rawAddress(req), key = app + ':' + dev;
  let a = devAddr.get(key);
  if (!a) {
    const taken = new Set();
    for (const [k, v] of devAddr) if (k.startsWith(app + ':')) taken.add(v);
    a = raw;
    for (let n = 2; taken.has(a); n++) a = raw + ' #' + n;
    devAddr.set(key, a);
    if (devAddr.size > 3000) devAddr.delete(devAddr.keys().next().value);
    saveDevices();
  }
  req._addr = a;
  const base = a.replace(/ #\d+$/, '');
  if (base !== raw) addrAlias.set(raw, { to: a, t: Date.now() }); else addrAlias.delete(raw);
}
function rawAddress(req) {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) {
    const list = String(req.headers['x-forwarded-for']).split(',').map((s) => s.trim()).filter(Boolean);
    if (list.length) return list[list.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}

/** The network a request came from: its address, or for IPv6 the first half (one home has all of those). */
function netKey(req) {
  const ip = String(rawAddress(req)).replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '');
  return 'network ' + (net.isIPv6(ip) ? ip6Bytes(ip).subarray(0, 8).toString('hex') : ip);
}
/** Minutes left on a lockout, or 0 if this address may try a password. */
function lockedMinutes(req) {
  let most = 0;
  for (const key of [clientAddress(req), netKey(req)]) {
    const f = failures.get(key);
    if (!f || !f.lockedUntil) continue;
    const left = f.lockedUntil - Date.now();
    if (left <= 0) failures.delete(key); else most = Math.max(most, Math.ceil(left / 60000));
  }
  return most;
}

function recordFailure(req) {
  const now = Date.now();
  for (const [key, max] of [[clientAddress(req), MAX_FAILS], [netKey(req), MAX_NET_FAILS]]) {
    let f = failures.get(key);
    if (!f || now - f.first > FAIL_WINDOW) f = { count: 0, first: now, lockedUntil: 0 };
    f.count++;
    if (f.count >= max) {
      f.lockedUntil = now + LOCK_TIME;
      console.log(`Locked out ${key} for ${LOCK_TIME / 60000} minutes after ${f.count} wrong passwords.`);
    }
    failures.set(key, f);
  }
}

function recordSuccess(req) { failures.delete(clientAddress(req)); }

// Keys that come with every request (the login cookie, a page's check-ins) count too, or they'd be a way to try
// passwords without end. A browser sends the same old one again and again, so each wrong one counts once.
// While an address is locked out, only browsers that have shown the right key before get an answer.
const wrongKeys = new Map(), knownBrowsers = new Map(); // -> when
const keep = (map, key) => { map.delete(key); map.set(key, Date.now()); if (map.size > 5000) map.delete(map.keys().next().value); };
const browserMark = (browser, key) => browser ? sha(browser + ' ' + key).toString('hex') : '';
/** 'ok', 'ended' (access that was given, and is over), 'locked', 'wrong' or 'none'. */
function checkKey(req, key, browser) {
  if (!PASSWORD) return 'ok';
  if (!/^[0-9a-f]{64}$/.test(key || '')) return 'none';
  const good = keyOk(key), mark = browserMark(browser, key);
  if (good && mark && knownBrowsers.has(mark)) return 'ok';
  if (!good && grantOf(key)) return 'ended';
  if (lockedMinutes(req)) return 'locked';
  if (good) { if (mark) keep(knownBrowsers, mark); return 'ok'; }
  const had = netKey(req) + ' ' + sha(key).toString('hex');
  if (!(Date.now() - wrongKeys.get(had) < FAIL_WINDOW)) { keep(wrongKeys, had); recordFailure(req); }
  return 'wrong';
}

setInterval(() => {
  const now = Date.now();
  for (const [key, f] of failures) {
    if ((f.lockedUntil && f.lockedUntil < now) || (!f.lockedUntil && now - f.first > FAIL_WINDOW)) failures.delete(key);
  }
}, 60 * 1000).unref();

/* --------------------------------------------------- one fixed way out */

// EGRESS_PROXY=socks5://name:password@host:port (or http://...): everything this server asks of other
// sites leaves through that one machine, so they always see the same address. When it's down,
// requests fail: they never go out another way. UPSTREAM_PROXY_URL is the same setting under another name; the
// login can also be apart from the address, in PROXY_AUTH_USER and PROXY_AUTH_PASS.
// Every browsing session has connections of its own: see exitNow. Services with many addresses also pick one by a
// word in the user name: PROXY_APPEND_SESSION_ID=true puts the session's id there, in place of {session} or else at
// the end (name-session-id). With false the login is sent exactly as it is. Not set: false for socks5:// and
// socks5h://, and for http:// true only if the name has {session} in it.
const EGRESS = (() => {
  const env = process.env, v = String(env.UPSTREAM_PROXY_URL || env.EGRESS_PROXY || '').trim();
  if (!v) return null;
  try {
    const u = new URL(v), kind = { 'socks5:': 'socks', 'socks5h:': 'socks', 'http:': 'http' }[u.protocol];
    if (!kind || !u.hostname) throw new Error('kind');
    return { kind, host: u.hostname.replace(/^\[|\]$/g, ''), port: Number(u.port) || (kind === 'socks' ? 1080 : 80), user: env.PROXY_AUTH_USER || decodeURIComponent(u.username), pass: env.PROXY_AUTH_USER ? env.PROXY_AUTH_PASS || '' : decodeURIComponent(u.password) };
  } catch {
    console.error('UPSTREAM_PROXY_URL (or EGRESS_PROXY) is not an address like socks5://name:password@host:port. Not starting without it.');
    process.exit(1);
  }
})();
// UPSTREAM_PROXY_HOSTS="reddit.com, quizlet.com": only these sites (and everything under them) go through the exit, and
// fail when it's down; the rest goes the server's usual way. Empty: everything goes through it. Someone who turned
// the VPN on and picked this gateway still gets it for every site.
const EGRESS_HOSTS = (() => {
  const said = String(process.env.UPSTREAM_PROXY_HOSTS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (!said.length || said.includes('*')) return [];
  const list = said.map((x) => x.replace(/^[a-z]+:\/\//, '').replace(/[/:?#].*$/, '').replace(/^(\*?\.)+|\.+$/g, '').replace(/^www\./, ''));
  if (!EGRESS) { console.error('UPSTREAM_PROXY_HOSTS does nothing without UPSTREAM_PROXY_URL.'); return []; }
  const bad = said.filter((x, i) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(list[i]));
  // (Left out, that site would quietly go the other way.)
  if (bad.length) { console.error('UPSTREAM_PROXY_HOSTS has something in it that is not a site like reddit.com: ' + bad.join(' ') + '. Not starting with it.'); process.exit(1); }
  // YouTube gives a video only to the address that asked for its page, so the two go together.
  if (list.includes('youtube.com')) list.push('googlevideo.com', 'youtu.be', 'youtube-nocookie.com', 'youtubei.googleapis.com');
  return [...new Set(list)];
})();
/** Whether host goes through the exit. way: 'direct' (the VPN switch is off), 'vpn' (it's on), or '' (not said). */
function throughExit(host, way) {
  if (!EGRESS) return false;
  if (!EGRESS_HOSTS.length) return way !== 'direct';
  const h = String(host).toLowerCase().replace(/\.$/, '');
  return way === 'vpn' || EGRESS_HOSTS.some((x) => h === x || h.endsWith('.' + x));
}
const GATEWAY = 'sp.gateway';              // what a relay stream asks for to go through the exit (see RelaySocket)
let egressState = EGRESS ? 'not tried yet' : 'off';

// Each browsing session's own way out: its id, and connections that no other session uses.
const PER_SESSION = !!EGRESS || !!process.env.ADAPTER_URL;
const APPEND_ID = !!EGRESS && !!EGRESS.user && (process.env.PROXY_APPEND_SESSION_ID ? /^(1|true|yes|on)$/i.test(process.env.PROXY_APPEND_SESSION_ID.trim())
  : EGRESS.kind === 'http' && EGRESS.user.includes('{session}'));
const userFor = (id) => !EGRESS ? '' : !APPEND_ID ? EGRESS.user : EGRESS.user.includes('{session}') ? EGRESS.user.split('{session}').join(id) : EGRESS.user + '-session-' + id;
const SESSION_REST = 30 * 60 * 1000;       // away for this long: a new session
// Each session has two sets that never mix: one for the gateway and one for going straight ("direct"), which is
// only used when the person's own VPN switch says off. Whatever asks for the gateway gets it or an error.
// (With UPSTREAM_PROXY_HOSTS the two are: the listed sites only, and every site.)
const asking = new AsyncLocalStorage();    // { s, way }: which session the request being handled belongs to, and which way
const exits = new Map();                   // session -> its exit, least used first
const people = new Map();                  // for those who bring no session of their own: who -> { s, last }
function sessionOf(req) {
  // The page renderer says it in the name it logs in with: vpn-<session> or direct-<session>.
  const login = /^Basic\s+(.+)$/i.exec(req.headers['proxy-authorization'] || ''), said = login && /^(vpn|direct)(?:-([a-z0-9]{8,40}))?:/.exec(Buffer.from(login[1], 'base64').toString());
  if (said) return { s: said[2] || 'renderer', way: said[1] };
  if (!PER_SESSION) return { s: '', way: '' };
  const m = /^\/(?:wisp|bare)\/t\/([0-9a-f]{48})\//.exec(req.url || ''), t = m && tickets.get(m[1]);
  if (t && t.s) return t;
  const who = clientAddress(req) + ' ' + (req.headers['user-agent'] || ''), now = Date.now();
  let p = people.get(who);
  if (!p || now - p.last > SESSION_REST) p = { s: crypto.randomBytes(12).toString('hex'), way: '' };
  p.last = now;
  people.delete(who); people.set(who, p);
  if (people.size > 2000) people.delete(people.keys().next().value);
  return p;
}
/** This person starts over as session s: nothing of the last one is used again. */
function newSession(req, s, way) {
  if (!PER_SESSION || !s) return;
  const who = clientAddress(req) + ' ' + (req.headers['user-agent'] || ''), had = people.get(who);
  people.set(who, { s, way, last: Date.now() });
  if (!had || had.s === s) return;
  for (const key of [had.s, had.s + ' direct', had.s + ' vpn']) {
    const x = exits.get(key);
    exits.delete(key);
    if (x) adapterForget(x.id);
  }
}
/** The exit of the session being handled. */
function exitNow(way) {
  const a = asking.getStore() || {}, w = way || a.way || '', some = EGRESS_HOSTS.length > 0;
  const direct = !!EGRESS && !some && w === 'direct', all = some && w === 'vpn', s = (a.s || 'server') + (direct ? ' direct' : all ? ' vpn' : '');
  let x = exits.get(s);
  if (!x) x = { s, direct, way: direct ? 'direct' : all ? 'vpn' : '', n: 0, moved: 0 };
  if (!x.id) newExit(x);
  exits.delete(s); exits.set(s, x);
  if (exits.size > 500) exits.delete(exits.keys().next().value);
  return x;
}
function newExit(x) {
  if (x.id) adapterForget(x.id);
  x.id = crypto.createHash('sha256').update(x.s + ' ' + x.n).digest('hex').slice(0, 12);
  x.user = userFor(x.id);
  x.fails = 0; x.places = new Set();
  x.http = new EgressHttp(POOL, x); x.https = new EgressHttps(POOL, x);
  x.liveHttp = new EgressHttp({}, x); x.liveHttps = new EgressHttps({}, x);
  x.dispatcher = null;
}
// Only for an address that has stopped working: several tries in a row, to more than one site, got nowhere.
// A site that answers, also with "too many requests", is never a reason: that is waited out.
function exitFailed(x, id, place) {
  if (!EGRESS || x.direct || x.id !== id) return;
  x.fails++; x.places.add(place);
  if (x.fails < 4 || x.places.size < 2 || Date.now() - x.moved < 60000) return;
  x.moved = Date.now(); x.n++; newExit(x);
  console.log('An exit stopped working for a session: it starts over' + (APPEND_ID ? ' with a new address.' : ' with new connections.'));
}

/** Reads from a socket until enough() says how many bytes the answer has; the rest stays for later. */
function readAnswer(sock, enough) {
  return new Promise((ok, no) => {
    let got = Buffer.alloc(0);
    const done = (e, b) => { sock.off('readable', more); sock.off('error', fail); sock.off('close', gone); if (e) no(e); else ok(b); };
    const fail = (e) => done(e), gone = () => done(new Error('the exit closed the connection'));
    const more = () => {
      for (let c; (c = sock.read()) !== null;) {
        got = Buffer.concat([got, c]);
        const n = enough(got);
        if (n > 0 && got.length >= n) { if (got.length > n) sock.unshift(got.subarray(n)); return done(null, got.subarray(0, n)); }
        if (got.length > 16384) return done(new Error('not a proxy answer'));
      }
    };
    sock.on('readable', more); sock.on('error', fail); sock.on('close', gone);
    more();
  });
}
function ip6Bytes(ip) {
  const [a, b] = new URL(`http://[${ip}]`).hostname.slice(1, -1).split('::').map((x) => x ? x.split(':') : []);
  const all = b ? [...a, ...Array(8 - a.length - b.length).fill('0'), ...b] : a;
  return Buffer.from(all.map((x) => x.padStart(4, '0')).join(''), 'hex');
}
async function egressOnce(ip, port, user) {
  const sock = net.connect({ host: EGRESS.host, port: EGRESS.port, lookup: plainLookup });
  const limit = setTimeout(() => sock.destroy(new Error('the exit did not answer in time')), 10000);
  try {
    await new Promise((ok, no) => { sock.once('connect', ok); sock.once('error', no); });
    sock.setNoDelay(true); sock.setKeepAlive(true, 30000);
    if (EGRESS.kind === 'http') {
      const to = (net.isIPv6(ip) ? `[${ip}]` : ip) + ':' + port;
      const auth = user ? 'Proxy-Authorization: Basic ' + Buffer.from(user + ':' + EGRESS.pass).toString('base64') + '\r\n' : '';
      sock.write(`CONNECT ${to} HTTP/1.1\r\nHost: ${to}\r\n${auth}\r\n`);
      const said = await readAnswer(sock, (b) => b.indexOf('\r\n\r\n') + 4 > 3 ? b.indexOf('\r\n\r\n') + 4 : 0);
      const code = Number((/^HTTP\/1\.\d (\d+)/.exec(said.toString('latin1')) || [])[1]);
      if (code !== 200) throw Object.assign(new Error(code === 407 ? 'the exit refused the login' : 'the exit answered ' + code), { said: true, down: code >= 502 && code <= 504, code: code === 407 ? 'EACCES' : 'ECONNREFUSED' });
    } else {
      sock.write(Buffer.from(user ? [5, 1, 2] : [5, 1, 0]));
      const way = await readAnswer(sock, () => 2);
      if (way[0] !== 5 || way[1] === 255) throw Object.assign(new Error('the exit refused the login'), { said: true, code: 'EACCES' });
      if (way[1] === 2) {
        const u = Buffer.from(user), p = Buffer.from(EGRESS.pass);
        sock.write(Buffer.concat([Buffer.from([1, u.length]), u, Buffer.from([p.length]), p]));
        if ((await readAnswer(sock, () => 2))[1] !== 0) throw Object.assign(new Error('the exit refused the login'), { said: true, code: 'EACCES' });
      }
      const six = net.isIPv6(ip), p2 = Buffer.alloc(2); p2.writeUInt16BE(port);
      const at = six ? ip6Bytes(ip) : Buffer.from(ip.split('.').map(Number));
      sock.write(Buffer.concat([Buffer.from([5, 1, 0, six ? 4 : 1]), at, p2]));
      const r = await readAnswer(sock, (b) => b.length < 5 ? 0 : b[3] === 1 ? 10 : b[3] === 4 ? 22 : 7 + b[4]);
      if (r[1] !== 0) throw Object.assign(new Error('the exit could not reach it (' + r[1] + ')'), { said: true, code: r[1] === 5 ? 'ECONNREFUSED' : 'EHOSTUNREACH' });
    }
    return sock;
  } catch (e) { sock.destroy(); throw e; } finally { clearTimeout(limit); }
}
/** The address of a name. way: 'vpn' (through the exit, or it fails) or 'direct'. */
const addressOf = (h, way) => net.isIP(h) ? h : new Promise((ok, no) => asking.run({ ...asking.getStore(), way }, () => dns.lookup(h, (e, x) => e ? no(e) : ok(x))));
/** A connection to a number. name: the site's. When its IPv6 address doesn't answer soon, its IPv4 one is used, and stays so for a while. */
async function dial(ip, port, name) {
  const to = async (host, most) => {
    const sock = net.connect({ host, port: Number(port) }), late = most && setTimeout(() => sock.destroy(new Error('too slow')), most);
    try { await new Promise((ok, no) => { sock.once('connect', ok); sock.once('error', no); }); return sock; } catch (e) { sock.destroy(); throw e; } finally { clearTimeout(late); }
  };
  const site = String(name || '').toLowerCase().replace(/\.$/, '');
  if (!net.isIPv6(ip) || !site || net.isIP(site.replace(/^\[|\]$/g, ''))) return to(ip);
  if (sixFine(site)) try { return await to(ip, 1000); } catch { /* the other one */ }
  const four = await new Promise((ok) => asking.run({ ...asking.getStore(), way: 'direct' }, () => dns.lookup(site, { family: 4 }, (e, x) => ok(e ? '' : x))));
  if (!four || isBlockedHost(four)) return to(ip);       // (it only has the one)
  if (noSix.size > 4000) noSix.clear();
  noSix.set(site, Date.now() + SIX_AGAIN);
  return to(four);
}
async function straightTo(host, port) {
  const h = String(host).replace(/^\[|\]$/g, '');
  const ip = await addressOf(h, 'direct');
  if (isBlockedHost(ip)) throw Object.assign(new Error('blocked address'), { code: 'EACCES' });
  const sock = await dial(ip, port, h);
  sock.setNoDelay(true); sock.setKeepAlive(true, 30000);
  return sock;
}
const NO_GATEWAY = "the VPN gateway isn't working, and " + (EGRESS_HOSTS.length ? 'this site only goes through it' : 'nothing goes out without it');
/** A connection to host:port, through the exit if this site goes that way. Names are looked up here, so the private
    address checks still count. name: the site's, when host is its number already. */
async function egressTo(host, port, exit, name) {
  const x = exit || exitNow();
  if (!throughExit(name || host, x.way)) return straightTo(host, port);
  const h = String(host).replace(/^\[|\]$/g, '');
  const ip = await addressOf(h, 'vpn');
  if (isBlockedHost(ip)) throw Object.assign(new Error('blocked address'), { code: 'EACCES' });
  for (let n = 0; ; n++) {
    const id = x.id;
    try { const sock = await egressOnce(ip, Number(port), x.user); egressState = 'ok'; if (x.id === id) { x.fails = 0; x.places.clear(); } return sock; } catch (e) {
      if (!e.said || e.down) exitFailed(x, id, h);
      if (!e.said || e.code === 'EACCES') egressState = 'failing';
      if (e.said || n) { if (!e.said || e.down || e.code === 'EACCES') e.gateway = true; throw e; }                       // once more when the exit itself didn't answer
      await new Promise((ok) => setTimeout(ok, 300));
    }
  }
}
// Connections to sites: today's encryption, kept open and used again, and no more than this many at once to
// one site (many at once is what makes sites answer "too many requests"). The rest wait their turn.
const TLS_NOW = { minVersion: 'TLSv1.2', maxVersion: 'TLSv1.3' };
const PER_SITE = Math.max(1, parseInt(process.env.MAX_PER_SITE, 10) || 32);
const POOL = { keepAlive: true, maxSockets: PER_SITE, scheduling: 'lifo', timeout: 5000 };
function overTls(sock, o) { return tls.connect({ ...o, ...TLS_NOW, host: undefined, port: undefined, path: undefined, socket: sock, servername: o.servername || (net.isIP(o.host || '') ? '' : o.host) }); }
const SERVER = { s: 'server', way: '' };
class EgressHttp extends http.Agent {
  constructor(o, exit) { super(o); this.exit = exit; }
  createConnection(o, done) { egressTo(o.host, o.port, this.exit || asking.run(SERVER, exitNow), o.servername).then((sock) => done(null, sock), done); }
}
class EgressHttps extends https.Agent {
  constructor(o, exit) { super(o); this.exit = exit; }
  createConnection(o, done) { egressTo(o.host, o.port, this.exit || asking.run(SERVER, exitNow), o.servername).then((sock) => done(null, overTls(sock, o)), done); }
}
// Stand-ins that hand each request to its own session's agent.
const handOn = (Kind, o, which) => { const a = new Kind(o); a.addRequest = (req, opts, port, local) => exitNow()[which].addRequest(req, opts, port, local); return a; };
const egressHttp = EGRESS && handOn(http.Agent, POOL, 'http'), egressHttps = EGRESS && handOn(https.Agent, POOL, 'https');
const siteHttp = new http.Agent(POOL), siteHttps = new https.Agent({ ...POOL, ...TLS_NOW });
/** The agent for an address. Live connections (ws) stay open for long, so they don't take a place among the others. */
const agentFor = (u) => /^https:/.test(String(u)) ? egressHttps || siteHttps : egressHttp || siteHttp;
const liveHttp = EGRESS && handOn(http.Agent, {}, 'liveHttp'), liveHttps = EGRESS && handOn(https.Agent, {}, 'liveHttps');
const liveAgentFor = (u) => EGRESS ? (/^wss:/.test(String(u)) ? liveHttps : liveHttp) : undefined;
// The optional adapter (adapter/adapter.py): sites in ADAPTER_HOSTS ("api.example.com cdn.example.net", or *)
// are asked through it, by Full mode and by the server way of Private mode. With an exit, the adapter needs the same
// one, or it refuses. When it's down or not set up, those sites fail: they are never asked another way.
// (Live connections, and Private mode's relay, never use it: there the page's own browser talks to the site.)
const ADAPTER_URL = process.env.ADAPTER_URL || '', ADAPTER_KEY = process.env.ADAPTER_KEY || '';
const ADAPTER_HOSTS = (process.env.ADAPTER_HOSTS || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
const adapterLib = /^https:/i.test(ADAPTER_URL) ? https : http;
// (The adapter is the owner's own, so its name may lead to a private address.)
const adapterAgent = new adapterLib.Agent({ keepAlive: true, maxSockets: 128, lookup: (h, o, done) => safeLookup(h, { ...o, own: true }, done) });
let adapterState = ADAPTER_HOSTS.length ? 'not tried yet' : 'off';
const NO_ADAPTER = "the adapter isn't working, and nothing goes to this site without it";
if (ADAPTER_HOSTS.length && (!/^https?:\/\/[^/]/i.test(ADAPTER_URL) || !ADAPTER_KEY)) {
  adapterState = 'not set up';
  console.error('ADAPTER_HOSTS needs ADAPTER_URL (http://... or https://...) and ADAPTER_KEY too. Until then its sites can\'t be opened.');
}
// ADAPTER_FALLBACK_STATUSES ("502,503,504", not set: off): when a site's server answers with one of these, that one
// request is made once more through the adapter, and its answer is used if it's below 400. Any code from 400 to 599:
// which ones is up to whoever runs the server.
const FALLBACK = new Set();
{
  const said = (process.env.ADAPTER_FALLBACK_STATUSES || '').split(/[\s,]+/).filter(Boolean);
  const fits = said.filter((x) => /^[45]\d\d$/.test(x)), not = said.filter((x) => !fits.includes(x));
  if (not.length) console.error('ADAPTER_FALLBACK_STATUSES takes codes from 400 to 599 only. Left out: ' + not.join(', '));
  if (fits.length && (!/^https?:\/\/[^/]/i.test(ADAPTER_URL) || !ADAPTER_KEY)) console.error('ADAPTER_FALLBACK_STATUSES needs ADAPTER_URL (http://... or https://...) and ADAPTER_KEY too. Until then it is off.');
  else for (const x of fits) FALLBACK.add(+x);
  if (FALLBACK.size && adapterState === 'off') adapterState = 'not tried yet';
}
const FALLBACK_WAIT = 20000;               // for the adapter's answer to begin
/** The adapter's answer in place of the site's own, or null: keep the site's own. o: as for adapterFetch. */
async function adapterInstead(url, status, mitigated, o) {
  // (Never something that may have been done already, and not for a robot check.)
  if (!FALLBACK.has(status) || mitigated || !/^(GET|HEAD)$/.test(o.method) || adapterTakes(url) || o.signal.aborted) return null;
  const stop = new AbortController(), off = () => stop.abort(), late = setTimeout(off, FALLBACK_WAIT);
  o.signal.addEventListener('abort', off, { once: true });
  try {
    const r = await adapterFetch(url, { ...o, signal: stop.signal });
    if (r.status < 400) return r;
    if (r.body) r.body.cancel().catch(() => {});
  } catch { /* the site's own answer, then */ } finally { clearTimeout(late); }
  return null;
}
/** It didn't answer as it should: the log says why, once. */
function adapterFailed(why) {
  if (adapterState !== 'failing') console.log("The adapter isn't working: " + why);
  adapterState = 'failing';
}
/** A request to the adapter. */
function askAdapter(where, o, done) {
  const req = adapterLib.request(new URL(where, ADAPTER_URL), { method: 'POST', agent: adapterAgent, ...o }, done);
  // One that can't be reached at all: said soon.
  req.on('socket', (sock) => {
    if (!sock.connecting) return;
    const late = setTimeout(() => req.destroy(new Error('too slow')), 10000);
    for (const e of ['connect', 'close']) sock.once(e, () => clearTimeout(late));
  });
  return req;
}
function adapterTakes(url) {
  const h = new URL(url).hostname.toLowerCase();
  return ADAPTER_HOSTS.some((x) => x === '*' || h === x || h.endsWith('.' + x));
}
/** A session is over: the adapter closes its connections. */
function adapterForget(id) {
  if ((!ADAPTER_HOSTS.length && !FALLBACK.size) || adapterState === 'not set up') return;
  const req = askAdapter('/forget', { headers: { 'x-adapter-key': ADAPTER_KEY, 'x-adapter-session': id, 'content-length': 0 } }, (r) => r.resume());
  req.on('error', () => {}); req.end();
}
// (o.ordered: the headers as they are, in their own order)
async function adapterFetch(url, o) {
  if (adapterState === 'not set up') throw new Error(NO_ADAPTER);
  const u = new URL(url), h = u.hostname.replace(/^\[|\]$/g, ''), exit = exitNow(), exitId = exit.id;
  const by = throughExit(h, exit.way), ip = await addressOf(h, by ? 'vpn' : 'direct');
  if (isBlockedHost(ip)) throw Object.assign(new Error('blocked address'), { code: 'EACCES' });
  u.hash = '';
  const pack = (v) => Buffer.from(JSON.stringify(v)).toString('base64'), read = (v) => JSON.parse(Buffer.from(v, 'base64').toString());
  const headers = o.ordered || Object.fromEntries(new Headers(o.headers || {})), body = o.body == null ? Buffer.alloc(0) : Buffer.from(o.body);
  const ask = (again) => new Promise((ok, no) => {
    const req = askAdapter('/fetch', { maxHeaderSize: 512 * 1024, signal: o.signal,
      headers: { 'x-adapter-key': ADAPTER_KEY, 'x-adapter-ask': pack({ url: u.href, method: o.method || 'GET', headers, ip, exit: EGRESS ? EGRESS.kind + ' ' + EGRESS.host + ' ' + EGRESS.port + (APPEND_ID ? ' each' : '') : '', session: exitId, use_vpn: by }), 'content-length': body.length } }, ok);
    req.on('error', (e) => {
      if (o.signal && o.signal.aborted) return no(e);
      // (a kept connection that had just been closed at the other end)
      if (req.reusedSocket && e.code === 'ECONNRESET' && !again && /^(GET|HEAD)$/.test(o.method || 'GET')) return ask(true).then(ok, no);
      adapterFailed(e.message); no(new Error(NO_ADAPTER));
    });
    req.end(body);
  });
  const res = await ask();
  if (!res.headers['x-adapter-reply']) {
    res.resume();
    const said = res.headers['x-adapter-error'];
    // Not the adapter itself, or one with another key.
    if (!said || res.statusCode === 403) { adapterFailed(said ? 'it has another ADAPTER_KEY' : 'something else answered (' + res.statusCode + ')'); throw new Error(NO_ADAPTER + (said ? ' (ADAPTER_KEY is not the same there)' : '')); }
    if (by && res.statusCode === 504) exitFailed(exit, exitId, h);
    throw Object.assign(new Error(read(said)), { gateway: by && res.statusCode >= 503 });
  }
  adapterState = 'ok';
  if (exit.id === exitId) { exit.fails = 0; exit.places.clear(); }
  const [status, statusText, list] = read(res.headers['x-adapter-reply']), out = new Headers();
  for (const [k, v] of list) try { out.append(k, v); } catch { /* not a valid header */ }
  const none = [204, 205, 304].includes(status) || (o.method || 'GET') === 'HEAD';
  if (none) res.resume();
  return new Response(none ? null : Readable.toWeb(res), { status, statusText: statusText.replace(/[^\x20-\x7e]/g, ''), headers: out });
}
// How long a connection waits for its next request (a site that says less is believed). No allowH2: in the undici of
// Node 22 it opens as many connections as without, and requests hang after one was lost. HTTP/2 of our own (as h2For
// below) was measured too: one connection instead of 32, but pages were no faster and big files slower.
const KEEP_OPEN = 30000;
const LOST = /^(UND_ERR_SOCKET|ECONNRESET|EPIPE)$/;
let plainDispatcher = null, siteDispatcher = null;
/** fetch, through the exit if there is one. Node's fetch takes no agent, only a dispatcher of its own kind. */
async function outFetch(url, o) {
  if (adapterTakes(url)) return adapterFetch(url, o || {});
  if (!plainDispatcher) {
    await fetch('data:,');                            // (makes Node load it)
    plainDispatcher = globalThis[Symbol.for('undici.globalDispatcher.2')] || globalThis[Symbol.for('undici.globalDispatcher.1')];
  }
  const now = plainDispatcher;
  const exit = EGRESS && exitNow();
  if (exit && !exit.dispatcher) {
    exit.dispatcher = new now.constructor({ connections: PER_SITE, keepAliveTimeout: KEEP_OPEN, connect(c, done) {
      const safe = c.protocol === 'https:';
      egressTo(c.hostname, c.port || (safe ? 443 : 80), exit).then((sock) => {
        if (!safe) return done(null, sock);
        const t = overTls(sock, { host: c.hostname, servername: c.servername || (net.isIP(c.hostname) ? '' : c.hostname), ALPNProtocols: ['http/1.1'] });
        t.once('secureConnect', () => { t.off('error', done); done(null, t); }); t.once('error', done);
      }, done);
    } });
  }
  if (now && !EGRESS && !siteDispatcher) siteDispatcher = new now.constructor({ connections: PER_SITE, keepAliveTimeout: KEEP_OPEN, connect: { ...TLS_NOW } });
  // Node's fetch says "cors" for everything; the site should hear what the browser said (a form or a link: "navigate").
  const base = (exit && exit.dispatcher) || siteDispatcher || now, mode = o && o.headers && o.headers['sec-fetch-mode'];
  if (!base) return fetch(url, o);
  const dispatcher = Object.create(base, { dispatch: { value(opts, handler) {
    let h = opts.headers;
    if (Array.isArray(h)) { h = h.slice(); for (let i = h.length - 2; i >= 0; i -= 2) if (/^sec-fetch-mode$/i.test(String(h[i]))) { if (mode) h[i + 1] = mode; else h.splice(i, 2); } }
    else if (h) { h = { ...h }; if (mode) h['sec-fetch-mode'] = mode; else delete h['sec-fetch-mode']; }
    return base.dispatch({ ...opts, headers: h }, handler);
  } } });
  return fetch(url, { ...o, dispatcher });
}

/* ---------------------------------------------------------- encrypted DNS */

// Names are looked up over HTTPS (DoH), so the network this server is on can't read them. The
// services are reached by number: finding them needs no lookup. When none answers, names are looked
// up the ordinary way for a minute, so sites keep working. ENCRYPTED_DNS=only: they fail instead, and so they do with
// an exit (UPSTREAM_PROXY_URL), because this server's own network would hear which sites are opened.
const DNS_WAY = /^(off|only)$/i.test(process.env.ENCRYPTED_DNS || '') ? process.env.ENCRYPTED_DNS.toLowerCase() : 'on';
const DOH = [['1.1.1.1', '/dns-query'], ['1.0.0.1', '/dns-query'], ['8.8.8.8', '/resolve']];
const DOH_POOL = { keepAlive: true, maxSockets: 6, timeout: 60000 };
const dohStraight = new https.Agent(DOH_POOL), dohByExit = EGRESS && new EgressHttps(DOH_POOL, null);     // (its exit: see dohAsk)
const dohKept = new Map(); // "type name" -> { until, list } or a lookup under way
const plainLookup = dns.lookup;
let dohFirst = 0, dohRest = 0, dohLast = '';

function dohAsk([host, where], name, type, by) {
  if (by) dohByExit.exit = asking.run({ s: 'server', way: 'vpn' }, exitNow);
  return new Promise((ok, no) => {
    const req = https.get({ host, path: `${where}?name=${encodeURIComponent(name)}&type=${type}`, headers: { accept: 'application/dns-json' }, agent: by ? dohByExit : dohStraight }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { text += d; if (text.length > 1e5) req.destroy(new Error('too long')); });
      res.on('error', no);
      res.on('end', () => {
        try {
          const j = JSON.parse(text), family = type === 'A' ? 4 : 6;
          // 0: here it is (or it has none of this type). 3: no such name.
          if (res.statusCode !== 200 || (j.Status !== 0 && j.Status !== 3)) throw new Error('no answer');
          const found = (j.Answer || []).filter((a) => net.isIP(a.data) === family);
          const ttl = found.length ? Math.min(...found.map((a) => +a.TTL || 0)) : 30;
          ok({ list: found.map((a) => ({ address: a.data, family })), until: Date.now() + Math.min(Math.max(ttl, 30), 300) * 1000 });
        } catch (e) { no(e); }
      });
    });
    const late = setTimeout(() => req.destroy(new Error('too slow')), 2500);
    req.on('close', () => clearTimeout(late));
    req.on('error', no);
  });
}

function dohFind(name, type, by) {
  const key = (by ? 'exit ' : '') + type + ' ' + name, had = dohKept.get(key);
  if (had && (had.then || had.until > Date.now())) return Promise.resolve(had);
  const work = (async () => {
    for (let i = 0; i < DOH.length; i++) {
      const n = (dohFirst + i) % DOH.length;
      try { const r = await dohAsk(DOH[n], name, type, by); dohFirst = n; return r; } catch { /* the next one */ }
    }
    throw new Error('no encrypted DNS');
  })();
  if (dohKept.size > 4000) dohKept.clear();
  dohKept.set(key, work);
  work.then((r) => dohKept.set(key, r), () => dohKept.delete(key));
  return work;
}

// IPv6 first, wherever this server can use it. That's found out by trying: a server can have such an address and still
// reach nothing with it. Tried again now and then, but only while names are being looked up, so it can sleep.
const SIX_ON = !/^(off|false|0|no)$/i.test(process.env.IPV6 || '') && !!net.setDefaultAutoSelectFamily, SIX_AGAIN = 10 * 60 * 1000;
const noSix = new Map(); // site -> until: its IPv6 address didn't answer
let sixWorks = false, sixTried = 0;
if (SIX_ON) net.setDefaultAutoSelectFamily(true);       // (both kinds are tried in turn: always so from Node 20 on)
function trySix() {
  sixTried = Date.now();
  const tries = ['2606:4700:4700::1111', '2001:4860:4860::8888'].map((host) => new Promise((ok, no) => {
    const sock = net.connect({ host, port: 443 }), late = setTimeout(() => sock.destroy(new Error('too slow')), 3000);
    sock.once('connect', () => { ok(); sock.destroy(); }); sock.on('error', no); sock.once('close', () => { clearTimeout(late); no(new Error('closed')); });
  }));
  return Promise.any(tries).then(() => true, () => false).then((works) => {
    if (works !== sixWorks) console.log(works ? 'IPv6 works here: used first.' : 'IPv6 stopped working: IPv4 only.');
    sixWorks = works;
    try { dns.setDefaultResultOrder(works ? 'ipv6first' : 'verbatim'); } catch { /* an older Node: its own order */ }
  });
}
const sixFine = (site) => sixWorks && !((noSix.get(site) || 0) > Date.now());

// Names only this computer or its own network knows.
const ownName = (h) => !h.includes('.') || /\.(localhost|local|internal|lan|home|arpa)$/.test(h);

/** Like dns.lookup, which everything here that opens a connection uses. A site's name that leads to a private address
    isn't followed (ALLOW_PRIVATE, or o.own: the server's own things). */
function safeLookup(hostname, options, done) {
  if (typeof options === 'function') { done = options; options = {}; }
  const o = typeof options === 'number' ? { family: options } : options || {};
  const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
  const answer = (list) => {
    const fine = o.own ? list : list.filter((x) => !isBlockedHost(x.address));
    if (list.length && !fine.length) return done(Object.assign(new Error('blocked address'), { code: 'EACCES', syscall: 'getaddrinfo', hostname }));
    if (!list.length) return done(Object.assign(new Error('getaddrinfo ENOTFOUND ' + hostname), { code: 'ENOTFOUND', errno: -3008, syscall: 'getaddrinfo', hostname }));
    if (o.all) return done(null, fine.map((x) => ({ ...x })));
    done(null, fine[0].address, fine[0].family);
  };
  if (!h || net.isIP(h) || ownName(h)) return plainLookup.call(dns, hostname, options, done);
  const plain = () => { dohLast = 'plain'; return plainLookup.call(dns, hostname, options, (e, a, f) => e ? done(e) : answer(Array.isArray(a) ? a : [{ address: a, family: f }])); };
  if (SIX_ON && Date.now() - sixTried > SIX_AGAIN) trySix();
  if (DNS_WAY === 'off') return plain();
  const by = throughExit(h, (asking.getStore() || {}).way), only = DNS_WAY === 'only' || by;
  if (dohRest > Date.now() && !only) return plain();
  const family = o.family === 'IPv6' ? 6 : o.family === 'IPv4' ? 4 : Number(o.family) || 0;
  (async () => {
    // (Through an exit it's the exit that has to have IPv6, which nobody knows here: the usual way.)
    if (!family && !by && sixFine(h)) {
      const [six, four] = await Promise.allSettled([dohFind(h, 'AAAA', by), dohFind(h, 'A', by)]);
      if (four.status === 'rejected' && (six.status === 'rejected' || !six.value.list.length)) throw four.reason;
      return [six, four].flatMap((x) => x.value ? x.value.list : []);
    }
    let r = family === 6 ? { list: [] } : await dohFind(h, 'A', by);
    if (!r.list.length && family !== 4) r = await dohFind(h, 'AAAA', by);
    return r.list;
  })().then((list) => {
    dohLast = 'encrypted';
    answer(list);
  }, () => {
    if (only) { dohLast = 'failing'; return done(Object.assign(new Error('getaddrinfo EAI_AGAIN ' + hostname), { code: 'EAI_AGAIN', syscall: 'getaddrinfo', hostname, gateway: by })); }
    dohRest = Date.now() + 60000;
    console.log('Encrypted DNS is not answering: ordinary lookups for a minute.');
    plain();
  });
}
dns.lookup = safeLookup;

// Private mode used to put its password-derived key in the relay's web address,
// where hosting logs can record it. Now the file sends the key in a request body
// (never logged) and gets back a random ticket that only works for TICKET_TIME.
const TICKET_TIME = 15 * 60 * 1000;
const tickets = new Map(); // ticket -> { exp: expiry time, s: the browsing session it's for, way }

function newTicket(s, way) {
  const t = crypto.randomBytes(24).toString('hex');
  tickets.set(t, { exp: Date.now() + TICKET_TIME, s, way });
  return t;
}

function validTicket(t) {
  const had = tickets.get(t);
  if (!had) return false;
  if (had.exp < Date.now()) { tickets.delete(t); return false; }
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const [t, had] of tickets) if (had.exp < now) tickets.delete(t);
}, 60 * 1000).unref();

/** Blocks localhost and private network addresses unless ALLOW_PRIVATE is set. */
function isBlockedHost(hostname) {
  if (ALLOW_PRIVATE) return false;
  const h = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true;
  if (net.isIPv4(h)) {
    const [a, b] = h.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (net.isIPv6(h)) {
    const b = ip6Bytes(h.replace(/%.*/, ''));
    if (h.startsWith('64:ff9b::')) return isBlockedHost(b.subarray(12).join('.'));      // (an IPv4 address, on networks that only have IPv6)
    return (b[0] & 0xe0) !== 0x20;            // everything public starts with 2 or 3
  }
  return false;
}

/** "/p/https://example.com/a?b" -> URL("https://example.com/a?b") */
function decodeTarget(reqUrl) {
  let rest = reqUrl.slice(PREFIX.length);
  // Some browsers and servers squash "https://" into "https:/".
  rest = rest.replace(/^(https?|wss?):\/*/i, '$1://');
  if (!/^(https?|wss?):\/\//i.test(rest)) rest = 'https://' + rest;
  try { return new URL(rest); } catch { return null; }
}

/** Turns any link found in a page into a link that goes through the proxy. */
/** A link like "page?x=1": the browser itself finds it from the page's address here, or from its <base>. */
const PLAIN = /^(?![a-z][\w+.-]*:)[^\/\\#?\s](?!.*\.\.)/i;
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
  // (An address can hold commas itself: a new one starts after a comma and a space, or after its size.)
  return value.replace(/([^\s,][^\s]*[^\s,]|[^\s,])(\s+[\d.]+[wxh])?(\s*,|\s*$)/g, (m, u, size, end) => toProxy(u, base) + (size || '') + end);
}

const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'poster', 'background', 'data-src', 'data-href', 'xlink:href']);
// (Its address changes when it does: browsers keep it for an hour.)
const INJECT = `<script src="/__proxy/client.js?v=${crypto.createHash('sha256').update(CLIENT_JS).digest('hex').slice(0, 10)}"></script>`;
const TAG_NAME = /<([a-zA-Z][^\s\/>]*)/y;
const ATTR = /([^\s"'>\/=][^\s=>\/]*)(?:(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'>][^\s>]*)))?/g;
const unescape = (v) => v.replace(/&quot;|&#34;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

/** Where a tag ends: its first ">" that isn't inside a quoted value. from: just after its name. */
function tagEnd(html, from) {
  let quote = 0, value = false;
  for (let i = from; i < html.length; i++) {
    const c = html.charCodeAt(i);
    if (quote) { if (c === quote) { quote = 0; value = false; } }
    else if (c === 62) return i;
    else if (c === 61) value = true;
    else if ((c === 34 || c === 39) && value) quote = c;
    else if (c > 32) value = false;
  }
  return -1;
}

function rewriteTag(name, tag, base, plain) {
  if (name === 'meta' && /\shttp-equiv\s*=\s*["']?\s*content-security-policy/i.test(tag)) return '';
  const start = name.length + 1;
  return tag.slice(0, start) + tag.slice(start).replace(ATTR, (m, attr, eq, d, one, bare) => {
    const key = attr.toLowerCase();
    if (key === 'integrity') return '';
    if (!eq) return m;
    const v = d ?? one ?? bare, q = one != null ? "'" : '"';
    let to = v;
    if (URL_ATTRS.has(key) || (key === 'data' && name === 'object')) to = plain && name !== 'base' && PLAIN.test(v) ? v : toProxy(v, base);
    else if (key === 'srcset' || key === 'data-srcset') to = rewriteSrcset(v, base);
    else if (key === 'style' && /url\(/i.test(v)) to = rewriteCss(unescape(v), base).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    else if (key === 'content' && name === 'meta') to = v.replace(/^(\s*\d+\s*[;,]\s*url\s*=\s*)(["']?)([^"']+)/i, (x, pre, quote, u) => pre + quote + toProxy(u, base));
    return to === v ? m : attr + eq + q + to + q;
  });
}

/** Where a page's modules find "/x.js": at the site, so one file is never loaded as two. Kept with the page's own list, if it has one. */
function importMap(text, base, html) {
  // (An address that already goes through here stays: every site the page names is listed.)
  const own = { '/': PREFIX + base.origin + '/', '/__proxy/': '/__proxy/' };
  for (const o of [base.origin, ...new Set((html.match(/https?:\/\/[\w.-]+(:\d+)?(?=[\/"'])/gi) || []).slice(0, 2000).map((x) => x.toLowerCase()))].slice(0, 200)) own[PREFIX + o + '/'] = PREFIX + o + '/';
  let map = {};
  try { map = JSON.parse(text || '{}'); } catch { return text; }
  const to = (list) => Object.fromEntries(Object.entries(list || {}).map(([k, v]) => [/^(\/|\.{1,2}\/|https?:)/i.test(k) ? toProxy(k, base) : k, typeof v === 'string' ? toProxy(v, base) : v]));
  map.imports = { ...own, ...to(map.imports) };
  if (map.scopes) map.scopes = Object.fromEntries(Object.entries(map.scopes).map(([k, v]) => [toProxy(k, base), to(v)]));
  return JSON.stringify(map).replace(/</g, '\\u003c');
}

/** A page's own text is read tag by tag, so what its scripts say stays as it is. */
function rewriteHtml(html, base, plain = false) {
  const out = [];
  const mapped = /<script\b[^>]*\btype\s*=\s*["']?importmap/i.test(html), first = INJECT + (mapped ? '' : '<script type="importmap">' + importMap('', base, html) + '</script>');
  let at = 0, i = 0, injected = false, based = false;
  while ((i = html.indexOf('<', i)) >= 0) {
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    TAG_NAME.lastIndex = i;
    const m = TAG_NAME.exec(html);
    if (!m) { i++; continue; }
    const name = m[1].toLowerCase(), end = tagEnd(html, i + m[0].length);
    if (end < 0) break;
    out.push(html.slice(at, i));
    // The helper that catches links made by JavaScript goes first in the page.
    if (!injected && name !== 'html' && name !== 'head') { out.push(first); injected = true; }
    const tag = html.slice(i, end + 1);
    out.push(rewriteTag(name, tag, base, plain));
    if (!injected && name === 'head') { out.push(first); injected = true; }
    if (name === 'base' && !based) {
      const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
      if (href) { based = true; try { base = new URL(unescape(href[1] ?? href[2] ?? href[3]).trim(), base); } catch { /* not an address */ } }
    }
    at = i = end + 1;
    // What's inside these is text, not tags.
    if (name === 'script' || name === 'style' || name === 'textarea' || name === 'title') {
      const close = new RegExp('</' + name + '(?=[\\s/>])', 'gi');
      close.lastIndex = i;
      const c = close.exec(html), to = c ? c.index : html.length;
      const text = html.slice(at, to);
      out.push(name === 'style' ? rewriteCss(text, base) : name === 'script' && /\stype\s*=\s*["']?importmap/i.test(tag) ? importMap(text, base, html) : text);
      at = i = to;
      if (c) i++;
    }
  }
  out.push(html.slice(at));
  return (injected ? '' : first) + out.join('');
}

/** A page's or stylesheet's text, in the encoding it says it's in. */
function decodeText(bytes, type) {
  const b = Buffer.from(bytes);
  const head = b.subarray(0, 4096).toString('latin1');
  const said = b[0] === 0xef && b[1] === 0xbb ? 'utf-8' : (/charset\s*=\s*["']?\s*([^"'\s;,]+)/i.exec(type)
    || (type.includes('html') ? /<meta\b[^>]*?\bcharset\s*=\s*["']?\s*([^"'\s;>\/]+)/i.exec(head) : /^@charset "([^"]+)"/i.exec(head)) || [])[1];
  if (said) { try { return new TextDecoder(said).decode(b); } catch { /* one that doesn't exist */ } }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}

// A site's cookie is kept as "__sc~d~example.com~%2F=sl~name=value": d for a whole site or h for one host, whose,
// its path, then s (https only), l or t (SameSite=Lax or Strict). (__sd and plain ones are from before.)
const WIDE_COOKIE = '__sd', KEPT_COOKIE = '__sc';
/** Whether a page of this host may have cookies for this whole domain: its own or one above it, but not "com". */
function domainOk(host, domain) {
  const h = host.toLowerCase(), site = siteName(h);
  return (h === domain || h.endsWith('.' + domain)) && !/^[\d.]+$|:/.test(h) && site.includes('.') && (domain === site || domain.endsWith('.' + site));
}
/** The cookies the browser sent that are for this address, under their own names. */
function siteCookies(header, target, reach = 2) {
  const wide = [], own = [], kept = [], names = new Set(), path = target.pathname, safe = /^(https|wss):$/.test(target.protocol) || /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost)$/.test(target.hostname);
  for (const c of String(header || '').split(/;\s*/)) {
    if (!c || c.startsWith('__proxy_')) continue;
    if (c.startsWith(KEPT_COOKIE + '~')) {
      const k = keptCookie(c), h = target.hostname;
      if (!k || (k.flags.includes('s') && !safe) || (k.flags.includes('t') && reach < 2) || (k.flags.includes('l') && reach < 1)) continue;
      if (k.whole ? !domainOk(h, k.domain) : k.domain !== h) continue;
      if (path === k.path || (path.startsWith(k.path) && (k.path.endsWith('/') || path[k.path.length] === '/'))) { kept.push(k); names.add(k.name); }
      continue;
    }
    if (!c.startsWith(WIDE_COOKIE + '~')) { own.push(c); continue; }
    const p = c.split('~');
    let at = '/'; try { at = decodeURIComponent(p[3] || '/'); } catch { continue; }
    if (p.length < 5 || (p[2] && !safe) || !domainOk(target.hostname, p[1])) continue;
    if (path === at || (path.startsWith(at) && (at.endsWith('/') || path[at.length] === '/'))) wide.push(p.slice(4).join('~'));
  }
  const old = own.concat(wide).filter((c) => !names.has(c.split('=')[0]));
  return kept.sort((a, b) => b.path.length - a.path.length).map((k) => k.name + '=' + k.value).concat(old).join('; ');
}
/** The parts of a cookie kept under a longer name, or null. */
function keptCookie(c) {
  const m = /^__sc~([dh])~([^~=]*)~([^~=]*)~([^=]*)=([slt]*)~([\s\S]*)$/.exec(c);
  try { return m && { whole: m[1] === 'd', domain: m[2], path: decodeURIComponent(m[3]), name: m[4], flags: m[5], value: m[6] }; } catch { return null; }
}
/** The path a cookie gets when the site names none: the folder of the page that set it. */
function defaultPath(p) { const i = p.lastIndexOf('/'); return i > 0 ? p.slice(0, i) : '/'; }
/** Which cookies a request may carry: 2 all, 1 not the SameSite=Strict ones (a link from another site), 0 not the Lax ones either. */
function cookieReach(req, target, page) {
  if (!page || siteName(page.hostname) === siteName(target.hostname)) return 2;
  return req.headers['sec-fetch-mode'] === 'navigate' && /^(GET|HEAD)$/i.test(req.method) ? 1 : 0;
}

/** One Set-Cookie of a site, for the browser: a list, as one from before under another name has to go. had: the cookies it sent. */
function rewriteSetCookie(cookie, target, attrs, had = '', reach = 2) {
  const parts = cookie.split(';').map((p) => p.trim()).filter(Boolean);
  const out = [parts[0]];
  let cookiePath = defaultPath(target.pathname), domain = '', secure = false, same = '';
  for (const p of parts.slice(1)) {
    const key = p.split('=')[0].trim().toLowerCase();
    if (key === 'domain') domain = p.slice(p.indexOf('=') + 1).trim().replace(/^\./, '').toLowerCase();
    if (key === 'secure') secure = true;
    if (key === 'samesite') same = { lax: 'l', strict: 't' }[p.slice(p.indexOf('=') + 1).trim().toLowerCase()] || '';
    if (key === 'domain' || key === 'secure' || key === 'samesite' || key === 'partitioned') continue;
    if (key === 'path') { const said = p.slice(p.indexOf('=') + 1).trim(); cookiePath = said.startsWith('/') ? said : defaultPath(target.pathname); continue; }
    out.push(p);
  }
  const host = target.hostname, eq = parts[0].indexOf('='), name = eq < 0 ? '' : parts[0].slice(0, eq).trim(), value = parts[0].slice(eq + 1).trim();
  const safe = target.protocol === 'https:' || /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost)$/.test(host);
  if (domain && domain !== host && !domainOk(host, domain)) return [];              // not this site's to set
  if (secure && !safe) return [];
  if (/^__(secure|host)-/i.test(name) && !secure) return [];
  if (/^__host-/i.test(name) && (domain || cookiePath !== '/')) return [];
  if (same && reach === 0) return [];                                               // another site's page can't have these set
  const whole = !!domain && domainOk(host, domain), at = `Path=${PREFIX}${target.origin}${cookiePath}`;
  if (!name) { out.push(at); return [out.join('; ') + attrs]; }
  const rest = out.slice(1), old = [];
  // For a whole site (Domain=example.com, set by login.example.com): sent with every page here, and siteCookies
  // picks out the ones that belong to the site that's asked.
  out[0] = [KEPT_COOKIE, whole ? 'd' : 'h', whole ? domain : host, encodeURIComponent(cookiePath).replace(/~/g, '%7E'), name].join('~') + '=' + (secure ? 's' : '') + same + '~' + value;
  for (const c of String(had).split(/;\s*/)) {
    const n = c.split('=')[0];
    if (whole ? n.startsWith(WIDE_COOKIE + '~' + domain + '~') && n.split('~').slice(4).join('~') === name : n === name) old.push(n + '=; Max-Age=0; ' + (whole ? 'Path=' + PREFIX : at) + attrs);
  }
  return [...new Set(old), [out[0], ...rest, whole ? `Path=${PREFIX}` : at].join('; ') + attrs];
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
<h1 style="font-size:22px">Couldn't load that page</h1><p>${safe}</p><p><a href="/">Back to the proxy home page</a></p>
<script>try { if (parent !== window) { parent.postMessage({ type: 'simple-proxy:hello' }, '*'); parent.postMessage({ type: 'simple-proxy:failed', text: document.querySelector('p').textContent }, '*'); } } catch (e) {}</script></body>`,
  'text/html; charset=utf-8');
}

function isSecureRequest(req) {
  return req.socket.encrypted || String(req.headers['x-forwarded-proto'] || '').startsWith('https');
}

/* ------------------------------------------------------------- web proxy */

function isLoggedIn(req) {
  if (!PASSWORD) return true;
  const c = parseCookies(req.headers.cookie);
  return checkKey(req, c[AUTH_COOKIE], c[BROWSER_COOKIE] || c.spdev) === 'ok';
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
  // The file logs Full mode in by itself with the key it already has (made from the password).
  const key = params.get('key') || '';
  const next = safeNext(params.get('next'));
  const locked = lockedMinutes(req);
  if (locked) return sendText(res, 429, loginPage(next, lockedText(locked)), 'text/html; charset=utf-8');
  if (PASSWORD && ((pw && safeEqual(pw, PASSWORD)) || keyOk(key))) {
    recordSuccess(req);
    const has = pw ? AUTH_TOKEN : key, browser = crypto.randomBytes(16).toString('hex'), attrs = `; Path=/; HttpOnly; Max-Age=2592000${cookieAttrs(req)}`;
    keep(knownBrowsers, browserMark(browser, has));
    res.writeHead(303, { location: next, 'set-cookie': [`${AUTH_COOKIE}=${has}${attrs}`, `${BROWSER_COOKIE}=${browser}${attrs}`] });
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
  if (isBlocked('sp', req)) return sendText(res, 403, blockText('sp', req), undefined, cors);
  const s = (/[?&]s=([a-z0-9]{16,40})(?:&|$)/.exec(req.url) || [])[1] || '';
  // vpn=0 or 1: the VPN switch. (A copy that doesn't say gets the gateway, if there is one.)
  const way = /[?&]vpn=0(?:&|$)/.test(req.url) ? 'direct' : /[?&]vpn=1(?:&|$)/.test(req.url) ? 'vpn' : '';
  if (!PASSWORD) newSession(req, s, way);
  if (!PASSWORD) return sendText(res, 200, 'open', undefined, cors); // no password: use /wisp/
  const locked = lockedMinutes(req);
  if (locked) return sendText(res, 429, lockedText(locked), undefined, cors);
  const key = (await readBody(req)).toString().trim();
  if (!keyOk(key)) {
    const g = grantOf(key);
    if (g) return sendText(res, 401, 'Access ended.', undefined, cors);
    recordFailure(req);
    return sendText(res, 401, 'Wrong password.', undefined, cors);
  }
  recordSuccess(req);
  userOf(req);
  if (/[?&]new=1(?:&|$)/.test(req.url)) newSession(req, s, way);     // "New route", or the switch
  sendText(res, 200, newTicket(s, way), undefined, cors);
}

/** How long it takes to connect to a site from here, in ms: { ms }, or null when that isn't known. The file asks its
    servers this to pick the nearest one. Only port 443, only names, and only with the password. */
const nearTimes = new Map();
async function handleNear(req, res) {
  const cors = { 'access-control-allow-origin': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' }); return res.end(); }
  if (req.method !== 'POST') return sendText(res, 405, 'Use POST', undefined, cors);
  if (isBlocked('sp', req)) return sendText(res, 403, blockText('sp', req), undefined, cors);
  if (PASSWORD && lockedMinutes(req)) return sendText(res, 429, 'Wait a while.', undefined, cors);
  let o = {}; try { o = JSON.parse((await readBody(req)).toString()) || {}; } catch { /* not ours */ }
  if (PASSWORD && !keyOk(String(o.key || ''))) { if (!grantOf(String(o.key || ''))) recordFailure(req); return sendText(res, 401, 'Wrong password.', undefined, cors); }
  const host = String(o.host || '').toLowerCase(), who = clientAddress(req), now = Date.now(), had = (nearTimes.get(who) || []).filter((t) => now - t < 60000);
  const say = (ms) => sendText(res, 200, JSON.stringify({ ms }), 'application/json', cors);
  if (!/^(?=.{4,253}$)([a-z0-9_]([a-z0-9_-]*[a-z0-9_])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host) || isBlockedHost(host) || ownName(host)) return say(null);
  if (had.length >= 60) return sendText(res, 429, 'Too many.', undefined, cors);
  had.push(now); nearTimes.set(who, had); if (nearTimes.size > 2000) nearTimes.delete(nearTimes.keys().next().value);
  if (throughExit(host)) return say(null);
  let t0 = Date.now(), done = false;
  const end = (ms) => { if (done) return; done = true; sock.destroy(); say(ms); };
  const sock = net.connect({ host, port: 443, lookup: safeLookup });
  sock.once('lookup', () => { t0 = Date.now(); });
  sock.once('connect', () => end(Date.now() - t0));
  sock.once('error', () => end(null));
  sock.setTimeout(1500, () => end(null));
}

/**
 * Newer versions of the file, for copies that have the password. The file sends its
 * password-derived key as a plain-text POST body (like the ticket request); ?what=version
 * answers with the version this server has, ?what=file with that whole file.
 */
const appFile = (name) => { try { return fs.readFileSync(path.join(__dirname, name)); } catch { return null; } };
async function handleUpdate(req, res) {
  const cors = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' });
    return res.end();
  }
  if (req.method !== 'POST') return sendText(res, 405, 'Use POST', undefined, cors);
  const locked = lockedMinutes(req);
  if (locked) return sendText(res, 429, lockedText(locked), undefined, cors);
  if (PASSWORD) {
    const key = (await readBody(req)).toString().trim();
    if (!keyOk(key)) {
      recordFailure(req);
      return sendText(res, 401, 'Wrong password.', undefined, cors);
    }
    recordSuccess(req);
  }
  const q = new URL(req.url, 'http://x');
  // The app's second engine and its PDF viewer, for copies too short to carry them (the data: link, /app).
  if (q.pathname === '/__proxy/engine') {
    const name = q.searchParams.get('name'), p = /^(openssl|pdf)$/.test(name) && appPieces(), data = p && p.taken[name];
    if (!data) return sendText(res, 404, 'This server has no such engine.', undefined, cors);
    res.writeHead(200, { ...cors, 'content-type': 'application/octet-stream', 'content-length': data.length });
    return res.end(data);
  }
  const what = q.searchParams.get('what');
  const body = appFile(what === 'file' ? 'index.html' : 'dist/version.json');
  if (!body) return sendText(res, 404, 'This server has no copy of the file.', undefined, cors);
  sendPacked(req, res, body, { ...cors, 'content-type': what === 'file' ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8' });
}

/** Sends something big gzipped if the browser takes that. packed: the gzipped copy, if there is one. */
function sendPacked(req, res, body, headers, packed) {
  if (body.length > 2000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    body = packed || zlib.gzipSync(body);
    headers = { ...headers, 'content-encoding': 'gzip', vary: 'accept-encoding' };
  }
  res.writeHead(200, { ...headers, 'content-length': body.length });
  res.end(body);
}

/**
 * index.html carries both of the app's engines and its PDF viewer. For the app opened from this server
 * (/app) the second engine and the viewer are taken out, so it loads faster; the app asks for them here
 * if they're needed.
 */
let pieces = null;
function appPieces() {
  let at; try { at = fs.statSync(path.join(__dirname, 'index.html')).mtimeMs; } catch { return null; }
  if (pieces && pieces.at === at) return pieces;
  const taken = {}, short = Buffer.from(appFile('index.html').toString('utf8').replace(/^(openssl|pdf): '([A-Za-z0-9+/=]{1000,})'/gm, (all, name, data) => {
    taken[name] = Buffer.from(data, 'base64');
    return name + ': ' + JSON.stringify({ size: taken[name].length, sha256: crypto.createHash('sha256').update(zlib.gunzipSync(taken[name])).digest('hex') });
  }));
  return pieces = { at, taken, short, packed: zlib.gzipSync(short, { level: 9 }) };
}

function handleGo(req, res) {
  const params = new URL(req.url, 'http://x').searchParams;
  const q = (params.get('url') || '').trim();
  if (!q) { res.writeHead(303, { location: '/' }); return res.end(); }
  const why = siteLimited(limitOf('sp', clientAddress(req)), /^https?:\/\//i.test(q) || /^[^\s]+\.[^\s]{2,}$/.test(q) ? (/^https?:/i.test(q) ? q : 'https://' + q) : 'https://duckduckgo.com/html/?q=x');
  if (why) return errorPage(res, 403, why);
  let target;
  if (/^https?:\/\//i.test(q)) target = q;
  else if (/^[^\s]+\.[^\s]{2,}$/.test(q) || /^localhost(:\d+)?(\/|$)/i.test(q)) target = 'https://' + q;
  else target = 'https://duckduckgo.com/html/?q=' + encodeURIComponent(q);
  // The app says whether pages may use WebRTC (Settings, Privacy and data). Blocked unless it does.
  const rtc = params.get('rtc') === '1', had = RTC_COOKIE in parseCookies(req.headers.cookie);
  res.writeHead(303, { location: PREFIX + target,
    ...(rtc || had ? { 'set-cookie': `${RTC_COOKIE}=${rtc ? 1 : ''}; Path=/; Max-Age=${rtc ? 31536000 : 0}${cookieAttrs(req)}` } : {}) });
  res.end();
}

async function handleWebProxy(req, res, target) {
  if (target.protocol === 'wss:') target.protocol = 'https:';
  const why = siteLimited(limitOf('sp', clientAddress(req)), target.href);
  if (why) return errorPage(res, 403, why);
  if (target.protocol === 'ws:') target.protocol = 'http:';
  if (isBlockedHost(target.hostname)) {
    return errorPage(res, 403, 'Local and private network addresses are blocked. Set ALLOW_PRIVATE=true to allow them.');
  }

  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    const key = k.toLowerCase();
    if (HOP_HEADERS.has(key) || HOST_HEADERS.test(key) || key === 'accept-encoding') continue;
    headers[key] = Array.isArray(v) ? v.join(', ') : v;
  }
  const reach = cookieReach(req, target, headers.referer ? refererTarget(headers.referer) : null);
  if (headers.cookie) {
    const kept = siteCookies(headers.cookie, target, reach);
    if (kept) headers.cookie = kept; else delete headers.cookie;
  }
  if (headers['accept-language']) headers['accept-language'] = mainLanguage(headers['accept-language']);
  fromHeaders(req, headers, target);
  // Asked for without cookies (client.js says so; the browser has to send this server's own).
  const bare = headers['x-sp-omit'] === '1';
  delete headers['x-sp-omit'];
  if (bare) delete headers.cookie;
  // A redirect took this from one site to another: browsers leave the Authorization behind.
  const auth = headers.authorization, left = auth && leftBehind.delete(moveKey(req, target, auth));
  if (left) delete headers.authorization;
  if (target.protocol === 'https:') headers['accept-encoding'] = 'gzip, deflate, br';

  const dest = req.headers['sec-fetch-dest'];
  if (dest === 'document' || dest === 'iframe' || (!dest && /text\/html/.test(req.headers.accept || ''))) noteSite(userOf(req), target.hostname);

  const method = req.method.toUpperCase();
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req);

  // Whoever asked has gone (left the page, closed the video): the site needn't send the rest.
  const gone = new AbortController();
  res.on('close', () => gone.abort());
  const ask = () => outFetch(target, { method, headers, body, redirect: 'manual', signal: gone.signal });
  let upstream;
  try {
    for (let n = 0; ; n++) {
      // A connection that was lost before the answer: once more, as browsers do, but never something that may have been done already.
      upstream = await ask().catch((e) => { if (body !== undefined || !/^(GET|HEAD)$/.test(method) || !LOST.test(e.cause?.code) || gone.signal.aborted) throw e; return ask(); });
      // "Too busy, come back in a moment" (502-504): a page is asked for again before that's shown.
      const h = upstream.headers, after = h.get('retry-after');
      if (method !== 'GET' || !/^(document|iframe|script|style)$/.test(dest || '') || n > 0 || upstream.status < 502 || upstream.status > 504 ||
          h.get('cf-mitigated') || (after && !(+after <= 5)) || res.destroyed) break;
      if (upstream.body) upstream.body.cancel().catch(() => {});
      await new Promise((ok) => setTimeout(ok, Math.max(1200, (+after || 0) * 1000)));
    }
    const other = await adapterInstead(target, upstream.status, upstream.headers.get('cf-mitigated'), { method, headers, signal: gone.signal });
    if (other) { if (upstream.body) upstream.body.cancel().catch(() => {}); upstream = other; }
  } catch (err) {
    return errorPage(res, 502, `${target.host} could not be reached (${err.gateway || err.cause?.gateway ? NO_GATEWAY : err.cause?.code || err.message}).`);
  }

  const attrs = cookieAttrs(req);
  const outHeaders = {};
  upstream.headers.forEach((value, key) => {
    if (!DROP_RESPONSE_HEADERS.has(key)) outHeaders[key] = value;
  });

  const setCookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
  // A site can't set the proxy's own cookies.
  const cookies = (bare ? [] : setCookies).filter((c) => !/^\s*(__proxy_|__s[cd]~)/i.test(c)).flatMap((c) => rewriteSetCookie(c, target, attrs, req.headers.cookie, reach));
  cookies.push(`${LAST_COOKIE}=${encodeURIComponent(target.origin)}; Path=/${attrs}`);
  outHeaders['set-cookie'] = cookies;
  // The address of a page here (with the site's own in it) is only for this server, never for another one. This
  // server needs it, to tell the site who asks (fromHeaders).
  if (!/(^|,)\s*no-referrer\s*$/i.test(outHeaders['referrer-policy'] || '')) outHeaders['referrer-policy'] = 'same-origin';

  // A header isn't HTML (no &amp; to undo), and a path of the site's own can start with /p/ too.
  if (outHeaders.location) {
    try { const to = new URL(outHeaders.location, target); if (/^https?:$/.test(to.protocol)) { outHeaders.location = PREFIX + to.href; if (auth && (left || to.origin !== target.origin)) leaveBehind(moveKey(req, to, auth)); } } catch { /* as the site said it */ }
  }

  const type = (upstream.headers.get('content-type') || '').toLowerCase();
  const noBody = method === 'HEAD' || [101, 204, 205, 304].includes(upstream.status) || !upstream.body;

  if (noBody) {
    res.writeHead(upstream.status, outHeaders);
    return res.end();
  }

  if (type.includes('text/html') || type.includes('text/css')) {
    const text = decodeText(await upstream.arrayBuffer(), upstream.headers.get('content-type') || '');
    const out = type.includes('text/html') ? rewriteHtml(text, target, /^\/p\/https?:\/{1,2}[^\/?#]+\//i.test(req.url)) : rewriteCss(text, target);
    outHeaders['content-type'] = type.includes('text/html') ? 'text/html; charset=utf-8' : 'text/css; charset=utf-8';
    res.writeHead(upstream.status, outHeaders);
    return res.end(out);
  }

  res.writeHead(upstream.status, outHeaders);
  Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
}

// Where a site's own name ends: co.uk and the like, and hosts where every name is another site. (As in src/app.html.)
const SHARED_HOSTS = /(^|\.)(github\.io|gitlab\.io|vercel\.app|netlify\.app|pages\.dev|workers\.dev|web\.app|firebaseapp\.com|herokuapp\.com|onrender\.com|up\.railway\.app|fly\.dev|glitch\.me|replit\.app|repl\.co|surge\.sh|neocities\.org|blogspot\.com|appspot\.com|run\.app|cloudfront\.net|azurewebsites\.net|azureedge\.net|s3\.amazonaws\.com|wixsite\.com|weebly\.com|myshopify\.com|streamlit\.app|deno\.dev|k12\.[a-z]{2}\.us)$/;
function siteName(host) {
  const h = String(host).toLowerCase().replace(/\.$/, ''), p = h.split('.'), n = p.length, m = SHARED_HOSTS.exec(h);
  if (/^[\d.]+$|:/.test(h)) return h;
  const end = m ? m[2].split('.').length : n > 1 && /^[a-z]{2}$/.test(p[n - 1]) && /^(com?|net|org|gov|govt|gob|gouv|edu|ac|or|ne|go|nom|mil|sch|school|ltd|plc|nhs|gc)$/.test(p[n - 2]) ? 2 : 1;
  return p.slice(-end - 1).join('.');
}
/**
 * Origin, Referer and Sec-Fetch-Site for the real site. To the browser every page here is one site,
 * so what it sends is about this server: they are worked out again from the page that asked.
 */
function fromHeaders(req, headers, target) {
  const page = headers.referer ? refererTarget(headers.referer) : null, mode = req.headers['sec-fetch-mode'] || '', nav = mode === 'navigate';
  const own = !!page && page.origin === target.origin, plain = !!page && page.protocol === 'https:' && target.protocol !== 'https:';
  const get = /^(GET|HEAD)$/i.test(req.method);
  // Asked for across sites, a script's own request always says who asks. A post always does.
  if (page && !own && mode === 'cors') headers.origin = page.origin;
  else if (get && page && headers.origin && mode === 'cors') headers.origin = page.origin;        // a font or a module
  else if (get) delete headers.origin;
  else if (headers.origin) headers.origin = page && !(plain && nav) ? page.origin : 'null';
  // The whole address stays on the page's own site; others only get the site's name.
  // A link to another site you clicked says nothing.
  if (own) headers.referer = page.href.replace(/#.*$/, ''); else if (page && !plain && !(nav && get && req.headers['sec-fetch-user'])) headers.referer = page.origin + '/'; else delete headers.referer;
  if (headers['sec-fetch-site']) {
    headers['sec-fetch-site'] = !page ? (nav && get ? 'none' : 'cross-site') : own ? 'same-origin'
      : page.protocol === target.protocol && siteName(page.hostname) === siteName(target.hostname) ? 'same-site' : 'cross-site';
  }
}

/** Only the main language, as most browsers send it: a longer list tells people apart. */
function mainLanguage(v) {
  const l = String(v).split(',')[0].split(';')[0].trim(), base = l.split('-')[0];
  return !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(l) ? 'en-US,en;q=0.9' : l === base ? l : l + ',' + base + ';q=0.9';
}

const leftBehind = new Map();
const moveKey = (req, to, auth) => crypto.createHash('sha256').update([clientAddress(req), String(to.href).split('#')[0], auth].join('\n')).digest('base64');
function leaveBehind(key) {
  const now = Date.now();
  for (const [k, t] of leftBehind) { if (now - t < 15000 && leftBehind.size < 2000) break; leftBehind.delete(k); }
  leftBehind.set(key, now);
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
  if (/^https?:\/\//i.test(req.url)) return isBlocked('sp', req) ? sendText(res, 403, 'Blocked') : handleForwardHttp(req, res);

  const pathname = req.url.split('?')[0];

  if (pathname === '/__proxy/blank') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'max-age=86400' }); return res.end('<!DOCTYPE html><title></title>'); }

  if (pathname === '/__proxy/client.js') {
    return sendText(res, 200, CLIENT_JS, 'application/javascript; charset=utf-8', { 'cache-control': 'public, max-age=3600' });
  }
  if (pathname === '/__proxy/health' && gamePageAsks(req)) return sendText(res, 503, 'no games here', undefined, { 'access-control-allow-origin': '*' });
  if (pathname === '/__proxy/health') return sendText(res, 200, 'ok', undefined, { 'access-control-allow-origin': '*', 'x-lookups': DNS_WAY === 'off' ? 'off' : dohLast || 'none yet', 'x-exit': egressState, 'x-adapter': adapterState, 'x-ipv6': SIX_ON && sixWorks ? 'on' : 'off' });
  if (pathname === '/__proxy/login' && req.method === 'POST') return handleLogin(req, res);
  if (pathname === '/__proxy/wisp-ticket') return handleTicket(req, res);
  if (pathname === '/__proxy/near') return handleNear(req, res);
  if (pathname === '/__proxy/admin') return handleAdmin(req, res);
  if (pathname === '/__proxy/suggest') return handleSuggest(req, res);
  if (pathname === '/__proxy/here') return handleHere(req, res);
  if (pathname === '/__proxy/sync') return handleSync(req, res);
  if (pathname === '/download') return handleDownload(req, res);
  if (pathname === '/msc') return GAMES_OFF ? sendText(res, 404, 'The games are on the main server.') : handleMsc(req, res);
  if (pathname === '/__proxy/update' || pathname === '/__proxy/engine') return handleUpdate(req, res);
  if (pathname === '/x' || pathname.startsWith('/x/')) return serveEngine(req, res, pathname);
  if (pathname.startsWith('/bare/')) {
    if (req.method === 'OPTIONS') return bare ? bare.routeRequest(req, res) : sendText(res, 404, 'Not found');
    const why = bareGate(req);
    if (why) return sendText(res, why === 'Not found' ? 404 : why === 'Blocked' ? 403 : 401, why, undefined, { 'access-control-allow-origin': '*' });
    return bareAsk(req, res);
  }
  // Everything after this is Simple Proxy itself (its pages and the web proxy).
  if (isBlocked('sp', req)) return sendText(res, 403, blockText('sp', req));

  // The picture on the browser's tab: always Simple Proxy's own, never the last site's.
  if (pathname === '/favicon.ico' && !(req.headers.referer && refererTarget(req.headers.referer))) {
    return sendText(res, 200, ICON_SVG, 'image/svg+xml', { 'cache-control': 'public, max-age=86400' });
  }

  if (!isLoggedIn(req)) {
    // Show the login page here and come back to this address afterwards.
    if (req.method === 'GET' && (pathname === '/' || pathname === '/app' || pathname === '/go' || req.url.startsWith(PREFIX))) {
      return sendText(res, 200, loginPage(req.url), 'text/html; charset=utf-8');
    }
    res.writeHead(303, { location: '/' });
    return res.end();
  }

  // Game mode (?coi=1): games built with threads (Unity, Godot 4, Emscripten) need SharedArrayBuffer,
  // which browsers only give a page sent with these two headers. "credentialless" still lets the page
  // load pictures and scripts from other sites. The app reloads itself this way only for such a game.
  const coi = /[?&]coi=1(&|$)/.test(req.url) ? { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless' } : {};
  if (pathname === '/') return sendText(res, 200, INDEX_HTML, 'text/html; charset=utf-8', coi);
  // The full app, served from here, so the Ultraviolet and Scramjet engines can run inside it.
  if (pathname === '/app') {
    const p = appPieces();
    return p ? sendPacked(req, res, p.short, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...coi }, p.packed) : sendText(res, 404, 'Not found');
  }
  if (pathname === '/go') return handleGo(req, res);
  if (pathname === '/__proxy/logout') {
    res.writeHead(303, {
      location: '/',
      'set-cookie': [`${AUTH_COOKIE}=; Path=/; Max-Age=0`, `${AUTH_COOKIE}=; Path=/; Max-Age=0${cookieAttrs(req)}`, `${BROWSER_COOKIE}=; Path=/; Max-Age=0${cookieAttrs(req)}`],
      // A full reset of the app: everything Full mode's pages kept in this browser goes too.
      ...(/[?&]all=1(&|$)/.test(req.url) ? { 'clear-site-data': '"cookies", "storage"' } : {}),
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

/* ------------------------------------------- experimental page engines */

// Scramjet and Ultraviolet run in the browser, through a service worker under /x/.
// These are only their program files (no password needed to download them); pages
// they open still go through the password-protected relay (/wisp/).
// They reach websites with the app's own two engines, Epoxy and libcurl.js with OpenSSL
// (public/x/transport.mjs, vendor/). Scramjet is AGPL-3.0 and served unmodified; its source:
// https://github.com/MercuryWorkshop/scramjet. Epoxy is AGPL-3.0 too, with our changes in
// vendor/epoxy/build/epoxy.patch, which the app also carries.
const ENGINE_DIRS = {
  uv: path.join(__dirname, 'node_modules', '@titaniumnetwork-dev', 'ultraviolet', 'dist'),
  scram: path.join(__dirname, 'node_modules', '@mercuryworkshop', 'scramjet', 'dist'),
  baremux: path.join(__dirname, 'node_modules', '@mercuryworkshop', 'bare-mux', 'dist'),
  epoxy: path.join(__dirname, 'vendor', 'epoxy'),
  openssl: path.join(__dirname, 'vendor', 'libcurl.js'),
};
const ENGINE_TYPES = { '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm', '.html': 'text/html; charset=utf-8', '.map': 'application/json' };

function serveEngine(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed');
  let file;
  const parts = pathname.split('/').filter(Boolean);              // ['x', ...]
  if (parts.length === 1) file = path.join(PUBLIC, 'x', 'index.html');
  else if (parts.length === 2 && /^(sw\.js|uv\.config\.js|transport\.mjs|index\.html)$/.test(parts[1])) file = path.join(PUBLIC, 'x', parts[1]);
  else if (parts.length === 3 && ENGINE_DIRS[parts[1]] && /^[\w.-]+$/.test(parts[2])) file = path.join(ENGINE_DIRS[parts[1]], parts[2]);
  // A proxied page asked for before the service worker took over: start again from the launcher.
  if (!file && /^\/x\/(uv|scram)\/service\//.test(pathname)) {
    return sendText(res, 200, '<!DOCTYPE html><meta charset="utf-8"><body style="font-family:system-ui;background:#0f1115;color:#9aa1b2;' +
      'text-align:center;padding-top:20vh">This page needs the experimental engine running. Open it again from Simple Proxy.</body>',
      'text/html; charset=utf-8');
  }
  if (!file) return sendText(res, 404, 'Not found');
  const f = engineFile(file);
  if (!f) return sendText(res, 404, 'Not found');
  const headers = { 'cache-control': /[\\/]node_modules[\\/]/.test(file) ? 'public, max-age=86400' : 'no-cache', etag: f.tag, 'service-worker-allowed': '/x/', 'x-content-type-options': 'nosniff' };
  if (String(req.headers['if-none-match'] || '').includes(f.tag)) { res.writeHead(304, headers); return res.end(); }
  headers['content-type'] = ENGINE_TYPES[path.extname(file)] || 'application/octet-stream';
  if (req.method === 'HEAD') { res.writeHead(200, headers); return res.end(); }
  const packed = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (packed) { headers['content-encoding'] = 'gzip'; headers.vary = 'accept-encoding'; }
  const body = packed ? f.packed : fs.readFileSync(file);
  res.writeHead(200, { ...headers, 'content-length': body.length });
  res.end(body);
}
// Their files, gzipped once and kept (the transports are 1 to 3 MB unpacked).
const engineFiles = new Map();
function engineFile(file) {
  let at; try { at = fs.statSync(file).mtimeMs; } catch { return null; }
  let f = engineFiles.get(file);
  if (!f || f.at !== at) {
    const data = fs.readFileSync(file);
    f = { at, packed: zlib.gzipSync(data), tag: '"' + crypto.createHash('sha256').update(data).digest('hex').slice(0, 20) + '"' };
    engineFiles.set(file, f);
  }
  return f;
}

/* ----------------------------------------------------------------- page */

// Who uses this server and which sites they open, kept in memory (it starts empty
// again when the server restarts). Shown at /__proxy/admin to whoever knows
// ADMIN_PASSWORD. Private mode keeps pages encrypted, so only site names are seen.
const MAX_USERS = 1000, MAX_SITES = 300;
const usage = new Map();
// Players of the owner's game pages, kept apart from proxy users: Madalin Stunt Cars (its pages
// use the game door and say they're open every 20 seconds) and the Tag game (only says it's open).
const appUsage = { msc: new Map(), tag: new Map() };
function userOf(req, map = usage) {
  const address = clientAddress(req);
  let u = map.get(address);
  if (!u) {
    if (map.size >= MAX_USERS) map.delete([...map.values()].sort((a, b) => a.last - b.last)[0].address);
    u = { address, n: (userOf.count = (userOf.count || 0) + 1), agent: '', first: Date.now(), last: Date.now(), connections: 0, open: 0, sites: new Map() };
    map.set(address, u);
  }
  u.last = Date.now();
  if (req.headers['user-agent']) u.agent = String(req.headers['user-agent']).slice(0, 300);
  return u;
}
// Someone counts as online while a connection is open and it was used in the last few minutes.
// A tab left open (or a laptop that went to sleep without closing it) shows as idle instead.
const ACTIVE_MS = 3 * 60 * 1000;
const HERE_MS = 90 * 1000;          // a game page that said "I'm open" this recently counts as online
const isOnline = (u) => (u.open > 0 && Date.now() - u.last < ACTIVE_MS) || (u.here > 0 && Date.now() - u.here < HERE_MS);
function track(u, socket) {
  u.connections++; u.open++;
  // Dead connections (a sleeping laptop) get noticed and closed instead of staying "open" forever.
  try { socket.setKeepAlive(true, 30000); } catch { /* not a TCP socket */ }
  socket.once('close', () => { u.open = Math.max(0, u.open - 1); u.last = Date.now(); });
}
function noteSite(u, host) {
  if (!u || !host) return;
  host = String(host).toLowerCase().replace(/^www\./, '');
  const s = u.sites.get(host) || { count: 0, first: Date.now(), last: 0 };
  s.count++; s.last = Date.now();
  u.sites.delete(host); u.sites.set(host, s);          // most recent last
  if (u.sites.size > MAX_SITES) u.sites.delete(u.sites.keys().next().value);
  u.last = Date.now();
}
function browserName(agent) {
  const os = /CrOS/.test(agent) ? 'Chromebook' : /Windows/.test(agent) ? 'Windows' : /iPhone|iPad/.test(agent) ? 'iPhone/iPad'
    : /Mac OS X/.test(agent) ? 'Mac' : /Android/.test(agent) ? 'Android' : /Linux/.test(agent) ? 'Linux' : '';
  const br = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /Firefox\//.test(agent) ? 'Firefox'
    : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : '';
  return [br, os].filter(Boolean).join(' on ') || 'Unknown browser';
}
function ago(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return Math.round(s / 86400) + ' d ago';
}
const escHtml = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function adminPage() {
  const users = [...usage.values()].sort((a, b) => isOnline(b) - isOnline(a) || b.last - a.last);
  const online = users.filter(isOnline).length;
  const rows = users.map((u) => {
    const sites = [...u.sites.entries()].sort((a, b) => b[1].last - a[1].last);
    const top = [...u.sites.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 6).map(([h]) => escHtml(h)).join(', ');
    return `<tr><td><b>User ${u.n}</b><div class=dim>${escHtml(u.address)}</div></td>
      <td>${isOnline(u) ? '<span class=on>● online</span>' : u.open > 0 ? '<span class=dim>idle (a tab is still open)</span>' : '<span class=dim>offline</span>'}<div class=dim>last seen ${ago(u.last)}</div></td>
      <td>${escHtml(browserName(u.agent))}<div class=dim>first seen ${ago(u.first)}</div></td>
      <td>${u.connections}</td>
      <td>${top || '<span class=dim>none yet</span>'}${sites.length ? `<details><summary>All ${sites.length} sites, newest first</summary><ul>` +
        sites.map(([h, s]) => `<li>${escHtml(h)} <span class=dim>· ${s.count}× · ${ago(s.last)}</span></li>`).join('') + '</ul></details>' : ''}</td></tr>`;
  }).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="20"><title>Simple Proxy · Admin</title><style>
body{margin:0;background:#0f1115;color:#e6e8ee;font:14px system-ui,sans-serif}main{max-width:1100px;margin:0 auto;padding:28px 20px}
h1{font-size:22px;margin:0 0 4px}.dim{color:#8a93a6;font-size:12px}.on{color:#4ade80}
.cards{display:flex;gap:12px;margin:18px 0}.card{background:#171a21;border:1px solid #262b36;border-radius:10px;padding:12px 16px}.card b{font-size:22px;display:block}
table{width:100%;border-collapse:collapse;background:#171a21;border:1px solid #262b36;border-radius:10px;overflow:hidden}
th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid #262b36}th{color:#8a93a6;font-weight:600;font-size:12px}
details{margin-top:6px}summary{cursor:pointer;color:#8ab4ff;font-size:12px}ul{margin:6px 0 0;padding-left:18px;max-height:260px;overflow:auto}
</style></head><body><main><h1>Simple Proxy · Admin</h1>
<div class=dim>Updates every 20 seconds. Kept in memory, so it starts empty when the server restarts or wakes up.
Private mode pages are encrypted: only the names of the sites are seen, not what's on them.</div>
<div class=cards><div class=card><b>${online}</b>online now</div><div class=card><b>${users.length}</b>users seen</div>
<div class=card><b>${[...appUsage.msc.values()].filter(isOnline).length}</b>playing Madalin</div><div class=card><b>${[...appUsage.tag.values()].filter(isOnline).length}</b>playing Tag</div></div>
<div class=dim>Admin View (the owner's file) shows the games' players and who they are.</div>
<h2 style="font-size:15px;margin:22px 0 10px">Suggestions (${suggestions.length})</h2>
${suggestions.length ? '<table><tr><th>When</th><th>From</th><th>Suggestion</th></tr>' + suggestions.slice().reverse().map((x) =>
    `<tr><td class=dim>${ago(x.t)}</td><td>${escHtml(x.from || 'Simple Proxy')}<div class=dim>${escHtml(x.address)} · ${escHtml(x.browser)}</div></td><td style="white-space:pre-wrap">${escHtml(x.text)}</td></tr>`).join('') + '</table>'
    : '<p class=dim>No suggestions yet.</p>'}
<h2 style="font-size:15px;margin:22px 0 10px">Users</h2>
${users.length ? `<table><tr><th>User</th><th>Status</th><th>Browser</th><th>Connections</th><th>Sites (most used)</th></tr>${rows}</table>`
    : '<p class=dim>Nobody has used the server since it started.</p>'}
</main></body></html>`;
}

/* ------------------------------------------------------------ suggestions */

// Suggestions and problems people send from Settings → Suggestions, for the owner.
// Kept in memory and, when SUGGEST_FILE (default: data/suggestions.json, if that folder
// exists) can be written, on disk too. The rest is kept elsewhere.
const MAX_SUGGESTIONS = 500, SUGGEST_MAX_CHARS = 2000;
// On Railway a storage volume (RAILWAY_VOLUME_MOUNT_PATH) keeps them through restarts and updates.
const SUGGEST_FILE = process.env.SUGGEST_FILE || (process.env.RAILWAY_VOLUME_MOUNT_PATH ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'suggestions.json')
  : fs.existsSync(path.join(__dirname, 'data')) ? path.join(__dirname, 'data', 'suggestions.json') : '');
let suggestions = [];
try { if (SUGGEST_FILE) suggestions = JSON.parse(fs.readFileSync(SUGGEST_FILE, 'utf8')).slice(-MAX_SUGGESTIONS); } catch { suggestions = []; }
// Says in the log whether suggestions will be kept through restarts.
if (SUGGEST_FILE) {
  try {
    const probe = path.join(path.dirname(SUGGEST_FILE), '.write-check');
    fs.writeFileSync(probe, String(Date.now())); fs.unlinkSync(probe);
    console.log('  Suggestions are saved to ' + SUGGEST_FILE + ' (' + suggestions.length + ' kept).');
  } catch (e) { console.log("  Can't save suggestions to " + SUGGEST_FILE + ': ' + e.code + '. They are kept in memory only.'); }
} else console.log('  Suggestions are kept in memory only (no data folder or volume).');
/* ---------------------------------------------- blocked addresses */
// The owner can block an address from Simple Proxy, the Madalin pages or the Tag game, and
// unblock it later. Kept next to the suggestions (on Railway's volume), so a restart keeps them.
const BLOCK_FILE = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'blocked.json') : '';
const BLOCK_APPS = ['sp', 'msc', 'tag'];
let blocked = { sp: {}, msc: {}, tag: {} };
try { if (BLOCK_FILE) { const b = JSON.parse(fs.readFileSync(BLOCK_FILE, 'utf8')); for (const a of BLOCK_APPS) blocked[a] = b[a] || {}; } } catch { /* none yet */ }
const BLOCKED_TEXT = {
  sp: 'The owner has blocked this computer from using Simple Proxy.',
  msc: 'The owner has blocked this computer from playing here.',
  tag: 'The owner has blocked this computer from playing Tag.',
};
// A block that's still on (a timed pause ends by itself).
// The owner can pause a whole app for everyone ({app: {t, until (0 = until resumed), text}}).
const lockdown = {};
function activeLockdown(app) {
  const l = lockdown[app];
  if (l && l.until && Date.now() >= l.until) { delete lockdown[app]; return null; }
  return l || null;
}
function activeBlock(app, a) {
  const lk = activeLockdown(app);
  if (lk) return { t: lk.t, until: lk.until, why: 'lockdown', text: lk.text };
  const b = blocked[app] && blocked[app][a];
  if (!b) return null;
  if (b.until && Date.now() >= b.until) { delete blocked[app][a]; saveBlocked(); return null; }
  return b;
}
// Blocked by the owner, or out of time for today (a daily limit).
const isBlocked = (app, req) => { const a = clientAddress(req); return !!activeBlock(app, a) || timeUp(app, a); };

// Limits for one address:
// {search: false (no searching), engines: [search engines turned off], full: false, private: false,
// games: false, sites: [blocked sites], minutes: a daily time limit}. Tag and Madalin: {minutes}.
const LIMIT_FILE = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'limits.json') : '';
let limits = { sp: {}, msc: {}, tag: {} };
const DEVICE_FILE = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'devices.json') : '';
try { if (DEVICE_FILE) for (const [d, a] of Object.entries(JSON.parse(fs.readFileSync(DEVICE_FILE, 'utf8')))) if (d.includes(':')) devAddr.set(d, a); } catch { /* none yet */ }
const GRANT_FILE = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'grants.json') : '';
try { if (GRANT_FILE) for (const [id, st] of Object.entries(JSON.parse(fs.readFileSync(GRANT_FILE, 'utf8')))) grantState.set(id, st); } catch { /* none yet */ }
let grantSave = null;
function saveGrants() {
  if (grantState.size > 500) for (const [id, st] of grantState) { if (grantState.size <= 400) break; if (st.revoked || (st.untilMin && st.untilMin * 60000 < Date.now())) grantState.delete(id); }
  if (!GRANT_FILE || grantSave) return;
  grantSave = setTimeout(() => { grantSave = null; fs.writeFile(GRANT_FILE, JSON.stringify(Object.fromEntries(grantState)), () => {}); }, 5000);
}
let deviceSave = null;
function saveDevices() {
  if (!DEVICE_FILE || deviceSave) return;
  deviceSave = setTimeout(() => { deviceSave = null; fs.writeFile(DEVICE_FILE, JSON.stringify(Object.fromEntries(devAddr)), () => {}); }, 5000);
}
try { if (LIMIT_FILE) { const b = JSON.parse(fs.readFileSync(LIMIT_FILE, 'utf8')); for (const a of BLOCK_APPS) limits[a] = b[a] || {}; } } catch { /* none yet */ }
const ENGINE_KEYS = ['ddg', 'ddglite', 'brave', 'startpage', 'bing', 'google', 'yahoo'];
// Where each search engine's results are (to stop searches in Full mode too).
const ENGINE_SEARCH = {
  ddg: /^https:\/\/(html\.)?duckduckgo\.com\/(html\/?)?\?/i, ddglite: /^https:\/\/lite\.duckduckgo\.com\/lite\/?\?/i,
  brave: /^https:\/\/search\.brave\.com\/search\?/i, startpage: /^https:\/\/(www\.)?startpage\.com\/(do\/search|sp\/search)/i,
  bing: /^https:\/\/(www\.)?bing\.com\/search\?/i, google: /^https:\/\/(www\.)?google\.[a-z.]+\/search\?/i, yahoo: /^https:\/\/search\.yahoo\.com\/search/i,
};
const cleanHost = (s) => String(s || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#:].*$/, '').replace(/^www\./, '');
function cleanLimit(app, o) {
  const l = {};
  const min = Math.round(Number(o.minutes) || 0);
  if (min > 0) l.minutes = Math.min(min, 24 * 60);
  // When it may be used: one [from, to] in minutes after midnight per weekday (0 = Sunday), or null for not at all.
  if (Array.isArray(o.sched) && o.sched.length === 7) {
    const sc = o.sched.map((d) => (Array.isArray(d) && d.length === 2 && d.every((x) => Number.isFinite(+x) && +x >= 0 && +x <= 1440) && +d[0] < +d[1] ? [Math.round(+d[0]), Math.round(+d[1])] : null));
    l.sched = sc;
  }
  if (app === 'sp') {
    if (o.search === false) l.search = false;
    const eng = (Array.isArray(o.engines) ? o.engines : []).filter((k) => ENGINE_KEYS.includes(k));
    if (eng.length) l.engines = [...new Set(eng)];
    if (o.full === false) l.full = false;
    if (o.private === false && o.full !== false) l.private = false;   // at least one mode stays on
    if (o.games === false) l.games = false;
    // Features of the file the owner can turn off: Settings, VPN, Scramjet/Ultraviolet, site
    // scripts, Inspect tools, Hide screen, Apple Catcher, changing server or relay, suggestions.
    for (const k of ['settings', 'vpn', 'exp', 'scripts', 'inspect', 'hide', 'apple', 'server', 'suggest']) if (o[k] === false) l[k] = false;
    if (o.adblock === true) l.adblock = true;   // the ad blocker stays on
    const tabsMax = Math.round(Number(o.tabs) || 0);
    if (tabsMax > 0) l.tabs = Math.min(tabsMax, 50);
    const sites = (Array.isArray(o.sites) ? o.sites : []).map(cleanHost).filter((h) => /^[a-z0-9.-]+\.[a-z0-9-]{2,}$/.test(h)).slice(0, 100);
    if (sites.length) l.sites = [...new Set(sites)];
    // Minutes a day on one site.
    const sm = {};
    for (const [k, v] of Object.entries(o.siteMin && typeof o.siteMin === 'object' ? o.siteMin : {}).slice(0, 50)) {
      const h = cleanHost(k), m = Math.round(Number(v) || 0);
      if (/^[a-z0-9.-]+\.[a-z0-9-]{2,}$/.test(h) && m > 0) sm[h] = Math.min(m, 1440);
    }
    if (Object.keys(sm).length) l.siteMin = sm;
  }
  return Object.keys(l).length ? l : null;
}
const limitOf = (app, address) => (limits[app] && limits[app][address]) || null;
// Kicks (app|address -> when) and tabs to close (browser id -> tab ids), handed out on check-in.
const kicks = new Map(), closeWanted = new Map(), gotoWanted = new Map(), updateWanted = new Map();
// Who tried to open a blocked site or a turned-off search, per app and address (last 30).
let attempts = { sp: {}, msc: {}, tag: {} };
function noteAttempt(app, address, what) {
  const a = attempts[app][address] = attempts[app][address] || [];
  a.push({ t: Date.now(), what: String(what).slice(0, 80) });
  if (a.length > 30) a.splice(0, a.length - 30);
}
// Warnings per app and address, and how many lead to a block (0 = never).
const WARN_FILE = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'warnings.json') : '';
let warns = { sp: {}, msc: {}, tag: {} }, warnMax = 3;
try { if (WARN_FILE) { const b = JSON.parse(fs.readFileSync(WARN_FILE, 'utf8')); for (const a of BLOCK_APPS) warns[a] = (b.warns || {})[a] || {}; if (Number.isFinite(b.max)) warnMax = b.max; } } catch { /* none yet */ }
function saveWarns() { if (WARN_FILE) fs.writeFile(WARN_FILE, JSON.stringify({ warns, max: warnMax }), () => {}); }
function siteLimited(l, url) {
  if (!l) return '';
  const u = String(url);
  if (l.full === false) return 'The owner turned off Full mode for you.';
  let host = ''; try { host = new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { /* not a web address */ }
  if (host && (l.sites || []).some((s) => host === s || host.endsWith('.' + s))) return 'The owner has blocked ' + host + ' for you.';
  for (const k of ENGINE_KEYS) {
    if (!ENGINE_SEARCH[k].test(u)) continue;
    if (l.search === false) return 'The owner turned off searching for you.';
    if ((l.engines || []).includes(k)) return 'The owner turned off this search engine for you.';
  }
  return '';
}
// Time used, per app, address and day (their own day), with the time on each site for Simple
// Proxy. Counted from check-ins while the page is in front. Kept 8 days, for the owner's
// daily and weekly reports, and saved so a restart doesn't give anyone their time back.
const USAGE_FILE = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'usage.json') : '';
let usageDays = { sp: {}, msc: {}, tag: {} };
try { if (USAGE_FILE) { const b = JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8')); for (const a of BLOCK_APPS) usageDays[a] = b[a] || {}; } } catch { /* none yet */ }
const lastFront = new Map(), lastTz = new Map();
let usageDirty = false;
setInterval(() => {
  if (!usageDirty) return;
  usageDirty = false;
  const keep = new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10);
  for (const a of BLOCK_APPS) for (const [addr, days] of Object.entries(usageDays[a])) {
    for (const d of Object.keys(days)) if (d < keep) delete days[d];
    if (!Object.keys(days).length) delete usageDays[a][addr];
  }
  if (USAGE_FILE) fs.writeFile(USAGE_FILE, JSON.stringify(usageDays), () => {});
}, 60000).unref();
function dayOf(tz) { const off = Number.isFinite(+tz) ? Math.max(-840, Math.min(840, +tz)) : 0; return new Date(Date.now() - off * 60000).toISOString().slice(0, 10); }
function usageToday(app, address) { const d = usageDays[app][address]; return (d && d[dayOf(lastTz.get(address))]) || { ms: 0, sites: {} }; }
function noteTime(app, address, front, tz, host) {
  if (Number.isFinite(+tz)) lastTz.set(address, +tz);
  const day = dayOf(tz), now = Date.now(), key = app + '|' + address;
  const days = usageDays[app][address] = usageDays[app][address] || {};
  const t = days[day] = days[day] || { ms: 0, sites: {} };
  t.sites = t.sites || {};
  if (front) {
    const last = lastFront.get(key);
    if (last) {
      const add = Math.min(now - last, 30000);
      t.ms += add;
      const h = cleanHost(host);
      if (h && /\./.test(h) && (h in t.sites || Object.keys(t.sites).length < 200)) t.sites[h] = (t.sites[h] || 0) + add;
      usageDirty = true;
    }
    lastFront.set(key, now);
  } else lastFront.delete(key);
  return t;
}
// Minutes after midnight and weekday, in the person's own time.
function localNow(address) {
  const d = new Date(Date.now() - (lastTz.get(address) || 0) * 60000);
  return { day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hhmm = (m) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return (h % 12 || 12) + ':' + String(mm).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); };
// '' when the schedule allows it now; otherwise what to say (when it opens again).
function schedClosed(l, address) {
  if (!l || !l.sched) return '';
  const n = localNow(address), today = l.sched[n.day];
  if (today && n.min >= today[0] && n.min < today[1]) return '';
  for (let i = 0; i < 8; i++) {
    const d = (n.day + i) % 7, w = l.sched[d];
    if (!w || (i === 0 && n.min >= w[0])) continue;
    return '🕒 The owner has set times when you can use this, and it\'s closed now. It opens again ' + (i === 0 ? 'today' : i === 1 ? 'tomorrow' : 'on ' + DAY_NAMES[d]) + ' at ' + hhmm(w[0]) + '.';
  }
  return '🕒 The owner has closed this for you for now.';
}
// Sites over their daily minutes.
function sitesOver(l, address) {
  if (!l || !l.siteMin) return [];
  const t = usageToday('sp', address).sites || {};
  return Object.keys(l.siteMin).filter((k) => {
    let ms = 0;
    for (const [h, v] of Object.entries(t)) if (h === k || h.endsWith('.' + k)) ms += v;
    return ms >= l.siteMin[k] * 60000;
  });
}
const TIME_UP = (min) => '⏰ You\'ve used your ' + min + ' minute' + (min === 1 ? '' : 's') + ' for today. You can come back tomorrow.';
// Why this address can't use the app right now (out of time, or outside its schedule), or ''.
function heldText(app, address) {
  const l = limitOf(app, address);
  if (!l) return '';
  if (l.minutes && usageToday(app, address).ms >= l.minutes * 60000) return TIME_UP(l.minutes);
  return schedClosed(l, address);
}
function timeUp(app, address) { return !!heldText(app, address); }
// The blocked text, saying so when it was the warnings that did it.
function blockedWhy(app, a) {
  const b = activeBlock(app, a);
  if (b && b.why === 'warnings') return BLOCKED_TEXT[app] + ' You were warned too many times.';
  if (b && b.why === 'lockdown') { const m = b.until ? Math.max(1, Math.ceil((b.until - Date.now()) / 60000)) : 0; return '⏸ The owner paused this for everyone' + (m ? ' for ' + m + ' more minute' + (m === 1 ? '' : 's') : '') + '.' + (b.text ? ' ' + b.text : ''); }
  if (b && b.why === 'pause' && b.until) { const m = Math.max(1, Math.ceil((b.until - Date.now()) / 60000)); return '⏸ The owner paused this for a bit. Try again in ' + m + ' minute' + (m === 1 ? '' : 's') + '.'; }
  return BLOCKED_TEXT[app];
}
// What a refused page says: blocked, out of time, or outside the schedule.
function blockText(app, req) {
  const a = clientAddress(req);
  if (activeBlock(app, a)) return blockedWhy(app, a);
  return heldText(app, a) || BLOCKED_TEXT[app];
}

// Messages to one address, or to everyone using an app. Each open
// file or game picks them up on its next check-in and shows them once. Kept for a day.
const MSG_FILE = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'messages.json') : '';
const MSG_KEEP = 24 * 60 * 60 * 1000;
let messages = [];
try { if (MSG_FILE) messages = JSON.parse(fs.readFileSync(MSG_FILE, 'utf8')).filter((m) => m && m.id && m.text); } catch { /* none yet */ }
function saveMessages() {
  messages = messages.filter((m) => Date.now() - m.t < MSG_KEEP).slice(-60);
  if (MSG_FILE) fs.writeFile(MSG_FILE, JSON.stringify(messages), () => {});
}
const messagesFor = (app, address) => messages.filter((m) => !m.reply && (m.app === app || m.app === 'all') && (!m.to || m.to === address) && Date.now() - m.t < MSG_KEEP)
  .slice(-5).map((m) => ({ id: m.id, t: m.t, text: m.text, warn: m.warn || undefined }));
function saveBlocked() { if (BLOCK_FILE) fs.writeFile(BLOCK_FILE, JSON.stringify(blocked), () => {}); }
// Changes: {op: 'block' | 'unblock' | 'forget', app, address}.
function adminOp(o) {
  // The "Does it work?" list: the owner's own answer for a site counts over everyone's.
  if (o.op === 'site') {
    const h = cleanHost(o.host);
    if (!isSiteName(h)) return;
    if (o.state === 'delete') delete siteVotes[h];
    else if (['y', 'p', 'n', 'hide', ''].includes(o.state)) { const x = siteVotes[h] || (siteVotes[h] = { v: {}, t: 0 }); if (o.state) x.own = o.state; else delete x.own; x.t = Date.now(); }
    saveSites();
    return;
  }
  // Help: the owner offers to help one Simple Proxy browser. It's asked on its next check-in.
  if (o.op === 'help' && /^[0-9a-f]{24}$/.test(o.room || '')) {
    const mode = o.mode === 'view' ? 'view' : 'control';
    helpRooms.set(o.room, { t: Date.now(), owner: null, user: null });
    if (/^[a-z0-9]{8,32}$/.test(o.client || '')) helpWanted.set(o.client, { room: o.room, t: Date.now(), mode });
    else if (o.address) helpWantedAddr.set(String(o.address).slice(0, 100), { room: o.room, t: Date.now(), mode });
    return;
  }
  // A message: {op: 'msg', id, app, address ('' = everyone using that app), text}.
  if (o.op === 'msg' && (BLOCK_APPS.includes(o.app) || o.app === 'all') && /^[a-z0-9]{6,32}$/.test(o.id || '') && String(o.text || '').trim()) {
    if (!messages.some((m) => m.id === o.id)) {
      messages.push({ id: o.id, t: Date.now(), app: o.app, to: String(o.address || '').slice(0, 100), text: String(o.text).trim().slice(0, 500), seen: [] });
      saveMessages();
    }
    return;
  }
  if (o.op === 'unmsg') { messages = messages.filter((m) => m.id !== o.id); saveMessages(); return; }
  // Clears message history: one person's chat (address), or every message for the app.
  // Let someone use the proxy without the password: {op: 'grant', address, id, minutes (for that long), use (minutes of use)}.
  if (o.op === 'grant' && o.address && /^[0-9a-f]{16}$/.test(o.id || '') && PASSWORD) {
    const min = Math.max(0, Math.min(Math.round(+o.minutes || 0), 525600)), use = Math.max(0, Math.min(Math.round(+o.use || 0), 60000));
    for (const st of grantState.values()) if (st.address === String(o.address)) st.revoked = true; // one at a time
    grantState.set(o.id, { address: String(o.address).slice(0, 100), untilMin: min ? Math.round(Date.now() / 60000) + min : 0, useMin: use, usedMs: 0, t: Date.now() });
    saveGrants(); return;
  }
  if (o.op === 'ungrant' && (o.address || Array.isArray(o.ids))) {
    const ids = Array.isArray(o.ids) ? o.ids.map(String) : [];
    for (const [id, st] of grantState) if ((o.address && st.address === String(o.address)) || ids.includes(id)) st.revoked = true;
    saveGrants(); return;
  }
  if (o.op === 'lockdown' && BLOCK_APPS.includes(o.app)) {
    const m = Math.round(Number(o.minutes) || 0);
    if (!m) delete lockdown[o.app];
    else lockdown[o.app] = { t: Date.now(), until: m > 0 ? Date.now() + Math.min(m, 10080) * 60000 : 0, text: String(o.text || '').slice(0, 200) };
    return;
  }
  if (o.op === 'clearmsgs' && BLOCK_APPS.includes(o.app)) {
    const a = String(o.address || '');
    messages = messages.filter((m) => a
      ? !((m.reply && m.from === a && m.app === o.app) || (!m.reply && m.to === a && (m.app === o.app || m.app === 'all')))
      : !(m.app === o.app || m.app === 'all'));
    saveMessages(); return;
  }
  // Limits for one address: {op: 'limit', app, address, limit: {...} or null to remove them}.
  if (o.op === 'limit' && BLOCK_APPS.includes(o.app) && o.address) {
    const address = String(o.address).slice(0, 100), l = o.limit && typeof o.limit === 'object' ? cleanLimit(o.app, o.limit) : null;
    if (l) limits[o.app][address] = l; else delete limits[o.app][address];
    if (LIMIT_FILE) fs.writeFile(LIMIT_FILE, JSON.stringify(limits), () => {});
    return;
  }
  // Give back today's time to someone who ran out.
  if (o.op === 'moretime' && BLOCK_APPS.includes(o.app) && o.address) {
    const days = usageDays[o.app][String(o.address)], t = days && days[dayOf(lastTz.get(String(o.address)))];
    if (t) { t.ms = 0; t.sites = {}; usageDirty = true; }
    return;
  }
  // Kick: close the app on every screen of this address now (they can open it again).
  if (o.op === 'kick' && BLOCK_APPS.includes(o.app) && o.address) { kicks.set(o.app + '|' + String(o.address).slice(0, 100), Date.now()); return; }
  // Close one tab of one Simple Proxy browser.
  if (o.op === 'closetab' && /^[a-z0-9]{8,32}$/.test(o.client || '') && Number.isInteger(o.tab)) {
    const l = closeWanted.get(o.client) || [];
    if (l.length < 20) l.push(o.tab);
    if (closeWanted.size > 500) closeWanted.clear();
    closeWanted.set(o.client, l);
    return;
  }
  // A warning: a message that counts. After warnMax of them the address is blocked.
  if (o.op === 'warn' && BLOCK_APPS.includes(o.app) && o.address && /^[a-z0-9]{6,32}$/.test(o.id || '')) {
    const address = String(o.address).slice(0, 100), w = warns[o.app][address] = warns[o.app][address] || { n: 0 };
    w.n++; w.t = Date.now();
    const last = warnMax > 0 && w.n >= warnMax;
    const text = String(o.text || '').trim().slice(0, 400) || 'Please stop what you are doing.';
    messages.push({ id: o.id, t: Date.now(), app: o.app, to: address, warn: w.n, of: warnMax, seen: [],
      text: text + (last ? '\n\nThis was your last warning, so you are now blocked.' : warnMax > 0 ? '\n\nWarning ' + w.n + ' of ' + warnMax + '. At ' + warnMax + ' you are blocked.' : '') });
    saveMessages();
    if (last) { blocked[o.app][address] = { t: Date.now(), why: 'warnings' }; w.n = 0; saveBlocked(); }
    saveWarns();
    return;
  }
  if (o.op === 'unwarn' && BLOCK_APPS.includes(o.app) && o.address) { delete warns[o.app][String(o.address)]; saveWarns(); return; }
  if (o.op === 'warnmax') { warnMax = Math.max(0, Math.min(20, Math.round(Number(o.n) || 0))); saveWarns(); return; }
  // Pause: block that ends by itself after some minutes.
  if (o.op === 'pause' && BLOCK_APPS.includes(o.app) && o.address) {
    const min = Math.max(1, Math.min(1440, Math.round(Number(o.minutes) || 0)));
    blocked[o.app][String(o.address).slice(0, 100)] = { t: Date.now(), until: Date.now() + min * 60000, why: 'pause' };
    saveBlocked(); return;
  }
  // Bonus time: take some minutes off what they've used today (gives them that much more).
  if (o.op === 'bonustime' && BLOCK_APPS.includes(o.app) && o.address) {
    const min = Math.max(1, Math.min(1440, Math.round(Number(o.minutes) || 0)));
    const days = usageDays[o.app][String(o.address)], t = days && days[dayOf(lastTz.get(String(o.address)))];
    if (t) { t.ms = Math.max(0, t.ms - min * 60000); usageDirty = true; }
    return;
  }
  // Open a page on their screen (handed over on their next check-in).
  if (o.op === 'goto' && BLOCK_APPS.includes(o.app) && o.address && /^https?:\/\//i.test(String(o.url || ''))) {
    gotoWanted.set(o.app + '|' + String(o.address).slice(0, 100), { url: String(o.url).slice(0, 300), t: Date.now() });
    return;
  }
  // Tell their file to update itself to the newest version.
  if (o.op === 'update' && BLOCK_APPS.includes(o.app) && o.address) { updateWanted.set(o.app + '|' + String(o.address).slice(0, 100), Date.now()); return; }
  const app = BLOCK_APPS.includes(o.app) ? o.app : '', address = String(o.address || '').slice(0, 100);
  if (!app || !address) return;
  if (o.op === 'block') { blocked[app][address] = { t: Date.now() }; saveBlocked(); }
  else if (o.op === 'unblock') { delete blocked[app][address]; saveBlocked(); }
  else if (o.op === 'forget') (app === 'sp' ? usage : appUsage[app]).delete(address);
}

/* ---------------------------------------------- remote help */
// The owner asks to help someone. Their file asks them; only if they agree does it share its own
// tab (the browser asks them too), and only then can the owner see it, and click and type in it
// if they also allowed that. Both sides connect to /wisp/help/ with the room's id; the server
// passes messages between them (pictures of the tab one way, the owner's clicks the other).
const HELP_ASK_MS = 3 * 60 * 1000;
const helpWanted = new Map();   // browser id -> { room, t }
const helpWantedAddr = new Map();   // address -> { room, t, mode } (watch request with no known browser yet)
const helpRooms = new Map();    // room -> { t, owner, user }
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of helpWanted) if (now - v.t > HELP_ASK_MS) helpWanted.delete(k);
  for (const [k, v] of helpWantedAddr) if (now - v.t > HELP_ASK_MS) helpWantedAddr.delete(k);
  for (const [k, v] of helpRooms) if (!v.owner && !v.user && now - v.t > HELP_ASK_MS * 2) helpRooms.delete(k);
}, 60000).unref();
let helpWs = null;
function helpSocket(req, socket, head) {
  if (!WS) return socket.destroy();
  helpWs = helpWs || new WS.WebSocketServer({ noServer: true, maxPayload: 3 * 1024 * 1024 });
  helpWs.handleUpgrade(req, socket, head, (ws) => {
    let room = null, role = null;
    const timer = setTimeout(() => ws.close(), 20000);
    const say = (o) => { try { ws.send(JSON.stringify(o)); } catch {} };
    ws.on('error', () => {});
    ws.on('message', (data, isBinary) => {
      if (role) {
        // Passed straight to the other side.
        const other = role === 'owner' ? room.user : room.owner;
        if (other && other.readyState === 1 && other.bufferedAmount < 4 * 1024 * 1024) other.send(data, { binary: isBinary });
        return;
      }
      clearTimeout(timer);
      let o = {};
      try { o = JSON.parse(String(data)); } catch { return ws.close(); }
      const r = helpRooms.get(String(o.room || ''));
      if (!r) { say({ t: 'gone', why: 'That help request has ended.' }); return ws.close(); }
      if (o.role === 'owner') {
        if (!ADMIN_PASSWORD) return ws.close();
        const locked = lockedMinutes(req);
        if (locked) { say({ t: 'gone', why: lockedText(locked) }); return ws.close(); }
        if (!safeEqual(String(o.pw || ''), ADMIN_PASSWORD)) { recordFailure(req); say({ t: 'gone', why: 'Wrong admin password.' }); return ws.close(); }
        recordSuccess(req);
        role = 'owner';
      } else if (o.role === 'user') {
        if (isBlocked('sp', req)) return ws.close();
        role = 'user';
      } else return ws.close();
      if (r[role]) { try { r[role].close(); } catch {} }
      r[role] = ws; room = r;
      const other = role === 'owner' ? r.user : r.owner;
      if (other && other.readyState === 1) { try { other.send(JSON.stringify({ t: 'joined', role })); } catch {} say({ t: 'joined', role: role === 'owner' ? 'user' : 'owner' }); }
    });
    ws.on('close', () => {
      clearTimeout(timer);
      if (!room || room[role] !== ws) return;
      room[role] = null;
      const other = role === 'owner' ? room.user : room.owner;
      if (other && other.readyState === 1) { try { other.send(JSON.stringify({ t: 'left', role })); } catch {} }
      if (!room.owner && !room.user) for (const [k, v] of helpRooms) if (v === room) helpRooms.delete(k);
    });
  });
}

let suggestSaving = null;
function saveSuggestions() {
  if (!SUGGEST_FILE || suggestSaving) return;
  suggestSaving = setTimeout(() => {
    suggestSaving = null;
    fs.writeFile(SUGGEST_FILE, JSON.stringify(suggestions), () => {});
  }, 500);
}
// At most a few from one address in a while, so nobody can flood the list.
const suggestTimes = new Map();
function suggestAllowed(address) {
  const now = Date.now(), list = (suggestTimes.get(address) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (list.length >= 5) { suggestTimes.set(address, list); return false; }
  list.push(now); suggestTimes.set(address, list);
  if (suggestTimes.size > 5000) suggestTimes.delete(suggestTimes.keys().next().value);
  return true;
}
// Which of the owner's things a suggestion is about: Simple Proxy, Madalin Stunt Cars or Tag.
function appOfSuggestion(from, text) {
  if (['game', 'mcm', 'msc', 'msc2', 'msc3'].includes(from)) return 'msc';
  if (from === 'tag' || /^Tag game:/.test(String(text || ''))) return 'tag';
  return 'sp';
}
function addSuggestion(req, raw) {
  let o = {};
  try { o = JSON.parse(String(raw)); } catch { o = { text: String(raw) }; }
  if (o && o.sites === 1) return sitesAnswer(req, o);
  const text = String(o.text || '').replace(/\r\n?/g, '\n').trim().slice(0, SUGGEST_MAX_CHARS);
  if (!text) return { status: 400, text: 'Write something first.' };
  const address = clientAddress(req);
  const sApp = ['sp', 'msc', 'tag'].includes(o.app) ? o.app : appOfSuggestion(String(o.from || ''), text);
  const appeal = o.kind === 'appeal';
  if (!appeal && activeBlock(sApp, clientAddress(req))) return { status: 403, text: BLOCKED_TEXT[sApp] };
  if (!suggestAllowed(address)) return { status: 429, text: 'You sent a lot just now. Try again in a few minutes.' };
  const from = String(o.from || '').slice(0, 60);
  const cid = /^[a-z0-9]{6,24}$/.test(String(o.id || '')) ? String(o.id) : '';
  if (cid && suggestions.some((x) => x.cid === cid)) return { status: 200, text: 'ok' };
  const s = {
    id: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), ...(cid ? { cid } : {}),
    t: Date.now(), text, address, browser: browserName(String(req.headers['user-agent'] || '')),
    from, page: String(o.page || '').slice(0, 300), name: String(o.name || '').slice(0, 40),
    app: ['sp', 'msc', 'tag'].includes(o.app) ? o.app : appOfSuggestion(from, text),
    ...(appeal ? { kind: 'appeal' } : {}),
  };
  suggestions.push(s);
  if (suggestions.length > MAX_SUGGESTIONS) suggestions.splice(0, suggestions.length - MAX_SUGGESTIONS);
  saveSuggestions();
  return { status: 200, text: 'ok' };
}
// A plain text POST from the app (no login: game pages send them too).
async function handleSuggest(req, res) {
  const cors = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' }); return res.end(); }
  if (req.method !== 'POST') return sendText(res, 405, 'Send it with POST.', undefined, cors);
  let body;
  try { body = await readBody(req); } catch { return sendText(res, 413, 'Too long.', undefined, cors); }
  const r = addSuggestion(req, body.toString('utf8').slice(0, 20000));
  sendText(res, r.status, r.text, undefined, cors);
}
// The same over a websocket, for networks that block ordinary requests to the server.
let suggestWs = null;
function suggestSocket(req, socket, head) {
  if (!WS) return socket.destroy();
  suggestWs = suggestWs || new WS.WebSocketServer({ noServer: true, maxPayload: 20000 });
  suggestWs.handleUpgrade(req, socket, head, (ws) => {
    const timer = setTimeout(() => ws.close(), 15000);
    ws.on('error', () => {});
    ws.once('message', (data) => {
      clearTimeout(timer);
      const r = addSuggestion(req, String(data));
      try { ws.send(JSON.stringify(r)); } catch {}
      ws.close();
    });
  });
}

/* ------------------------------------------------- the file itself */
// The same index.html as on GitHub, to save on a computer: GitHub's own download answers "503" at times.
const downTimes = new Map();
async function handleDownload(req, res) {
  if (isBlocked('sp', req)) return sendText(res, 403, blockText('sp', req));
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Use GET');
  const who = clientAddress(req), now = Date.now(), times = (downTimes.get(who) || []).filter((t) => now - t < 3600000);
  if (times.length >= 20) return sendText(res, 429, 'That was a lot of downloads. Try again in an hour.');
  const file = appFile('index.html');
  if (!file) return sendText(res, 404, 'Not found');
  const head = { 'content-type': 'text/html; charset=utf-8', 'content-disposition': 'attachment; filename="Simple Proxy.html"', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  if (req.method === 'HEAD') { res.writeHead(200, { ...head, 'content-length': file.length }); return res.end(); }
  times.push(now); downTimes.set(who, times);
  if (downTimes.size > 5000) downTimes.delete(downTimes.keys().next().value);
  return sendPacked(req, res, file, head);
}

/* ------------------------------------------------- the Madalin page, when its other addresses are down */
// The newest one from its repository, kept for 10 minutes (and after that when GitHub doesn't answer).
const MSC_FILE = '/Madalin%20Stunt%20Cars%20(USE%20THIS%20VERSION).html';
const MSC_FROM = ['https://raw.githubusercontent.com/pratheek3567/Madalin-Cars/main' + MSC_FILE, 'https://cdn.jsdelivr.net/gh/pratheek3567/Madalin-Cars@main' + MSC_FILE];
let mscPage = null, mscGetting = null;
const mscTimes = new Map();
async function getMsc() {
  for (const u of MSC_FROM) {
    try {
      const r = await outFetch(u, { signal: AbortSignal.timeout(20000) });
      const file = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      if (file && file.length > 100000 && /<html/i.test(file.subarray(0, 5000).toString('latin1'))) { mscPage = { file, packed: zlib.gzipSync(file), at: Date.now() }; return; }
    } catch {}
  }
  if (mscPage) mscPage.at = Date.now() - 540000;      // try again in a minute
}
async function handleMsc(req, res) {
  if (isBlocked('msc', req)) return sendText(res, 403, blockText('msc', req));
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Use GET');
  const who = clientAddress(req), now = Date.now(), times = (mscTimes.get(who) || []).filter((t) => now - t < 3600000);
  if (times.length >= 40) return sendText(res, 429, 'That was a lot of times. Try again in an hour.');
  if (!mscPage || now - mscPage.at > 600000) await (mscGetting = mscGetting || getMsc().finally(() => { mscGetting = null; }));
  if (!mscPage) return sendText(res, 502, 'The game page could not be loaded. Try again in a minute.');
  const head = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'access-control-allow-origin': '*' };
  if (req.method === 'HEAD') { res.writeHead(200, head); return res.end(); }
  times.push(now); mscTimes.set(who, times);
  if (mscTimes.size > 5000) mscTimes.delete(mscTimes.keys().next().value);
  return sendPacked(req, res, mscPage.file, head, mscPage.packed);
}

/* ------------------------------------------------- the same on every computer */
// Bookmarks and settings people keep the same on their computers. They come locked with a key this
// server never sees: one file for each sync code, named after a hash of it. Kept next to the suggestions.
const SYNC_DIR = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'sync') : '';
const SYNC_MAX = 1024 * 1024, SYNC_FILES = 200, SYNC_KEEP = 200 * 86400000;
const syncMemory = new Map(), syncTimes = new Map();        // memory: without a folder to write to
if (SYNC_DIR) try { fs.mkdirSync(SYNC_DIR, { recursive: true }); } catch {}
const syncFile = (id) => path.join(SYNC_DIR, id + '.json');
function syncRead(id) {
  if (!SYNC_DIR) return syncMemory.get(id) || null;
  try { return JSON.parse(fs.readFileSync(syncFile(id), 'utf8')); } catch { return null; }
}
// Room for one more: files nobody used for months go; else no new ones.
function syncRoom() {
  if (!SYNC_DIR) return syncMemory.size < SYNC_FILES;
  let n = 0;
  for (const f of fs.readdirSync(SYNC_DIR)) {
    const p = path.join(SYNC_DIR, f);
    try { if (Date.now() - fs.statSync(p).mtimeMs > SYNC_KEEP) fs.unlinkSync(p); else n++; } catch {}
  }
  return n < SYNC_FILES;
}
async function handleSync(req, res) {
  const cors = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' }); return res.end(); }
  const say = (status, x) => sendText(res, status, typeof x === 'string' ? x : JSON.stringify(x), undefined, cors);
  if (req.method !== 'POST') return say(405, 'Send it with POST.');
  if (isBlocked('sp', req)) return say(403, blockText('sp', req));
  const locked = lockedMinutes(req);
  if (locked) return say(429, lockedText(locked));
  if (+req.headers['content-length'] > SYNC_MAX * 1.5) return say(413, 'too much to sync (the limit is 1 MB)');
  let o;
  try { o = JSON.parse((await readBody(req)).toString()); } catch { return say(400, 'Not understood.'); }
  if (!o || typeof o !== 'object') return say(400, 'Not understood.');
  if (PASSWORD && !keyOk(String(o.key || ''))) { recordFailure(req); return say(401, 'log in first'); }
  const id = String(o.id || '');
  if (!/^[0-9a-f]{64}$/.test(id)) return say(400, 'Not understood.');
  const who = clientAddress(req), now = Date.now(), times = (syncTimes.get(who) || []).filter((t) => now - t < 600000);
  if (times.length >= 300) return say(429, 'that was a lot at once, try again in a few minutes');
  times.push(now); syncTimes.set(who, times);
  if (syncTimes.size > 5000) syncTimes.delete(syncTimes.keys().next().value);
  const have = syncRead(id);
  if (o.op === 'get') return say(200, have ? { ver: have.ver, data: have.data } : { ver: 0 });
  if (o.op === 'erase') {
    syncMemory.delete(id);
    if (SYNC_DIR) try { fs.unlinkSync(syncFile(id)); } catch {}
    return say(200, { ok: 1 });
  }
  if (o.op !== 'put' || typeof o.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(o.data)) return say(400, 'Not understood.');
  if (o.data.length > SYNC_MAX) return say(413, 'too much to sync (the limit is 1 MB)');
  if ((have ? have.ver : 0) !== (+o.ver || 0)) return say(200, { again: 1 });
  if (!have && !syncRoom()) return say(507, 'the server has no room for another one');
  const x = { ver: (have ? have.ver : 0) + 1, data: o.data };
  if (!SYNC_DIR) syncMemory.set(id, x);
  else try { fs.writeFileSync(syncFile(id) + '.new', JSON.stringify(x)); fs.renameSync(syncFile(id) + '.new', syncFile(id)); } catch (e) { console.log("Can't save sync: " + e.code); return say(500, "the server couldn't save it"); }
  say(200, { ver: x.ver });
}

/* ------------------------------------------------- "Does it work?" */
// How well sites work here, as people using this server say: one answer per browser for each
// site (the last one counts). Only the site's name and the answers' numbers are ever shown;
// who answered is kept as a hash, to count each browser once.
const SITES_FILE = SUGGEST_FILE ? path.join(path.dirname(SUGGEST_FILE), 'sites.json') : '';
const MAX_LISTED = 1500, MAX_VOTES = 400;
let siteVotes = {};
try { if (SITES_FILE) siteVotes = JSON.parse(fs.readFileSync(SITES_FILE, 'utf8')) || {}; } catch { siteVotes = {}; }
let sitesSaving = null;
function saveSites() {
  if (!SITES_FILE || sitesSaving) return;
  sitesSaving = setTimeout(() => { sitesSaving = null; fs.writeFile(SITES_FILE, JSON.stringify(siteVotes), () => {}); }, 2000);
  sitesSaving.unref?.();
}
const isSiteName = (h) => h.length <= 100 && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(h) && !/\.(local|internal|lan|home|test|localhost|arpa)$/.test(h) && !isBlockedHost(h);
function siteList(all) {
  const out = [];
  for (const [h, x] of Object.entries(siteVotes)) {
    if (x.own === 'hide' && !all) continue;
    const c = { y: 0, p: 0, n: 0 };
    for (const v of Object.values(x.v || {})) if (c[v] !== undefined) c[v]++;
    if (x.own || c.y + c.p + c.n) out.push({ h, ...c, t: x.t || 0, ...(x.own ? { own: x.own } : {}) });
  }
  return out;
}
const voteTimes = new Map();
function sitesAnswer(req, o) {
  const address = clientAddress(req);
  if (activeBlock('sp', address)) return { status: 403, text: BLOCKED_TEXT.sp };
  const may = checkKey(req, o.key, o.dev);
  if (may === 'locked') return { status: 429, text: lockedText(lockedMinutes(req)) };
  if (may !== 'ok') return { status: 401, text: 'Log in first.' };
  if (o.op === 'vote') {
    const h = cleanHost(o.host), s = String(o.state || '');
    if (!isSiteName(h) || !['y', 'p', 'n'].includes(s)) return { status: 400, text: "That isn't a site." };
    const now = Date.now(), times = (voteTimes.get(address) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (times.length >= 40) return { status: 429, text: 'That was a lot of answers. Try again in a few minutes.' };
    times.push(now); voteTimes.set(address, times);
    if (voteTimes.size > 5000) voteTimes.delete(voteTimes.keys().next().value);
    // At most 6 browsers of one address count, so one person can't fill the list.
    const net = crypto.createHash('sha256').update('site-vote:' + address).digest('hex').slice(0, 10);
    const who = net + crypto.createHash('sha256').update(String(o.dev || '').slice(0, 40)).digest('hex').slice(0, 6);
    const x = siteVotes[h] || (siteVotes[h] = { v: {}, t: 0 });
    const mine = Object.keys(x.v).filter((k) => k.startsWith(net));
    if (!(who in x.v) && mine.length >= 6) delete x.v[mine[0]];
    delete x.v[who]; x.v[who] = s; x.t = now;
    const ks = Object.keys(x.v); if (ks.length > MAX_VOTES) delete x.v[ks[0]];
    const hosts = Object.keys(siteVotes);
    if (hosts.length > MAX_LISTED) delete siteVotes[hosts.filter((k) => !siteVotes[k].own).sort((a, b) => siteVotes[a].t - siteVotes[b].t)[0]];
    saveSites();
  }
  return { status: 200, text: JSON.stringify({ list: siteList(false) }) };
}

// The same data, as JSON.
const STARTED = Date.now();
const userData = (u) => ({
  address: u.address, browser: browserName(u.agent), first: u.first, last: Math.max(u.last, u.here || 0), connections: u.connections, online: isOnline(u), idle: u.open > 0 && !isOnline(u),
  page: u.page || '', doing: u.doing || '', visits: u.visits || 0, ipNow: u.ipNow || '',
  clients: u.clients ? [...u.clients.values()].map((c) => ({ id: c.id, browser: browserName(c.agent), last: c.last })) : [],
  sites: [...u.sites.entries()].map(([host, x]) => ({ host, count: x.count, first: x.first, last: x.last })),
  tabs: u.tabs && Date.now() - u.tabs.t < 60000 ? u.tabs.list : [],
});
function adminData() {
  return {
    started: STARTED, now: Date.now(),
    suggestions: suggestions.map((x) => (x.app ? x : { ...x, app: appOfSuggestion(x.from, x.text) })),
    sites: siteList(true),
    users: [...usage.values()].map(userData),
    players: { msc: [...appUsage.msc.values()].map(userData), tag: [...appUsage.tag.values()].map(userData) },
    blocked,
    messages: messages.filter((m) => Date.now() - m.t < MSG_KEEP),
    limits,
    today: Object.fromEntries(BLOCK_APPS.map((a) => [a, Object.fromEntries(Object.keys(usageDays[a]).map((k) => { const d = dayOf(lastTz.get(k)); return [k, { day: d, minutes: Math.floor(((usageDays[a][k][d] || {}).ms || 0) / 60000) }]; }))])),
    // The last 8 days, for the reports: minutes and the top sites by minutes.
    usage: Object.fromEntries(BLOCK_APPS.map((a) => [a, Object.fromEntries(Object.entries(usageDays[a]).map(([k, days]) => [k, Object.fromEntries(Object.entries(days).map(([d, t]) => [d, {
      minutes: Math.round(t.ms / 60000), sites: Object.entries(t.sites || {}).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([h, ms]) => [h, Math.round(ms / 60000)]) }]))]))])),
    warns, warnMax, attempts, lockdown: Object.fromEntries(BLOCK_APPS.map((a) => [a, activeLockdown(a)]).filter((x) => x[1])),
    grants: [...grantState.entries()].map(([id, st]) => ({ id, address: st.address, until: st.untilMin * 60000, use: st.useMin, used: Math.round(st.usedMs / 60000), revoked: !!st.revoked, t: st.t })),
  };
}

/* "I'm open" from a game page: {app: 'msc' | 'tag', page, doing, first: true on its first one}. */
function noteHere(req, raw) {
  let o = {};
  try { o = JSON.parse(String(raw)); } catch { return { status: 400, text: 'Bad message.' }; }
  const map = o.app === 'sp' ? usage : appUsage[o.app];
  if (!map) return { status: 400, text: 'Unknown app.' };
  noteDevice(req, o.dev || o.id, o.app);
  if (activeBlock(o.app, clientAddress(req))) return { status: 403, text: blockedWhy(o.app, clientAddress(req)), blocked: true };
  // Simple Proxy users only count once they've logged in to this server.
  const may = o.app === 'sp' ? checkKey(req, o.key, o.dev || o.id) : 'ok';
  if (may !== 'ok') {
    if (may === 'ended') return { status: 401, text: 'Access ended.' };
    if (may === 'locked' && !o.waiting) return { status: 429, text: lockedText(lockedMinutes(req)) };
    // At the password screen: they can be let in from outside.
    if (!o.waiting) return { status: 401, text: 'Log in first.' };
    const w = userOf(req, map);
    w.here = Date.now(); w.page = String(o.page || '').slice(0, 40); w.doing = 'At the password screen (no password)';
    for (const [id, st] of grantState) {
      if (st.address !== w.address || st.revoked) continue;
      const key = grantKey(id, st.untilMin, st.useMin), g = grantOf(key);
      if (g && !g.ended) return { status: 200, text: JSON.stringify({ grant: key }) };
    }
    return { status: 401, text: 'Log in first.' };
  }
  const grant = o.app === 'sp' ? grantOf(o.key) : null;
  const u = userOf(req, map);
  u.ipNow = rawAddress(req);   // where they are right now (the label keeps the first address)
  // Messages this page has shown (the person pressed OK): the owner sees who read them.
  if (Array.isArray(o.seen)) for (const id of o.seen.slice(0, 10)) {
    const m = messages.find((x) => x.id === String(id));
    if (m && (m.seen = m.seen || []).length < 200 && !m.seen.includes(u.address)) { m.seen.push(u.address); saveMessages(); }
  }
  // A reply the person typed back to the owner (the Control chat shows it).
  if (typeof o.say === 'string' && o.say.trim()) {
    messages.push({ id: 'r' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex'), t: Date.now(), app: o.app, from: u.address, reply: true, text: o.say.trim().slice(0, 500), seen: [] });
    saveMessages();
  }
  // Sites or searches the owner turned off that they just tried (for the "tried" log).
  if (Array.isArray(o.tried)) for (const x of o.tried.slice(0, 10)) noteAttempt(o.app, u.address, x);
  const lim = limitOf(o.app, u.address);
  // Simple Proxy's open tabs (site and title only), for the owner's Control panel.
  const id0 = /^[a-z0-9]{8,32}$/.test(o.id || '') ? o.id : '';
  if (o.app === 'sp' && Array.isArray(o.tabs)) {
    const list = o.tabs.slice(0, 15).map((t) => ({ id: Math.round(+t.id) || 0, host: cleanHost(t.host).slice(0, 80), title: String(t.title || '').slice(0, 80), active: !!t.active, client: id0 }));
    const others = u.tabs && Date.now() - u.tabs.t < 60000 ? u.tabs.list.filter((t) => t.client !== id0) : [];
    u.tabs = { t: Date.now(), list: others.concat(list).slice(0, 30) };
  }
  noteTime(o.app, u.address, !/background/i.test(String(o.doing || '')), o.tz, o.app === 'sp' ? o.host : '');
  const held = heldText(o.app, u.address);
  if (held) return { status: 403, text: held, blocked: true };
  u.here = Date.now();
  if (o.first) u.visits = (u.visits || 0) + 1;
  u.page = String(o.page || '').slice(0, 40);
  u.doing = String(o.doing || '').slice(0, 80);
  const id = /^[a-z0-9]{8,32}$/.test(o.id || '') ? o.id : '', out = {};
  const msgs = messagesFor(o.app, u.address);
  if (msgs.length) out.msgs = msgs;
  if (lim) out.limits = lim;
  if (lim && lim.minutes) out.left = Math.max(0, Math.ceil((lim.minutes * 60000 - usageToday(o.app, u.address).ms) / 60000));
  const over = o.app === 'sp' ? sitesOver(lim, u.address) : [];
  if (over.length) out.over = over;
  out.you = u.address;
  if (grant) {
    let st = grant.st;
    if (!st) { st = { address: u.address, untilMin: grant.until / 60000, useMin: grant.useMin, usedMs: 0, t: Date.now() }; grantState.set(grant.id, st); }
    // Time in front counts (each open copy keeps its own clock, so a background tab doesn't reset it).
    const by = st.lastBy = st.lastBy || {}, cid = id0 || 'x', prev = by[cid];
    if (!/background/i.test(String(o.doing || '')) && prev) st.usedMs += Math.min(Date.now() - prev, 15000);
    by[cid] = Date.now();
    for (const k of Object.keys(by)) if (Date.now() - by[k] > 60000) delete by[k];
    saveGrants();
    const left = [grant.until ? (grant.until - Date.now()) / 60000 : Infinity, grant.useMin ? grant.useMin - st.usedMs / 60000 : Infinity];
    if (Math.min(...left) < Infinity) out.grantLeft = Math.max(0, Math.ceil(Math.min(...left)));
  }
  const kick = kicks.get(o.app + '|' + u.address);
  if (kick && Date.now() - kick < 5 * 60000) out.kick = kick;
  if (id0 && closeWanted.has(id0)) { out.close = closeWanted.get(id0); closeWanted.delete(id0); }
  const goKey = o.app + '|' + u.address, goTo = gotoWanted.get(goKey);
  if (goTo && Date.now() - goTo.t < 2 * 60000) { out.goto = goTo.url; gotoWanted.delete(goKey); }
  const upd = updateWanted.get(goKey);
  if (upd && Date.now() - upd < 2 * 60000) { out.update = true; updateWanted.delete(goKey); }
  if (id) {
    u.clients = u.clients || new Map();
    u.clients.delete(id);
    u.clients.set(id, { id, last: Date.now(), agent: String(req.headers['user-agent'] || '').slice(0, 300) });
    if (u.clients.size > 12) u.clients.delete(u.clients.keys().next().value);
    // The owner asked to help this browser: hand it the room (once).
    const want = o.app === 'sp' && helpWanted.get(id);
    if (want) { helpWanted.delete(id); if (Date.now() - want.t < HELP_ASK_MS) { out.help = want.room; out.mode = want.mode; } }
    if (!out.help && o.app === 'sp') { const wa = helpWantedAddr.get(u.address); if (wa && Date.now() - wa.t < HELP_ASK_MS) { helpWantedAddr.delete(u.address); out.help = wa.room; out.mode = wa.mode; } }
  }
  return { status: 200, text: Object.keys(out).length ? JSON.stringify(out) : 'ok' };
}
async function handleHere(req, res) {
  const cors = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' }); return res.end(); }
  if (req.method !== 'POST') return sendText(res, 405, 'Send it with POST.', undefined, cors);
  let body;
  try { body = await readBody(req); } catch { return sendText(res, 413, 'Too long.', undefined, cors); }
  const r = noteHere(req, body.toString('utf8').slice(0, 8000));
  sendText(res, r.status, r.text, undefined, cors);
}
// The same over a websocket that stays open, for networks that block ordinary requests.
let hereWs = null;
function hereSocket(req, socket, head) {
  if (!WS) return socket.destroy();
  hereWs = hereWs || new WS.WebSocketServer({ noServer: true, maxPayload: 8000 });
  hereWs.handleUpgrade(req, socket, head, (ws) => {
    ws.on('error', () => {});
    let n = 0;
    ws.on('message', (data) => { if (++n > 2000) return ws.close(); const r = noteHere(req, String(data)); try { ws.send(JSON.stringify(r)); } catch {} });
  });
}

async function handleAdmin(req, res) {
  const json = /[?&]format=json(&|$)/.test(req.url);
  // The tracker file opens from the computer, so it's another site as far as the browser is concerned.
  const nocache = { 'cache-control': 'no-store', ...(json ? { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization' } : {}) };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...nocache, 'access-control-allow-methods': 'GET' }); return res.end(); }
  if (!ADMIN_PASSWORD) return sendText(res, 503, 'The admin page is off. Set ADMIN_PASSWORD on the server to turn it on.', undefined, nocache);
  const locked = lockedMinutes(req);
  if (locked) return sendText(res, 429, lockedText(locked), undefined, nocache);
  const m = /^Basic\s+(.+)$/i.exec(req.headers.authorization || '');
  let given = '';
  if (m) { const d = Buffer.from(m[1], 'base64').toString(); given = d.slice(d.indexOf(':') + 1); }
  // The tracker file sends the password as a plain POST body: some computers' filters block
  // requests from a file that carry a login header (the browser has to ask permission first).
  let op = null;
  if (!m && json && req.method === 'POST') {
    given = (await readBody(req)).toString('utf8').slice(0, 2000);
    if (given.startsWith('{')) { try { op = JSON.parse(given); given = String(op.pw || ''); } catch { given = ''; } }
  }
  if (!given || !safeEqual(given, ADMIN_PASSWORD)) {
    if (given) recordFailure(req);
    res.writeHead(401, { ...(json ? {} : { 'www-authenticate': 'Basic realm="Simple Proxy admin", charset="UTF-8"' }), 'content-type': 'text/plain; charset=utf-8', ...nocache });
    return res.end('Enter the admin password (any user name).');
  }
  recordSuccess(req);
  if (op && op.op) adminOp(op);
  if (json) return sendText(res, 200, JSON.stringify(adminData()), 'application/json; charset=utf-8', nocache);
  sendText(res, 200, adminPage(), 'text/html; charset=utf-8', nocache);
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
  if (!EGRESS && (asking.getStore() || {}).way === 'vpn') { res.writeHead(502); return res.end('This server has no VPN gateway.'); }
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
    if (!HOP_HEADERS.has(k.toLowerCase()) && !HOST_HEADERS.test(k)) headers[k] = v;
  }
  headers.host = target.host;

  const lib = target.protocol === 'https:' ? require('https') : http;
  const upstream = lib.request({
    hostname: target.hostname.replace(/^\[|\]$/g, ''),
    port: target.port || (target.protocol === 'https:' ? 443 : 80),
    path: target.pathname + target.search,
    method: req.method,
    headers,
    agent: agentFor(target),
  }, (up) => {
    const out = {};
    for (const [k, v] of Object.entries(up.headers)) if (!HOP_HEADERS.has(k)) out[k] = v;
    res.writeHead(up.statusCode, out);
    up.pipe(res);
  });
  upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(upstream);
}

function handleConnect(req, clientSocket, head) {
  clientSocket.on('error', () => {});
  if (isBlocked('sp', req)) return refuse(clientSocket, 403, 'Blocked');
  const auth = checkProxyAuth(req);
  if (auth === 'locked') return clientSocket.end(PROXY_LOCKED);
  if (auth !== 'ok') return clientSocket.end(PROXY_AUTH_REQUIRED);

  const m = /^\[?([^\]]+?)\]?:(\d+)$/.exec(req.url);
  if (!m) return clientSocket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  const [, host, port] = m;
  if (isBlockedHost(host)) return clientSocket.end('HTTP/1.1 403 Forbidden\r\n\r\n');

  if (!EGRESS && (asking.getStore() || {}).way === 'vpn') return clientSocket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
  const go = (upstream) => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head && head.length) upstream.write(head);
    upstream.pipe(clientSocket);
    clientSocket.pipe(upstream);
  };
  const watch = (upstream) => {
    upstream.on('error', () => clientSocket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'));
    clientSocket.on('close', () => upstream.destroy());
    if (clientSocket.destroyed) upstream.destroy();
    return upstream;
  };
  if (EGRESS) egressTo(host, port).then((up) => go(watch(up)), () => clientSocket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'));
  else { const up = watch(net.connect(Number(port), host, () => go(up))); }
}

/* ------------------------------------------------------ wisp (libcurl.js) */

// The Wisp relay lets libcurl.html run curl in the browser. The browser does
// the HTTPS encryption itself, so this server only passes encrypted data along.
// It's optional: without `npm install`, everything else still works.
let wisp = null;
const socketUser = new WeakMap();   // relay connection -> user
const socketSession = new WeakMap(); // the same connection -> its browsing session
const gameSockets = new WeakSet();  // relay connections from a public game page
const watched = new WeakSet();      // relay connections whose traffic counts as activity

/* ------------------------------------------- public game pages (no password) */

// The game's own sites, and the multiplayer service it uses.
// Madalin Stunt Cars 2 (madalingames.com), Madalin Cars Multiplayer (its Netlify copy),
// and Photon, which both games use to play online.
const GAME_HOSTS = /(^|\.)(madalingames\.com|exitgames\.com|photonengine\.io|photonengine\.com)$|^madalin-cars-multiplayer\.netlify\.app$/i;
const gameHostOk = (h) => GAME_HOSTS.test(String(h || ''));
// The game's files, which the server downloads itself for speed.
const GAME_FILES_RE = process.env.GAME_FILES_TEST   // for testing against another address
  ? new RegExp('^' + process.env.GAME_FILES_TEST.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  : /^https:\/\/(www\.madalingames\.com\/wp-content\/uploads\/games\/webgl\/|madalin-cars-multiplayer\.netlify\.app\/)/i;

/** Is this page allowed to use the game doors? Only from the owner's address (or a file). */
function gameOriginOk(req) {
  if (!GAME_SITES.length) return false;
  const o = String(req.headers.origin || '').toLowerCase();
  // (or from this server's own copy of the page, at /msc)
  return (o === 'null' && GAME_FILES) || GAME_SITES.includes(o) || (!!req.headers.host && o === 'https://' + String(req.headers.host).toLowerCase());
}
// Free hosts allow little data a month (Render: 5 GB, then the server is suspended until the
// next month). Game downloads are the biggest use, so they stop at GAME_MONTHLY_GB (default 3,
// 0 = no limit) and the game page uses a public relay instead. Counted since the server started.
const GAME_MONTHLY_GB = Number(process.env.GAME_MONTHLY_GB === undefined ? 3 : process.env.GAME_MONTHLY_GB) || 0;
// GAMES=off: no game downloads here at all. Usual on Render, whose 5 GB are for browsing; GAMES=on allows them there too.
const GAMES_OFF = /^(off|false|0|no)$/i.test(process.env.GAMES || (process.env.RENDER ? 'off' : ''));
// The game's own sites leave such a server out when they look for one.
const gamePageAsks = (req) => GAMES_OFF && /^https:\/\/madalin/i.test(String(req.headers.origin || ''));
const gameUse = { month: new Date().toISOString().slice(0, 7), bytes: 0 };
function gameOverLimit() {
  const m = new Date().toISOString().slice(0, 7);
  if (m !== gameUse.month) { gameUse.month = m; gameUse.bytes = 0; }
  return GAMES_OFF || GAME_MONTHLY_GB > 0 && gameUse.bytes >= GAME_MONTHLY_GB * 1073741824;
}
const refuse = (socket, code, text) => socket.end(`HTTP/1.1 ${code} ${text}\r\nContent-Length: 0\r\n\r\n`);

function gameRelay(req, socket, head) {
  if (!wisp) return socket.destroy();
  if (!gameOriginOk(req)) return refuse(socket, 403, 'Forbidden');
  if (isBlocked('msc', req)) return refuse(socket, 403, 'Blocked');
  if (gameOverLimit()) return refuse(socket, 429, 'Monthly game limit reached');
  const u = userOf(req, appUsage.msc);
  track(u, socket);
  socketUser.set(socket, u);
  gameSockets.add(socket);
  wisp.routeRequest(req, socket, head);
}

// A relay that only reaches taggame.io (and the font and script sites its pages use), with no
// password. The engine launcher on this server uses it to show taggame.io inside a page.
const TAG_HOSTS = /(^|\.)(taggame\.io|fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|ajax\.googleapis\.com)$/i;
const tagHostOk = (h) => TAG_HOSTS.test(String(h || ''));
const tagSockets = new WeakSet();
const TAG_SITES = (process.env.TAG_SITES || 'https://pratheek3567.github.io,null').split(',').map((x) => x.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean);
function tagRelay(req, socket, head) {
  if (!wisp) return socket.destroy();
  // The launcher on this server's own address, and the joke proxy page (on the Tag-Game site,
  // or opened as a downloaded file). It can only reach taggame.io anyway (see TAG_HOSTS).
  const origin = String(req.headers.origin || '').toLowerCase();
  let same = false; try { same = new URL(origin).host === String(req.headers.host || ''); } catch { /* not ours */ }
  if (!same && !TAG_SITES.includes(origin)) return refuse(socket, 403, 'Forbidden');
  if (isBlocked('tag', req)) return refuse(socket, 403, 'Blocked');
  const u = userOf(req, appUsage.tag);
  track(u, socket);
  socketUser.set(socket, u);
  tagSockets.add(socket);
  wisp.routeRequest(req, socket, head);
}

// Streams one of the game's files: the page sends {url}; the answer is a text message with the
// status and headers, the file in binary messages, then {end:true}. The server does the HTTPS
// work, so a 40 MB file doesn't have to be decrypted inside the page.
let gameFileWs = null;
function gameFile(req, socket, head) {
  if (!WS) return socket.destroy();
  if (!gameOriginOk(req)) return refuse(socket, 403, 'Forbidden');
  if (isBlocked('msc', req)) return refuse(socket, 403, 'Blocked');
  // Compressed on the way (the files are sent unpacked, which is several times bigger).
  gameFileWs = gameFileWs || new WS.WebSocketServer({ noServer: true, maxPayload: 8192,
    perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 1 }, serverNoContextTakeover: true, clientNoContextTakeover: true } });
  gameFileWs.handleUpgrade(req, socket, head, (ws) => {
    let started = false;
    const say = (o) => { try { ws.send(JSON.stringify(o)); } catch { /* gone */ } };
    ws.on('error', () => {});
    ws.on('message', (data) => {
      if (started) return;
      started = true;
      let url, packed = false;
      try { const m = JSON.parse(String(data)); url = String(m.url); packed = !!m.packed; } catch { url = ''; }
      if (!GAME_FILES_RE.test(url)) { say({ error: 'Not a game file.' }); return ws.close(); }
      if (gameOverLimit()) { say({ error: 'Monthly game limit reached on this server.' }); return ws.close(); }
      getGameFile(url, 0, ws, say, packed, req.headers);
    });
  });
}

// Sends a file on the way it came. Only a real gzip file is called packed; anything else in a .gz goes out as it is.
function passOn(res, enc, url, ws, say) {
  const p = new URL(url).pathname.toLowerCase(), headers = {};
  for (const k of ['last-modified', 'etag', 'cache-control']) if (res.headers[k]) headers[k] = res.headers[k];
  headers['content-type'] = /\.wasm\.gz$/.test(p) ? 'application/wasm' : /\.js\.gz$/.test(p) ? 'application/javascript' : 'application/octet-stream';
  let first = true, finished = false, squeeze = false;
  const end = (o) => { if (finished) return; finished = true; say(o); ws.close(); };
  res.on('data', (chunk) => {
    if (ws.readyState !== 1) { res.destroy(); return; }
    if (first) {
      first = false;
      const gz = chunk[0] === 0x1f && chunk[1] === 0x8b;
      squeeze = !gz && /\.gz$/.test(p);             // came unpacked after all: smaller on the way, as for older pages
      if (!gz && !enc && res.headers['content-length']) headers['content-length'] = res.headers['content-length'];
      say({ status: 200, statusText: 'OK', headers, url, packed: gz ? 1 : 0 });
    }
    gameUse.bytes += chunk.length;
    ws.send(chunk, { compress: squeeze });
    // Don't read faster than the page takes it.
    if (ws.bufferedAmount > 8 * 1048576 && !res.isPaused()) {
      res.pause();
      const wait = setInterval(() => {
        if (ws.readyState !== 1) { clearInterval(wait); res.destroy(); }
        else if (ws.bufferedAmount < 2 * 1048576) { clearInterval(wait); res.resume(); }
      }, 25);
    }
  });
  res.on('end', () => end({ end: true }));
  const broke = () => end({ error: 'The download broke off.' });
  res.on('error', broke); res.on('aborted', broke);
}

function getGameFile(url, hops, ws, say, keepPacked, from) {
  const r = (url.startsWith('http:') ? http : require('https')).get(url, {
    agent: agentFor(url),
    headers: {
      // What your own browser says it is.
      ...(from && from['user-agent'] ? { 'user-agent': from['user-agent'] } : {}), 'accept-language': from && from['accept-language'] || 'en-US,en;q=0.9',
      // No extra compression on top: the game's files are already compressed.
      accept: '*/*', 'accept-encoding': keepPacked ? 'gzip' : 'identity', referer: url.replace(/[^/]*$/, ''),
    },
    timeout: 30000,
  }, (res) => {
    if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && hops < 3) {
      res.resume();
      const next = new URL(res.headers.location, url).href;
      if (!GAME_FILES_RE.test(next)) { say({ error: 'Redirected away from the game.' }); return ws.close(); }
      return getGameFile(next, hops + 1, ws, say, keepPacked, from);
    }
    // Send the file as the page would see it: decompressed, like a browser does.
    const enc = String(res.headers['content-encoding'] || '').toLowerCase();
    // The page can unpack a .gz itself: then it goes on as it is, smaller and without work here.
    if (keepPacked && res.statusCode === 200 && /\.(gz|bundle)$/i.test(new URL(url).pathname) && /^(|gzip|x-gzip)$/.test(enc)) return passOn(res, enc, url, ws, say);
    let body = res;
    if (enc === 'gzip' || enc === 'x-gzip') body = res.pipe(zlib.createGunzip());
    else if (enc === 'br') body = res.pipe(zlib.createBrotliDecompress());
    else if (enc === 'deflate') body = res.pipe(zlib.createInflate());
    // Unity's ".gz" files are themselves gzip files, which sites often send without saying so
    // (or compressed a second time). The game expects them unpacked, as a browser would give
    // them when the site says "Content-Encoding: gzip", so unpack any gzip that's left.
    const packed = /\.gz$/i.test(new URL(url).pathname);
    const headers = {};
    for (const k of ['content-type', 'last-modified', 'etag', 'cache-control']) if (res.headers[k]) headers[k] = res.headers[k];
    if (body === res && !packed && res.headers['content-length']) headers['content-length'] = res.headers['content-length'];
    if (packed) {
      const p = new URL(url).pathname.toLowerCase();
      headers['content-type'] = /\.wasm\.gz$/.test(p) ? 'application/wasm' : /\.js\.gz$/.test(p) ? 'application/javascript' : 'application/octet-stream';
    }
    say({ status: res.statusCode, statusText: res.statusMessage || '', headers, url });
    let finished = false;
    const send = (chunk) => {
      if (ws.readyState !== 1) { res.destroy(); return; }
      gameUse.bytes += chunk.length;
      ws.send(chunk);
      // Don't read faster than the page takes it.
      if (ws.bufferedAmount > 8 * 1048576 && !body.isPaused()) {
        body.pause();
        const wait = setInterval(() => {
          if (ws.readyState !== 1) { clearInterval(wait); res.destroy(); }
          else if (ws.bufferedAmount < 2 * 1048576) { clearInterval(wait); body.resume(); }
        }, 50);
      }
    };
    const finish = () => { if (finished) return; finished = true; say({ end: true }); ws.close(); };
    const broke = () => { if (finished) return; finished = true; say({ error: 'The download broke off.' }); ws.close(); };
    // Unpacks layer by layer, going by each layer's first bytes rather than by labels:
    // gzip (starts 1f 8b) is unpacked; for a .gz file whose outside isn't gzip, the outside is
    // brotli that the site added without saying so. Stops when what's left isn't packed.
    const stage = (depth, onData, onEnd) => {
      let next = null, first = true;
      return {
        write(chunk) {
          if (first) {
            first = false;
            const gz = chunk[0] === 0x1f && chunk[1] === 0x8b;
            // Already plain: the engine (\0asm), the game's data (UnityWebData), or text.
            const plain = (chunk[0] === 0 && chunk[1] === 0x61 && chunk[2] === 0x73 && chunk[3] === 0x6d) ||
              chunk.subarray(0, 12).toString('latin1') === 'UnityWebData' ||
              (chunk[0] >= 0x09 && chunk[0] <= 0x7e && chunk[0] !== 0x0b && chunk[0] !== 0x0c);
            // A hidden brotli layer is only guessed when the site labelled nothing.
            const hiddenBr = depth === 0 && body === res && !gz && !plain;
            if (packed && depth < 3 && (gz || hiddenBr)) {
              const z = gz ? zlib.createGunzip() : zlib.createBrotliDecompress();
              const inner = stage(depth + 1, onData, onEnd);
              z.on('data', (c) => inner.write(c)); z.on('end', () => inner.end()); z.on('error', broke);
              next = z;
            }
          }
          if (next) next.write(chunk); else onData(chunk);
        },
        end() { if (next) next.end(); else onEnd(); },
      };
    };
    const top = stage(0, send, finish);
    body.on('data', (chunk) => top.write(chunk));
    body.on('end', () => top.end());
    body.on('error', broke);
  });
  r.on('timeout', () => r.destroy(new Error('timeout')));
  r.on('error', (e) => { say({ error: "Couldn't get the file: " + e.message }); ws.close(); });
  ws.on('close', () => r.destroy());
}
try {
  wisp = require('@mercuryworkshop/wisp-js/server').server;
  Object.assign(wisp.options, {
    allow_private_ips: ALLOW_PRIVATE,
    allow_loopback_ips: ALLOW_PRIVATE,
    allow_udp_streams: false,
    stream_limit_total: 200,
    dns_method: (name) => name === GATEWAY ? Promise.resolve('1.1.1.1') : new Promise((ok, no) => dns.lookup(name, (e, address) => e ? no(e) : ok(address))),
  });
  require('@mercuryworkshop/wisp-js/server').logging.set_level(
    require('@mercuryworkshop/wisp-js/server').logging.WARN);
  // The relay's connections. The package's own drop what hasn't been passed on yet when a site closes the
  // connection right after its answer, so ends of files went missing: these pass on everything first.
  // A stream to GATEWAY is answered here, as a SOCKS5 server whose only way out is the gateway.
  class RelaySocket {
    constructor(hostname, port) { this.hostname = hostname; this.port = port; this.sock = null; this.list = []; this.over = false; this.wake = null; }
    async connect(ip) {
      if (this.hostname === GATEWAY) { this.exit = EGRESS && exitNow('vpn'); this.person = (asking.getStore() || {}).user; this.asked = Buffer.alloc(0); this.step = 0; return; }
      const to = ip || this.hostname;
      const x = EGRESS && exitNow(), straight = !x || !throughExit(this.hostname, x.way);
      const sock = !straight ? await egressTo(to, this.port, x, this.hostname) : await dial(to, this.port, this.hostname);
      sock.on('error', () => {});
      if (this.over) return sock.destroy();             // (closed in the meantime)
      this.sock = sock;
      sock.setNoDelay(true);
      this.pass(sock);
    }
    pass(sock) {
      const tell = () => { const w = this.wake; this.wake = null; if (w) w(); };
      const end = () => { this.over = true; tell(); };
      sock.on('data', (d) => { this.list.push(d); if (this.list.length >= 128) sock.pause(); tell(); });
      sock.on('end', end); sock.on('close', end);
      if (sock.destroyed) end();
    }
    /** The next piece, or null when the site is done and everything has been passed on. */
    async recv() {
      while (!this.list.length && !this.over) await new Promise((ok) => { this.wake = ok; });
      const d = this.list.shift();
      if (this.sock && this.list.length < 64 && this.sock.isPaused()) this.sock.resume();
      return d || null;
    }
    say(bytes, last) { this.list.push(Buffer.from(bytes)); if (last) this.over = true; const w = this.wake; this.wake = null; if (w) w(); }
    async hear(data) {
      this.asked = Buffer.concat([this.asked, data]);
      const b = this.asked;
      if (this.step === 0) {
        if (b.length < 2 || b.length < 2 + b[1]) return;
        this.asked = b.subarray(2 + b[1]); this.step = 1;
        const fine = b[0] === 5 && b.subarray(2, 2 + b[1]).includes(0);
        this.say([5, fine ? 0 : 255], !fine);
        return fine ? this.hear(Buffer.alloc(0)) : undefined;
      }
      if (this.step !== 1 || b.length < 5) return;
      const n = b[3] === 1 ? 4 : b[3] === 4 ? 16 : 1 + b[4], at = b.subarray(4, 4 + n);
      if (b.length < 6 + n) return;
      this.step = 2; this.asked = b.subarray(6 + n);
      const host = b[3] === 1 ? at.join('.') : b[3] === 4 ? at.toString('hex').match(/.{4}/g).join(':') : at.subarray(1).toString('latin1');
      const no = (why) => this.say([5, why, 0, 1, 0, 0, 0, 0, 0, 0], true);
      if (b[1] !== 1) return no(7);
      if (!this.exit) return no(2);                       // this server has no gateway: refused, not sent another way
      if (this.person) noteSite(this.person, host);
      let sock;
      try { sock = await egressTo(host, b.readUInt16BE(4 + n), this.exit); } catch (e) { return no(e.gateway ? 1 : e.code === 'ECONNREFUSED' ? 5 : 4); }
      if (this.over) return sock.destroy();
      sock.on('error', () => {});
      this.sock = sock; this.say([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
      this.pass(sock);
      const rest = this.asked; this.step = 3;
      if (rest.length) sock.write(rest);
    }
    async send(data) {
      if (this.asked && this.step < 2) { this.hear(Buffer.from(data)).catch(() => { this.over = true; }); return; }
      if (this.step === 2) { this.asked = Buffer.concat([this.asked, Buffer.from(data)]); return; }
      if (this.sock && this.sock.writable) await new Promise((ok) => this.sock.write(data, () => ok()));
    }
    async close() {
      this.over = true; this.list = [];
      if (this.sock) { this.sock.resume(); this.sock.end(); }
      if (this.wake) { this.wake(); this.wake = null; }
    }
    pause() {}
    resume() {}
  }
  // Note each site a relay user connects to.
  const create = wisp.ServerConnection.prototype.create_stream;
  wisp.ServerConnection.prototype.create_stream = function (id, type, hostname) {
    const sock = this.ws && this.ws.ws && this.ws.ws._socket;
    try { if (hostname !== GATEWAY) noteSite(socketUser.get(sock), hostname); } catch { /* not counted */ }
    // Traffic on a connection that stays open (an online game) also counts as being active.
    try {
      const w = this.ws.ws, u = socketUser.get(sock);
      if (u && w && !watched.has(w)) {
        watched.add(w);
        let tick = 0;
        w.on('message', () => { const n = Date.now(); if (n - tick > 20000) { tick = n; u.last = n; } });
      }
    } catch { /* not counted */ }
    this.TCPSocket = RelaySocket;
    const made = asking.run(socketSession.get(sock) || SERVER, () => create.apply(this, arguments));
    // The public game relay only goes to the game's own sites.
    if (tagSockets.has(sock) && !tagHostOk(hostname)) {
      this.close_stream(id, 0x48 /* host blocked */, true).catch(() => {});
    }
    if (gameSockets.has(sock) && !gameHostOk(hostname)) {
      console.log('game relay refused', String(hostname).slice(0, 100));
      this.close_stream(id, 0x48 /* host blocked */, true).catch(() => {});
    }
    return made;
  };
} catch { /* package not installed */ }

/* --------------------------------------------------------- Bare (version 3) */

// The other way to fetch pages (Settings, Technical): this server opens the sites itself and is asked
// with ordinary HTTPS requests instead of over one live connection. Unlike the relay it sees what it
// passes on. The address has a ticket in it, like the relay's: /bare/t/<ticket>/..., or, for the
// Ultraviolet and Scramjet pages, the key made from the password: /bare/<key>/...
let bare = null;
try {
  bare = require('@tomphttp/bare-server-node').createBareServer('/bare/', {
    blockLocal: !ALLOW_PRIVATE, logErrors: false, ...(EGRESS ? { httpAgent: egressHttp, httpsAgent: egressHttps } : {}),
    // Its own limit (10 per minute per address) is far too low: one page makes dozens of requests,
    // and behind Railway everyone shares one address. Only people with the password get here.
    connectionLimiter: { maxConnectionsPerIP: 100000, windowDuration: 60, blockDuration: 1 },
  });
} catch { /* package not installed */ }
const BARE_OWN = /^\/bare\/t\/[0-9a-f]{48}\/v3\//;
const BARE_RE = PASSWORD ? /^\/bare\/(?:t\/([0-9a-f]{48})|([0-9a-f]{64}))\// : /^\/bare\/(?:t\/([0-9a-f]{48})\/|([0-9a-f]{64})\/)?/;
// Checks the ticket or key, and blocks; returns an error text, or '' and rewrites the address for Bare.
function bareGate(req) {
  const m = BARE_RE.exec(req.url || '');
  if (!bare || !m) return 'Not found';
  if (isBlocked('sp', req)) return 'Blocked';
  if (PASSWORD && m[1]) { if (!validTicket(m[1])) return 'Old ticket'; }
  else if (PASSWORD) {
    if (lockedMinutes(req)) return 'Too many tries';
    if (!keyOk(m[2])) { recordFailure(req); return 'Wrong key'; }
  }
  req.own = BARE_OWN.test(req.url);        // Private mode's own (the Ultraviolet and Scramjet pages have a key instead)
  const u = userOf(req);
  u.last = Date.now();
  try { const to = req.headers['x-bare-url']; if (to) noteSite(u, new URL(String(to)).hostname); } catch { /* not counted */ }
  req.url = '/bare/' + req.url.slice(m[0].length);
  return '';
}

// Private mode's requests to https sites: HTTP/2 where the site has it, over one connection for each site that is
// kept open and shared. Everything else (other sites, other pages' requests) goes on through the package above.
const http2 = require('http2');
const h2Open = new Map(), h2Not = new Map(), H2_MOST = 200, H2_REST = 60000;
const H2_NO = /^(host|connection|keep-alive|transfer-encoding|content-length|upgrade|te|http2-settings|proxy-.*|x-bare-.*)$/;
function h2For(u) {
  const exit = EGRESS ? exitNow() : null, key = (exit ? exit.id + ' ' : '') + u.origin, had = h2Open.get(key);
  if (had) { h2Open.delete(key); h2Open.set(key, had); return had; }
  if ((h2Not.get(key) || 0) > Date.now()) return Promise.resolve(null);
  const drop = () => { if (h2Open.get(key) === work) h2Open.delete(key); };
  const work = (async () => {
    const host = u.hostname.replace(/^\[|\]$/g, ''), port = Number(u.port) || 443;
    const sock = await (EGRESS ? egressTo(host, port, exit) : straightTo(host, port));
    const safe = await new Promise((ok, no) => {
      const t = overTls(sock, { host, ALPNProtocols: ['h2', 'http/1.1'] }), late = setTimeout(() => t.destroy(new Error('too slow')), 10000);
      t.once('secureConnect', () => { clearTimeout(late); ok(t); }); t.once('error', (e) => { clearTimeout(late); sock.destroy(); no(e); });
    });
    if (safe.alpnProtocol !== 'h2') { safe.destroy(); if (h2Not.size > 2000) h2Not.clear(); h2Not.set(key, Date.now() + 600000); return null; }
    const x = http2.connect(u.origin, { createConnection: () => safe, settings: { enablePush: false, initialWindowSize: 1 << 20 } });
    x.on('error', drop); x.on('goaway', drop); x.on('close', drop);
    x.setTimeout(H2_REST, () => { drop(); x.close(); });
    // (Not waiting for the site's own settings: that takes as long as a whole request, and browsers don't either.)
    if (x.connecting) await new Promise((ok, no) => { x.once('connect', ok); x.once('error', no); x.once('close', () => no(new Error('closed'))); });
    x.setLocalWindowSize(4 << 20);
    return x;
  })();
  work.then((x) => { if (!x) drop(); }, drop);
  h2Open.set(key, work);
  if (h2Open.size > H2_MOST) { const old = h2Open.keys().next().value, x = h2Open.get(old); h2Open.delete(old); x.then((y) => y && y.close(), () => {}); }
  return work;
}
/** Goes behind an answer: when its connection is lost in the middle, Node can end it as if that was all. This says it wasn't. */
const wholeOf = (st) => new Transform({ transform(d, _, done) { done(null, d); }, flush(done) { done(st.rstCode ? new Error('cut off') : null); } });
/** What the page asked for: its address and its headers, in the order it gave them. */
function bareWants(req) {
  let all = req.headers['x-bare-headers'];
  if (!all) { all = ''; for (let i = 0, x; (x = req.headers['x-bare-headers-' + i]) !== undefined; i++) all += x.slice(1); }
  const u = new URL(String(req.headers['x-bare-url'])), headers = {}, given = JSON.parse(all);
  for (const k of Object.keys(given)) if (!H2_NO.test(k.toLowerCase()) && typeof given[k] === 'string') headers[k.toLowerCase()] = given[k];
  // The visitor's browser unpacks the answer, so it says which kinds it takes.
  headers['accept-encoding'] = req.headers['accept-encoding'] || 'gzip, deflate, br';
  return { u, headers };
}
function bareAnswer(req, res, status, text, list) {
  const out = { 'x-robots-tag': 'noindex', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*', 'access-control-max-age': '7200' }, all = {};
  for (const [k, v] of list) { if (k in all) all[k] = [].concat(all[k], v); else all[k] = v; }
  for (const k of ['content-encoding', 'content-length', 'last-modified']) if (k in all && !(k === 'content-length' && req.method === 'HEAD')) out[k] = [].concat(all[k])[0];
  out['x-bare-status'] = String(status); out['x-bare-status-text'] = text || '';
  const said = JSON.stringify(all).replace(/[^\x00-\xff]/g, '?');
  if (said.length <= 3072) out['x-bare-headers'] = said;
  else for (let i = 0; i * 3072 < said.length; i++) out['x-bare-headers-' + i] = ';' + said.slice(i * 3072, i * 3072 + 3072);
  res.writeHead(200, out);
}
/** Stands in for res until the site's status is known: then other() may answer instead (true), or all of it goes on to res. */
function heldBack(res, other) {
  const held = new PassThrough();
  held.headersSent = false;
  held.on('error', () => {});
  held.writeHead = (...head) => {
    held.headersSent = true;
    const on = (taken) => {
      if (taken || res.destroyed) return held.destroy();       // (which also stops the site's own answer)
      res.writeHead(...head); pipeline(held, res, () => {});
    };
    const said = other(head[head.length - 1] || {});
    if (said) said.then(on, () => res.destroy()); else on(false);
    return held;
  };
  res.on('close', () => held.destroy());
  return held;
}
async function bareAsk(req, res) {
  if (!req.own) return bare.routeRequest(req, res);
  let w;
  try { w = bareWants(req); } catch { return bare.routeRequest(req, res); }        // it says what's wrong with it
  if (w.headers['accept-language']) req.headers['accept-language'] = w.headers['accept-language'];
  const { u, headers } = w, plain = /^(GET|HEAD)$/.test(req.method);
  if (/^https?:$/.test(u.protocol) && adapterTakes(u)) {
    const stop = new AbortController(); res.on('close', () => stop.abort());
    try {
      const r = await adapterFetch(u.href, { method: req.method, ordered: headers, signal: stop.signal, body: plain ? null : await readBody(req) });
      bareAnswer(req, res, r.status, r.statusText, [...r.headers].filter(([k]) => k !== 'content-length' || !r.body));
      return r.body ? pipeline(Readable.fromWeb(r.body), res, () => {}) : res.end();
    } catch (e) {
      if (res.headersSent || res.destroyed) return res.destroy();
      return sendText(res, 500, JSON.stringify({ code: 'UNKNOWN', id: 'error.' + (e.code || 'Adapter'), message: e.message }), 'application/json', { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' });
    }
  }
  if (FALLBACK.size && plain && /^https?:$/.test(u.protocol)) {
    const to = res, who = asking.getStore(), stop = new AbortController();
    to.on('close', () => stop.abort());
    res = heldBack(to, (h) => {
      const status = +h['x-bare-status'];
      if (!FALLBACK.has(status)) return null;
      return asking.run(who, async () => {
        const r = await adapterInstead(u.href, status, /"cf-mitigated"/i.test(Object.keys(h).filter((k) => /^x-bare-headers/.test(k)).map((k) => String(h[k]).replace(/^;/, '')).join('')), { method: req.method, ordered: headers, signal: stop.signal });
        if (!r || to.destroyed) return !!r;
        bareAnswer(req, to, r.status, r.statusText, [...r.headers].filter(([k]) => k !== 'content-length' || !r.body));
        if (r.body) pipeline(Readable.fromWeb(r.body), to, () => {}); else to.end();
        return true;
      });
    });
  }
  if (u.protocol !== 'https:') return bare.routeRequest(req, res);
  for (let n = 0; ; n++) {
    let x = null;
    try { x = await h2For(u); } catch { /* the package says why */ }
    if (res.destroyed) return;
    if (!x || x.closed || x.destroyed) return bare.routeRequest(req, res);
    const came = await new Promise((ok) => {
      let st;
      try { st = x.request({ ':method': req.method, ':path': u.pathname + u.search, ':authority': u.host, ':scheme': 'https', ...headers, ...(req.headers['content-length'] && !plain ? { 'content-length': req.headers['content-length'] } : {}) }, { endStream: plain }); }
      catch { return ok('gone'); }
      const gone = () => st.close(http2.constants.NGHTTP2_CANCEL);
      res.on('close', gone);
      st.once('response', (h, _, raw) => {
        const list = [];
        for (let i = 0; i < raw.length; i += 2) if (raw[i][0] !== ':') list.push([raw[i], raw[i + 1]]);
        bareAnswer(req, res, h[':status'], '', list);
        pipeline(st, wholeOf(st), res, () => {});
        ok('');
      });
      st.once('error', () => { res.off('close', gone); ok(res.headersSent ? '' : 'gone'); });
      st.once('close', () => ok(res.headersSent ? '' : 'gone'));
      if (!plain) { req.pipe(st); }
    });
    if (!came || res.destroyed) return;
    // A connection that had just closed: once more on a new one, but never something that may have been done already.
    if (plain && n < 1) continue;
    if (plain) return bare.routeRequest(req, res);
    return sendText(res, 500, JSON.stringify({ code: 'CONNECTION_RESET', id: 'response', message: 'The request was forcibly closed.' }), 'application/json', { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' });
  }
}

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

  // Which page opened it: a browser doesn't say that here, so our script on the page adds it to the address.
  let from = '';
  const said = /[?&]__sp_from=([^&]*)$/.exec(target.search);
  if (said) {
    target.search = target.search.slice(0, said.index);
    try { const u = new URL(decodeURIComponent(said[1])); if (/^https?:$/.test(u.protocol)) from = u.origin; } catch { /* not an address */ }
  }

  const protocols = String(req.headers['sec-websocket-protocol'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  const headers = { origin: from || target.origin.replace(/^ws/, 'http') };
  if (req.headers['user-agent']) headers['user-agent'] = req.headers['user-agent'];
  if (req.headers['accept-language']) headers['accept-language'] = mainLanguage(req.headers['accept-language']);
  let asker = null; try { asker = from ? new URL(from) : null; } catch { /* unknown */ }
  const cookie = siteCookies(req.headers.cookie, target, cookieReach(req, target, asker));
  if (cookie) headers.cookie = cookie;

  const upstream = new WS.WebSocket(target.href, protocols, { headers, handshakeTimeout: 15000, agent: liveAgentFor(target), ...TLS_NOW });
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
      // Hosts on the way close a connection that has been quiet for a while. (Both sides answer a ping by themselves.)
      const alive = setInterval(() => { for (const x of [client, upstream]) if (x.readyState === 1) x.ping(); }, 25000);
      client.on('close', () => clearInterval(alive));
      upstream.on('close', () => clearInterval(alive));
      upstream.on('error', () => client.terminate());
      client.on('error', () => upstream.terminate());
    });
  });
}

/**
 * Upgrades: Full-mode WebSockets at /p/..., and the Wisp relay at
 * /wisp/t/<ticket>/ (or /wisp/ when there's no password).
 */
// The same over a WebSocket, for browsers where its ordinary requests don't come through.
// The first message is the password; after that, any message asks for the data again.
const adminWs = WS && new WS.WebSocketServer({ noServer: true, maxPayload: 4096 });
function adminSocket(req, socket, head) {
  if (!adminWs) return socket.destroy();
  adminWs.handleUpgrade(req, socket, head, (ws) => {
    let ok = false;
    const answer = (o) => { try { ws.send(JSON.stringify(o)); } catch {} };
    const timer = setTimeout(() => ws.close(), 15000);
    ws.on('error', () => {});
    ws.on('message', (data) => {
      if (ok) {
        const t = String(data);
        if (t.startsWith('{')) { try { adminOp(JSON.parse(t)); } catch { /* not an op */ } }
        return answer({ status: 200, data: adminData() });
      }
      clearTimeout(timer);
      if (!ADMIN_PASSWORD) { answer({ status: 503 }); return ws.close(); }
      const locked = lockedMinutes(req);
      if (locked) { answer({ status: 429, text: lockedText(locked) }); return ws.close(); }
      let given = String(data).slice(0, 2000), op = null;
      if (given.startsWith('{')) { try { op = JSON.parse(given); given = String(op.pw || ''); } catch { given = ''; } }
      if (!given || !safeEqual(given, ADMIN_PASSWORD)) { if (given) recordFailure(req); answer({ status: 401 }); return ws.close(); }
      recordSuccess(req);
      ok = true;
      if (op && op.op) adminOp(op);
      answer({ status: 200, data: adminData() });
    });
  });
}

function handleUpgrade(req, socket, head) {
  socket.on('error', () => {});
  if (req.url.startsWith(PREFIX)) return isBlocked('sp', req) ? refuse(socket, 403, 'Blocked') : proxyWebSocket(req, socket, head);
  if (req.url.split('?')[0] === '/wisp/admin/') return adminSocket(req, socket, head);
  if (req.url.split('?')[0] === '/wisp/suggest/') return suggestSocket(req, socket, head);
  if (req.url.split('?')[0] === '/wisp/here/') return hereSocket(req, socket, head);
  if (req.url.split('?')[0] === '/wisp/help/') return helpSocket(req, socket, head);
  if (req.url.split('?')[0] === '/wisp/game/') return gameRelay(req, socket, head);
  if (req.url.split('?')[0] === '/wisp/gamefile/') return gameFile(req, socket, head);
  if (req.url.split('?')[0] === '/wisp/tag/') return tagRelay(req, socket, head);
  if (req.url.startsWith('/bare/')) { const why = bareGate(req); if (why) return refuse(socket, 403, why); return bare.routeUpgrade(req, socket, head); }
  // /wisp/t/<ticket>/ is preferred. /wisp/<key>/ (the key made from the
  // password) also works, for browsers where the file can't ask for a ticket.
  const m = /^\/wisp\/(?:t\/([0-9a-f]{48})\/|([0-9a-f]{64})\/)?$/.exec(req.url.split('?')[0]);
  if (!wisp || !m) return refuse(socket, 404, 'Not found');
  if (isBlocked('sp', req)) return refuse(socket, 403, 'Blocked');
  if (PASSWORD) {
    let ok = false;
    if (m[1]) ok = validTicket(m[1]);
    else if (m[2]) {
      if (lockedMinutes(req)) return socket.end('HTTP/1.1 429 Too Many Requests\r\nContent-Length: 0\r\n\r\n');
      ok = keyOk(m[2]);
      if (ok) recordSuccess(req); else recordFailure(req);
    }
    if (!ok) return socket.end('HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n');
  }
  const u = userOf(req);
  track(u, socket);
  socketUser.set(socket, u);
  socketSession.set(socket, { ...asking.getStore(), user: u });
  wisp.routeRequest(req, socket, head);
}

/* ------------------------------------------------------------------ start */

// Requests to Bare carry the site's cookies in a header, which can be long.
const server = http.createServer({ maxHeaderSize: 65536 }, (req, res) => {
  asking.run(sessionOf(req), handleRequest, req, res).catch((err) => {
    if (err.name === 'AbortError' && res.destroyed) return;                 // (whoever asked has gone)
    console.error(err);
    if (!res.headersSent) errorPage(res, 500, err.message);
    else res.destroy();
  });
});
for (const [what, handle] of [['connect', handleConnect], ['upgrade', handleUpgrade]]) server.on(what, (req, socket, head) => asking.run(sessionOf(req), handle, req, socket, head));
server.on('clientError', (err, socket) => socket.destroy());

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`Simple Proxy is running.`);
  console.log(`  Web proxy:     http://${shown}:${PORT}`);
  console.log(`  Forward proxy: ${shown}:${PORT}  (use as your HTTP and HTTPS proxy)`);
  if (EGRESS) {
    console.log('  Fixed exit: ' + EGRESS.kind + ' proxy at ' + EGRESS.host + ':' + EGRESS.port);
    if (EGRESS_HOSTS.length) console.log('  Fixed exit: only for ' + EGRESS_HOSTS.join(', '));
    egressTo('1.1.1.1', 443, asking.run({ s: 'server', way: 'vpn' }, exitNow)).then((k) => { k.destroy(); console.log('  Fixed exit: it answers'); }, (e) => console.log('  Fixed exit: NOT WORKING, ' + (EGRESS_HOSTS.length ? 'those ' : '') + 'sites can\'t be opened: ' + e.message));
  }
  console.log(wisp ? '  Private-mode relay: on (/wisp/)' : '  Private-mode relay: off (run "npm install" to turn it on)');
  console.log(WS ? '  WebSockets in Full mode: on' : '  WebSockets in Full mode: off (run "npm install" to turn them on)');
  console.log('  Encrypted DNS: ' + DNS_WAY);
  if (SIX_ON) trySix().then(() => { if (!sixWorks) console.log('  IPv6: not here, IPv4 only'); }); else console.log('  IPv6: off');
  console.log(PASSWORD ? '  Password protection is ON.' : '  No password set. Set PROXY_PASSWORD before putting this online.');
  stayAwake();
});

// Free Render servers sleep after 15 minutes without a visit, and the first page after
// that waits up to a minute. GitHub's scheduled visits come about once an hour, so the
// server also visits its own public address every 10 minutes. Render sets
// RENDER_EXTERNAL_URL; KEEP_AWAKE_URL sets another address; KEEP_AWAKE=off turns it off.
function stayAwake() {
  const base = process.env.KEEP_AWAKE_URL || process.env.RENDER_EXTERNAL_URL;
  if (!base || /^(off|false|0)$/i.test(process.env.KEEP_AWAKE || '')) return;
  const url = base.replace(/\/+$/, '') + '/__proxy/health';
  const visit = () => {
    const req = (url.startsWith('http:') ? http : require('https')).get(url, { timeout: 30000 }, (res) => res.resume());
    req.on('timeout', () => req.destroy());
    req.on('error', () => {});
  };
  setInterval(visit, 10 * 60 * 1000).unref();
  console.log('  Staying awake: visits ' + url + ' every 10 minutes.');
}
