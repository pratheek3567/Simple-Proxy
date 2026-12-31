/* Injected into every proxied page. Sends links, requests and WebSockets that
   JavaScript creates through the proxy too. */
(function () {
  if (window.__simpleProxy) return;
  window.__simpleProxy = {};
  var PARENT = window.parent;                // (a page's own scripts see another one: the end of this file)

  // The page around this one, when it's one of ours too: only the outermost page's messages reach index.html.
  var outer = null;
  try { if (PARENT !== window) outer = PARENT.__simpleProxy || null; } catch (e) { /* another site's page */ }
  // act: what index.html's answer to a right-click goes to. from: the frame it comes from.
  var acting = null;
  function tell(m, act, from) {
    if (from && m.type === 'simple-proxy:menu' && m.x !== undefined) {
      var r = from.getBoundingClientRect(), k = r.width / from.offsetWidth || 1;
      m.x = r.left + from.clientLeft + m.x * k; m.y = r.top + from.clientTop + m.y * k;
    }
    if (outer) { outer.tell(m, act, window.frameElement); return; }
    if (act) acting = act;
    if (PARENT !== window) PARENT.postMessage(m, '*');
  }
  window.__simpleProxy.tell = tell;

  var P = '/p/';
  var base = location.pathname.slice(P.length).replace(/^(https?):\/*/i, '$1://') + location.search;
  var siteOrigin;
  try { siteOrigin = new URL(base).origin; } catch (e) { siteOrigin = ''; }
  var SKIP = /^(data:|blob:|javascript:|mailto:|tel:|about:|#)/i;

  // What relative links start from: the page's <base href> when it has one, else its address.
  function from() {
    var b = document.baseURI || '', o = location.origin + P;
    if (b.indexOf(o) === 0) return b.slice(o.length).replace(/^(https?):\/*/i, '$1://');
    // A <base> put in by a script, not changed yet.
    if (b !== location.href && document.querySelector('base[href]')) try {
      var u = new URL(b);
      return u.origin === location.origin ? new URL(u.pathname + u.search, base).href : /^http/.test(u.protocol) ? u.href : base;
    } catch (e) { /* not an address */ }
    return base;
  }

  function wrap(u) {
    if (u == null) return u;
    var s = String(u);
    if (SKIP.test(s)) return u;
    if (s.indexOf(P) === 0 || s.indexOf(location.origin + P) === 0) return u;
    var abs;
    try { abs = new URL(s, from()); } catch (e) { return u; }
    // A script built the URL from location.origin (the proxy's own address).
    if (abs.origin === location.origin) abs = new URL(abs.pathname + abs.search + abs.hash, base);
    if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return u;
    return P + abs.href;
  }

  // For links in the page: one like "page?x=1" stays as it is, since the browser finds it from the page's address.
  var PLAIN = /^(?![a-z][\w+.-]*:)[^\/\\#?\s](?!.*\.\.)/i, deep = /^\/p\/https?:\/{1,2}[^\/]+\//i.test(location.pathname);
  function wrapLink(u) {
    return deep && u != null && PLAIN.test(String(u)) && String(document.baseURI).indexOf(location.origin + P) === 0 ? u : wrap(u);
  }
  function wrapCss(css) {
    return String(css).replace(/(url\(\s*)(["']?)([^"')]+)\2(\s*\))/gi, function (m, a, q, u, z) { return a + q + wrap(u.trim()) + q + z; })
      .replace(/(@import\s+)(["'])([^"']+)\2/gi, function (m, a, q, u) { return a + q + wrap(u) + q; });
  }
  // The links in some HTML, before the browser reads it (it starts to load them at once).
  var TAGS = /<!--[\s\S]*?-->|(<(script|textarea|title)\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/\2\s*>)|<[a-z](?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  function wrapHtml(html) {
    var s = String(html);
    if (!/\s(src|href|action|poster|formaction|srcset|data)\s*=/i.test(s)) return s;
    return s.replace(TAGS, function (m, open, kind, inside, end) {
      if (m.indexOf('<!--') === 0) return m;
      if (open) return wrapTag(open) + inside + end;
      return wrapTag(m);
    });
  }
  function wrapTag(tag) {
    var object = /^<object\b/i.test(tag), isBase = /^<base\b/i.test(tag);
    return tag.replace(/(\s(src|href|action|poster|formaction|srcset|data)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi, function (m, pre, k, d, o, b) {
      k = k.toLowerCase();
      if (k === 'data' && !object) return m;
      var v = d != null ? d : o != null ? o : b, plain = v.replace(/&amp;/g, '&'), to = k === 'srcset' ? wrapSrcset(plain) : isBase ? wrap(plain) : wrapLink(plain);
      return to === plain ? m : pre + '"' + String(to).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"';
    });
  }

  // The site's address of something the page has through the proxy.
  function unwrap(u) {
    var s = String(u || ''), i = s.indexOf(location.origin + P);
    if (i === 0) s = s.slice((location.origin + P).length); else if (s.indexOf(P) === 0) s = s.slice(P.length); else return s;
    return s.replace(/^(https?):\/*/i, '$1://');
  }

  function wrapSrcset(v) {
    if (v == null) return v;
    return String(v).split(',').map(function (part) {
      var bits = part.trim().split(/\s+/);
      bits[0] = wrap(bits[0]);
      return bits.join(' ');
    }).join(', ');
  }

  /** "wss://site/chat" -> "wss://proxy/p/wss://site/chat" */
  function wrapWs(u) {
    var abs;
    try { abs = new URL(String(u), base); } catch (e) { return u; }
    if (abs.host === location.host && abs.pathname.indexOf(P) === 0) return u;
    if (abs.protocol === 'http:') abs.protocol = 'ws:';
    if (abs.protocol === 'https:') abs.protocol = 'wss:';
    if (abs.protocol !== 'ws:' && abs.protocol !== 'wss:') return u;
    abs.hash = '';
    // (the server takes the last part off again: it's how it knows which page this is, for the Origin)
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + P + abs.href + (siteOrigin ? (abs.search ? '&' : '?') + '__sp_from=' + encodeURIComponent(siteOrigin) : '');
  }

  /* ---- network requests made by scripts ---- */

  // "Slow down" (429) and "sign in again" (401, where it worked before): the app shows it above the page.
  var workedAt = {}, SIGNS = /log-?(in|on|out)|sign-?(in|up|out)|auth|session|token|passw|otp|verif|refresh|register/i;
  function answered(method, url, status, after) {
    try {
      var u = new URL(unwrap(url)), at = String(method || 'GET').toUpperCase() + ' ' + u.host + u.pathname.replace(/[^/]*\d[^/]*/g, '#');
      if (u.origin !== siteOrigin) return;
      if (status >= 200 && status < 300) workedAt[at] = 1;
      else if (status === 403) console.warn('[Simple Proxy] ' + at + ' refused (403)');
      else if (status === 429) tell({ type: 'simple-proxy:status', status: 429, after: /^\d+$/.test(after || '') ? +after : 0 });
      else if (status === 401 && workedAt[at] && !SIGNS.test(u.pathname)) {
        delete workedAt[at];
        setTimeout(function () { if (!workedAt[at]) tell({ type: 'simple-proxy:status', status: 401 }); }, 5000);      // (unless the page renews its session by itself)
      }
    } catch (e) { /* not an address of ours */ }
  }
  function heard(p, method) {
    p.then(function (r) { answered(method, r.url, r.status, r.headers.get('retry-after')); }, function () {});
    return p;
  }

  var oFetch = window.fetch;
  if (oFetch) {
    window.fetch = function fetch(input, init) {
      try {
        if (typeof input === 'string' || input instanceof URL) input = wrap(String(input));
        else if (input && input.url && !(reqUrl && reqUrl.get.call(input).indexOf(location.origin + P) === 0)) input = new OldRequest(wrap(input.url), input);
        // Without cookies: this server still needs its own, so it's told to leave the site's out.
        var how = init && init.credentials || (input && input.credentials), mode = init && init.mode || (input && input.mode);
        if (how === 'omit' && mode !== 'no-cors' && mode !== 'navigate') {
          var q = new OldRequest(input, init), h = new Headers(q.headers); h.set('x-sp-omit', '1');
          return heard(oFetch.call(this, new OldRequest(q, { credentials: 'same-origin', headers: h })), q.method);
        }
      } catch (e) { /* leave it alone */ }
      return heard(oFetch.call(this, input, init), init && init.method || (input && input.method));
    };
  }

  // new Request("/login", { body }): given the address through here at once, since one with a body can't be made again.
  if (window.Request) {
    var OldRequest = window.Request, reqUrl = Object.getOwnPropertyDescriptor(OldRequest.prototype, 'url');
    var NewRequest = function Request(input) {
      if (!new.target) throw new TypeError("Failed to construct 'Request': Please use the 'new' operator, this DOM object constructor cannot be called as a function.");
      var args = Array.prototype.slice.call(arguments);
      if (args.length && !(input instanceof OldRequest)) args[0] = wrap(String(input));
      return Reflect.construct(OldRequest, args, new.target);
    };
    NewRequest.prototype = OldRequest.prototype;
    Object.defineProperty(OldRequest.prototype, 'constructor', { value: NewRequest, writable: true, configurable: true });
    if (reqUrl && reqUrl.get) Object.defineProperty(OldRequest.prototype, 'url', { configurable: true, enumerable: true, set: undefined, get: Object.getOwnPropertyDescriptor({ get url() { return unwrap(reqUrl.get.call(this)); } }, 'url').get });
    Object.defineProperty(window, 'Request', { value: NewRequest, writable: true, configurable: true });
  }

  var oOpen = XMLHttpRequest.prototype.open, spAsks = new WeakMap();
  XMLHttpRequest.prototype.open = function open(method, url) {
    arguments[1] = wrap(url);
    if (!spAsks.has(this)) this.addEventListener('loadend', function () { if (this.status) answered(spAsks.get(this), this.responseURL, this.status, this.status === 429 ? this.getResponseHeader('retry-after') : ''); });
    spAsks.set(this, method);
    return oOpen.apply(this, arguments);
  };

  var oWinOpen = window.open;
  window.open = function open(url) {
    // An empty one, sent on its way later: it starts as an empty page from here, so where it goes can be seen.
    var empty = !url || /^about:blank$/i.test(url), args = Array.prototype.slice.call(arguments);
    if (!empty) args[0] = wrap(url);
    var w = oWinOpen.apply(this, args);
    if (w && opened.indexOf(w) < 0) opened.push(w);
    if (w && empty) try {
      if (w.location.href === 'about:blank' && !w.document.body.firstChild) {
        w.location.replace(location.origin + '/__proxy/blank');
        var tries = 0, wait = setInterval(function () {
          try { if (w.closed || ++tries > 400) return clearInterval(wait); if (w.location.pathname === '/__proxy/blank') { clearInterval(wait); keepMoves(w); } } catch (e) { clearInterval(wait); }
        }, 10);
      }
    } catch (e) { /* another site's */ }
    return w;
  };

  if (navigator.sendBeacon) {
    var oBeacon = navigator.sendBeacon;
    navigator.sendBeacon = function (url, data) { return oBeacon.call(navigator, wrap(url), data); };
  }

  // Swaps a constructor for one that rewrites its first argument, keeping
  // "instanceof" and constants like WebSocket.OPEN working.
  function wrapClass(name, fix) {
    var Orig = window[name];
    if (!Orig) return;
    var Wrapped = function (url) {
      var args = Array.prototype.slice.call(arguments);
      args[0] = fix(url);
      return new (Function.prototype.bind.apply(Orig, [null].concat(args)))();
    };
    Wrapped.prototype = Orig.prototype;
    Object.defineProperty(Wrapped, 'name', { value: name, configurable: true });
    Object.getOwnPropertyNames(Orig).forEach(function (k) {
      if (/^[A-Z_]+$/.test(k)) try { Wrapped[k] = Orig[k]; } catch (e) { /* read-only */ }
    });
    window[name] = Wrapped;
  }
  wrapClass('WebSocket', wrapWs);
  wrapClass('EventSource', wrap);
  function wrapWorker(u) {
    var to = unwrap(wrap(u)), at = '';
    try { at = new URL(to).origin; } catch (e) { /* the browser says what's wrong with it */ }
    if (siteOrigin && /^https?:/i.test(to) && at !== siteOrigin) throw new DOMException("Failed to construct 'Worker': Script at '" + to + "' cannot be accessed from origin '" + siteOrigin + "'.", 'SecurityError');
    return wrap(u);
  }
  wrapClass('Worker', wrapWorker);
  wrapClass('SharedWorker', wrap);

  /* ---- element properties and attributes set by scripts ---- */

  function hook(Ctor, prop, fix) {
    if (!Ctor) return;
    var d = Object.getOwnPropertyDescriptor(Ctor.prototype, prop);
    if (!d || !d.set) return;
    Object.defineProperty(Ctor.prototype, prop, {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set: function (v) { d.set.call(this, fix(v)); },
    });
  }
  [['HTMLImageElement', 'src'], ['HTMLScriptElement', 'src'], ['HTMLLinkElement', 'href'],
    ['HTMLIFrameElement', 'src'], ['HTMLSourceElement', 'src'], ['HTMLMediaElement', 'src'],
    ['HTMLEmbedElement', 'src'], ['HTMLTrackElement', 'src'], ['HTMLAnchorElement', 'href'],
    ['HTMLAreaElement', 'href'], ['HTMLFormElement', 'action'], ['HTMLVideoElement', 'poster'],
    ['HTMLInputElement', 'src'], ['HTMLButtonElement', 'formAction'], ['HTMLObjectElement', 'data'],
  ].forEach(function (p) { hook(window[p[0]], p[1], wrapLink); });
  hook(window.HTMLBaseElement, 'href', wrap);
  hook(window.HTMLImageElement, 'srcset', wrapSrcset);
  hook(window.HTMLSourceElement, 'srcset', wrapSrcset);

  var URL_ATTRS = { src: 1, href: 1, action: 1, poster: 1, formaction: 1, data: 1 };
  // Stylesheets are changed on the way here, so a check of their text (integrity) would always fail.
  Object.defineProperty(HTMLLinkElement.prototype, 'integrity', { configurable: true, enumerable: true, get: function () { return this.__spIntegrity || ''; }, set: function (v) { this.__spIntegrity = String(v); } });
  var oSetAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof HTMLLinkElement && String(name).toLowerCase() === 'integrity') { this.integrity = value; return; }
    var n = String(name).toLowerCase();
    // SVG's <use href="#icon"> and similar keep working because "#..." is skipped.
    if (URL_ATTRS[n] && !(n === 'data' && this.tagName !== 'OBJECT')) value = this.tagName === 'BASE' ? wrap(value) : wrapLink(value);
    else if (n === 'srcset') value = wrapSrcset(value);
    return oSetAttr.call(this, name, value);
  };

  /* ---- HTML and styles put in by scripts ---- */

  [[Element.prototype, 'innerHTML'], [Element.prototype, 'outerHTML'], [window.ShadowRoot && ShadowRoot.prototype, 'innerHTML'], [HTMLIFrameElement.prototype, 'srcdoc']].forEach(function (x) {
    var d = x[0] && Object.getOwnPropertyDescriptor(x[0], x[1]);
    if (!d || !d.set) return;
    Object.defineProperty(x[0], x[1], { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) {
      d.set.call(this, v == null || (this.localName === 'style' || this.localName === 'script') ? v : wrapHtml(v));
    } });
  });
  function before(proto, k, at, fix) {
    var real = proto && proto[k];
    if (typeof real !== 'function') return;
    var own = { [k]() { for (var i = at; i < (k.indexOf('write') === 0 ? arguments.length : at + 1); i++) if (arguments[i] != null) arguments[i] = fix(arguments[i]); return real.apply(this, arguments); } };
    Object.defineProperty(own[k], 'length', { value: real.length, configurable: true });
    Object.defineProperty(proto, k, { value: own[k], writable: true, enumerable: true, configurable: true });
  }
  before(Element.prototype, 'insertAdjacentHTML', 1, wrapHtml);
  before(Range.prototype, 'createContextualFragment', 0, wrapHtml);
  before(Document.prototype, 'write', 0, wrapHtml);
  before(Document.prototype, 'writeln', 0, wrapHtml);
  before(window.CSSStyleSheet && CSSStyleSheet.prototype, 'insertRule', 0, wrapCss);
  before(window.CSSStyleSheet && CSSStyleSheet.prototype, 'replaceSync', 0, wrapCss);
  before(window.CSSStyleSheet && CSSStyleSheet.prototype, 'replace', 0, wrapCss);

  /* ---- a script moves the page (location.href = "https://...") ---- */

  function keepMoves(win) {
    try {
      if (!win.navigation || win.__spMoves) return;
      Object.defineProperty(win, '__spMoves', { value: true });
      win.navigation.addEventListener('navigate', function (e) {
        var u = e.destination.url;
        if (!e.cancelable || e.hashChange || e.formData || e.downloadRequest != null || e.destination.sameDocument || e.navigationType === 'traverse' || e.navigationType === 'reload') return;
        if (!/^https?:/i.test(u) || u.indexOf(location.origin + P) === 0 || u.indexOf(location.origin + '/__proxy/') === 0) return;
        // The app opening another address in this tab (or the home page), not this page's own script.
        if (u.indexOf(location.origin + '/go?sp=1&') === 0 || u.indexOf(location.origin + '/x/') === 0) return;
        var to = wrap(u);
        if (to === u) return;
        e.preventDefault();
        if (e.navigationType === 'replace') win.location.replace(to); else win.location.assign(to);
      });
    } catch (e) { /* another site's window */ }
  }
  keepMoves(window);

  /* ---- messages between windows: with the sites' own addresses ---- */

  var said = new WeakMap(), PME = window.MessageEvent && MessageEvent.prototype, opened = [];
  function siteOf(win) {
    try { var p = win.location.pathname; return p.indexOf(P) === 0 ? new URL(p.slice(P.length).replace(/^(https?):\/*/i, '$1://')).origin : ''; } catch (e) { return ''; }
  }
  // Which window is asking for this one's postMessage: the only one with that address or script, or null when it isn't certain.
  function caller() {
    var line = String(new Error().stack).split('\n').filter(function (l) { return /https?:/.test(l) && l.indexOf('/__proxy/client.js') < 0; })[0] || '';
    var at = (/(https?:\/\/.*?)(:\d+){1,2}\)?$/.exec(line.trim()) || [])[1], all = opened.concat(window), top = window;
    if (!at) return null;
    if (window.opener) all.push(window.opener);
    for (var n = 0; n < 9 && top !== top.parent; n++) { try { top.parent.document; } catch (e) { break; } top = top.parent; }
    (function down(w, n) { all.push(w); try { for (var i = 0; i < w.length && i < 50; i++) if (n) down(w[i], n - 1); } catch (e) { /* another site's */ } })(top, 4);
    all = all.filter(function (w, i) { return all.indexOf(w) === i; });
    // The page's own code first (a page also lists its frames among what it loaded); of several alike, the one busy with an event.
    var here = all.filter(function (w) { try { return w.location.href.replace(/#.*/, '') === at.replace(/#.*/, ''); } catch (e) { return false; } });
    if (here.length > 1) here = here.filter(function (w) { return w.event; });
    if (here.length === 1) return here[0];
    all = all.filter(function (w) {
      try { return (w.location.href.replace(/#.*/, '') === at.replace(/#.*/, '') || w.performance.getEntriesByName(at).length > 0 || Array.prototype.some.call(w.document.scripts, function (s) { return s.src === at; })); } catch (e) { return false; }
    });
    return all.length === 1 ? all[0] : null;
  }
  // The browser says a message is from the window whose code sends it, so this runs in that one.
  window.__simpleProxy.poster = function (target, real, site, own) {
    return { postMessage(msg, to) {
      var o = to && typeof to === 'object' && !Array.isArray(to) ? to : null, aim = o ? o.targetOrigin : to, said = '';
      if (aim != null && aim !== '*' && aim !== '/') try { said = new URL(String(aim)).origin; } catch (e) { /* the browser says what's wrong with it */ }
      if (said && said === site) arguments[1] = o ? { targetOrigin: own, transfer: o.transfer } : own;
      return real.apply(target, arguments);
    } }.postMessage;
  };
  if (PME && siteOrigin) {
    var realPost = window.postMessage, setPost = null;
    Object.defineProperty(window, 'postMessage', { configurable: true, enumerable: true, set: function (v) { setPost = v; }, get: function () {
      if (setPost) return setPost;
      try { var w = caller(), make = w && w.__simpleProxy && w.__simpleProxy.poster; if (make) return make(window, realPost, siteOrigin, location.origin); } catch (e) { /* the browser's own then */ }
      return realPost;
    } });
    var originOf = Object.getOwnPropertyDescriptor(PME, 'origin');
    window.addEventListener('message', function (e) {
      if (!said.has(e) && e.source && originOf.get.call(e) === location.origin) { var s = siteOf(e.source); if (s) said.set(e, s); }
    }, true);
    Object.defineProperty(PME, 'origin', { configurable: true, enumerable: true, set: undefined, get: Object.getOwnPropertyDescriptor({ get origin() { return said.get(this) || originOf.get.call(this); } }, 'origin').get });
  }

  /* ---- localStorage and sessionStorage: each site its own ---- */

  // To the browser every site here is this server, so they'd all share one. Each site's keys start with its address.
  if (siteOrigin && window.Storage && window.Proxy) (function () {
    var SP = Storage.prototype, pre = '__sp~' + siteOrigin + '~', reals = new WeakMap(), old = {}, len = Object.getOwnPropertyDescriptor(SP, 'length').get;
    ['getItem', 'setItem', 'removeItem', 'clear', 'key'].forEach(function (k) { old[k] = SP[k]; });
    function names(s) {
      var out = [];
      for (var i = 0, n = len.call(s); i < n; i++) { var k = old.key.call(s, i); if (k !== null && k.indexOf(pre) === 0) out.push(k.slice(pre.length)); }
      return out;
    }
    function method(k, n, own) {
      var f = { [k]() {
        var s = reals.get(this);
        if (!s || arguments.length < n) return old[k].apply(s || this, arguments);
        return own.apply(s, arguments);
      } }[k];
      Object.defineProperty(f, 'length', { value: n, configurable: true });
      Object.defineProperty(SP, k, { value: f, writable: true, enumerable: true, configurable: true });
    }
    method('getItem', 1, function (k) { return old.getItem.call(this, pre + k); });
    method('setItem', 2, function (k, v) { old.setItem.call(this, pre + k, v); });
    method('removeItem', 1, function (k) { old.removeItem.call(this, pre + k); });
    method('clear', 0, function () { var s = this; names(s).forEach(function (k) { old.removeItem.call(s, pre + k); }); });
    method('key', 1, function (i) { var k = names(this)[i >>> 0]; return k === undefined ? null : k; });
    Object.defineProperty(SP, 'length', { configurable: true, enumerable: true, set: undefined, get: Object.getOwnPropertyDescriptor({ get length() { var s = reals.get(this); return s ? names(s).length : len.call(this); } }, 'length').get });
    var kept = [];
    ['localStorage', 'sessionStorage'].forEach(function (name) {
      var d = Object.getOwnPropertyDescriptor(window, name), s, mine;
      try { s = d.get.call(window); } catch (e) { return; }           // (not allowed here: the browser says so itself)
      if (!s) return;
      function item(k) { return typeof k === 'string' && !(k in SP) ? old.getItem.call(s, pre + k) : null; }
      mine = new Proxy(Object.create(SP), {
        get: function (t, k, me) { var v = item(k); return v !== null ? v : Reflect.get(t, k, me); },
        set: function (t, k, v) { if (typeof k !== 'string') return Reflect.set(t, k, v); old.setItem.call(s, pre + k, v); return true; },
        has: function (t, k) { return item(k) !== null || Reflect.has(t, k); },
        deleteProperty: function (t, k) { if (typeof k !== 'string') return Reflect.deleteProperty(t, k); old.removeItem.call(s, pre + k); return true; },
        ownKeys: function (t) { return names(s).concat(Object.getOwnPropertySymbols(t)); },
        getOwnPropertyDescriptor: function (t, k) { var v = item(k); return v !== null ? { value: v, writable: true, enumerable: true, configurable: true } : Reflect.getOwnPropertyDescriptor(t, k); },
        defineProperty: function (t, k, x) { if (typeof k !== 'string') return Reflect.defineProperty(t, k, x); old.setItem.call(s, pre + k, x.value); return true; }
      });
      reals.set(mine, s); kept.push([s, mine]);
      Object.defineProperty(window, name, { configurable: true, enumerable: true, set: d.set, get: Object.getOwnPropertyDescriptor({ get [name]() { return mine; } }, name).get });
    });
    // Another tab changed something: only this site's own is told, under its own name.
    window.addEventListener('storage', function (e) {
      if (!e.isTrusted) return;
      if (e.key !== null && e.key.indexOf(pre) !== 0) { e.stopImmediatePropagation(); return; }
      var area = kept.filter(function (x) { return x[0] === e.storageArea; })[0], key = e.key;
      if (key !== null) Object.defineProperty(e, 'key', { configurable: true, value: key.slice(pre.length) });
      if (area) Object.defineProperty(e, 'storageArea', { configurable: true, value: area[1] });
    }, true);
  })();

  /* ---- cookies set by scripts ---- */

  // WebRTC connects straight from this computer, not through the server, so a site could learn
  // its real address from it. Off unless the app's Settings allow it (the server's cookie says so).
  var cookieDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie'), ownCookies = '';
  try { ownCookies = cookieDesc.get.call(document); } catch (e) { /* no cookies here */ }
  function noRtc(win) {
    if (/(^|;\s*)__proxy_rtc=1(;|$)/.test(ownCookies)) return;
    ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection', 'RTCDataChannel', 'RTCSessionDescription', 'RTCIceCandidate'].forEach(function (n) {
      try { if (n in win) Object.defineProperty(win, n, { value: undefined, writable: true, configurable: true }); } catch (e) { /* leave it */ }
    });
    // This one connects past the server too, and cameras are for calls.
    try { delete win.WebTransport; } catch (e) { /* leave it */ }
    var no = function () { return Promise.reject(new DOMException('Permission denied', 'NotAllowedError')); };
    ['getUserMedia', 'getDisplayMedia'].forEach(function (n) { try { if (win.MediaDevices && n in win.MediaDevices.prototype) win.MediaDevices.prototype[n] = no; } catch (e) { /* leave it */ } });
    ['getUserMedia', 'webkitGetUserMedia'].forEach(function (n) { try { if (n in win.Navigator.prototype) win.Navigator.prototype[n] = function (o, ok, bad) { if (bad) bad(new DOMException('Permission denied', 'NotAllowedError')); }; } catch (e) { /* leave it */ } });
  }
  // A blank frame is there as soon as it's in the page, also as window[0].
  function bareFrames() {
    for (var i = 0; i < window.length; i++) try { if (window[i].RTCPeerConnection || window[i].WebTransport) noRtc(window[i]); } catch (e) { /* another site's frame */ }
  }
  [[Node, ['appendChild', 'insertBefore', 'replaceChild']], [Element, ['append', 'prepend', 'before', 'after', 'replaceWith', 'replaceChildren', 'insertAdjacentHTML', 'insertAdjacentElement']], [Document, ['write', 'writeln']], [DocumentFragment, ['append', 'prepend']]].forEach(function (x) {
    x[1].forEach(function (k) {
      var f = x[0].prototype[k]; if (typeof f !== 'function') return;
      x[0].prototype[k] = { f: function () { var n = window.length, r = f.apply(this, arguments); if (window.length !== n) bareFrames(); return r; } }.f;
    });
  });
  ['innerHTML', 'outerHTML'].forEach(function (k) {
    var d = Object.getOwnPropertyDescriptor(Element.prototype, k); if (!d || !d.set) return;
    Object.defineProperty(Element.prototype, k, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, v); if (window.length) bareFrames(); } });
  });
  new MutationObserver(function () { if (window.length) bareFrames(); }).observe(document, { childList: true, subtree: true });
  noRtc(window);
  // Blank frames a page makes have a WebRTC of their own.
  ['contentWindow', 'contentDocument'].forEach(function (k) {
    var d = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, k);
    if (!d || !d.get) return;
    Object.defineProperty(HTMLIFrameElement.prototype, k, { configurable: true, enumerable: d.enumerable, get: function () {
      var v = d.get.call(this);
      try { var w = k === 'contentWindow' ? v : v && v.defaultView; if (w && (w.RTCPeerConnection || w.WebTransport)) noRtc(w); } catch (e) { /* another site's frame */ }
      return v;
    } });
  });

  // Cookies the server sets are stored under /p/<site>/; do the same here, and
  // hide the proxy's own cookies from the page.
  if (cookieDesc && cookieDesc.set && siteOrigin) {
    var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    Object.defineProperty(Document.prototype, 'cookie', {
      configurable: true, enumerable: cookieDesc.enumerable,
      get: Object.getOwnPropertyDescriptor({ get cookie() {
        var at = new URL(unwrap(location.href) || base), wide = [], kept = [], names = Object.create(null), own = cookieDesc.get.call(this).split(/;\s*/).filter(function (c) {
          var kc = /^__sc~([dh])~([^~=]*)~([^~=]*)~([^=]*)=([slt]*)~([\s\S]*)$/.exec(c);
          if (kc) {
            var kh = at.hostname, kp = '/'; try { kp = decodeURIComponent(kc[3]); } catch (e) {}
            if ((kh === kc[2] || (kc[1] === 'd' && kh.slice(-kc[2].length - 1) === '.' + kc[2])) && (kc[5].indexOf('s') < 0 || at.protocol === 'https:' || /(^|\.)localhost$|^127\.0\.0\.1$/.test(kh)) &&
                (at.pathname === kp || (at.pathname.indexOf(kp) === 0 && (kp.slice(-1) === '/' || at.pathname.charAt(kp.length) === '/')))) { kept.push([kp.length, kc[4] + '=' + kc[6]]); names[kc[4]] = 1; }
            return false;
          }
          if (c.indexOf('__sd~') !== 0) return c && c.indexOf('__proxy_') !== 0;
          // One for the whole site (see siteCookies in server.js).
          var p = c.split('~'), h = at.hostname, way = '/'; try { way = decodeURIComponent(p[3] || '/'); } catch (e) {}
          if ((h === p[1] || h.slice(-p[1].length - 1) === '.' + p[1]) && (!p[2] || at.protocol === 'https:' || /(^|\.)localhost$/.test(h)) &&
              (at.pathname === way || (at.pathname.indexOf(way) === 0 && (way.slice(-1) === '/' || at.pathname.charAt(way.length) === '/')))) wide.push(p.slice(4).join('~'));
          return false;
        });
        return kept.sort(function (a, b) { return b[0] - a[0]; }).map(function (k) { return k[1]; }).concat(own.concat(wide).filter(function (c) { return !names[c.split('=')[0]]; })).join('; ');
      } }, 'cookie').get,
      set: function (v) {
        var parts = String(v).split(';').map(function (s) { return s.trim(); }).filter(Boolean);
        if (/^(__proxy_|__s[cd]~)/i.test(parts[0] || '')) return;       // the proxy's own
        var out = [parts[0]];
        var here = new URL(unwrap(location.href) || base).pathname, cut = here.lastIndexOf('/'), path = cut > 0 ? here.slice(0, cut) : '/', domain = '', safe = '', same = '', host = new URL(siteOrigin).hostname;
        parts.slice(1).forEach(function (p) {
          var key = p.split('=')[0].toLowerCase();
          if (key === 'domain') domain = p.slice(p.indexOf('=') + 1).trim().replace(/^\./, '').toLowerCase();
          if (key === 'secure') safe = 's';
          if (key === 'samesite') same = { lax: 'l', strict: 't' }[p.slice(p.indexOf('=') + 1).trim().toLowerCase()] || '';
          if (key === 'httponly') same = 'x';
          if (key === 'domain' || key === 'secure' || key === 'samesite' || key === 'partitioned') return;
          if (key === 'path') { var said = p.slice(p.indexOf('=') + 1).trim(); if (said.charAt(0) === '/') path = said; return; }
          out.push(p);
        });
        if (same === 'x') return;                                    // (a script can't set those)
        var above = domain && host.slice(-domain.length - 1) === '.' + domain;
        if (domain && domain !== host && !above) return;
        var eq = parts[0].indexOf('='), name = parts[0].slice(0, eq).trim(), whole = domain && domain.indexOf('.') > 0 && !/^[\d.]+$|:/.test(host), end = secure ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
        if (safe && !/^https:/.test(siteOrigin) && !/(^|\.)localhost$|^127\.0\.0\.1$/.test(host)) return;
        if (eq > 0 && ((/^__(secure|host)-/i.test(name) && !safe) || (/^__host-/i.test(name) && (domain || path !== '/')))) return;
        if (eq > 0) {
          // One from before, under its other name, goes.
          cookieDesc.get.call(this).split(/;\s*/).forEach(function (c) {
            var n = c.split('=')[0];
            if (whole ? n.indexOf('__sd~' + domain + '~') === 0 && n.split('~').slice(4).join('~') === name : n === name) cookieDesc.set.call(document, n + '=; Max-Age=0; Path=' + (whole ? P : P + siteOrigin + path) + end);
          });
          out[0] = ['__sc', whole ? 'd' : 'h', whole ? domain : host, encodeURIComponent(path).replace(/~/g, '%7E'), name].join('~') + '=' + safe + same + '~' + parts[0].slice(eq + 1).trim();
          out.push('Path=' + (whole ? P : P + siteOrigin + path));
        } else out.push('Path=' + P + siteOrigin + path);
        cookieDesc.set.call(this, out.join('; ') + (secure ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax'));
      },
    });
  }

  /* ---- talking to the downloaded index.html ---- */

  // When this page is shown inside index.html, tell it which site and title to
  // show in its address bar.
  // "replace" means the address changed without a new page (replaceState), so
  // index.html shouldn't add a back-button step for it.
  function report(replace) {
    if (PARENT === window) return;
    // A frame inside another site's page: that page isn't the app, and its scripts shouldn't get this.
    try { if (PARENT.location.pathname.indexOf(P) === 0) return; } catch (e) { /* the app itself */ }
    try {
      var u = location.pathname.slice(P.length).replace(/^(https?):\/*/i, '$1://') + location.search + location.hash;
      PARENT.postMessage({ type: 'simple-proxy:location', url: u, title: document.title, replace: replace === true }, '*');
    } catch (e) { /* ignore */ }
  }
  document.addEventListener('DOMContentLoaded', function () { report(); });
  window.addEventListener('load', function () { report(); setTimeout(function () { report(true); }, 1500); });
  // Some sites build the page from its address, which is different here: the page is right at first, then
  // its own script says "not found". The app is told, so it can offer another way to open it.
  (function () {
    var LOST = /\b(page|this page)\b.{0,30}\b(not|n[o\u2019']t|cannot|isn.t)\b.{0,20}\b(found|find|exist)|\b404\b/i;
    function words() { var b = document.body; return b ? (b.innerText || '').trim() : ''; }
    function lost() { var x = words(); return x.length < 600 && LOST.test(x); }
    // Everything it had is gone, and nothing came instead.
    function wiped() { return !words() && !document.querySelector('canvas, video, iframe, img, svg, input'); }
    if (PARENT === window) return;
    document.addEventListener('DOMContentLoaded', function () {
      var had = words().length > 200, empty = 0, nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0], here = function () { return location.href.replace(/(https?):\/+/g, '$1:/'); }, from = here(), n = 0;
      if (lost() || (nav && nav.responseStatus >= 400)) return;            // the site itself says so
      var look = setInterval(function () {
        if (here() !== from || ++n > 15) return clearInterval(look);
        empty = had && wiped() ? empty + 1 : 0;
        if (!lost() && empty < 4) return;
        clearInterval(look);
        try { if (PARENT.location.pathname.indexOf(P) === 0) return; } catch (e) { /* the app itself */ }
        tell({ type: 'simple-proxy:failed', lost: had ? 2 : 1, text: 'This site got lost in Full mode' });
      }, 1000);
    });
  })();
  window.addEventListener('popstate', function () { report(); });
  window.addEventListener('hashchange', function () { report(); });

  ['pushState', 'replaceState'].forEach(function (k) {
    var orig = History.prototype[k];
    var own = { [k](state, title) {
      var url = arguments[2];
      // Only an address of the same site, as in a browser. (Here every site would be allowed: they share one address.)
      if (url != null && siteOrigin) {
        var to = null; try { to = new URL(unwrap(wrap(url))); } catch (e) {}
        if (!to || to.origin !== siteOrigin) throw new DOMException("Failed to execute '" + k + "' on 'History': A history state object with URL '" + url + "' cannot be created in a document with origin '" + siteOrigin + "'.", 'SecurityError');
      }
      if (url != null) arguments[2] = wrap(url);
      var result = orig.apply(this, arguments);
      report(k === 'replaceState');
      return result;
    } };
    Object.defineProperty(History.prototype, k, { value: own[k], writable: true, enumerable: true, configurable: true });
  });

  // Keyboard shortcuts belong to index.html, even while this page has focus.
  // The keys chosen in the app's Settings (sent when the page loads); these until then.
  var appKeys = ['l', 'ArrowLeft', 'ArrowRight', 't', 'w', 'u', 'm', 'r', 'p', 'a', 'c', 's', 'v', 'f', 'i', 'k', 'b', 'e', 'o', 'd', 'g', 'n', 'z', 'x', 'j', 'y', 'h', '=', '-', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source === PARENT && d && d.type === 'simple-proxy:keys' && Array.isArray(d.keys)) appKeys = d.keys.map(String);
    // (Frames get them with what else the app says about its tab.)
  });
  document.addEventListener('keydown', function (e) {
    if (PARENT === window) return;
    var k = e.key;
    if (typeof k !== 'string') return;
    var low = k.length === 1 ? k.toLowerCase() : k;
    var pos = e.code && /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : '';
    var mine = (e.altKey && !e.ctrlKey && (appKeys.indexOf(low) >= 0 || (pos && appKeys.indexOf(pos) >= 0))) ||
      (e.ctrlKey && !e.altKey && (k === 'l' || k === 'L' || k === 'f' || k === 'F'));
    if (!mine) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    tell({ type: 'simple-proxy:key', key: k, code: e.code || '', alt: e.altKey, ctrl: e.ctrlKey, shift: e.shiftKey });
  }, true);

  // Find in page, asked for by index.html.
  function spToolsFor(W) {
    var D = W.document, realFind = W.find, q0 = '', at = 0;
    function count(q) {
      var txt = ((D.body && D.body.innerText) || '').toLowerCase(), ql = q.toLowerCase(), n = 0, i = 0;
      while ((i = txt.indexOf(ql, i)) >= 0) { n++; i += ql.length; if (n > 9999) break; }
      return n;
    }
    function find(q, back) {
      var sel = W.getSelection();
      if (!q) { q0 = ''; at = 0; try { sel.removeAllRanges(); } catch (e) {} return { n: 0, i: 0 }; }
      var n = count(q);
      if (q !== q0) { q0 = q; at = 0; back = false; try { sel.removeAllRanges(); } catch (e) {} }
      var ok = false;
      try { ok = realFind.call(W, q, false, !!back, true, false, false, false); } catch (e) {}
      if (!ok || !n) return { n: n, i: 0 };
      at = back ? (at <= 1 ? n : at - 1) : (at >= n ? 1 : at + 1);
      try {
        var rg = sel.getRangeAt(0), r = rg.getBoundingClientRect();
        if (r.top < 0 || r.bottom > W.innerHeight) (rg.startContainer.parentElement || D.body).scrollIntoView({ block: 'center' });
      } catch (e) {}
      return { n: n, i: at };
    }
    return { find: find };
  }
  var spTools = spToolsFor(window);
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source !== PARENT || !d) return;
    if (d.type === 'simple-proxy:find') PARENT.postMessage({ type: 'simple-proxy:found', r: spTools.find(String(d.q || ''), !!d.back) }, '*');
  });

  // What this page does while its tab is in the background, muting, and index.html's question before
  // it unloads the tab. (Frames of the page are told and asked through __simpleProxy.)
  /* spTab:start (copied from src/app.html by tools/build.js) */
  function spTabFor(W, away, muted) {
    var D = W.document, DP = W.Document.prototype, def = Object.defineProperty, later = W.setTimeout, every = W.setInterval, stop = W.clearInterval, awayAt = 0, quietAt = 0, quiet = false, real = {};
    ['hidden', 'webkitHidden', 'visibilityState', 'webkitVisibilityState'].forEach(function (n) {
      var d = real[n] = Object.getOwnPropertyDescriptor(DP, n), v = /State/.test(n) ? 'hidden' : true;
      if (d) def(DP, n, { configurable: true, enumerable: true, get: function () { return away && this === D ? v : d.get.call(this); } });
    });
    function setAway(v) {
      if (away === v) return;
      away = v; awayAt = W.performance.now(); quietAt = 0;
      // (When the whole window is out of sight, nothing changes for the page.)
      if (!real.hidden.get.call(D)) ['visibilitychange', 'webkitvisibilitychange'].forEach(function (n) { D.dispatchEvent(new W.Event(n, { bubbles: true })); });
      if (!v) keysBack();
    }

    /* sound */
    var players = new Set(), heard = new WeakSet(), audio = [], silenced = new WeakSet(), muteTimer = 0, MP = W.HTMLMediaElement && W.HTMLMediaElement.prototype, play = MP && MP.play;
    W.addEventListener('playing', function (e) { players.add(e.target); }, true);
    // (A sound that isn't on the page tells only itself that it's playing.)
    if (play) MP.play = function () {
      var m = this; if (!heard.has(m)) { heard.add(m); m.addEventListener('playing', function () { players.add(m); }); }
      return play.apply(m, arguments);
    };
    ['AudioContext', 'webkitAudioContext'].forEach(function (n) {
      if (typeof W[n] !== 'function') return;
      def(W, n, { writable: true, configurable: true, value: new Proxy(W[n], { construct: function (C, a, N) {
        var c = Reflect.construct(C, a, N); audio.push(c);
        if (muted) try { c.suspend(); silenced.add(c); } catch (e) {}
        return c;
      } }) });
    });
    function sounding() {
      players.forEach(function (m) { if (m.paused || m.ended) players.delete(m); });
      return Array.from(players).some(function (m) { return !m.muted && m.volume > 0; }) || audio.some(function (c) { return c.state === 'running'; });
    }
    function silence() {
      new Set(Array.from(D.querySelectorAll('video,audio')).concat(Array.from(players))).forEach(function (m) {
        if (muted && !m.muted) { m.muted = true; silenced.add(m); } else if (!muted && silenced.has(m)) { m.muted = false; silenced.delete(m); }
      });
      audio.forEach(function (c) { try { if (muted && c.state === 'running') { c.suspend(); silenced.add(c); } else if (!muted && silenced.has(c)) { c.resume(); silenced.delete(c); } } catch (e) {} });
    }
    function mute(v) { muted = v; silence(); stop.call(W, muteTimer); if (v) muteTimer = every.call(W, silence, 700); }
    if (muted) mute(true);

    /* words someone typed that are still there */
    var typedIn = new Set();
    D.addEventListener('input', function (e) { var el = e.composedPath()[0]; if (e.isTrusted && el && el.nodeType === 1) typedIn.add(el); }, true);
    function typed() {
      typedIn.forEach(function (el) { if (!el.isConnected) typedIn.delete(el); });
      return Array.from(typedIn).some(function (el) { return /^(INPUT|TEXTAREA)$/.test(el.tagName) ? !/^(range|color|search|checkbox|radio)$/.test(el.type) && !!el.value && el.value !== el.defaultValue : el.isContentEditable && !!el.textContent.trim(); });
    }

    /* the clock */
    function slow() {
      var now = W.performance.now();
      if (now < awayAt + 5000 || D.readyState !== 'complete') return false;
      if (now > quietAt + 1000) { quietAt = now; quiet = !sounding(); }
      return quiet;
    }
    W.setTimeout = function setTimeout(f, ms) {
      if (!away || !slow()) return later.apply(W, arguments);
      var a = Array.prototype.slice.call(arguments);
      a[1] = Math.max(+ms || 0, 1000 - W.performance.now() % 1000);
      return later.apply(W, a);
    };
    W.setInterval = function setInterval(f, ms) {
      if (typeof f !== 'function' || ms >= 1000) return every.apply(W, arguments);
      var a = Array.prototype.slice.call(arguments), last = 0;
      a[0] = function () {
        if (away && slow()) { var now = W.performance.now(); if (now - last < 990) return; last = now; }
        return f.apply(this, arguments);
      };
      return every.apply(W, a);
    };

    /* the keyboard: what a page in the background asked for happens when you come back, and so does the box you were typing in */
    var wish = null, left = null, keysLeft = false, winFocus = W.focus, onTouch = !!W.matchMedia && W.matchMedia('(pointer: coarse)').matches, DG = W.HTMLDialogElement && W.HTMLDialogElement.prototype, modal = DG && DG.showModal;
    ['HTMLElement', 'SVGElement', 'MathMLElement'].forEach(function (n) {
      var P = W[n] && W[n].prototype, f = P && P.focus;
      if (f) P.focus = function focus(o) { if (away) wish = [this, f, o]; else f.apply(this, arguments); };
    });
    ['HTMLInputElement', 'HTMLTextAreaElement'].forEach(function (n) {
      var P = W[n].prototype, f = P.select;
      P.select = function select() { if (away) wish = [this, f]; else f.apply(this, arguments); };
    });
    if (modal) DG.showModal = function showModal() {
      if (!away || this.inert) return modal.apply(this, arguments);
      this.inert = true; try { return modal.apply(this, arguments); } finally { this.inert = false; }
    };
    W.focus = function focus() { if (away) keysLeft = true; else winFocus.call(W); };
    D.addEventListener('focusin', function () { left = null; }, true);
    D.addEventListener('focusout', function (e) { var el = e.composedPath()[0]; if (e.isTrusted) later.call(W, function () { if (!D.hasFocus()) left = el; }); }, true);
    W.addEventListener('blur', function (e) { if (e.isTrusted && e.target === W) later.call(W, function () { if (!D.hasFocus()) keysLeft = true; }); }, true);
    function keysBack() {
      var x = wish, el = left, had = keysLeft; wish = left = null; keysLeft = false;
      try {
        if (had) winFocus.call(W);
        if (x) x[1].call(x[0], x[2]); else if (had && el && el.isConnected && !onTouch) el.focus({ preventScroll: true });
      } catch (e) {}
    }
    return { away: setAway, mute: mute, busy: function () { return sounding() ? 'sound' : typed() ? 'text' : ''; } };
  }
  function spMenuFor(W, send, real) {
    var D = W.document, add = W.EventTarget.prototype.addEventListener, drop = W.EventTarget.prototype.removeEventListener, on = false, spell = true, open = false, armed = null, at = {}, quiet = [];
    function site(u, el) { try { return String(real ? real(u, el) || '' : u || ''); } catch (e) { return String(u || ''); } }
    function href(n) {
      var h = n.href; if (h && typeof h === 'object') h = h.baseVal;                 // (a link in a drawing)
      if (!h) return '';
      try { return site(new URL(h, D.baseURI).href, n); } catch (e) { return String(h); }
    }
    // The text box an element is, or is in.
    function field(el) {
      if (!el || el.nodeType !== 1) return null;
      if (el.localName === 'textarea') return el;
      if (el.localName === 'input') return /^(button|submit|reset|checkbox|radio|file|image|range|color|hidden|date|time|month|week|datetime-local)$/i.test(el.type) ? null : el;
      if (!el.isContentEditable) return null;
      while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement;
      return el;
    }
    function marked(box, e, byKey) {
      if (box && box.value !== undefined) {
        if (box.type === 'password') return '';
        try { if (box.selectionStart !== null) return box.value.slice(box.selectionStart, box.selectionEnd); } catch (x) {}
        return String(W.getSelection() || '');
      }
      var s = W.getSelection(), words = s ? String(s) : '';
      if (!words || box || byKey) return words;
      // Marked words count when they are what was clicked.
      for (var i = 0; i < s.rangeCount; i++) if (Array.prototype.some.call(s.getRangeAt(i).getClientRects(), function (r) { return e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2; })) return words;
      return '';
    }
    function show(e) {
      var path = e.composedPath(), el = path[0], link = '', name = '', pic = '', m = null, i, n;
      if (el && el.nodeType !== 1) el = el.parentElement;
      if (!el) return;
      for (i = 0; i < path.length && !link; i++) {
        n = path[i];
        if (n.nodeType === 1 && /^(a|area)$/i.test(n.localName) && (link = href(n))) name = String(n.innerText || n.textContent || n.title || '').trim().replace(/\s+/g, ' ').slice(0, 200);
      }
      n = el.localName;
      if (n === 'img' || (n === 'input' && el.type === 'image')) pic = site(el.currentSrc || el.src, el) || (el.src ? 'made' : '');
      else if (n === 'image') pic = href(el);
      else if (n === 'canvas') pic = 'made';
      else if (n === 'video' || n === 'audio') m = el;
      if (pic && !/^https?:/i.test(pic)) pic = 'made';
      if (e.pointerType === 'touch' && !link && !pic && !m) return;                  // a long press marks words
      var byKey = !e.pointerType && e.button !== 2, box = field(el), sel = marked(box, e, byKey).slice(0, 20000);
      e.preventDefault();
      at = { el: el, box: box, media: m }; open = true;
      send({ x: e.clientX, y: e.clientY, link: link, name: name, pic: pic, alt: String(el.alt || '').slice(0, 200), sel: sel, edit: !!box,
        lock: !!box && !!(box.readOnly || box.disabled), pass: !!box && box.type === 'password', full: !!box && !!(box.value !== undefined ? box.value : box.textContent),
        media: m && { kind: n, u: /^https?:/i.test(site(m.currentSrc || m.src, m)) ? site(m.currentSrc || m.src, m) : '', paused: m.paused, muted: m.muted, loop: m.loop, controls: m.controls },
        keys: byKey, lang: String(D.documentElement.lang || '').slice(0, 20) });
    }
    add.call(W, 'contextmenu', function (e) {
      if (armed) drop.call(W, 'contextmenu', armed);
      armed = null; open = false;
      if (!on || !e.isTrusted || e.shiftKey || D.fullscreenElement) return;
      armed = function (x) { armed = null; if (x === e && !e.defaultPrevented) show(e); };
      add.call(W, 'contextmenu', armed, { once: true });
    }, true);
    // While the app's menu is open the keys are for it.
    add.call(W, 'keydown', function (e) {
      if (!open || !e.isTrusted) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!/^(Control|Shift|Alt|Meta)$/.test(e.key)) send({ key: e.key });
    }, true);
    add.call(W, 'pointerdown', function () { open = false; }, true);
    // Ctrl+P prints the page, not the app around it. (A page with a print of its own goes first.)
    add.call(W, 'keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !e.isTrusted || !/^p$/i.test(e.key)) return;
      add.call(W, 'keydown', function (x) { if (x === e && !x.defaultPrevented) { x.preventDefault(); send({ print: true }); } }, { once: true });
    }, true);
    add.call(W, 'focusin', function (e) {
      var b = spell ? null : field(e.composedPath()[0]);
      if (b && b.spellcheck) { quiet.push([b, b.getAttribute('spellcheck')]); b.spellcheck = false; }
    }, true);
    // Parts of the page the user wants gone: a style of our own hides them, also when the page makes them again.
    var parts = [], sheet = null;
    function hideParts(l) {
      parts = l.filter(function (s) { return typeof s === 'string'; });
      if (!parts.length) { if (sheet) sheet.remove(); sheet = null; return; }
      if (!sheet) { sheet = D.createElement('style'); sheet.setAttribute('data-sp-hide', ''); }
      // (One rule each: a name the browser can't read then only costs its own.) A page that a pop-up kept from scrolling scrolls again.
      sheet.textContent = parts.map(function (s) { return s === '#scroll' ? 'html,body{overflow:auto!important;position:static!important}' : s + '{display:none!important}'; }).join('\n');
      (function put() { var h = D.head || D.documentElement; if (!sheet) return; if (h) { if (!sheet.isConnected) h.appendChild(sheet); } else W.setTimeout(put, 20); })();
      D.addEventListener('DOMContentLoaded', function () { if (sheet && !sheet.isConnected) (D.head || D.documentElement).appendChild(sheet); });
    }
    // Picking one: a sheet of glass over the page finds what's under the mouse, so nothing on the page is clicked.
    var glass = null, box = null, now = null;
    function pick(v) {
      if (!v) { if (glass) glass.remove(); glass = box = now = null; return; }
      if (glass) return;
      glass = D.createElement('div'); box = D.createElement('div'); now = null;
      glass.setAttribute('style', 'all:initial;position:fixed;inset:0;width:auto;height:auto;margin:0;border:0;padding:0;background:transparent;z-index:2147483647;cursor:crosshair;display:block');
      box.setAttribute('style', 'all:initial;position:fixed;display:none;box-sizing:border-box;border:2px solid #e5484d;background:rgba(229,72,77,.18);pointer-events:none');
      glass.appendChild(box);
      var dlg = Array.prototype.slice.call(D.querySelectorAll('dialog[open]')).filter(function (x) { try { return x.matches(':modal'); } catch (e) { return false; } }).pop();
      (dlg || D.documentElement).appendChild(glass);
      if (!dlg && glass.showPopover) try { glass.setAttribute('popover', 'manual'); glass.showPopover(); } catch (e) {}
      add.call(glass, 'pointermove', function (e) { aim(e.clientX, e.clientY); });
      add.call(glass, 'click', function (e) { e.preventDefault(); e.stopPropagation(); if (!e.isTrusted) return; aim(e.clientX, e.clientY); take(); });
      add.call(glass, 'contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });
    }
    function aim(x, y) {
      glass.style.setProperty('pointer-events', 'none', 'important');
      var el = D.elementFromPoint(x, y); glass.style.removeProperty('pointer-events');
      now = el && whole(el);
      if (!now) { box.style.display = 'none'; return; }
      var r = now.getBoundingClientRect();
      box.style.display = 'block'; box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
    }
    function rooty(el) { return !el || el === D.documentElement || el === D.body; }
    // What stands on top of the page (a pop-up, a banner) goes as one piece; other things with the boxes that hold only them.
    function whole(el) {
      if (rooty(el)) return null;
      for (var p = el, top = null; !rooty(p); p = p.parentElement) if (/fixed|sticky/.test(W.getComputedStyle(p).position) || p.localName === 'dialog') top = p;
      if (top) return top;
      var r = el.getBoundingClientRect();
      for (p = el.parentElement; !rooty(p); p = p.parentElement) {
        var q = p.getBoundingClientRect();
        if (Math.abs(q.width - r.width) > 8 || Math.abs(q.height - r.height) > 8) break;
        el = p;
      }
      return el;
    }
    // A name for it that finds it again on the next visit: its id, else its classes, else its place.
    function nameOf(el) {
      var esc = function (s) { return W.CSS.escape(s); }, sure = function (s) { try { return D.querySelectorAll(s).length === 1; } catch (e) { return false; } };
      var good = function (s) { return s && s.length < 60 && !/\d{3,}|[0-9a-f]{8,}/i.test(s); };
      function own(x) {
        var id = x.getAttribute('id'), cl = Array.prototype.filter.call(x.classList, good), s;
        if (good(id) && sure('#' + esc(id))) return '#' + esc(id);
        if (cl.length) { s = x.localName + cl.slice(0, 5).map(function (c) { return '.' + esc(c); }).join(''); if (sure(s)) return s; }
        return '';
      }
      var path = [], x = el, s;
      for (; x && x !== D.documentElement; x = x.parentElement) {
        if ((s = own(x))) return [s].concat(path).join(' > ');
        if (x === D.body) { path.unshift('body'); break; }
        var same = Array.prototype.filter.call(x.parentElement ? x.parentElement.children : [x], function (y) { return y.localName === x.localName; });
        path.unshift(esc(x.localName) + (same.length > 1 ? ':nth-of-type(' + (same.indexOf(x) + 1) + ')' : ''));
      }
      return path.join(' > ');
    }
    function take() {
      if (!now) return;
      var s = nameOf(now), over = /fixed/.test(W.getComputedStyle(now).position) || now.localName === 'dialog', still = [D.documentElement, D.body].some(function (x) { return x && /hidden|clip/.test(W.getComputedStyle(x).overflowY); });
      if (now.localName === 'dialog' && now.contains(glass)) { D.documentElement.appendChild(glass); try { now.close(); } catch (e) {} }
      box.style.display = 'none'; now = null;
      send({ hide: s, scroll: over && still });
    }
    add.call(W, 'keydown', function (e) { if (glass && e.key === 'Escape' && e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); send({ hide: '' }); } }, true);
    function setSpell(v) {
      if (spell === v) return;
      spell = v;
      if (D.documentElement) D.documentElement.spellcheck = v;
      if (v) quiet.splice(0).forEach(function (q) { if (q[1] === null) q[0].removeAttribute('spellcheck'); else q[0].setAttribute('spellcheck', q[1]); });
    }
    return function (d) {
      var b = at.box, m = at.media, el = at.el, what = d.what;
      if (what === 'closed') { open = false; return; }
      if (what === 'set') { on = !!d.on; setSpell(!!d.spell); if (d.hide) hideParts(d.hide); return; }
      if (what === 'pick') { pick(!!d.on); return; }
      if (what === 'hide') { hideParts(d.hide || []); return; }
      if (what === 'picture') {
        if (!el) throw new Error('nothing there');
        if (el.localName === 'canvas') return new Promise(function (ok, no) { el.toBlob(function (x) { if (x) ok(x); else no(new Error('empty')); }); });
        return W.fetch(el.currentSrc || el.src || (el.href && el.href.baseVal)).then(function (r) { return r.blob(); });
      }
      if (m && /^(play|muted|loop|controls)$/.test(what)) { if (what === 'play') { if (m.paused) m.play(); else m.pause(); } else m[what] = !m[what]; return; }
      if (!b || !b.isConnected) return;
      b.focus({ preventScroll: true });
      if (what === 'cut') D.execCommand('delete');
      else if (what === 'all') { if (b.select) b.select(); else D.execCommand('selectAll'); }
      else if (what === 'paste') {
        // Editors that handle pasting themselves get to see it first.
        try {
          var t = new W.DataTransfer(); t.setData('text/plain', d.text);
          if (!b.dispatchEvent(new W.ClipboardEvent('paste', { clipboardData: t, bubbles: true, cancelable: true, composed: true }))) return;
        } catch (e) {}
        D.execCommand('insertText', false, d.text);
      }
    };
  }
  function spWordsFor(W, send) {
    var D = W.document, on = false, to = '', top = false, id = 1 + Math.floor(Math.random() * 1e6) * 1e6, asked = new Map(), mine = new WeakMap(), boxes = new WeakMap(), name = null;
    var wait = [], out = 0, hid = 0, timer = 0, ob = null, dirty = new Set(), dirtyT = 0, cur = null, roots = [], order = new Map(), turned = new Map(), lang = null, rtl = false;
    var INLINE = /^(A|SPAN|B|I|EM|STRONG|U|S|SMALL|SUB|SUP|MARK|FONT|ABBR|CITE|Q|LABEL|TIME|BDI|BDO|DFN|INS|DEL|BIG|ACRONYM|DATA|NOBR|WBR)$/i;
    var SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|CODE|PRE|KBD|SAMP|VAR|SVG|MATH|CANVAS|IFRAME|FRAME|OBJECT|EMBED|VIDEO|AUDIO|HEAD|LINK|META|SP-X)$/i;
    var LETTER = /\p{L}/u;
    var WIDE = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uff60]/;       // writing without spaces between words
    function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function plain(s) {
      return s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos|nbsp));/gi, function (m, n, x, w) {
        return n || x ? String.fromCodePoint(Math.min(0x10ffff, n ? +n : parseInt(x, 16))) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }[w.toLowerCase()];
      });
    }
    function skip(el) {
      if (SKIP.test(el.tagName)) return true;
      if (el === D.body || el === D.documentElement) return false;                    // (you asked for it, whatever the site prefers)
      return el.getAttribute('translate') === 'no' || el.classList.contains('notranslate') || (el.hasAttribute('contenteditable') && el.isContentEditable);
    }
    function inline(el) { try { return /^(inline|contents)$/.test(W.getComputedStyle(el).display); } catch (e) { return true; } }

    /* collecting */
    // A sentence: { nodes: [{ n: a text, s: its words, par: where it is, gap: a space in front, set: it's a whole element that stays as it is, like [12], box and ask: a note in brackets, like [citation needed], and all of its words }], blank: the spaces between them }.
    // Also a button, a hint, the title.
    function shut() { var u = cur; cur = null; if (u && u.nodes.some(function (x) { return LETTER.test(x.s) && !x.set; })) wait.push(u); }
    function take(n, set, box) {
      var k = !set && mine.get(n), s = set ? n.textContent : n.data, last;
      if (k && k.t === s) { shut(); return; }
      if (cur && !set) {                      // long paragraphs are cut at the end of a sentence
        var end = cur.nodes.filter(function (x) { return !x.set; }).pop(), big = Math.max(cur.size / 1500, cur.nodes.length / 40);
        if (big > 2.5 || (big > 1 && end && /[.!?\u3002\uff01\uff1f\u0964\u061f]["'\u201d\u2019\u300d\u300f)\]]?\s*$/.test(end.s))) shut();
      }
      if (!cur) cur = { nodes: [], size: 0, gap: false, blank: [], next: [] };
      last = cur.nodes[cur.nodes.length - 1];
      cur.nodes.push({ n: n, s: s, set: !!set, box: box, ask: box && box.textContent.trim(), par: n.parentNode, gap: cur.gap || /^\s/.test(s) || (!!last && /\s$/.test(last.s)) });
      cur.blank = cur.blank.concat(cur.next); cur.next = []; cur.size += s.length; cur.gap = false;
    }
    // Words that aren't text of the page: buttons and hints in empty boxes.
    function extras(el) {
      if (el.localName !== 'input' && el.localName !== 'textarea') return;
      var a = el.localName === 'input' && /^(submit|button|reset)$/i.test(el.type) ? (el.name ? '' : 'value') : 'placeholder', s = a && el[a], b = boxes.get(el);
      if (s && LETTER.test(s) && !(b && b.t === s)) wait.push({ el: el, attr: a, s: s });
    }
    function words(el) { for (var w = D.createTreeWalker(el, 4), l = [], n; (n = w.nextNode());) if (/[^\s[\]]/.test(n.data)) l.push(n); return l; }
    function walk(el) {
      if (el.shadowRoot) { shut(); see(el.shadowRoot); walk(el.shadowRoot); shut(); }
      for (var n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) { if (/\S/.test(n.data)) take(n); else if (cur && n.data) { cur.gap = true; cur.next.push(n); } }
        else if (n.nodeType === 1) {
          extras(n);
          if (n.localName === 'br' || skip(n)) shut();
          else if (INLINE.test(n.tagName) && inline(n)) {
            var s = n.childNodes.length < 9 ? n.textContent : '.', m;
            if (!/\S/.test(s) && !n.firstElementChild) { if (cur) { cur.gap = cur.gap || !!s; cur.next.push(n); } }          // <span>&nbsp;</span>
            else if (s.length < 20 && !LETTER.test(s) && s !== '.' && !n.querySelector('script,style,input,select,textarea,button,iframe')) take(n, true);
            else if (n.localName === 'sup' && s.length < 60 && /^\s*\[[^[\]]+\]\s*$/.test(s) && (m = words(n)).length === 1) take(m[0], false, n);
            else walk(n);
          } else { shut(); walk(n); shut(); }
        }
      }
    }
    function see(root) { if (roots.indexOf(root) < 0) roots.push(root); if (ob) ob.observe(root, { childList: true, subtree: true, characterData: true }); }
    function allowed(n) { for (var e = n.nodeType === 1 ? n : n.parentNode; e; e = e.parentNode || e.host) if (e.nodeType === 1 && skip(e)) return false; return true; }
    function changed(l) {
      l.forEach(function (m) {
        if (m.type !== 'characterData') { m.addedNodes.forEach(function (n) { if (n.nodeType === 1 || n.nodeType === 3) dirty.add(n); }); return; }
        var k = mine.get(m.target);
        if (!k || k.t !== m.target.data) dirty.add(m.target);
      });
      if (dirty.size && !dirtyT) dirtyT = setTimeout(again, 250);
    }
    function again() {
      dirtyT = 0; var l = Array.from(dirty); dirty.clear();
      if (!on) return;
      l.forEach(function (n) {
        if (!n.isConnected || !allowed(n)) return;
        cur = null;
        if (n.nodeType === 1) { extras(n); walk(n); }
        else { var k = mine.get(n); if (k && ++k.n > 8) return; if (/\S/.test(n.data)) take(n); }      // (a page that keeps putting its own back wins)
        shut();
      });
      soon(0);
    }

    /* asking for them */
    function soon(ms) { if (!timer) timer = setTimeout(pump, ms); }              // (not W's: a page without scripts has no timers)
    function html(u) {
      if (u.title || u.attr) return esc(u.s);
      function tidy(x) { return esc((x.ask || x.s).trim().replace(/\s+/g, ' ')); }
      return u.nodes.length === 1 ? tidy(u.nodes[0]) : u.nodes.map(function (x, i) { return (x.gap && i ? ' ' : '') + '<a i=' + i + '>' + tidy(x) + '</a>'; }).join('');
    }
    function pump() {
      timer = 0;
      if (!on || out >= 3) return;
      var h = W.innerHeight || 600, now = [], size = 0, most = hid || asked.size ? 5000 : 2500;
      wait = wait.filter(function (u) {
        if (u.title) { u.d = -1; return true; }
        var el = u.el || u.nodes[0].par; if (el.nodeType !== 1) el = el.host || D.body;
        if (!el || !el.isConnected) return false;
        var r = el.getBoundingClientRect();
        u.hid = !r.width && !r.height;
        u.d = u.hid ? h * 3.5 : r.top > h ? r.top - h : r.bottom < 0 ? h - r.bottom : 0;
        return true;
      });
      wait.sort(function (a, b) { return a.d - b.d; });
      // What is up to four windows away; the rest when you scroll there. Hidden parts (menus) up to a limit.
      wait = wait.filter(function (u) {
        if (now.length >= 90 || size >= most || u.d > h * 4 || (u.hid && hid > 60000)) return true;
        var s = html(u); size += s.length; if (u.hid) hid += s.length;
        asked.set(id, u); now.push([id++, s]);
        return false;
      });
      if (!now.length) return;
      out++; send({ q: now, lang: String(lang || '').slice(0, 20) });
      if (wait.length) soon(30);
    }

    /* putting them in */
    function write(n, t) { var k = mine.get(n); mine.set(n, { o: k ? k.o : n.data, t: t, n: k ? k.n : 0, made: k && k.made }); n.data = t; }
    // The translation taken apart, in its own order: [{ x: the part it belongs to (none: words between the marks), w: words, sp: the space in front }]
    function pieces(l, s) {
      var list = [], at = [-1], re = /<a i=(\d+)>|(<\/a>)|<[^>]*>|([^<]+|<)/gi, m, cut = '', fr = /^fr/.test(to), from = l.map(function (x) { return x.s; }).join('');
      // French puts spaces around « » : ; and Japanese none after a full stop, and the service keeps that.
      function tidy(w) {
        if (!fr && /[\u00ab\u00bb]|[\u00a0\u202f][:;!?]/.test(from)) w = w.replace(/(["\u201c])\s+([^"\u201c\u201d]+?)\s+(["\u201d])/g, '$1$2$3').replace(/([\p{L}\d)"\u201d])\s+(?=[:;!?,.](?:\s|$))/gu, '$1');
        return WIDE.test(from) ? w.replace(/([a-z\d)\]][.!?])(?=[A-Z][a-z])/g, '$1 ') : w;
      }
      while ((m = re.exec(s))) {
        if (m[1]) at.push(+m[1]); else if (m[2]) { if (at.length > 1) at.pop(); }
        else if (m[3]) {
          var x = l[at[at.length - 1]] || null, w = tidy(plain(m[3]).replace(/[ \t\n]+/g, ' ').trim());
          if (x && x.ask) w = w.replace(/^\[\s*|\s*\]$/g, '');
          if (cut && w.indexOf(cut) === 0) w = w.slice(cut.length).trim();
          cut = '';
          if (!w) continue;
          // An element that stays as it is keeps its own words; others that were put into it come before or after it.
          var own = x && x.set && x.s.trim().replace(/\s+/g, ' '), i = own ? w.indexOf(own) : -1, rest = i < 0 ? '' : w.slice(i + own.length);
          if (own && i < 0 && own.indexOf(w) === 0) cut = own.slice(w.length);
          if (i > 0) list.push({ x: null, w: w.slice(0, i).trim(), sp: '' });
          list.push({ x: x, w: own || w, sp: '', near: i > 0 && /\S/.test(w[i - 1]) });
          if (rest.trim()) list.push({ x: null, w: rest.trim(), sp: '', near: /^\S/.test(rest) });
        }
      }
      // The answer has a space at nearly every mark, so where they belong is worked out here.
      var quotes = 0;
      list.forEach(function (g, k) {
        var p = list[k - 1]; if (!p) return;
        var a = p.w.slice(-1), b = g.w.charAt(0), q = g.x, next = q && p.x && l.indexOf(q) === l.indexOf(p.x) + 1, was = next && !q.gap ? '' : ' ';
        quotes += p.w.split('"').length - 1;
        g.sp = g.near ? '' : q && (q.set || q.box || /^su[bp]$/i.test(q.par.nodeName)) ? (q.gap ? ' ' : '')
          : p.x && p.x.set && /\d/.test(a) && /[\p{L}\d]/u.test(b) ? was
          : WIDE.test(a) || WIDE.test(b) ? ''
          : /[,.;:!?%)\]}\u2026\u2019\u201d\u00bb\u203a\u060c\u061b\u061f\u0964]/.test(b) ? (fr && /[;:!?\u00bb]/.test(b) ? '\u00a0' : '')
          : /[(\[{\u2018\u201e\u201a\u201c\u00ab\u2039\u00bf\u00a1]/.test(a) && !(a === '\u201c' && /^(de|cs|sk|sl|hr|sr|bg|lt|lv|et|is|ka)/.test(to)) ? (fr && a === '\u00ab' ? '\u00a0' : '')
          : a === '"' || b === '"' ? (quotes % 2 ? '' : ' ')
          : /['\u2019]/.test(a) && /^(fr|it|ca)/.test(to) ? ''
          : /[-\u2010-\u2014\/\u00b7*\u00b0#@_+=~|<>\u2190-\u21ff]/.test(a + b) ? was
          : to === 'ko' && /^(?:\uc740|\ub294|\uc774|\uac00|\uc744|\ub97c|\uc758|\uc5d0|\uc5d0\uc11c|\uc5d0\uac8c|\uc640|\uacfc|\ub85c|\uc73c\ub85c|\ub3c4|\ub9cc|\uae4c\uc9c0|\ubd80\ud130|\uc785\ub2c8\ub2e4|\uc774\ub2e4|\uc774\uba70|\uc774\uace0|\uc774\ub77c\uace0|\ub77c\uace0|\uc778|\ubcf4\ub2e4|\ucc98\ub7fc)(?=[\s,.)]|$)/.test(g.w) ? ''
          : ' ';
      });
      return list;
    }
    function kid(base, n) { while (n && n.parentNode !== base) n = n.parentNode; return n; }
    // Lays the pieces out below `base`: each into its own text, link or bold word, and those in the order of the new sentence.
    // Gives what to do, or null when the page's own code may count on the order here.
    function lay(base, l, blank, list) {
      var kids = [], own = new Map(), items = [], best = new Map(), todo = [], used = new Set(), row = [], prev = null;
      l.forEach(function (x) { var c = kid(base, x.n); if (!own.has(c)) { own.set(c, []); kids.push(c); } own.get(c).push(x); });
      function join() { items = items.filter(function (it, i) { var p = items[i - 1]; if (!i || it.c || p.c) return true; it.list = p.list.concat(it.list); p.list = null; return true; }).filter(function (it) { return it.list; }); }
      list.forEach(function (g) {
        var c = g.x && kid(base, g.x.n), it = items[items.length - 1]; if (!c || c.nodeType !== 1) c = null;
        if (!it || it.c !== c) items.push(it = { c: c, list: [], size: 0 });
        it.list.push(g); it.size += g.w.length;
        if (c && (!best.has(c) || best.get(c).size < it.size)) best.set(c, it);
      });
      items.forEach(function (it) { if (it.c && best.get(it.c) !== it) it.c = null; });        // (a link can't be in two places)
      join();
      // Links without words in the translation stay behind what they came after.
      kids.forEach(function (c, i) {
        if (c.nodeType !== 1 || best.has(c)) return;
        var at = -1; for (var j = i - 1; j >= 0 && at < 0; j--) at = items.findIndex(function (it) { return kids[j].nodeType === 1 ? it.c === kids[j] : it.list.some(function (g) { return g.x && g.x.n === kids[j]; }); });
        items.splice(at + 1, 0, { c: c, list: [] });
      });
      items.forEach(function (it) {
        var sp = it.list[0] && prev ? it.list[0].sp : '';
        if (!it.c) row.push({ s: it.list.map(function (g, i) { return (i ? g.sp : sp) + g.w; }).join(''), from: it.list.map(function (g) { return g.x && g.x.n; }) });
        else {
          if (sp) { if (row.length && !row[row.length - 1].c) row[row.length - 1].s += sp; else row.push({ s: sp, from: [] }); }
          row.push({ c: it.c, list: it.list });
        }
        prev = it;
      });
      // A text node for each run of words: its own if there is one.
      var ours = new Set(kids.concat(blank.filter(function (n) { return n.parentNode === base; }))), made = false;
      row.forEach(function (r) { if (r.c) r.n = r.c; else { r.n = r.from.find(function (n) { return n && n.parentNode === base && !used.has(n); }); if (r.n) used.add(r.n); } });
      row.forEach(function (r, i) {
        if (r.n) return;
        var n = i && row[i - 1].n.nextSibling;
        if (n && n.nodeType === 3 && ours.has(n) && !used.has(n)) { r.n = n; used.add(n); } else { made = true; r.n = D.createTextNode(''); mine.set(r.n, { o: '', t: '', n: 0, made: true }); }
      });
      var now = Array.from(base.childNodes).filter(function (n) { return ours.has(n); }), stay = row.filter(function (r) { return ours.has(r.n); }).map(function (r) { return r.n; }), last = -1;
      var same = !made && stay.every(function (n) { var i = now.indexOf(n), ok = i > last; last = i; return ok; });
      if (!same) {
        for (var n = now[0]; n !== now[now.length - 1]; n = n.nextSibling) if (!ours.has(n)) return null;
        if (!kids.every(function (c) {
          if (c.nodeType !== 1 || own.get(c)[0].n === c) return true;
          for (var w = D.createTreeWalker(c, 4), n; (n = w.nextNode());) if (/\S/.test(n.data) && !own.get(c).some(function (x) { return x.n === n || (x.set && x.n.contains(n)) || (x.box && x.box.contains(n)); })) return false;
          return true;
        })) return null;
      }
      for (var i = 0; i < row.length; i++) {
        if (!row[i].c || own.get(row[i].c)[0].n === row[i].c) continue;
        var deep = lay(row[i].c, own.get(row[i].c), blank, row[i].list);
        if (!deep) return null;
        todo = todo.concat(deep);
      }
      todo.push(function () {
        row.forEach(function (r) { if (!r.c) write(r.n, r.s); });
        ours.forEach(function (n) { if (n.nodeType === 3 && !used.has(n)) write(n, ''); else if (blank.indexOf(n) >= 0) n.childNodes.forEach(function (c) { if (c.nodeType === 3) write(c, ''); }); });
        if (same) return;
        if (!order.has(base)) order.set(base, Array.from(base.childNodes));
        for (var end = now[now.length - 1].nextSibling, i = row.length - 1; i >= 0; i--) { if (row[i].n.parentNode !== base || row[i].n.nextSibling !== end) base.insertBefore(row[i].n, end); end = row[i].n; }
      });
      return todo;
    }
    // The same without moving anything: words around the links go into the nearest plain text of the sentence.
    function fit(l, list) {
      var put = l.map(function () { return ''; }), p = 0, n = l.length - 1;
      var base = l.map(function (x) { return x.par; }).find(function (q) { return l.every(function (x) { return q === x.par || q.contains(x.par); }); }) || null;
      list.forEach(function (g, k) {
        var lim = n, i = l.indexOf(g.x), par = i < 0 ? base : l[i].par, at = -1, j;
        if (i >= 0 && l[i].set) { if (g.sp && i && !l[i - 1].set) put[i - 1] += g.sp; if (i >= p) p = i + 1; return; }
        for (j = k + 1; j < list.length; j++) { var h = l.indexOf(list[j].x); if (h >= p && h !== i && l[h].par !== base) lim = Math.min(lim, h); }
        if (i >= p && i <= lim) at = i;
        else if (par) for (j = p; j <= lim && at < 0; j++) if (l[j].par === par && !l[j].set) at = j;
        if (at < 0) at = i < 0 ? Math.min(p, n) : i;
        put[at] += g.sp + g.w; if (at > p) p = at;
      });
      return put;
    }
    // Arabic, Hebrew… read from right to left: the paragraph turns with its words.
    function turn(n) {
      var el = n.nodeType === 1 ? n : n.parentNode, st;
      while (el && el.nodeType === 1 && inline(el)) el = el.parentNode;
      if (!el || el.nodeType !== 1 || el === D.body) return;
      st = W.getComputedStyle(el); if (st.direction === (rtl ? 'rtl' : 'ltr')) return;
      if (st.display === 'list-item' && el.parentNode.nodeType === 1) el = el.parentNode;
      if (!turned.has(el)) turned.set(el, el.getAttribute('dir'));
      el.setAttribute('dir', rtl ? 'rtl' : 'ltr');
    }
    function put(u, s) {
      if (u.title) { if (D.title === u.s) { name = { o: u.s, t: plain(s) }; D.title = name.t; } return; }
      if (u.attr) { if (u.el[u.attr] === u.s) { var b = boxes.get(u.el); boxes.set(u.el, { a: u.attr, o: b ? b.o : u.s, t: plain(s) }); u.el[u.attr] = plain(s); } return; }
      var l = u.nodes, n = l.length - 1, list = pieces(l, s), first = /^\s*/.exec(l[0].s)[0], last = /\s*$/.exec(l[n].s)[0], todo = null;
      if (!list.length) return;
      if (rtl || W.getComputedStyle(D.body).direction === 'rtl') turn(l[0].n);
      if (!n) { if (l[0].n.data === l[0].s) write(l[0].n, first + list.map(function (g) { return g.sp + g.w; }).join('') + last); return; }
      list[0].w = first + list[0].w; list[list.length - 1].w += last;
      if (l.every(function (x) { return x.n.isConnected && (x.set || x.n.data === x.s); })) {
        for (var base = l[0].n.parentNode; base && !l.every(function (x) { return base.contains(x.n); });) base = base.parentNode;
        todo = base && lay(base, l, u.blank, list);
      }
      if (todo) { todo.forEach(function (f) { f(); }); return; }
      fit(l, list).forEach(function (w, i) { var x = l[i]; if (!x.set && x.n.data === x.s) write(x.n, w); });        // (otherwise the page wrote something else meanwhile)
    }
    function back() {
      order.forEach(function (l, base) {
        Array.from(base.childNodes).forEach(function (n) { var k = mine.get(n); if (k && k.made) n.remove(); });
        for (var i = l.length - 1, end = null; i >= 0; i--) if (l[i].parentNode === base) { if (l[i].nextSibling !== end) base.insertBefore(l[i], end); end = l[i]; }
      });
      order.clear();
      [D].concat(roots).forEach(function (r) {
        var w = D.createTreeWalker(r, 4), n;
        while ((n = w.nextNode())) { var k = mine.get(n); if (k) { if (n.data === k.t) n.data = k.o; mine.delete(n); } }
        r.querySelectorAll('input,textarea').forEach(function (el) { var b = boxes.get(el); if (b) { if (el[b.a] === b.t) el[b.a] = b.o; boxes.delete(el); } });
      });
      turned.forEach(function (d, el) { if (d === null) el.removeAttribute('dir'); else el.setAttribute('dir', d); }); turned.clear();
      if (name && D.title === name.t) D.title = name.o;
      if (lang !== null) { if (lang) D.documentElement.lang = lang; else D.documentElement.removeAttribute('lang'); }
      name = lang = null;
    }
    function begin() {
      if (!on) return;
      if (!D.body) { D.addEventListener('DOMContentLoaded', begin, { once: true }); return; }
      if (!ob) ob = new W.MutationObserver(changed);
      see(D.documentElement);
      lang = D.documentElement.lang || ''; D.documentElement.lang = to; rtl = /^(ar|he|fa|ur|yi|ps|sd|ug|dv|ckb)/.test(to);
      if (top && LETTER.test(D.title)) wait.push({ title: true, s: D.title });
      cur = null; walk(D.body); shut(); soon(0);
    }
    W.addEventListener('scroll', function () { if (on && wait.length) soon(150); }, { capture: true, passive: true });
    return function (d) {
      if (d.run === 'start') {
        if (on && to === d.to) return;
        if (to) { if (ob) ob.disconnect(); back(); }
        to = d.to; top = !!d.top; on = true; wait = []; asked.clear(); out = hid = 0; begin();
      } else if (d.run === 'stop') { on = false; to = ''; if (ob) { ob.disconnect(); ob = null; } dirty.clear(); back(); roots = []; }
      else if (on && d.run === 'put') {
        var had = false;
        if (ob) changed(ob.takeRecords());
        d.list.forEach(function (x) { var u = asked.get(x[0]); if (!u) return; had = true; asked.delete(x[0]); if (typeof x[1] === 'string') put(u, x[1]); });
        if (ob) ob.takeRecords();                    // (what was just written here)
        if (had) { out = Math.max(0, out - 1); if (wait.length) soon(0); }
      } else if (d.run === 'fail') { on = false; to = ''; }
    };
  }
  /* spTab:end */
  var spTab = spTabFor(window, false, false), tabIs = null, spWords = null, wordsNow = null;
  // The right-click menu, spelling and printing, and translating. Until index.html says so, the browser's own menu opens.
  var spMenu = spMenuFor(window, function (m) { m.type = 'simple-proxy:menu'; tell(m, act); }, unwrap);
  function act(d) {
    if (d.what === 'print') { window.print(); return; }
    Promise.resolve().then(function () { return spMenu(d); }).then(function (v) { if (d.tid) tell({ type: 'simple-proxy:menu', tid: d.tid, v: v }); },
      function (e) { if (d.tid) tell({ type: 'simple-proxy:menu', tid: d.tid, err: String(e && e.message || e) }); });
  }
  function inside(what) {
    for (var i = 0, v = ''; !v && i < window.frames.length && i < 30; i++) try { v = what(window.frames[i].__simpleProxy) || ''; } catch (e) {}
    return v;
  }
  window.__simpleProxy.busy = function () { return spTab.busy() || inside(function (x) { return x.busy(); }); };
  window.__simpleProxy.tab = function (d) {
    tabIs = d; spTab.mute(!!d.mute); spTab.away(!!d.away);
    spMenu({ what: 'set', on: !!d.menu, spell: d.spell !== false, hide: PARENT === window.top && Array.isArray(d.hide) ? d.hide : [] }); if (Array.isArray(d.keys)) appKeys = d.keys.map(String);
    inside(function (x) { x.tab(d); });
  };
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source !== PARENT || PARENT === window || !d) return;
    if (d.type === 'simple-proxy:rest') PARENT.postMessage({ type: 'simple-proxy:rest', id: d.id, v: window.__simpleProxy.busy() }, '*');
    if (d.type === 'simple-proxy:tab') window.__simpleProxy.tab(d);
    if (d.type === 'simple-proxy:do') (/^(print|pick|hide)$/.test(d.what) ? act : acting || act)(d);
    if (d.type === 'simple-proxy:words') window.__simpleProxy.words(d);
  });
  window.__simpleProxy.words = function (d) {
    wordsNow = d.run === 'start' ? d : d.run === 'stop' ? null : wordsNow;
    if (!spWords) spWords = spWordsFor(window, function (m) { m.type = 'simple-proxy:words'; tell(m); });
    spWords(outer ? Object.assign({}, d, { top: false }) : d);
    inside(function (x) { x.words(d); });
  };
  // The same for a frame that loads later.
  window.addEventListener('load', function (e) { if (tabIs && e.target && e.target.tagName === 'IFRAME') inside(function (x) { x.tab(tabIs); if (wordsNow) x.words(wordsNow); }); }, true);

  // Dark websites, asked for by index.html (or by the page around this one).
  /* spDark:start (copied from src/app.html by tools/build.js) */
  function spDarkFor(W, tell) {
    var D = W.document, gcs = W.getComputedStyle.bind(W), on = false, nested = false, state = '', st = null, timers = [], ob = null, todo = [], scanT = 0;
    var BACK = 'filter:invert(1) hue-rotate(180deg) contrast(1.25)!important', INV = 'filter:invert(.9) hue-rotate(180deg)!important', NONE = 'filter:none!important';
    var MEDIA = 'img,video,canvas,embed,object,svg image,[data-sp-dk]';
    function rgba(c) { var m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?/.exec(c || ''); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; }
    function lum(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }
    // What the page looks like now, from the colors behind 24 points of it: 'light', 'dark' or 'media'.
    function look() {
      var light = 0, dark = 0, media = 0, w = W.innerWidth, h = W.innerHeight, x, y;
      var canvasDark = /dark/.test(gcs(D.documentElement).colorScheme || '') && W.matchMedia('(prefers-color-scheme: dark)').matches;
      for (y = 0; y < 4; y++) for (x = 0; x < 6; x++) {
        var el = D.elementFromPoint(w * (x + 0.5) / 6, h * (y + 0.5) / 4), c = null;
        if (el && /^(IMG|VIDEO|CANVAS|IFRAME|EMBED|OBJECT)$/.test(el.tagName)) { media++; continue; }
        // Below its own box, the body's color still covers the window when <html> has none.
        if (!el || el === D.documentElement) { c = el && rgba(gcs(el).backgroundColor); el = c && c[3] > 0.5 ? el : D.body; c = null; }
        for (; el; el = el.parentElement) {
          var s = gcs(el); c = rgba(s.backgroundColor); if (c && c[3] > 0.5) break; c = null;
          if (s.backgroundImage !== 'none' && el.clientWidth > w / 3) { var tc = rgba(s.color); c = tc && lum(tc) > 0.6 ? [0, 0, 0] : tc && lum(tc) < 0.35 ? [255, 255, 255] : null; if (c) break; }
        }
        if (c ? lum(c) > 0.45 : !canvasDark) light++; else dark++;
      }
      if (media > 14) return 'media';
      // A dark top on a white page that goes on below it (python.org) is still a light page.
      var bg = [D.body, D.documentElement].map(function (e) { return rgba(gcs(e).backgroundColor); }).find(function (q) { return q && q[3] > 0.5; });
      if (light > 4 && bg && lum(bg) > 0.85 && D.documentElement.scrollHeight > h * 1.3) return 'light';
      return light >= dark ? 'light' : 'dark';
    }
    function css() {
      // The white base below is our own: look at the page's colors without it.
      var mine = !!st && !!st.sheet && /background-color:#fff/.test(st.textContent);
      if (mine) st.sheet.disabled = true;
      var root = D.documentElement, clear = [root, D.body].every(function (e) { var c = e && rgba(gcs(e).backgroundColor); return !c || c[3] < 0.05; });
      if (mine) st.sheet.disabled = false;
      var back = MEDIA + '{' + BACK + '}[data-sp-dk] :is(' + MEDIA + '){' + NONE + '}[data-sp-lt]{' + NONE + '}' +
        ':fullscreen,:fullscreen :is(' + MEDIA + '){' + NONE + '}';
      if (nested) return state === 'inv' ? back : 'html{' + BACK + '}';
      return 'html{' + INV + (clear ? ';background-color:#fff!important' : '') + ';scrollbar-color:#6d717a #1c1e22}html>body{scrollbar-color:auto}' + back + 'dialog:modal,[popover]:popover-open{' + INV + '}';
    }
    function put(s) {
      if (s !== state) { state = s; if (tell) tell(s); }
      if (!nested && s !== 'inv') { if (st) { st.remove(); st = null; } return; }
      if (!st) { st = D.createElement('style'); st.setAttribute('data-sp-dark', ''); }
      var t = css(); if (st.textContent !== t) st.textContent = t;
      if (!st.isConnected) (D.head || D.documentElement).appendChild(st);
      watch();
    }
    function check() {
      if (!on || !D.body || !D.body.childElementCount || !W.innerWidth) return false;
      put(look() === 'light' ? 'inv' : 'nat');
      return true;
    }
    // Small icons stay turned around with the text; boxes with a background picture are turned back.
    function scan(root) {
      if (!root.querySelectorAll) return;
      var list = Array.prototype.slice.call(root.querySelectorAll('*'), 0, 3000); if (root.nodeType === 1) list.unshift(root);
      var area = W.innerWidth * W.innerHeight;
      list.forEach(function (el) {
        if (el === D.documentElement || el === D.body) return;
        if (el.tagName === 'IMG') {
          var small = (el.clientWidth && el.clientWidth <= 40 && el.clientHeight <= 40) || (/\.svg([?#]|$)/i.test(el.src || '') && el.clientHeight < 90);
          if (small !== el.hasAttribute('data-sp-lt')) { if (small) el.setAttribute('data-sp-lt', ''); else el.removeAttribute('data-sp-lt'); }
          return;
        }
        if (el.hasAttribute('data-sp-dk') || !/url\(/.test(gcs(el).backgroundImage)) return;
        var w = el.offsetWidth, h = el.offsetHeight;
        if (w > 40 && h > 40 && !(w * h > area * 0.6 && (el.textContent || '').length > 400)) el.setAttribute('data-sp-dk', '');
      });
    }
    function scanSoon(n) {
      if (todo.length < 40) todo.push(n); else todo = [D];
      if (!scanT) scanT = setTimeout(function () { scanT = 0; var l = todo; todo = []; if (on && st) l.forEach(scan); }, 700);
    }
    function watch() {
      if (ob || !D.body) return;
      scanSoon(D);
      ob = new MutationObserver(function (l) { l.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) scanSoon(n); }); }); });
      ob.observe(D.body, { childList: true, subtree: true });
    }
    function later(ms) { timers.push(setTimeout(check, ms)); }
    return function (v, known, inside) {
      nested = !!inside;
      if (!!v === on) { if (on) check(); return; }
      on = !!v;
      timers.forEach(clearTimeout); timers = [];
      if (!on) { if (st) st.remove(); st = null; state = ''; if (ob) ob.disconnect(); ob = null; return; }
      if (known === 'inv' && !nested) put('inv');        // the site was light last time: no white flash
      if (!check()) {
        var n = 0, first = setInterval(function () { if (!on || check() || ++n > 80) clearInterval(first); }, 50);
        D.addEventListener('DOMContentLoaded', check);
      }
      W.addEventListener('load', function () { check(); later(600); });
      later(900); later(2500); later(6000);
    };
  }
  /* spDark:end */
  var darkState = '';
  var spDark = spDarkFor(window, function (v) {
    darkState = v;
    if (PARENT !== window) PARENT.postMessage({ type: 'simple-proxy:dark', v: v }, '*');
    darkInside();
  });
  var darkIs = false;
  function darkInside() {
    for (var i = 0; i < window.frames.length && i < 30; i++) try { window.frames[i].postMessage({ type: 'simple-proxy:dark', on: darkIs, inside: darkState === 'inv' }, location.origin); } catch (e) {}
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source !== PARENT || PARENT === window || !d || d.type !== 'simple-proxy:dark' || typeof d.on !== 'boolean') return;
    darkIs = d.on;
    spDark(d.on, String(d.known || ''), !!d.inside);
    darkInside();
  });
  window.addEventListener('load', function () { if (darkIs) { darkInside(); setTimeout(darkInside, 1500); } });

  // Alt+I in index.html: developer tools (Eruda) in this page, loaded through the proxy.
  var eruda = 0, erudaShown = false;
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source !== PARENT || !d || d.type !== 'simple-proxy:inspect' || String(d.src).indexOf('https://') !== 0) return;
    if (eruda === 1) return;
    if (eruda === 2 && window.eruda) { erudaShown = !erudaShown; try { if (erudaShown) window.eruda.show(); else window.eruda.hide(); } catch (err) {} return; }
    eruda = 1;
    var note = function (text) { try { PARENT.postMessage({ type: 'simple-proxy:note', text: text }, '*'); } catch (err) {} };
    note('Loading inspect tools…');
    // In a sandboxed frame, just reading navigator.serviceWorker throws and stops the tools.
    try { navigator.serviceWorker; } catch (err) { try { delete Navigator.prototype.serviceWorker; } catch (x) {} }
    var s = document.createElement('script');
    s.src = wrap(String(d.src));
    s.onload = function () {
      try {
        var tool = window.eruda;
        if (!tool || typeof tool.init !== 'function') throw new Error('not loaded');
        // Shadow DOM keeps the page's styles out; some pages break it, so try without too.
        try { tool.init({ useShadowDom: true }); } catch (err) { try { tool.destroy(); } catch (x) {} tool.init({ useShadowDom: false }); }
        tool.show(); eruda = 2; erudaShown = true;
      } catch (err) { eruda = 0; note('Inspect tools could not start on this page (' + String(err && err.message || err).slice(0, 80) + ').'); }
    };
    s.onerror = function () { eruda = 0; note('Could not load the inspect tools.'); };
    (document.body || document.documentElement).appendChild(s);
  });

  /* ---- links and forms ---- */

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h = a.getAttribute('href');
    var w = wrapLink(h);
    if (w !== h) oSetAttr.call(a, 'href', w);
  }, true);

  document.addEventListener('submit', function (e) {
    var f = e.target;
    var act = f.getAttribute('action');
    if (act == null || act === '') return;
    var w = wrapLink(act);
    if (w !== act) oSetAttr.call(f, 'action', w);
  }, true);

  // Elements that scripts add later (for example with innerHTML).
  function fix(el) {
    if (!el || el.nodeType !== 1) return;
    ['src', 'href', 'action', 'poster', 'formaction'].forEach(function (attr) {
      var v = el.getAttribute(attr);
      if (v) { var w = el.localName === 'base' ? wrap(v) : wrapLink(v); if (w !== v) oSetAttr.call(el, attr, w); }
    });
    var ss = el.getAttribute('srcset');
    if (ss) { var w2 = wrapSrcset(ss); if (w2 !== ss) oSetAttr.call(el, 'srcset', w2); }
  }
  var SEL = '[src],[href],[action],[poster],[formaction],[srcset]';
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      if (m.type === 'attributes') fix(m.target);
      else m.addedNodes.forEach(function (n) {
        fix(n);
        if (n.querySelectorAll) n.querySelectorAll(SEL).forEach(fix);
      });
    });
  }).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['src', 'href', 'action', 'poster', 'formaction', 'srcset'],
  });

  // The app is around the page, but to the page it's the outermost one, as it would be in a tab.
  if (PARENT !== window && !outer) ['parent', 'frameElement'].forEach(function (k) {
    var v = k === 'parent' ? window : null;
    try { Object.defineProperty(window, k, { configurable: true, enumerable: true, get: function () { return v; }, set: function (x) { v = x; } }); } catch (e) { /* leave it */ }
  });
  // The page you came from, by its own address: the whole of it on the same site, else only the site's name.
  var refDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'referrer');
  if (refDesc && refDesc.get) Object.defineProperty(Document.prototype, 'referrer', { configurable: true, enumerable: true, get: Object.getOwnPropertyDescriptor({ get referrer() {
    var r = refDesc.get.call(this), u;
    if (!r || r.indexOf(location.origin + P) !== 0) return '';
    try { u = new URL(unwrap(r)); } catch (e) { return ''; }
    return u.origin === siteOrigin ? u.href : /^https:/.test(u.href) && /^http:/.test(siteOrigin) ? '' : u.origin + '/';
  } }, 'referrer').get });
})();
