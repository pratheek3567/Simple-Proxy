/* How pages in Scramjet and Ultraviolet reach the internet: through the relay, with the same two
   engines as Private mode (Settings, Technical, Transport), or through the server's Bare. bare-mux,
   which both of them use, loads this file into its worker. If a site refuses the engine that was
   picked, the other one is tried. */

let relay = '';
const loading = {}, worksWith = new Map();          // site -> the engine that worked there
const BROWSER_HEADERS = {
  'User-Agent': navigator.userAgent,
  'Accept-Language': (navigator.languages || [navigator.language]).join(',') + ';q=0.9',
};

const make = {}, core = netCore({ make, say() {}, link() {}, cookie() {} });     // Scramjet and Ultraviolet keep cookies themselves
const to = () => ({ route: relay, url: relay, keep: true, ua: BROWSER_HEADERS['User-Agent'], lang: BROWSER_HEADERS['Accept-Language'] });

async function get(name) {
  const r = await fetch('/x/' + name);
  if (!r.ok) throw new Error("the transport didn't load (" + name + ': ' + r.status + ')');
  return r;
}
function start(eng) {
  if (loading[eng]) return loading[eng];
  loading[eng] = (async () => {
    const wasm = get(eng === 'epoxy' ? 'epoxy/epoxy.wasm' : 'openssl/libcurl.wasm').then((r) => r.arrayBuffer());
    if (eng === 'epoxy') {
      const m = await import('/x/epoxy/epoxy.js');
      make.epoxy = () => ({ init: m.default, EpoxyClient: m.EpoxyClient, EpoxyClientOptions: m.EpoxyClientOptions });
    } else {
      const code = await (await get('openssl/libcurl.js')).text();
      make.openssl = () => (0, eval)(code + '\n;libcurl');
    }
    await core.start(eng, new Uint8Array(await wasm));
  })();
  loading[eng].catch(() => { delete loading[eng]; });
  return loading[eng];
}

/* app:start (copied from src/app.html by tools/build.js) */
  function withHeaders() {
    var out = {}, names = {};
    for (var i = 0; i < arguments.length; i++) {
      var h = arguments[i] || {};
      Object.keys(h).forEach(function (k) {
        var l = k.toLowerCase();
        if (names[l]) delete out[names[l]];
        names[l] = k; out[k] = h[k];
      });
    }
    return out;
  }
  function joinBytes(parts, size) {
    if (parts.length === 1 && parts[0].byteOffset === 0 && parts[0].byteLength === parts[0].buffer.byteLength) return parts[0];
    var out = new Uint8Array(size), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.byteLength; });
    return out;
  }
  function neverSent(msg) { return /not sent|\bConnect\b|Bare server: (busy|refused \(4)|InvalidDnsName|InvalidHeader|InvalidUri|error code (5|6|7|35|51|53|54|58|59|60|77|83|91)\b/.test(msg); }
  function netCore(env) {
    var libs = {}, starting = {}, links = {}, old = [];
    function say(x) { if (env.debug) env.say(x); }
    function lives(c) { return !!(c && (c.connected || c.connecting)); }
    function all() { return Object.keys(links).map(function (k) { return links[k]; }).concat(old); }
    function unpack(b64) {
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old for Private mode. Update it, or use Full mode');
      var b = atob(b64), a = new Uint8Array(b.length);
      for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
      return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().then(function (x) { return new Uint8Array(x); });
    }
    // data: the engine's WebAssembly, as bytes or gzipped and in base64.
    function start(name, data) {
      if (starting[name]) return starting[name];
      var p = starting[name] = Promise.resolve().then(function () { return typeof data === 'string' ? unpack(data) : data; }).then(function (bytes) {
        var lib = env.make[name]();
        lib.onsocket = function (ws) { watch(name, ws); };
        return Promise.resolve(name === 'epoxy' ? lib.init({ module_or_path: bytes }) : lib.load_wasm(bytes)).then(function () { libs[name] = lib; });
      });
      p.catch(function () { if (starting[name] === p) delete starting[name]; });
      return p;
    }

    // A link is one engine's connection to one relay. It stays with the address it was made with (a
    // ticket can be in it) for as long as it lives. After that a new one is made, with the newest address.
    function linkFor(eng, to) {
      var key = eng + ' ' + to.route, l = links[key];
      if (!libs[eng]) throw new Error('not sent: the engine has not started');
      if (l && (l.ua !== to.ua || (l.conn ? !lives(l.conn) : l.url !== to.url))) { retire(l); l = null; }
      if (l) return l;
      l = { eng: eng, key: key, url: to.url, ua: to.ua, lang: to.lang, keep: !!to.keep, conn: null, busy: 0, socks: 0, last: Date.now() };
      if (eng === 'epoxy') {
        var o = new libs.epoxy.EpoxyClientOptions();
        o.user_agent = to.ua; o.wisp_v2 = false; o.udp_extension_required = false;
        l.client = new libs.epoxy.EpoxyClient(to.url, o);
      } else {
        libs.openssl.set_websocket(to.url);
        l.client = new libs.openssl.HTTPSession({ enable_cookies: false });
        limit(l);
        // curl has one connection for each address, whoever uses it.
        all().forEach(function (x) { if (x.eng === eng && x.url === l.url && lives(x.conn)) l.conn = x.conn; });
      }
      links[key] = l;
      if (l.conn) env.link(l);
      return l;
    }
    // An engine opens its connection to the relay.
    function watch(eng, ws) {
      var c = { ws: ws, connected: false, connecting: true, lastRx: Date.now(), told: 0, ms: 0 }, born = Date.now();
      var mine = all().filter(function (l) { return l.eng === eng && !lives(l.conn) && new URL(l.url).href === ws.url; });
      if (eng === 'epoxy') mine = mine.slice(0, 1);
      mine.forEach(function (l) { l.conn = c; });
      function tell() { c.told = Date.now(); mine.forEach(function (l) { if (links[l.key] === l && l.conn === c) env.link(l); }); }
      // A relay that doesn't answer would be waited for without end.
      var limit = setTimeout(function () { try { ws.close(); } catch (x) {} }, 20000);
      ws.addEventListener('open', function () { clearTimeout(limit); c.connected = true; c.connecting = false; c.lastRx = Date.now(); c.ms = c.lastRx - born || 1; tell(); });
      ws.addEventListener('message', function () { c.lastRx = Date.now(); if (c.lastRx - c.told > 1000) tell(); });
      // (one that never opened: Epoxy heard so from the error before this, and is no longer there to be called)
      ws.addEventListener('close', function () { clearTimeout(limit); if (c.connecting && eng === 'epoxy') ws.onclose = null; c.connected = c.connecting = false; tell(); });
      tell();
    }
    // New requests don't use it any more; it ends when what is on it has finished.
    function retire(l) {
      if (links[l.key] === l) { delete links[l.key]; env.link(l, true); }
      if (old.indexOf(l) < 0) old.push(l);
      if (!l.busy && !l.socks) end(l);
    }
    function end(l) {
      old = old.filter(function (x) { return x !== l; });
      var c = l.conn;
      if (c && !all().some(function (x) { return x.conn === c; })) {
        if (l.eng === 'epoxy') ['open', 'message', 'error', 'close'].forEach(function (k) { c.ws['on' + k] = null; });       // it isn't there to hear about it any more
        try { c.ws.close(); } catch (e) {}
      }
      try { if (l.eng === 'epoxy') l.client.free(); else l.client.close(); } catch (e) {}
    }
    function hold(l, what) {
      var over = false;
      l[what]++;
      return function () {
        if (over) return;
        over = true; l[what]--; l.last = Date.now();
        setTimeout(function () { if (!l.busy && !l.socks && old.indexOf(l) >= 0) end(l); }, 1000);
      };
    }
    function fresh() { Object.keys(links).forEach(function (k) { retire(links[k]); }); }
    // Networks and sleeping computers can cut a quiet connection without telling either end. What still
    // waits on it fails now; one with live sockets on it is only left alone, in case it does work.
    function kick(eng, route) {
      var l = links[eng + ' ' + route], c = l && l.conn;
      if (!l) return;
      if (eng === 'openssl') delete libs.openssl.wisp.wisp_connections[l.url];
      retire(l);
      if (c && !l.socks) try { c.ws.close(); } catch (e) {}
    }

    // Only Bare servers from now on: every connection to a relay ends, with all that is on it.
    function hang() { all().forEach(function (l) { var c = l.conn; retire(l); if (c && old.indexOf(l) >= 0) try { c.ws.close(); } catch (e) {} }); }

    // One request: no redirects, no cookies of its own. The caller says when it's done with the answer.
    async function ask(eng, to, url, p) {
      if (eng === 'bare') { var b = await askBare(to, url, p); b.done = function () {}; return b; }
      var l = linkFor(eng, to), done = hold(l, 'busy');
      try { var r = await (eng === 'epoxy' ? askEpoxy(l, url, p) : askCurl(l, url, p)); }
      catch (e) { done(); throw e; }
      r.done = done;
      return r;
    }
    // Through a Bare server (version 3 of its protocol): each request is an ordinary HTTPS request to it, and
    // it opens the site itself. So unlike a relay it can read what is sent and what comes back.
    async function askBare(to, url, p) {
      var h = {}, send = new Headers(), whole, r, x, st, k = 0, list = [], LONG = 3072;
      // (letters outside Latin-1 go as UTF-8, as curl sends them)
      Object.keys(p.headers || {}).forEach(function (n) { h[n] = /^[\x00-\xff]*$/.test(p.headers[n]) ? String(p.headers[n]) : unescape(encodeURIComponent(p.headers[n])); });
      whole = JSON.stringify(withHeaders({ Host: new URL(url).host }, h));
      if (whole.length + url.length > (to.own ? 60000 : 14000)) throw new Error('not sent: too long for a Bare server');
      send.set('X-Bare-URL', url);
      if (whole.length <= LONG) send.set('X-Bare-Headers', whole);
      else for (; k * LONG < whole.length; k++) send.set('X-Bare-Headers-' + k, ';' + whole.slice(k * LONG, k * LONG + LONG));
      // (or what is sent would go out in chunks, which some sites refuse)
      if (p.body || /^(POST|PUT|PATCH)$/.test(p.method)) send.set('X-Bare-Forward-Headers', 'content-length');
      try { r = await fetch(to.url + 'v3/', { method: p.method, headers: send, body: p.body || undefined, signal: p.signal, mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }); }
      catch (e) { if (p.signal && p.signal.aborted) throw e; throw new Error('Bare server: not reached (' + (e && e.message || e) + ')'); }
      st = +r.headers.get('x-bare-status');
      if (!st) {
        x = {}; try { whole = await r.text(); x = JSON.parse(whole); } catch (e) {}
        k = String(x && x.code || '');
        if (r.status === 429 || /LIMIT/.test(k)) throw new Error('Bare server: busy ' + (+r.headers.get('retry-after') || 0));
        if (/HOST_NOT_FOUND/.test(k)) throw new Error('Bare server: InvalidDnsName');
        if (/CONNECTION_(REFUSED|TIMEOUT)/.test(k)) throw new Error('Bare server: Connect ' + k);
        if (/CONNECTION_RESET/.test(k)) throw new Error('Bare server: IncompleteMessage ' + k);
        if (k) throw new Error('Bare server: ' + k + ' ' + String(x.message || '').slice(0, 200));
        throw new Error('Bare server: refused (' + r.status + (whole && whole.length < 100 ? ' ' + whole : '') + ')');
      }
      whole = r.headers.get('x-bare-headers') || '';
      if (!whole) for (k = 0; (x = r.headers.get('x-bare-headers-' + k)) !== null; k++) whole += x.slice(1);
      x = JSON.parse(whole || '{}');
      Object.keys(x).forEach(function (n) { [].concat(x[n]).forEach(function (v) { list.push([n, String(v)]); }); });
      return { status: st, statusText: r.headers.get('x-bare-status-text') || '', headers: list, body: p.method === 'HEAD' || [101, 204, 205, 304].indexOf(st) >= 0 ? null : r.body };
    }
    // Is a relay that has been silent still there? It's asked for a name that can't exist: whatever it says
    // to that is a sign of life.
    function probe(eng, route, ms) {
      var l = links[eng + ' ' + route], from = Date.now();
      if (!l) return Promise.resolve(false);
      if (l.conn && l.conn.connected) ask(eng, { route: route, url: l.url, ua: l.ua, lang: l.lang }, 'http://check.invalid/', { method: 'GET', headers: {} }).then(function (r) { if (r.body) r.body.cancel().catch(function () {}); r.done(); }, function () {});
      return new Promise(function (ok) {
        var x = setInterval(function () {
          var c = l.conn, yes = !!c && c.connected && c.lastRx > from;
          if (!yes && Date.now() - from < ms && !(c && !lives(c))) return;
          clearInterval(x); ok(yes);
        }, 100);
      });
    }
    // How much curl may do at once: { active, idle: connections kept for later, host: for one site }. Epoxy has no such settings.
    var most = null;
    function limits(o) {
      most = o;
      all().forEach(function (l) { if (l.eng === 'openssl') limit(l); });
    }
    function limit(l) { if (most) l.client.set_connections(Math.max(1, most.active), Math.max(0, most.idle), most.host || 6); }
    // Relays that haven't been used for a while are let go. (keep: the one that is always used)
    setInterval(function () {
      Object.keys(links).forEach(function (k) { var l = links[k]; if (!l.keep && !l.busy && !l.socks && Date.now() - l.last > 180000) retire(l); });
    }, 30000);

    async function askEpoxy(l, url, p) {
      var r, list = [], done, over = p.signal ? new Promise(function (ok) { done = ok; p.signal.addEventListener('abort', ok, { once: true }); }) : undefined;
      try { r = await l.client.fetch(url, { method: p.method, headers: p.headers, body: p.body || undefined, redirect: 'manual', stop: over }); }
      finally { if (done) { p.signal.removeEventListener('abort', done); done(); } }
      var raw = r.rawHeaders || {};
      Object.keys(raw).forEach(function (k) { [].concat(raw[k]).forEach(function (v) { list.push([k, v]); }); });
      if (p.signal && p.signal.aborted && r.body) try { r.body.cancel(); } catch (e) {}
      return { status: r.status, statusText: r.statusText, headers: list, body: r.body };
    }
    // Sites whose HTTP/2 breaks off are asked with HTTP/1.1, like browsers do: once more, and first from then on.
    var plainHttp = {}, H2_BROKE = /error code (16|92)\b/;
    async function askCurl(l, url, p) {
      var host = new URL(url).host;
      try { return await curlOnce(l, url, p, !!plainHttp[host]); }
      catch (e) {
        if (plainHttp[host] || !/^https:/i.test(url) || !/^(GET|HEAD)$/.test(p.method) || (p.signal && p.signal.aborted) || !H2_BROKE.test(String(e && e.message || e))) throw e;
        var r = await curlOnce(l, url, p, true);
        plainHttp[host] = true;
        return r;
      }
    }
    async function curlOnce(l, url, p, plain) {
      var o = { method: p.method, headers: p.headers, redirect: 'manual', credentials: 'omit' }, list = [];
      if (p.body) o.body = p.body; else if (/^(POST|PUT|PATCH)$/.test(p.method)) o.headers = withHeaders(o.headers, { 'Content-Length': '0' });
      if (p.signal) o.signal = p.signal;
      if (p.proxy) o.proxy = p.proxy;
      if (plain || /^http:/i.test(url)) o._libcurl_http_version = 1.1;      // or it asks to move to HTTP/2, which some servers refuse
      // curl here fails requests for only the headers ("partial file"): one byte is asked for
      // instead, and the answer says what the whole file's would.
      var head = p.method === 'HEAD', total = null;
      if (head) { o.method = 'GET'; o.headers = withHeaders(o.headers, { Range: 'bytes=0-0' }); }
      var bytes = await libs.openssl.HTTPSession.create_options(o);
      var r = await l.client.request_async(url, o, bytes);
      if (!head) return { status: r.status, statusText: r.statusText, headers: r.raw_headers, body: r.body };
      if (r.body) try { r.body.cancel(); } catch (e) {}
      if (r.status !== 206 && r.status !== 416) return { status: r.status, statusText: r.statusText, headers: r.raw_headers, body: null };
      r.raw_headers.forEach(function (x) {
        if (/^content-range$/i.test(x[0])) total = /\/(\d+)\s*$/.exec(x[1]); else if (!/^content-length$/i.test(x[0])) list.push(x);
      });
      if (total) list.push(['content-length', total[1]]);
      return { status: 200, statusText: 'OK', headers: list, body: null };
    }

    // A live socket (WebSocket) of a site: send, close, and onopen, onmessage, onerror, onclose.
    function socket(eng, to, url, protocols, headers, proxy) {
      var l = linkFor(eng, to), done = hold(l, 'socks'), s = { protocol: '' };
      function over(ev) { if (!done) return; done(); done = null; if (s.onclose) s.onclose(ev); }
      if (eng === 'epoxy' || !(proxy && /^ws:/i.test(url))) return ownSocket(eng, l, s, over, url, protocols, headers, proxy);
      libs.openssl.set_websocket(l.url);
      var o = { headers: withHeaders({ 'User-Agent': l.ua }, headers) };
      if (proxy) o.proxy = proxy;
      var ws;
      try { ws = new libs.openssl.WebSocket(url, protocols.length ? protocols : null, o); } catch (e) { done(); throw e; }
      ws.binaryType = 'arraybuffer';
      ws.onopen = function () {
        s.protocol = ws.protocol;
        ws.answer.forEach(function (x) { if (/^set-cookie$/i.test(x[0])) env.cookie(url.replace(/^ws/i, 'http'), x[1]); });
        if (s.onopen) s.onopen();
      };
      ws.onmessage = function (ev) { if (s.onmessage) s.onmessage({ data: ev.data }); };
      ws.onerror = function () { if (s.onerror) s.onerror(); over({ code: 1006, reason: '' }); };   // curl says nothing more after an error
      ws.onclose = function (ev) { over({ code: ev.code || 1000, reason: ev.reason || '' }); };
      s.send = function (x) { ws.send(x); };
      s.close = function (code, reason) { ws.close(code, reason); };
      return s;
    }
    // One connection of curl's, as the streams Epoxy gives.
    function curlPipe(l, u, port, proxy) {
      return new Promise(function (yes, no) {
        libs.openssl.set_websocket(l.url);
        var o = { plain: u.protocol === 'ws:' }, c, out = [], ended = false, inn, timer = 0;
        if (proxy) o.proxy = proxy;
        var read = new ReadableStream({ start: function (x) { inn = x; }, cancel: function () { stop(); } });
        function over(e) {
          if (ended) return;
          ended = true; clearTimeout(timer);
          var why = new Error('the connection ended' + (e ? ' (' + e + ')' : ''));
          no(why); try { if (e) inn.error(why); else inn.close(); } catch (x) {}
          out.splice(0).forEach(function (x) { x.no(why); });
        }
        function stop() { over(); try { c.close(); } catch (e) {} }
        // In pieces of one TLS record, which go whole or not at all; when the relay is slower they wait here.
        function push() {
          timer = 0;
          while (out.length && !ended) {
            var x = out[0], r = c.send(x.data.subarray(x.at, x.at + 16384));
            if (r === 81) { timer = setTimeout(push, 10); return; }
            if (r) { over(r); return; }
            x.at += 16384;
            if (x.at >= x.data.length) { out.shift(); x.yes(); }
          }
        }
        c = new libs.openssl.TLSSocket(u.hostname, port, o);
        c.onmessage = function (b) { if (!ended) inn.enqueue(b); };
        c.onerror = function (e) { over(e || 1); };
        c.onclose = function () { over(); };
        c.onopen = function () {
          yes({ read: read, write: { getWriter: function () { return {
            write: function (b) { return new Promise(function (y, n) { if (ended) { n(new Error('the connection ended')); return; } out.push({ data: b, at: 0, yes: y, no: n }); if (!timer) push(); }); },
            close: function () { return new Promise(function (y) { (function wait(n) { if (out.length && !ended && n) setTimeout(wait, 20, n - 1); else { stop(); y(); } })(50); }); }
          }; } } });
        };
      });
    }
    // WebSockets over one of the engine's encrypted connections. Both engines have WebSockets of their own, but
    // Epoxy's put the whole address where servers expect only the path and leave out the port, which many game
    // servers refuse, and curl's don't answer pings or say why a connection was closed.
    function ownSocket(eng, l, s, shut, url, protocols, headers, proxy) {
      var u = new URL(url), over = false, opened = false, asked = false, reader = null, writer = null;
      var answer = [], hd = new Uint8Array(14), hn = 0, frame = null, msg = null;
      function end(ok, code, reason) {
        if (over) return;
        over = true;
        if (reader) reader.cancel().catch(function () {});
        if (writer) writer.close().catch(function () {});
        if (!ok && opened && s.onerror) s.onerror();
        shut({ code: ok ? code || 1005 : 1006, reason: reason || '' });
      }
      function broken(e) { if (!over) say('websocket ' + url.slice(0, 120) + ': ' + (e && e.message || e)); end(asked, 1000); }
      // One frame: what it is, how long, a random mask, and the masked bytes.
      function put(op, data) {
        var n = data.length, h = n < 126 ? 2 : n < 65536 ? 4 : 10, f = new Uint8Array(h + 4 + n), v = new DataView(f.buffer), k = crypto.getRandomValues(new Uint8Array(4));
        f[0] = 128 | op; f[1] = 128 | (n < 126 ? n : n < 65536 ? 126 : 127);
        if (h === 4) v.setUint16(2, n); else if (h === 10) { v.setUint32(2, Math.floor(n / 4294967296)); v.setUint32(6, n >>> 0); }
        f.set(k, h);
        for (var i = 0, o = h + 4; i < n; i++) f[o + i] = data[i] ^ k[i & 3];
        return writer.write(f).catch(broken);
      }
      function got(f) {
        if (f.op === 9) { put(10, f.data); return; }
        if (f.op === 8) {
          var has = f.data.length > 1;
          if (!asked) put(8, f.data.subarray(0, has ? 2 : 0));
          end(true, has ? f.data[0] << 8 | f.data[1] : 1005, has ? new TextDecoder().decode(f.data.subarray(2)) : '');
          return;
        }
        if (f.op === 1 || f.op === 2) msg = { op: f.op, parts: [], size: 0 };
        if (f.op > 2 || !msg) return;
        msg.parts.push(f.data); msg.size += f.data.length;
        if (!f.fin) return;
        var whole = msg.parts.length > 1 ? joinBytes(msg.parts, msg.size) : msg.parts[0], text = msg.op === 1;
        msg = null;
        if (!asked && s.onmessage) s.onmessage({ data: text ? new TextDecoder().decode(whole) : whole.buffer });
      }
      function feed(b) {
        for (var i = 0; !over;) {
          if (!frame) {
            if (i >= b.length) return;
            hd[hn++] = b[i++];
            var n7 = hd[1] & 127;
            if (hn < 2 || hn < (n7 === 126 ? 4 : n7 === 127 ? 10 : 2)) continue;
            var v = new DataView(hd.buffer), len = n7 < 126 ? n7 : n7 === 126 ? v.getUint16(2) : v.getUint32(2) * 4294967296 + v.getUint32(6);
            if (len > 1e9) throw new Error('a message of ' + len + ' bytes');
            frame = { fin: hd[0] > 127, op: hd[0] & 15, data: new Uint8Array(len), at: 0 }; hn = 0;
          }
          var n = Math.min(frame.data.length - frame.at, b.length - i);
          frame.data.set(b.subarray(i, i + n), frame.at); frame.at += n; i += n;
          if (frame.at < frame.data.length) return;
          var f = frame; frame = null; got(f);
        }
      }
      // The site's answer to the request, up to the empty line. What comes after it are messages.
      function greet(b) {
        answer.push(b);
        var size = answer.reduce(function (n, x) { return n + x.length; }, 0), whole = joinBytes(answer, size), at = -1;
        for (var i = 3; i < size; i++) if (whole[i] === 10 && whole[i - 1] === 13 && whole[i - 2] === 10 && whole[i - 3] === 13) { at = i + 1; break; }
        if (at < 0) { if (size > 100000) throw new Error('not a WebSocket'); return; }
        var lines = new TextDecoder('latin1').decode(whole.subarray(0, at)).split('\r\n'), up = false;
        if (!/^HTTP\/1\.1 101\b/.test(lines[0])) throw new Error('refused: ' + lines[0].slice(0, 100));
        lines.slice(1).forEach(function (x) {
          var c = x.indexOf(':'), k = x.slice(0, c).toLowerCase(), v = x.slice(c + 1).trim();
          if (k === 'upgrade' && v.toLowerCase() === 'websocket') up = true;
          if (k === 'sec-websocket-protocol') s.protocol = v;
          if (k === 'set-cookie') env.cookie(url.replace(/^ws/i, 'http'), v);
        });
        if (!up || (s.protocol && protocols.indexOf(s.protocol) < 0)) throw new Error('not a WebSocket');
        opened = true; answer = null;
        if (s.onopen) s.onopen();
        feed(whole.subarray(at));
      }
      async function run() {
        var port = u.port || (u.protocol === 'wss:' ? 443 : 80), at = 'https://' + u.hostname + ':' + port;
        var io = await (eng !== 'epoxy' ? curlPipe(l, u, port, proxy) : u.protocol === 'wss:' ? l.client.connect_tls(at) : l.client.connect_tcp(at));
        reader = io.read.getReader(); writer = io.write.getWriter();
        if (over) { reader.cancel().catch(function () {}); writer.close().catch(function () {}); return; }
        var h = withHeaders({ Host: u.host, Connection: 'Upgrade', Pragma: 'no-cache', 'Cache-Control': 'no-cache', 'User-Agent': l.ua, Upgrade: 'websocket' }, headers,
          { 'Sec-WebSocket-Version': '13', 'Accept-Encoding': 'gzip, deflate, br', 'Accept-Language': l.lang, 'Sec-WebSocket-Key': btoa(String.fromCharCode.apply(null, crypto.getRandomValues(new Uint8Array(16)))) });
        if (protocols.length) h['Sec-WebSocket-Protocol'] = protocols.join(', ');
        var hello = 'GET ' + u.pathname + u.search + ' HTTP/1.1\r\n' + Object.keys(h).map(function (k) { return k + ': ' + String(h[k]).replace(/[\r\n]/g, ' '); }).join('\r\n') + '\r\n\r\n';
        writer.write(new TextEncoder().encode(hello)).catch(broken);
        for (;;) {
          var r = await reader.read();
          if (over) return;
          if (r.done) throw new Error('the connection ended');
          if (opened) feed(r.value); else greet(r.value);
        }
      }
      s.send = function (x) {
        if (!opened || over || asked) return;
        put(typeof x === 'string' ? 1 : 2, typeof x === 'string' ? new TextEncoder().encode(x) : ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : new Uint8Array(x));
      };
      s.close = function (code, reason) {
        if (asked || over) return;
        asked = true;
        if (!opened) { end(false); return; }
        var why = new TextEncoder().encode(reason || '').subarray(0, 123), b = new Uint8Array(code ? 2 + why.length : 0);
        if (code) { b[0] = code >> 8; b[1] = code & 255; b.set(why, 2); }
        put(8, b);
        setTimeout(function () { end(true, code, reason); }, 2500);     // a site that doesn't say goodbye
      };
      run().catch(broken);
      return s;
    }
    return { start: start, ask: ask, socket: socket, fresh: fresh, hang: hang, kick: kick, probe: probe, limits: limits };
  }
/* app:end */

export default class SimpleProxyTransport {
  constructor(o) {
    if (o.wisp !== relay) { relay = o.wisp; core.fresh(); }
    this.bare = o.bare ? { url: o.bare, own: true } : null;
    this.first = o.engine === 'openssl' ? 'openssl' : 'epoxy';
    this.from = o.from !== false;          // Sec-Fetch and Referer (Settings, Privacy and data)
    this.ready = false;
  }
  async init() { if (!this.bare) await start(this.first); this.ready = true; }
  meta() { return {}; }

  /** The headers to send, without those the engines write themselves. */
  own(headers) {
    const out = {};
    for (const [k, v] of Object.entries(headers || {})) {
      if (v == null || /^(host|connection|content-length|transfer-encoding|accept-encoding|upgrade|sec-websocket-(key|version|protocol|extensions))$/i.test(k)) continue;
      if (!this.from && /^(referer|sec-fetch-.*)$/i.test(k)) continue;
      out[k.toLowerCase()] = [].concat(v).join(', ').replace(/[^\t\x20-\x7e]/g, '');
    }
    // The page itself, not a frame in it: only the launcher around it makes it look like one.
    if (out['sec-fetch-site'] === 'none' && out['sec-fetch-dest'] === 'iframe') { out['sec-fetch-dest'] = 'document'; out['sec-fetch-user'] = '?1'; }
    return out;
  }
  /** Runs one try with the engine for this site and, if that fails in a way another could fix, with the other. */
  async either(host, attempt, again) {
    const eng = worksWith.get(host) || this.first, other = eng === 'epoxy' ? 'openssl' : 'epoxy';
    try { await start(eng); return await attempt(eng); } catch (e) {
      if (!again(String(e && e.message || e))) throw e;
      let r;
      try { await start(other); r = await attempt(other); } catch (e2) { throw e; }
      worksWith.set(host, other);
      return r;
    }
  }
  async request(remote, method, body, headers, signal) {
    const url = String(remote).split('#')[0], safe = /^(GET|HEAD)$/i.test(method);
    if (url === 'https://transport.invalid/') return { body: 'ready', headers: {}, status: 200, statusText: 'OK' };   // the launcher asks
    let data = null;
    if (body != null && !safe) { data = new Uint8Array(await new Response(body).arrayBuffer()); if (!data.length) data = null; }
    const p = { method: String(method || 'GET').toUpperCase(), headers: withHeaders(BROWSER_HEADERS, { Accept: '*/*' }, this.own(headers)), body: data, signal: signal || undefined };
    const r = this.bare ? await core.ask('bare', this.bare, url, p) : await this.either(new URL(url).host, (eng) => core.ask(eng, to(), url, p), (msg) => !(signal && signal.aborted) && (safe || neverSent(msg)));
    const h = {}, unpacked = r.headers.some((x) => /^content-encoding$/i.test(x[0]));
    for (const [k, v] of r.headers) {
      const n = k.toLowerCase();
      if (unpacked && /^content-(encoding|length)$/.test(n)) continue;       // the engine has unpacked it already
      (h[n] = h[n] || []).push(v);
    }
    return { body: r.body, headers: h, status: r.status, statusText: r.statusText };
  }
  connect(url, protocols, requestHeaders, onopen, onmessage, onclose, onerror) {
    if (this.bare) { setTimeout(() => { onerror(''); onclose(1006, ''); }); return [() => {}, () => {}]; }
    const at = String(url), want = [].concat(protocols || []).map(String), headers = this.own(requestHeaders);
    let ws = null, gone = false;
    const attempt = (eng) => new Promise((ok, no) => {
      if (gone) return ok();
      let open = false, over = false;
      ws = core.socket(eng, to(), at, want, headers);
      ws.onopen = () => { open = true; onopen(ws.protocol); ok(); };
      ws.onmessage = (e) => onmessage(e.data);
      ws.onerror = () => { if (open && !over) onerror(''); };
      ws.onclose = (e) => {
        if (over) return;
        over = true;
        if (open || gone) { onclose(e.code || 1000, e.reason || ''); ok(); } else no(new Error('the site refused the WebSocket'));
      };
    });
    this.either(new URL(at).host, attempt, () => !gone).catch(() => { onerror(''); onclose(1006, ''); });
    return [(data) => { if (ws) ws.send(data); }, (code, reason) => { gone = true; if (ws) ws.close(code, reason); }];
  }
}
