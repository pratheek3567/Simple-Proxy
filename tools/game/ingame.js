    // ---- the launcher's part inside the game's page: frames per second, controller, pictures and clips
    var spGame = (function () {
      var raf = W.requestAnimationFrame, last = -1, frames = 0, from = 0, worst = 0, meter = false, shot = null, rec = null;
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
          try { return cb.call(W, ts); } finally { if (shot || rec) copy(ts); }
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
        if (rec && (ts === rec.drawn || ts - rec.drawn >= 25)) {
          rec.drawn = ts;
          var k = Math.min(rec.cv.width / c.width, rec.cv.height / c.height), w = c.width * k, h = c.height * k;
          rec.g.drawImage(c, (rec.cv.width - w) / 2, (rec.cv.height - h) / 2, w, h);
          if (rec.track.requestFrame) rec.track.requestFrame();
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
      function recStart(max) {
        var c = canvas(), R = W.MediaRecorder;
        if (rec) return;
        if (!c || !c.width) return post({ op: 'gclip', err: "The game isn't ready yet." });
        if (!R || !c.captureStream) return post({ op: 'gclip', err: "This browser can't record clips." });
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
        var opt = { videoBitsPerSecond: 6e6, audioBitsPerSecond: 128e3 }, kind = '';
        KINDS.some(function (x) { if (!sound.length) x = x.replace(/,(mp4a[^,]*|opus)$/, ''); if (!R.isTypeSupported(x)) return false; kind = x; return true; });
        if (kind) opt.mimeType = kind;
        var parts = [], r;
        function tidy() { sound.forEach(function (s) { try { s[0].disconnect(s[1]); } catch (e) {} }); st.getTracks().forEach(function (x) { x.stop(); }); }
        try { r = new R(st, opt); } catch (e) { tidy(); return post({ op: 'gclip', err: "This browser can't record clips." }); }
        rec = { r: r, cv: cv, g: g, track: track, drawn: -1e9, t0: W.performance.now() };
        var mine = rec;
        r.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
        r.onerror = function (e) { mine.err = String((e.error && e.error.message) || 'it broke off'); recStop(); };
        r.onstop = function () {
          clearTimeout(mine.end); if (rec === mine) rec = null; tidy();
          var type = (r.mimeType || kind || 'video/webm').split(';')[0], b = new Blob(parts, { type: type });
          post(b.size > 1000 ? { op: 'gclip', blob: b, ms: (mine.t1 || W.performance.now()) - mine.t0, w: cv.width, h: cv.height } : { op: 'gclip', err: mine.err || 'The clip came out empty.' });
        };
        r.start(1000);
        mine.end = setTimeout(recStop, max || 300000);
        post({ op: 'grec', sound: !!sound.length });
      }
      function recStop() {
        if (!rec || rec.t1) return;
        rec.t1 = W.performance.now();
        try { rec.r.stop(); } catch (e) { rec = null; post({ op: 'gclip', err: 'The clip could not be saved.' }); }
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
        if (d.off) { if (pad) { var was = pad; pad = null; was.connected = false; padEvent('gamepaddisconnected', was); } return; }
        var fresh = !pad;
        if (fresh) {
          pad = { id: 'Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: [], vibrationActuator: null, hapticActuators: [] };
          for (var i = 0; i < 17; i++) pad.buttons.push({ pressed: false, touched: false, value: 0 });
        }
        pad.axes[0] = +d.x || 0; pad.axes[1] = +d.y || 0; pad.timestamp = W.performance.now();
        if (fresh) padEvent('gamepadconnected', pad);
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
        else if (d.what === 'padon') { if (!d.on) padSet({ off: 1 }); padOn = !!d.on; }
        else if (d.what === 'pad') padSet(d);
        else if (d.what === 'key') key(String(d.code), !!d.down);
        else if (d.what === 'mouse') mouse(d);
      };
    })();
