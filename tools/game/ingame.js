    // ---- the launcher's part inside the game's page: frames per second, controller, pictures and clips
    var spGame = (function () {
      var raf = W.requestAnimationFrame, last = -1, frames = 0, from = 0, worst = 0, meter = false, shot = null, rec = null, roll = null;
      function canvas() {
        var c = D.querySelector('#unity-canvas');
        if (c) return c;
        var best = null; D.querySelectorAll('canvas').forEach(function (x) { if (!best || x.width * x.height > best.width * best.height) best = x; });
        return best;
      }
      // The game asks for its next frame here, so every frame is counted. A picture has to be taken
      // right after the game has drawn: the browser empties the drawing afterwards.
      W.requestAnimationFrame = function (cb) {
        return raf.call(W, function (ts) {
          if (ts !== last) frame(ts);
          try { return cb.call(W, ts); } finally { if (shot || rec || roll) copy(ts); }
        });
      };
      function frame(ts) {
        if (last >= 0 && ts - last > worst) worst = ts - last;
        last = ts; frames++;
        if (!meter) { frames = 0; from = ts; worst = 0; return; }
        if (!from) { from = ts; frames = 0; worst = 0; return; }
        if (ts - from < 500) return;
        post({ op: 'gfps', v: frames * 1000 / (ts - from), worst: worst });
        frames = 0; from = ts; worst = 0;
      }
      function copy(ts) {
        var c = canvas(); if (!c || !c.width) return;
        if (shot) {
          if (shot.width !== c.width || shot.height !== c.height) { shot.width = c.width; shot.height = c.height; }
          shot.getContext('2d', { alpha: false }).drawImage(c, 0, 0);
          if (!shot.busy) { shot.busy = true; setTimeout(sendShot, 0); }
        }
        // 30 pictures a second are plenty for a clip and leave more time for the game. The page can
        // have other animations in the same frame, so it's copied after each: the last copy counts.
        var o = rec || roll;                       // (only ever one of the two)
        if (o && (ts === o.drawn || ts - o.drawn >= 25)) {
          o.drawn = ts;
          var k = Math.min(o.cv.width / c.width, o.cv.height / c.height), w = c.width * k, h = c.height * k;
          o.g.drawImage(c, (o.cv.width - w) / 2, (o.cv.height - h) / 2, w, h);
          if (keysBox) drawKeys(o.g, o.cv.height);
          if (o.track.requestFrame) o.track.requestFrame();
        }
      }
      function sendShot() {
        var s = shot; shot = null;
        s.toBlob(function (b) { post(b ? { op: 'gshot', blob: b, w: s.width, h: s.height } : { op: 'gshot', err: 'The game gave no picture.' }); }, 'image/png');
      }

      /* sound for the clips: whatever the game plays goes through one extra knob that a clip can listen to */
      var taps = new Map(), AN = W.AudioNode && W.AudioNode.prototype;
      if (AN) (function () {
        var con = AN.connect, dis = AN.disconnect;
        function tap(ctx) {
          var t = taps.get(ctx);
          if (!t) { t = ctx.createGain(); con.call(t, ctx.destination); taps.set(ctx, t); }
          return t;
        }
        function live(n, to) { return to && n.context && to === n.context.destination && n !== taps.get(n.context) && !(W.OfflineAudioContext && n.context instanceof W.OfflineAudioContext); }
        AN.connect = function (to) {
          if (!live(this, to)) return con.apply(this, arguments);
          var a = Array.prototype.slice.call(arguments); a[0] = tap(this.context);
          con.apply(this, a);
          return to;
        };
        AN.disconnect = function (to) {
          if (!live(this, to) || !taps.has(this.context)) return dis.apply(this, arguments);
          var a = Array.prototype.slice.call(arguments); a[0] = taps.get(this.context);
          return dis.apply(this, a);
        };
      })();

      /* clips */
      var KINDS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm'];
      // Gets a recorder ready (not started yet), or says in words why it can't.
      function recMake(kinds, more) {
        var c = canvas(), R = W.MediaRecorder;
        if (!c || !c.width) return "The game isn't ready yet.";
        if (!R || !c.captureStream) return "This browser can't record clips.";
        // One fixed size for the whole clip (even numbers, about 1280 × 720 at most), whatever happens to the window.
        var k = Math.min(1, Math.sqrt(1280 * 720 / (c.width * c.height)));
        var cv = D.createElement('canvas'); cv.width = Math.max(2, Math.round(c.width * k / 2) * 2); cv.height = Math.max(2, Math.round(c.height * k / 2) * 2);
        var g = cv.getContext('2d', { alpha: false }), st = cv.captureStream(0), track = st.getVideoTracks()[0];
        if (!track.requestFrame) { st = cv.captureStream(30); track = st.getVideoTracks()[0]; }
        var sound = [];
        taps.forEach(function (t, ctx) {
          if (ctx.state !== 'running') return;
          try { var o = ctx.createMediaStreamDestination(); t.connect(o); sound.push([t, o]); } catch (e) {}
        });
        if (sound.length) st.addTrack(sound[0][1].stream.getAudioTracks()[0]);
        var opt = Object.assign({ videoBitsPerSecond: 6e6, audioBitsPerSecond: 128e3 }, more || {}), kind = '';
        kinds.some(function (x) { if (!sound.length) x = x.replace(/,(mp4a[^,]*|opus)$/, ''); if (!R.isTypeSupported(x)) return false; kind = x; return true; });
        if (kind) opt.mimeType = kind;
        var r;
        function tidy() { sound.forEach(function (s) { try { s[0].disconnect(s[1]); } catch (e) {} }); st.getTracks().forEach(function (x) { x.stop(); }); }
        try { r = new R(st, opt); } catch (e) { tidy(); return "This browser can't record clips."; }
        return { r: r, cv: cv, g: g, track: track, drawn: -1e9, kind: kind, tidy: tidy, sound: !!sound.length, shape: c.width / c.height, t0: W.performance.now() };
      }
      function recStart(max) {
        if (rec) return;
        rollStop();
        var mine = recMake(KINDS), parts = [];
        if (typeof mine === 'string') return post({ op: 'gclip', err: mine });
        rec = mine;
        var r = mine.r, cv = mine.cv;
        r.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
        r.onerror = function (e) { mine.err = String((e.error && e.error.message) || 'it broke off'); recStop(); };
        r.onstop = function () {
          clearTimeout(mine.end); if (rec === mine) rec = null; mine.tidy();
          var type = (r.mimeType || mine.kind || 'video/webm').split(';')[0], b = new Blob(parts, { type: type });
          post(b.size > 1000 ? { op: 'gclip', blob: b, ms: (mine.t1 || W.performance.now()) - mine.t0, w: cv.width, h: cv.height } : { op: 'gclip', err: mine.err || 'The clip came out empty.' });
        };
        r.start(1000);
        mine.end = setTimeout(recStop, max || 300000);
        post({ op: 'grec', sound: mine.sound });
      }
      function recStop() {
        if (!rec || rec.t1) return;
        rec.t1 = W.performance.now();
        try { rec.r.stop(); } catch (e) { rec = null; post({ op: 'gclip', err: 'The clip could not be saved.' }); }
      }

      /* the last 30 seconds: always recording, and what's older is thrown away again. The video comes in
         pieces that each start with a whole picture, so old pieces can go and the rest is moved to the start. */
      var KEEP = 30, rollOn = false, rollBad = 0;
      function soundOn() { var on = false; taps.forEach(function (t, ctx) { if (ctx.state === 'running') on = true; }); return on; }
      function rollStart() {
        if (!rollOn || roll || rec || D.hidden) return;
        var o = recMake(KINDS.slice(0, 1), { videoBitsPerSecond: 5e6, videoKeyFrameIntervalDuration: 1000 });
        if (typeof o === 'string') return;
        var film = Film(), line = Promise.resolve();
        roll = o;
        o.r.ondataavailable = function (e) {
          if (e.data && e.data.size) line = line.then(function () { return e.data.arrayBuffer(); }).then(function (b) { film.add(new Uint8Array(b)); film.trim(); });
        };
        o.r.onerror = function () { rollBad++; rollStop(); };
        o.r.onstop = function () {
          if (roll === o) roll = null;
          o.tidy();
          if (o.save) line.then(function () {
            var f = film.done();
            post(f ? { op: 'gclip', last: 1, blob: f.blob, ms: f.ms, w: o.cv.width, h: o.cv.height } : { op: 'gclip', last: 1, err: "There's nothing to save yet. Drive a little first." });
          }).catch(function () { post({ op: 'gclip', last: 1, err: 'It came out empty.' }); });
          rollStart();
        };
        o.r.start(1000);
      }
      function rollStop(save) {
        if (!roll) return;
        var o = roll; roll = null; o.save = save;
        try { o.r.stop(); } catch (e) { o.tidy(); if (save) post({ op: 'gclip', last: 1, err: 'It broke off.' }); }
      }
      function rollSave() {
        if (rec) return post({ op: 'gclip', last: 1, err: 'A clip is being recorded already.' });
        if (!W.MediaRecorder || !W.MediaRecorder.isTypeSupported(KINDS[0])) return post({ op: 'gclip', last: 1, err: "This browser can't do it. Chrome and Edge can." });
        if (!roll) { rollStart(); return post({ op: 'gclip', last: 1, err: "There's nothing to save yet. Drive a little first." }); }
        rollStop(true);
      }
      setInterval(function () {
        if (!rollOn || rec || D.hidden || rollBad > 3 || !W.MediaRecorder || !W.MediaRecorder.isTypeSupported(KINDS[0])) return;
        if (!roll) return rollStart();
        // The game's sound started, or the window has another shape now: start again with that.
        var c = canvas();
        if (roll.r.state === 'recording' && ((!roll.sound && soundOn()) || (c && c.width && Math.abs(c.width / c.height / roll.shape - 1) > .03))) { rollStop(); }
      }, 2000);
      D.addEventListener('visibilitychange', function () {
        if (!roll) return;
        try { if (D.hidden) roll.r.pause(); else roll.r.resume(); } catch (e) {}
      });
      // An mp4 that arrives in pieces: a head (ftyp, moov), then pairs of moof (times) and mdat (picture and sound).
      function Film() {
        var buf = new Uint8Array(0), head = [], tracks = {}, video = 0, bits = [], open = null;
        function view(b) { return new DataView(b.buffer, b.byteOffset, b.byteLength); }
        function name(b, at) { return String.fromCharCode(b[at + 4], b[at + 5], b[at + 6], b[at + 7]); }
        function inside(b, from, to, fn) {
          var v = view(b);
          for (var p = from; p + 8 <= to;) { var n = v.getUint32(p); if (n < 8 || p + n > to) break; fn(name(b, p), p + 8, p + n); p += n; }
        }
        function readHead(b) {
          var v = view(b);
          inside(b, 8, b.length, function (n, s, e) {
            if (n !== 'trak') return;
            var id = 0, scale = 0, film = false;
            inside(b, s, e, function (n, s, e) {
              if (n === 'tkhd') id = v.getUint32(s + (b[s] ? 20 : 12));
              if (n === 'mdia') inside(b, s, e, function (n, s) {
                if (n === 'mdhd') scale = v.getUint32(s + (b[s] ? 20 : 12));
                if (n === 'hdlr') film = name(b, s + 4) === 'vide';
              });
            });
            tracks[id] = scale; if (film) video = id;
          });
        }
        function readTimes(b) {
          var v = view(b), o = { b: [b], at: [], key: true, t: null, len: 0 };
          inside(b, 8, b.length, function (n, s, e) {
            if (n !== 'traf') return;
            var id = 0, each = 0, flags = 0, first = null, len = 0;
            inside(b, s, e, function (n, s, e) {
              var f = v.getUint32(s) & 0xffffff, p = s + 8, i, c;
              if (n === 'tfhd') {
                id = v.getUint32(s + 4);
                if (f & 1) p += 8; if (f & 2) p += 4;
                if (f & 8) { each = v.getUint32(p); p += 4; } if (f & 16) p += 4;
                if (f & 32) flags = v.getUint32(p);
              } else if (n === 'tfdt') {
                o.at.push({ p: s + 4, wide: b[s] === 1, id: id });
                var t = (b[s] === 1 ? v.getUint32(s + 4) * 4294967296 + v.getUint32(s + 8) : v.getUint32(s + 4)) / tracks[id];
                if (id === video) o.t = t;
              } else if (n === 'trun') {
                c = v.getUint32(s + 4);
                if (f & 1) p += 4; if (f & 4) { if (first === null) first = v.getUint32(p); p += 4; }
                for (i = 0; i < c; i++) {
                  if (f & 256) { len += v.getUint32(p); p += 4; } else len += each;
                  if (f & 512) p += 4;
                  if (f & 1024) { if (first === null) first = v.getUint32(p); p += 4; }
                  if (f & 2048) p += 4;
                }
              }
            });
            if (id === video) { o.key = !((first === null ? flags : first) & 0x10000); o.len = len / tracks[id]; }
          });
          return o;
        }
        function end() { for (var i = bits.length - 1; i >= 0; i--) if (bits[i].t !== null) return bits[i].t + bits[i].len; return 0; }
        // Where the last `secs` seconds begin: a piece that starts with a whole picture.
        function start(secs) {
          var from = end() - secs, at = -1;
          for (var i = 0; i < bits.length; i++) if (bits[i].t !== null && bits[i].key && (at < 0 || bits[i].t <= from)) at = i;
          return at;
        }
        return {
          add: function (b) {
            var all = new Uint8Array(buf.length + b.length), p = 0, v; all.set(buf); all.set(b, buf.length); v = view(all);
            while (p + 8 <= all.length) {
              var n = v.getUint32(p), kind = name(all, p);
              if (n === 1) { if (p + 16 > all.length) break; n = v.getUint32(p + 8) * 4294967296 + v.getUint32(p + 12); }
              if (n < 8 || p + n > all.length) break;
              var one = all.slice(p, p + n); p += n;
              if (kind === 'ftyp') head.push(one);
              else if (kind === 'moov') { head.push(one); readHead(one); }
              else if (kind === 'moof') open = readTimes(one);
              else if (kind === 'mdat' && open) { open.b.push(one); bits.push(open); open = null; }
            }
            buf = all.slice(p);
          },
          trim: function () { var i = start(KEEP + 2); if (i > 0) bits.splice(0, i); },
          done: function () {
            var i = start(KEEP); if (i < 0 || head.length < 2) return null;
            var use = bits.slice(i), t0 = use[0].t, out = head.slice();
            use.forEach(function (o) {
              var v = view(o.b[0]);
              o.at.forEach(function (a) {
                var move = Math.round(t0 * tracks[a.id]), t = a.wide ? v.getUint32(a.p) * 4294967296 + v.getUint32(a.p + 4) : v.getUint32(a.p);
                t = Math.max(0, t - move);
                if (a.wide) { v.setUint32(a.p, Math.floor(t / 4294967296)); v.setUint32(a.p + 4, t % 4294967296); } else v.setUint32(a.p, t);
              });
              out.push(o.b[0], o.b[1]);
            });
            return { blob: new Blob(out, { type: 'video/mp4' }), ms: (end() - t0) * 1000 };
          }
        };
      }

      /* the keys you press: small, at the bottom left, and in the clips as well */
      var KEYS = [['W', 1, 0, 1], ['A', 0, 1, 1], ['S', 1, 1, 1], ['D', 2, 1, 1], ['Shift', 0, 2, 1.35], ['Space', 1.35, 2, 1.65]];
      var IS = { KeyW: 'W', ArrowUp: 'W', KeyA: 'A', ArrowLeft: 'A', KeyS: 'S', ArrowDown: 'S', KeyD: 'D', ArrowRight: 'D', ShiftLeft: 'Shift', ShiftRight: 'Shift', Space: 'Space' };
      var keysBox = null, keyEls = {}, held = {}, stickKeys = {};
      function lit(n) { if (stickKeys[n]) return true; for (var c in held) if (IS[c] === n) return true; return false; }
      function lightKeys() { if (keysBox) KEYS.forEach(function (k) { keyEls[k[0]].style.background = lit(k[0]) ? '#3b6ff5' : 'rgba(12,12,16,.62)'; }); }
      W.addEventListener('keydown', function (e) { if (IS[e.code] && !e.altKey && !held[e.code]) { held[e.code] = 1; lightKeys(); } }, true);
      W.addEventListener('keyup', function (e) { if (held[e.code]) { delete held[e.code]; lightKeys(); } }, true);
      W.addEventListener('blur', function () { held = {}; lightKeys(); });
      function showKeys(on) {
        if (!on) { if (keysBox) keysBox.remove(); keysBox = null; return; }
        if (keysBox || !D.body) return;
        keysBox = D.createElement('div');
        keysBox.style.cssText = 'position:fixed;left:62px;bottom:44px;width:88px;height:88px;z-index:2147483000;pointer-events:none;font:600 12px/26px system-ui,sans-serif;color:#fff;text-align:center';
        KEYS.forEach(function (k) {
          var el = keyEls[k[0]] = D.createElement('span');
          el.textContent = k[0];
          el.style.cssText = 'position:absolute;box-sizing:border-box;height:28px;border:1px solid rgba(255,255,255,.35);border-radius:6px;left:' + k[1] * 30 + 'px;top:' + k[2] * 30 + 'px;width:' + (k[3] * 30 - 2) + 'px' + (k[3] > 1 ? ';font-size:11px' : '');
          keysBox.appendChild(el);
        });
        D.body.appendChild(keysBox); lightKeys();
      }
      function drawKeys(g, high) {
        var u = high / 24, x0 = u * .8, y0 = high - u * 3.8;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        KEYS.forEach(function (k) {
          var x = x0 + k[1] * u, y = y0 + k[2] * u, w = k[3] * u - 2;
          g.fillStyle = lit(k[0]) ? '#3b6ff5' : 'rgba(12,12,16,.62)'; g.fillRect(x, y, w, u - 2);
          g.fillStyle = '#fff'; g.font = '600 ' + Math.round(u * (k[3] > 1 ? .36 : .42)) + 'px system-ui,sans-serif'; g.fillText(k[0], x + w / 2, y + u / 2);
        });
      }

      /* controller: the launcher reads it and sends the stick and triggers, already sorted out.
         The game knows what a stick is, so it gets a tidy one: smooth steering, gas and brake. */
      var pad = null, padOn = !!CFG.pad, realGet = W.Navigator && W.Navigator.prototype.getGamepads;
      if (realGet) {
        defProp(W.Navigator.prototype, 'getGamepads', { configurable: true, writable: true, value: function () { return padOn ? [pad, null, null, null] : realGet.call(W.navigator); } });
        ['gamepadconnected', 'gamepaddisconnected'].forEach(function (n) {
          W.addEventListener(n, function (e) { if (e.isTrusted && padOn) e.stopImmediatePropagation(); }, true);
        });
      }
      function padEvent(n, p) { var e = new Event(n); try { defProp(e, 'gamepad', { value: p }); } catch (x) {} W.dispatchEvent(e); }
      function padSet(d) {
        if (d.off) { stickKeys = {}; lightKeys(); if (pad) { var was = pad; pad = null; was.connected = false; padEvent('gamepaddisconnected', was); } return; }
        var fresh = !pad;
        if (fresh) {
          pad = { id: 'Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: [], vibrationActuator: null, hapticActuators: [] };
          for (var i = 0; i < 17; i++) pad.buttons.push({ pressed: false, touched: false, value: 0 });
        }
        pad.axes[0] = +d.x || 0; pad.axes[1] = +d.y || 0; pad.timestamp = W.performance.now();
        if (fresh) padEvent('gamepadconnected', pad);
        stickKeys = { A: pad.axes[0] < -.3, D: pad.axes[0] > .3, W: pad.axes[1] < -.3, S: pad.axes[1] > .3 }; lightKeys();
      }
      var CODES = { Space: [' ', 32], ShiftLeft: ['Shift', 16], ControlLeft: ['Control', 17], PageUp: ['PageUp', 33], PageDown: ['PageDown', 34], Enter: ['Enter', 13] };
      function key(code, down) {
        var k = CODES[code] || [code.replace(/^Key/, '').toLowerCase(), code.replace(/^Key/, '').charCodeAt(0)];
        var e = new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k[0], code: code, location: /Left$/.test(code) ? 1 : 0, shiftKey: !!down && code === 'ShiftLeft', bubbles: true, cancelable: true });
        try { Object.defineProperty(e, 'keyCode', { get: function () { return k[1]; } }); Object.defineProperty(e, 'which', { get: function () { return k[1]; } }); } catch (x) {}
        (canvas() || D.body || D).dispatchEvent(e);
      }
      var mx = 0, my = 0, mdown = false;
      function mouse(d) {
        var c = canvas(); if (!c) return;
        var o = { bubbles: true, cancelable: true, view: W, clientX: d.x, clientY: d.y, screenX: d.x, screenY: d.y, movementX: d.x - mx, movementY: d.y - my, button: 0, buttons: d.down ? 1 : 0 };
        mx = d.x; my = d.y;
        c.dispatchEvent(new MouseEvent('mousemove', o));
        if (!!d.down === mdown) return;
        mdown = !!d.down;
        c.dispatchEvent(new MouseEvent(mdown ? 'mousedown' : 'mouseup', o));
        if (!mdown) c.dispatchEvent(new MouseEvent('click', o));
      }
      return function (d) {
        if (d.what === 'meter') { meter = !!d.on; frames = 0; from = 0; worst = 0; }
        else if (d.what === 'snap') { if (!shot) { shot = D.createElement('canvas'); shot.width = 1; } }
        else if (d.what === 'rec') { if (d.on) recStart(d.max); else recStop(); }
        else if (d.what === 'roll') { rollOn = !!d.on; if (rollOn) rollStart(); else rollStop(); }
        else if (d.what === 'last') rollSave();
        else if (d.what === 'keys') showKeys(!!d.on);
        else if (d.what === 'padon') { if (!d.on) padSet({ off: 1 }); padOn = !!d.on; }
        else if (d.what === 'pad') padSet(d);
        else if (d.what === 'key') key(String(d.code), !!d.down);
        else if (d.what === 'mouse') mouse(d);
      };
    })();
