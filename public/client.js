/* Injected into every proxied page. Sends links that JavaScript creates
   through the proxy too. */
(function () {
  if (window.__simpleProxy) return;
  window.__simpleProxy = true;

  var P = '/p/';
  var base = location.pathname.slice(P.length).replace(/^(https?):\/*/i, '$1://') + location.search;

  function wrap(u) {
    if (u == null) return u;
    var s = String(u);
    if (/^(data:|blob:|javascript:|mailto:|tel:|about:|#)/i.test(s)) return u;
    if (s.indexOf(P) === 0 || s.indexOf(location.origin + P) === 0) return u;
    var abs;
    try { abs = new URL(s, base); } catch (e) { return u; }
    // A script built the URL from location.origin (the proxy's own address).
    if (abs.origin === location.origin) abs = new URL(abs.pathname + abs.search + abs.hash, base);
    if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return u;
    return P + abs.href;
  }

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

  // When this page is shown inside the downloaded index.html, tell it which
  // site and title to show in its address bar.
  function report() {
    if (window.parent === window) return;
    try {
      var u = location.pathname.slice(P.length).replace(/^(https?):\/*/i, '$1://') + location.search + location.hash;
      window.parent.postMessage({ type: 'simple-proxy:location', url: u, title: document.title }, '*');
    } catch (e) { /* ignore */ }
  }
  document.addEventListener('DOMContentLoaded', report);
  window.addEventListener('load', report);
  window.addEventListener('popstate', report);
  window.addEventListener('hashchange', report);

  ['pushState', 'replaceState'].forEach(function (k) {
    var orig = history[k];
    history[k] = function (state, title, url) {
      if (url != null) arguments[2] = wrap(url);
      var result = orig.apply(this, arguments);
      report();
      return result;
    };
  });

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h = a.getAttribute('href');
    var w = wrap(h);
    if (w !== h) a.setAttribute('href', w);
  }, true);

  document.addEventListener('submit', function (e) {
    var f = e.target;
    var act = f.getAttribute('action');
    if (act == null || act === '') return;
    var w = wrap(act);
    if (w !== act) f.setAttribute('action', w);
  }, true);

  // Elements that scripts add later.
  function fix(el) {
    if (!el || el.nodeType !== 1) return;
    ['src', 'href', 'action', 'poster'].forEach(function (attr) {
      var v = el.getAttribute(attr);
      if (v) { var w = wrap(v); if (w !== v) el.setAttribute(attr, w); }
    });
  }
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      if (m.type === 'attributes') fix(m.target);
      else m.addedNodes.forEach(function (n) {
        fix(n);
        if (n.querySelectorAll) n.querySelectorAll('[src],[href],[action],[poster]').forEach(fix);
      });
    });
  }).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href', 'action', 'poster'],
  });
})();
