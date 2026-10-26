/* =========================================================
   PAC-MAN NEÓN — juego completo
   Canvas 2D + laberintos procedurales + audio Web Audio.
   70 niveles, 5 modos, Pac-Man futurista y fantasmas neón.
   ========================================================= */
'use strict';

(function () {
  /* ---------------------------------------------------------
     Constantes y utilidades
     --------------------------------------------------------- */
  const COLS = 21;
  const ROWS = 23;
  const TILE = 32;
  const W = COLS * TILE;
  const H = ROWS * TILE;
  const LEVEL_COUNT = 70;
  const SAVE_KEY = 'pacmanNeon.save';
  const MUTE_KEY = 'pacmanNeon.muted';

  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad2 = (n) => String(n).padStart(2, '0');
  const keyOf = (x, y) => x + ',' + y;

  const DIRS = {
    up: { x: 0, y: -1, name: 'up' },
    down: { x: 0, y: 1, name: 'down' },
    left: { x: -1, y: 0, name: 'left' },
    right: { x: 1, y: 0, name: 'right' },
  };
  const DIR_LIST = [DIRS.up, DIRS.right, DIRS.down, DIRS.left];

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a += 0x6d2b79f5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rand) {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function hexA(hex, alpha) {
    const h = String(hex).replace('#', '');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  /* ---------------------------------------------------------
     Temas y nombres de niveles
     --------------------------------------------------------- */
  const THEMES = [
    { zone: 'Aurora Cian', wall: '#36f4ff', wall2: '#0a6e94', bg1: '#020915', bg2: '#062338', pellet: '#c5fbff', accent: '#36f4ff', ghost: ['#ff4d7d', '#ff9fe5', '#4dd2ff', '#ffc24d', '#7dff9b', '#b58cff', '#ff7a4d'] },
    { zone: 'Núcleo Solar', wall: '#ffc83d', wall2: '#a45f05', bg1: '#120a02', bg2: '#2a1704', pellet: '#fff1b0', accent: '#ffb000', ghost: ['#ff5a3c', '#ff9f43', '#ffe066', '#ff7bd5', '#5eeaff', '#a0ff7d', '#ff6b9d'] },
    { zone: 'Cinturón Violeta', wall: '#c06bff', wall2: '#5d1f9e', bg1: '#0b0417', bg2: '#220b3d', pellet: '#efd4ff', accent: '#b45cff', ghost: ['#ff4d7d', '#ff9fe5', '#53d7ff', '#ffd166', '#9dff82', '#c18bff', '#ff8a5c'] },
    { zone: 'Reactor Esmeralda', wall: '#4dffb8', wall2: '#0b7a52', bg1: '#02110c', bg2: '#062b20', pellet: '#c6ffe8', accent: '#39ffb0', ghost: ['#ff5f6d', '#ffc371', '#4de1ff', '#ffe066', '#8dff9e', '#c08bff', '#ff9a4d'] },
    { zone: 'Zona Magenta', wall: '#ff5ad9', wall2: '#8c146e', bg1: '#120310', bg2: '#300a2b', pellet: '#ffd6f6', accent: '#ff4fd0', ghost: ['#ff4d6d', '#ffb3c7', '#57d9ff', '#ffe066', '#8dffb0', '#bf8cff', '#ff9c4d'] },
    { zone: 'Anillo Índigo', wall: '#7b8dff', wall2: '#263aa8', bg1: '#040617', bg2: '#0a1440', pellet: '#d7dcff', accent: '#6f84ff', ghost: ['#ff5c8a', '#ffa7e2', '#54c8ff', '#ffd166', '#91ffb2', '#ae8bff', '#ff9a5c'] },
    { zone: 'Nebulosa Coral', wall: '#ff7a66', wall2: '#9e2c24', bg1: '#120504', bg2: '#30100c', pellet: '#ffd8cf', accent: '#ff6e5a', ghost: ['#ff4d6d', '#ffb36b', '#5ad6ff', '#ffe066', '#92ffb0', '#c08bff', '#ff8ad4'] },
    { zone: 'Circuito Oro', wall: '#ffe066', wall2: '#9c7600', bg1: '#0e0b02', bg2: '#2a2104', pellet: '#fff8c9', accent: '#ffdf4d', ghost: ['#ff5a3c', '#ffc371', '#6ee7ff', '#ffe066', '#9dff82', '#c18bff', '#ff7bd5'] },
    { zone: 'Halo Lunar', wall: '#d7e6ff', wall2: '#4b648c', bg1: '#050811', bg2: '#14203a', pellet: '#ffffff', accent: '#b9d5ff', ghost: ['#ff7a9c', '#ffb8d9', '#6fdcff', '#ffe08a', '#a8ffc0', '#c3a7ff', '#ffab7a'] },
    { zone: 'Vórtice Turquesa', wall: '#2fffd0', wall2: '#087a68', bg1: '#02110f', bg2: '#062a26', pellet: '#c7fff4', accent: '#1fffd0', ghost: ['#ff5c7a', '#ffb0c4', '#59d8ff', '#ffe066', '#8dff9e', '#b58cff', '#ff9c5c'] },
  ];
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  const themeFor = (level) => THEMES[Math.floor((level - 1) / 7) % THEMES.length];
  const levelName = (level) =>
    themeFor(level).zone + ' · ' + ROMAN[(level - 1) % 7];

  /* ---------------------------------------------------------
     Modos de juego
     --------------------------------------------------------- */
  const MODES = {
    clasico: {
      name: 'Clásico', icon: '🕹️', lives: 3, ghosts: 4, speed: 1, power: 8.5,
      time: 0, desc: 'La experiencia arcade original: 3 vidas, 4 fantasmas y píldoras de energía.',
    },
    contrarreloj: {
      name: 'Contrarreloj', icon: '⏱️', lives: 1, ghosts: 4, speed: 0.95, power: 6.5,
      time: 82, desc: '80 segundos por laberinto. Cada píldora suma tiempo. Un solo error.',
    },
    supervivencia: {
      name: 'Supervivencia', icon: '💀', lives: 1, ghosts: 4, speed: 1.02, power: 7.5,
      time: 0, ramp: true, desc: 'Una vida y fantasmas que aceleran sin piedad. Aguanta el mayor tiempo posible.',
    },
    caceria: {
      name: 'Cacería', icon: '🎯', lives: 2, ghosts: 5, speed: 1.05, power: 12,
      time: 0, hunt: true, respawn: 0.9,
      desc: 'Píldoras eternas, combos enormes y fantasmas que vuelven por venganza.',
    },
    caos: {
      name: 'Caos', icon: '☄️', lives: 2, ghosts: 6, speed: 1.12, power: 9.5,
      time: 0, scoreMul: 1.3,
      desc: 'Seis fantasmas, laberintos sobrecargados y puntaje ×1.3. Solo para expertos.',
    },
  };
  const MODE_ORDER = ['clasico', 'contrarreloj', 'supervivencia', 'caceria', 'caos'];

  /* ---------------------------------------------------------
     Guardado
     --------------------------------------------------------- */
  function defaultSave() {
    return {
      best: 0,
      cleared: new Array(LEVEL_COUNT).fill(false),
      bestModes: {},
      lastMode: 'clasico',
      lastLevel: 1,
      wins: 0,
      totalPellets: 0,
    };
  }

  function loadSave() {
    const base = defaultSave();
    let data = null;
    try {
      data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    } catch (e) {
      data = null;
    }
    if (!data || typeof data !== 'object') return base;

    base.best = Math.max(0, Math.floor(Number(data.best) || 0));
    if (Array.isArray(data.cleared)) {
      for (let i = 0; i < LEVEL_COUNT; i += 1) base.cleared[i] = !!data.cleared[i];
    }
    if (data.bestModes && typeof data.bestModes === 'object') {
      MODE_ORDER.forEach((id) => {
        const n = Math.floor(Number(data.bestModes[id]) || 0);
        if (n > 0) base.bestModes[id] = n;
      });
    }
    if (MODES[data.lastMode]) base.lastMode = data.lastMode;
    base.lastLevel = clamp(Math.floor(Number(data.lastLevel) || 1), 1, LEVEL_COUNT);
    base.wins = Math.max(0, Math.floor(Number(data.wins) || 0));
    base.totalPellets = Math.max(0, Math.floor(Number(data.totalPellets) || 0));
    return base;
  }

  const save = loadSave();
  const state = {
    phase: 'menu',
    mode: save.lastMode,
    level: save.lastLevel,
    score: 0,
    best: save.best,
    lives: MODES[save.lastMode].lives,
    power: 0,
    fearCombo: 0,
    pelletsLeft: 0,
    totalPellets: 0,
    eaten: 0,
    runPellets: 0,
    clock: 0,
    elapsed: 0,
    runTime: 0,
    timeLeft: 0,
    ghostPhase: 'scatter',
    ghostTimer: 5.5,
    nextLife: 12000,
    readyTimer: 0,
    deathTimer: 0,
    deathReason: '',
    shake: 0,
    flash: 0,
    flashColor: '255,255,255',
    warningPlayed: false,
    fruitSpawned: 0,
    survivalGhosts: 0,
    hudAccum: 0,
    lastFrame: 0,
    levelBonus: 0,
  };

  const audio = window.PacAudio;

  /* ---------------------------------------------------------
     Estado del nivel y entidades
     --------------------------------------------------------- */
  let currentLevel = null;
  let maze = null;
  let pellets = new Map();
  let player = null;
  let ghosts = [];
  let mazeCache = null;
  let fruit = null;
  let particles = [];
  let popups = [];

  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) {
      /* sin almacenamiento */
    }
  }

  function isHouseTile(x, y) {
    return x >= 8 && x <= 12 && y >= 10 && y <= 14;
  }

  function flood(grid, sx, sy) {
    const seen = new Set();
    const queue = [[sx, sy]];
    seen.add(keyOf(sx, sy));
    while (queue.length) {
      const [x, y] = queue.shift();
      for (let i = 0; i < DIR_LIST.length; i += 1) {
        const d = DIR_LIST[i];
        const nx = x + d.x;
        const ny = y + d.y;
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
        if (grid[ny][nx] !== 0) continue;
        const k = keyOf(nx, ny);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push([nx, ny]);
      }
    }
    return seen;
  }

  function levelConfig(level, mode) {
    const t = (level - 1) / (LEVEL_COUNT - 1);
    const ghosts = Math.min(7, mode.ghosts + Math.floor((level - 1) / 28));
    return {
      ghosts,
      ghostSpeed: 4.5 * (mode.speed || 1) * (0.95 + t * 0.3),
      playerSpeed: 6.15 + t * 0.35,
      power: Math.max(4.2, mode.power * (1 - t * 0.3)),
      time: mode.time ? Math.max(62, mode.time - Math.floor((level - 1) / 12) * 3) : 0,
      scoreMul: mode.scoreMul || 1,
      hunt: !!mode.hunt,
      ramp: !!mode.ramp,
      respawn: mode.respawn || 2.2,
    };
  }

  /* ---------------------------------------------------------
     Generador de laberintos (70 mazas distintas y conectadas)
     --------------------------------------------------------- */
  function generateGrid(level, rand) {
    const grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(1));
    const half = [];
    for (let y = 1; y < ROWS - 1; y += 2) {
      for (let x = 1; x <= 9; x += 2) half.push({ x, y });
    }

    /* Laberinto perfecto en la mitad izquierda. */
    const visited = new Set();
    const start = half[Math.floor(rand() * half.length)];
    const stack = [start];
    visited.add(keyOf(start.x, start.y));
    grid[start.y][start.x] = 0;
    const steps = [[0, -2], [2, 0], [0, 2], [-2, 0]];

    while (stack.length) {
      const cur = stack[stack.length - 1];
      const options = [];
      for (let i = 0; i < steps.length; i += 1) {
        const dx = steps[i][0];
        const dy = steps[i][1];
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx >= 1 && nx <= 9 && ny >= 1 && ny < ROWS - 1 && !visited.has(keyOf(nx, ny))) {
          options.push({ nx, ny, dx, dy });
        }
      }
      if (!options.length) {
        stack.pop();
        continue;
      }
      const pick = options[Math.floor(rand() * options.length)];
      grid[cur.y + pick.dy / 2][cur.x + pick.dx / 2] = 0;
      grid[pick.ny][pick.nx] = 0;
      visited.add(keyOf(pick.nx, pick.ny));
      stack.push({ x: pick.nx, y: pick.ny });
    }

    /* Quitar callejones sin salida para que el laberinto tenga bucles. */
    const braidPasses = 2 + (level % 4);
    for (let pass = 0; pass < braidPasses; pass += 1) {
      for (let i = 0; i < half.length; i += 1) {
        const c = half[i];
        let exits = 0;
        const options = [];
        for (let d = 0; d < 4; d += 1) {
          const dx = steps[d][0];
          const dy = steps[d][1];
          const nx = c.x + dx;
          const ny = c.y + dy;
          if (nx < 1 || nx > 9 || ny < 1 || ny >= ROWS - 1) continue;
          if (grid[c.y + dy / 2][c.x + dx / 2] === 0) exits += 1;
          if (grid[ny][nx] === 0) options.push({ dx, dy });
        }
        if (exits <= 1 && options.length) {
          const p = options[Math.floor(rand() * options.length)];
          grid[c.y + p.dy / 2][c.x + p.dx / 2] = 0;
        }
      }
    }

    /* Bucles extra: más rutas de escape en niveles avanzados. */
    const extra = 5 + (level % 7);
    for (let i = 0; i < extra; i += 1) {
      const c = half[Math.floor(rand() * half.length)];
      const pick = steps[Math.floor(rand() * 4)];
      const nx = c.x + pick[0];
      const ny = c.y + pick[1];
      if (nx < 1 || nx > 9 || ny < 1 || ny >= ROWS - 1) continue;
      if (grid[ny][nx] === 0) grid[c.y + pick[1] / 2][c.x + pick[0] / 2] = 0;
    }

    /* Simetría especular estilo arcade. */
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x <= 9; x += 1) {
        grid[y][COLS - 1 - x] = grid[y][x];
      }
    }

    /* Pasos centrales entre las dos mitades. */
    const openRows = [];
    for (let y = 1; y < ROWS - 1; y += 1) {
      if (grid[y][9] === 0) openRows.push(y);
    }
    shuffle(openRows, rand);
    const crossings = Math.min(openRows.length, 2 + (level % 3));
    for (let i = 0; i < crossings; i += 1) grid[openRows[i]][10] = 0;
    if (crossings < 2) {
      for (let i = 0; i < 2; i += 1) {
        const y = 2 + Math.floor(rand() * (ROWS - 4));
        for (let x = 8; x <= 12; x += 1) grid[y][x] = 0;
      }
    }

    /* Base de fantasmas, corredor de salida y plataforma de Pac-Man. */
    for (let y = 10; y <= 14; y += 1) {
      for (let x = 8; x <= 12; x += 1) grid[y][x] = 0;
    }
    for (let y = 14; y <= 20; y += 1) grid[y][10] = 0;
    for (let x = 8; x <= 12; x += 1) grid[20][x] = 0;

    return grid;
  }

  function nearestReachable(reachable, tx, ty, used) {
    let best = null;
    let bestD = Infinity;
    reachable.forEach((k) => {
      if (used.has(k)) return;
      const parts = k.split(',');
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      const d = (x - tx) * (x - tx) + (y - ty) * (y - ty);
      if (d < bestD) {
        bestD = d;
        best = { x, y };
      }
    });
    return best;
  }

  function buildLevel(level) {
    const theme = themeFor(level);
    const cfg = levelConfig(level, MODES[state.mode]);
    const rand = mulberry32((0x9e3779b9 ^ (level * 2654435761)) >>> 0);
    const grid = generateGrid(level, rand);
    const spawn = { x: 10, y: 20 };
    const reachable = flood(grid, spawn.x, spawn.y);

    /* Cuatro píldoras de energía cerca de las esquinas, con variación. */
    const targets = [
      { x: 1, y: 1 + ((level * 3) % 9) },
      { x: COLS - 2, y: 1 + ((level * 5) % 9) },
      { x: 1, y: ROWS - 2 - ((level * 2) % 9) },
      { x: COLS - 2, y: ROWS - 2 - ((level * 7) % 9) },
    ];
    const used = new Set();
    const powerCells = [];
    targets.forEach((target) => {
      const cell = nearestReachable(reachable, target.x, target.y, used);
      if (cell) {
        used.add(keyOf(cell.x, cell.y));
        powerCells.push(cell);
      }
    });

    const powerSet = new Set(powerCells.map((c) => keyOf(c.x, c.y)));
    const levelPellets = new Map();
    reachable.forEach((k) => {
      const parts = k.split(',');
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      if (x < 1 || x > COLS - 2 || y < 1 || y > ROWS - 2) return;
      if (isHouseTile(x, y)) return;
      if (x === spawn.x && y === spawn.y) return;
      levelPellets.set(k, powerSet.has(k) ? 'power' : 'pellet');
    });

    return {
      level,
      theme,
      config: cfg,
      grid,
      pellets: levelPellets,
      powerCells,
      spawn,
      reachable: reachable.size,
      totalPellets: levelPellets.size,
      name: levelName(level),
    };
  }

  /* ---------------------------------------------------------
     Referencias del DOM y lienzo
     --------------------------------------------------------- */
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  let DPR = 1;

  function setupCanvas() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.aspectRatio = W + ' / ' + H;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  setupCanvas();
  window.addEventListener('resize', () => {
    const next = Math.min(2, window.devicePixelRatio || 1);
    if (Math.abs(next - DPR) > 0.01) setupCanvas();
  });

  const ui = {
    hudScore: $('hudScore'),
    hudBest: $('hudBest'),
    hudLevel: $('hudLevel'),
    hudLives: $('hudLives'),
    hudMode: $('hudMode'),
    hudTimerBox: $('hudTimerBox'),
    hudTimerLabel: $('hudTimerLabel'),
    hudTimer: $('hudTimer'),
    hudPellets: $('hudPellets'),
    comboBadge: $('comboBadge'),
    comboValue: $('comboValue'),
    powerBar: $('powerBar'),
    powerFill: $('powerFill'),
    countdown: $('countdown'),
    toast: $('toast'),
    startLevelNum: $('startLevelNum'),
    startLevelName: $('startLevelName'),
    startRecords: $('startRecords'),
    modeGrid: $('modeGrid'),
    modeDesc: $('modeDesc'),
    levelGrid: $('levelGrid'),
    levelsNote: $('levelsNote'),
    btnPause: $('btnPause'),
    pauseInfo: $('pauseInfo'),
    clearKicker: $('clearKicker'),
    clearTitle: $('clearTitle'),
    clearText: $('clearText'),
    clearStats: $('clearStats'),
    overKicker: $('overKicker'),
    overTitle: $('overTitle'),
    overText: $('overText'),
    overStats: $('overStats'),
  };

  const screenIds = ['screenStart', 'screenLevels', 'screenPause', 'screenClear', 'screenOver'];
  const screens = {};
  screenIds.forEach((id) => {
    screens[id] = $(id);
  });

  function showScreen(id) {
    screenIds.forEach((key) => {
      screens[key].hidden = key !== id;
    });
  }
  function hideScreens() {
    screenIds.forEach((key) => {
      screens[key].hidden = true;
    });
  }

  /* ---------------------------------------------------------
     Cache visual del laberinto
     --------------------------------------------------------- */
  function buildMazeCache(data) {
    const cache = document.createElement('canvas');
    cache.width = W;
    cache.height = H;
    const g = cache.getContext('2d');
    const t = data.theme;
    const grid = data.grid;

    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, t.bg1);
    bg.addColorStop(0.5, t.bg2);
    bg.addColorStop(1, t.bg1);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    const halo = g.createRadialGradient(W / 2, H * 0.45, 24, W / 2, H * 0.45, W * 0.72);
    halo.addColorStop(0, hexA(t.wall, 0.1));
    halo.addColorStop(0.55, hexA(t.wall, 0.03));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, W, H);

    g.strokeStyle = hexA(t.wall, 0.045);
    g.lineWidth = 1;
    for (let x = 0; x <= COLS; x += 1) {
      g.beginPath();
      g.moveTo(x * TILE, 0);
      g.lineTo(x * TILE, H);
      g.stroke();
    }
    for (let y = 0; y <= ROWS; y += 1) {
      g.beginPath();
      g.moveTo(0, y * TILE);
      g.lineTo(W, y * TILE);
      g.stroke();
    }

    /* Bloques de pared con tinte neón. */
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (grid[y][x] !== 1) continue;
        g.fillStyle = hexA(t.wall2, 0.26);
        g.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
        g.fillStyle = hexA(t.wall, 0.055);
        g.fillRect(x * TILE + 4, y * TILE + 4, TILE - 8, 3);
      }
    }

    /* Bordes brillantes sólo donde la pared toca un pasillo. */
    const isWall = (x, y) => {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return true;
      return grid[y][x] === 1;
    };
    g.save();
    g.lineCap = 'round';
    g.lineWidth = 2.1;
    g.strokeStyle = t.wall;
    g.shadowColor = t.wall;
    g.shadowBlur = 8;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (grid[y][x] !== 1) continue;
        const px = x * TILE;
        const py = y * TILE;
        const i = 2;
        if (!isWall(x, y - 1)) {
          g.beginPath();
          g.moveTo(px + i, py + i);
          g.lineTo(px + TILE - i, py + i);
          g.stroke();
        }
        if (!isWall(x, y + 1)) {
          g.beginPath();
          g.moveTo(px + i, py + TILE - i);
          g.lineTo(px + TILE - i, py + TILE - i);
          g.stroke();
        }
        if (!isWall(x - 1, y)) {
          g.beginPath();
          g.moveTo(px + i, py + i);
          g.lineTo(px + i, py + TILE - i);
          g.stroke();
        }
        if (!isWall(x + 1, y)) {
          g.beginPath();
          g.moveTo(px + TILE - i, py + i);
          g.lineTo(px + TILE - i, py + TILE - i);
          g.stroke();
        }
      }
    }
    g.restore();

    g.strokeStyle = hexA(t.wall, 0.28);
    g.lineWidth = 2;
    g.shadowColor = t.wall;
    g.shadowBlur = 12;
    g.strokeRect(2, 2, W - 4, H - 4);
    g.shadowBlur = 0;

    /* Base de fantasmas estilo arcade futurista. */
    const hx = 8 * TILE;
    const hy = 10 * TILE;
    const hw = 5 * TILE;
    const hh = 5 * TILE;
    g.save();
    g.setLineDash([9, 7]);
    g.strokeStyle = hexA(t.accent, 0.4);
    g.lineWidth = 2;
    g.shadowColor = t.accent;
    g.shadowBlur = 10;
    g.strokeRect(hx + 8, hy + 8, hw - 16, hh - 16);
    g.restore();
    g.strokeStyle = hexA(t.accent, 0.95);
    g.lineWidth = 4;
    g.shadowColor = t.accent;
    g.shadowBlur = 12;
    g.beginPath();
    g.moveTo(hx + hw / 2 - TILE * 0.72, hy + hh - 6);
    g.lineTo(hx + hw / 2 + TILE * 0.72, hy + hh - 6);
    g.stroke();
    g.shadowBlur = 0;

    /* Plataforma de inicio. */
    const px = (data.spawn.x + 0.5) * TILE;
    const py = (data.spawn.y + 0.5) * TILE;
    g.strokeStyle = hexA('#ffe600', 0.55);
    g.lineWidth = 2;
    g.shadowColor = '#ffe600';
    g.shadowBlur = 10;
    g.beginPath();
    g.arc(px, py, TILE * 0.34, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(px - 7, py);
    g.lineTo(px + 7, py);
    g.moveTo(px, py - 7);
    g.lineTo(px, py + 7);
    g.stroke();
    g.shadowBlur = 0;

    return cache;
  }

  /* ---------------------------------------------------------
     Entidades
     --------------------------------------------------------- */
  function entityPos(e) {
    return {
      x: e.cx + 0.5 + e.dir.x * e.progress,
      y: e.cy + 0.5 + e.dir.y * e.progress,
    };
  }

  function canWalk(cx, cy, dir) {
    if (!dir) return false;
    const nx = cx + dir.x;
    const ny = cy + dir.y;
    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) return false;
    return maze[ny][nx] === 0;
  }

  function isOpposite(a, b) {
    return !!a && !!b && a.x === -b.x && a.y === -b.y;
  }

  function createGhosts() {
    const theme = currentLevel.theme;
    const spots = [
      { x: 10, y: 12 }, { x: 9, y: 11 }, { x: 11, y: 11 }, { x: 9, y: 13 },
      { x: 11, y: 13 }, { x: 10, y: 11 }, { x: 10, y: 13 },
    ];
    const names = ['Blinky', 'Pinky', 'Inky', 'Clyde', 'Nyx', 'Vex', 'Orbe'];
    const personalities = ['chaser', 'ambusher', 'flanker', 'wanderer', 'chaser', 'ambusher', 'wanderer'];
    const corners = [
      { x: COLS - 2, y: 1 }, { x: 1, y: 1 }, { x: COLS - 2, y: ROWS - 2 },
      { x: 1, y: ROWS - 2 }, { x: COLS - 2, y: 11 }, { x: 1, y: 11 }, { x: 10, y: 1 },
    ];
    const list = [];
    for (let i = 0; i < currentLevel.config.ghosts; i += 1) {
      const spot = spots[i % spots.length];
      list.push({
        id: i,
        name: names[i % names.length],
        color: theme.ghost[i % theme.ghost.length],
        personality: personalities[i % personalities.length],
        corner: corners[i % corners.length],
        cx: spot.x,
        cy: spot.y,
        dir: { ...DIRS.down },
        progress: 0,
        state: 'house',
        inside: true,
        release: i === 0 ? 0.4 : 1.6 + i * 1.5,
        respawn: 0,
        seed: (i + 1) * 1.73,
        frightBlink: 0,
      });
    }
    return list;
  }

  function prepareLevel(level) {
    currentLevel = buildLevel(level);
    maze = currentLevel.grid;
    pellets = new Map(currentLevel.pellets);
    state.level = level;
    state.totalPellets = pellets.size;
    state.pelletsLeft = pellets.size;
    state.eaten = 0;
    state.runPellets = 0;
    state.power = 0;
    state.fearCombo = 0;
    state.timeLeft = currentLevel.config.time;
    state.elapsed = 0;
    state.runTime = 0;
    state.ghostPhase = 'scatter';
    state.ghostTimer = 5.5;
    state.warningPlayed = false;
    state.fruitSpawned = 0;
    state.survivalGhosts = 0;
    state.deathReason = '';
    fruit = null;
    particles = [];
    popups = [];
    player = {
      cx: currentLevel.spawn.x,
      cy: currentLevel.spawn.y,
      dir: { ...DIRS.up },
      face: { ...DIRS.up },
      desired: null,
      progress: 0,
      speed: currentLevel.config.playerSpeed,
    };
    ghosts = createGhosts();
    mazeCache = buildMazeCache(currentLevel);
    return currentLevel;
  }

  function moveEntity(ent, dt, speed, choose, onTile) {
    let dist = speed * dt;
    let guard = 0;
    while (dist > 1e-6 && guard < 24) {
      guard += 1;
      if (ent.progress < 1e-6) {
        ent.progress = 0;
        if (!choose(ent)) break;
      }
      const remain = 1 - ent.progress;
      if (dist < remain) {
        ent.progress += dist;
        dist = 0;
      } else {
        dist -= remain;
        ent.cx += ent.dir.x;
        ent.cy += ent.dir.y;
        ent.progress = 0;
        if (onTile) onTile(ent);
        if (state.phase !== 'playing') break;
      }
    }
  }

  /* ---------------------------------------------------------
     Lógica de juego
     --------------------------------------------------------- */
  function hexRgb(hex) {
    const h = String(hex).replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ].join(',');
  }

  function addScore(points, tx, ty, color, label) {
    const amount = Math.round(points);
    state.score += amount;
    if (state.score > state.best) state.best = state.score;
    while (state.score >= state.nextLife) {
      state.lives = Math.min(6, state.lives + 1);
      state.nextLife += 20000;
      audio.extraLife();
      showToast('¡VIDA EXTRA!');
    }
    if (typeof tx === 'number' && typeof ty === 'number') {
      popups.push({
        x: (tx + 0.5) * TILE,
        y: (ty + 0.35) * TILE,
        text: label || '+' + amount,
        color: color || '#ffe600',
        life: 0.95,
        max: 0.95,
      });
    }
  }

  function burst(tx, ty, color, count, power) {
    const px = (tx + 0.5) * TILE;
    const py = (ty + 0.5) * TILE;
    const n = count || 10;
    for (let i = 0; i < n; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const sp = (power || 90) * (0.35 + Math.random() * 0.9);
      particles.push({
        x: px,
        y: py,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0.35 + Math.random() * 0.45,
        max: 0.8,
        size: 1.6 + Math.random() * 2.6,
        color,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
  }

  function updatePopups(dt) {
    for (let i = popups.length - 1; i >= 0; i -= 1) {
      const p = popups[i];
      p.life -= dt;
      p.y -= 26 * dt;
      if (p.life <= 0) popups.splice(i, 1);
    }
  }

  function triggerPower() {
    const power = currentLevel.config.power;
    state.power = power;
    state.fearCombo = 0;
    state.flash = 0.28;
    state.flashColor = hexRgb(currentLevel.theme.accent);
    state.shake = 0.22;
    audio.setPower(true);
    audio.power();
    showToast('¡PÍLDORA DE ENERGÍA!');
    ghosts.forEach((g) => {
      if (g.state === 'normal' && !g.inside) {
        if (g.progress > 0.0001) {
          g.cx += g.dir.x;
          g.cy += g.dir.y;
          g.progress = 1 - g.progress;
        }
        g.dir = { x: -g.dir.x, y: -g.dir.y };
      }
    });
  }

  function chooseFruitSpot() {
    const center = { x: 10, y: 17 };
    if (maze[center.y] && maze[center.y][center.x] === 0 && !isHouseTile(center.x, center.y)) {
      return center;
    }
    for (let y = 1; y < ROWS - 1; y += 1) {
      for (let x = 1; x < COLS - 1; x += 1) {
        if (maze[y][x] === 0 && !isHouseTile(x, y)) return { x, y };
      }
    }
    return center;
  }

  function spawnFruitIfNeeded() {
    if (fruit || state.fruitSpawned >= 2 || state.totalPellets <= 0) return;
    const ratio = state.eaten / state.totalPellets;
    const first = state.fruitSpawned === 0 && ratio >= 0.35;
    const second = state.fruitSpawned === 1 && ratio >= 0.72;
    if (!first && !second) return;
    const spot = chooseFruitSpot();
    fruit = {
      cx: spot.x,
      cy: spot.y,
      timer: 9.5,
      max: 9.5,
      value: 120 + state.level * 15,
    };
    state.fruitSpawned += 1;
    showToast('FRUTA DE ENERGÍA');
    audio.fruit();
  }

  function eatFruit() {
    if (!fruit) return;
    const value = Math.round(fruit.value * currentLevel.config.scoreMul);
    addScore(value, fruit.cx, fruit.cy, '#ff7bd5', '+' + value);
    if (currentLevel.config.time) {
      state.timeLeft = Math.min(150, state.timeLeft + 5);
    }
    burst(fruit.cx, fruit.cy, '#ff7bd5', 22, 140);
    audio.fruit();
    showToast('FRUTA +' + value + (currentLevel.config.time ? ' · +5s' : ''));
    fruit = null;
  }

  function updateFruit(dt) {
    if (!fruit) return;
    fruit.timer -= dt;
    if (fruit.timer <= 0) fruit = null;
  }

  function eatAt(tx, ty) {
    const k = keyOf(tx, ty);
    const type = pellets.get(k);
    if (type) {
      pellets.delete(k);
      state.pelletsLeft = Math.max(0, state.pelletsLeft - 1);
      state.eaten += 1;
      state.runPellets += 1;
      if (type === 'power') {
        addScore(50 * currentLevel.config.scoreMul, tx, ty, '#ffe600', '+50');
        if (currentLevel.config.time) {
          state.timeLeft = Math.min(150, state.timeLeft + 6);
        }
        triggerPower();
        burst(tx, ty, currentLevel.theme.accent, 18, 150);
      } else {
        addScore(10 * currentLevel.config.scoreMul);
        audio.waka();
        if (state.eaten % 4 === 0) burst(tx, ty, currentLevel.theme.pellet, 3, 45);
      }
      spawnFruitIfNeeded();
      if (state.pelletsLeft <= 0) {
        levelComplete();
        return;
      }
    }
    if (fruit && fruit.cx === tx && fruit.cy === ty) eatFruit();
  }

  function choosePlayer(ent) {
    const p = ent;
    if (p.desired && canWalk(p.cx, p.cy, p.desired)) {
      p.dir = { ...p.desired };
      p.face = p.dir;
    }
    if (!canWalk(p.cx, p.cy, p.dir)) return false;
    p.face = p.dir;
    return true;
  }

  function reversePlayerIfNeeded() {
    const p = player;
    if (p.desired && isOpposite(p.desired, p.dir) && p.progress > 0.0001) {
      p.cx += p.dir.x;
      p.cy += p.dir.y;
      p.progress = 1 - p.progress;
      p.dir = { ...p.desired };
      p.face = p.dir;
    }
  }

  function onPlayerTile(ent) {
    eatAt(ent.cx, ent.cy);
  }

  function canGhostWalk(g, dir) {
    const nx = g.cx + dir.x;
    const ny = g.cy + dir.y;
    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) return false;
    return maze[ny][nx] === 0;
  }

  function ghostTarget(g) {
    if (g.state === 'eaten') return { x: 10, y: 12 };
    if (g.inside) return { x: 10, y: 16 };
    if (state.ghostPhase === 'scatter') return g.corner;
    const px = player.cx;
    const py = player.cy;
    const face = player.face || player.dir;
    if (g.personality === 'ambusher') {
      return { x: px + face.x * 4, y: py + face.y * 4 };
    }
    if (g.personality === 'flanker') {
      const blinky = ghosts[0] || g;
      const ax = px + face.x * 2;
      const ay = py + face.y * 2;
      return { x: ax + (ax - blinky.cx), y: ay + (ay - blinky.cy) };
    }
    if (g.personality === 'wanderer') {
      const dx = px - g.cx;
      const dy = py - g.cy;
      if (dx * dx + dy * dy > 64) return { x: px, y: py };
      return g.corner;
    }
    if (g.id >= 4) {
      return {
        x: px + Math.round(Math.sin(state.clock * 0.8 + g.seed) * 5),
        y: py + Math.round(Math.cos(state.clock * 0.7 + g.seed) * 4),
      };
    }
    return { x: px, y: py };
  }

  function chooseGhost(ent) {
    const g = ent;
    const all = DIR_LIST.filter((d) => canGhostWalk(g, d));
    if (!all.length) {
      g.dir = { x: -g.dir.x, y: -g.dir.y };
      return false;
    }
    const forward = all.filter((d) => !isOpposite(d, g.dir));
    const pool = forward.length ? forward : all;

    if (state.power > 0 && g.state === 'normal' && !g.inside) {
      g.dir = { ...pool[Math.floor(Math.random() * pool.length)] };
      return true;
    }

    const target = ghostTarget(g);
    let best = pool[0];
    let bestD = Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      const d = pool[i];
      const nx = g.cx + d.x;
      const ny = g.cy + d.y;
      let dist = (nx - target.x) * (nx - target.x) + (ny - target.y) * (ny - target.y);
      dist += Math.random() * 0.4;
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    g.dir = { ...best };
    return true;
  }

  function onGhostTile(g) {
    if (g.state === 'eaten' && g.cx === 10 && g.cy === 12) {
      g.state = 'house';
      g.inside = true;
      g.progress = 0;
      g.dir = { ...DIRS.down };
      g.release = Math.max(0.6, currentLevel.config.respawn);
      return;
    }
    if (g.inside && !isHouseTile(g.cx, g.cy)) g.inside = false;
  }

  function ghostSpeed(g) {
    if (g.state === 'eaten') return 8.6;
    let speed = currentLevel.config.ghostSpeed;
    if (state.power > 0) speed = 2.55;
    else if (state.ghostPhase === 'scatter') speed *= 0.88;
    if (currentLevel.config.ramp) speed += Math.min(2.1, state.runTime * 0.016);
    if (currentLevel.config.hunt) speed *= 1.04;
    return speed;
  }

  function updateGhost(g, dt) {
    if (g.state === 'house') {
      g.release -= dt;
      if (g.release <= 0) {
        g.state = 'normal';
        g.progress = 0;
        g.dir = { ...DIRS.down };
        g.inside = true;
      }
      return;
    }
    moveEntity(g, dt, ghostSpeed(g), chooseGhost, onGhostTile);
  }

  function reverseGhost(g) {
    if (g.state !== 'normal' || g.inside) return;
    if (g.progress > 0.0001) {
      g.cx += g.dir.x;
      g.cy += g.dir.y;
      g.progress = 1 - g.progress;
    }
    g.dir = { x: -g.dir.x, y: -g.dir.y };
  }

  function updateGhostPhase(dt) {
    state.ghostTimer -= dt;
    if (state.ghostTimer > 0) return;
    state.ghostPhase = state.ghostPhase === 'scatter' ? 'chase' : 'scatter';
    state.ghostTimer = state.ghostPhase === 'chase' ? 18 + Math.random() * 5 : 5 + Math.random() * 2;
    ghosts.forEach(reverseGhost);
  }

  function eatGhost(g) {
    state.fearCombo += 1;
    const base = 200 * Math.pow(2, Math.min(4, state.fearCombo - 1));
    const value = Math.round(base * currentLevel.config.scoreMul);
    addScore(value, g.cx, g.cy, g.color, '+' + value);
    g.state = 'eaten';
    g.inside = false;
    g.progress = 0;
    g.dir = { ...DIRS.up };
    burst(g.cx, g.cy, g.color, 20, 150);
    state.flash = 0.18;
    state.flashColor = hexRgb(g.color);
    audio.eatGhost(state.fearCombo);
    showToast('¡FANTASMA COMIDO! +' + value);
  }

  function checkCollisions() {
    const pp = entityPos(player);
    for (let i = 0; i < ghosts.length; i += 1) {
      const g = ghosts[i];
      if (g.state === 'house' || g.state === 'eaten' || g.inside) continue;
      const gp = entityPos(g);
      const dx = gp.x - pp.x;
      const dy = gp.y - pp.y;
      if (dx * dx + dy * dy < 0.46 * 0.46) {
        if (state.power > 0) {
          eatGhost(g);
        } else {
          startDeath('fantasma');
          return;
        }
      }
    }
  }

  function addSurvivalGhost() {
    if (ghosts.length >= 7) return;
    const theme = currentLevel.theme;
    const template = ghosts[0];
    ghosts.push({
      id: ghosts.length,
      name: 'Refuerzo',
      color: theme.ghost[ghosts.length % theme.ghost.length],
      personality: 'chaser',
      corner: template ? template.corner : { x: 19, y: 1 },
      cx: 10,
      cy: 12,
      dir: { ...DIRS.down },
      progress: 0,
      state: 'house',
      inside: true,
      release: 0.8,
      respawn: 0,
      seed: Math.random() * 10,
      frightBlink: 0,
    });
    state.survivalGhosts += 1;
    showToast('¡REFUERZO FANTASMA!');
  }

  function startDeath(reason) {
    if (state.phase !== 'playing') return;
    state.phase = 'dying';
    state.deathTimer = 1.65;
    state.deathReason = reason || 'fantasma';
    state.lives -= 1;
    state.power = 0;
    state.fearCombo = 0;
    state.shake = 1;
    state.flash = 0.4;
    state.flashColor = '255,64,96';
    audio.setPower(false);
    audio.sirenStop();
    audio.death();
    updateHUD();
  }

  function respawnAfterDeath() {
    player = {
      cx: currentLevel.spawn.x,
      cy: currentLevel.spawn.y,
      dir: { ...DIRS.up },
      face: { ...DIRS.up },
      desired: null,
      progress: 0,
      speed: currentLevel.config.playerSpeed,
    };
    ghosts = createGhosts();
    state.power = 0;
    state.fearCombo = 0;
    state.ghostPhase = 'scatter';
    state.ghostTimer = 5.5;
    state.timeLeft = currentLevel.config.time;
    startReady(1.8);
    audio.ready();
    updateHUD();
  }

  function levelComplete() {
    if (state.phase !== 'playing') return;
    const timeBonus = currentLevel.config.time ? Math.ceil(state.timeLeft) * 10 : 0;
    const bonus = 500 + state.level * 25 + Math.max(0, state.lives) * 120 + timeBonus;
    state.score += bonus;
    state.levelBonus = bonus;
    if (state.score > state.best) state.best = state.score;
    save.cleared[state.level - 1] = true;
    save.best = Math.max(save.best, state.score);
    save.bestModes[state.mode] = Math.max(Number(save.bestModes[state.mode]) || 0, state.score);
    save.totalPellets += state.runPellets;
    save.wins += 1;
    save.lastLevel = clamp(state.level + 1, 1, LEVEL_COUNT);
    saveGame();
    audio.sirenStop();
    audio.setPower(false);
    state.phase = state.level >= LEVEL_COUNT ? 'victory' : 'levelclear';
    if (state.phase === 'victory') audio.victory();
    else audio.levelClear();
    updateHUD();
    renderLevelGrid();
    updateClearScreen(bonus, timeBonus);
    showScreen('screenClear');
    ui.btnPause.disabled = true;
  }

  function gameOver() {
    state.phase = 'over';
    audio.sirenStop();
    audio.setPower(false);
    save.best = Math.max(save.best, state.score);
    save.bestModes[state.mode] = Math.max(Number(save.bestModes[state.mode]) || 0, state.score);
    save.lastMode = state.mode;
    save.lastLevel = state.level;
    saveGame();
    audio.gameOver();
    updateHUD();
    updateOverScreen();
    showScreen('screenOver');
    ui.btnPause.disabled = true;
  }

  function startReady(seconds) {
    state.phase = 'ready';
    state.readyTimer = seconds;
    ui.countdown.hidden = false;
    updateCountdown();
  }

  function updateCountdown() {
    if (!ui.countdown) return;
    ui.countdown.hidden = false;
    if (state.readyTimer <= 0.55) {
      ui.countdown.textContent = '¡YA!';
      ui.countdown.classList.add('is-go');
    } else {
      ui.countdown.textContent = String(Math.max(1, Math.ceil(state.readyTimer - 0.55)));
      ui.countdown.classList.remove('is-go');
    }
  }

  function update(dt) {
    state.clock += dt;
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 3.2);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
    updateParticles(dt);
    updatePopups(dt);

    if (state.phase === 'menu') return;

    if (state.phase === 'ready') {
      state.readyTimer -= dt;
      updateCountdown();
      if (state.readyTimer <= 0) {
        state.phase = 'playing';
        ui.countdown.hidden = true;
        ui.countdown.classList.remove('is-go');
        audio.sirenStart();
      }
      return;
    }

    if (state.phase === 'dying') {
      state.deathTimer -= dt;
      if (state.deathTimer <= 0) {
        ui.countdown.hidden = true;
        if (state.lives <= 0) gameOver();
        else respawnAfterDeath();
      }
      return;
    }

    if (state.phase !== 'playing') return;

    state.elapsed += dt;
    state.runTime += dt;

    if (state.power > 0) {
      state.power -= dt;
      if (state.power <= 0) {
        state.power = 0;
        state.fearCombo = 0;
        audio.setPower(false);
      }
    } else {
      updateGhostPhase(dt);
    }

    if (currentLevel.config.ramp) {
      if (state.runTime > 25 && state.survivalGhosts === 0) addSurvivalGhost();
      if (state.runTime > 55 && state.survivalGhosts === 1) addSurvivalGhost();
    }

    if (currentLevel.config.time) {
      state.timeLeft -= dt;
      if (state.timeLeft <= 10 && !state.warningPlayed) {
        state.warningPlayed = true;
        audio.timeWarning();
      }
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        updateHUD();
        startDeath('tiempo');
        return;
      }
    }

    reversePlayerIfNeeded();
    moveEntity(player, dt, player.speed, choosePlayer, onPlayerTile);
    updateFruit(dt);
    for (let i = 0; i < ghosts.length; i += 1) updateGhost(ghosts[i], dt);
    if (state.phase === 'playing') checkCollisions();

    state.hudAccum += dt;
    if (state.hudAccum >= 0.08) {
      state.hudAccum = 0;
      updateHUD();
    }
  }

  /* ---------------------------------------------------------
     Render
     --------------------------------------------------------- */
  function drawPellets() {
    const t = currentLevel.theme;
    ctx.save();
    pellets.forEach((type, k) => {
      const parts = k.split(',');
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      const px = (x + 0.5) * TILE;
      const py = (y + 0.5) * TILE;
      if (type === 'power') {
        const pulse = 0.78 + Math.sin(state.clock * 7 + x * 0.7) * 0.22;
        ctx.shadowColor = '#ffe600';
        ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(255,235,60,0.18)';
        ctx.beginPath();
        ctx.arc(px, py, 10 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff7a8';
        ctx.beginPath();
        ctx.arc(px, py, 5.6 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffe600';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, 8.5 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = hexA(t.pellet, 0.16);
        ctx.beginPath();
        ctx.arc(px, py, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = t.pellet;
        ctx.beginPath();
        ctx.arc(px, py, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  function drawFruit() {
    if (!fruit) return;
    const px = (fruit.cx + 0.5) * TILE;
    const py = (fruit.cy + 0.5) * TILE;
    const pulse = 0.9 + Math.sin(state.clock * 8) * 0.1;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(state.clock * 1.4);
    ctx.strokeStyle = '#ff7bd5';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ff7bd5';
    ctx.shadowBlur = 12;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 12 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.rotate(-state.clock * 1.4);
    const grad = ctx.createRadialGradient(-3, -3, 1, 0, 0, 9);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, '#ff9fe5');
    grad.addColorStop(1, '#c2187a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 8.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    if (!particles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    particles.forEach((p) => {
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.8), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawGhost(g) {
    if (!currentLevel) return;
    const pos = entityPos(g);
    let px = pos.x * TILE;
    let py = pos.y * TILE;
    const r = TILE * 0.42;
    const frightened = state.power > 0 && g.state === 'normal';
    const eaten = g.state === 'eaten';
    const house = g.state === 'house';
    const bob = house || state.phase === 'menu' ? Math.sin(state.clock * 4 + g.seed) * 2.5 : 0;
    py += bob;

    if (eaten) {
      drawGhostEyes(px, py, r, g);
      return;
    }

    let bodyColor = g.color;
    if (frightened) {
      const blink = state.power < 2.6 && Math.floor(state.clock * 9) % 2 === 0;
      bodyColor = blink ? '#f4f7ff' : '#3348ff';
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.globalAlpha = house ? 0.62 : 1;
    ctx.beginPath();
    ctx.arc(0, -r * 0.12, r, Math.PI, 0, false);
    ctx.lineTo(r, r * 0.62);
    const feet = 4;
    const fw = (r * 2) / feet;
    for (let i = 0; i < feet; i += 1) {
      const x0 = r - fw * i;
      const cy = r * 0.62 + (i % 2 === 0 ? r * 0.24 : -r * 0.02);
      ctx.quadraticCurveTo(x0 - fw * 0.5, cy, x0 - fw, r * 0.62);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, -r, 0, r);
    if (frightened) {
      grad.addColorStop(0, bodyColor);
      grad.addColorStop(1, '#0d1f9c');
    } else {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.16, bodyColor);
      grad.addColorStop(0.82, bodyColor);
      grad.addColorStop(1, '#10162e');
    }
    ctx.shadowColor = bodyColor;
    ctx.shadowBlur = house ? 6 : 16;
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, -r * 0.12, r * 0.88, Math.PI * 1.12, Math.PI * 1.82);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.28, r * 0.62, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (frightened) {
      ctx.save();
      ctx.translate(px, py);
      const blink = state.power < 2.6 && Math.floor(state.clock * 9) % 2 === 0;
      ctx.fillStyle = blink ? '#3348ff' : '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.16, r * 0.16, 0, Math.PI * 2);
      ctx.arc(r * 0.32, -r * 0.16, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, r * 0.26);
      ctx.lineTo(-r * 0.22, r * 0.12);
      ctx.lineTo(0, r * 0.26);
      ctx.lineTo(r * 0.22, r * 0.12);
      ctx.lineTo(r * 0.45, r * 0.26);
      ctx.strokeStyle = blink ? '#3348ff' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else {
      drawGhostEyes(px, py, r, g);
    }
  }

  function drawGhostEyes(px, py, r, g) {
    const dx = player ? player.cx - g.cx : 0;
    const dy = player ? player.cy - g.cy : 0;
    const len = Math.hypot(dx, dy) || 1;
    const ox = (dx / len) * r * 0.14;
    const oy = (dy / len) * r * 0.14;
    ctx.save();
    ctx.translate(px, py);
    ctx.shadowColor = 'rgba(255,255,255,0.85)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#f7fbff';
    ctx.beginPath();
    ctx.ellipse(-r * 0.33, -r * 0.14, r * 0.25, r * 0.3, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.33, -r * 0.14, r * 0.25, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#151a4a';
    ctx.beginPath();
    ctx.arc(-r * 0.33 + ox, -r * 0.14 + oy, r * 0.12, 0, Math.PI * 2);
    ctx.arc(r * 0.33 + ox, -r * 0.14 + oy, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(90,230,255,0.9)';
    ctx.beginPath();
    ctx.arc(-r * 0.33 + ox - r * 0.04, -r * 0.17 + oy - r * 0.04, r * 0.045, 0, Math.PI * 2);
    ctx.arc(r * 0.33 + ox - r * 0.04, -r * 0.17 + oy - r * 0.04, r * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer() {
    if (!player || !currentLevel) return;
    const pos = entityPos(player);
    const px = pos.x * TILE;
    const py = pos.y * TILE;
    const face = player.face || player.dir;
    const dying = state.phase === 'dying';
    const deathK = dying ? clamp(1 - state.deathTimer / 1.65, 0, 1) : 0;
    const r = TILE * (dying ? 0.44 * (1 - deathK * 0.86) : 0.44);
    if (r <= 0.5) return;
    const angle = Math.atan2(face.y, face.x);

    /* Estela de energía. */
    if (!dying) {
      for (let i = 3; i >= 1; i -= 1) {
        const tx = px - face.x * i * 7;
        const ty = py - face.y * i * 7;
        ctx.globalAlpha = 0.1 - i * 0.02;
        ctx.fillStyle = '#ffe600';
        ctx.beginPath();
        ctx.arc(tx, ty, r * (0.9 - i * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.globalAlpha = dying ? Math.max(0.08, 1 - deathK) : 1;

    if (state.power > 0 && !dying) {
      const aura = 0.5 + Math.sin(state.clock * 10) * 0.2;
      ctx.strokeStyle = hexA(currentLevel.theme.accent, aura);
      ctx.lineWidth = 2;
      ctx.shadowColor = currentLevel.theme.accent;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.72, state.clock * 3, state.clock * 3 + Math.PI * 1.2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    let mouth;
    if (dying) {
      mouth = Math.min(Math.PI * 0.98, 0.12 * Math.PI + deathK * Math.PI);
    } else {
      const speedFactor = state.phase === 'playing' ? 1 : 0.55;
      mouth = (0.06 + Math.abs(Math.sin(state.clock * 13 * speedFactor)) * 0.29) * Math.PI;
    }

    const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#fffde0');
    grad.addColorStop(0.35, '#ffef4a');
    grad.addColorStop(0.78, '#ffd000');
    grad.addColorStop(1, '#ff9d00');
    ctx.shadowColor = '#ffe600';
    ctx.shadowBlur = dying ? 24 : 18;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, mouth, Math.PI * 2 - mouth, false);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, mouth * 1.08, Math.PI * 2 - mouth * 1.08);
    ctx.stroke();

    if (!dying) {
      /* Anillo exterior futurista. */
      ctx.strokeStyle = hexA(currentLevel.theme.accent, 0.9);
      ctx.lineWidth = 1.5;
      ctx.shadowColor = currentLevel.theme.accent;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.22, state.clock * 2.4, state.clock * 2.4 + Math.PI * 0.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.22, state.clock * 2.4 + Math.PI, state.clock * 2.4 + Math.PI * 1.6);
      ctx.stroke();
      ctx.shadowBlur = 0;

      /* Visor y núcleo de energía. */
      ctx.fillStyle = '#6ff8ff';
      ctx.shadowColor = '#6ff8ff';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(r * 0.12, -r * 0.35, r * 0.24, r * 0.12, 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.34, -r * 0.3, r * 0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = hexA(currentLevel.theme.accent, 0.55);
      ctx.beginPath();
      ctx.arc(-r * 0.12, r * 0.22, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawPopups() {
    if (!popups.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px "Press Start 2P", monospace';
    popups.forEach((p) => {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(p.text, p.x + 2, p.y + 2);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fillText(p.text, p.x, p.y);
    });
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!mazeCache) return;

    ctx.save();
    if (state.shake > 0) {
      const s = state.shake * 6;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    ctx.drawImage(mazeCache, 0, 0, W, H);

    if (currentLevel && pellets) {
      drawPellets();
      drawFruit();
      drawParticles();
      for (let i = 0; i < ghosts.length; i += 1) drawGhost(ghosts[i]);
      drawPlayer();
      drawPopups();
    }
    ctx.restore();

    if (state.flash > 0) {
      const a = Math.min(0.5, state.flash);
      ctx.fillStyle = 'rgba(' + state.flashColor + ',' + a + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function loop(timestamp) {
    const now = typeof timestamp === 'number' ? timestamp : performance.now();
    const raw = state.lastFrame ? (now - state.lastFrame) / 1000 : 0.016;
    state.lastFrame = now;
    const dt = Math.min(0.033, Math.max(0, raw));
    update(dt);
    draw();
    window.requestAnimationFrame(loop);
  }

  /* ---------------------------------------------------------
     Interfaz, HUD y pantallas
     --------------------------------------------------------- */
  let toastTimer = null;

  function showToast(message) {
    if (!ui.toast) return;
    ui.toast.textContent = message;
    ui.toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('is-visible'), 1900);
  }

  function updateHUD() {
    const mode = MODES[state.mode];
    ui.hudScore.textContent = Math.round(state.score).toLocaleString('es-AR');
    ui.hudBest.textContent = Math.round(Math.max(save.best, state.score)).toLocaleString('es-AR');
    ui.hudLevel.textContent = pad2(state.level);
    ui.hudLives.textContent = state.lives > 0 ? 'ᗧ'.repeat(Math.min(6, state.lives)) : '—';
    ui.hudMode.textContent = mode.name;
    ui.hudPellets.textContent = String(state.pelletsLeft);

    if (currentLevel && currentLevel.config.time > 0) {
      ui.hudTimerBox.hidden = false;
      ui.hudTimer.textContent = Math.ceil(Math.max(0, state.timeLeft)) + 's';
      ui.hudTimerBox.classList.toggle('is-low', state.timeLeft <= 10);
    } else {
      ui.hudTimerBox.hidden = true;
      ui.hudTimerBox.classList.remove('is-low');
    }

    const comboOn = state.power > 0 && state.fearCombo > 0;
    ui.comboBadge.hidden = !comboOn;
    if (comboOn) ui.comboValue.textContent = String(state.fearCombo);

    const pct = state.power > 0 && currentLevel
      ? clamp(state.power / currentLevel.config.power, 0, 1)
      : 0;
    ui.powerBar.hidden = pct <= 0;
    if (pct > 0) ui.powerFill.style.width = (pct * 100).toFixed(1) + '%';
  }

  function renderModeGrid() {
    ui.modeGrid.innerHTML = MODE_ORDER.map((id) => {
      const m = MODES[id];
      const active = id === state.mode ? ' is-active' : '';
      const meta = m.time
        ? `${m.lives} vida · ${m.ghosts} fantasmas · ${m.time}s`
        : `${m.lives} vida${m.lives > 1 ? 's' : ''} · ${m.ghosts} fantasmas`;
      return `<button class="modecard${active}" type="button" data-mode="${id}" aria-pressed="${id === state.mode}">
        <span class="modecard__icon" aria-hidden="true">${m.icon}</span>
        <span class="modecard__name">${m.name}</span>
        <span class="modecard__meta">${meta}</span>
        <span class="modecard__desc">${m.desc}</span>
      </button>`;
    }).join('');

    const buttons = ui.modeGrid.querySelectorAll('.modecard');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        save.lastMode = state.mode;
        state.lives = MODES[state.mode].lives;
        audio.init();
        audio.click();
        renderModeGrid();
        buildPreview();
        updateMenu();
        updateHUD();
      });
    });
  }

  function renderLevelGrid() {
    if (!ui.levelGrid) return;
    const fragment = [];
    for (let level = 1; level <= LEVEL_COUNT; level += 1) {
      const t = themeFor(level);
      const cleared = save.cleared[level - 1];
      const current = level === state.level;
      fragment.push(
        `<button class="levelbtn${cleared ? ' is-cleared' : ''}${current ? ' is-current' : ''}" type="button" data-level="${level}" style="--lv:${t.wall}" title="${levelName(level)}" aria-label="Nivel ${level}: ${levelName(level)}${cleared ? ', completado' : ''}">
          <span class="levelbtn__num">${pad2(level)}</span>
          <span class="levelbtn__star" aria-hidden="true">${cleared ? '★' : '·'}</span>
        </button>`
      );
    }
    ui.levelGrid.innerHTML = fragment.join('');
    const clearedCount = save.cleared.filter(Boolean).length;
    ui.levelsNote.textContent = `${clearedCount} de ${LEVEL_COUNT} sectores completados. Todos los laberintos están disponibles.`;

    const buttons = ui.levelGrid.querySelectorAll('.levelbtn');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.level = clamp(Number(btn.dataset.level) || 1, 1, LEVEL_COUNT);
        save.lastLevel = state.level;
        saveGame();
        audio.init();
        audio.click();
        closeLevels();
        buildPreview();
        updateMenu();
        updateHUD();
      });
    });
  }

  function updateMenu() {
    ui.startLevelNum.textContent = pad2(state.level);
    ui.startLevelName.textContent = levelName(state.level);
    if (ui.modeDesc) ui.modeDesc.textContent = MODES[state.mode].desc;
    const cleared = save.cleared.filter(Boolean).length;
    ui.startRecords.innerHTML =
      'Récord <b>' + Math.round(Math.max(save.best, state.score)).toLocaleString('es-AR') +
      '</b> · <b>' + cleared + '</b>/' + LEVEL_COUNT + ' sectores';
    const play = $('btnPlay');
    if (play) play.textContent = 'JUGAR · ' + MODES[state.mode].name.toUpperCase();
  }

  function updateClearScreen(bonus, timeBonus) {
    const victory = state.level >= LEVEL_COUNT;
    ui.clearKicker.textContent = victory ? 'ÚLTIMO SECTOR' : 'SECTOR DESPEJADO';
    ui.clearTitle.textContent = victory ? '¡LEYENDA NEÓN!' : '¡NIVEL COMPLETO!';
    ui.clearText.textContent = victory
      ? 'Completaste los 70 laberintos. El núcleo arcade te reconoce como leyenda.'
      : currentLevel.name + ' · ' + MODES[state.mode].name + '. Preparate para el siguiente sector.';
    const timeLine = timeBonus > 0
      ? `<div class="stat"><span>Bono de tiempo</span><b>+${timeBonus.toLocaleString('es-AR')}</b></div>`
      : '';
    ui.clearStats.innerHTML = `
      <div class="stat"><span>Puntaje</span><b>${Math.round(state.score).toLocaleString('es-AR')}</b></div>
      <div class="stat"><span>Bono de nivel</span><b>+${bonus.toLocaleString('es-AR')}</b></div>
      ${timeLine}
      <div class="stat"><span>Píldoras</span><b>${state.runPellets}</b></div>
      <div class="stat"><span>Vidas</span><b>${Math.max(0, state.lives)}</b></div>
    `;
    const next = $('btnClearNext');
    if (next) next.textContent = victory ? 'JUGAR DE NUEVO' : 'SIGUIENTE NIVEL';
  }

  function updateOverScreen() {
    const mode = MODES[state.mode];
    const timeUp = state.deathReason === 'tiempo';
    ui.overKicker.textContent = mode.name.toUpperCase() + ' · NIVEL ' + pad2(state.level);
    ui.overTitle.textContent = timeUp ? '¡TIEMPO AGOTADO!' : 'GAME OVER';
    ui.overText.textContent = timeUp
      ? 'El reloj llegó a cero. Las píldoras de energía suman segundos: usalas a favor.'
      : 'Los fantasmas te atraparon. El laberinto guarda tu puntaje y te espera de nuevo.';
    ui.overStats.innerHTML = `
      <div class="stat"><span>Puntaje</span><b>${Math.round(state.score).toLocaleString('es-AR')}</b></div>
      <div class="stat"><span>Récord</span><b>${Math.round(Math.max(save.best, state.score)).toLocaleString('es-AR')}</b></div>
      <div class="stat"><span>Nivel</span><b>${pad2(state.level)} / ${LEVEL_COUNT}</b></div>
      <div class="stat"><span>Píldoras</span><b>${state.runPellets}</b></div>
    `;
  }

  /* ---------------------------------------------------------
     Flujo de partida
     --------------------------------------------------------- */
  function startRun(modeId, level) {
    audio.init();
    audio.setMuted(muted);
    state.mode = MODES[modeId] ? modeId : 'clasico';
    state.level = clamp(Number(level) || 1, 1, LEVEL_COUNT);
    state.score = 0;
    state.best = Math.max(save.best, state.best);
    state.lives = MODES[state.mode].lives;
    state.nextLife = 12000;
    state.runTime = 0;
    state.lastFrame = 0;
    save.lastMode = state.mode;
    save.lastLevel = state.level;
    saveGame();
    prepareLevel(state.level);
    hideScreens();
    ui.btnPause.disabled = false;
    startReady(2.1);
    audio.intro();
    updateModeButtons();
    updateMenu();
    updateHUD();
    showToast('NIVEL ' + pad2(state.level) + ' · ' + currentLevel.name);
  }

  function nextLevel() {
    if (state.level >= LEVEL_COUNT) {
      startRun(state.mode, 1);
      return;
    }
    state.level += 1;
    save.lastLevel = state.level;
    prepareLevel(state.level);
    hideScreens();
    ui.btnPause.disabled = false;
    startReady(1.8);
    audio.ready();
    updateModeButtons();
    updateMenu();
    updateHUD();
    showToast('NIVEL ' + pad2(state.level) + ' · ' + currentLevel.name);
  }

  function restartLevel() {
    prepareLevel(state.level);
    hideScreens();
    ui.btnPause.disabled = false;
    startReady(1.8);
    audio.ready();
    updateHUD();
    showToast('NIVEL REINICIADO');
  }

  function buildPreview() {
    prepareLevel(state.level);
    state.phase = 'menu';
    ui.countdown.hidden = true;
    updateHUD();
  }

  function toMenu() {
    audio.sirenStop();
    audio.setPower(false);
    state.phase = 'menu';
    state.score = 0;
    state.lives = MODES[state.mode].lives;
    state.shake = 0;
    state.flash = 0;
    ui.btnPause.disabled = true;
    ui.countdown.hidden = true;
    hideScreens();
    buildPreview();
    showScreen('screenStart');
    renderModeGrid();
    updateMenu();
    updateHUD();
  }

  function updateModeButtons() {
    const buttons = ui.modeGrid.querySelectorAll('.modecard');
    buttons.forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function openLevels() {
    audio.init();
    audio.click();
    renderLevelGrid();
    showScreen('screenLevels');
    ui.btnPause.disabled = true;
  }

  function closeLevels() {
    showScreen('screenStart');
    updateMenu();
    ui.btnPause.disabled = true;
  }

  function togglePause() {
    if (state.phase === 'playing' || state.phase === 'ready') {
      state.phase = 'paused';
      audio.sirenStop();
      ui.countdown.hidden = true;
      ui.pauseInfo.textContent = MODES[state.mode].name + ' · Nivel ' + pad2(state.level) + ' · ' +
        Math.round(state.score).toLocaleString('es-AR') + ' puntos';
      showScreen('screenPause');
      ui.btnPause.disabled = true;
      audio.click();
    } else if (state.phase === 'paused') {
      resumeGame();
    }
  }

  function resumeGame() {
    hideScreens();
    ui.btnPause.disabled = false;
    audio.init();
    startReady(1.15);
    audio.ready();
  }

  /* ---------------------------------------------------------
     Entrada
     --------------------------------------------------------- */
  function setDesired(name) {
    if (!player || !DIRS[name]) return;
    if (state.phase !== 'playing' && state.phase !== 'ready') return;
    player.desired = { ...DIRS[name] };
  }

  const keyMap = {
    arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
    arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  };

  function bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      const k = String(event.key || '').toLowerCase();
      if (keyMap[k]) {
        if (state.phase === 'playing' || state.phase === 'ready') {
          event.preventDefault();
          setDesired(keyMap[k]);
        }
        return;
      }
      if (k === 'm') {
        event.preventDefault();
        toggleMute();
        return;
      }
      if (k === 'p' || k === 'escape') {
        if (!screens.screenLevels.hidden) {
          event.preventDefault();
          closeLevels();
          return;
        }
        if (state.phase === 'playing' || state.phase === 'ready' || state.phase === 'paused') {
          event.preventDefault();
          togglePause();
        }
        return;
      }
      if (k === 'enter') {
        if (state.phase === 'menu' && !screens.screenStart.hidden) {
          event.preventDefault();
          startRun(state.mode, state.level);
        } else if (state.phase === 'levelclear' || state.phase === 'victory') {
          event.preventDefault();
          if (state.level >= LEVEL_COUNT) startRun(state.mode, 1);
          else nextLevel();
        } else if (state.phase === 'over') {
          event.preventDefault();
          startRun(state.mode, state.level);
        } else if (state.phase === 'paused') {
          event.preventDefault();
          resumeGame();
        }
      }
      if (k === 'r' && (state.phase === 'playing' || state.phase === 'ready' || state.phase === 'paused')) {
        event.preventDefault();
        restartLevel();
      }
    });
  }

  let muted = false;

  function updateMuteButton() {
    const btn = $('btnMute');
    if (!btn) return;
    btn.textContent = muted ? '🔇' : '🔊';
    btn.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar sonido');
    btn.title = muted ? 'Activar sonido' : 'Silenciar sonido';
  }

  function toggleMute() {
    muted = !muted;
    audio.init();
    audio.setMuted(muted);
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch (e) {
      /* sin almacenamiento */
    }
    updateMuteButton();
    if (!muted) audio.click();
  }

  function bindTouch() {
    const pad = $('dpad');
    if (pad) {
      pad.querySelectorAll('[data-dir]').forEach((btn) => {
        const fire = (event) => {
          event.preventDefault();
          setDesired(btn.dataset.dir);
        };
        btn.addEventListener('pointerdown', fire);
      });
    }

    let start = null;
    canvas.addEventListener('pointerdown', (event) => {
      if (state.phase !== 'playing' && state.phase !== 'ready') return;
      start = { x: event.clientX, y: event.clientY };
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* sin captura */ }
      }
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
      if (Math.abs(dx) > Math.abs(dy)) setDesired(dx > 0 ? 'right' : 'left');
      else setDesired(dy > 0 ? 'down' : 'up');
    });
    canvas.addEventListener('pointercancel', () => { start = null; });
  }

  function on(id, handler) {
    const el = $(id);
    if (el) el.addEventListener('click', handler);
  }

  function bindButtons() {
    on('btnPlay', () => startRun(state.mode, state.level));
    on('btnLevels', openLevels);
    on('btnLevelPick', openLevels);
    on('btnCloseLevels', closeLevels);
    on('btnCloseLevelsBottom', closeLevels);
    on('btnLevelPrev', () => {
      state.level = state.level > 1 ? state.level - 1 : LEVEL_COUNT;
      save.lastLevel = state.level;
      saveGame();
      audio.click();
      buildPreview();
      updateMenu();
    });
    on('btnLevelNext', () => {
      state.level = state.level < LEVEL_COUNT ? state.level + 1 : 1;
      save.lastLevel = state.level;
      saveGame();
      audio.click();
      buildPreview();
      updateMenu();
    });
    on('btnPause', togglePause);
    on('btnMute', toggleMute);
    on('btnResume', resumeGame);
    on('btnRestart', restartLevel);
    on('btnPauseMenu', toMenu);
    on('btnClearNext', () => {
      if (state.level >= LEVEL_COUNT) startRun(state.mode, 1);
      else nextLevel();
    });
    on('btnClearReplay', () => startRun(state.mode, state.level));
    on('btnClearMenu', toMenu);
    on('btnRetry', () => startRun(state.mode, state.level));
    on('btnOverMenu', toMenu);
  }

  function init() {
    try {
      muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch (e) {
      muted = false;
    }
    audio.setMuted(muted);
    updateMuteButton();
    renderModeGrid();
    renderLevelGrid();
    buildPreview();
    updateMenu();
    updateHUD();
    showScreen('screenStart');
    ui.btnPause.disabled = true;
    bindKeyboard();
    bindTouch();
    bindButtons();
    window.requestAnimationFrame(loop);
  }

  /* API temporal para pruebas de los 70 laberintos. */
  window.__pacDebug = {
    state,
    save,
    buildLevel,
    flood,
    prepareLevel,
    startRun,
    update,
    draw,
    setDesired,
    startReady,
    get currentLevel() { return currentLevel; },
    get maze() { return maze; },
    get pellets() { return pellets; },
    get player() { return player; },
    get ghosts() { return ghosts; },
    get fruit() { return fruit; },
  };

  init();
})();
