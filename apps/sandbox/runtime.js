/* FuNPath catching-game runtime.
 * Programs are JSON data made from blocks, never code: this file interprets them.
 * Every number is clamped, so a hand-edited program cannot freeze a device. */
(function () {
  'use strict';
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');
  var W = 480, H = 360;
  var program = null, state = null, last = 0, keys = {}, pointerX = null;

  function clamp(v, lo, hi, d) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; }
  function str(v, d, n) { return typeof v === 'string' && v.length ? v.slice(0, n || 4) : d; }
  function colour(v) { return /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#BDE7FF'; }

  function normalise(p) {
    p = p || {};
    var spawns = Array.isArray(p.spawns) ? p.spawns.slice(0, 6) : [];
    return {
      background: colour(p.background),
      player: str(p.player, '🧺'),
      playerSpeed: clamp(p.playerSpeed, 1, 12, 6),
      lives: clamp(p.lives, 1, 9, 3),
      timer: clamp(p.timer, 10, 120, 45),
      winScore: clamp(p.winScore, 1, 999, 20),
      message: typeof p.message === 'string' ? p.message.slice(0, 60) : '',
      spawns: spawns.map(function (s) {
        return {
          emoji: str(s.emoji, '⭐'),
          every: clamp(s.every, 0.3, 10, 1),
          speed: clamp(s.speed, 1, 10, 3),
          effect: s.effect === 'life' ? 'life' : 'score',
          amount: clamp(s.amount, -10, 10, 1)
        };
      })
    };
  }

  function reset() {
    state = { x: W / 2, score: 0, lives: program.lives, time: program.timer, items: [], timers: program.spawns.map(function () { return 0; }), over: null, pops: [], started: false };
  }

  function seedRand() { return Math.random(); }

  function update(dt) {
    if (!state.started || state.over) return;
    state.time -= dt;
    var speed = program.playerSpeed * 60;
    if (keys.ArrowLeft || keys.a) state.x -= speed * dt;
    if (keys.ArrowRight || keys.d) state.x += speed * dt;
    if (pointerX !== null) state.x += Math.max(-speed * dt, Math.min(speed * dt, pointerX - state.x));
    state.x = Math.max(24, Math.min(W - 24, state.x));

    program.spawns.forEach(function (s, i) {
      state.timers[i] += dt;
      if (state.timers[i] >= s.every) {
        state.timers[i] = 0;
        state.items.push({ x: 20 + seedRand() * (W - 40), y: -20, s: s });
      }
    });
    state.items.forEach(function (it) { it.y += it.s.speed * 40 * dt; });
    state.items = state.items.filter(function (it) {
      if (it.y > H - 60 && it.y < H - 20 && Math.abs(it.x - state.x) < 34) {
        if (it.s.effect === 'score') state.score += it.s.amount; else state.lives += it.s.amount;
        state.pops.push({ x: it.x, y: it.y, t: 0.6, txt: (it.s.amount > 0 ? '+' : '') + it.s.amount + (it.s.effect === 'life' ? ' ❤' : '') });
        return false;
      }
      return it.y < H + 20;
    });
    state.pops.forEach(function (p) { p.t -= dt; p.y -= 30 * dt; });
    state.pops = state.pops.filter(function (p) { return p.t > 0; });

    if (state.score >= program.winScore) state.over = 'win';
    else if (state.lives <= 0) state.over = 'lose';
    else if (state.time <= 0) state.over = 'time';
  }

  function draw() {
    ctx.fillStyle = program.background; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(0, H - 24, W, 24);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000'; ctx.globalAlpha = 1;
    ctx.font = '30px serif';
    state.items.forEach(function (it) { ctx.fillText(it.s.emoji, it.x, it.y); });
    ctx.font = '44px serif'; ctx.fillText(program.player, state.x, H - 40);
    ctx.font = 'bold 18px system-ui';
    state.pops.forEach(function (p) { ctx.fillStyle = '#142050'; ctx.globalAlpha = Math.max(0, p.t / 0.6); ctx.fillText(p.txt, p.x, p.y); ctx.globalAlpha = 1; });
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(8, 8, W - 16, 32);
    ctx.fillStyle = '#142050'; ctx.textAlign = 'left'; ctx.font = 'bold 16px system-ui';
    ctx.fillText('⭐ ' + state.score + ' / ' + program.winScore, 18, 24);
    ctx.textAlign = 'center'; ctx.fillText('❤'.repeat(Math.max(0, Math.min(9, state.lives))), W / 2, 24);
    ctx.textAlign = 'right'; ctx.fillText('⏱ ' + Math.max(0, Math.ceil(state.time)), W - 18, 24);
    if (!state.started || state.over) {
      ctx.fillStyle = 'rgba(20,32,80,0.82)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.font = 'bold 30px system-ui';
      var title = !state.started ? 'Tap to play!' : state.over === 'win' ? 'You win! 🎉' : state.over === 'lose' ? 'Out of lives!' : 'Time up!';
      ctx.fillText(title, W / 2, H / 2 - 20);
      ctx.font = '16px system-ui';
      ctx.fillText(!state.started ? program.message || 'Use ← → or drag to move' : 'Score: ' + state.score + ' · tap to play again', W / 2, H / 2 + 20);
    }
  }

  function loop(t) {
    var dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (program) { update(dt); draw(); }
    requestAnimationFrame(loop);
  }

  function toCanvasX(e) { var r = canvas.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W; }
  canvas.addEventListener('pointerdown', function (e) {
    if (!program) return;
    if (!state.started || state.over) { reset(); state.started = true; }
    pointerX = toCanvasX(e);
  });
  canvas.addEventListener('pointermove', function (e) { if (e.buttons || e.pointerType === 'touch') pointerX = toCanvasX(e); });
  window.addEventListener('pointerup', function () { pointerX = null; });
  window.addEventListener('keydown', function (e) {
    keys[e.key] = true;
    if ((e.key === ' ' || e.key === 'Enter') && program && (!state.started || state.over)) { reset(); state.started = true; }
  });
  window.addEventListener('keyup', function (e) { keys[e.key] = false; });

  // The parent page sends the program; this frame cannot read anything back.
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (d && d.type === 'funpath:load') { program = normalise(d.program); reset(); }
  });
  parent.postMessage({ type: 'funpath:ready' }, '*');
  requestAnimationFrame(loop);
})();
