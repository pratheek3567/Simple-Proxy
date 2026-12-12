/* Injected into every proxied page. Sends links, requests and WebSockets that
   JavaScript creates through the proxy too. */
(function () {
  if (window.__simpleProxy) return;
  window.__simpleProxy = true;

  var P = '/p/';
  var base = location.pathname.slice(P.length).replace(/^(https?):\/*/i, '$1://') + location.search;
  var siteOrigin;
  try { siteOrigin = new URL(base).origin; } catch (e) { siteOrigin = ''; }
  var SKIP = /^(data:|blob:|javascript:|mailto:|tel:|about:|#)/i;

  function wrap(u) {
    if (u == null) return u;
    var s = String(u);
    if (SKIP.test(s)) return u;
    if (s.indexOf(P) === 0 || s.indexOf(location.origin + P) === 0) return u;
    var abs;
    try { abs = new URL(s, base); } catch (e) { return u; }
    // A script built the URL from location.origin (the proxy's own address).
    if (abs.origin === location.origin) abs = new URL(abs.pathname + abs.search + abs.hash, base);
    if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return u;
    return P + abs.href;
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
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + P + abs.href;
  }

  /* ---- network requests made by scripts ---- */

  var oFetch = window.fetch;
  if (oFetch) {
    window.fetch = function (input, init) {
      try {
        if (typeof input === 'string' || input instanceof URL) input = wrap(String(input));
        else if (input && input.url) input = new Request(wrap(input.url), input);
      } catch (e) { /* leave it alone */ }
      return oFetch.call(this, input, init);
    };
  }

  var oOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    arguments[1] = wrap(url);
    return oOpen.apply(this, arguments);
  };

  var oWinOpen = window.open;
  window.open = function (url) {
    if (url) arguments[0] = wrap(url);
    return oWinOpen.apply(this, arguments);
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
    var Wrapped = function (url, opts) {
      var args = Array.prototype.slice.call(arguments);
      args[0] = fix(url);
      return new (Function.prototype.bind.apply(Orig, [null].concat(args)))();
    };
    Wrapped.prototype = Orig.prototype;
    Object.getOwnPropertyNames(Orig).forEach(function (k) {
      if (/^[A-Z_]+$/.test(k)) try { Wrapped[k] = Orig[k]; } catch (e) { /* read-only */ }
    });
    window[name] = Wrapped;
  }
  wrapClass('WebSocket', wrapWs);
  wrapClass('EventSource', wrap);
  wrapClass('Worker', wrap);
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
  ].forEach(function (p) { hook(window[p[0]], p[1], wrap); });
  hook(window.HTMLImageElement, 'srcset', wrapSrcset);
  hook(window.HTMLSourceElement, 'srcset', wrapSrcset);

  var URL_ATTRS = { src: 1, href: 1, action: 1, poster: 1, formaction: 1, data: 1 };
  var oSetAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    var n = String(name).toLowerCase();
    // SVG's <use href="#icon"> and similar keep working because "#..." is skipped.
    if (URL_ATTRS[n] && !(n === 'data' && this.tagName !== 'OBJECT')) value = wrap(value);
    else if (n === 'srcset') value = wrapSrcset(value);
    return oSetAttr.call(this, name, value);
  };

  /* ---- cookies set by scripts ---- */

  // Cookies the server sets are stored under /p/<site>/; do the same here, and
  // hide the proxy's own cookies from the page.
  var cookieDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  if (cookieDesc && cookieDesc.set && siteOrigin) {
    var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    Object.defineProperty(Document.prototype, 'cookie', {
      configurable: true, enumerable: cookieDesc.enumerable,
      get: function () {
        return cookieDesc.get.call(this).split(/;\s*/).filter(function (c) {
          return c && c.indexOf('__proxy_') !== 0;
        }).join('; ');
      },
      set: function (v) {
        var parts = String(v).split(';').map(function (s) { return s.trim(); }).filter(Boolean);
        var out = [parts[0]];
        var path = '/';
        parts.slice(1).forEach(function (p) {
          var key = p.split('=')[0].toLowerCase();
          if (key === 'domain' || key === 'secure' || key === 'samesite' || key === 'partitioned') return;
          if (key === 'path') { path = p.slice(p.indexOf('=') + 1) || '/'; return; }
          out.push(p);
        });
        out.push('Path=' + P + siteOrigin + (path.charAt(0) === '/' ? path : '/' + path));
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
    if (window.parent === window) return;
    try {
      var u = location.pathname.slice(P.length).replace(/^(https?):\/*/i, '$1://') + location.search + location.hash;
      window.parent.postMessage({ type: 'simple-proxy:location', url: u, title: document.title, replace: replace === true }, '*');
    } catch (e) { /* ignore */ }
  }
  document.addEventListener('DOMContentLoaded', function () { report(); });
  window.addEventListener('load', function () { report(); setTimeout(function () { report(true); }, 1500); });
  window.addEventListener('popstate', function () { report(); });
  window.addEventListener('hashchange', function () { report(); });

  ['pushState', 'replaceState'].forEach(function (k) {
    var orig = history[k];
    history[k] = function (state, title, url) {
      if (url != null) arguments[2] = wrap(url);
      var result = orig.apply(this, arguments);
      report(k === 'replaceState');
      return result;
    };
  });

  // Keyboard shortcuts belong to index.html, even while this page has focus.
  // The keys chosen in the app's Settings (sent when the page loads); these until then.
  var appKeys = ['l', 'ArrowLeft', 'ArrowRight', 't', 'w', 'u', 'm', 'r', 'p', 'a', 'c', 's', 'v', 'f', 'i', 'k', 'b', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source === window.parent && d && d.type === 'simple-proxy:keys' && Array.isArray(d.keys)) appKeys = d.keys.map(String);
  });
  document.addEventListener('keydown', function (e) {
    if (window.parent === window) return;
    var k = e.key;
    if (typeof k !== 'string') return;
    var low = k.length === 1 ? k.toLowerCase() : k;
    var pos = e.code && /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : '';
    var mine = (e.altKey && !e.ctrlKey && (appKeys.indexOf(low) >= 0 || (pos && appKeys.indexOf(pos) >= 0))) ||
      (e.ctrlKey && !e.altKey && (k === 'l' || k === 'L' || k === 'f' || k === 'F'));
    if (!mine) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    window.parent.postMessage({ type: 'simple-proxy:key', key: k, code: e.code || '', alt: e.altKey, ctrl: e.ctrlKey, shift: e.shiftKey }, '*');
  }, true);

  // Find in page and filling in a saved login, asked for by index.html.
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
    function shown(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
    function put(el, v) {
      if (!el || v == null) return;
      try { el.focus(); } catch (e) {}
      Object.getOwnPropertyDescriptor(W.HTMLInputElement.prototype, 'value').set.call(el, String(v));
      el.dispatchEvent(new W.Event('input', { bubbles: true }));
      el.dispatchEvent(new W.Event('change', { bubbles: true }));
    }
    function fill(user, pass) {
      var ins = [].slice.call(D.querySelectorAll('input')).filter(shown);
      var pw = ins.filter(function (el) { return (el.type || '').toLowerCase() === 'password'; })[0] || null;
      var texts = ins.filter(function (el) { return /^(text|email|tel|)$/i.test(el.getAttribute('type') || ''); });
      var u = null;
      if (pw) { for (var i = texts.length - 1; i >= 0; i--) if (texts[i].compareDocumentPosition(pw) & 4) { u = texts[i]; break; } }
      else u = texts.filter(function (el) { return /user|email|login|account|name/i.test([el.name, el.id, el.autocomplete, el.placeholder].join(' ')); })[0] || texts[0] || null;
      if (user) put(u, user);
      if (pass) put(pw, pass);
      return { user: !!(u && user), pass: !!(pw && pass) };
    }
    return { find: find, fill: fill };
  }
  var spTools = spToolsFor(window);
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source !== window.parent || !d) return;
    if (d.type === 'simple-proxy:find') window.parent.postMessage({ type: 'simple-proxy:found', r: spTools.find(String(d.q || ''), !!d.back) }, '*');
    else if (d.type === 'simple-proxy:fill') window.parent.postMessage({ type: 'simple-proxy:filled', r: spTools.fill(d.user, d.pass) }, '*');
  });

  // Alt+I in index.html: developer tools (Eruda) in this page, loaded through the proxy.
  var eruda = 0, erudaShown = false;
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.source !== window.parent || !d || d.type !== 'simple-proxy:inspect' || String(d.src).indexOf('https://') !== 0) return;
    if (eruda === 1) return;
    if (eruda === 2 && window.eruda) { erudaShown = !erudaShown; try { if (erudaShown) window.eruda.show(); else window.eruda.hide(); } catch (err) {} return; }
    eruda = 1;
    var note = function (text) { try { window.parent.postMessage({ type: 'simple-proxy:note', text: text }, '*'); } catch (err) {} };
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
    var w = wrap(h);
    if (w !== h) oSetAttr.call(a, 'href', w);
  }, true);

  document.addEventListener('submit', function (e) {
    var f = e.target;
    var act = f.getAttribute('action');
    if (act == null || act === '') return;
    var w = wrap(act);
    if (w !== act) oSetAttr.call(f, 'action', w);
  }, true);

  // Elements that scripts add later (for example with innerHTML).
  function fix(el) {
    if (!el || el.nodeType !== 1) return;
    ['src', 'href', 'action', 'poster', 'formaction'].forEach(function (attr) {
      var v = el.getAttribute(attr);
      if (v) { var w = wrap(v); if (w !== v) oSetAttr.call(el, attr, w); }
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
})();
