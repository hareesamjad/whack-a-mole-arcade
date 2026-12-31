/* =========================================================
   WHACK-A-MOLE ARCADE — Data, SVG Art, Daily Challenge,
   Achievements & LocalStorage Persistence
   ========================================================= */

const MoleData = (() => {
  const DIFFICULTIES = {
    easy: {
      id: 'easy',
      label: 'Easy',
      duration: 30,
      bonusThreshold: 120,
      bonusExtraSeconds: 10,
      minStay: 980,
      maxStay: 1380,
      spawnGapMin: 560,
      spawnGapMax: 860,
      maxConcurrent: 2,
      bombChance: 0.1,
      goldenChance: 0.12,
      powerChance: 0.09,
      speedRamp: 0.0011
    },
    medium: {
      id: 'medium',
      label: 'Medium',
      duration: 30,
      bonusThreshold: 180,
      bonusExtraSeconds: 10,
      minStay: 660,
      maxStay: 980,
      spawnGapMin: 390,
      spawnGapMax: 650,
      maxConcurrent: 2,
      bombChance: 0.18,
      goldenChance: 0.13,
      powerChance: 0.09,
      speedRamp: 0.0014
    },
    hard: {
      id: 'hard',
      label: 'Hard',
      duration: 30,
      bonusThreshold: 240,
      bonusExtraSeconds: 10,
      minStay: 440,
      maxStay: 710,
      spawnGapMin: 270,
      spawnGapMax: 470,
      maxConcurrent: 3,
      bombChance: 0.24,
      goldenChance: 0.15,
      powerChance: 0.1,
      speedRamp: 0.0018
    }
  };

  // ---- Daily Challenge Generator (seeded by local YYYY-MM-DD) ----
  const DAILY_THEMES = [
    {
      name: 'Golden Rush',
      desc: 'Double the Golden Moles! Target: 200 pts',
      target: 200,
      diff: 'medium',
      mods: { goldenChance: 0.28, bombChance: 0.14 }
    },
    {
      name: 'No-Bomb Blitz',
      desc: 'Pure speed, zero bombs! Target: 220 pts',
      target: 220,
      diff: 'hard',
      mods: { bombChance: 0, goldenChance: 0.16, maxConcurrent: 3 }
    },
    {
      name: 'Combo Mania',
      desc: 'Chilled pace — aim for high streaks! Target: 170 pts',
      target: 170,
      diff: 'easy',
      mods: { bombChance: 0.08, powerChance: 0.16 }
    },
    {
      name: 'Turbo Meadow',
      desc: 'Fast moles & extra power-ups! Target: 210 pts',
      target: 210,
      diff: 'hard',
      mods: { bombChance: 0.18, powerChance: 0.18, goldenChance: 0.18 }
    }
  ];

  function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getDailyChallenge() {
    const key = getTodayKey();
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash * 31 + key.charCodeAt(i)) % 99991;
    }
    const theme = DAILY_THEMES[hash % DAILY_THEMES.length];
    return { dateKey: key, ...theme };
  }

  // ---- Achievements ----
  const ACHIEVEMENTS = [
    { id: 'first_whack', icon: '🔨', title: 'First Bonk', desc: 'Hit your very first mole.' },
    { id: 'score_100', icon: '💯', title: 'Century Club', desc: 'Score 100+ points in one game.' },
    { id: 'score_250', icon: '🚀', title: 'Arcade Star', desc: 'Score 250+ points in one game.' },
    { id: 'combo_5', icon: '🔥', title: 'On Fire', desc: 'Reach a 5-hit combo streak.' },
    { id: 'combo_10', icon: '⚡', title: 'Unstoppable', desc: 'Reach a 10-hit combo streak.' },
    { id: 'gold_digger', icon: '👑', title: 'Gold Digger', desc: 'Whack 3 Golden Moles in one round.' },
    { id: 'bomb_dodger', icon: '🛡️', title: 'Bomb Dodger', desc: 'Finish a round hitting 0 bombs (10+ hits).' },
    { id: 'bonus_hero', icon: '🎉', title: 'Bonus Hero', desc: 'Trigger the Bonus Frenzy Round.' },
    { id: 'sharpshooter', icon: '🎯', title: 'Sharpshooter', desc: 'Finish with 90%+ whack accuracy (10+ hits).' },
    { id: 'daily_champ', icon: '📅', title: 'Daily Champ', desc: 'Beat the Daily Challenge target score.' }
  ];

  // ---- Seeded Global Leaderboard ----
  const SEEDED_LEADERS = [
    { name: 'HammyKing', score: 420, mode: 'hard', date: 'Global #1' },
    { name: 'ZaraBonks', score: 370, mode: 'hard', date: 'Global #2' },
    { name: 'PixelNinja', score: 335, mode: 'medium', date: 'Global #3' },
    { name: 'AliThunder', score: 310, mode: 'daily', date: 'Global #4' },
    { name: 'SanaFlash', score: 285, mode: 'medium', date: 'Global #5' },
    { name: 'MomoTapper', score: 250, mode: 'daily', date: 'Global #6' },
    { name: 'BilalArcade', score: 230, mode: 'easy', date: 'Global #7' },
    { name: 'HinaTurbo', score: 210, mode: 'medium', date: 'Global #8' },
    { name: 'OmarReflex', score: 195, mode: 'easy', date: 'Global #9' },
    { name: 'KikiPop', score: 170, mode: 'easy', date: 'Global #10' }
  ];

  // ---- Handcrafted Cute Cartoon Mole SVG Builder ----
  // Expressions: 'happy' | 'wink' | 'surprised' | 'cool' | 'silly' | 'dizzy'
  const EXPRESSIONS = ['happy', 'wink', 'surprised', 'cool', 'silly'];

  function renderEyes(expr) {
    if (expr === 'dizzy') {
      return `
        <g stroke="#2B1D12" stroke-width="3.6" stroke-linecap="round">
          <line x1="34" y1="45" x2="44" y2="55"/><line x1="44" y1="45" x2="34" y2="55"/>
          <line x1="56" y1="45" x2="66" y2="55"/><line x1="66" y1="45" x2="56" y2="55"/>
        </g>
        <g fill="#FFE047" stroke="#92400E" stroke-width="1.5">
          <circle cx="28" cy="24" r="5"/>
          <circle cx="50" cy="14" r="4"/>
          <circle cx="72" cy="24" r="5"/>
        </g>`;
    }
    if (expr === 'wink') {
      return `
        <ellipse cx="39" cy="49" rx="5.5" ry="6.5" fill="#1F130B"/>
        <circle cx="41" cy="46.5" r="2.1" fill="#FFFFFF"/>
        <path d="M55 50 Q61 43 67 50" fill="none" stroke="#1F130B" stroke-width="3.8" stroke-linecap="round"/>`;
    }
    if (expr === 'surprised') {
      return `
        <circle cx="39" cy="48" r="7.5" fill="#FFFFFF" stroke="#1F130B" stroke-width="2.5"/>
        <circle cx="39" cy="48" r="3.4" fill="#1F130B"/>
        <circle cx="61" cy="48" r="7.5" fill="#FFFFFF" stroke="#1F130B" stroke-width="2.5"/>
        <circle cx="61" cy="48" r="3.4" fill="#1F130B"/>
        <path d="M32 38 Q39 34 45 38" fill="none" stroke="#3B2314" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M55 38 Q61 34 68 38" fill="none" stroke="#3B2314" stroke-width="2.5" stroke-linecap="round"/>`;
    }
    if (expr === 'cool') {
      return `
        <path d="M26 45 H74 L70 55 Q65 59 57 55 L52 48 H48 L43 55 Q35 59 30 55 Z" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/>
        <line x1="33" y1="47" x2="39" y2="53" stroke="#7DD3FC" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="56" y1="47" x2="62" y2="53" stroke="#7DD3FC" stroke-width="2.5" stroke-linecap="round"/>`;
    }
    if (expr === 'silly') {
      return `
        <ellipse cx="38" cy="48" rx="6" ry="6.5" fill="#1F130B"/>
        <circle cx="40" cy="46" r="2.2" fill="#FFFFFF"/>
        <ellipse cx="62" cy="50" rx="4.5" ry="5.5" fill="#1F130B"/>
        <circle cx="63.5" cy="48" r="1.8" fill="#FFFFFF"/>`;
    }
    // default 'happy'
    return `
      <ellipse cx="39" cy="49" rx="5.5" ry="6.5" fill="#1F130B"/>
      <circle cx="41" cy="46.5" r="2.2" fill="#FFFFFF"/>
      <ellipse cx="61" cy="49" rx="5.5" ry="6.5" fill="#1F130B"/>
      <circle cx="63" cy="46.5" r="2.2" fill="#FFFFFF"/>`;
  }

  function renderMouth(expr) {
    if (expr === 'surprised') {
      return `<ellipse cx="50" cy="72" rx="6.5" ry="7.5" fill="#6E1A1A" stroke="#2B1D12" stroke-width="2.5"/>`;
    }
    if (expr === 'silly') {
      return `
        <path d="M40 69 Q50 75 60 69" fill="none" stroke="#2B1D12" stroke-width="3" stroke-linecap="round"/>
        <path d="M46 71 Q50 83 56 71 Z" fill="#FB7185" stroke="#9F1239" stroke-width="2"/>`;
    }
    if (expr === 'dizzy') {
      return `<path d="M40 72 Q45 68 50 72 Q55 76 60 72" fill="none" stroke="#2B1D12" stroke-width="3" stroke-linecap="round"/>`;
    }
    return `
      <path d="M39 69 Q50 76 61 69" fill="none" stroke="#2B1D12" stroke-width="3" stroke-linecap="round"/>
      <rect x="44" y="70" width="5.5" height="6.5" rx="1.5" fill="#FFFFFF" stroke="#2B1D12" stroke-width="1.6"/>
      <rect x="50.5" y="70" width="5.5" height="6.5" rx="1.5" fill="#FFFFFF" stroke="#2B1D12" stroke-width="1.6"/>`;
  }

  function getMoleSVG(kind = 'normal', expr = 'happy') {
    if (kind === 'bomb') {
      return `
        <svg viewBox="0 0 100 104" aria-hidden="true">
          <!-- Sparking Fuse -->
          <path d="M52 24 C56 12, 68 10, 74 14" fill="none" stroke="#78350F" stroke-width="5" stroke-linecap="round"/>
          <circle cx="76" cy="14" r="9" fill="#FDE047" opacity="0.85"/>
          <path d="M76 3 L79 11 L87 12 L80 17 L82 25 L76 20 L69 25 L71 17 L64 12 L73 11 Z" fill="#F97316"/>
          <!-- Bomb Body -->
          <rect x="40" y="21" width="20" height="10" rx="4" fill="#475569" stroke="#0F172A" stroke-width="3"/>
          <circle cx="50" cy="61" r="34" fill="#27272A" stroke="#09090B" stroke-width="4"/>
          <path d="M29 44 Q38 33 50 33" fill="none" stroke="#71717A" stroke-width="5" stroke-linecap="round" opacity="0.65"/>
          <!-- Angry Brows & Eyes -->
          <line x1="30" y1="48" x2="45" y2="54" stroke="#EF4444" stroke-width="4" stroke-linecap="round"/>
          <line x1="70" y1="48" x2="55" y2="54" stroke="#EF4444" stroke-width="4" stroke-linecap="round"/>
          <circle cx="38" cy="59" r="5" fill="#FEF08A"/>
          <circle cx="62" cy="59" r="5" fill="#FEF08A"/>
          <circle cx="39" cy="59" r="2.2" fill="#0F172A"/>
          <circle cx="61" cy="59" r="2.2" fill="#0F172A"/>
          <!-- Grumpy Warning Badge -->
          <text x="50" y="82" text-anchor="middle" fill="#EF4444" font-family="sans-serif" font-weight="900" font-size="16">−20</text>
        </svg>`;
    }

    const isGolden = kind === 'golden';
    const furMain = isGolden ? '#FACC15' : '#9C6239';
    const furDark = isGolden ? '#CA8A04' : '#5E361B';
    const snout = isGolden ? '#FEF08A' : '#E8B892';
    const nose = isGolden ? '#EA580C' : '#E86A8C';
    const cheek = isGolden ? '#FB923C' : '#F48FB1';

    const crown = isGolden
      ? `<g>
          <path d="M30 27 L33 10 L43 20 L50 7 L57 20 L67 10 L70 27 Z" fill="#FFE047" stroke="#92400E" stroke-width="3" stroke-linejoin="round"/>
          <circle cx="50" cy="21" r="3" fill="#EF4444"/>
          <circle cx="39" cy="22" r="2.3" fill="#0EA5E9"/>
          <circle cx="61" cy="22" r="2.3" fill="#22C55E"/>
        </g>`
      : `<path d="M44 25 Q47 16 50 23 Q55 15 58 25" fill="none" stroke="${furDark}" stroke-width="3.5" stroke-linecap="round"/>`;

    const badge = kind === 'slow'
      ? `<g transform="translate(50, 20)"><circle r="15" fill="#0284C7" stroke="#FFFFFF" stroke-width="3"/><text y="6" text-anchor="middle" font-size="16">❄️</text></g>`
      : kind === 'double'
      ? `<g transform="translate(50, 20)"><circle r="15" fill="#EA580C" stroke="#FEF08A" stroke-width="3"/><text y="5" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-weight="900" font-size="13">2X</text></g>`
      : '';

    return `
      <svg viewBox="0 0 100 104" aria-hidden="true">
        <!-- Ears -->
        <circle cx="23" cy="36" r="10" fill="${furMain}" stroke="${furDark}" stroke-width="3.5"/>
        <circle cx="23" cy="36" r="5" fill="#F9A8D4" opacity="0.7"/>
        <circle cx="77" cy="36" r="10" fill="${furMain}" stroke="${furDark}" stroke-width="3.5"/>
        <circle cx="77" cy="36" r="5" fill="#F9A8D4" opacity="0.7"/>
        <!-- Body Dome -->
        <path d="M16 100 C16 42, 24 22, 50 22 C76 22, 84 42, 84 100 Z" fill="${furMain}" stroke="${furDark}" stroke-width="4"/>
        <!-- Forehead sheen -->
        <ellipse cx="41" cy="33" rx="14" ry="7" fill="#FFFFFF" opacity="${isGolden ? '0.52' : '0.16'}"/>
        <!-- Belly / Snout Patch -->
        <ellipse cx="50" cy="68" rx="22" ry="17" fill="${snout}"/>
        <!-- Rosy Cheeks -->
        <ellipse cx="29" cy="60" rx="6.5" ry="4" fill="${cheek}" opacity="0.75"/>
        <ellipse cx="71" cy="60" rx="6.5" ry="4" fill="${cheek}" opacity="0.75"/>
        <!-- Eyes -->
        ${renderEyes(expr)}
        <!-- Nose -->
        <ellipse cx="50" cy="59" rx="7.5" ry="5.5" fill="${nose}" stroke="${furDark}" stroke-width="2"/>
        <ellipse cx="47.5" cy="57.2" rx="2.3" ry="1.3" fill="#FFFFFF" opacity="0.8"/>
        <!-- Whiskers -->
        <g stroke="${furDark}" stroke-width="2" stroke-linecap="round" opacity="0.7">
          <line x1="20" y1="62" x2="31" y2="63"/>
          <line x1="21" y1="68" x2="31" y2="67"/>
          <line x1="80" y1="62" x2="69" y2="63"/>
          <line x1="79" y1="68" x2="69" y2="67"/>
        </g>
        <!-- Mouth -->
        ${renderMouth(expr)}
        <!-- Cute Paws -->
        <ellipse cx="28" cy="91" rx="10" ry="7" fill="${furMain}" stroke="${furDark}" stroke-width="3"/>
        <ellipse cx="72" cy="91" rx="10" ry="7" fill="${furMain}" stroke="${furDark}" stroke-width="3"/>
        ${badge || crown}
      </svg>`;
  }

  // Front grass & dirt rim that overlays bottom of popping moles
  const HOLE_FRONT_SVG = `
    <svg viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2 12 C28 32, 92 32, 118 12 L118 28 C90 42, 30 42, 2 28 Z" fill="#6E411E" stroke="#3D210D" stroke-width="2.5"/>
      <path d="M4 22 C30 37, 90 37, 116 22" fill="none" stroke="#8C582B" stroke-width="3" opacity="0.7"/>
      <path d="M12 24 L16 12 L22 25 M42 29 L46 18 L52 30 M78 28 L83 16 L88 28 M102 22 L106 11 L110 23" fill="#48C957" stroke="#1E7B2E" stroke-width="2" stroke-linejoin="round"/>
    </svg>`;

  // ---- LocalStorage Helpers ----
  const STORE_KEY = 'wam_arcade_save_v1';

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          playerName: parsed.playerName || 'Player',
          best: { easy: 0, medium: 0, hard: 0, daily: 0, ...(parsed.best || {}) },
          achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
          history: Array.isArray(parsed.history) ? parsed.history : [],
          dailyStreak: Number(parsed.dailyStreak) || 0,
          lastDailyWin: parsed.lastDailyWin || ''
        };
      }
    } catch { /* fallback below */ }
    return {
      playerName: 'Player',
      best: { easy: 0, medium: 0, hard: 0, daily: 0 },
      achievements: [],
      history: [],
      dailyStreak: 0,
      lastDailyWin: ''
    };
  }

  function writeSave(save) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(save));
    } catch { /* ignore quota errors */ }
  }

  function getOverallBest(save) {
    return Math.max(save.best.easy || 0, save.best.medium || 0, save.best.hard || 0, save.best.daily || 0);
  }

  function getLeaderboard(save, filter = 'all') {
    const mine = (save.history || []).map((entry) => ({
      name: save.playerName || 'Player',
      score: entry.score,
      mode: entry.mode,
      date: entry.date,
      isMe: true
    }));
    const combined = [...SEEDED_LEADERS, ...mine]
      .filter((e) => filter === 'all' || e.mode === filter)
      .sort((a, b) => b.score - a.score)
      .slice(0, 14);
    return combined;
  }

  return {
    DIFFICULTIES,
    ACHIEVEMENTS,
    EXPRESSIONS,
    HOLE_FRONT_SVG,
    getTodayKey,
    getDailyChallenge,
    getMoleSVG,
    loadSave,
    writeSave,
    getOverallBest,
    getLeaderboard
  };
})();
