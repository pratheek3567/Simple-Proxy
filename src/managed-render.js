  /* fetchViaManagedRender(url, options): a page's finished HTML from a rendering service of your own
     (a browser on a server, self-hosted or rented). It stands alone: nothing in here knows about the
     app or its engines; how requests go out is given to it.

     options: endpoint  the service's address. With {url} in it, it's asked with GET and the page's address
                        put there; otherwise it's sent { "url": ... } as JSON with POST. {key} stands for the key.
              key       sent as "Authorization: Bearer ..." unless the address has {key}
              body      more for the JSON (what the service itself understands)
              timeout   for each try, in ms (45000)       retries  after trouble that passes (1)
              signal    to stop it                        fetch    what asks (the browser's own fetch)
     Gives { html, url, status, tries, cookies: what the site set there, as Set-Cookie texts if the service says, fresh: it had your cookies, so its answer is newer than yours }. An error has .code: setup, stopped, timeout, network, key, limit, service, empty. */
  function renderEndpoint(text) {
    var s = String(text || '').trim(), u;
    try { u = new URL(s.replace(/\{(url|key)\}/g, 'x')); } catch (e) { return ''; }
    var near = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(u.hostname);
    if (u.username || u.password || /\{(url|key)\}/.test(s.split(/[/?#]/).slice(0, 3).join('/'))) return '';
    return u.protocol === 'https:' ? 'far' : u.protocol === 'http:' && near ? 'near' : '';            // (a key never travels unencrypted)
  }
  async function fetchViaManagedRender(url, options) {
    var o = options || {}, ask = o.fetch || function (u, x) { return window.fetch(u, x); }, limit = o.timeout || 45000, more = o.retries === undefined ? 1 : o.retries;
    function fault(code, text, again, wait) { var e = new Error(text); e.name = 'RenderError'; e.code = code; e.again = !!again; e.wait = wait || 0; return e; }
    function stopped() { return fault('stopped', 'Stopped'); }
    if (!renderEndpoint(o.endpoint)) throw fault('setup', "The page renderer's address isn't right. It has to start with https:// (or http:// on your own network)");
    if (!/^https?:\/\//i.test(url)) throw fault('setup', 'Only web pages can be rendered');
    var to = String(o.endpoint).trim(), get = to.indexOf('{url}') >= 0, keyed = to.indexOf('{key}') >= 0, headers = { Accept: 'text/html, application/json' }, body;
    to = to.replace(/\{(url|key)\}/g, function (m, k) { return encodeURIComponent(k === 'url' ? url : o.key || ''); });
    if (o.key && !keyed) headers.Authorization = 'Bearer ' + o.key;
    if (!get) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(Object.assign({}, o.body, { url: url })); }

    async function once() {
      var ctrl = new AbortController(), late = false, end;
      var timer = setTimeout(function () { late = true; ctrl.abort(); }, limit), stop = function () { ctrl.abort(); };
      if (o.signal) o.signal.addEventListener('abort', stop, { once: true });
      // (also over when what asks doesn't listen to the signal)
      var over = new Promise(function (ok, no) { end = function () { no(new Error('over')); }; ctrl.signal.addEventListener('abort', end, { once: true }); });
      over.catch(function () {});
      try {
        var asked = Promise.resolve(ask(to, { method: get ? 'GET' : 'POST', headers: headers, body: body, signal: ctrl.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }));
        asked.catch(function () {});
        var r = await Promise.race([asked, over]), read = r.text();
        read.catch(function () {});
        var text = await Promise.race([read, over]);
        return { status: r.status, type: String(r.headers.get('content-type') || '').toLowerCase(), after: r.headers.get('retry-after'), text: text };
      } catch (e) {
        if (o.signal && o.signal.aborted) throw stopped();
        if (late) throw fault('timeout', "The page renderer didn't answer within " + Math.round(limit / 1000) + ' seconds', true);
        throw fault('network', "Couldn't reach the page renderer", true);
      } finally { clearTimeout(timer); if (o.signal) o.signal.removeEventListener('abort', stop); }
    }
    function read(a) {
      var s = a.status, wait = /^\d+$/.test(a.after || '') ? a.after * 1000 : 0;
      if (s === 401 || s === 403) throw fault('key', "The page renderer didn't accept the key (" + s + ')');
      if (s === 402) throw fault('limit', "The page renderer's plan has run out (402)");
      if (s === 429) throw fault('limit', 'The page renderer has had too many requests (429)', wait <= 10000, wait);
      if (s < 200 || s > 299) throw fault('service', 'The page renderer answered with an error (' + s + ')', s === 408 || s === 425 || s >= 500, Math.min(wait, 10000));
      var html = a.text, at = url, was = 200, set = [], fresh = false;
      if (/json/.test(a.type) || (!/html/.test(a.type) && /^\s*\{/.test(html))) {
        var d; try { d = JSON.parse(html); } catch (e) { throw fault('service', "The page renderer's answer can't be read"); }
        var x = d && [d, d.data, d.result, d.solution].filter(function (y) { return y && typeof y === 'object'; }) || [];
        var pick = function (names, kind) { for (var i = 0; i < x.length; i++) for (var j = 0; j < names.length; j++) if (typeof x[i][names[j]] === kind) return x[i][names[j]]; };
        html = pick(['html', 'content', 'body', 'data', 'result', 'response'], 'string') || '';
        var u = pick(['finalUrl', 'final_url', 'url'], 'string'), c = pick(['statusCode', 'status_code', 'status'], 'number');
        if (/^https?:\/\//i.test(u || '')) at = u;
        if (c >= 200 && c <= 599) was = c;
        if (d && Array.isArray(d.cookies)) set = d.cookies.filter(function (y) { return typeof y === 'string' && y.length < 8192; }).slice(0, 100);
        fresh = !!(d && d.fresh === true);
      }
      if (!html.trim()) throw fault('empty', 'The page renderer sent an empty page', true);
      return { html: html, url: at, status: was, cookies: set, fresh: fresh };
    }

    for (var n = 0; ; n++) {
      if (o.signal && o.signal.aborted) throw stopped();
      try { var got = read(await once()); got.tries = n + 1; return got; }
      catch (e) {
        if (!e.again || n >= more) { e.tries = n + 1; throw e; }
        var pause = Math.max(e.wait, 600 * Math.pow(2, n) * (0.8 + Math.random() * 0.4));
        await new Promise(function (ok) {
          var t = setTimeout(done, pause);
          function done() { clearTimeout(t); if (o.signal) o.signal.removeEventListener('abort', done); ok(); }
          if (o.signal) o.signal.addEventListener('abort', done, { once: true });
        });
      }
    }
  }
