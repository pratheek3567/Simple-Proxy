  /* ------------------------------------------------- the help chat: doing things, this page, other questions */
  // The round ? at the bottom right, and whether it answers questions about other things too.
  var KEY_HELPBTN = 'simpleProxyCurl.helpBtn', KEY_HELPWEB = 'simpleProxyCurl.helpWeb';
  var helpBtnOn = load(KEY_HELPBTN) !== '0', helpWebOn = load(KEY_HELPWEB) !== '0', helpUndo = null, helpAbout = '', helpFlashing = 0;
  function drawHelpBtn() { $('helpBtn').hidden = !helpBtnOn || helpOpen || $('chrome').hidden; $('helpBtn').title = 'Ask for help' + keyHint('help'); }
  $('helpBtnToggle').checked = helpBtnOn;
  $('helpBtnToggle').addEventListener('change', function () { helpBtnOn = this.checked; store(KEY_HELPBTN, helpBtnOn ? null : '0'); drawHelpBtn(); });
  $('helpWebToggle').checked = helpWebOn;
  $('helpWebToggle').addEventListener('change', function () { helpWebOn = this.checked; store(KEY_HELPWEB, helpWebOn ? null : '0'); drawHelpNote(); });
  function drawHelpNote() { $('helpNote').textContent = helpWebOn ? 'Answers can be wrong. Questions about other things are looked up on Wikipedia and Wikidata.' : 'Answered on this computer. Answers can be wrong.'; }
  drawHelpNote();

  /* ---- a red box around something, for 2 seconds ---- */
  function helpFlash(e) {
    var old = $('helpFlash'); if (old) old.remove();
    var r = e && e.getBoundingClientRect();
    if (!r || !r.width) return false;
    var d = document.createElement('div'), my = ++helpFlashing, end = Date.now() + 2000, box = $('helpBox'), b = box.getBoundingClientRect();
    d.id = 'helpFlash'; document.body.appendChild(d);
    // The chat steps aside while it's over what's shown.
    if (helpOpen && r.right > b.left - 8 && r.left < b.right && r.bottom > b.top - 8 && r.top < b.bottom) box.classList.add('aside');
    (function at() {
      if (my !== helpFlashing) return;
      if (Date.now() > end || !e.isConnected) { d.remove(); box.classList.remove('aside'); return; }
      var r = e.getBoundingClientRect(), p = 6;
      d.style.left = Math.max(2, r.left - p) + 'px'; d.style.top = Math.max(2, r.top - p) + 'px';
      d.style.width = Math.min(innerWidth - 4, r.right + p) - Math.max(2, r.left - p) + 'px'; d.style.height = Math.min(innerHeight - 4, r.bottom + p) - Math.max(2, r.top - p) + 'px';
      requestAnimationFrame(at);
    })();
    return true;
  }
  // Goes to where a topic is and flashes it. Without a place of its own: its tile under Tools, or its shortcut.
  var HELP_AT = { 'Bookmarks': '#starBtn', 'History': '@history', 'VPN': '#vpnBtn', 'Games': '#gamesBtn', 'Settings': '#setBtn', 'Home': '#homeBtn', 'New tab': '#newTab', 'Close tab': '@tab', 'Pin a tab': '@tab',
    'Close other tabs': '@tab', 'Mute a tab': '@tab', 'Import session': '#barBtn', 'Full reset': '.spane [data-reset]', 'Private mode': '.spane .modes', 'Full mode': '.spane .modes', 'Private or Full': '.spane .modes',
    'A site that doesn\u2019t work': '@fix', 'Print': '@print', 'Full screen': '@full', 'Get Simple Proxy': '#verText', 'Updates': '#updBtn', 'Keyboard shortcuts': '#keyList', 'This help': '#helpBtnToggle' };
  function helpSpot(t) {
    var at = HELP_AT[t.name] || '', e = helpEl(t), a = at[0] === '@' ? at.slice(1) : t.x.key, tile = a && TOOLS.some(function (x) { return x[0] === a; });
    if (t.x.go === '*games' && !at) return { say: 'on the Games page', go: function () {
      openGames(); return [].filter.call(document.querySelectorAll('#gamesList .gcard'), function (c) { return c.querySelector('h3').textContent === t.name; })[0];
    } };
    if (at === '@tab') return { say: 'on the tab itself: right-click it', go: function () { var n = active(); return n && n.el; } };
    if (at === '@history') return { say: 'on the home screen', go: function () { leaveOverlays(); showHome(); var h = $('clearHistory').closest('.head'); h.scrollIntoView({ block: 'center' }); return h; } };
    if (at && at[0] !== '@') e = document.querySelector(at);
    if (e && !e.closest('.spane')) return { say: 'in the toolbar at the top', go: function () { if (full) setFull(false); return e; } };
    if (e) return { say: 'in ' + helpPath(t, e), go: function () { openSettings(e.closest('.spane').dataset.pane); var s = e.closest('.srow') || (/^(skins|hideSlot)$/.test(e.id) ? e.closest('.scard') : e); s.scrollIntoView({ block: 'center' }); return s; } };
    if (tile) return { say: 'under Tools, the four squares in the toolbar', go: function () { leaveOverlays(); closeSettings(); if (full) setFull(false); openTools(); return document.querySelector('#toolTiles [data-tool="' + a + '"]'); } };
    if (t.x.key) return { say: 'in Settings \u2192 Keyboard shortcuts', go: function () { openSettings('keys'); var k = document.querySelector('#keyList [data-act="' + t.x.key + '"]'); if (k) k.scrollIntoView({ block: 'center' }); return k; } };
    if (t.x.go) return { say: 'in ' + helpPane(t.x.go), go: function () { openSettings(t.x.go); return document.querySelector('#snav [data-pane=' + t.x.go + ']'); } };
    return null;
  }
  function helpShow(t) {
    return ['Show me where', function () { helpAside(); var s = helpSpot(t), e = s && s.go(); drawHelpBtn(); if (!e || !helpFlash(e)) helpSay(s ? 'It\u2019s ' + s.say + ', but it isn\u2019t on the screen right now.' : 'There\u2019s no place for that in Simple Proxy.', []); }];
  }

  /* ---- doing it ---- */
  function helpSet(id, on) {
    var e = $(id), was = e.checked; if (was === on) return null;
    e.click(); return e.checked === on ? function () { if (e.checked !== was) e.click(); } : null;
  }
  // What happened, with a way back.
  function helpDone(text, undo) {
    helpUndo = undo || null;
    helpSay(text, undo ? [['Undo', helpBack]] : []);
  }
  function helpBack() { var u = helpUndo; helpUndo = null; if (!u) { helpSay('There\u2019s nothing to undo.', []); return; } u(); helpSay('It\u2019s back to how it was.', []); }
  function helpFlip(t, on) {
    return ['Do it for me', function () {
      var back = helpSet(t.el, on);
      if (back) helpDone('Done. ' + t.name + ' is ' + (on ? 'on' : 'off') + ' now.' + (!on && t.x.off ? ' ' + t.x.off : ''), back);
      else helpSay('That didn\u2019t work from here. You can do it yourself: it\u2019s in ' + helpPath(t) + '.', [helpShow(t)]);
    }];
  }
  // Things a topic does without a switch.
  function helpRun(t) {
    var n = t.name, x = t.x, own = x.go === '*games' && OWNER_GAMES.filter(function (g) { return g.name === n; })[0];
    if (own) return ['Open it', function () { window.open(own.site, '_blank', 'noopener'); helpSay(n + ' is opening in a new browser tab.', []); }];
    if (n === 'History') return ['Clear it for me', function () { helpPut(helpAskFirst('That deletes your history: ' + plural(visits.length, 'page', 'pages') + '. Should I?', 'Yes, clear it', helpClearHistory)); }];
    if (n === 'Forget all') return ['Do it for me', function () { helpPut(helpAskFirst(HELP_FORGET, 'Yes, do it', helpForget)); }];
    if (n === 'Full reset') return ['Open the reset', function () { document.querySelector('.spane [data-reset]').click(); }];
    if (n === 'Backup') return ['Save a backup now', function () { $('backupSave').click(); helpSay('The backup is in your Downloads. Keep the file somewhere safe.', []); }];
    if (n === 'Updates') return ['Check now', function () { openSettings('about'); $('updBtn').click(); helpFlash($('verText').closest('.srow')); }];
    if (n === 'Bookmarks') return pageOpen() ? [isBookmarked(active().url) ? 'Remove this page' : 'Bookmark this page', function () { toggleBookmark(); helpDone(isBookmarked(active().url) ? 'Done. This page is a bookmark now.' : 'Done. The bookmark is gone.', toggleBookmark); }] : null;
    if (n === 'Pin a tab') return ['Pin this tab', function () { var a = active(), was = a.pin; setPin(a, !was); helpDone(was ? 'This tab isn\u2019t pinned any more.' : 'Done. This tab is pinned.', function () { setPin(a, was); }); }];
    if (n === 'Print') return ['Print this page', function () { KEY_DO.print(); }];
    if (n === 'Close other tabs') return ['Do it for me', function () { helpPut(helpAskFirst('That closes every tab but this one and your pinned ones. Should I?', 'Yes, close them', helpCloseOthers)); }];
    if (n === 'A site that doesn\u2019t work') return pageOpen() ? ['Fix this site', function () { startFix(); }] : null;
    if (x.key && KEY_DO[x.key] && !/^(help|settings|keys)$/.test(x.key) && !/^(Zoom|Interactive|Page renderer|Spotify|VPN|Dark websites|Games)/.test(n)) return ['Do it for me', function () { KEY_DO[x.key](); drawHelpBtn(); }];
    if (x.key === 'games' && n === 'Games') return ['Open it', function () { openGames(); }];
    if (n === 'YouTube') return ['Open YouTube', function () { newTabFrom('https://www.youtube.com/'); }];
    if (n === 'VPN') return [vpn.on ? 'Turn it off' : 'Turn it on', function () { setVpnOn(!vpn.on); }];
    return null;
  }
  function helpAskFirst(text, label, go) { return { say: text, btns: [[label, go], ['No', function () { helpSay('OK, nothing was changed.', []); }]], yes: go }; }
  var HELP_FORGET = 'That signs you out of every site and deletes what they saved here, such as game progress. It can\u2019t be undone. Should I?';
  function helpPut(a) { helpSay(a.say, a.btns); helpDo = a.yes; }
  function helpClearHistory() {
    if (!visits.length) { helpSay('Your history is empty already.', []); return; }
    var was = visits.slice(); visits = []; saveVisits(true); renderLists();
    helpDone('Done. Your history is empty: ' + plural(was.length, 'page is', 'pages are') + ' gone.', function () { visits = was; saveVisits(true); renderLists(); });
  }
  function helpForget() { forgetSiteData().then(function () { helpSay('Done. You\u2019re signed out of every site, and what they saved here is gone. Reload open pages to see it.', []); }); }
  function helpCloseOthers() { var t = active(), n = 0; tabs.slice().forEach(function (o) { if (o !== t && !o.pin) { closeTab(o); n++; } }); helpSay(n ? 'Done. ' + plural(n, 'tab is', 'tabs are') + ' closed. ' + kname('reopen') + ' brings the last one back.' : 'There are no other tabs to close.', []); }

  /* ---- several settings at once ---- */
  var HELP_SETS = [
    [/\b(faster|quicker|speed (it |this |sp |simple proxy )?up|less lag\w*|not lag|chromebooks?|slow (computer|laptop|pc)|old (computer|laptop|pc)|save (battery|data|memory|ram))\b/, 'make Simple Proxy lighter and faster', { lightToggle: 1, adToggle: 1, piecesToggle: 1, snowPick: 'off' }, ''],
    [/\b((more|most|as|super|extra|very|really|fully) private|private as possible|(more|best|max|maximum|full|strongest) privacy|stop (sites|websites|them) (from )?tracking)\b/, 'make it as private as it gets without breaking sites', { adToggle: 1, rtcToggle: 1, apartToggle: 1, cleanToggle: 1, gpcToggle: 1, maskToggle: 1, gfxToggle: 1, langToggle: 1 }, ' Ephemeral session mode goes further, but it forgets your logins each time, so I left it alone.'],
    [/\b(more sites work|sites work better|sites (to )?work (the )?best|(make|help) (all )?(the )?(sites|websites) work)\b/, 'give sites the best chance to work', { autoFixToggle: 1, scriptsToggle: 1, fromToggle: 1, keepDataToggle: 1, swToggle: 1, stallToggle: 1, backupToggle: 1 }, '']
  ];
  function helpName(id) { var t = helpMake().list.filter(function (x) { return x.el === id; })[0]; return t ? t.name : id; }
  // want: { setting: 1, 0 or a choice }. Says what would change, and does it after a yes.
  function helpPlan(what, want, note) {
    var list = Object.keys(want).filter(function (id) { var e = $(id); return e && !e.disabled && (e.tagName === 'SELECT' ? e.value !== want[id] : e.checked !== !!want[id]); });
    if (limitOff('settings')) return { say: 'The owner turned off Settings for you, so only they can change these.', btns: [] };
    if (!list.length) return { say: 'Everything for that is set already, so there\u2019s nothing to change.' + note, btns: [] };
    var lines = list.map(function (id) { var e = $(id); return '\u2022 ' + helpName(id) + ': ' + (e.tagName === 'SELECT' ? [].filter.call(e.options, function (o) { return o.value === want[id]; })[0].textContent : want[id] ? 'on' : 'off'); });
    return helpAskFirst('To ' + what + ', I\u2019d change ' + plural(list.length, 'setting', 'settings') + ':\n' + lines.join('\n') + '\n' + (note ? note.trim() + '\n' : '') + 'Should I?', 'Yes, do it', function () {
      var back = [];
      list.forEach(function (id) {
        var e = $(id);
        if (e.tagName === 'SELECT') { var was = e.value, put = function (v) { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }; put(want[id]); back.push(function () { put(was); }); }
        else { var u = helpSet(id, !!want[id]); if (u) back.push(u); }
      });
      helpDone('Done. ' + plural(back.length, 'setting is', 'settings are') + ' changed. Reload open pages to see it there.', function () { back.reverse().forEach(function (f) { f(); }); });
    });
  }
  // "Turn on spell check, clean links and dark mode"
  function helpSeveral(q, text) {
    var m = /^(?:turn|switch) (on|off) (.+)$/.exec(q) || /^(enable|disable) (.+)$/.exec(q); if (!m) return null;
    var on = /^(on|enable)$/.test(m[1]), want = {}, n = 0, parts = text.toLowerCase().replace(/^.*?\b(on|off|enable|disable)\b/, '').split(/,| and | & | plus /).filter(function (x) { return helpWords(x).length; });
    if (parts.length < 2) return null;
    for (var i = 0; i < parts.length; i++) { var f = helpFind(parts[i]), t = f.got[0] && f.got[0].t; if (!t || f.share < 0.5 || !helpIsSwitch(helpEl(t))) return null; if (!(t.el in want)) n++; want[t.el] = on ? 1 : 0; }
    return n > 1 ? helpPlan('do that', want, '') : null;
  }

  /* ---- dark and light ---- */
  function helpLook2(q, kind, order) {
    if (!/\b(dark|light|black|white|bright|night|day)\b/.test(q) || !/\b(mode|theme|skin|make|look|background|color|colour|screen|everything)\b/.test(q) || /\b(websites?|sites?|pages?|speed|lights|lighter|blackout|hide|snow|christmas|what does|shortcut|key|contrast|midnight)\b/.test(q)) return null;
    var dark = /\b(dark|black|night)\b/.test(q); if (kind === 'off') dark = !dark;
    var skin = document.documentElement.dataset.skin || 'dark', appDark = skin !== 'light', sites = $('darkToggle');
    var put = function (k) { var b = document.querySelector('#skins [data-skin=' + k + ']'); if (b) b.click(); };
    var place = ['Show me where', function () { openSettings('general'); var c = $('skins').closest('.scard'); c.scrollIntoView({ block: 'center' }); helpFlash(c); }];
    helpLast = helpTopic(dark ? 'Dark websites' : 'Skin');
    if (kind === 'state') return { say: 'Simple Proxy itself is ' + (appDark ? 'dark' : 'light') + ' right now, and websites ' + (sites.checked ? 'are made dark too.' : 'keep their own colors.'), btns: [place] };
    var go = function () {
      var was = sites.checked;
      if (dark !== appDark) put(dark ? 'dark' : 'light');
      if (sites.checked !== dark) sites.click();
      helpDone(dark ? 'Done. Simple Proxy and the websites in it are dark now.' : 'Done. Simple Proxy is light now, and websites have their own colors.', function () { put(skin); if (sites.checked !== was) sites.click(); });
    };
    if (dark === appDark && sites.checked === dark) return { say: 'It\u2019s ' + (dark ? 'dark' : 'light') + ' already, both Simple Proxy and the websites.', btns: [place] };
    if (order) { go(); return { done: 1 }; }
    var where = ' It\u2019s in Settings \u2192 General, under Look: the skin is for Simple Proxy, and Dark websites is for the sites.';
    return { say: (dark ? appDark ? 'Simple Proxy is dark already, but websites keep their own colors. Turn on Dark websites to make them dark too.' : 'Pick the Dark skin, and turn on Dark websites to make the sites dark too.' : appDark ? 'Pick the Light skin' + (sites.checked ? ', and turn off Dark websites.' : '.') : 'Simple Proxy is light already. Turn off Dark websites to get the sites\u2019 own colors back.') + where, btns: [['Do it for me', go], place], yes: go };
  }

  /* ---- orders: "mute this tab", "open youtube" ---- */
  var HELP_VERB = /^(turn|switch|shut|enable|disable|activate|deactivate|open|go|take|bring|show|mute|unmute|close|reopen|reload|refresh|zoom|play|start|launch|read|translate|search|google|look up|pin|unpin|bookmark|save|add|print|hide|set|change|make|use|clear|delete|erase|forget|log me out|sign me out|check|update|undo|back|split|find|fix|get rid|remove|stop|block|scroll|download|visit)\b/;
  function helpPlain(text) {
    return String(text).trim().replace(/[?!.]+$/, '').replace(/^(hey|hi|ok|okay|so|well|now|and|also|please|pls)[, ]+/i, '').replace(/^(can|could|would|will) (you|u) (please |pls |just )?|^(i want you to|i need you to|please|pls|just) /i, '').replace(/[, ]+(please|pls|for me|now|thanks|thank you)$/i, '').replace(/[, ]+(please|pls|for me|now)$/i, '');
  }
  function helpOpenSite(u, name) { newTabFrom(u); return { say: 'Opening ' + name + ' in a new tab.', btns: [] }; }
  function newTabFrom(u) { helpAside(); leaveOverlays(); closeSettings(); newTab(u); drawHelpBtn(); if (innerWidth <= 640) closeHelp(); }
  function helpOrder(text) {
    var p = helpPlain(text), q = helpWords(p).join(' '), m, t = active(), act = function (a, say) { return [a, say]; };
    if (/^undo\b|^put (it|that|them) back$|^change (it|that) back$/.test(q)) { helpBack(); return { done: 1 }; }
    if (!HELP_VERB.test(q)) return null;
    if ((m = /^(?:search|google|look up)(?: the web| online| the internet)?(?: for| up)? (.{2,})$/i.exec(p)) && !/^(settings?|history|page|this|engine|sign|log|account|maps|docs|drive|classroom|meet|translate|chrome|slides|photos)\b/i.test(m[1]) && !/\b(isnt|isn.t|doesnt|doesn.t|dont|wont|won.t|not) /i.test(m[1])) { newTabFrom(m[1].indexOf('.') > 0 && !/ /.test(m[1]) ? m[1] + ' ' : m[1]); return { say: 'Searching for \u201C' + m[1] + '\u201D in a new tab.', btns: [] }; }
    var page = '(?: (?:this|the|my|current|that))?(?: (?:tab|page|site|website))?';
    var DO = [
      ['^(un)?mute' + page + '$|^turn (the |my )?(sound|volume) (on|off)$', function () { var was = !!t.muted, on = /^unmute|on$/.test(q) ? false : true; setMuted(t, on); helpDone(on ? 'Done. This tab is muted.' : 'Done. This tab has sound again.', function () { setMuted(t, was); }); }],
      ['^(take|make|grab) (a |me a )?(screenshot|picture of (this|the) (page|site|screen))$|^screenshot', function () { leaveOverlays(); takeShot(); return 'Here\u2019s the screenshot.'; }, 1],
      ['^close (all |the |my )?(other|all) tabs$|^close (all|the) (my )?tabs$', function () { var n = tabs.filter(function (o) { return o !== t && !o.pin; }).length; if (!n) return 'There are no other tabs to close.'; return helpAskFirst('That closes ' + plural(n, 'tab', 'tabs') + ' and keeps the one you\u2019re on. Should I?', 'Yes, close them', helpCloseOthers); }],
      ['^close' + page + '$', function () { var u = t.url; closeTab(t); if (isHttp(u)) helpDone('Done. The tab is closed.', function () { reopenTab(); }); else return 'Done. The tab is closed.'; }],
      ['^(reopen|open|bring back|undo close)( the| my)?( last)? closed tab$|^reopen( the| my)?( last)? tab$|^bring back( the| my)?( last)? tab$', function () { reopenTab(); return 'Done. Your last closed tab is back.'; }],
      ['^(open|make|add) (a |me a )?new tab$|^new tab$', function () { leaveOverlays(); closeSettings(); newTab(); return 'Done. It\u2019s open.'; }],
      ['^(reload|refresh)' + page + '$', function () { closeSettings(); reload(t); return 'Reloading the page.'; }, 1],
      ['^go back( a page| one page)?$', function () { leaveOverlays(); back(); return 'Going back.'; }, 1],
      ['^go forward( a page| one page)?$', function () { leaveOverlays(); forward(); return 'Going forward.'; }, 1],
      ['^(go|take me|bring me|open)( to)?( the| my)? ?home( screen| page)?$', function () { leaveOverlays(); closeSettings(); showHome(); return 'Here\u2019s the home screen.'; }],
      ['^zoom in|^make (it|this|the page|the text|the letters|everything) (bigger|larger)', function () { zoomBy(1); helpDone('Done. The page is bigger.', function () { zoomBy(-1); }); }, 1],
      ['^zoom out|^make (it|this|the page|the text|the letters|everything) smaller', function () { zoomBy(-1); helpDone('Done. The page is smaller.', function () { zoomBy(1); }); }, 1],
      ['^(go |make it |turn on |open |make this )?(to )?full ?screen$', function () { setFull(true); return 'Full screen is on. ' + kname('full') + ' brings the toolbar back.'; }],
      ['^(read|speak)( (this|the|it))?( page| article| text)?( out loud| aloud| to me)*$', function () { toggleTalk(); return 'Reading the page. ' + kname('speak') + ' stops it.'; }, 1],
      ['^(open |turn on |show |start )(the )?reader( mode| view)?$', function () { leaveOverlays(); toggleReader(); return 'Here\u2019s the reader. ' + kname('reader') + ' goes back.'; }, 1],
      ['^translate' + page + '( (in)?to \\w+)?$', function () { leaveOverlays(); closeSettings(); toggleTr(); return 'Translating the page. ' + kname('translate') + ' shows the original.'; }, 1],
      ['^print' + page + '$', function () { closeSettings(); printPage(t); return 'The print window is opening.'; }, 1],
      ['^(un)?pin' + page + '$', function () { var was = t.pin; setPin(t, !/^unpin/.test(q)); helpDone(t.pin ? 'Done. This tab is pinned.' : 'Done. This tab isn\u2019t pinned.', function () { setPin(t, was); }); }],
      ['^(bookmark|save|favorite)' + page + '( to (my )?bookmarks)?$|^add (this|it|this page|this site) to (my |the )?bookmarks$', function () { if (isBookmarked(t.url)) return 'This page is a bookmark already.'; toggleBookmark(); helpDone('Done. This page is a bookmark now.', toggleBookmark); }, 1],
      ['^(open|show)( me)?( my| the)? notes$', function () { openNotes(); return 'Here are your notes.'; }],
      ['^(open|show)( me)?( my| the)? downloads$', function () { openDls(); return 'Here are your downloads.'; }],
      ['^(open|show|go|take me)( me)?( to)?( my| the)? (games|games page)$', function () { openGames(); return 'Here are the games.'; }],
      ['^(open|show|go|take me)( me)?( to)?( my| the)? settings$', function () { openSettings('general'); return 'Here are the settings.'; }],
      ['^(split|split the|open split|turn on split)( screen| view| tabs?)?$', function () { leaveOverlays(); toggleSplit(); return 'Done. ' + kname('split') + ' changes it back.'; }],
      ['^(turn|switch) (on|off) (the |my )?vpn$|^(turn|switch) (the |my )?vpn (on|off)$|^(enable|disable) (the |my )?vpn$', function () { var on = !/\boff\b|disable/.test(q); if (!!vpn.on === on) return 'The VPN is ' + (on ? 'on' : 'off') + ' already.'; setVpnOn(on); return on ? 'Turning the VPN on. The button in the toolbar shows when it\u2019s ready.' : 'The VPN is off.'; }],
      ['^(switch|change|try)( to)?( another| a different| the| my)? (route|connection)$', function () { closeSettings(); switchRoute(t); return 'Trying another connection for this site.'; }, 1],
      ['^fix' + page + '$|^fix it$', function () { startFix(); return 'Trying other ways to open it. The bar at the top says what it\u2019s doing.'; }, 1],
      ['^(check for|look for|get|install)( the| an| new| any)? ?updates?$|^update( simple proxy| sp| yourself| it)?$', function () { openSettings('about'); $('updBtn').click(); helpFlash($('verText').closest('.srow')); return 'Looking for a new version. The answer shows in the red box.'; }],
      ['^(clear|delete|erase|wipe)( all)?( of)?( my| the)?( browsing| search)? history$', function () { return visits.length ? helpAskFirst('That deletes your history: ' + plural(visits.length, 'page', 'pages') + '. Should I?', 'Yes, clear it', helpClearHistory) : 'Your history is empty already.'; }],
      ['^(clear|delete|erase|wipe|forget)( all)?( of)?( my| the)?( sites?)? ?(cookies|logins|site data|sites data|data)$|^(log|sign) me out( of)?( everything| all sites| every site| everywhere)?$', function () { return helpAskFirst(HELP_FORGET, 'Yes, do it', helpForget); }],
      ['^hide (the |my |this )?screen$', function () { setTimeout(hideScreen, 50); return 'The screen is hidden. ' + kname('hide') + ' brings it back.'; }],
      ['^(save|make|back|do)( up)?( a| my)? ?(backup|settings|stuff|everything)$|^back ?up$', function () { $('backupSave').click(); return 'The backup is in your Downloads. Keep the file somewhere safe.'; }]
    ];
    for (var i = 0; i < DO.length; i++) if (new RegExp(DO[i][0]).test(q)) {
      if (DO[i][2] && !pageOpenUnder()) return { say: 'Open a page first, and ask me again.', btns: [] };
      var r = DO[i][1](); drawHelpBtn();
      return !r ? { done: 1 } : typeof r === 'string' ? { say: r, btns: [] } : r;
    }
    // "Find cats on this page"
    if ((m = /^find (.+?) (?:on|in) (?:this|the) page$/i.exec(p)) && pageOpenUnder()) { closeSettings(); closeGames(); openFind(); $('findInput').value = m[1]; $('findInput').dispatchEvent(new Event('input', { bubbles: true })); return { say: 'Looking for \u201C' + m[1] + '\u201D on the page.', btns: [] }; }
    // "Open ..." a game, a site or a setting.
    if ((m = /^(?:open|go to|go on|launch|start|play|visit|take me to|bring me to|show me)(?: up)?(?: the game| the site| the website| the| my)? (.+)$/i.exec(p))) {
      var f = helpFind(m[1]), top = f.got[0], own = top && top.noun && top.t.x.go === '*games', s = helpSite(m[1]), one = helpWords(m[1]).join(' '), g = helpGame('play ' + m[1]);
      if (top && top.t.name === 'YouTube' && one === 'youtube') return helpOpenSite('https://www.youtube.com/', 'YouTube');
      if (own) { helpLast = top.t; helpRun(top.t)[1](); return { done: 1 }; }
      if (top && top.t.name === 'Apple Catcher') { KEY_DO.apple(); return { say: 'Have fun!', btns: [] }; }
      if (/^play/.test(q) && g && g.g[0] === 'w') return helpOpenSite(g.g[1], g.g[2]);
      if (s && !(top && top.phrase > 1 && (top.t.el || top.t.x.key))) { if (s.v && s.v.s === 'n') { var a = helpSiteAnswer(s, 'can'); a.btns = [['Open it anyway', function () { newTabFrom('https://' + s.h + '/'); }]].concat(a.btns).slice(0, 2); return a; } return helpOpenSite('https://' + s.h + '/', s.h); }
      if (g && g.g[0] === 'w' && helpWords(g.g[2]).join(' ') === one) return helpOpenSite(g.g[1], g.g[2]);
      if (top && (f.share > 0.5 || top.phrase > 1) && top.n >= 5) { helpLast = top.t; var w = helpSpot(top.t); if (w && !limitOff('settings')) { helpShow(top.t)[1](); return { say: top.t.name + ' is ' + w.say + '. It\u2019s in the red box.', btns: helpBtns(top.t).slice(0, 1) }; } }
    }
    return null;
  }
  // A page is open, maybe with Settings or Games over it.
  function pageOpenUnder() { var t = active(); return !!(t && t.url && (t.frame || t.doc)); }
  // "Do it for me" and "Show me where" for a topic, as far as they make sense.
  function helpBtns(t) {
    var e = helpEl(t), out = [], run = null;
    if (limitOff('settings') && e && e.closest('.spane')) return out;
    if (helpIsSwitch(e)) { if (!t.x.ask) run = helpFlip(t, !e.checked); } else run = helpRun(t);
    if (run) out.push(run);
    if (helpSpot(t)) out.push(helpShow(t));
    return out;
  }

  /* ---- the page that's open ---- */
  function helpIsPage(q) {
    if (/\b(what|which) (site|page|website) (am i|is this)\b/.test(q)) return true;
    return /\b(not|isnt|doesnt|dont|wont|cant|didnt|stuck|broken|blank|slow|wrong|error|frozen|down|fix|white|black|blocked|loading|load|whats up|problem)\b/.test(q) && (/\b(this|the|my|current) (site|page|website|tab|video)\b/.test(q) || /^(why )?(is |does )?(this|it|nothing|that)( just| still)? ?(is |isnt|is not|doesnt|does not|wont|not|broken|stuck|keeps|so|work|load)/.test(q) || /^(whats wrong|fix it|its (stuck|broken|blank|not \w+)|not (working|loading)|nothing (loads|works|happens)|why (isnt|doesnt|wont) (it|this) (work|load|open)\w*)/.test(q));
  }
  async function helpPage() {
    var t = active(), name = siteOf(t.url).replace(/^www\./, '') || t.url, kn = knownNote(t.url), v = siteVerdict(name), why = '', say, btns = [];
    var route = canSwitch(t) ? ['Try another connection', function () { closeSettings(); closeGames(); switchRoute(t); }] : null, fix = ['Fix this site', function () { startFix(); }], out = normalTab(t.url);
    if (noNet()) return { say: 'This computer has no internet right now, so ' + name + ' can\u2019t load. Check your Wi-Fi first.', btns: [] };
    if (t.switching) return { say: 'I\u2019m still trying another connection for ' + name + '. Give it a few seconds.', btns: [] };
    if (!t.loading && t.doc && t.doc.alive) { try { why = await stallAsk(t); } catch (e) { why = '?'; } }
    var bar = tryFor && tryFor.t === t && !$('tryBar').hidden ? $('tryTitle').textContent.trim() : '';
    if (kn) { say = kn[1].replace(/\.?$/, '.') + ' ' + kn[2]; btns = [out]; }
    else if (t.loading) { var sec = t.stallAt ? Math.round((Date.now() - t.stallAt) / 1000) : 0; say = name + ' is still loading' + (sec > 4 && sec < 600 ? ', for ' + sec + ' seconds now' : '') + '. ' + (sec > 12 ? 'That\u2019s long. Another connection usually helps.' : 'Give it a few more seconds. If it stays like this, try another connection.'); btns = [route, fix]; }
    else if (why === 'check') { say = name + ' is asking whether you\u2019re a robot. Those checks often don\u2019t pass here. Answer it once. If it comes back, try another connection, or open the site in a normal tab.'; btns = [route, out]; }
    else if (why === 'frame') { say = 'Part of ' + name + ' only runs on its own site, so it can\u2019t work in here. A normal tab opens the real site.'; btns = [out, route]; }
    else if (why === 'yt') { say = 'The video on this page isn\u2019t playing, because YouTube refuses this connection. Another connection often helps.'; btns = [route, out]; }
    else if (bar) { say = bar.replace(/\.?$/, '.') + ' Another connection or Fix this site may still open it.'; btns = [route, fix]; }
    else if (why === 'wait') { say = name + ' loaded, but it\u2019s still waiting for something. Reload it once. If it stays like this, try another connection.'; btns = [['Reload it', function () { closeSettings(); reload(t); }], route]; }
    else if (v && v.s === 'n') { say = name + ' doesn\u2019t work here. ' + v.why.split(' \u00B7 ')[0].replace(/ ?Tested .*$/, ''); btns = [out, fix]; }
    else { say = 'You\u2019re on ' + name + '. It loaded, and I don\u2019t see anything wrong from here.' + (v && v.s === 'p' ? ' It only works partly, though: ' + v.why.split(' \u00B7 ')[0].replace(/ ?Tested .*$/, '') : '') + ' If a part of it doesn\u2019t work, I can try other ways to open it.'; btns = [fix, route]; }
    return { say: say, btns: btns.filter(Boolean).slice(0, 2) };
  }

  /* ---- questions about other things ---- */
  // Sums: numbers, + - * / ^ % and brackets. NaN when it isn't one.
  function helpSum(s) {
    var i = 0; s = s.replace(/\s+/g, '');
    function num() {
      var m; if (s[i] === '-') { i++; return -pow(); } if (s[i] === '+') { i++; return pow(); }
      if (s[i] === '(') { i++; var v = sum(); if (s[i] !== ')') return NaN; i++; return post(v); }
      if ((m = /^sqrt/.exec(s.slice(i)))) { i += 4; return Math.sqrt(num()); }
      m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) return NaN; i += m[0].length; return post(Number(m[0]));
    }
    function post(v) { while (s[i] === '%' || s[i] === '!') { if (s[i] === '%') v /= 100; else { if (v < 0 || v > 170 || v % 1) return NaN; for (var f = 1, k = 2; k <= v; k++) f *= k; v = f; } i++; } return v; }
    function pow() { var v = num(); if (s[i] === '^') { i++; return Math.pow(v, pow()); } return v; }
    function mul() { var v = pow(); while (s[i] === '*' || s[i] === '/') { var o = s[i++], w = pow(); v = o === '*' ? v * w : v / w; } return v; }
    function sum() { var v = mul(); while (s[i] === '+' || s[i] === '-') { var o = s[i++], w = mul(); v = o === '+' ? v + w : v - w; } return v; }
    var r = sum(); return i === s.length ? r : NaN;
  }
  function helpNumber(n) { return Math.abs(n) >= 1e15 || n && Math.abs(n) < 1e-6 ? n.toExponential(6).replace(/\.?0+e/, 'e') : Number(n.toPrecision(12)).toLocaleString('en-US', { maximumFractionDigits: 8 }); }
  var HELP_UNITS = { km: ['l', 1000, 'kilometers? kms?'], m: ['l', 1, 'meters? metres?'], cm: ['l', 0.01, 'centimeters? cms'], mm: ['l', 0.001, 'millimeters?'], mi: ['l', 1609.344, 'miles?'], yd: ['l', 0.9144, 'yards? yds'], ft: ['l', 0.3048, 'feet foot'], 'in': ['l', 0.0254, 'inch inches'],
    kg: ['w', 1, 'kilograms? kilos? kgs'], g: ['w', 0.001, 'grams?'], lb: ['w', 0.45359237, 'pounds? lbs'], oz: ['w', 0.028349523125, 'ounces?'], t: ['w', 1000, 'tons? tonnes?'],
    l: ['v', 1, 'liters? litres?'], ml: ['v', 0.001, 'milliliters? mls'], gal: ['v', 3.785411784, 'gallons?'], cup: ['v', 0.2365882365, 'cups'], tbsp: ['v', 0.01478676478125, 'tablespoons?'], tsp: ['v', 0.00492892159375, 'teaspoons?'],
    s: ['t', 1, 'seconds? secs?'], min: ['t', 60, 'minutes? mins'], h: ['t', 3600, 'hours? hrs?'], day: ['t', 86400, 'days'], week: ['t', 604800, 'weeks'], year: ['t', 31557600, 'years'],
    mph: ['s', 0.44704, 'miles per hour'], 'km/h': ['s', 1 / 3.6, 'kmh kph kilometers per hour'], mb: ['b', 1, 'megabytes?'], gb: ['b', 1000, 'gigabytes?'], tb: ['b', 1e6, 'terabytes?'], kb: ['b', 0.001, 'kilobytes?'], c: ['d', 0, 'celsius'], f: ['d', 1, 'fahrenheit'] };
  function helpUnit(w) { w = w.toLowerCase().replace(/\u00B0|degrees? ?/g, '').trim(); return Object.keys(HELP_UNITS).filter(function (k) { return k === w || HELP_UNITS[k][2].split(/ (?!per|hour)/).some(function (p) { return new RegExp('^(' + p + ')$').test(w); }); })[0]; }
  function helpConvert(p) {
    var m = /(-?[\d.,]+) ?([a-z\u00B0/ ]+?) (?:in|to|into|is how many|equals how many|as) ([a-z\u00B0/ ]+)$/i.exec(p), n, a, b;
    if (m) { n = m[1]; a = m[2]; b = m[3]; } else if ((m = /how many ([a-z/ ]+?) (?:are |is )?(?:there )?(?:are )?(?:in|are in) (?:(-?[\d.,]+) ?|an? |one )?([a-z/ ]+)$/i.exec(p))) { n = m[2] || '1'; a = m[3]; b = m[1]; } else return '';
    a = helpUnit(a); b = helpUnit(b); n = Number(String(n).replace(/,/g, '')); if (!a || !b || a === b || isNaN(n) || HELP_UNITS[a][0] !== HELP_UNITS[b][0]) return '';
    var r = a === 'c' ? n * 9 / 5 + 32 : a === 'f' ? (n - 32) * 5 / 9 : n * HELP_UNITS[a][1] / HELP_UNITS[b][1];
    var nice = function (u) { return u === 'c' ? '\u00B0C' : u === 'f' ? '\u00B0F' : u.length > 2 && u !== 'min' && u !== 'mph' && u !== 'km/h' ? ' ' + u + 's' : ' ' + (/^[gmtk]b$/.test(u) ? u.toUpperCase() : u); };
    return helpNumber(n) + nice(a) + ' is ' + helpNumber(Number(r.toPrecision(6))) + nice(b) + '.';
  }
  var HELP_JOKES = ['Why did the browser go to therapy? It had too many tabs open.', 'Why was the computer cold? It left its Windows open.', 'I told my Wi-Fi we needed to talk. It lost the connection.', 'Why do programmers mix up Halloween and Christmas? Because Oct 31 equals Dec 25.', 'What do you call a fish without eyes? A fsh.', 'Why did the scarecrow win a prize? It was outstanding in its field.', 'I\u2019d tell you a joke about UDP, but you might not get it.'];
  // Small things that need no looking up. Gives the answer, or ''.
  function helpSmall(text) {
    var p = helpPlain(text).toLowerCase().replace(/['\u2019]/g, ''), now = new Date(), m;
    if (/\b(kill myself|suicid\w*|want to die|end my life|hurt myself|self harm)\b/.test(p)) return { plain: 1, say: 'I\u2019m really sorry you\u2019re feeling this way. I\u2019m only a small help program, but you don\u2019t have to deal with this alone. Please talk to someone you trust now. In the US you can call or text 988 at any time, and findahelpline.com has numbers for other countries. If you\u2019re in danger right now, call emergency services.' };
    if (/^how are (you|u)|^hows it going|^whats up$|^wassup$/.test(p)) return { plain: 1, say: 'I\u2019m doing fine, thanks! What can I help you with?' };
    if (/^(bye|goodbye|good night|see (you|ya))\b/.test(p)) return { plain: 1, say: 'Bye! I\u2019m here whenever you need something.' };
    if (/^i (love|like) (you|u)\b|^youre (the best|great|awesome|cool|smart)/.test(p)) return { plain: 1, say: 'Thank you! That\u2019s nice of you.' };
    if (/\b(you|ur|youre) (suck|are (dumb|stupid|bad|useless))|^youre (dumb|stupid|bad|useless|wrong)|^(thats|this is|that is) (wrong|not right|incorrect)/.test(p)) return { plain: 1, say: 'Sorry about that. Press \u201CSomething wrong?\u201D under the answer that was bad, and the owner can fix it.' };
    if (/\bjoke\b/.test(p)) return { say: HELP_JOKES[Math.floor(Math.random() * HELP_JOKES.length)] };
    if (/\b(flip|toss) a coin\b|heads or tails/.test(p)) return { say: Math.random() < 0.5 ? 'Heads.' : 'Tails.' };
    if (/\broll (a|the) (dice|die)\b/.test(p)) return { say: 'You rolled a ' + (1 + Math.floor(Math.random() * 6)) + '.' };
    if ((m = /\brandom number(?: (?:between|from) (\d{1,9}) (?:and|to) (\d{1,9}))?/.exec(p))) { var a = Number(m[1] || 1), b = Number(m[2] || 100); return { say: String(Math.min(a, b) + Math.floor(Math.random() * (Math.abs(b - a) + 1))) + '.' }; }
    if ((m = /\btime (?:is it )?(?:right now )?in ([a-z .]+)$/.exec(p))) { var c = m[1].trim().replace(/[ .]+/g, '_'), z = (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : []).filter(function (x) { return x.toLowerCase().split('/').pop() === c; })[0]; if (z) return { say: 'It\u2019s ' + now.toLocaleTimeString([], { timeZone: z, hour: 'numeric', minute: '2-digit', weekday: 'long' }) + ' in ' + z.split('/').pop().replace(/_/g, ' ') + '.' }; }
    if (/^(what(s| is) the time|what time is it|whats time|time)( right)?( now)?$/.test(p)) return { say: 'It\u2019s ' + now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.' };
    if (/^what(s| is)? (the |todays )?(day|date|year|month)( is)?( it)?( today| now)?$|^what (day|date|year|month) is (it|today)|^whats todays date$/.test(p)) return { say: 'Today is ' + now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) + '.' };
    if ((m = /\b(?:days|long) (?:until|till|to|before) (christmas|new years?|halloween|valentines)/.exec(p))) {
      var at = { c: [11, 25], n: [0, 1], h: [9, 31], v: [1, 14] }[m[1][0]], to = new Date(now.getFullYear(), at[0], at[1]), day = new Date(now.getFullYear(), now.getMonth(), now.getDate()); if (to < day) to.setFullYear(to.getFullYear() + 1);
      var left = Math.round((to - day) / 86400000); return { say: left ? plural(left, 'day', 'days') + ' left.' : 'That\u2019s today!' };
    }
    var s = p.replace(/^(what(s| is)|how much is|calculate|solve|whats the answer to|compute)\s+/, '').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\bto the power of\b/g, '^').replace(/\bsquared\b/g, '^2').replace(/\bcubed\b/g, '^3').replace(/\bpercent\b/g, '%').replace(/%\s*of\b/g, '%*').replace(/\b(the )?square root of\b/g, 'sqrt').replace(/\btimes\b|\bmultiplied by\b|\u00D7|(?<=\d)\s*x\s*(?=\d)/g, '*').replace(/\bdivided by\b|\bover\b|\u00F7/g, '/').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/=$/, '').trim();
    if (/\d/.test(s) && /[-+*/^%!]|sqrt/.test(s) && /^(?:[\d\s+\-*/().^%!]|sqrt)+$/.test(s)) { var r = helpSum(s); if (/\/\s*0(?![.\d])/.test(s)) return { say: 'You can\u2019t divide by zero.' }; if (isFinite(r)) return { say: s.replace(/\s*([+*/])\s*/g, ' $1 ').replace(/\* ?/g, '\u00D7 ').replace(/sqrt/g, '\u221A').replace(/%\s*\u00D7/g, '% of').replace(/\s+/g, ' ').trim() + ' = ' + helpNumber(r) }; }
    var v = helpConvert(p); if (v) return { say: v };
    if (/\b(my|mine)\b/.test(p) && /^(what|when|where|who|how old|whats|whos)\b/.test(p)) return { say: 'I don\u2019t know anything about you, so I can\u2019t tell you that one.', shut: 1 };
    return null;
  }
  var HELP_FILL = ' a an the is are was were be been of in on at to for from by with and or do does did what whats who whos whom where wheres when whens why which how hows tell me about explain describe define meaning mean means please can could you i we it its there this that these those know many much long old tall high big far fast deep heavy called name ';
  function helpSubject(text) { return helpWords(text).filter(function (w) { return HELP_FILL.indexOf(' ' + w + ' ') < 0; }); }
  async function helpJson(url) {
    await startCurl();
    var stop = new AbortController(), lim = setTimeout(function () { stop.abort(); }, 12000);
    try {
      for (var i = 0; ; i++) {
        var r = await curlFetch(url, { credentials: 'omit', signal: stop.signal, headers: { Accept: 'application/json' } });
        if (r.ok) return JSON.parse(await r.text());
        if (r.status === 404) return null;
        // Too many questions from this address: once more, a little later.
        if (i || r.status !== 429) throw new Error('Status ' + r.status);
        await new Promise(function (go) { setTimeout(go, 2500); });
      }
    } finally { clearTimeout(lim); }
  }
  function helpSentences(s) {
    var out = [];
    s.replace(/\s+/g, ' ').split(/(?<=[.!?]["\u201D]?)\s+(?=[A-Z0-9"\u201C(])/).forEach(function (x) { if (out.length && /(?:\b(?:[A-Z]|St|Dr|Mr|Mrs|Ms|Jr|Sr|No|vs|ca?|U\.S|U\.K|approx|est|Inc|Ltd|Mt))\.$/.test(out[out.length - 1])) out[out.length - 1] += ' ' + x; else out.push(x); });
    return out;
  }
  // Names in other alphabets and how to say them, out of the first sentence.
  function helpClean(s) { for (var i = 0; i < 3; i++) s = s.replace(/\s*\([^()]*\)/g, function (x) { return /^\s*\(\s*[,;]|[\u0250-\u02FF\u0370-\uFFFF]|listen|pronounced|;|lit\.|romanized|IPA|^\s*\(\s*[,;]?\s*\)/i.test(x) ? '' : x; }); return s.replace(/\s+([,.])/g, '$1').trim(); }
  // Short facts, as they stand in Wikidata: [the question, the property, how to say it]. The thing asked about is the last part.
  var HELP_FACTS = [
    [/^(?:what(?:s| is) )?(?:the )?capital(?: city)? of (.+)$/, 'P36', 'The capital of # is '], [/^(?:what(?:s| is) )?(?:the )?population of (.+)$|^how many people (?:live in|are in|are there in) (.+)$/, 'P1082', '# has a population of '],
    [/^how (?:tall|high) (?:is|was|are) (.+)$|^(?:what(?:s| is) )?(?:the )?height of (.+)$/, 'P2048', '# is '], [/^(?:who(?:s| is) )?(?:the )?(?:current )?(?:president|king|queen|monarch|head of state) of (.+)$/, 'P35', 'The head of state of # is '],
    [/^(?:who(?:s| is) )?(?:the )?(?:current )?(?:prime minister|head of government|mayor|governor) of (.+)$/, 'P6', 'The head of government of # is '], [/^(?:who(?:s| is) )?(?:the )?ceo of (.+)$/, 'P169', 'The CEO of # is '],
    [/^(?:what(?:s| is) )?(?:the )?(?:currency|money) (?:of|in) (.+)$|^what (?:currency|money) (?:does|do) (.+?) use$/, 'P38', 'The currency of # is '], [/^what (?:language|languages) (?:do they|do people|is|are) (?:speak|spoken) in (.+)$|^(?:what(?:s| is) )?(?:the )?(?:official )?language of (.+)$/, 'P37', 'The official language of # is '],
    [/^who (?:wrote|is the author of) (.+)$/, 'P50', '# was written by '], [/^who (?:invented|discovered|created|made) (.+)$/, 'P61 P170 P178', '# is by '], [/^who (?:founded|started) (.+)$/, 'P112', '# was founded by '], [/^who directed (.+)$/, 'P57', '# was directed by '],
    [/^who (?:is|was) (.+?)s? (?:married to|wife|husband)$|^who (?:is|was) (?:married to|the wife of|the husband of) (.+)$/, 'P26', '# is or was married to '],
    [/^when (?:was|is) (.+?) born$|^(?:what(?:s| is) )?(?:the )?birthday of (.+)$|^when is (.+?)s birthday$/, 'P569', '# was born on '], [/^when did (.+?) die$/, 'P570', '# died on '],
    [/^when (?:was|were|did) (.+?) (?:built|made|founded|created|open|opened|start|started|invented|begin)$/, 'P1619 P571 P580', '# dates from '], [/^when did (.+?) (?:come out|release|released)$|^when was (.+?) (?:released|published)$/, 'P577', '# came out on '], [/^when did (.+?) end$/, 'P582', '# ended on ']
  ];
  var HELP_MEASURE = { Q11573: 'm', Q174728: 'cm', Q3710: 'ft', Q218593: 'in', Q828224: 'km' };
  async function helpFact(text) {
    var q = helpPlain(text).toLowerCase().replace(/['\u2019]/g, '').replace(/\s+/g, ' '), f, m;
    for (var i = 0; i < HELP_FACTS.length && !m; i++) { m = HELP_FACTS[i][0].exec(q); f = HELP_FACTS[i]; }
    if (!m) return null;
    var name = m.slice(1).filter(Boolean)[0].replace(/^(the|a|an) /, ''), api = 'https://www.wikidata.org/w/api.php?format=json&formatversion=2&action=';
    var found = await helpJson(api + 'wbsearchentities&language=en&type=item&limit=3&search=' + encodeURIComponent(name)), list = found && found.search || [], props = f[1].split(' ');
    for (var k = 0; k < Math.min(2, list.length); k++) for (var pi = 0; pi < props.length; pi++) {
      var j = await helpJson(api + 'wbgetclaims&entity=' + list[k].id + '&property=' + props[pi]), all = (j && j.claims && j.claims[props[pi]] || []).filter(function (c) { return c.rank !== 'deprecated' && c.mainsnak.datavalue; });
      var best = all.filter(function (c) { return c.rank === 'preferred'; }); if (!best.length) best = all.filter(function (c) { return !(c.qualifiers && c.qualifiers.P582); }); if (!best.length) best = all;
      if (!best.length) continue;
      var v = best.map(function (c) { return c.mainsnak.datavalue; }), say = '', at = (best[0].qualifiers && best[0].qualifiers.P585 || [])[0];
      if (v[0].type === 'wikibase-entityid') {
        var ids = v.slice(0, 3).map(function (x) { return x.value.id; }), n = await helpJson(api + 'wbgetentities&props=labels&languages=en&ids=' + ids.join('%7C'));
        ids = ids.map(function (id) { var e = n && n.entities && n.entities[id]; return e && e.labels && e.labels.en ? e.labels.en.value : ''; }).filter(Boolean); if (!ids.length) continue;
        say = ids.length > 1 ? ids.slice(0, -1).join(', ') + ' and ' + ids[ids.length - 1] : ids[0];
      } else if (v[0].type === 'time') {
        var d = /^\+?(-?\d+)-(\d\d)-(\d\d)/.exec(v[0].value.time), p = v[0].value.precision; if (!d || p < 9) continue;
        say = p >= 11 ? new Date(Date.UTC(Number(d[1]), d[2] - 1, d[3])).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }) : String(Number(d[1]));
      } else if (v[0].type === 'quantity') {
        var u = HELP_MEASURE[String(v[0].value.unit).split('/').pop()], x = Number(v[0].value.amount); if (f[1] === 'P2048' && !u) continue;
        // Shown both ways: meters, and feet and inches.
        var met = { m: 1, cm: 0.01, ft: 0.3048, 'in': 0.0254, km: 1000 }[u] * x, inch = Math.round(met / 0.0254);
        say = u ? (met < 3 ? Math.floor(inch / 12) + ' ft ' + inch % 12 + ' in (' + helpNumber(Number(met.toFixed(2))) + ' m)' : Math.round(met / 0.3048).toLocaleString('en-US') + ' ft (' + helpNumber(Number(met.toFixed(1))) + ' m)') + ' tall' : Math.round(x).toLocaleString('en-US');
        if (!u && at && at.datavalue) say += ' (' + at.datavalue.value.time.slice(1, 5) + ')';
      } else continue;
      var label = list[k].label, line = f[2]; if (/^\d+$/.test(say)) line = line.replace(/ on $/, ' in ');
      return { say: (line.replace('#', label) + say).replace(/^./, function (c) { return c.toUpperCase(); }) + '.', page: label, from: 'Wikidata' };
    }
    return null;
  }
  async function helpWiki(text) {
    var q = helpPlain(text), subj = helpSubject(q); if (!subj.length) return null;
    var low = ' ' + helpWords(q).join(' ') + ' ', ask = subj.join(' ');
    var j = await helpJson('https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&generator=search&gsrlimit=6&gsrsearch=' + encodeURIComponent(ask) + '&prop=extracts&exintro=1&explaintext=1&exlimit=6');
    var pages = (j && j.query && j.query.pages || []).filter(function (p) { return p.extract && !/may (also )?refer to|can refer to/.test(p.extract.slice(0, 200)); }).sort(function (a, b) { return a.index - b.index; });
    if (!pages.length) return null;
    var stems = subj.map(helpStem), bare = function (s) { return helpSubject(s.replace(/\([^)]*\)/g, '')).map(helpStem).join(' '); };
    var hit = pages.filter(function (p) { return bare(p.title) === stems.join(' '); })[0], m;
    // "How old is ...": from the day of birth.
    if (/ how old /.test(low)) {
      var who = hit || pages[0], d = /born\s+(?:[^()]{0,40}?)((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}|\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})/.exec(who.extract.slice(0, 700));
      if (d) { var b = new Date(d[1]), n = new Date(), y = n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); return { say: who.title + ' is ' + y + ' years old, born ' + d[1] + '.', page: who.title }; }
    }
    // A reason has to be one, and "is it true" needs more than a page with the same words.
    if (/^why\b/i.test(q)) { var s0 = null; pages.slice(0, 4).forEach(function (p) { helpSentences(helpClean(p.extract)).forEach(function (s) { var w = helpWords(s + ' ' + p.title).map(helpStem); if (!s0 && /\b(because|due to|caused by|as a result|results? from|the reason)\b/i.test(s) && stems.every(function (x) { return w.indexOf(x) >= 0; })) s0 = { say: s, page: p.title }; }); }); return s0; }
    if (/^(is|are|do|does|did|can|could|will|would|should|was|were|has|have)\b/i.test(q)) return null;
    var num = / how (old|tall|high|many|much|far|long|big|fast|deep|heavy) | when | population | height | distance | speed /.test(low), best = null;
    if (hit && !/ how (old|tall|high|many|much|far|long|big|fast|deep|heavy) | when | where /.test(low)) { var first = helpSentences(helpClean(hit.extract)); return { say: first.slice(0, first[0] && first[0].length > 170 ? 1 : 2).join(' '), page: hit.title }; }
    pages.forEach(function (p, pi) {
      var title = helpWords(p.title).map(helpStem);
      helpSentences(helpClean(p.extract)).slice(0, 25).forEach(function (s, si) {
        var w = helpWords(s).map(helpStem), inS = stems.filter(function (x) { return w.indexOf(x) >= 0; }).length, all = stems.filter(function (x) { return w.indexOf(x) >= 0 || title.indexOf(x) >= 0; }).length;
        var digits = /\d/.test(s), unit = / how (tall|high|big|far|long|deep) /.test(low) ? /\d[\d,.]*\s?(m|ft|km|mi|cm|in|feet|foot|met\w+|kilomet\w+|miles?|inch\w*)\b/i.test(s) && (/ far | long /.test(low) ? /\b(distances?|away|far|long|length)\b/ : / deep /.test(low) ? /\b(deep|depth)\b/ : /\b(tall|height|high|size|large)\b/).test(s) : true, age = / how old /.test(low) ? /\b([bm]illion years|years (ago|old)|founded|built|born)\b/.test(s) : true, when = / when /.test(low) ? /\b\d{3,4}\b/.test(s) : !/^how many \w/i.test(q) || new RegExp('\\d (?:\\w+ ){0,2}' + stems[0], 'i').test(s);
        var v = all / stems.length * 6 + inS / stems.length * 3 - pi * 0.35 - si * 0.12 + (num && digits && unit && age && when ? 3 : num ? -4 : 0) + (hit === p ? 1.5 : 0);
        if (!best || v > best.v) best = { v: v, s: s, p: p, all: all / stems.length, ok: !num || digits && unit && age && when };
      });
    });
    if (!best || best.all < 0.6) return null;
    if (!best.ok) { var f = helpSentences(helpClean(best.p.extract)); return { say: 'I couldn\u2019t find the exact answer, but this is about it: ' + f[0], page: best.p.title }; }
    return { say: best.s, page: best.p.title };
  }
  // What a word means, from Wiktionary.
  async function helpWord(text) {
    var m = /^(?:what (?:does|is the meaning of)|define|definition of|what(?:s| is) the (?:definition|meaning) of|meaning of) (?:the word )?["\u201C]?([a-z-]{2,30})["\u201D]?(?: mean| means)?$/i.exec(helpPlain(text).replace(/['\u2019]/g, '')); if (!m) return null;
    var w = m[1].toLowerCase(), j = await helpJson('https://en.wiktionary.org/api/rest_v1/page/definition/' + encodeURIComponent(w)), l = j && j.en; if (!l) return null;
    var got = l.map(function (x) { var d = x.definitions.map(function (y) { return new DOMParser().parseFromString(y.definition, 'text/html').body.textContent.replace(/\s+/g, ' ').trim(); }).filter(Boolean)[0]; return d ? x.partOfSpeech.toLowerCase() + ': ' + d : ''; }).filter(Boolean).slice(0, 2);
    return got.length ? { say: '\u201C' + w + '\u201D, ' + got.join(' As a ').replace(/([^.])( As a |$)/g, '$1.$2'), page: w, word: 1 } : null;
  }
  function helpWeb(q) { return ['Search the web', function () { newTabFrom(q); }]; }
  // An answer to something that isn't about Simple Proxy. later: the rest, once it's looked up.
  function helpOther(text) {
    var small = helpSmall(text), p = helpPlain(text), not = 'That\u2019s not about Simple Proxy, ';
    if (small) return { say: small.plain || small.shut ? small.say : not + 'but I\u2019ll still answer it: ' + small.say, btns: [] };
    if (/^(write|make me|create|compose|draw|generate|rewrite|summarize|code)\b|\b(essay|poem|song lyrics)\b/i.test(p)) return { say: not + 'and I can\u2019t write things like that: I\u2019m a small built-in helper, not a big AI.', btns: [['Open Duck.ai', function () { newTabFrom('https://duck.ai/'); }], helpWeb(p)] };
    if (/\bweather\b|\btemperature (outside|today|in)\b/i.test(p)) return { say: not + 'and I can\u2019t look up the weather. A search shows it right away.', btns: [helpWeb(p)] };
    if (/^(turn|switch|set|change|make|enable|disable|add|remove|stop|block|hide|get rid|restore)\b/i.test(p)) return { say: 'I don\u2019t know how to do that. If it\u2019s about Simple Proxy, try the name of the setting, or press \u201CSomething wrong?\u201D to tell the owner.', btns: [helpWeb(p)] };
    if (!helpWebOn) return { say: not + 'and looking up other things is turned off. You can turn on Answer other questions in Settings \u2192 General.', btns: [helpWeb(p)] };
    if (noNet()) return { say: not + 'and I can\u2019t look it up without internet.', btns: [] };
    // "How tall is he": the one from before.
    if (helpAbout && /\b(he|she|they|it|him|her|his|their|its)\b/i.test(p) && !helpSubject(p.replace(/\b(he|she|they|it|him|her|his|hers|their|its|born|die|died|live|from|made|invented)\b/gi, '')).length) p = p.replace(/\b(he|she|they|it|him|her|his|their|its)\b/i, helpAbout);
    // Steps and opinions aren't in an encyclopedia.
    var open = /^(how (do|can|to|should|would)|what should|should i|which .* should|recommend|best )\b|\bbest\b|\bnear me\b/i.test(p);
    var nothing = { say: not + 'and I didn\u2019t find a short answer for it. A web search will do better.', btns: [helpWeb(p)] };
    return { say: 'That\u2019s not about Simple Proxy, but I\u2019ll look it up\u2026', btns: [], later: (open ? Promise.resolve(null) : helpFact(p).catch(function () { return null; }).then(function (r) { return r || helpWord(p).catch(function () { return null; }); }).then(function (r) { return r || helpWiki(p); })).then(function (r) {
      if (!r || !r.say) return nothing;
      if (!r.word) helpAbout = r.page;
      var say = r.say.length > 480 ? r.say.slice(0, 470).replace(/\s\S*$/, '') + '\u2026' : r.say;
      return { say: not + 'but I\u2019ll still answer it: ' + say + ' (From ' + (r.word ? 'Wiktionary' : r.from || 'Wikipedia') + ', \u201C' + r.page + '\u201D)', btns: [['Read more', function () { newTabFrom('https://en.' + (r.word ? 'wiktionary' : 'wikipedia') + '.org/wiki/' + encodeURIComponent(r.page.replace(/ /g, '_'))); }], helpWeb(p)] };
    }, function () { return { say: not + 'and I couldn\u2019t look it up: Wikipedia isn\u2019t answering. Try again in a moment.', btns: [helpWeb(p)] }; }) };
  }

  /* ---- questions while typing, and what to ask next ---- */
  function helpIdeas(typed) {
    var w = helpWords(typed); if (!w.length || typed.length < 2) return [];
    var last = w[w.length - 1], hits = [], key = w.filter(function (x) { return !helpStop(x); });
    if (!key.length) return [];
    helpMake().list.forEach(function (t) {
      if (t.x.same) return;
      var n = Math.max.apply(null, t.phrases.map(function (p, i) { var pw = helpWords(p), c = 0; key.forEach(function (k) { var at = pw.findIndex(function (y) { return k === last ? y.indexOf(k) === 0 : helpStem(y) === helpStem(k); }); if (at >= 0) c += 1 + (at ? 0 : 0.3) + (i === t.phrases.length - 1 ? 0.5 : 0); }); return c >= key.length ? c - pw.length * 0.05 : 0; }));
      if (n > 0) hits.push([n, t]);
    });
    return hits.sort(function (a, b) { return b[0] - a[0]; }).slice(0, 3).map(function (h) { return helpQuestion(h[1], 0); }).filter(function (x, i, a) { return x.toLowerCase() !== typed.trim().toLowerCase() && a.indexOf(x) === i; });
  }
  function helpQuestion(t, i) {
    var e = helpEl(t), n = t.name;
    if (i === 1) return 'Where is ' + n + '?';
    if (helpIsSwitch(e)) return 'How do I turn ' + (e.checked ? 'off ' : 'on ') + n + '?';
    if (t.x.go === '*games' && n !== 'Games') return 'How do I play ' + n + '?';
    return e && e.tagName === 'SELECT' ? 'How do I change ' + n + '?' : 'Tell me about ' + n;
  }
  // One or two things people ask next about the same topic.
  function helpNext(t, kind) {
    var x = t.x, e = helpEl(t), out = [];
    if (!t || x.same) return [];
    if (x.controls && kind !== 'controls') out.push('What are the controls?');
    if (x.friends && kind !== 'friends') out.push('Can I play it with friends?');
    if (kind !== 'what' && kind !== 'effect') out.push('What does it do?');
    if (kind === 'what' && helpIsSwitch(e)) out.push('Is it on?');
    if (x.off && helpIsSwitch(e) && e.checked && kind !== 'effect') out.push('What happens if I turn it off?');
    if (x.safe && kind !== 'safe') out.push('Is it safe?');
    if (x.fix && kind !== 'fix' && !x.off) out.push('What if it doesn\u2019t work?');
    if (x.key && keymap[x.key] && kind !== 'key') out.push('What\u2019s the shortcut for it?');
    return out.slice(0, 2);
  }
  function drawHelpIdeas() {
    var box = $('helpIdeas'), list = helpIdeas($('helpIn').value); box.textContent = ''; box.hidden = !list.length;
    list.forEach(function (q) { var b = helpButton(q, function () { $('helpIn').value = ''; drawHelpIdeas(); helpAsk(q); $('helpIn').focus(); }); box.appendChild(b); });
  }
  $('helpIn').addEventListener('input', drawHelpIdeas);

  /* ------------------------------------------------- the help chat: a window of its own */
  // Where it was put, and how big. Without x it stands in its corner.
  var KEY_HELPWIN = 'simpleProxyCurl.helpWin', hwin = (function () { var w = loadJson(KEY_HELPWIN) || {}, o = {}; ['x', 'y', 'w', 'h'].forEach(function (k) { if (isFinite(w[k]) && w[k] !== null) o[k] = Number(w[k]); }); if (Object.keys(o).length < 4) o = {}; o.max = !!w.max; o.min = false; return o; })();
  function helpSaveWin() { store(KEY_HELPWIN, JSON.stringify({ x: hwin.x, y: hwin.y, w: hwin.w, h: hwin.h, max: hwin.max })); }
  function helpPlace() {
    var b = $('helpBox'), s = b.style, W = innerWidth, H = innerHeight, max = hwin.max && !hwin.min;
    s.left = s.top = s.right = s.bottom = s.width = s.height = '';
    b.classList.toggle('min', hwin.min); b.classList.toggle('max', max);
    $('helpMin').title = hwin.min ? 'Open it again' : 'Minimize'; $('helpMin').setAttribute('aria-label', $('helpMin').title); $('helpMin').setAttribute('aria-expanded', String(!hwin.min));
    $('helpMax').title = max ? 'Smaller again' : 'Maximize'; $('helpMax').setAttribute('aria-label', $('helpMax').title);
    if (max) { var top = Math.max(0, $('chrome').getBoundingClientRect().bottom) + 8; if (top > H - 260) top = 8; s.left = s.right = s.bottom = '8px'; s.top = top + 'px'; s.width = s.height = 'auto'; return; }
    if (hwin.x === undefined) return;
    var w = Math.min(hwin.w, W - 8), h = Math.min(hwin.h, H - 8), y = hwin.y;
    s.right = s.bottom = 'auto'; s.width = w + 'px';
    if (hwin.min) { h = b.querySelector('.ht').offsetHeight + 2; y = hwin.y + hwin.h - h; } else s.height = h + 'px';
    s.left = Math.round(Math.max(0, Math.min(hwin.x, W - w))) + 'px'; s.top = Math.round(Math.max(0, Math.min(y, H - h))) + 'px';
  }
  function helpSize(how) {
    if (how === 'min') hwin.min = !hwin.min; else if (how === 'max') { hwin.max = hwin.min ? true : !hwin.max; hwin.min = false; } else { hwin.max = hwin.min = false; }
    helpPlace(); helpSaveWin(); if (!hwin.min) { helpDown(); $('helpIn').focus(); }
  }
  // Full size is in the way of what an answer shows: back to a window first.
  function helpAside() { if (hwin.max && !hwin.min) { hwin.max = false; helpPlace(); helpSaveWin(); } }
  $('helpMin').addEventListener('click', function () { helpSize('min'); });
  $('helpMax').addEventListener('click', function () { helpSize('max'); });
  $('helpBox').querySelector('.ht').addEventListener('dblclick', function (e) { if (!e.target.closest('button')) helpSize(hwin.min ? 'min' : 'max'); });
  window.addEventListener('resize', function () { if (helpOpen) helpPlace(); });
  $('helpBox').addEventListener('pointerdown', function (e) {
    var b = this, grip = e.target.closest('.hz'), el = grip || e.target.closest('.ht'); if (e.button || !el || e.target.closest('button')) return;
    var r = b.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, at = grip ? grip.dataset.at : '', moved = false, off = 0;
    if (grip) e.preventDefault();
    el.setPointerCapture(e.pointerId);
    var cover = document.createElement('div'); cover.style.cssText = 'position:fixed;inset:0;z-index:2147483646;cursor:' + (grip ? getComputedStyle(el).cursor : 'move'); document.body.appendChild(cover);      // (over the pages, which would take the mouse)
    function move(ev) {
      var dx = ev.clientX - x0, dy = ev.clientY - y0, W = innerWidth, H = innerHeight;
      if (!moved) {
        if (Math.abs(dx) + Math.abs(dy) < 4) return;
        moved = true;
        if (hwin.max && !hwin.min) {      // pulled out of full size: it follows the mouse
          hwin.max = false; if (hwin.x === undefined) { hwin.w = Math.min(370, W - 24); hwin.h = Math.min(500, H - 110); }
          r = { left: x0 - Math.min(hwin.w, W - 8) / 2, top: r.top, right: 0, bottom: 0, width: hwin.w, height: hwin.h };
        } else if (hwin.x === undefined) { hwin.w = r.width; hwin.h = hwin.min ? Math.min(500, H - 110) : r.height; }
        if (hwin.min) off = r.height - hwin.h;
      }
      if (!grip) { hwin.x = Math.max(0, Math.min(r.left + dx, W - Math.min(hwin.w, W - 8))); hwin.y = Math.max(0, Math.min(r.top + dy, H - (hwin.min ? r.height : Math.min(hwin.h, H - 8)))) + off; helpPlace(); return; }
      var L = r.left, T = r.top, R = r.right, B = r.bottom;
      if (/l/.test(at)) L = Math.max(0, Math.min(L + dx, R - 280)); if (/r/.test(at)) R = Math.min(W, Math.max(R + dx, L + 280));
      if (/t/.test(at)) T = Math.max(0, Math.min(T + dy, B - 240)); if (/b/.test(at)) B = Math.min(H, Math.max(B + dy, T + 240));
      hwin.x = L; hwin.y = T; hwin.w = R - L; hwin.h = B - T; helpPlace();
    }
    function end() { cover.remove(); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); if (moved) helpSaveWin(); }
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  });

  /* ---- where you are ---- */
  var KEY_HELPPAGE = 'simpleProxyCurl.helpPage', helpPageOn = load(KEY_HELPPAGE) !== '0', helpWhereTimer = 0, helpWhereWas = '';
  $('helpPageToggle').checked = helpPageOn;
  $('helpPageToggle').addEventListener('change', function () { helpPageOn = this.checked; store(KEY_HELPPAGE, helpPageOn ? null : '0'); drawHelpWhere(); });
  function helpWhere() {
    var t = active(), pane = document.querySelector('#snav .on, #snav [aria-current]');
    if (settingsOpen) return { at: 'settings', name: 'Settings' + (pane ? ' \u2192 ' + pane.textContent.trim() : '') };
    if (!$('gamesPage').hidden) return { at: 'games', name: 'Games' };
    if (pageOpenUnder()) { var h = siteOf(t.url).replace(/^www\./, ''), n = String(t.title || '').trim(); return { at: 'page', host: h || t.url, title: n && n !== h && n !== t.url ? n : '', name: (n && n !== h && n !== t.url ? n + ' \u00B7 ' : '') + (h || t.url) }; }
    return { at: 'home', name: 'the home screen' };
  }
  function drawHelpWhere() {
    if (!helpOpen) { clearInterval(helpWhereTimer); helpWhereTimer = 0; return; }
    var w = helpWhere(), ask = w.at === 'page' && helpPageOn, now = w.name + '|' + ask;
    if (now === helpWhereWas) return;
    helpWhereWas = now; $('helpAt').textContent = 'You\u2019re on ' + w.name; $('helpAt').title = w.name; $('helpSum').hidden = !ask;
    $('helpIn').placeholder = ask ? 'Ask about this page or anything else' : 'Ask me anything';
  }
  $('helpSum').addEventListener('click', function () { helpAsk('Summarize this page'); });

  /* ---- what the open page says ---- */
  // Runs in the page: its visible text and what it says about itself. Nothing typed into it, and nothing leaves this computer.
  function spAskFor(W, D) {
    function meta(n) { for (var i = 0; i < n.length; i++) { var m = D.querySelector('meta[property="' + n[i] + '"],meta[name="' + n[i] + '"],meta[itemprop="' + n[i] + '"]'), v = m && m.getAttribute('content'); if (v && v.trim()) return v.trim().slice(0, 600); } return ''; }
    function txt(e) { return e ? String(e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
    var b = D.body, main = null, all = b ? String(b.innerText || '') : '';
    D.querySelectorAll('article,main,[role=main],#mw-content-text').forEach(function (e) { var n = String(e.innerText || '').length; if (n > 200 && (!main || n > main.n * 1.5)) main = { n: n, e: e }; });
    var core = main ? String(main.e.innerText || '') : '', o = { title: String(D.title || '').slice(0, 300), h1: '', desc: meta(['og:description', 'description', 'twitter:description']), site: meta(['og:site_name']).slice(0, 80), by: '', date: meta(['article:published_time', 'datePublished', 'date']).slice(0, 40), price: '', rate: '' };
    o.h1 = txt((main && main.e.querySelector('h1')) || D.querySelector('h1')).slice(0, 300);
    o.by = meta(['author', 'article:author']); if (/^https?:/.test(o.by)) o.by = ''; if (!o.by) o.by = txt(D.querySelector('[rel=author],[itemprop=author],.byline,.author,#owner #channel-name a')).replace(/^(written |posted )?by\s+/i, '').slice(0, 120);
    var tm = D.querySelector('time[datetime]'); if (!o.date && tm) o.date = String(tm.getAttribute('datetime')).slice(0, 40);
    // What shops and articles say about themselves for search engines.
    function look(x, deep) {
      if (!x || typeof x !== 'object' || deep > 6) return;
      if (Array.isArray(x)) { x.slice(0, 40).forEach(function (y) { look(y, deep + 1); }); return; }
      var of = Array.isArray(x.offers) ? x.offers[0] : x.offers;
      if (of && !o.price && (of.price || of.lowPrice)) o.price = String(of.price || of.lowPrice).slice(0, 20) + ' ' + String(of.priceCurrency || '').slice(0, 5);
      var r = x.aggregateRating; if (r && r.ratingValue && !o.rate) o.rate = String(r.ratingValue).slice(0, 6) + ' out of ' + String(r.bestRating || 5).slice(0, 4) + (r.reviewCount || r.ratingCount ? ' (' + String(r.reviewCount || r.ratingCount).slice(0, 12) + ' ratings)' : '');
      if (!o.by && x.author) { var a = Array.isArray(x.author) ? x.author[0] : x.author; o.by = String(a && a.name || (typeof a === 'string' ? a : '')).slice(0, 120); }
      if (!o.date && typeof x.datePublished === 'string') o.date = x.datePublished.slice(0, 40);
      if (x['@graph']) look(x['@graph'], deep + 1); if (x.mainEntity) look(x.mainEntity, deep + 1);
    }
    [].slice.call(D.querySelectorAll('script[type="application/ld+json"]'), 0, 12).forEach(function (s) { try { look(JSON.parse(s.textContent), 0); } catch (e) {} });
    if (!o.price && meta(['product:price:amount', 'og:price:amount', 'price'])) o.price = meta(['product:price:amount', 'og:price:amount', 'price']) + ' ' + meta(['product:price:currency', 'og:price:currency', 'priceCurrency']);
    o.heads = [].slice.call((main ? main.e : D).querySelectorAll('h1,h2,h3,h4'), 0, 300).filter(function (h) { return h.getClientRects().length; }).map(function (h) { return txt(h).slice(0, 160); }).filter(Boolean);
    o.core = core.slice(0, 250000); o.all = core.length > 249000 ? '' : all.slice(0, 250000);
    o.mail = [].slice.call(D.querySelectorAll('a[href^="mailto:"]'), 0, 5).map(function (a) { return a.getAttribute('href').slice(7).split('?')[0]; }); o.tel = [].slice.call(D.querySelectorAll('a[href^="tel:"]'), 0, 5).map(function (a) { return a.getAttribute('href').slice(4); });
    o.tops = []; [].slice.call((main ? main.e : D).querySelectorAll('a'), 0, 1500).some(function (a) { var s = String(a.textContent || '').replace(/\s+/g, ' ').trim(); if (s.length > 24 && s.length < 160 && a.getClientRects().length && o.tops.indexOf(s) < 0) o.tops.push(s); return o.tops.length > 11; });
    o.pics = [].filter.call(D.images, function (i) { return i.clientWidth > 60 && i.clientHeight > 60; }).length; o.links = D.links.length; o.lang = String(D.documentElement.lang || '').slice(0, 12);
    return o;
  }
  async function helpRead(t) {
    for (var i = 0; t.loading && i < 30; i++) await sleep(100);
    var o = null, copy = null;
    if (t.pdf) copy = await askPdf(t, 'text');
    else if ((t.doc && t.doc.alive) || pageKind(t) === 'curl') o = await runInPage(t, spAskFor, null, 8000);
    else copy = await readerCopy(t.url, t.box);
    if (copy) { var l = copy.blocks.filter(function (b) { return Array.isArray(b.x); }).map(function (b) { return b.x.map(function (r) { return r.s; }).join(''); }); o = { title: copy.title || t.title || '', h1: copy.title || '', desc: '', site: copy.site || '', by: copy.by || '', date: copy.date || '', price: '', rate: '', heads: copy.blocks.filter(function (b) { return b.k === 'h'; }).map(function (b) { return b.x.map(function (r) { return r.s; }).join(''); }), core: l.join('\n'), all: '', mail: [], tel: [], pics: 0, links: 0, lang: copy.lang || '' }; }
    if (!o) return null;
    // It's the page's word: only text, and never more than this.
    ['title', 'h1', 'desc', 'site', 'by', 'date', 'price', 'rate', 'core', 'all', 'lang'].forEach(function (k) { o[k] = String(o[k] || ''); });
    ['heads', 'mail', 'tel', 'tops'].forEach(function (k) { o[k] = (Array.isArray(o[k]) ? o[k] : []).slice(0, 300).map(String); });
    // The heading, if the page's title agrees with it. Otherwise it's one of many.
    o.name = (o.h1 && (!o.title || o.title.toLowerCase().indexOf(o.h1.toLowerCase().slice(0, 40)) >= 0) ? o.h1 : o.title) || t.title || siteOf(t.url); o.main = o.core.length > 300 ? o.core : o.all || o.core;
    return o;
  }
  // Its sentences and table rows, each with the heading it's under.
  function helpBits(text, heads) {
    var out = [], under = '', hs = {}, back = false; heads.forEach(function (h) { hs[h] = 1; });
    text.split('\n').some(function (raw, at, lines) {
      var l = raw.replace(/[^\S\t]+/g, ' ').replace(/\[(?:\d+|[a-z]|edit|note \d+|citation needed)\]/gi, '').trim(); if (l.length < 2) return false;
      if (hs[l.replace(/\s+/g, ' ')]) { under = l; back = at > lines.length * 0.4 && /^(references|notes|footnotes|citations|sources|bibliography|external links|further reading|see also|works cited)$/i.test(l); return false; }
      if (back || /^(\w{1,3}\. ?\^|\^|\u2191)|\b(redirects? here|other uses, see|not to be confused with)\b|^(this article is about|for other uses|main articles?:|see also:|further information:)|\bArchived from the original\b/i.test(l)) return false;
      var row = /^([^\t]{2,60})\t+\s*([^\t].*)$/.exec(l) || /^([A-Z][^:.]{1,40}): (.{1,200})$/.exec(l);
      if (row) { out.push({ s: row[1].trim().replace(/:$/, '') + ': ' + row[2].replace(/\t+/g, ', ').trim(), label: row[1].trim(), value: row[2].replace(/\t+/g, ', ').trim(), under: under }); return out.length > 5000; }
      l = l.replace(/\t+/g, ' '); (l.length > 90 ? helpSentences(l) : [l]).forEach(function (s) { out.push({ s: s, under: under }); });
      return out.length > 5000;
    });
    return out;
  }
  function helpCut(s, n) { return s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '\u2026' : s; }
  function helpStop1(s) { s = s.trim(); return /[.!?\u2026:"\u201D)]$/.test(s) ? s : s + '.'; }
  function helpOnPage(raw) {
    var p = helpCut(raw.split(/[\[\t]/)[0].trim(), 60).replace(/\u2026$/, ''); return ['Show me on the page', function () { helpAside(); closeSettings(); closeGames(); openFind(); $('findInput').value = p; $('findInput').dispatchEvent(new Event('input', { bubbles: true })); }];
  }
  function helpShort(o) {
    var bits = helpBits(o.main, o.heads).filter(function (b) { return !b.label && b.s.length > 45 && b.s.length < 420 && /[.!?]["\u201D)]?$/.test(b.s); }), seen = {}, freq = {}, top = 0;
    bits = bits.filter(function (b) { if (seen[b.s]) return false; seen[b.s] = 1; return !/\b(cookies?|subscribe|newsletter|sign (in|up)|log in|all rights reserved|javascript|privacy policy)\b/i.test(b.s); }).slice(0, 700);
    if (bits.length < 4) return '';
    bits.forEach(function (b) { b.w = helpSubject(b.s).filter(function (x) { return !helpStop(x) && x.length > 2; }).map(helpStem).filter(function (x, i, a) { return a.indexOf(x) === i; }); b.w.forEach(function (x) { freq[x] = (freq[x] || 0) + 1; top = Math.max(top, freq[x]); }); });
    var named = helpSubject(o.name).map(helpStem), want = bits.length > 30 ? 4 : 3, pick = [];
    bits.forEach(function (b, i) { b.at = i; b.v = b.w.reduce(function (n, x) { return n + freq[x] / top + (named.indexOf(x) >= 0 ? 0.5 : 0); }, 0) / Math.sqrt(8 + b.w.length) + (i < 3 ? 1.2 - i * 0.3 : 0) + (i < bits.length / 5 ? 0.15 : 0) - (/^(he|she|it|they|this|that|these|but|and|however|also)\b/i.test(b.s) ? 0.25 : 0) - (/\?$/.test(b.s) ? 0.5 : 0); });
    // How it begins says what it is.
    bits.slice(0, 6).some(function (b) { if (b.w.some(function (x) { return named.indexOf(x) >= 0; })) { b.v += 9; return true; } return false; });
    bits.slice().sort(function (a, b) { return b.v - a.v; }).some(function (b) {
      if (!pick.some(function (p) { return b.w.filter(function (x) { return p.w.indexOf(x) >= 0; }).length > Math.min(b.w.length, p.w.length) * 0.6; })) pick.push(b);
      return pick.length >= want;
    });
    return pick.sort(function (a, b) { return a.at - b.at; }).map(function (b) { return '\u2022 ' + helpCut(helpClean(b.s), 260); }).join('\n');
  }
  function helpDay(s) { var d = new Date(/^\d{4}-\d\d-\d\d$/.test(s) ? s + 'T12:00' : s); return s && !isNaN(d) ? d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''; }
  // Words that answer a kind of question, when the page uses other ones than the question.
  var HELP_NEED = [[/\bhow old\b|\bwhat age\b|\bbirthday\b|\bborn\b/, 'born birth age aged'], [/\bhow (tall|high)\b|\bheight\b/, 'height tall elevation high'], [/\bhow (many people|big is the population)\b|\bpopulation\b/, 'population inhabitants residents'], [/\bhow (big|large)\b|\barea\b/, 'area size'],
    [/\bhow long\b/, 'length duration runtime time long hours minutes'], [/\bhow (heavy|much does .* weigh)\b|\bweight\b/, 'weight mass weighs'], [/\bhow fast\b/, 'speed fast mph'], [/\b(come|came) out\b|\breleased?\b/, 'released release premiered launched published'], [/\bwhere\b.*\b(from|live|located|is)\b/, 'location located country city headquarters address based origin'],
    [/\b(ingredients?)\b/, 'ingredients'], [/\b(open|close|hours)\b/, 'hours open opening closes'], [/\b(die|died|dead|death)\b/, 'died death'], [/\b(wife|husband|married|spouse)\b/, 'spouse married wife husband'], [/\b(ship|shipping|deliver\w*|arrive)\b/, 'shipping delivery delivered ships arrives'], [/\b(return|refund)s?\b/, 'return returns refund refunds']];
  var HELP_THIS = /\b(this|that|the|my|current) (web ?)?(page|site|website|article|story|post|text|video|product|item|recipe|tab|one|thing|guy|person|place|game|song|movie|book)\b|\b(on|in|from) (here|it)\b|\bhere\b|\bit says?\b|\bdoes it\b/;
  function helpTell(q, text, o, sure) {
    var say = function (s, btns) { return { say: s, btns: btns || [] }; }, t = active(), host = siteOf(t.url).replace(/^www\./, '') || t.url;
    var mins = Math.max(1, Math.round(o.core.split(/\s+/).length / 220)), day = helpDay(o.date), desc = helpCut(o.desc || '', 300), m;
    if (HELP_PAGEQ.where.test(q)) {
      var first = desc || (helpBits(o.main, o.heads).filter(function (b) { return !b.label && b.s.length > 60 && /[.!?]$/.test(b.s); })[0] || { s: '' }).s;
      return say('You\u2019re on ' + (o.site && o.site.toLowerCase() !== host.toLowerCase() ? o.site + ' (' + host + ')' : host) + '. The page is \u201C' + helpCut(o.name, 140) + '\u201D.' + (first ? ' ' + helpStop1(helpCut(helpClean(first), 280)) : ''), [['Summarize it', function () { helpAsk('Summarize this page'); }]]);
    }
    if (HELP_PAGEQ.sum.test(q)) {
      var sum = helpShort(o), heads = o.heads.filter(function (h) { return h !== o.name && h.length > 3; });
      if (sum) return say('\u201C' + helpCut(o.name, 140) + '\u201D, in short:\n' + sum);
      if (heads.length < 2 && o.tops.length > 2) heads = o.tops;
      if (desc || heads.length > 1) return say('This is \u201C' + helpCut(o.name, 140) + '\u201D.' + (desc ? ' ' + helpStop1(desc) : '') + (heads.length > 1 ? '\nOn the page:\n' + heads.slice(0, 6).map(function (h) { return '\u2022 ' + helpCut(h, 90); }).join('\n') : ''));
      return say('This is \u201C' + helpCut(o.name, 140) + '\u201D. There\u2019s very little text on it, so I can\u2019t sum it up.');
    }
    if (/^who (wrote|made|posted|uploaded|published|is the author)\b.*\b(this|it|author|article|page|post|video)\b|\bauthor\b/.test(q)) return o.by ? say('It\u2019s by ' + helpStop1(o.by) + (day ? ' It\u2019s from ' + day + '.' : '')) : say('The page doesn\u2019t say who made it, as far as I can see.');
    if (/^when (was|is|did)\b.*\b(this|it|article|page|post|video)\b.*\b(written|published|posted|made|uploaded|from|updated|come out)\b|^how old is (this|the) (article|page|post|video|story)\b|^what is the date of\b/.test(q)) return day ? say('It\u2019s from ' + day + '.') : say('The page doesn\u2019t give a date, as far as I can see.');
    if (/\bhow (long|many words|many minutes)\b.*\b(read|article|page|this|words)\b/.test(q) && !/\bvideo\b/.test(q)) return say('About ' + o.main.split(/\s+/).length.toLocaleString('en-US') + ' words, so around ' + plural(mins, 'minute', 'minutes') + ' of reading.');
    if (/\b(headings?|headlines?|sections?|topics|chapters|contents)\b/.test(q) && o.heads.length) return say('The headings here:\n' + o.heads.filter(function (h, i, a) { return a.indexOf(h) === i; }).slice(0, 14).map(function (h) { return '\u2022 ' + helpCut(h, 100); }).join('\n') + (o.heads.length > 14 ? '\nand ' + (o.heads.length - 14) + ' more.' : ''));
    if (/\bhow many (pictures|images|photos|links)\b/.test(q)) return say(/links/.test(q) ? 'There are ' + plural(o.links, 'link', 'links') + ' on this page.' : 'I see ' + plural(o.pics, 'picture', 'pictures') + ' on this page.');
    if (/\b(title|called|name) (of|is)?\b.*\b(this|page|article|video)\b|^what is (this|it) called\b/.test(q)) return say('It\u2019s called \u201C' + helpCut(o.name, 200) + '\u201D.');
    if (/\b(how much (is|does|for)|price|cost|costs)\b/.test(q) && HELP_THIS.test(q + ' it says') && (HELP_THIS.test(q) || /\b(it|this)\b/.test(q) || /^(whats |what is )?the (price|cost)$/.test(q))) {
      var cash = o.price.trim() || (o.main.match(/(?:[$\u20AC\u00A3]\s?\d[\d,]*(?:\.\d\d)?|\d[\d,.]*\s?(?:USD|EUR|dollars|\u20AC))/) || [''])[0]; if (cash) return say('The page says ' + cash.replace(/^([\d.,]+) USD$/, '$$$1') + '.', o.price ? [] : [helpOnPage(cash)]);
    }
    if (/\b(rating|rated|stars|reviews?)\b/.test(q) && o.rate) return say('It\u2019s rated ' + o.rate + '.');
    if (/\b(e ?mail|phone|telephone|contact)\b/.test(q)) {
      var mail = o.mail[0] || (o.main.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/) || [''])[0], tel = o.tel[0] || (o.main.match(/(?:\+\d[\d ()-]{7,}\d|\(\d{3}\) ?\d{3}-\d{4}|\b\d{3}-\d{3}-\d{4}\b)/) || [''])[0];
      if (/mail/.test(q)) tel = ''; else if (/phone/.test(q)) mail = '';
      if (mail || tel) return say('The page gives ' + [mail && 'the email address ' + mail, tel && 'the phone number ' + tel].filter(Boolean).join(' and ') + '.');
    }
    // Anything else: the part of the page that has the words of the question.
    var about = (m = /\b(?:say|says|mention|mentions|said|talk|talks|written|read|anything|something|info|information|find)\b(?: anything| something)?(?: about| of| on)? (.+)$/.exec(q)) && sure, core = about ? m[1] : q;
    core = core.replace(HELP_THIS, ' ').replace(/\b(page|article|website|site|says?|according|tell|mention\w*|anything|something|he|she|his|him|hers?|they|them|their|its|policy|amount|number|total|kind|type|last)\b/g, ' ');
    var subj = helpSubject(core).map(helpStem).filter(function (x, i, a) { return a.indexOf(x) === i; }), need = HELP_NEED.filter(function (n) { return n[0].test(q); })[0], nw = need ? need[1].split(' ').map(helpStem) : [];
    subj = subj.filter(function (x) { return nw.indexOf(x) < 0; });
    var intro = /^(who|what) (is|are|was) (he|she|it|they|this (person|guy|man|woman|place|thing|game|animal|company))$/.test(q);
    if (!subj.length && !need && !intro) return null;
    var bits = helpBits(o.main, o.heads), named = helpWords(o.name).map(helpStem), df = {}, hits = [];
    if (o.all && o.main !== o.all) { var got = {}; bits.forEach(function (b) { got[b.s] = 1; }); helpBits(o.all, o.heads).forEach(function (b) { if (!got[b.s] && bits.length < 7000) { b.far = 1; bits.push(b); } }); }
    bits.forEach(function (b) { b.w = helpWords(b.s).map(helpStem); b.l = b.label ? helpWords(b.label).map(helpStem) : null; subj.forEach(function (x) { if (b.w.indexOf(x) >= 0) df[x] = (df[x] || 0) + 1; }); });
    var rest = subj.filter(function (x) { return named.indexOf(x) < 0; }), wt = function (x) { return Math.log(2 + bits.length / (1 + (df[x] || 0))); }, whole = subj.reduce(function (n, x) { return n + wt(x); }, 0) + (need ? 3 : 0);
    // "Who is ..." of what the page is about: how it begins.
    if (!rest.length && !need && (intro || /^(what|who|whats|whos|tell|explain|describe)\b/.test(q))) { var start = bits.filter(function (b) { return !b.label && !b.far && b.s.length > 50 && /[.!?]$/.test(b.s) && named.some(function (n) { return b.w.indexOf(n) >= 0; }); })[0]; if (start) return say(helpCut(helpClean(start.s), 420), [helpOnPage(start.s)]); }
    if (!rest.length && !need) return null;
    var num = /\b(how (old|tall|high|many|much|far|long|big|large|fast|deep|heavy)|when|what year|population|price|date)\b/.test(q);
    var lead = 0;
    bits.forEach(function (b, i) {
      if (!b.label && b.s.length > 50) lead++;
      if (b.s.length < 3 || b.s.length > 900) return;
      var head = b.under ? helpWords(b.under).map(helpStem) : [], v = 0, real = 0;
      subj.forEach(function (x) { if (b.w.indexOf(x) >= 0) { v += wt(x); if (named.indexOf(x) < 0) real++; } else if (named.indexOf(x) >= 0) v += wt(x) * 0.7; else if (head.indexOf(x) >= 0) { v += wt(x) * 0.6; real += 0.5; } });
      var fit = need && nw.some(function (x) { return b.w.indexOf(x) >= 0; }); if (fit) { v += 3; real++; }
      if (!real || rest.length && !fit && real < 1 || rest.length && !rest.some(function (x) { return b.w.indexOf(x) >= 0 || head.indexOf(x) >= 0; })) return;
      var cover = v / whole, rank = cover + (b.l && (b.l.some(function (x) { return subj.indexOf(x) >= 0; }) || need && b.l.some(function (x) { return nw.indexOf(x) >= 0; })) ? 0.35 : 0) - (b.far ? 0.2 : 0) - i / bits.length * 0.08 - (b.s.length < 25 && !b.label ? 0.25 : 0) - (/\?$/.test(b.s) ? 0.3 : 0);
      if (!b.label && lead < 12) rank += 0.2;
      if (/^who\b/.test(q) && /[a-z,] [A-Z][\w\u00C0-\u024F]+ [A-Z][\w\u00C0-\u024F]+/.test(b.s)) rank += 0.2;
      if (need && num && /\d[\d,.]*\)? ?(m|ft|cm|km|mi|met\w+|feet|miles|kg|lb|tonnes|years|minutes|hours|mph|km\/h)\b[^.]{0,25}\b(tall|high|long|old|deep|wide)\b/.test(b.s)) rank += 0.3; rank -= Math.min(b.s.length, 600) / 2400;
      if (HELP_PRON.test(q) && !b.label && named.some(function (x) { return b.w.indexOf(x) >= 0; })) rank += 0.15;
      if (num) rank += /\d/.test(b.s) ? 0.15 : -0.35;
      hits.push({ b: b, cover: cover, rank: rank, i: i });
    });
    hits.sort(function (a, b) { return b.rank - a.rank; });
    var best = hits[0], short = function (b) { return helpStop1(helpCut(helpClean(b.s), 380)); };
    if (about) {
      var list = hits.filter(function (h) { return h.cover >= 0.5; }).slice(0, 3).sort(function (a, b) { return a.i - b.i; });
      if (list.length) return say((list.length > 1 ? 'The page says:\n' + list.map(function (h) { return '\u2022 ' + helpCut(helpClean(h.b.s), 260); }).join('\n') : 'The page says: ' + short(list[0].b)), [helpOnPage(best.b.s)]);
    }
    if (/^(is|are|does|do|did|was|were|has|have|can) /.test(q) && !sure && !(best && best.cover >= 0.9 && subj.length + (need ? 1 : 0) > 1)) return null;
    if (!best || best.cover < (sure ? 0.55 : 0.8) || num && !/\d/.test(best.b.s)) return null;
    // "How old is he": from the day of birth.
    if (/\bhow old\b/.test(q)) { var bd = /((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}|\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})/.exec(best.b.s); if (bd && !/\b(died|death)\b/i.test(o.main.slice(0, 3000))) { var b0 = new Date(bd[1]), n0 = new Date(), yr = n0.getFullYear() - b0.getFullYear() - (n0 < new Date(n0.getFullYear(), b0.getMonth(), b0.getDate()) ? 1 : 0); if (yr >= 0 && yr < 125) return say(yr + ' years old. The page gives ' + bd[1] + ' as the date of birth.', [helpOnPage(bd[1])]); } }
    return say('From this page: ' + short(best.b), [helpOnPage(best.b.value || best.b.s)]);
  }
  var HELP_PAGEQ = {
    where: /^(where am i|(what|which) (site|website|web page|page|tab) (am i|is this|are we|is it|im)\b.*|(what|which) (site|page|website)( is open)?|what am i (on|looking at|seeing)( right now| now)?|whats? (is )?this( (site|website|page|tab|web page|place))?|what is (on )?(my|the) screen|(can you|do you) (see|know) (what|which|where)\b.*\b(on|at|am)( right now)?|(can you|do you) see (my|this|the) (screen|page|site|tab|website))$/,
    sum: /^(can you |could you |please |give me a |a |quick |short )*(summari[sz]e|sum up|summary|tl ?dr|recap|explain (this|the|it)( page| article| site| website| post| story)?$|main (points?|ideas?)|key points|overview|gist)\b|\b(summary|main (points?|ideas?)|key points|gist|takeaways?)\b.*\b(this|page|article|it)\b|^what(s| is| does)? ?(this|the|it)?( (page|site|website|article|story|post|video|text))? ?(is )?(all )?about$|^what is (this|the|it)\b.* about$|^what (is|are) (the )?(main|key) (points?|ideas?)$|^what does (this|the) (page|site|website|article) (say|do)$/,
    fact: /^who (wrote|made|posted|uploaded|published) (this|it)\b|^who is the author\b|^when was (this|it|the (article|page|post|video|story)) (written|published|posted|uploaded|updated)|^how (long|old) is (this|the) (article|page|post|story|read)\b|^how many (words|pictures|images|photos|links|headings|sections)\b|\b(headings?|headlines?|sections) (on|of|in) (this|the)\b|^what (are|is) the (headings|headlines|sections|title)\b|^(how much (is|does) (this|it)( cost)?|what (is|does) (the price|this cost|it cost)|whats the price)\b|^what (is|are) the (rating|reviews)\b|^(what does|does) (it|this|the (page|article|site)) (say|mention|talk)\b|^(whats|what is) (this|it) called$/
  };
  // Where you are, when no page has to be read for it.
  function helpPlaceSay(q) {
    var w = helpWhere(); if (!HELP_PAGEQ.where.test(q) || w.at === 'page' && helpPageOn) return null;
    if (w.at === 'page') return { say: 'You\u2019re on ' + w.host + (w.title ? '. The page is \u201C' + helpCut(w.title, 140) + '\u201D' : '') + '. I can\u2019t read it, because Questions about the page is turned off in Settings \u2192 General.', btns: [] };
    return { say: w.at === 'settings' ? 'You\u2019re in ' + w.name + '. Ask me about any setting here.' : w.at === 'games' ? 'You\u2019re on the Games page. Ask me for a game by its name.' : 'You\u2019re on the home screen. Type a web address or search words in the box to open a site, and then you can ask me about it.', btns: [] };
  }
  var HELP_PRON = /\b(it|he|she|they|his|her|him|their|its)\b/;
  // A question the usual answer was only a guess for: the page is asked first.
  function helpMaybePage(a, text) {
    var q = helpWords(helpPlain(text)).join(' ');
    if (a.later || a.yes || HELP_VERB.test(q) || !/^(who|whos|when|where|what|whats|which|how|why|did|does|is|was|were|are|do they|can i return)\b/.test(q) || !helpForPage(q)) return false;
    return !!a.weak || !a.about || /^(who|whos|when|how (many|much|old|tall|high|far|big|heavy))\b/.test(q) || /\b(he|she|they|his|her|their)\b/.test(q);
  }
  // Is this question for the page? 2: surely, 1: if the page has the answer, 0: no.
  function helpForPage(q) {
    if (!helpPageOn || !pageOpenUnder()) return 0;
    if (HELP_PAGEQ.where.test(q)) return helpWhere().at === 'page' ? 2 : 0;
    if (helpIsPage(q)) return 0;      // (something is wrong with it: that has its own answer)
    if (HELP_PAGEQ.sum.test(q) || HELP_PAGEQ.fact.test(q)) return 2;
    if (/\b(simple ?proxy|sp|settings?|shortcuts?|relay|vpn|work|works|open|load)\b/.test(q) || /^(how (do|can|to) |can i |where (do|can) i |turn |switch )/.test(q)) return 0;
    return /\b(this|the|current) (web ?)?(page|site|website|article|story|post|text|video|product|item|recipe)\b|\b(on|in) here\b|\bsays? (it )?here\b/.test(q) && /^(what|who|whos|whats|when|where|why|which|how|is|are|does|do|did|was|were|tell|according|explain)\b/.test(q) ? 2 : 1;
  }
  // The page's answer. Without one: what comes next (next gives the usual answer).
  async function helpAskPage(text, sure, next, has) {
    var q = helpWords(helpPlain(text)).join(' ').replace(/\bwhats\b/g, 'what is').replace(/\bwhos\b/g, 'who is'), t = active(), o = null, r = null;
    try { o = await helpRead(t); } catch (e) {}
    if (o) { try { r = helpTell(q, text, o, sure === 2); } catch (e) { if (DEBUG) console.error(e); } }
    if (r) return r;
    if (sure === 2 || o && !has && HELP_PRON.test(q) && !helpIsSp(text) && !helpAbout) return { say: o ? 'I didn\u2019t find that on this page. Try other words' + (helpWebOn ? ', or ask without \u201Cthis page\u201D and I\u2019ll look it up.' : '.') : 'I couldn\u2019t read this page. It may still be loading, or it has no text. Try again in a moment.', btns: [helpWeb(helpPlain(text) + ' ' + siteOf(t.url).replace(/^www\./, ''))] };
    var a = next(); return a.later ? a.later : a;
  }
  drawHelpBtn();
