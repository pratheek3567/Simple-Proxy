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
    return ['Show me where', function () { var s = helpSpot(t), e = s && s.go(); drawHelpBtn(); if (!e || !helpFlash(e)) helpSay(s ? 'It\u2019s ' + s.say + ', but it isn\u2019t on the screen right now.' : 'There\u2019s no place for that in Simple Proxy.', []); }];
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
  function newTabFrom(u) { leaveOverlays(); closeSettings(); newTab(u); drawHelpBtn(); if (innerWidth <= 640) closeHelp(); }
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
  drawHelpBtn();
