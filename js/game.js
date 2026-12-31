/* =========================================================
   WHACK-A-MOLE ARCADE — Core Game Loop, Effects & Viral UI
   ========================================================= */

(() => {
  const $ = (id) => document.getElementById(id);

  // ---- Persistent Save ----
  const save = MoleData.loadSave();
  const dailyChallenge = MoleData.getDailyChallenge();

  // ---- Parse Incoming Friend Challenge URL ----
  const urlParams = new URLSearchParams(window.location.search);
  const incomingChallenge = (() => {
    const score = parseInt(urlParams.get('challenge'), 10);
    if (!Number.isFinite(score) || score <= 0) return null;
    const diffRaw = (urlParams.get('diff') || 'medium').toLowerCase();
    const diff = MoleData.DIFFICULTIES[diffRaw] ? diffRaw : 'medium';
    const name = (urlParams.get('name') || 'A friend').slice(0, 16);
    return { score, diff, name };
  })();

  // ---- DOM Cache ----
  const screens = {
    welcome: $('screen-welcome'),
    difficulty: $('screen-difficulty'),
    gameplay: $('screen-gameplay'),
    results: $('screen-results')
  };
  const modalPause = $('screen-pause');
  const modalGameOver = $('screen-gameover');
  const modalLB = $('modal-leaderboard');
  const modalAch = $('modal-achievements');
  const modalHowTo = $('modal-howto');
  const modalProfile = $('modal-profile');

  const board = $('game-board');
  const holesGrid = $('holes-grid');
  const fxLayer = $('fx-layer');
  const boardToast = $('board-toast');
  const mallet = $('mallet-cursor');
  const confettiCanvas = $('confetti-canvas');
  const confettiCtx = confettiCanvas.getContext('2d');

  // ---- Game State ----
  const HOLE_COUNT = 9;
  const holes = []; // { el, actorEl, active, hit, kind, hideAt, hideTimer }

  const state = {
    screen: 'welcome',
    modeKey: 'medium',     // 'easy' | 'medium' | 'hard'
    isDaily: false,
    running: false,
    paused: false,
    score: 0,
    timeLeft: 30,
    totalDuration: 30,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    totalClicks: 0,
    escaped: 0,
    goldenHits: 0,
    bombsHit: 0,
    bonusTriggered: false,
    bonusActive: false,
    bonusEndsAt: 0,
    slowCharges: 1,
    doubleCharges: 1,
    slowLeft: 0,
    doubleLeft: 0,
    lastTickSecond: 30,
    spawnTimer: null,
    loopInterval: null,
    lastFrameTime: 0,
    lastResult: null,
    lbTab: 'all'
  };

  // ---- Confetti System ----
  let confettiPieces = [];
  let confettiRaf = null;

  function resizeConfetti() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  resizeConfetti();
  window.addEventListener('resize', resizeConfetti);

  function launchConfetti(count = 75) {
    const colors = ['#ff5a3c', '#ffcf33', '#22c55e', '#38bdf8', '#fb923c', '#fef08a', '#f472b6'];
    for (let i = 0; i < count; i++) {
      confettiPieces.push({
        x: window.innerWidth * (0.25 + Math.random() * 0.5),
        y: window.innerHeight * 0.36,
        vx: (Math.random() - 0.5) * 14,
        vy: -Math.random() * 14 - 5,
        size: 7 + Math.random() * 6,
        rot: Math.random() * 360,
        vrot: (Math.random() - 0.5) * 14,
        color: colors[i % colors.length],
        life: 1.0
      });
    }
    if (!confettiRaf) animateConfetti();
  }

  function animateConfetti() {
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confettiPieces = confettiPieces.filter((p) => p.life > 0.02 && p.y < confettiCanvas.height + 40);
    for (const p of confettiPieces) {
      p.vy += 0.38;
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.985;
      p.rot += p.vrot;
      p.life -= 0.0085;
      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate((p.rot * Math.PI) / 180);
      confettiCtx.globalAlpha = Math.max(0, p.life);
      confettiCtx.fillStyle = p.color;
      confettiCtx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      confettiCtx.restore();
    }
    if (confettiPieces.length > 0) {
      confettiRaf = requestAnimationFrame(animateConfetti);
    } else {
      confettiRaf = null;
      confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  // ---- Screen Navigation ----
  function showScreen(name) {
    state.screen = name;
    Object.entries(screens).forEach(([k, el]) => {
      el.classList.toggle('screen-active', k === name);
    });
    const isPlaying = name === 'gameplay';
    document.body.classList.toggle('is-playing', isPlaying);
    if (!isPlaying) {
      mallet.classList.remove('visible');
    }
    refreshMetaUI();
  }

  function openModal(el) { el.classList.remove('hidden'); }
  function closeModal(el) { el.classList.add('hidden'); }

  // ---- Build 3×3 Grid Holes ----
  function buildGrid() {
    holesGrid.innerHTML = '';
    holes.length = 0;
    for (let i = 0; i < HOLE_COUNT; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hole-btn';
      btn.id = `hole-${i}`;
      btn.setAttribute('aria-label', `Mole hole ${i + 1}`);
      btn.innerHTML = `
        <span class="hole-power-ring" aria-hidden="true"></span>
        <span class="hole-back" aria-hidden="true"></span>
        <span class="hole-pit" aria-hidden="true"></span>
        <span class="mole-mask" aria-hidden="true">
          <span class="mole-actor">${MoleData.getMoleSVG('normal', 'happy')}</span>
        </span>
        <span class="hole-front" aria-hidden="true">${MoleData.HOLE_FRONT_SVG}</span>
        <span class="hole-key" aria-hidden="true">${i + 1}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        whackHole(i, e.clientX, e.clientY);
      });
      holesGrid.appendChild(btn);
      holes.push({
        el: btn,
        actorEl: btn.querySelector('.mole-actor'),
        active: false,
        hit: false,
        kind: 'normal',
        hideTimer: null
      });
    }
  }

  // ---- Active Mode Config (merges daily modifiers) ----
  function getActiveConfig() {
    const base = MoleData.DIFFICULTIES[state.modeKey];
    if (state.isDaily) {
      return { ...base, ...dailyChallenge.mods };
    }
    return base;
  }

  // ---- Mallet Visual Handling ----
  const supportsFinePointer = window.matchMedia('(pointer: fine)').matches;
  if (supportsFinePointer) document.body.classList.add('has-pointer');

  window.addEventListener('pointermove', (e) => {
    if (!state.running || state.paused || !supportsFinePointer) return;
    mallet.style.left = `${e.clientX}px`;
    mallet.style.top = `${e.clientY}px`;
    mallet.classList.add('visible');
  });

  function swingMalletAt(clientX, clientY) {
    mallet.style.left = `${clientX}px`;
    mallet.style.top = `${clientY}px`;
    mallet.classList.add('visible');
    mallet.classList.remove('swinging');
    void mallet.offsetWidth;
    mallet.classList.add('swinging');
    if (!supportsFinePointer) {
      clearTimeout(swingMalletAt._t);
      swingMalletAt._t = setTimeout(() => mallet.classList.remove('visible'), 230);
    }
  }

  // ---- Floating Text & Particles Inside Board ----
  function spawnFloatingText(holeIndex, text, styleClass = 'normal', offsetY = 0) {
    const holeRect = holes[holeIndex].el.getBoundingClientRect();
    const boardRect = board.getBoundingClientRect();
    const x = holeRect.left - boardRect.left + holeRect.width / 2;
    const y = holeRect.top - boardRect.top + holeRect.height * 0.25 + offsetY;
    const span = document.createElement('span');
    span.className = `score-pop ${styleClass}`;
    span.textContent = text;
    span.style.left = `${x}px`;
    span.style.top = `${y}px`;
    fxLayer.appendChild(span);
    setTimeout(() => span.remove(), 800);
  }

  function spawnParticles(holeIndex, colors, count = 10) {
    const holeRect = holes[holeIndex].el.getBoundingClientRect();
    const boardRect = board.getBoundingClientRect();
    const cx = holeRect.left - boardRect.left + holeRect.width / 2;
    const cy = holeRect.top - boardRect.top + holeRect.height * 0.45;
    for (let i = 0; i < count; i++) {
      const dot = document.createElement('span');
      dot.className = 'particle';
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const dist = 28 + Math.random() * 42;
      const size = 6 + Math.random() * 7;
      dot.style.left = `${cx}px`;
      dot.style.top = `${cy}px`;
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      dot.style.setProperty('--dy', `${Math.sin(angle) * dist - 14}px`);
      dot.style.setProperty('--dur', `${0.38 + Math.random() * 0.22}s`);
      fxLayer.appendChild(dot);
      setTimeout(() => dot.remove(), 620);
    }
  }

  function showBoardBanner(text) {
    boardToast.textContent = text;
    boardToast.classList.remove('hidden');
    boardToast.style.animation = 'none';
    void boardToast.offsetWidth;
    boardToast.style.animation = '';
    clearTimeout(showBoardBanner._t);
    showBoardBanner._t = setTimeout(() => boardToast.classList.add('hidden'), 1500);
  }

  function triggerBoardShake() {
    board.classList.remove('shake');
    void board.offsetWidth;
    board.classList.add('shake');
  }

  // ---- Start / Reset Game ----
  function startGame(modeKey = 'medium', isDaily = false) {
    MoleAudio.unlock();
    MoleAudio.playUiClick();
    MoleAudio.startMusic();

    clearAllTimers();
    hideAllMoles();

    state.modeKey = modeKey;
    state.isDaily = isDaily;
    const cfg = getActiveConfig();

    state.running = true;
    state.paused = false;
    state.score = 0;
    state.timeLeft = cfg.duration;
    state.totalDuration = cfg.duration;
    state.lastTickSecond = cfg.duration;
    state.combo = 0;
    state.maxCombo = 0;
    state.hits = 0;
    state.totalClicks = 0;
    state.escaped = 0;
    state.goldenHits = 0;
    state.bombsHit = 0;
    state.bonusTriggered = false;
    state.bonusActive = false;
    state.slowCharges = 1;
    state.doubleCharges = 1;
    state.slowLeft = 0;
    state.doubleLeft = 0;
    state.lastFrameTime = performance.now();

    board.classList.remove('bonus-mode', 'slow-mode', 'shake');
    boardToast.classList.add('hidden');
    closeModal(modalPause);
    closeModal(modalGameOver);

    // Goal ribbon for daily or incoming friend challenge
    const ribbon = $('ingame-goal-ribbon');
    if (isDaily) {
      $('ingame-goal-text').textContent = `📅 Daily "${dailyChallenge.name}" — Beat ${dailyChallenge.target} pts!`;
      ribbon.classList.remove('hidden');
    } else if (incomingChallenge && incomingChallenge.diff === modeKey) {
      $('ingame-goal-text').textContent = `⚔️ Beat ${incomingChallenge.name}'s score of ${incomingChallenge.score} pts!`;
      ribbon.classList.remove('hidden');
    } else {
      ribbon.classList.add('hidden');
    }

    showScreen('gameplay');
    updateHUD();
    showBoardBanner('GO!');

    // Kick off core timer loop & mole spawning
    state.loopInterval = setInterval(tickLoop, 60);
    scheduleNextSpawn(280);
  }

  function clearAllTimers() {
    if (state.spawnTimer) { clearTimeout(state.spawnTimer); state.spawnTimer = null; }
    if (state.loopInterval) { clearInterval(state.loopInterval); state.loopInterval = null; }
    holes.forEach((h) => {
      if (h.hideTimer) { clearTimeout(h.hideTimer); h.hideTimer = null; }
    });
  }

  function hideAllMoles() {
    holes.forEach((h) => {
      h.active = false;
      h.hit = false;
      h.el.classList.remove('up', 'hit', 'miss', 'kind-normal', 'kind-golden', 'kind-bomb', 'kind-slow', 'kind-double');
    });
  }

  // ---- Main Fixed-Cadence Timer Loop ----
  function tickLoop() {
    if (!state.running || state.paused) return;
    const now = performance.now();
    const dt = Math.min(0.25, (now - state.lastFrameTime) / 1000);
    state.lastFrameTime = now;

    state.timeLeft = Math.max(0, state.timeLeft - dt);

    // Power-up countdowns
    if (state.slowLeft > 0) {
      state.slowLeft = Math.max(0, state.slowLeft - dt);
      if (state.slowLeft === 0) board.classList.remove('slow-mode');
    }
    if (state.doubleLeft > 0) {
      state.doubleLeft = Math.max(0, state.doubleLeft - dt);
    }

    // Bonus frenzy end check
    if (state.bonusActive && now >= state.bonusEndsAt) {
      state.bonusActive = false;
      board.classList.remove('bonus-mode');
    }

    // Countdown tick SFX during final 5 seconds
    const ceilSec = Math.ceil(state.timeLeft);
    if (ceilSec <= 5 && ceilSec > 0 && ceilSec < state.lastTickSecond) {
      MoleAudio.playTick();
    }
    state.lastTickSecond = ceilSec;

    updateHUD();

    if (state.timeLeft <= 0) {
      finishGame();
    }
  }

  // ---- Mole Spawning Engine ----
  function chooseMoleKind(cfg) {
    const r = Math.random();
    if (state.bonusActive) {
      // Zero bombs during Bonus Frenzy! Extra golden moles!
      if (r < 0.28) return 'golden';
      if (r < 0.34) return Math.random() < 0.5 ? 'slow' : 'double';
      return 'normal';
    }
    if (r < cfg.bombChance) return 'bomb';
    if (r < cfg.bombChance + cfg.goldenChance) return 'golden';
    if (r < cfg.bombChance + cfg.goldenChance + cfg.powerChance) {
      return Math.random() < 0.5 ? 'slow' : 'double';
    }
    return 'normal';
  }

  function scheduleNextSpawn(delayOverride = null) {
    if (!state.running || state.paused) return;
    const cfg = getActiveConfig();
    const speedFactor = Math.max(0.46, 1 / (1 + Math.max(0, state.score) * cfg.speedRamp));
    const slowMult = state.slowLeft > 0 ? 1.55 : 1;
    const bonusMult = state.bonusActive ? 0.65 : 1;

    const rawGap = cfg.spawnGapMin + Math.random() * (cfg.spawnGapMax - cfg.spawnGapMin);
    const delay = delayOverride !== null
      ? delayOverride
      : Math.max(190, rawGap * speedFactor * slowMult * bonusMult);

    state.spawnTimer = setTimeout(() => {
      spawnMole();
      scheduleNextSpawn();
    }, delay);
  }

  function spawnMole() {
    if (!state.running || state.paused) return;
    const cfg = getActiveConfig();
    const activeCount = holes.filter((h) => h.active).length;
    const maxAllowed = state.bonusActive ? Math.min(4, cfg.maxConcurrent + 1) : cfg.maxConcurrent;
    if (activeCount >= maxAllowed) return;

    const available = holes.map((h, i) => (!h.active ? i : -1)).filter((i) => i !== -1);
    if (available.length === 0) return;

    const idx = available[Math.floor(Math.random() * available.length)];
    const slot = holes[idx];
    const kind = chooseMoleKind(cfg);
    const expr = MoleData.EXPRESSIONS[Math.floor(Math.random() * MoleData.EXPRESSIONS.length)];

    slot.active = true;
    slot.hit = false;
    slot.kind = kind;
    slot.actorEl.innerHTML = MoleData.getMoleSVG(kind, expr);
    slot.el.classList.remove('hit', 'miss', 'kind-normal', 'kind-golden', 'kind-bomb', 'kind-slow', 'kind-double');
    slot.el.classList.add('up', `kind-${kind}`);

    if (kind !== 'bomb') MoleAudio.playPop();

    const speedFactor = Math.max(0.46, 1 / (1 + Math.max(0, state.score) * cfg.speedRamp));
    const slowMult = state.slowLeft > 0 ? 1.65 : 1;
    const stayBase = cfg.minStay + Math.random() * (cfg.maxStay - cfg.minStay);
    const stayTime = Math.max(380, stayBase * speedFactor * slowMult * (kind === 'golden' ? 0.92 : 1));

    slot.hideTimer = setTimeout(() => retractMole(idx, false), stayTime);
  }

  function retractMole(idx, wasHit) {
    const slot = holes[idx];
    if (!slot.active) return;
    clearTimeout(slot.hideTimer);
    slot.hideTimer = null;

    // Count escaped valid moles toward misses & reset combo
    if (!wasHit && (slot.kind === 'normal' || slot.kind === 'golden') && state.running) {
      state.escaped++;
      if (state.combo > 0) state.combo = 0;
    }

    slot.active = false;
    slot.hit = false;
    slot.el.classList.remove('up', 'hit', 'kind-normal', 'kind-golden', 'kind-bomb', 'kind-slow', 'kind-double');
    updateHUD();
  }

  // ---- Whack Handler (strict double-hit prevention!) ----
  function whackHole(idx, clientX, clientY) {
    if (!state.running || state.paused) return;
    MoleAudio.unlock();

    if (typeof clientX === 'number' && typeof clientY === 'number') {
      swingMalletAt(clientX, clientY);
    } else {
      const rect = holes[idx].el.getBoundingClientRect();
      swingMalletAt(rect.left + rect.width / 2, rect.top + rect.height / 3);
    }

    state.totalClicks++;
    const slot = holes[idx];

    // Prevent hitting empty holes OR hitting the same mole twice!
    if (!slot.active || slot.hit) {
      state.combo = 0;
      MoleAudio.playMiss();
      slot.el.classList.remove('miss');
      void slot.el.offsetWidth;
      slot.el.classList.add('miss');
      spawnFloatingText(idx, 'MISS', 'miss');
      updateHUD();
      return;
    }

    slot.hit = true;
    clearTimeout(slot.hideTimer);

    const kind = slot.kind;
    const dbl = state.doubleLeft > 0 ? 2 : 1;

    if (kind === 'bomb') {
      // Bomb Mole: deduct 20 pts, break combo, shake screen!
      state.bombsHit++;
      state.combo = 0;
      state.score = Math.max(0, state.score - 20);
      MoleAudio.playBomb();
      triggerBoardShake();
      slot.el.classList.add('hit');
      spawnFloatingText(idx, 'BOOM! -20', 'bomb');
      spawnParticles(idx, ['#ef4444', '#f97316', '#27272a', '#fde047'], 14);
      setTimeout(() => retractMole(idx, true), 210);
      updateHUD();
      return;
    }

    // Valid hit!
    state.hits++;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;

    if (kind === 'slow') {
      activateSlowMo(true);
      state.score += 10 * dbl;
      MoleAudio.playPowerUp();
      spawnFloatingText(idx, '❄️ SLOW-MO!', 'power');
      spawnParticles(idx, ['#38bdf8', '#bae6fd', '#ffffff'], 12);
    } else if (kind === 'double') {
      activateDoublePoints(true);
      state.score += 10 * dbl;
      MoleAudio.playPowerUp();
      spawnFloatingText(idx, '⚡ 2X POINTS!', 'gold');
      spawnParticles(idx, ['#fde047', '#f59e0b', '#ffffff'], 12);
    } else if (kind === 'golden') {
      state.goldenHits++;
      const pts = 50 * dbl;
      state.score += pts;
      MoleAudio.playGolden();
      spawnFloatingText(idx, `+${pts}!`, 'gold');
      spawnParticles(idx, ['#ffe047', '#facc15', '#ffffff', '#fb923c'], 16);
    } else {
      const pts = 10 * dbl;
      state.score += pts;
      MoleAudio.playHit(state.combo);
      spawnFloatingText(idx, `+${pts}`, dbl > 1 ? 'gold' : 'normal');
      spawnParticles(idx, ['#a16207', '#7c4d28', '#fde68a', '#65d664'], 9);
    }

    // Combo milestone bonus every 5 consecutive hits!
    if (state.combo >= 3) {
      if (state.combo % 5 === 0) {
        state.score += 10;
        spawnFloatingText(idx, `🔥 x${state.combo} +10!`, 'combo', -28);
      } else if (state.combo >= 4) {
        spawnFloatingText(idx, `x${state.combo}!`, 'combo', -24);
      }
    }

    // Show hilarious dizzy eyes when bonked!
    slot.actorEl.innerHTML = MoleData.getMoleSVG(kind === 'golden' ? 'golden' : 'normal', 'dizzy');
    slot.el.classList.add('hit');
    setTimeout(() => retractMole(idx, true), 190);

    checkBonusRound();
    updateHUD();
  }

  // ---- Power-Ups ----
  function activateSlowMo(fromMole = false) {
    if (!fromMole) {
      if (!state.running || state.paused || state.slowCharges <= 0) return;
      state.slowCharges--;
      MoleAudio.playPowerUp();
      showBoardBanner('❄️ SLOW-MO!');
    }
    state.slowLeft = 5;
    board.classList.add('slow-mode');
    updateHUD();
  }

  function activateDoublePoints(fromMole = false) {
    if (!fromMole) {
      if (!state.running || state.paused || state.doubleCharges <= 0) return;
      state.doubleCharges--;
      MoleAudio.playPowerUp();
      showBoardBanner('⚡ 2X POINTS!');
    }
    state.doubleLeft = 6;
    updateHUD();
  }

  // ---- Bonus Round Trigger ----
  function checkBonusRound() {
    if (state.bonusTriggered) return;
    const cfg = getActiveConfig();
    if (state.score >= cfg.bonusThreshold) {
      state.bonusTriggered = true;
      state.bonusActive = true;
      state.timeLeft += cfg.bonusExtraSeconds;
      state.totalDuration = Math.max(state.totalDuration, state.timeLeft);
      state.bonusEndsAt = performance.now() + 9000;
      board.classList.add('bonus-mode');
      MoleAudio.playBonusFanfare();
      launchConfetti(90);
      showBoardBanner(`🎉 BONUS +${cfg.bonusExtraSeconds}s!`);
    }
  }

  // ---- HUD Updates ----
  function updateHUD() {
    const cfg = getActiveConfig();
    const bestKey = state.isDaily ? 'daily' : state.modeKey;
    const currentBest = Math.max(save.best[bestKey] || 0, state.score);

    $('hud-score').textContent = state.score;
    $('hud-best').textContent = currentBest;
    $('hud-timer').textContent = Math.ceil(state.timeLeft);
    $('hud-mode-tag').textContent = state.isDaily ? 'DAILY' : cfg.label.toUpperCase();

    const pct = Math.max(0, Math.min(100, (state.timeLeft / Math.max(1, state.totalDuration)) * 100));
    const fill = $('timer-fill');
    fill.style.width = `${pct}%`;
    fill.classList.toggle('warn', state.timeLeft <= 12 && state.timeLeft > 5);
    fill.classList.toggle('danger', state.timeLeft <= 5);
    $('timer-pill').classList.toggle('urgent', state.timeLeft <= 5 && state.timeLeft > 0);

    // Combo badge
    const comboEl = $('hud-combo');
    if (state.combo >= 2) {
      comboEl.textContent = `🔥 COMBO x${state.combo}`;
      comboEl.classList.remove('hidden');
    } else {
      comboEl.classList.add('hidden');
    }

    // Bonus bar
    const bPct = Math.min(100, (state.score / cfg.bonusThreshold) * 100);
    $('bonus-bar-fill').style.width = `${bPct}%`;
    $('bonus-label').textContent = state.bonusTriggered
      ? (state.bonusActive ? 'BONUS LIVE!' : 'BONUS DONE')
      : `Bonus ${state.score}/${cfg.bonusThreshold}`;

    // Active FX pills
    $('fx-slow').classList.toggle('hidden', state.slowLeft <= 0);
    $('fx-slow-t').textContent = Math.ceil(state.slowLeft);
    $('fx-double').classList.toggle('hidden', state.doubleLeft <= 0);
    $('fx-double-t').textContent = Math.ceil(state.doubleLeft);

    // Power-up charge buttons
    const slowBtn = $('btn-power-slow');
    const dblBtn = $('btn-power-double');
    slowBtn.disabled = !state.running || state.paused || state.slowCharges <= 0;
    dblBtn.disabled = !state.running || state.paused || state.doubleCharges <= 0;
    $('slow-charge-label').textContent = state.slowCharges > 0 ? `x${state.slowCharges} Ready` : 'Used';
    $('double-charge-label').textContent = state.doubleCharges > 0 ? `x${state.doubleCharges} Ready` : 'Used';

    // Live accuracy
    const acc = state.totalClicks === 0 ? 100 : Math.round((state.hits / state.totalClicks) * 100);
    $('hud-hits').textContent = state.hits;
    $('hud-acc').textContent = `${acc}%`;
  }

  // ---- Pause & Resume ----
  function togglePause() {
    if (!state.running) return;
    if (state.paused) {
      state.paused = false;
      state.lastFrameTime = performance.now();
      document.body.classList.remove('is-paused');
      closeModal(modalPause);
      MoleAudio.playUiClick();
      holes.forEach((h, i) => {
        if (h.active && h.hit) {
          retractMole(i, true);
        } else if (h.active && !h.hit) {
          h.hideTimer = setTimeout(() => retractMole(i, false), 480);
        }
      });
      scheduleNextSpawn(350);
    } else {
      state.paused = true;
      document.body.classList.add('is-paused');
      mallet.classList.remove('visible');
      if (state.spawnTimer) { clearTimeout(state.spawnTimer); state.spawnTimer = null; }
      holes.forEach((h) => {
        if (h.hideTimer) { clearTimeout(h.hideTimer); h.hideTimer = null; }
      });
      $('pause-score').textContent = state.score;
      $('pause-time').textContent = `${Math.ceil(state.timeLeft)}s`;
      $('pause-combo').textContent = state.combo;
      openModal(modalPause);
      MoleAudio.playUiClick();
    }
    updateHUD();
  }

  // ---- Finish Game & Save Stats / Achievements ----
  function finishGame() {
    state.running = false;
    state.paused = false;
    document.body.classList.remove('is-paused');
    clearAllTimers();
    hideAllMoles();
    board.classList.remove('bonus-mode', 'slow-mode');
    mallet.classList.remove('visible');

    MoleAudio.playGameOver();

    const bestKey = state.isDaily ? 'daily' : state.modeKey;
    const prevBest = save.best[bestKey] || 0;
    const isNewBest = state.score > prevBest;
    if (isNewBest) save.best[bestKey] = state.score;

    const accuracy = state.totalClicks === 0 ? 0 : Math.round((state.hits / state.totalClicks) * 100);
    const totalMisses = Math.max(0, state.totalClicks - state.hits) + state.escaped;
    const dailyWon = state.isDaily && state.score >= dailyChallenge.target;

    // Daily streak tracking
    if (dailyWon && save.lastDailyWin !== dailyChallenge.dateKey) {
      const yesterday = new Date(Date.now() - 86400000);
      const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
      save.dailyStreak = save.lastDailyWin === yKey ? save.dailyStreak + 1 : 1;
      save.lastDailyWin = dailyChallenge.dateKey;
    }

    // Save to history for leaderboard
    if (state.score > 0) {
      save.history.push({
        score: state.score,
        mode: bestKey,
        date: MoleData.getTodayKey()
      });
      save.history.sort((a, b) => b.score - a.score);
      save.history = save.history.slice(0, 20);
    }

    // Check Achievements
    const newlyUnlocked = [];
    const grant = (id) => {
      if (!save.achievements.includes(id)) {
        save.achievements.push(id);
        const def = MoleData.ACHIEVEMENTS.find((a) => a.id === id);
        if (def) newlyUnlocked.push(def);
      }
    };
    if (state.hits >= 1) grant('first_whack');
    if (state.score >= 100) grant('score_100');
    if (state.score >= 250) grant('score_250');
    if (state.maxCombo >= 5) grant('combo_5');
    if (state.maxCombo >= 10) grant('combo_10');
    if (state.goldenHits >= 3) grant('gold_digger');
    if (state.bombsHit === 0 && state.hits >= 10) grant('bomb_dodger');
    if (state.bonusTriggered) grant('bonus_hero');
    if (accuracy >= 90 && state.hits >= 10) grant('sharpshooter');
    if (dailyWon) grant('daily_champ');

    MoleData.writeSave(save);

    state.lastResult = {
      score: state.score,
      best: save.best[bestKey],
      isNewBest,
      accuracy,
      hits: state.hits,
      misses: totalMisses,
      goldenHits: state.goldenHits,
      bombsHit: state.bombsHit,
      maxCombo: state.maxCombo,
      bonusTriggered: state.bonusTriggered,
      modeKey: state.modeKey,
      isDaily: state.isDaily,
      dailyWon,
      newlyUnlocked
    };

    // Celebrate if great run!
    if (isNewBest || dailyWon || newlyUnlocked.length > 0) {
      launchConfetti(100);
    }
    newlyUnlocked.forEach((a, i) => {
      setTimeout(() => showToast(`${a.icon} Unlocked: ${a.title}`), i * 500);
    });

    // Populate Screen 5: Game Over Splash
    $('gameover-emoji').textContent = isNewBest ? '🏆' : '⏰';
    $('gameover-title').textContent = isNewBest ? 'NEW RECORD!' : "TIME'S UP!";
    $('gameover-subtitle').textContent = state.score >= 200
      ? 'Legendary reflexes!'
      : state.score >= 100
      ? 'Awesome arcade run!'
      : 'Warm-up complete — beat that score!';
    $('gameover-score').textContent = state.score;
    $('gameover-new-best').classList.toggle('hidden', !isNewBest);
    openModal(modalGameOver);
    refreshMetaUI();
  }

  // ---- Screen 6: Results Screen ----
  function showResultsScreen() {
    closeModal(modalGameOver);
    const r = state.lastResult;
    if (!r) return;

    $('results-rank-badge').textContent = r.score >= 250 ? '👑' : r.score >= 150 ? '🏆' : r.score >= 80 ? '🥈' : '🎮';
    $('results-headline').textContent = r.isNewBest ? 'New Personal Best!' : r.score >= 200 ? 'Unreal Bonking!' : 'Great Game!';
    $('results-sub').textContent = r.isDaily
      ? `Daily Challenge: ${dailyChallenge.name} (${r.dailyWon ? 'Target Cleared!' : `Target ${dailyChallenge.target}`})`
      : `${MoleData.DIFFICULTIES[r.modeKey].label} Mode`;

    $('results-new-best-banner').classList.toggle('hidden', !r.isNewBest);

    const chOut = $('results-challenge-outcome');
    if (incomingChallenge && !r.isDaily && r.modeKey === incomingChallenge.diff) {
      const won = r.score > incomingChallenge.score;
      chOut.className = `challenge-outcome ${won ? 'won' : 'lost'}`;
      chOut.textContent = won
        ? `🎉 YOU BEAT ${incomingChallenge.name}'s score of ${incomingChallenge.score}!`
        : `Almost! ${incomingChallenge.name} scored ${incomingChallenge.score} — try again!`;
    } else {
      chOut.classList.add('hidden');
    }

    $('res-score').textContent = r.score;
    $('res-best').textContent = r.best;
    $('res-accuracy').textContent = `${r.accuracy}%`;
    $('res-hits').textContent = r.hits;
    $('res-golden').textContent = r.goldenHits;
    $('res-bombs').textContent = r.bombsHit;
    $('res-max-combo').textContent = `x${r.maxCombo}`;
    $('res-misses').textContent = r.misses;
    $('res-bonus').textContent = r.bonusTriggered ? 'Yes 🎉' : 'No';

    const unlockedWrap = $('res-achievements-unlocked');
    const unlockedList = $('res-achievements-list');
    if (r.newlyUnlocked.length > 0) {
      unlockedList.innerHTML = r.newlyUnlocked
        .map((a) => `<span class="unlocked-pill">${a.icon} ${a.title}</span>`)
        .join('');
      unlockedWrap.classList.remove('hidden');
    } else {
      unlockedWrap.classList.add('hidden');
    }

    $('share-feedback').textContent = '';
    showScreen('results');
  }

  // ---- Toast Helper ----
  function showToast(text) {
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = text;
    $('toast-container').appendChild(el);
    setTimeout(() => el.remove(), 3100);
  }

  // ---- Meta UI Refresh (Welcome, Difficulty, Profile, Sound Buttons) ----
  function refreshMetaUI() {
    $('player-name-label').textContent = save.playerName || 'Player';
    $('welcome-best-score').textContent = MoleData.getOverallBest(save);
    $('welcome-streak').textContent = `${save.dailyStreak || 0}🔥`;
    $('welcome-trophies').textContent = `${save.achievements.length}/${MoleData.ACHIEVEMENTS.length}`;

    $('best-easy').textContent = save.best.easy || 0;
    $('best-medium').textContent = save.best.medium || 0;
    $('best-hard').textContent = save.best.hard || 0;

    $('diff-daily-name').textContent = dailyChallenge.name;
    $('diff-daily-desc').textContent = dailyChallenge.desc;
    const clearedToday = save.lastDailyWin === dailyChallenge.dateKey;
    $('diff-daily-tag').textContent = clearedToday ? '✅ DAILY CLEARED TODAY' : `DAILY • ${dailyChallenge.dateKey}`;

    if (incomingChallenge) {
      $('challenge-banner-text').textContent = `${incomingChallenge.name} scored ${incomingChallenge.score} (${incomingChallenge.diff.toUpperCase()}) — Beat it!`;
      $('challenge-banner').classList.remove('hidden');
    }

    const mBtn = $('btn-toggle-music');
    const sBtn = $('btn-toggle-sfx');
    mBtn.classList.toggle('muted', MoleAudio.isMusicMuted());
    $('music-icon').textContent = MoleAudio.isMusicMuted() ? '🔇' : '🎵';
    sBtn.classList.toggle('muted', MoleAudio.isSfxMuted());
    $('sfx-icon').textContent = MoleAudio.isSfxMuted() ? '🔕' : '🔊';
  }

  // ---- Render Leaderboard ----
  function renderLeaderboard(tab = 'all') {
    state.lbTab = tab;
    document.querySelectorAll('[data-lb-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lbTab === tab);
    });
    const rows = MoleData.getLeaderboard(save, tab);
    const list = $('leaderboard-list');
    if (rows.length === 0) {
      list.innerHTML = '<p class="panel-desc">No scores yet for this mode. Play a round to claim #1!</p>';
      return;
    }
    const medals = ['🥇', '🥈', '🥉'];
    list.innerHTML = rows
      .map((entry, idx) => `
        <div class="lb-row ${entry.isMe ? 'me' : ''}">
          <span class="lb-rank">${medals[idx] || `#${idx + 1}`}</span>
          <div class="lb-player">
            <strong>${escapeHtml(entry.name)}${entry.isMe ? ' (You)' : ''}</strong>
            <small>${escapeHtml(entry.date)}</small>
          </div>
          <span class="lb-mode">${entry.mode}</span>
          <span class="lb-score">${entry.score}</span>
        </div>`)
      .join('');
  }

  // ---- Render Achievements ----
  function renderAchievements() {
    const unlockedSet = new Set(save.achievements);
    const pct = Math.round((save.achievements.length / MoleData.ACHIEVEMENTS.length) * 100);
    $('ach-progress-text').textContent = `${save.achievements.length} / ${MoleData.ACHIEVEMENTS.length} Unlocked (${pct}%)`;
    $('ach-bar-fill').style.width = `${pct}%`;
    $('achievements-grid').innerHTML = MoleData.ACHIEVEMENTS.map((a) => `
      <div class="ach-card ${unlockedSet.has(a.id) ? 'unlocked' : ''}">
        <span class="ach-icon">${unlockedSet.has(a.id) ? a.icon : '🔒'}</span>
        <div>
          <strong>${a.title}</strong>
          <small>${a.desc}</small>
        </div>
      </div>`).join('');
  }

  // ---- Viral Sharing ----
  function buildChallengeUrl() {
    const r = state.lastResult;
    const score = r ? r.score : MoleData.getOverallBest(save);
    const diff = r ? r.modeKey : 'medium';
    const base = window.location.href.split('?')[0];
    if (!base.startsWith('http')) {
      return `I scored ${score} in Whack-a-Mole Arcade (${diff.toUpperCase()})! Can you beat me?`;
    }
    const params = new URLSearchParams({
      challenge: String(score),
      diff,
      name: save.playerName || 'Player'
    });
    return `${base}?${params.toString()}`;
  }

  function shareWhatsApp() {
    MoleAudio.playUiClick();
    const r = state.lastResult;
    const score = r ? r.score : MoleData.getOverallBest(save);
    const mode = r ? (r.isDaily ? 'Daily Challenge' : MoleData.DIFFICULTIES[r.modeKey].label) : 'Arcade';
    const acc = r ? ` (${r.accuracy}% accuracy)` : '';
    const link = buildChallengeUrl();
    const text = `🔨 WHACK-A-MOLE ARCADE!\nI just scored ${score} pts on ${mode}${acc}!\nCan you beat my high score? 🏆\n${link}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    $('share-feedback').textContent = 'Opening WhatsApp share…';
  }

  async function challengeFriend() {
    MoleAudio.playUiClick();
    const url = buildChallengeUrl();
    const text = `Beat my Whack-a-Mole score of ${state.lastResult ? state.lastResult.score : 0} pts!`;
    if (navigator.share && url.startsWith('http')) {
      try {
        await navigator.share({ title: 'Whack-a-Mole Challenge!', text, url });
        $('share-feedback').textContent = 'Challenge sent!';
        return;
      } catch { /* fallback to clipboard */ }
    }
    try {
      await navigator.clipboard.writeText(url);
      $('share-feedback').textContent = 'Challenge link copied! Send it to a friend ⚔️';
    } catch {
      $('share-feedback').textContent = url;
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  // ---- Wire All Buttons & Events ----
  function bindEvents() {
    // Logo returns home cleanly
    $('btn-home-logo').addEventListener('click', () => {
      MoleAudio.playUiClick();
      if (state.running) {
        if (!state.paused) togglePause();
      } else {
        showScreen('welcome');
      }
    });

    // Sound toggles
    $('btn-toggle-music').addEventListener('click', () => {
      MoleAudio.unlock();
      MoleAudio.setMusicMuted(!MoleAudio.isMusicMuted());
      if (!MoleAudio.isMusicMuted()) MoleAudio.startMusic();
      refreshMetaUI();
    });
    $('btn-toggle-sfx').addEventListener('click', () => {
      MoleAudio.unlock();
      MoleAudio.setSfxMuted(!MoleAudio.isSfxMuted());
      if (!MoleAudio.isSfxMuted()) MoleAudio.playUiClick();
      refreshMetaUI();
    });

    // Profile modal
    $('btn-open-profile').addEventListener('click', () => {
      MoleAudio.playUiClick();
      $('input-player-name').value = save.playerName || 'Player';
      openModal(modalProfile);
    });
    $('btn-save-profile').addEventListener('click', () => {
      const val = $('input-player-name').value.trim().slice(0, 16);
      save.playerName = val || 'Player';
      MoleData.writeSave(save);
      MoleAudio.playUiClick();
      closeModal(modalProfile);
      refreshMetaUI();
    });

    // Welcome CTAs
    $('btn-play').addEventListener('click', () => {
      MoleAudio.unlock();
      MoleAudio.playUiClick();
      showScreen('difficulty');
    });
    $('btn-daily-cta').addEventListener('click', () => startGame(dailyChallenge.diff, true));
    $('btn-open-leaderboard').addEventListener('click', () => {
      MoleAudio.playUiClick();
      renderLeaderboard('all');
      openModal(modalLB);
    });
    $('btn-open-achievements').addEventListener('click', () => {
      MoleAudio.playUiClick();
      renderAchievements();
      openModal(modalAch);
    });
    $('btn-open-howto').addEventListener('click', () => {
      MoleAudio.playUiClick();
      openModal(modalHowTo);
    });

    // Difficulty screen
    $('btn-diff-back').addEventListener('click', () => {
      MoleAudio.playUiClick();
      showScreen('welcome');
    });
    document.querySelectorAll('[data-difficulty]').forEach((btn) => {
      btn.addEventListener('click', () => startGame(btn.dataset.difficulty, false));
    });
    $('btn-start-daily').addEventListener('click', () => startGame(dailyChallenge.diff, true));

    // Gameplay controls
    $('btn-pause').addEventListener('click', togglePause);
    $('btn-power-slow').addEventListener('click', () => activateSlowMo(false));
    $('btn-power-double').addEventListener('click', () => activateDoublePoints(false));

    // Pause modal
    $('btn-resume').addEventListener('click', togglePause);
    $('btn-pause-restart').addEventListener('click', () => startGame(state.modeKey, state.isDaily));
    $('btn-pause-quit').addEventListener('click', () => {
      state.running = false;
      state.paused = false;
      document.body.classList.remove('is-paused');
      clearAllTimers();
      hideAllMoles();
      closeModal(modalPause);
      MoleAudio.playUiClick();
      showScreen('welcome');
    });

    // Game Over modal
    $('btn-view-results').addEventListener('click', () => {
      MoleAudio.playUiClick();
      showResultsScreen();
    });
    $('btn-gameover-replay').addEventListener('click', () => startGame(state.modeKey, state.isDaily));

    // Results screen
    $('btn-play-again').addEventListener('click', () => startGame(state.modeKey, state.isDaily));
    $('btn-change-diff').addEventListener('click', () => {
      MoleAudio.playUiClick();
      showScreen('difficulty');
    });
    $('btn-share-whatsapp').addEventListener('click', shareWhatsApp);
    $('btn-challenge-friend').addEventListener('click', challengeFriend);
    $('btn-res-leaderboard').addEventListener('click', () => {
      MoleAudio.playUiClick();
      renderLeaderboard(state.isDaily ? 'daily' : state.modeKey);
      openModal(modalLB);
    });

    // Leaderboard tabs
    document.querySelectorAll('[data-lb-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        MoleAudio.playUiClick();
        renderLeaderboard(btn.dataset.lbTab);
      });
    });

    // Close modals via close buttons or backdrop click
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        MoleAudio.playUiClick();
        closeModal($(btn.dataset.close));
      });
    });
    [modalLB, modalAch, modalHowTo, modalProfile].forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m) closeModal(m);
      });
    });

    // Keyboard shortcuts: 1-9 whack, P/Esc pause, M mute music
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const key = e.key.toLowerCase();
      if (key === 'm') {
        MoleAudio.setMusicMuted(!MoleAudio.isMusicMuted());
        refreshMetaUI();
        return;
      }
      if ((key === 'p' || key === 'escape') && state.running) {
        togglePause();
        return;
      }
      if (state.running && !state.paused && key >= '1' && key <= '9') {
        whackHole(parseInt(key, 10) - 1);
      }
    });
  }

  // ---- Init ----
  function init() {
    $('welcome-mascot').innerHTML = MoleData.getMoleSVG('golden', 'wink');
    buildGrid();
    bindEvents();
    refreshMetaUI();
    showScreen('welcome');
  }

  init();
})();
