'use strict';

/* =========================================================
   🍭 SUGAR RUSH — juego de carreras de caramelo
   HTML + CSS + JavaScript, sin librerías externas.
   ------------------------------------------------------------
   Estructura:
     1.  Configuración
     2.  Perfil del jugador y tabla de posiciones
     3.  Estado del juego
     4.  Referencias del DOM
     5.  Entrada (teclado + touch)
     6.  Sonido
     7.  Entidades
     8.  Ciclo de vida de la partida
     9.  Bucle principal
    10.  Update
    11.  Spawns (tráfico / obstáculos / potenciadores)
    12.  Partículas
    13.  Render (tema caramelo)
    14.  HUD
    15.  Utilidades
    16.  Pantallas y tabla de posiciones
    17.  Persistencia y arranque
   ========================================================= */

/* ------------------------------------------------------------
   1. CONFIGURACIÓN
   ------------------------------------------------------------ */
const CONFIG = {
  WIDTH: 480,
  HEIGHT: 720,

  ROAD_MARGIN: 54,
  LANES: 3,

  PLAYER: {
    WIDTH: 48,
    HEIGHT: 88,
    STEER_SPEED: 620,   // px por segundo al girar (bien ágil)
    BASE_Y: 0.76,
    COLOR: '#ff4fa3',
  },

  TRAFFIC: {
    WIDTH: 48,
    HEIGHT: 88,
    MIN_SPEED: 340,     // px/s al empezar
    MAX_SPEED: 800,     // px/s al nivel máximo
    SPAWN_START: 1.25,
    SPAWN_MIN: 0.5,
    COLORS: ['#35e0ff', '#ffd23f', '#7bed9f', '#c77dff'],
  },

  SCORE_PER_SECOND: 10,
  NEAR_MISS_BONUS: 25,
  LEVEL_SECONDS: 12,
  MAX_LEVEL: 10,

  /* Obstáculos dulces: no matan, te descontrolan */
  OBSTACLES: {
    SPAWN_START: 2.4,
    SPAWN_MIN: 1.1,
    HIT_PENALTY: 30,
    SPIN_TIME: 0.65,
    TYPES: [
      { kind: 'icecream', w: 34, h: 40 },
      { kind: 'gumdrop', w: 40, h: 36 },
      { kind: 'syrup', w: 66, h: 48 },
    ],
  },

  /* Potenciador de velocidad */
  PICKUP: {
    SPAWN_CHANCE: 0.3,
    W: 38,
    H: 38,
    DURATION: 5,
    SCORE_MULT: 3,
    WORLD_SPEED_MULT: 1.5,
    SPAWN_MULT: 1.35,
    STEER_MULT: 1.35,
    PICKUP_BONUS: 50,
  },

  SOUND: {
    ENGINE_VOLUME: 0.05,
    SFX_VOLUME: 0.35,
    MUSIC_VOLUME: 0.12,
    MUSIC_BPM: 112,
  },
};

const DECOR_KINDS = ['lollipop', 'candycane', 'cupcake', 'gumdrop'];
const CANDY_COLORS = ['#ff4fa3', '#ffd23f', '#35e0ff', '#7bed9f', '#c77dff', '#ff8c42'];

/* ------------------------------------------------------------
   2. PERFIL Y TABLA DE POSICIONES
   ------------------------------------------------------------ */
const ICONS = ['🍭', '🍬', '🧁', '🍩', '🍫', '🍰', '🍪', '🍦'];

const PROFILE_KEY = 'sugarush.profile';
const RANKING_KEY = 'sugarush.ranking';

const profile = { name: '', icon: ICONS[0] };

const Ranking = {
  list: [],

  load() {
    try {
      const raw = localStorage.getItem(RANKING_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      this.list = Array.isArray(parsed) ? parsed.filter(this.isValid) : [];
    } catch (e) {
      this.list = [];
    }
    return this.list;
  },

  isValid(entry) {
    return (
      entry &&
      typeof entry.key === 'string' &&
      typeof entry.name === 'string' &&
      typeof entry.best === 'number'
    );
  },

  save() {
    try {
      localStorage.setItem(RANKING_KEY, JSON.stringify(this.list));
    } catch (e) {
      /* localStorage bloqueado: el ranking vive solo en memoria */
    }
  },

  /* Registra una partida. Devuelve true si es récord personal. */
  submit({ name, icon, score, level }) {
    const clean = String(name).trim().slice(0, 12);
    if (!clean) return false;

    const key = clean.toLowerCase();
    let entry = this.list.find((e) => e.key === key);
    const isRecord = !entry || score > entry.best;

    if (!entry) {
      entry = { key, name: clean, icon, best: 0, level: 1, games: 0 };
      this.list.push(entry);
    }

    entry.name = clean;
    entry.icon = icon;
    entry.games += 1;

    if (score > entry.best) {
      entry.best = Math.floor(score);
      entry.level = level;
    }

    this.save();
    return isRecord;
  },

  sorted() {
    return [...this.list].sort(
      (a, b) => b.best - a.best || a.name.localeCompare(b.name)
    );
  },

  bestFor(name) {
    const key = String(name).trim().toLowerCase();
    const entry = this.list.find((e) => e.key === key);
    return entry ? entry.best : 0;
  },
};

/* ------------------------------------------------------------
   3. ESTADO DEL JUEGO
   ------------------------------------------------------------ */
const STATE = { MENU: 'menu', PLAYING: 'playing', OVER: 'over' };

const game = {
  state: STATE.MENU,
  elapsed: 0,
  score: 0,
  best: 0,
  level: 1,
  speedFactor: 0,
  scroll: 0,
  shake: 0,
  boostTimer: 0,
};

/* ------------------------------------------------------------
   4. REFERENCIAS DEL DOM
   ------------------------------------------------------------ */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.WIDTH;
canvas.height = CONFIG.HEIGHT;

const ui = {
  score: document.getElementById('score'),
  best: document.getElementById('best'),
  level: document.getElementById('level'),
  hudIcon: document.getElementById('hudIcon'),
  hudName: document.getElementById('hudName'),
  boostBar: document.getElementById('boostBar'),
  boostFill: document.getElementById('boostFill'),
  btnMute: document.getElementById('btnMute'),
  muteIcon: document.getElementById('muteIcon'),
  touch: document.getElementById('touch'),

  screenStart: document.getElementById('screenStart'),
  screenOver: document.getElementById('screenOver'),
  screenRanking: document.getElementById('screenRanking'),

  nameInput: document.getElementById('nameInput'),
  iconGrid: document.getElementById('iconGrid'),
  btnStart: document.getElementById('btnStart'),
  btnOpenRanking: document.getElementById('btnOpenRanking'),
  btnAgain: document.getElementById('btnAgain'),
  btnChangePilot: document.getElementById('btnChangePilot'),
  btnCloseRanking: document.getElementById('btnCloseRanking'),
  overTitle: document.getElementById('overTitle'),
  overText: document.getElementById('overText'),
  overRank: document.getElementById('overRank'),
  rankPanel: document.getElementById('rankPanel'),
};

/* ------------------------------------------------------------
   5. ENTRADA
   ------------------------------------------------------------ */
const input = { left: false, right: false };

const KEY_MAP = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
};

window.addEventListener('keydown', (e) => {
  // Mientras se escribe el nombre, solo importa Enter.
  // La condición incluye la pantalla para que, una vez empezada la partida,
  // el foco residual en el input no bloquee las flechas ni la M.
  const escribiendoNombre =
    currentScreen === 'start' && document.activeElement === ui.nameInput;

  if (escribiendoNombre) {
    if (e.key === 'Enter') {
      e.preventDefault();
      onStartClick();
    }
    return;
  }

  const dir = KEY_MAP[e.key];
  if (dir) {
    input[dir] = true;
    e.preventDefault();
  }

  if (e.key === ' ' || e.key === 'Enter') {
    if (currentScreen === 'start') onStartClick();
    else if (currentScreen === 'over') startGame();
  }

  if (e.key === 'm' || e.key === 'M') toggleSound();
});

window.addEventListener('keyup', (e) => {
  const dir = KEY_MAP[e.key];
  if (dir) {
    input[dir] = false;
    e.preventDefault();
  }
});

ui.touch.querySelectorAll('.touch__btn').forEach((btn) => {
  const dir = Number(btn.dataset.dir) < 0 ? 'left' : 'right';
  const set = (value) => (e) => {
    e.preventDefault();
    input[dir] = value;
  };
  btn.addEventListener('pointerdown', set(true));
  btn.addEventListener('pointerup', set(false));
  btn.addEventListener('pointercancel', set(false));
  btn.addEventListener('pointerleave', set(false));
});

/* ------------------------------------------------------------
   6. SONIDO
   ------------------------------------------------------------ */
function toggleSound() {
  Sound.init();
  const muted = Sound.toggleMute();
  ui.muteIcon.textContent = muted ? '🔇' : '🔊';
  ui.btnMute.classList.toggle('is-muted', muted);
  ui.btnMute.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar');
  return muted;
}

ui.btnMute.addEventListener('click', toggleSound);

// Los navegadores exigen un gesto del usuario para habilitar el audio.
function unlockAudio() {
  Sound.init();
  window.removeEventListener('pointerdown', unlockAudio);
  window.removeEventListener('keydown', unlockAudio);
}
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

/* ------------------------------------------------------------
   7. ENTIDADES
   ------------------------------------------------------------ */
const player = {
  x: CONFIG.WIDTH / 2,
  y: 0,
  w: CONFIG.PLAYER.WIDTH,
  h: CONFIG.PLAYER.HEIGHT,
  steer: 0,
};

let traffic = [];
let obstacles = [];
let pickups = [];
let decor = [];
let particles = [];
let speedLines = [];
let spinOut = 0;

function makeDecor(x, y) {
  return {
    x,
    y,
    size: randomBetween(15, 26),
    kind: DECOR_KINDS[Math.floor(Math.random() * DECOR_KINDS.length)],
    color: CANDY_COLORS[Math.floor(Math.random() * CANDY_COLORS.length)],
  };
}

function decorX() {
  return Math.random() < 0.5
    ? randomBetween(9, CONFIG.ROAD_MARGIN - 26)
    : randomBetween(CONFIG.WIDTH - CONFIG.ROAD_MARGIN + 14, CONFIG.WIDTH - 9);
}

function resetEntities() {
  const cfg = CONFIG.PLAYER;
  player.x = CONFIG.WIDTH / 2;
  player.y = CONFIG.HEIGHT * cfg.BASE_Y - cfg.HEIGHT;
  player.w = cfg.WIDTH;
  player.h = cfg.HEIGHT;
  player.steer = 0;

  traffic = [];
  obstacles = [];
  pickups = [];
  decor = [];
  particles = [];
  speedLines = [];
  spinOut = 0;

  for (let i = 0; i < 14; i++) {
    decor.push(makeDecor(decorX(), Math.random() * CONFIG.HEIGHT));
  }

  for (let i = 0; i < 16; i++) {
    speedLines.push({
      x: randomBetween(0, CONFIG.WIDTH),
      y: randomBetween(0, CONFIG.HEIGHT),
      len: randomBetween(40, 130),
    });
  }
}

/* ------------------------------------------------------------
   8. CICLO DE VIDA
   ------------------------------------------------------------ */
function startGame() {
  Sound.init();

  // Soltamos el foco del input para que el teclado controle el auto.
  if (document.activeElement === ui.nameInput) ui.nameInput.blur();

  game.state = STATE.PLAYING;
  game.elapsed = 0;
  game.score = 0;
  game.level = 1;
  game.speedFactor = 0;
  game.shake = 0;
  game.boostTimer = 0;
  game.best = Ranking.bestFor(profile.name);

  resetEntities();

  Sound.play('start');
  Sound.startEngine();
  Sound.startMusic();

  showScreen(null);
  updateHud();
}

function endGame() {
  game.state = STATE.OVER;
  game.boostTimer = 0;
  input.left = input.right = false;

  const isRecord = Ranking.submit({
    name: profile.name,
    icon: profile.icon,
    score: game.score,
    level: game.level,
  });

  game.best = Ranking.bestFor(profile.name);

  spawnBurst(player.x + player.w / 2, player.y + player.h / 2, 30);
  game.shake = 14;

  Sound.play('crash');
  Sound.play('gameover');
  Sound.stopEngine();
  Sound.stopMusic();

  ui.overTitle.textContent = isRecord ? '¡NUEVO RÉCORD!' : '¡CHOQUE DULCE!';
  ui.overText.innerHTML =
    `Puntos: <b>${Math.floor(game.score)}</b> · Nivel <b>${game.level}</b><br />` +
    (isRecord
      ? '<b>¡Superaste tu mejor marca!</b>'
      : `Tu récord: <b>${game.best}</b>`);

  renderRanking(ui.overRank, 5);
  showScreen('over');
  updateHud();
}

/* ------------------------------------------------------------
   9. BUCLE PRINCIPAL
   ------------------------------------------------------------ */
let lastTime = performance.now();
let spawnTimer = 0;
let obstacleTimer = 0;
let loopErrors = 0;

function loop(now) {
  // Se reprograma primero: si un frame falla, la partida nunca se congela.
  requestAnimationFrame(loop);

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  try {
    if (game.state === STATE.PLAYING) update(dt);
    else if (game.state === STATE.MENU) updateIdle(dt);
    else updateParticles(dt);

    render(dt);
  } catch (err) {
    loopErrors += 1;
    if (loopErrors <= 3) console.error('Error en el bucle del juego:', err);
  }
}

/* Pista en movimiento detrás de la pantalla de inicio */
function updateIdle(dt) {
  const speed = 210;
  game.scroll += speed * 1.15 * dt;

  for (const d of decor) {
    d.y += speed * dt;
    if (d.y > CONFIG.HEIGHT + 60) {
      d.y = -60;
      d.x = decorX();
      d.kind = DECOR_KINDS[Math.floor(Math.random() * DECOR_KINDS.length)];
      d.color = CANDY_COLORS[Math.floor(Math.random() * CANDY_COLORS.length)];
    }
  }
}

/* ------------------------------------------------------------
   10. UPDATE
   ------------------------------------------------------------ */
function update(dt) {
  game.elapsed += dt;

  game.speedFactor = clamp(
    game.elapsed / (CONFIG.LEVEL_SECONDS * (CONFIG.MAX_LEVEL - 1)),
    0,
    1
  );

  const newLevel = Math.min(
    CONFIG.MAX_LEVEL,
    1 + Math.floor(game.elapsed / CONFIG.LEVEL_SECONDS)
  );
  if (newLevel !== game.level) {
    game.level = newLevel;
    Sound.play('level');
  }

  const boosting = game.boostTimer > 0;
  if (boosting) game.boostTimer = Math.max(0, game.boostTimer - dt);

  const worldMult = boosting ? CONFIG.PICKUP.WORLD_SPEED_MULT : 1;
  const spawnMult = boosting ? CONFIG.PICKUP.SPAWN_MULT : 1;
  const scoreMult = boosting ? CONFIG.PICKUP.SCORE_MULT : 1;

  const trafficSpeed =
    lerp(CONFIG.TRAFFIC.MIN_SPEED, CONFIG.TRAFFIC.MAX_SPEED, game.speedFactor) * worldMult;

  game.score += dt * CONFIG.SCORE_PER_SECOND * scoreMult;

  // Giro del jugador (bloqueado si perdió el control)
  if (spinOut > 0) {
    spinOut = Math.max(0, spinOut - dt);
    player.steer = 0;
  } else {
    player.steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  }

  const steerMult = boosting ? CONFIG.PICKUP.STEER_MULT : 1;
  player.x += player.steer * CONFIG.PLAYER.STEER_SPEED * steerMult * dt;

  const minX = CONFIG.ROAD_MARGIN + player.w / 2;
  const maxX = CONFIG.WIDTH - CONFIG.ROAD_MARGIN - player.w / 2;
  player.x = clamp(player.x, minX, maxX);

  const hit = playerHitBox();

  // --- Spawns ---
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    if (Math.random() < CONFIG.PICKUP.SPAWN_CHANCE) spawnPickup();
    else spawnTraffic();
    spawnTimer =
      lerp(CONFIG.TRAFFIC.SPAWN_START, CONFIG.TRAFFIC.SPAWN_MIN, game.speedFactor) * spawnMult;
  }

  obstacleTimer -= dt;
  if (obstacleTimer <= 0) {
    spawnObstacle();
    obstacleTimer =
      lerp(CONFIG.OBSTACLES.SPAWN_START, CONFIG.OBSTACLES.SPAWN_MIN, game.speedFactor) * spawnMult;
  }

  // --- Tráfico ---
  for (const car of traffic) {
    car.y += trafficSpeed * dt;

    if (!car.passed && car.y > player.y + player.h) {
      car.passed = true;
      if (Math.abs(car.x - player.x) < (car.w + player.w) * 0.45) {
        game.score += CONFIG.NEAR_MISS_BONUS;
        Sound.play('near');
        spawnBurst(car.x + car.w / 2, player.y + player.h / 2, 8);
      }
    }

    if (collides(hit, car)) {
      endGame();
      return;
    }
  }

  // --- Obstáculos ---
  for (const o of obstacles) {
    o.y += trafficSpeed * dt;

    if (collides(hit, o)) {
      o.dead = true;
      spinOut = CONFIG.OBSTACLES.SPIN_TIME;
      game.score = Math.max(0, game.score - CONFIG.OBSTACLES.HIT_PENALTY);
      game.shake = 10;
      Sound.play('obstacle');
      spawnBurst(o.x + o.w / 2, o.y + o.h / 2, 14);
    }
  }
  obstacles = obstacles.filter((o) => !o.dead && o.y < CONFIG.HEIGHT + o.h);

  // --- Potenciadores ---
  for (const p of pickups) {
    p.y += trafficSpeed * dt;

    if (collides(hit, p)) {
      p.dead = true;
      game.boostTimer = CONFIG.PICKUP.DURATION;
      game.score += CONFIG.PICKUP.PICKUP_BONUS;
      Sound.play('boost');
      spawnBurst(p.x + p.w / 2, p.y + p.h / 2, 20);
    }
  }
  pickups = pickups.filter((p) => !p.dead && p.y < CONFIG.HEIGHT + p.h);

  traffic = traffic.filter((car) => car.y < CONFIG.HEIGHT + car.h);

  // --- Pista y decoración ---
  const scrollSpeed = trafficSpeed * 1.15;
  game.scroll += scrollSpeed * dt;

  for (const d of decor) {
    d.y += scrollSpeed * dt;
    if (d.y > CONFIG.HEIGHT + 60) {
      d.y = -60;
      d.x = decorX();
      d.kind = DECOR_KINDS[Math.floor(Math.random() * DECOR_KINDS.length)];
      d.color = CANDY_COLORS[Math.floor(Math.random() * CANDY_COLORS.length)];
    }
  }

  for (const l of speedLines) {
    l.y += trafficSpeed * 2.4 * dt;
    if (l.y > CONFIG.HEIGHT + l.len) {
      l.y = -l.len;
      l.x = randomBetween(0, CONFIG.WIDTH);
      l.len = randomBetween(40, 130);
    }
  }

  updateParticles(dt);
  Sound.setEngineIntensity(game.speedFactor);
  Sound.setIntensity((game.level - 1) / (CONFIG.MAX_LEVEL - 1));
  updateHud();
}

/* ------------------------------------------------------------
   11. SPAWNS
   ------------------------------------------------------------ */
function laneWidth() {
  return (CONFIG.WIDTH - CONFIG.ROAD_MARGIN * 2) / CONFIG.LANES;
}

function laneOf(x) {
  const idx = Math.floor((x - CONFIG.ROAD_MARGIN) / laneWidth());
  return clamp(idx, 0, CONFIG.LANES - 1);
}

function spawnTraffic() {
  const cfg = CONFIG.TRAFFIC;
  const lw = laneWidth();

  let lane = Math.floor(Math.random() * CONFIG.LANES);
  const playerLane = laneOf(player.x);
  if (lane === playerLane && Math.random() < 0.75) {
    lane = (lane + 1 + Math.floor(Math.random() * (CONFIG.LANES - 1))) % CONFIG.LANES;
  }

  traffic.push({
    x: CONFIG.ROAD_MARGIN + lane * lw + (lw - cfg.WIDTH) / 2,
    y: -cfg.HEIGHT,
    w: cfg.WIDTH,
    h: cfg.HEIGHT,
    color: cfg.COLORS[Math.floor(Math.random() * cfg.COLORS.length)],
    passed: false,
  });
}

function spawnObstacle() {
  const cfg = CONFIG.OBSTACLES;
  const type = cfg.TYPES[Math.floor(Math.random() * cfg.TYPES.length)];
  const lw = laneWidth();
  const lane = Math.floor(Math.random() * CONFIG.LANES);

  obstacles.push({
    x: CONFIG.ROAD_MARGIN + lane * lw + (lw - type.w) / 2,
    y: -type.h,
    w: type.w,
    h: type.h,
    kind: type.kind,
  });
}

function spawnPickup() {
  const cfg = CONFIG.PICKUP;
  const lw = laneWidth();
  const lane = Math.floor(Math.random() * CONFIG.LANES);

  pickups.push({
    x: CONFIG.ROAD_MARGIN + lane * lw + (lw - cfg.W) / 2,
    y: -cfg.H,
    w: cfg.W,
    h: cfg.H,
  });
}

/* ------------------------------------------------------------
   12. PARTÍCULAS
   ------------------------------------------------------------ */
function spawnBurst(x, y, amount) {
  const colors = ['#ffd23f', '#ff4fa3', '#ffffff', '#35e0ff', '#7bed9f'];
  for (let i = 0; i < amount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = randomBetween(60, 320);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: randomBetween(0.3, 0.8),
      maxLife: 0.8,
      size: randomBetween(2, 6),
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
}

/* ------------------------------------------------------------
   13. RENDER (tema caramelo)
   ------------------------------------------------------------ */
function render(dt) {
  ctx.save();

  if (game.shake > 0) {
    const s = game.shake;
    ctx.translate(randomBetween(-s, s), randomBetween(-s, s));
    game.shake = Math.max(0, game.shake - dt * 60);
  }

  drawBackground();
  drawDecor();
  drawRoad();
  drawObstacles();
  drawPickups();
  drawCars();
  drawBoostFlames();
  drawBoostFx();
  drawParticles();

  ctx.restore();
}

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, CONFIG.HEIGHT);
  g.addColorStop(0, '#ff8fd0');
  g.addColorStop(0.45, '#e08bf2');
  g.addColorStop(1, '#a06bf5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

  // Puntitos de azúcar
  const step = 64;
  const k = Math.floor(game.scroll / step);
  const off = game.scroll - k * step;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  for (let r = 0; r * step < CONFIG.HEIGHT + step; r++) {
    const worldRow = k + r;
    const y = r * step - off;
    const shift = worldRow % 2 === 0 ? 0 : step / 2;
    for (let x = shift; x < CONFIG.WIDTH; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDecor() {
  for (const d of decor) drawCandyThing(d);
}

function drawCandyThing(d) {
  const s = d.size;

  switch (d.kind) {
    case 'lollipop': {
      ctx.fillStyle = '#fff6fb';
      ctx.fillRect(d.x - 2.5, d.y, 5, s * 1.1);

      const r = s * 0.58;
      const cy = d.y - r * 0.15;

      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 6; a += 0.25) {
        const rr = (a / (Math.PI * 6)) * r * 0.9;
        const px = d.x + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }

    case 'candycane': {
      const hgt = s * 2;
      const wdt = s * 0.32;

      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ff3d68' : '#ffffff';
        ctx.fillRect(d.x - wdt / 2, d.y + (hgt / 6) * i, wdt, hgt / 6 + 1);
      }

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = wdt;
      ctx.beginPath();
      ctx.arc(d.x + wdt * 0.9, d.y, wdt * 1.2, Math.PI, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'cupcake': {
      ctx.fillStyle = '#e8b06b';
      roundRect(d.x - s * 0.42, d.y, s * 0.84, s * 0.7, 3);
      ctx.fill();

      ctx.fillStyle = '#ff9ed4';
      ctx.beginPath();
      ctx.arc(d.x, d.y, s * 0.46, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(d.x, d.y - s * 0.18, s * 0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff2d55';
      ctx.beginPath();
      ctx.arc(d.x, d.y - s * 0.5, s * 0.13, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    default: {
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(d.x - s * 0.52, d.y + s * 0.62);
      ctx.quadraticCurveTo(d.x, d.y - s * 0.85, d.x + s * 0.52, d.y + s * 0.62);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.ellipse(d.x - s * 0.15, d.y + s * 0.18, s * 0.11, s * 0.18, -0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

function drawRoad() {
  const m = CONFIG.ROAD_MARGIN;
  const w = CONFIG.WIDTH - m * 2;

  // Calzada color uva
  const g = ctx.createLinearGradient(m, 0, m + w, 0);
  g.addColorStop(0, '#4b1a6e');
  g.addColorStop(0.5, '#65248f');
  g.addColorStop(1, '#4b1a6e');
  ctx.fillStyle = g;
  ctx.fillRect(m, 0, w, CONFIG.HEIGHT);

  // Brillo central
  const shine = ctx.createLinearGradient(m, 0, m + w, 0);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0)');
  shine.addColorStop(0.5, 'rgba(255, 255, 255, 0.07)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = shine;
  ctx.fillRect(m, 0, w, CONFIG.HEIGHT);

  // Bordes de bastón de caramelo
  drawCandyEdge(m - 13, 13);
  drawCandyEdge(m + w, 13);

  // Separadores de carril (limón)
  const laneW = w / CONFIG.LANES;
  const dash = 46;
  const period = dash + 34;
  const shift = game.scroll % period;

  ctx.fillStyle = '#ffe066';
  for (let li = 1; li < CONFIG.LANES; li++) {
    const x = m + laneW * li - 2.5;
    for (let y = -period + shift; y < CONFIG.HEIGHT + period; y += period) {
      roundRect(x, y, 5, dash, 2.5);
      ctx.fill();
    }
  }
}

function drawCandyEdge(x, w) {
  const seg = 26;
  const total = seg * 2;
  const off = game.scroll % total;

  let i = 0;
  for (let y = -total + off; y < CONFIG.HEIGHT + total; y += seg, i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ff3d68' : '#ffffff';
    ctx.fillRect(x, y, w, seg + 1);
  }
}

function drawCars() {
  for (const car of traffic) {
    drawCar(car.x, car.y, car.w, car.h, car.color);
  }
  drawCar(player.x, player.y, player.w, player.h, CONFIG.PLAYER.COLOR, true);
}

function drawCar(x, y, w, h, color, isPlayer = false) {
  // Sombra
  ctx.fillStyle = 'rgba(74, 18, 89, 0.32)';
  roundRect(x + 3, y + 6, w, h, 11);
  ctx.fill();

  // Carrocería con degradé
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, shade(color, -0.22));
  g.addColorStop(0.42, color);
  g.addColorStop(1, shade(color, -0.15));
  ctx.fillStyle = g;
  roundRect(x, y, w, h, 11);
  ctx.fill();

  // Glaseado blanco
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  roundRect(x + w * 0.44, y + h * 0.06, w * 0.12, h * 0.88, 5);
  ctx.fill();

  // Cabina
  ctx.fillStyle = 'rgba(74, 18, 89, 0.35)';
  roundRect(x + w * 0.16, y + h * 0.13, w * 0.68, h * 0.3, 7);
  ctx.fill();

  // Parabrisas
  ctx.fillStyle = '#d6f6ff';
  roundRect(x + w * 0.2, y + h * 0.17, w * 0.6, h * 0.11, 4);
  ctx.fill();

  // Faros
  ctx.fillStyle = '#fff9c4';
  roundRect(x + w * 0.08, y + h * 0.02, w * 0.24, h * 0.05, 2);
  ctx.fill();
  roundRect(x + w * 0.68, y + h * 0.02, w * 0.24, h * 0.05, 2);
  ctx.fill();

  // Ruedas
  ctx.fillStyle = '#2b1040';
  ctx.fillRect(x - 3, y + h * 0.13, 4, h * 0.19);
  ctx.fillRect(x + w - 1, y + h * 0.13, 4, h * 0.19);
  ctx.fillRect(x - 3, y + h * 0.67, 4, h * 0.19);
  ctx.fillRect(x + w - 1, y + h * 0.67, 4, h * 0.19);

  // Insignia con el icono elegido
  if (isPlayer) {
    ctx.save();
    ctx.font = `${Math.round(w * 0.52)}px "Segoe UI Emoji", "Apple Color Emoji", system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(profile.icon, x + w / 2, y + h * 0.31);
    ctx.restore();
  }
}

function drawObstacles() {
  for (const o of obstacles) drawObstacle(o);
}

function drawObstacle(o) {
  const cx = o.x + o.w / 2;

  if (o.kind === 'icecream') {
    // Cono de galleta
    ctx.fillStyle = '#d99a4e';
    ctx.beginPath();
    ctx.moveTo(cx - o.w * 0.34, o.y + o.h * 0.4);
    ctx.lineTo(cx + o.w * 0.34, o.y + o.h * 0.4);
    ctx.lineTo(cx, o.y + o.h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(150, 90, 30, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - o.w * 0.2, o.y + o.h * 0.58);
    ctx.lineTo(cx + o.w * 0.2, o.y + o.h * 0.58);
    ctx.moveTo(cx - o.w * 0.1, o.y + o.h * 0.76);
    ctx.lineTo(cx + o.w * 0.1, o.y + o.h * 0.76);
    ctx.stroke();

    // Bola de helado
    ctx.fillStyle = '#ff9ed4';
    ctx.beginPath();
    ctx.arc(cx, o.y + o.h * 0.3, o.w * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(cx - o.w * 0.14, o.y + o.h * 0.2, o.w * 0.11, 0, Math.PI * 2);
    ctx.fill();

  } else if (o.kind === 'gumdrop') {
    ctx.fillStyle = '#ff2d95';
    ctx.beginPath();
    ctx.moveTo(o.x, o.y + o.h);
    ctx.quadraticCurveTo(o.x - o.w * 0.12, o.y - o.h * 0.2, cx, o.y);
    ctx.quadraticCurveTo(o.x + o.w * 1.12, o.y - o.h * 0.2, o.x + o.w, o.y + o.h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(o.x + o.w * 0.3, o.y + o.h * 0.38, o.w * 0.11, o.h * 0.18, -0.4, 0, Math.PI * 2);
    ctx.fill();

  } else {
    // Charco de sirope de chocolate
    ctx.fillStyle = 'rgba(52, 22, 6, 0.92)';
    ctx.beginPath();
    ctx.ellipse(cx, o.y + o.h / 2, o.w / 2, o.h / 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.ellipse(cx - o.w * 0.16, o.y + o.h * 0.34, o.w * 0.16, o.h * 0.11, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPickups() {
  for (const p of pickups) {
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;

    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, p.w);
    glow.addColorStop(0, 'rgba(255, 230, 102, 0.75)');
    glow.addColorStop(1, 'rgba(255, 230, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, p.w, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(p.y * 0.07) * 0.3);

    const g = ctx.createLinearGradient(-p.w / 2, -p.h / 2, p.w / 2, p.h / 2);
    g.addColorStop(0, '#35e0ff');
    g.addColorStop(0.5, '#c77dff');
    g.addColorStop(1, '#ff4fa3');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fff9c4';
    ctx.beginPath();
    ctx.moveTo(3, -12);
    ctx.lineTo(-7, 2);
    ctx.lineTo(-1, 2);
    ctx.lineTo(-4, 12);
    ctx.lineTo(7, -2);
    ctx.lineTo(1, -2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}

function drawBoostFlames() {
  if (game.boostTimer <= 0) return;

  const baseY = player.y + player.h;
  const cx = player.x + player.w / 2;
  const fire = ['#ffe066', '#ff8c42', '#ff4fa3'];

  for (let i = 0; i < 3; i++) {
    const w = player.w * (0.42 - i * 0.1);
    const h = 18 + Math.random() * 18;
    const x = cx + (i - 1) * player.w * 0.21;
    ctx.fillStyle = i === 1 ? '#ffffff' : fire[(i + 1) % 3];
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, baseY - 5);
    ctx.lineTo(x + w / 2, baseY - 5);
    ctx.lineTo(x, baseY + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBoostFx() {
  if (game.boostTimer <= 0) return;

  const fade = clamp(game.boostTimer / CONFIG.PICKUP.DURATION, 0, 1);
  const rainbow = ['#35e0ff', '#7bed9f', '#ffe066', '#ff4fa3', '#c77dff'];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.5;
  speedLines.forEach((l, i) => {
    ctx.strokeStyle = rainbow[i % rainbow.length];
    ctx.globalAlpha = 0.35 * fade;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(l.x, l.y + l.len);
    ctx.stroke();
  });
  ctx.restore();

  const grad = ctx.createLinearGradient(0, 0, CONFIG.WIDTH, 0);
  grad.addColorStop(0, `rgba(255, 79, 163, ${0.25 * fade})`);
  grad.addColorStop(0.22, 'rgba(255, 79, 163, 0)');
  grad.addColorStop(0.78, 'rgba(53, 224, 255, 0)');
  grad.addColorStop(1, `rgba(53, 224, 255, ${0.25 * fade})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------
   14. HUD
   ------------------------------------------------------------ */
function updateHud() {
  ui.score.textContent = Math.floor(game.score);
  ui.best.textContent = game.best;
  ui.level.textContent = game.level;
  ui.hudIcon.textContent = profile.icon;
  ui.hudName.textContent = profile.name || 'PILOTO';

  const active = game.boostTimer > 0;
  ui.boostBar.classList.toggle('is-active', active);
  ui.boostFill.style.transform = `scaleX(${clamp(game.boostTimer / CONFIG.PICKUP.DURATION, 0, 1)})`;
  ui.score.classList.toggle('is-boost', active);
}

/* ------------------------------------------------------------
   15. UTILIDADES
   ------------------------------------------------------------ */
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function collides(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function playerHitBox() {
  const pad = 6;
  return {
    x: player.x + pad,
    y: player.y + pad,
    w: player.w - pad * 2,
    h: player.h - pad * 2,
  };
}

function roundRect(x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => clamp(Math.round(c + 255 * amt), 0, 255);
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

/* ------------------------------------------------------------
   16. PANTALLAS Y TABLA DE POSICIONES
   ------------------------------------------------------------ */
let currentScreen = 'start';

function showScreen(name) {
  currentScreen = name;
  ui.screenStart.classList.toggle('is-hidden', name !== 'start');
  ui.screenOver.classList.toggle('is-hidden', name !== 'over');
  ui.screenRanking.classList.toggle('is-hidden', name !== 'ranking');
}

function buildIconGrid() {
  ui.iconGrid.innerHTML = '';

  ICONS.forEach((icon) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon' + (icon === profile.icon ? ' is-selected' : '');
    btn.textContent = icon;
    btn.dataset.icon = icon;
    btn.setAttribute('aria-label', 'Piloto ' + icon);

    btn.addEventListener('click', () => {
      profile.icon = icon;
      ui.iconGrid.querySelectorAll('.icon').forEach((el) => {
        el.classList.toggle('is-selected', el.dataset.icon === icon);
      });
      ui.hudIcon.textContent = icon;
      Sound.init();
      Sound.play('pickup');
    });

    ui.iconGrid.appendChild(btn);
  });
}

function onStartClick() {
  const name = ui.nameInput.value.trim().slice(0, 12);

  if (!name) {
    ui.nameInput.classList.add('is-error');
    setTimeout(() => ui.nameInput.classList.remove('is-error'), 700);
    ui.nameInput.focus();
    return;
  }

  profile.name = name;
  saveProfile(profile);

  ui.hudName.textContent = profile.name;
  ui.hudIcon.textContent = profile.icon;

  startGame();
}

function openRanking() {
  renderRanking(ui.rankPanel);
  showScreen('ranking');
}

function renderRanking(container, limit) {
  const list = Ranking.sorted().slice(0, limit || Ranking.list.length);

  if (!list.length) {
    container.innerHTML =
      '<p class="rank__empty">Todavía no hay marcas.<br />¡Sé el primero en la pista!</p>';
    return;
  }

  const medals = ['🥇', '🥈', '🥉'];
  const me = String(profile.name).trim().toLowerCase();

  const rows = list.map((e, i) => {
    const isMe = e.key === me;
    return (
      `<tr class="${isMe ? 'is-me' : ''}">` +
        `<td class="rank__pos">${medals[i] || i + 1}</td>` +
        `<td class="rank__who"><span class="rank__icon">${e.icon}</span>${escapeHtml(e.name)}` +
          (isMe ? '<span class="rank__badge">VOS</span>' : '') +
        '</td>' +
        `<td class="rank__pts">${e.best}</td>` +
        `<td class="rank__lvl">${e.level}</td>` +
        `<td class="rank__games">${e.games}</td>` +
      '</tr>'
    );
  }).join('');

  container.innerHTML =
    '<table class="rank__table">' +
      '<thead><tr>' +
        '<th>#</th><th>Piloto</th><th>Puntos</th><th>Niv</th><th>PJ</th>' +
      '</tr></thead>' +
      `<tbody>${rows}</tbody>` +
    '</table>';
}

ui.btnStart.addEventListener('click', onStartClick);
ui.btnOpenRanking.addEventListener('click', openRanking);
ui.btnCloseRanking.addEventListener('click', () => showScreen('start'));
ui.btnAgain.addEventListener('click', startGame);
ui.btnChangePilot.addEventListener('click', () => {
  ui.nameInput.value = profile.name;
  showScreen('start');
  ui.nameInput.focus();
});

/* ------------------------------------------------------------
   17. PERSISTENCIA Y ARRANQUE
   ------------------------------------------------------------ */
function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;

    const p = JSON.parse(raw);
    if (!p || typeof p.name !== 'string' || !p.name.trim()) return null;

    return {
      name: p.name.trim().slice(0, 12),
      icon: ICONS.includes(p.icon) ? p.icon : ICONS[0],
    };
  } catch (e) {
    return null;
  }
}

function saveProfile(p) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: p.name, icon: p.icon }));
  } catch (e) {
    /* sin persistencia: se juega igual */
  }
}

function boot() {
  Ranking.load();

  const saved = loadProfile();
  if (saved) {
    profile.name = saved.name;
    profile.icon = saved.icon;
  }

  buildIconGrid();
  ui.nameInput.value = saved ? saved.name : '';
  ui.hudIcon.textContent = profile.icon;
  ui.hudName.textContent = profile.name || 'PILOTO';

  renderRanking(ui.rankPanel);

  resetEntities();
  updateHud();
  showScreen('start');

  requestAnimationFrame(loop);
}

boot();
