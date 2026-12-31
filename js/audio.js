/* =========================================================
   WHACK-A-MOLE ARCADE — Web Audio Synthesized Sound Engine
   Zero external audio files; instant, snappy, zero latency.
   ========================================================= */

const MoleAudio = (() => {
  let ctx = null;
  let musicGain = null;
  let sfxGain = null;
  let musicTimer = null;
  let musicStep = 0;

  function safeGet(k) {
    try { return localStorage.getItem(k); } catch { return null; }
  }
  function safeSet(k, v) {
    try { localStorage.setItem(k, v); } catch { /* ignore */ }
  }

  let musicMuted = safeGet('wam_music_muted') === '1';
  let sfxMuted = safeGet('wam_sfx_muted') === '1';
  let musicShouldPlay = false;

  // Cheerful C-major bouncy arcade melody (frequencies in Hz)
  const MELODY = [
    523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
    440.00, 0, 523.25, 659.25, 587.33, 0, 0, 392.00,
    523.25, 0, 659.25, 783.99, 880.00, 0, 783.99, 659.25,
    587.33, 659.25, 523.25, 0, 392.00, 0, 523.25, 0
  ];
  const BASS = [
    130.81, 0, 196.00, 0, 130.81, 0, 196.00, 0,
    110.00, 0, 164.81, 0, 146.83, 0, 196.00, 0,
    130.81, 0, 196.00, 0, 174.61, 0, 196.00, 0,
    146.83, 0, 196.00, 0, 130.81, 0, 130.81, 0
  ];

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain.gain.value = musicMuted ? 0 : 0.14;
      sfxGain.gain.value = sfxMuted ? 0 : 0.45;
      musicGain.connect(ctx.destination);
      sfxGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function setMusicMuted(val) {
    musicMuted = Boolean(val);
    safeSet('wam_music_muted', musicMuted ? '1' : '0');
    if (musicGain && ctx) {
      musicGain.gain.setTargetAtTime(musicMuted ? 0 : 0.14, ctx.currentTime, 0.04);
    }
  }

  function setSfxMuted(val) {
    sfxMuted = Boolean(val);
    safeSet('wam_sfx_muted', sfxMuted ? '1' : '0');
    if (sfxGain && ctx) {
      sfxGain.gain.setTargetAtTime(sfxMuted ? 0 : 0.45, ctx.currentTime, 0.03);
    }
  }

  function playTone(freq, duration, type = 'triangle', startOffset = 0, vol = 0.4, endFreq = null, target = 'sfx') {
    const c = ensureContext();
    if (!c) return;
    if (target === 'sfx' && sfxMuted) return;
    const out = target === 'music' ? musicGain : sfxGain;
    const now = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, vol = 0.25, cutoff = 1200) {
    const c = ensureContext();
    if (!c || sfxMuted) return;
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = c.createBufferSource();
    noise.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = c.createGain();
    const now = c.currentTime;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(filter);
    filter.connect(g);
    g.connect(sfxGain);
    noise.start(now);
    noise.stop(now + duration);
  }

  // ---- Specific Game Sound Effects ----
  function playPop() {
    playTone(210, 0.11, 'sine', 0, 0.26, 460);
  }

  function playHit(combo = 1) {
    const pitchBoost = Math.min(combo - 1, 8) * 32;
    // Woody mallet thump
    playTone(170 + pitchBoost * 0.4, 0.09, 'triangle', 0, 0.52, 72);
    // Satisfying arcade pop-bonk
    playTone(430 + pitchBoost, 0.11, 'sine', 0.015, 0.34, 680 + pitchBoost);
    playNoise(0.05, 0.16, 1800);
  }

  function playMiss() {
    playTone(145, 0.08, 'sine', 0, 0.18, 95);
  }

  function playGolden() {
    const notes = [587.33, 783.99, 987.77, 1318.51];
    notes.forEach((f, idx) => {
      playTone(f, 0.19, 'triangle', idx * 0.045, 0.36);
    });
    playTone(1567.98, 0.28, 'sine', 0.16, 0.22);
  }

  function playBomb() {
    playNoise(0.32, 0.5, 420);
    playTone(150, 0.32, 'sawtooth', 0, 0.38, 38);
    playTone(95, 0.28, 'square', 0.02, 0.2, 32);
  }

  function playPowerUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => playTone(f, 0.14, 'sine', i * 0.04, 0.3));
  }

  function playBonusFanfare() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((f, i) => {
      playTone(f, 0.28, 'triangle', i * 0.06, 0.32);
    });
  }

  function playTick() {
    playTone(880, 0.05, 'square', 0, 0.14);
  }

  function playGameOver() {
    const notes = [523.25, 493.88, 440.0, 392.0, 329.63];
    notes.forEach((f, i) => {
      playTone(f, i === notes.length - 1 ? 0.45 : 0.14, 'triangle', i * 0.1, 0.32);
    });
  }

  function playUiClick() {
    playTone(540, 0.055, 'sine', 0, 0.18, 690);
  }

  // ---- Background Music Loop ----
  function startMusic() {
    musicShouldPlay = true;
    ensureContext();
    if (musicTimer) return;
    musicTimer = setInterval(() => {
      if (!musicShouldPlay || musicMuted || !ctx || ctx.state !== 'running') return;
      const m = MELODY[musicStep % MELODY.length];
      const b = BASS[musicStep % BASS.length];
      if (m > 0) playTone(m, 0.13, 'triangle', 0, 0.22, null, 'music');
      if (b > 0) playTone(b, 0.16, 'sine', 0, 0.24, null, 'music');
      musicStep++;
    }, 175);
  }

  function stopMusic() {
    musicShouldPlay = false;
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function isMusicMuted() { return musicMuted; }
  function isSfxMuted() { return sfxMuted; }

  return {
    unlock,
    setMusicMuted,
    setSfxMuted,
    isMusicMuted,
    isSfxMuted,
    playPop,
    playHit,
    playMiss,
    playGolden,
    playBomb,
    playPowerUp,
    playBonusFanfare,
    playTick,
    playGameOver,
    playUiClick,
    startMusic,
    stopMusic
  };
})();
