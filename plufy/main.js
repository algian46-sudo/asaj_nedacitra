(() => {
  const W = 144, H = 256, GROUND_Y = 216;
  const GRAVITY = 900, FLAP = -270, GAP = 66, SPACING = 84, POLE_W = 26;
  const BIRD_X = 36, BW = 17, BH = 12;
  const MAX_LEVEL = 10, POLES_PER_LEVEL = 20, BASE_SPEED = 60, SPEED_STEP = 7; // lv10 = 123 px/s

  const cv = document.getElementById('c'), ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const $ = id => document.getElementById(id);
  const hud = $('hud'), scoreEl = $('score'), levelEl = $('level'), panel = $('panel'), titleEl = $('title'), msgEl = $('msg'), hintEl = $('hint');
  const intro = { title: titleEl.innerHTML, msg: msgEl.innerHTML };

  const img = src => Object.assign(new Image(), { src: 'https://algian46-sudo.github.io/asaj_nedacitra/plufy/assets/' + src });
  const A = { bird: img('bird.png'), pole: img('pole.png'), ground: img('ground.png'), bg: img('bg.png') };

  let best = 0;
  try { best = +localStorage.getItem('maint-best') || 0; } catch (e) {}

  let state, y, vy, poles, score, passed, level, speed, lvlTimer, bgX = 0, gX = 0, t = 0, overAt = 0;

  function reset() {
    state = 'ready'; y = 110; vy = 0; poles = []; score = 0; passed = 0; level = 1; speed = BASE_SPEED;
    hud.hidden = true; panel.hidden = false;
    titleEl.innerHTML = intro.title; msgEl.innerHTML = intro.msg; hintEl.textContent = 'KETUK UNTUK MULAI';
  }

  function addPole(x) {
    const min = 36, max = GROUND_Y - 36 - GAP;
    poles.push({ x, top: min + Math.random() * (max - min) | 0, passed: false });
  }

  // ponytail: synthesized SFX (0 bytes of assets). Swap for audio files only if real samples are wanted.
  let ac, muted = false;
  try { muted = localStorage.getItem('maint-muted') === '1'; } catch (e) {}
  const muteBtn = $('mute');
  function setMuted(m) {
    muted = m; muteBtn.setAttribute('aria-pressed', m);
    try { localStorage.setItem('maint-muted', m ? '1' : '0'); } catch (e) {}
  }
  setMuted(muted);
  muteBtn.addEventListener('pointerdown', e => e.stopPropagation()); // don't flap
  muteBtn.addEventListener('click', () => setMuted(!muted));

  function sfx(f0, f1, dur, type, vol) {
    if (muted) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); // created on first tap (mobile autoplay rule)
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
    } catch (e) {}
  }

  function flap() {
    if (state === 'ready') {
      state = 'play'; panel.hidden = true; hud.hidden = false; scoreEl.textContent = '0'; showLevel(false);
      addPole(W + 20); addPole(W + 20 + SPACING);
    } else if (state === 'over') {
      if (performance.now() - overAt > 500) reset();
      return;
    }
    if (state === 'play') { vy = FLAP; sfx(420, 880, 0.09, 'square', 0.05); }
  }

  function gameOver() {
    state = 'over'; overAt = performance.now();
    sfx(320, 50, 0.35, 'sawtooth', 0.1);
    if (score > best) { best = score; try { localStorage.setItem('maint-best', best); } catch (e) {} }
    setTimeout(() => {
      if (state !== 'over') return;
      panel.hidden = false; hud.hidden = true;
      titleEl.innerHTML = 'GAME<br><b>OVER</b>';
      msgEl.innerHTML = `Skor: ${score}<br>Level: ${level} · Tiang: ${passed}<br>Terbaik: ${best}<br><br>Layanan segera kembali.`;
      hintEl.textContent = 'KETUK UNTUK ULANG';
    }, 400);
  }

  function showLevel(up) {
    clearTimeout(lvlTimer);
    levelEl.textContent = up ? `LEVEL ${level}!` : `LV ${level}`;
    levelEl.classList.toggle('up', up);
    if (up) lvlTimer = setTimeout(showLevel, 1500, false);
  }

  // passing a pole is worth `level` points; every 50 poles = next level (faster)
  function passPole() {
    score += level; passed++;
    scoreEl.textContent = score;
    const lv = Math.min(MAX_LEVEL, 1 + Math.floor(passed / POLES_PER_LEVEL));
    if (lv !== level) { level = lv; speed = BASE_SPEED + (level - 1) * SPEED_STEP; showLevel(true); }
  }

  // hitboxes shrunk 2px for fairness
  const hit = (x, y1, w, h) => BIRD_X + 2 < x + w && BIRD_X + BW - 2 > x && y + 2 < y1 + h && y + BH - 2 > y1;
  const hitPole = p => {
    const g = p.top + GAP;
    return hit(p.x + 7, 0, 12, p.top) || hit(p.x, p.top - 6, POLE_W, 6) ||     // top pole: shaft + crossarm
           hit(p.x + 7, g, 12, GROUND_Y - g) || hit(p.x, g, POLE_W, 6);         // bottom pole
  };

  function update(dt) {
    t += dt;
    if (state !== 'over') { bgX = (bgX - speed * 0.25 * dt) % W; gX = (gX - speed * dt) % 24; }
    if (state === 'ready') { y = 110 + Math.sin(t * 6) * 3; return; }

    vy += GRAVITY * dt; y += vy * dt;
    if (y < -BH) y = -BH;
    if (y + BH >= GROUND_Y) { y = GROUND_Y - BH; if (state === 'play') gameOver(); return; }
    if (state !== 'play') return;

    for (const p of poles) {
      p.x -= speed * dt;
      if (!p.passed && p.x + POLE_W < BIRD_X) { p.passed = true; passPole(); }
      if (hitPole(p)) return gameOver();
    }
    if (poles[0].x < -POLE_W) poles.shift();
    if (poles[poles.length - 1].x < W + 20 - SPACING) addPole(poles[poles.length - 1].x + SPACING);
  }

  function drawPole(x, endY, len, flip) {
    ctx.save();
    ctx.translate(x | 0, endY);
    if (flip) ctx.scale(1, -1);
    ctx.drawImage(A.pole, 0, 0);
    ctx.drawImage(A.pole, 0, 11, POLE_W, 1, 0, 12, POLE_W, Math.max(0, len - 12)); // stretch shaft row
    ctx.restore();
  }

  function draw() {
    const bx = Math.round(bgX);
    ctx.drawImage(A.bg, bx, 0); ctx.drawImage(A.bg, bx + W, 0);
    for (const p of poles) {
      drawPole(p.x, p.top, p.top, true);
      drawPole(p.x, p.top + GAP, GROUND_Y - p.top - GAP, false);
    }
    for (let x = Math.round(gX); x < W; x += 24) ctx.drawImage(A.ground, x, GROUND_Y);

    const frame = state === 'over' ? 1 : (t * 10 | 0) % 3;
    const ang = state === 'ready' ? 0 : Math.max(-0.45, Math.min(1.4, vy / 320));
    ctx.save();
    ctx.translate(BIRD_X + BW / 2, Math.round(y) + BH / 2);
    ctx.rotate(ang);
    ctx.drawImage(A.bird, frame * BW, 0, BW, BH, -BW / 2 | 0, -BH / 2, BW, BH);
    ctx.restore();
  }

  let last = performance.now();
  function loop(now) {
    update(Math.min(0.05, (now - last) / 1000)); // clamp: tab switch / lag spikes
    last = now;
    draw();
    requestAnimationFrame(loop);
  }

  $('game').addEventListener('pointerdown', e => { e.preventDefault(); flap(); });
  addEventListener('keydown', e => {
    if (e.code === 'KeyM') return setMuted(!muted);
    if (e.target === muteBtn) return; // let Space/Enter press the button
    if (['Space', 'ArrowUp', 'KeyW', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) flap(); }
  });

  reset();
  Promise.all(Object.values(A).map(i => i.decode().catch(() => {}))).then(() => requestAnimationFrame(loop));
})();