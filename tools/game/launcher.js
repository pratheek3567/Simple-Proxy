  /* ------------------------------------------------- the game pages' own tools
     Graphics (also by itself when it lags), frames per second, pictures and clips, controller.
     The names between double underscores are filled in by tools/make-game-page.js. */
  function gameSend(what, more) {
    tabs.forEach(function (t) { if (t.doc && t.doc.alive) t.doc.send(Object.assign({ sp: t.doc.token, op: 'game', what: what }, more || {})); });
  }
  function gameKeyboard() { tabs.forEach(function (t) { try { if (t.frame) t.frame.contentWindow.focus(); } catch (x) {} }); }
  function openSuggest(e) { if (e) e.preventDefault(); openSettings('suggest'); setTimeout(function () { var t = $('suggText'); if (t) t.focus(); }, 50); }

  /* graphics */
  var QUALITY = { fastest: 0.5, fast: 0.75, normal: 1, sharp: Math.max(1.5, window.devicePixelRatio || 1) };
  var QORDER = ['fastest', 'fast', 'normal', 'sharp'], QNAME = { fastest: 'Fastest', fast: 'Fast', normal: 'Normal', sharp: 'Sharp' };
  // Chromebooks and other low-power computers start on Fast (it can be changed any time).
  var LOW_DEVICE = /CrOS/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  var KEY_Q = '__PREFIX__Quality', KEY_AUTO = '__PREFIX____AUTO__', KEY_FPS = '__PREFIX__Fps', KEY_PAD = '__PREFIX__Pad', KEY_PADMAP = '__PREFIX__PadMap';
  var quality = QUALITY[load(KEY_Q)] ? load(KEY_Q) : LOW_DEVICE ? 'fast' : 'normal';   // the one you chose
  var level = quality;                                                                  // the one in use (lower while it lags)
  window.__spGameDpr = QUALITY[level];
  var autoOn = load(KEY_AUTO) !== '0', fpsOn = load(KEY_FPS) !== '0', fpsNow = 0, qTimer = 0;
  function drawQuality() {
    document.querySelectorAll('#gq [data-q], #setQuality [data-q]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.q === level);
      b.classList.toggle('pick', b.dataset.q === quality && quality !== level);
    });
    $('gqAuto').classList.toggle('on', autoOn); $('setAuto').checked = autoOn; $('setFps').checked = fpsOn;
    drawFps();
  }
  function showQuality(ms) {
    drawQuality();
    $('gq').classList.remove('fade');
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { $('gq').classList.add('fade'); }, ms || 4000);
  }
  function useLevel(q) {
    level = q;
    window.__spGameDpr = QUALITY[q];
    tabs.forEach(function (t) { if (t.doc && t.doc.alive) t.doc.send({ sp: t.doc.token, op: 'dpr', v: QUALITY[q] }); });
    drawQuality();
  }
  function setQuality(q) {
    if (!QUALITY[q]) return;
    quality = q; store(KEY_Q, q);
    auto.reset();
    useLevel(q); showQuality();
    toast('Graphics: ' + QNAME[q] + (q === 'sharp' && !autoOn ? '. If it lags, pick Normal or Fast.' : ''));
  }
  function setAuto(on) {
    autoOn = on; store(KEY_AUTO, on ? '1' : '0');
    auto.reset();
    if (!on && level !== quality) useLevel(quality);
    meterOn(); showQuality();
    toast(on ? 'Automatic graphics on: they go lower by themselves when it lags.' : 'Automatic graphics off.');
  }
  // Decides when to change the graphics. It gets the frames per second twice a second and
  // answers with the level to use, or '' to leave it.
  //  - Lagging for 4 seconds: one step lower.
  //  - If that didn't make it faster, graphics aren't the reason: back up, and leave them alone.
  //  - Smooth again for 40 seconds: one step up, at most as high as the one you chose. If it
  //    lags there again, it stays on the lower one.
  function makeAuto() {
    var last = [], wait = 0, trial = null, good = 0, noDrop = false, noUp = false, up = false;
    function avg() { return last.reduce(function (a, b) { return a + b; }, 0) / last.length; }
    function go(q) { last = []; wait = 4; good = 0; return q; }
    return {
      reset: function () { last = []; wait = 4; trial = null; good = 0; noDrop = noUp = up = false; },
      pause: function () { last = []; good = 0; if (wait < 2) wait = 2; },
      why: '',
      feed: function (fps, worst, now, top) {
        this.why = '';
        if (worst > 900) { this.pause(); return ''; }        // a map is loading: that's not lag
        if (wait > 0) { wait--; return ''; }                 // settling after a change
        last.push(fps); if (last.length > 8) last.shift();
        if (last.length < 8) return '';
        var a = avg(), i = QORDER.indexOf(now), j = QORDER.indexOf(top);
        if (trial) {
          var was = trial; trial = null;
          if (a < 40 && a < was.fps * 1.12) { noDrop = noUp = true; this.why = 'nohelp'; return go(was.q); }
        }
        if (a < 40 && i > 0 && !noDrop) {
          if (up) noUp = true;
          up = false; trial = { q: now, fps: a }; this.why = 'lag';
          return go(QORDER[i - 1]);
        }
        good = a >= 55 && i < j && !noUp ? good + 1 : 0;
        if (good >= 80) { up = true; this.why = 'smooth'; return go(QORDER[i + 1]); }
        return '';
      }
    };
  }
  var auto = makeAuto();
  function gotFps(d) {
    fpsNow = Math.round(+d.v || 0);
    drawFps();
    if (!autoOn || recording || settingsOpen || document.hidden || !$('blackout').hidden) { auto.pause(); return; }
    var q = auto.feed(+d.v || 0, +d.worst || 0, level, quality);
    if (!q) return;
    useLevel(q);
    if (auto.why === 'lag') toast('It was lagging, so graphics went down to ' + QNAME[q] + '.');
    else if (auto.why === 'nohelp') toast("Lower graphics didn't make it faster, so they're back to " + QNAME[q] + '. Closing other tabs and programs can help.');
  }

  /* frames per second */
  function drawFps() {
    var el = $('fps'); el.hidden = !fpsOn;
    el.className = !fpsNow ? '' : fpsNow >= 50 ? 'good' : fpsNow >= 30 ? 'ok' : 'low';
    el.innerHTML = '<b>' + (fpsNow || '–') + '</b> FPS · ' + QNAME[level];
  }
  function setFps(on) { fpsOn = on; store(KEY_FPS, on ? '1' : '0'); meterOn(); drawQuality(); }
  function meterOn() { gameSend('meter', { on: fpsOn || autoOn }); }

  /* pictures and clips */
  var recording = false, recAt = 0, recTimer = 0, cardTimer = 0, cardUrl = '';
  function clipName(ext) {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return '__NAME__ ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds()) + '.' + ext;
  }
  function showCard(blob, text) {
    var box = $('gcard'), film = /^video/.test(blob.type), el = document.createElement(film ? 'video' : 'img');
    if (cardUrl) URL.revokeObjectURL(cardUrl);
    cardUrl = URL.createObjectURL(blob);
    if (film) { el.muted = true; el.autoplay = true; el.loop = true; el.playsInline = true; }
    el.src = cardUrl;
    $('gcardPic').textContent = ''; $('gcardPic').appendChild(el); $('gcardText').textContent = text;
    box.classList.remove('fade');
    clearTimeout(cardTimer);
    cardTimer = setTimeout(function () { box.classList.add('fade'); setTimeout(function () { if (box.classList.contains('fade')) $('gcardPic').textContent = ''; }, 700); }, 5000);
  }
  function mb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB'; }
  function snap() { gameSend('snap'); }
  function gotShot(d) {
    if (!(d.blob instanceof Blob)) { toast("Couldn't take a picture. " + String(d.err || '')); return; }
    giveFile(d.blob, clipName('png'));
    showCard(d.blob, 'Picture saved in your downloads');
  }
  var MAX_CLIP = 5 * 60000;
  function record() {
    if (recording) { gameSend('rec', { on: false }); return; }
    gameSend('rec', { on: true, max: MAX_CLIP });
  }
  function drawRec() {
    var s = Math.floor((Date.now() - recAt) / 1000), el = $('grec');
    el.hidden = !recording;
    el.lastElementChild.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + (keymap.record && keysOn ? ' · ' + kname('record') + ' stops' : '');
    $('setRec').textContent = $('gqRec').title = recording ? 'Stop and save' : 'Record a clip';
    $('gqRec').classList.toggle('on', recording);
  }
  function gotRec(d) {
    recording = true; recAt = Date.now();
    clearInterval(recTimer); recTimer = setInterval(drawRec, 500);
    drawRec();
    if (!d.sound) toast('Recording without sound (the game is quiet or muted).');
  }
  function gotClip(d) {
    recording = false; clearInterval(recTimer); drawRec();
    if (!(d.blob instanceof Blob)) { toast("Couldn't record. " + String(d.err || '')); return; }
    giveFile(d.blob, clipName(/mp4/.test(d.blob.type) ? 'mp4' : 'webm'));
    showCard(d.blob, 'Clip saved in your downloads: ' + Math.round(d.ms / 1000) + ' seconds, ' + mb(d.blob.size));
  }

  /* controller */
  // [name, what it does, the game's key ('' = the launcher does it), its button to begin with]
  var PAD_DO = [['gas', 'Gas', '', 7], ['brake', 'Brake and reverse', '', 6]].concat(__PADKEYS__,
    [['snap', 'Take a picture', '', 8], ['record', 'Start or stop a clip', '', null], ['settings', 'Settings', '', 9]]);
  // Buttons as the browser numbers them, by the kind of controller.
  var PAD_NAMES = {
    xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox'],
    ps: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS', 'Touchpad'],
    nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', 'Minus', 'Plus', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home', 'Capture']
  };
  var padOn = load(KEY_PAD) !== '0', padId = -1, padKind = 'xbox', padLoop = 0, padWas = {}, padSaid = '', padWait = null, padTold = false, padHeld = [], padFree = false;
  var padMap = (function () {
    var o = {}, saved = loadJson(KEY_PADMAP);
    PAD_DO.forEach(function (a) { o[a[0]] = a[3]; });
    if (saved && typeof saved === 'object') Object.keys(saved).forEach(function (k) { if (k in o && (saved[k] === null || (saved[k] >= 0 && saved[k] < 40))) o[k] = saved[k]; });
    return o;
  })();
  var PAD_MARKS = { xbox: ['A', 'B', 'X', 'Y'], ps: ['×', '○', '□', '△'], nintendo: ['B', 'A', 'Y', 'X'] };   // on the drawing in Settings
  function padBtn(i) { return i === null ? 'not set' : PAD_NAMES[padKind][i] || 'Button ' + (i + 1); }
  function kindOf(id) { return /054c|dualsense|dualshock|playstation|ps[345]/i.test(id) ? 'ps' : /057e|nintendo|switch|joy-con/i.test(id) ? 'nintendo' : 'xbox'; }
  function thePad() {
    var all; try { all = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return null; }   // the page around this one may not allow it
    var found = null;
    for (var i = 0; i < all.length; i++) {
      var g = all[i]; if (!g || !g.connected || g.buttons.length < 4) continue;
      if (g.index === padId || padId < 0) found = found || g;
      // Another controller takes over when a button on it is pressed.
      if (g.index !== padId && g.buttons.some(function (b) { return b.pressed; })) found = g;
    }
    return found;
  }
  // A stick at rest is never exactly 0, and the game itself ignores the first part of the way.
  function stick(v) { var a = Math.abs(v); if (a < 0.12) return 0; return (v < 0 ? -1 : 1) * Math.min(1, 0.19 + 0.81 * Math.pow((a - 0.12) / 0.86, 1.25)); }
  function pull(g, a) { var b = padMap[a] === null ? null : g.buttons[padMap[a]]; if (!b) return 0; var v = Math.max(b.value || 0, b.pressed && !b.value ? 1 : 0); return v < 0.06 ? 0 : v; }
  function padStop() {   // nothing is held any more
    // The launcher's own buttons stay "down" until they're really let go: Menu would open and close Settings at once.
    PAD_DO.forEach(function (a) { if (padWas[a[0]] && a[2]) { gameSend('key', { code: a[2], down: false }); padWas[a[0]] = false; } });
    if (padSaid) gameSend('pad', { x: 0, y: 0 }); padSaid = '';
    if (ptr.down) { ptr.down = false; if (ptr.inGame) gameSend('mouse', { x: ptr.x, y: ptr.y, down: false }); }
  }
  // The right stick moves a pointer, for the game's menus and this page's Settings.
  var ptr = { x: 0, y: 0, down: false, shown: 0, inGame: false };
  function movePtr(g, dt, now) {
    var rx = g.axes[2] || 0, ry = g.axes[3] || 0, el = $('padPtr'), far = Math.hypot(rx, ry);
    if (g.mapping !== 'standard') far = 0;
    if (far > 0.25) {
      if (!ptr.shown) { ptr.x = innerWidth / 2; ptr.y = innerHeight / 2; }
      var v = 1100 * Math.pow((Math.min(1, far) - 0.25) / 0.75, 1.6) * dt / far;
      ptr.x = Math.max(1, Math.min(innerWidth - 2, ptr.x + rx * v)); ptr.y = Math.max(1, Math.min(innerHeight - 2, ptr.y + ry * v));
      ptr.shown = now;
    }
    if (ptr.shown && now - ptr.shown > 3500 && !ptr.down) { ptr.shown = 0; }
    el.hidden = !ptr.shown;
    if (!ptr.shown) return false;
    el.style.transform = 'translate(' + ptr.x + 'px,' + ptr.y + 'px)';
    var press = [0, 11].some(function (i) { return g.buttons[i] && g.buttons[i].pressed; }), at = document.elementFromPoint(ptr.x, ptr.y), inGame = !!at && at.tagName === 'IFRAME';
    if (press) ptr.shown = now;
    if (inGame && (far > 0.25 || press !== ptr.down)) {
      var r = at.getBoundingClientRect();
      gameSend('mouse', { x: Math.round(ptr.x - r.x), y: Math.round(ptr.y - r.y), down: press });
    }
    if (press && !ptr.down && at && !inGame) {
      var hit = at.closest('button,a,input,select,textarea,label,summary') || at;
      if (hit.focus) hit.focus();
      hit.click();
    }
    ptr.down = press; ptr.inGame = inGame;
    return true;
  }
  var padT = 0;
  function padTick(now) {
    padLoop = 0;
    if (!padOn) { padStop(); return; }
    var g = thePad();
    if (!g) { padGone(); return; }
    padLoop = requestAnimationFrame(padTick);
    var dt = Math.min(0.05, (now - padT) / 1000); padT = now;
    if (g.index !== padId) { padStop(); padId = g.index; padKind = kindOf(g.id); drawPad(g); hello(); padFree = false; }
    var down = []; g.buttons.forEach(function (b, i) { if (b.pressed || b.value > 0.5) down.push(i); });
    // A button that's already down (the press that woke the controller up or chose a button, or one
    // that's stuck) doesn't count until it's let go. The others work right away.
    if (!padFree) { padHeld = down; padFree = true; }
    padHeld = padHeld.filter(function (i) { return down.indexOf(i) >= 0; });
    down = down.filter(function (i) { return padHeld.indexOf(i) < 0; });
    if (padWait) {                                          // Settings waits for a button
      if (down.length) { givePad(padWait, down[0]); padFree = false; }
      return;
    }
    if (settingsOpen && currentPane === 'pad') lightPad(down);
    var pointing = movePtr(g, dt, now), quiet = settingsOpen || !$('blackout').hidden;
    if (quiet && padSaid) padStop();
    PAD_DO.forEach(function (a) {
      var id = a[0], i = padMap[id]; if (id === 'gas' || id === 'brake' || i === null) return;
      // While the pointer is out, its click buttons only click.
      var on = down.indexOf(i) >= 0 && !(pointing && (i === 0 || i === 11)) && (!quiet || id === 'settings');
      if (on === !!padWas[id]) return;
      padWas[id] = on;
      if (a[2]) gameSend('key', { code: a[2], down: on });
      else if (on) PAD_LAUNCH[id]();
    });
    if (quiet) return;
    var x = stick(g.axes[0] || 0), used = Object.keys(padMap).map(function (k) { return padMap[k]; });
    if (down.indexOf(14) >= 0 && used.indexOf(14) < 0) x = -1;
    if (down.indexOf(15) >= 0 && used.indexOf(15) < 0) x = 1;
    var y = pull(g, 'brake') - pull(g, 'gas');
    x = Math.round(x * 50) / 50; y = Math.round(y * 50) / 50;
    var say = x + ',' + y;
    if (say === padSaid) return;
    padSaid = say;
    gameSend('pad', { x: x, y: y });
  }
  var PAD_LAUNCH = { snap: snap, record: record, settings: function () { if (settingsOpen) closeSettings(); else openSettings('pad'); } };
  function padGone() {
    if (padId < 0) return;
    padStop(); padWas = {}; padId = -1; ptr.shown = 0; $('padPtr').hidden = true;
    gameSend('pad', { off: 1 });
    drawPad(null); toast('Controller disconnected.');
  }
  function hello() {
    if (padTold) { toast('Controller connected.'); return; }
    padTold = true;
    var bit = function (a, n) { return padMap[a] === null || !(a in padMap) ? '' : ', ' + padBtn(padMap[a]) + ' ' + n; };
    toast('Controller connected: left stick steers' + bit('gas', 'gas') + bit('brake', 'brake') + bit('nitro', 'nitro') + '. All buttons: Settings → Controller.', true);
  }
  function padLook() { if (padOn && !padLoop && !document.hidden) padLoop = requestAnimationFrame(padTick); }
  window.addEventListener('gamepadconnected', padLook);
  window.addEventListener('gamepaddisconnected', padLook);
  setInterval(function () { if (!padLoop && thePad()) padLook(); }, 1000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (padLoop) cancelAnimationFrame(padLoop); padLoop = 0; padStop(); } else padLook(); });
  function savePadMap() {
    var diff = {}; PAD_DO.forEach(function (a) { if (padMap[a[0]] !== a[3]) diff[a[0]] = padMap[a[0]]; });
    store(KEY_PADMAP, Object.keys(diff).length ? JSON.stringify(diff) : null);
  }
  function givePad(a, i) {
    // A button does one thing: what had it before gets this one's old button.
    var had = PAD_DO.filter(function (x) { return x[0] !== a && padMap[x[0]] === i; })[0];
    if (had && i !== null) padMap[had[0]] = padMap[a];
    padMap[a] = i; padWait = null;
    savePadMap(); drawPad();
    if (had && i !== null) toast(had[1] + ' moved to ' + padBtn(padMap[had[0]]) + '.', true);
  }
  function drawPad(g) {
    if (g === undefined) g = padId >= 0 ? thePad() : null;
    $('padState').textContent = !padOn ? 'Controllers are off.' : g ? 'Connected: ' + String(g.id).replace(/\s*\((standard gamepad|vendor|xinput).*$/i, '').slice(0, 60)
      : 'None yet. Plug one in (or connect it by Bluetooth), then press any button on it.';
    $('padToggle').checked = padOn;
    $('padPic').querySelectorAll('[data-t]').forEach(function (x) { x.textContent = PAD_MARKS[padKind][x.dataset.t]; });
    showBtn(padWait);
    var list = $('padList'); list.textContent = '';
    PAD_DO.forEach(function (a) {
      var b = document.createElement('button'), k = document.createElement('span'), w = document.createElement('span');
      b.type = 'button'; b.dataset.pad = a[0]; b.className = 'kbtn' + (padWait === a[0] ? ' wait' : '');
      b.textContent = padWait === a[0] ? 'Press a button…' : padBtn(padMap[a[0]]);
      k.className = 'k'; k.appendChild(b); w.textContent = a[1];
      list.appendChild(k); list.appendChild(w);
    });
  }
  // Shows on the drawing which button does what (a: the thing it does, or nothing).
  function showBtn(a) { $('padPic').querySelectorAll('[data-b]').forEach(function (x) { x.classList.toggle('want', !!a && +x.dataset.b === padMap[a]); }); }
  function lightPad(down) {
    $('padPic').querySelectorAll('[data-b]').forEach(function (x) { x.classList.toggle('lit', down.indexOf(+x.dataset.b) >= 0); });
    $('padList').querySelectorAll('.kbtn').forEach(function (b) { b.classList.toggle('lit', down.indexOf(padMap[b.dataset.pad]) >= 0); });
  }
  $('padList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pad]'); if (!b) return;
    if (padId < 0) { toast('Press any button on your controller first, so this page can see it.'); return; }
    padWait = padWait === b.dataset.pad ? null : b.dataset.pad; padFree = false; drawPad();
  });
  ['mouseover', 'focusin'].forEach(function (n) { $('padList').addEventListener(n, function (e) { var b = e.target.closest('[data-pad]'); if (b) showBtn(b.dataset.pad); }); });
  $('padList').addEventListener('mouseleave', function () { showBtn(padWait); });
  document.addEventListener('keydown', function (e) {
    if (!padWait) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === 'Backspace' || e.key === 'Delete') givePad(padWait, null); else { padWait = null; drawPad(); }
  }, true);
  $('padToggle').addEventListener('change', function () {
    padOn = this.checked; store(KEY_PAD, padOn ? null : '0');
    if (!padOn) { padStop(); padId = -1; $('padPtr').hidden = true; }
    gameSend('padon', { on: padOn }); drawPad(); padLook();
  });
  $('padReset').addEventListener('click', function () { PAD_DO.forEach(function (a) { padMap[a[0]] = a[3]; }); padWait = null; savePadMap(); drawPad(); toast('Controller buttons are back to the defaults.'); });

  /* the buttons */
  $('gq').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.q) setQuality(b.dataset.q);
    else if (b.id === 'gqAuto') setAuto(!autoOn);
    else if (b.id === 'gqSnap') snap();
    else if (b.id === 'gqRec') { record(); showQuality(); }
    else if (b.id === 'gqSug') { openSuggest(); return; }
    gameKeyboard();
  });
  $('credSug').addEventListener('click', openSuggest);
  $('again').addEventListener('click', function () { location.reload(); });
  $('setQuality').addEventListener('click', function (e) { var q = e.target && e.target.dataset && e.target.dataset.q; if (q) setQuality(q); });
  $('setAuto').addEventListener('change', function () { setAuto(this.checked); });
  $('setFps').addEventListener('change', function () { setFps(this.checked); });
  $('setSnap').addEventListener('click', function () { closeSettings(); setTimeout(snap, 200); });
  $('setRec').addEventListener('click', function () { closeSettings(); record(); });
  $('setFull').addEventListener('click', function () { closeSettings(); toggleFull(); });
  $('setMute').addEventListener('click', function () { var t = active(); setMuted(t, !(t || {}).muted); this.textContent = (t || {}).muted ? 'Unmute' : 'Mute'; });
  // The game's page says something (see tools/game/ingame.js).
  function gameSays(d) {
    if (d.op === 'gfps') gotFps(d); else if (d.op === 'gshot') gotShot(d); else if (d.op === 'grec') gotRec(d); else if (d.op === 'gclip') gotClip(d);
  }
  // The game's page is up (or was opened again): tell it what's on.
  function gameUp() { recording = false; clearInterval(recTimer); drawRec(); fpsNow = 0; auto.reset(); padSaid = ''; padWas = {}; meterOn(); drawQuality(); padLook(); }
  drawPad(null);
