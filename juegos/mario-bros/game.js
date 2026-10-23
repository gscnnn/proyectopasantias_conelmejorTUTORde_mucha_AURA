'use strict';

/* =========================================================
   🍄 SUPER MARIO BROS — clon jugable de plataformas
   ---------------------------------------------------------
   Canvas 256x240 (resolución NES), 27 niveles (9 mundos x 3),
   enemigos, tuberías, bloques, monedas, hongos, flor de fuego
   y bandera. Todo el arte se dibuja con primitivas: no hay
   imágenes ni archivos externos.
   ========================================================= */

/* =========================================================
   1. Configuración
   ========================================================= */

const TILE = 16;
const ROWS = 15;
const VIEW_W = 256;
const VIEW_H = 240;

const GRAVITY = 1500;
const JUMP_SPEED = 375;
const MAX_FALL = 620;
const ACCEL = 820;
const FRICTION = 1500;
const MAX_WALK = 96;
const MAX_RUN = 158;
const ENEMY_SPEED = 26;

const TOTAL_LEVELS = 27;
const SAVE_KEY = 'mariobros.save';

const T = {
  EMPTY: 0,
  GROUND: 1,
  BRICK: 2,
  QUESTION: 3,
  USED: 4,
  PIPE_TL: 5,
  PIPE_TR: 6,
  PIPE_BL: 7,
  PIPE_BR: 8,
  HARD: 9,
};

const SOLID = (t) => t >= 1 && t <= 9;

/* =========================================================
   2. Utilidades
   ========================================================= */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const aabb = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* =========================================================
   3. Guardado
   ========================================================= */

function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw.unlocked === 'number') {
      return {
        unlocked: clamp(Math.round(raw.unlocked), 1, TOTAL_LEVELS),
        best: Math.max(0, Math.round(raw.best || 0)),
        current: clamp(Math.round(raw.current || 0), 0, TOTAL_LEVELS - 1),
      };
    }
  } catch (e) {
    /* datos rotos: empezamos de cero */
  }
  return { unlocked: 1, best: 0, current: 0 };
}

let save = loadSave();

function persist() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (e) {
    /* modo privado */
  }
}

/* =========================================================
   4. Generación de niveles
   ========================================================= */

function generateLevel(index) {
  const rnd = mulberry32(1013 + index * 7919);
  const width = 170 + Math.min(96, index * 3) + Math.floor(rnd() * 16);

  const map = Array.from({ length: ROWS }, () => new Array(width).fill(T.EMPTY));
  const questionItems = new Set();
  const coins = [];
  const enemies = [];
  const decor = { clouds: [], hills: [], bushes: [] };

  /* Suelo */
  for (let x = 0; x < width; x++) {
    map[13][x] = T.GROUND;
    map[14][x] = T.GROUND;
  }

  const groundAt = (x) => x >= 0 && x < width && map[13][x] === T.GROUND;

  /* Pozos */
  const pitCount = Math.min(7, 1 + Math.floor(index / 4));
  const pits = [];
  let cursor = 26;

  for (let i = 0; i < pitCount; i++) {
    const w = 2 + Math.floor(rnd() * 3);
    const at = cursor + Math.floor(rnd() * 16);

    if (at + w >= width - 28) break;

    for (let x = at; x < at + w; x++) {
      map[13][x] = T.EMPTY;
      map[14][x] = T.EMPTY;
    }

    pits.push({ x: at, w });

    for (let k = 0; k < w; k++) {
      coins.push({
        x: (at + k) * TILE + 3,
        y: 9 * TILE - Math.abs(k - (w - 1) / 2) * 7 - 4,
        taken: false,
      });
    }

    cursor = at + w + 10;
  }

  /* Zona libre alrededor de los pozos: sin bloques que impidan saltar */
  const nearPit = (x) => pits.some((p) => x >= p.x - 4 && x <= p.x + p.w + 2);

  /* Tuberías (nunca pegadas a un pozo: hay que poder tomar impulso y aterrizar) */
  const pipeCount = Math.min(4, 1 + Math.floor(rnd() * 2) + Math.floor(index / 6));
  const nearPitPipe = (x) =>
    pits.some((p) => x + 1 >= p.x - 4 && x <= p.x + p.w + 6);

  const pipeSpans = [];

  let px = 18;
  let colocadas = 0;
  let intentos = 0;

  while (colocadas < pipeCount && intentos < 50) {
    intentos++;

    const h = 2 + Math.floor(rnd() * 3);
    const at = px + 12 + Math.floor(rnd() * 18);

    if (at > width - 34) break;
    if (!groundAt(at) || !groundAt(at + 1)) {
      px = at;
      continue;
    }

    if (nearPitPipe(at)) {
      px = at;
      continue;
    }

    const top = 13 - h;
    map[top][at] = T.PIPE_TL;
    map[top][at + 1] = T.PIPE_TR;
    for (let y = top + 1; y < 13; y++) {
      map[y][at] = T.PIPE_BL;
      map[y][at + 1] = T.PIPE_BR;
    }

    if (index >= 3 && rnd() < 0.55) {
      enemies.push({
        type: 'piranha',
        x: at * TILE + 1,
        y: top * TILE,
        pipeTop: top * TILE,
        phase: rnd() * Math.PI * 2,
      });
    }

    colocadas++;
    pipeSpans.push({ x: at, w: 2 });
    px = at + 2;
  }

  /* Sin bloques sobre la aproximación a una tubería: la taparían el salto */
  const nearPipe = (x) =>
    pipeSpans.some((p) => x >= p.x - 5 && x <= p.x + p.w + 1);

  /* Bloques */
  const clusters = 2 + Math.floor(rnd() * 3);

  for (let i = 0; i < clusters; i++) {
    const at = 14 + Math.floor(rnd() * Math.max(1, width - 54));
    const row = rnd() < 0.72 ? 9 : 7;
    const len = 3 + Math.floor(rnd() * 3);

    for (let k = 0; k < len; k++) {
      const x = at + k;
      if (x >= width - 26) break;
      if (map[row][x] !== T.EMPTY) continue;
      if (nearPit(x)) continue;
      if (nearPipe(x)) continue;

      const r = rnd();
      if (r < 0.45) {
        map[row][x] = T.BRICK;
      } else {
        map[row][x] = T.QUESTION;
        questionItems.add(x + ',' + row);
      }
    }

    // Monedas sobre el grupo (solo si el grupo está bajo)
    if (row === 9) {
      for (let k = 0; k < len; k += 2) {
        const x = at + k;
        if (x < width - 26 && map[row - 1][x] === T.EMPTY) {
          coins.push({ x: x * TILE + 4, y: (row - 1) * TILE + 2, taken: false });
        }
      }
    }
  }

  /* Escalera final */
  const stairX = width - 18;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j <= i; j++) {
      map[12 - j][stairX + i] = T.HARD;
    }
  }

  /* Enemigos */
  const enemyCount = Math.min(16, 4 + Math.floor(index * 0.7));

  for (let i = 0; i < enemyCount; i++) {
    const tx = 12 + Math.floor(rnd() * Math.max(1, width - 34));

    if (!groundAt(tx)) continue;
    if (map[12][tx] !== T.EMPTY) continue; // dentro de una tubería

    const type = index >= 2 && rnd() < 0.34 ? 'koopa' : 'goomba';
    const h = type === 'koopa' ? 22 : 14;

    enemies.push({
      type,
      x: tx * TILE + 1,
      y: 13 * TILE - h,
      dir: rnd() < 0.5 ? -1 : 1,
    });
  }

  /* Decoración */
  for (let i = 0; i < 12; i++) {
    decor.clouds.push({ x: rnd() * width * TILE, y: 18 + rnd() * 62, s: 0.7 + rnd() * 0.7 });
  }
  for (let i = 0; i < 8; i++) {
    decor.hills.push({ x: rnd() * width * TILE, s: 0.7 + rnd() * 0.6 });
  }
  for (let i = 0; i < 12; i++) {
    decor.bushes.push({ x: rnd() * width * TILE, s: 0.6 + rnd() * 0.6 });
  }

  return {
    index,
    width,
    map,
    coins,
    enemies,
    decor,
    questionItems,
    spawn: { x: 3 * TILE, y: 13 * TILE - 15 },
    flagX: (width - 8) * TILE,
    time: 300 + Math.floor(index / 3) * 20,
    world: Math.floor(index / 3) + 1,
    stage: (index % 3) + 1,
  };
}

const levelName = (index) => {
  const w = Math.floor(index / 3) + 1;
  const s = (index % 3) + 1;
  return `${w}-${s}`;
};

/* =========================================================
   5. Estado
   ========================================================= */

const game = {
  screen: 'start', // start | select | playing | paused | result
  levelIndex: 0,
  level: null,
  player: null,
  enemies: [],
  items: [],
  fireballs: [],
  particles: [],
  texts: [],
  bumps: [],
  coins: [],
  camera: 0,
  score: 0,
  coinCount: 0,
  lives: 3,
  time: 300,
  frame: 0,
  intro: 0,
  keys: {},
  jumpQueued: false,
  fireQueued: false,
  last: 0,
  shake: 0,
};

/* =========================================================
   6. DOM
   ========================================================= */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const ui = {
  hudWorld: document.getElementById('hudWorld'),
  hudScore: document.getElementById('hudScore'),
  hudCoins: document.getElementById('hudCoins'),
  hudLives: document.getElementById('hudLives'),
  hudTime: document.getElementById('hudTime'),
  startBest: document.getElementById('startBest'),
  levelGrid: document.getElementById('levelGrid'),
  screenStart: document.getElementById('screenStart'),
  screenSelect: document.getElementById('screenSelect'),
  screenPause: document.getElementById('screenPause'),
  screenResult: document.getElementById('screenResult'),
  resultTitle: document.getElementById('resultTitle'),
  resultText: document.getElementById('resultText'),
  resultActions: document.getElementById('resultActions'),
  btnMute: document.getElementById('btnMute'),
};

function hideScreens() {
  [ui.screenStart, ui.screenSelect, ui.screenPause, ui.screenResult].forEach((el) => {
    el.classList.add('is-hidden');
  });
}

function showScreen(el) {
  hideScreens();
  if (el) el.classList.remove('is-hidden');
}

function updateHud() {
  if (!game.level) return;
  const lvl = game.level;
  ui.hudWorld.textContent = `${lvl.world}-${lvl.stage}`;
  ui.hudScore.textContent = String(game.score).padStart(6, '0');
  ui.hudCoins.textContent = '×' + String(game.coinCount).padStart(2, '0');
  ui.hudLives.textContent = '×' + game.lives;
  ui.hudTime.textContent = String(Math.max(0, Math.ceil(game.time)));
}

/* =========================================================
   7. Jugador y entidades
   ========================================================= */

function makePlayer(x, y) {
  return {
    x,
    y,
    w: 13,
    h: 15,
    vx: 0,
    vy: 0,
    onGround: false,
    facing: 1,
    state: 'small',
    invuln: 0,
    jumping: false,
    anim: 0,
    alive: true,
  };
}

function setPlayerState(p, state) {
  const wasBig = p.state !== 'small';
  const isBig = state !== 'small';

  if (isBig && !wasBig) {
    p.y -= 11;
    p.h = 26;
  } else if (!isBig && wasBig) {
    p.y += 11;
    p.h = 15;
  }

  p.state = state;
}

function makeEnemy(data) {
  if (data.type === 'piranha') {
    return {
      type: 'piranha',
      x: data.x,
      y: data.y,
      w: 14,
      h: 22,
      pipeTop: data.pipeTop,
      t: data.phase || 0,
      vx: 0,
      vy: 0,
      visible: false,
      alive: true,
    };
  }

  if (data.type === 'koopa') {
    return {
      type: 'koopa',
      x: data.x,
      y: data.y,
      w: 14,
      h: 22,
      vx: (data.dir || -1) * ENEMY_SPEED,
      vy: 0,
      onGround: false,
      shell: false,
      alive: true,
      squash: 0,
    };
  }

  return {
    type: 'goomba',
    x: data.x,
    y: data.y,
    w: 14,
    h: 14,
    vx: (data.dir || -1) * ENEMY_SPEED,
    vy: 0,
    onGround: false,
    alive: true,
    squash: 0,
  };
}

function makeItem(type, tx, ty) {
  return {
    type,
    x: tx * TILE + 2,
    y: ty * TILE + 2,
    w: 13,
    h: 13,
    vx: type === 'mushroom' || type === 'flower' ? 42 : 0,
    vy: 0,
    emerge: 0.7,
    baseY: ty * TILE + 2,
    alive: true,
  };
}

function addText(x, y, text) {
  game.texts.push({ x, y, text, life: 0.8 });
}

function addParticle(x, y, vx, vy, color, size) {
  game.particles.push({ x, y, vx, vy, color, size, life: 0.9 });
}

function addBump(tx, ty) {
  game.bumps.push({ tx, ty, t: 0 });
}

/* =========================================================
   8. Entrada
   ========================================================= */

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
    e.preventDefault();
  }

  game.keys[e.code] = true;

  if (e.repeat) return;

  Sound.unlock();

  const jumpKey = ['Space', 'KeyZ', 'ArrowUp', 'KeyW'].includes(e.code);
  const fireKey = ['KeyX', 'ShiftLeft', 'ShiftRight'].includes(e.code);

  if (jumpKey) {
    game.jumpQueued = true;
    if (game.screen === 'start') startLevel(save.current);
  }

  if (fireKey) game.fireQueued = true;

  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (e.code === 'KeyM') toggleMute();
});

window.addEventListener('keyup', (e) => {
  game.keys[e.code] = false;
});

/* Controles táctiles */
document.querySelectorAll('.touch__btn').forEach((btn) => {
  const key = btn.dataset.key;
  const code =
    key === 'left' ? 'ArrowLeft' :
    key === 'right' ? 'ArrowRight' :
    key === 'jump' ? 'Space' : 'KeyX';

  const press = (e) => {
    e.preventDefault();
    Sound.unlock();
    game.keys[code] = true;
    if (key === 'jump') game.jumpQueued = true;
    if (key === 'run') game.fireQueued = true;
    if (game.screen === 'start') startLevel(save.current);
  };

  const release = (e) => {
    e.preventDefault();
    game.keys[code] = false;
  };

  btn.addEventListener('touchstart', press, { passive: false });
  btn.addEventListener('touchend', release, { passive: false });
  btn.addEventListener('touchcancel', release, { passive: false });
  btn.addEventListener('mousedown', press);
  btn.addEventListener('mouseup', release);
  btn.addEventListener('mouseleave', release);
});

/* =========================================================
   9. Ciclo de partida
   ========================================================= */

function startLevel(index) {
  index = clamp(index, 0, TOTAL_LEVELS - 1);
  game.levelIndex = index;

  const lvl = generateLevel(index);
  game.level = lvl;
  game.coins = lvl.coins.map((c) => ({ ...c }));
  game.enemies = lvl.enemies.map(makeEnemy);
  game.items = [];
  game.fireballs = [];
  game.particles = [];
  game.texts = [];
  game.bumps = [];
  game.time = lvl.time;
  game.camera = 0;
  game.intro = 1.6;
  game.player = makePlayer(lvl.spawn.x, lvl.spawn.y);
  game.screen = 'playing';
  game.shake = 0;

  save.current = index;
  persist();

  hideScreens();
  updateHud();
  Sound.startMusic();
}

function togglePause() {
  if (game.screen === 'playing') {
    game.screen = 'paused';
    Sound.stopMusic();
    showScreen(ui.screenPause);
  } else if (game.screen === 'paused') {
    game.screen = 'playing';
    hideScreens();
    Sound.startMusic();
  }
}

function loseLife() {
  game.lives -= 1;
  game.player.alive = false;
  game.player.vy = -320;
  game.player.vx = 0;
  game.deathTimer = 1.8;
  Sound.stopMusic();
  Sound.play('die');
}

function respawn() {
  if (game.lives <= 0) {
    game.screen = 'result';
    save.best = Math.max(save.best, game.score);
    persist();
    showResult(
      'GAME OVER',
      `Llegaste al mundo <b>${levelName(game.levelIndex)}</b> con <b>${game.score}</b> puntos.`,
      [
        { label: 'REINTENTAR NIVEL', cls: 'btn--play', fn: () => { game.lives = 3; startLevel(game.levelIndex); } },
        { label: 'ELEGIR NIVEL', cls: 'btn--ghost', fn: openLevelSelect },
      ]
    );
    return;
  }

  startLevel(game.levelIndex);
}

function completeLevel() {
  if (game.screen !== 'playing') return;

  const bonus = Math.floor(game.time) * 10;
  game.score += bonus;
  game.screen = 'result';

  save.unlocked = Math.max(save.unlocked, Math.min(TOTAL_LEVELS, game.levelIndex + 2));
  save.best = Math.max(save.best, game.score);
  save.current = Math.min(TOTAL_LEVELS - 1, game.levelIndex + 1);
  persist();

  Sound.stopMusic();
  Sound.play('clear');

  const isLast = game.levelIndex >= TOTAL_LEVELS - 1;

  if (isLast) {
    showResult(
      '¡COMPLETASTE LOS 27 NIVELES!',
      `Puntaje final: <b>${game.score}</b><br>¡Gracias por jugar, ${'campeón'}!`,
      [{ label: 'VOLVER A JUGAR', cls: 'btn--play', fn: () => { game.score = 0; game.coinCount = 0; game.lives = 3; startLevel(0); } }]
    );
    return;
  }

  showResult(
    `MUNDO ${levelName(game.levelIndex)} COMPLETO`,
    `Bonus de tiempo: <b>+${bonus}</b><br>Puntaje: <b>${game.score}</b>`,
    [
      {
        label: 'SIGUIENTE NIVEL',
        cls: 'btn--play',
        fn: () => startLevel(game.levelIndex + 1),
      },
      { label: 'ELEGIR NIVEL', cls: 'btn--ghost', fn: openLevelSelect },
    ]
  );
}

function showResult(title, text, buttons) {
  ui.resultTitle.textContent = title;
  ui.resultText.innerHTML = text;
  ui.resultActions.innerHTML = '';

  buttons.forEach((b) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `btn ${b.cls || 'btn--ghost'}`;
    el.textContent = b.label;
    el.addEventListener('click', b.fn);
    ui.resultActions.appendChild(el);
  });

  showScreen(ui.screenResult);
}

/* =========================================================
   10. Selección de nivel
   ========================================================= */

function openLevelSelect() {
  game.screen = 'select';
  Sound.stopMusic();
  buildLevelGrid();
  showScreen(ui.screenSelect);
}

function buildLevelGrid() {
  ui.levelGrid.innerHTML = '';

  for (let i = 0; i < TOTAL_LEVELS; i++) {
    const unlocked = i < save.unlocked;
    const done = i < save.unlocked - 1;
    const btn = document.createElement('button');

    btn.type = 'button';
    btn.className = 'level' + (unlocked ? '' : ' is-locked') + (done ? ' is-done' : '');
    btn.textContent = unlocked ? levelName(i) : '🔒';
    btn.disabled = !unlocked;
    btn.title = unlocked ? `Jugar ${levelName(i)}` : 'Todavía bloqueado';

    if (unlocked) {
      btn.addEventListener('click', () => {
        /* Elegir nivel arranca una partida nueva desde cero */
        game.score = 0;
        game.coinCount = 0;
        game.lives = 3;
        startLevel(i);
      });
    }

    ui.levelGrid.appendChild(btn);
  }
}

/* =========================================================
   11. Update
   ========================================================= */

function update(dt) {
  game.frame += 1;

  game.bumps.forEach((b) => (b.t += dt * 4));
  game.bumps = game.bumps.filter((b) => b.t < 1);

  if (game.screen !== 'playing') return;

  if (game.intro > 0) game.intro -= dt;
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 3);

  updatePlayer(dt);
  updateEnemies(dt);
  updateItems(dt);
  updateFireballs(dt);
  updateParticles(dt);
  updateCoins(dt);
  updateCamera();
  updateTimer(dt);
  updateHud();
}

function updatePlayer(dt) {
  const p = game.player;
  if (!p) return;

  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);

  /* Muerte: sale volando y cae */
  if (!p.alive) {
    p.vy = Math.min(p.vy + GRAVITY * dt, MAX_FALL);
    p.y += p.vy * dt;
    game.deathTimer = (game.deathTimer || 0) - dt;
    if (game.deathTimer <= 0) respawn();
    return;
  }

  const K = game.keys;
  const left = K.ArrowLeft || K.KeyA;
  const right = K.ArrowRight || K.KeyD;
  const run = K.ShiftLeft || K.ShiftRight || K.KeyX;
  const dir = (right ? 1 : 0) - (left ? 1 : 0);

  /* Salto */
  if (game.jumpQueued && p.onGround) {
    p.vy = -JUMP_SPEED;
    p.onGround = false;
    p.jumping = true;
    Sound.play('jump');
  }
  game.jumpQueued = false;

  /* Disparo */
  if (game.fireQueued && p.state === 'fire' && game.fireballs.length < 2) {
    game.fireballs.push({
      x: p.x + (p.facing > 0 ? p.w : -6),
      y: p.y + (p.state === 'small' ? 4 : 10),
      w: 6,
      h: 6,
      vx: p.facing * 230,
      vy: 40,
      alive: true,
    });
    Sound.play('fireball');
  }
  game.fireQueued = false;

  /* Movimiento horizontal */
  if (dir !== 0) {
    p.vx += dir * ACCEL * dt;
    const max = run ? MAX_RUN : MAX_WALK;
    p.vx = clamp(p.vx, -max, max);
    p.facing = dir;
    p.anim += Math.abs(p.vx) * dt * 0.14;
  } else {
    const f = FRICTION * dt;
    if (Math.abs(p.vx) <= f) p.vx = 0;
    else p.vx -= Math.sign(p.vx) * f;
  }

  /* Gravedad (salto variable) */
  const holdingJump = K.Space || K.KeyZ || K.ArrowUp || K.KeyW;
  const g = p.vy < 0 && holdingJump && p.jumping ? GRAVITY * 0.55 : GRAVITY;

  p.vy = Math.min(p.vy + g * dt, MAX_FALL);
  if (p.vy >= 0) p.jumping = false;

  p.onGround = false;
  movePlayerX(p, dt);
  movePlayerY(p, dt);

  /* Caída al vacío */
  if (p.y > VIEW_H + 24) {
    loseLife();
  }
}

function movePlayerX(p, dt) {
  p.x += p.vx * dt;

  const top = Math.floor(p.y / TILE);
  const bottom = Math.floor((p.y + p.h - 1) / TILE);

  if (p.vx > 0) {
    const tx = Math.floor((p.x + p.w) / TILE);
    for (let ty = top; ty <= bottom; ty++) {
      if (isSolidTile(tx, ty)) {
        p.x = tx * TILE - p.w - 0.01;
        p.vx = 0;
        break;
      }
    }
  } else if (p.vx < 0) {
    const tx = Math.floor(p.x / TILE);
    for (let ty = top; ty <= bottom; ty++) {
      if (isSolidTile(tx, ty)) {
        p.x = (tx + 1) * TILE + 0.01;
        p.vx = 0;
        break;
      }
    }
  }

  if (p.x < 0) {
    p.x = 0;
    p.vx = 0;
  }
}

function movePlayerY(p, dt) {
  p.y += p.vy * dt;

  const left = Math.floor(p.x / TILE);
  const right = Math.floor((p.x + p.w - 1) / TILE);

  if (p.vy > 0) {
    const ty = Math.floor((p.y + p.h) / TILE);
    for (let tx = left; tx <= right; tx++) {
      if (isSolidTile(tx, ty)) {
        p.y = ty * TILE - p.h;
        p.vy = 0;
        p.onGround = true;
        break;
      }
    }
  } else if (p.vy < 0) {
    const ty = Math.floor(p.y / TILE);
    for (let tx = left; tx <= right; tx++) {
      if (isSolidTile(tx, ty)) {
        p.y = (ty + 1) * TILE;
        p.vy = 0;
        hitBlock(tx, ty);
        break;
      }
    }
  }
}

function isSolidTile(tx, ty) {
  const lvl = game.level;
  if (!lvl) return false;
  if (tx < 0 || tx >= lvl.width) return true; // paredes del nivel
  if (ty < 0 || ty >= ROWS) return false;
  return SOLID(lvl.map[ty][tx]);
}

/* ---------------- Bloques ---------------- */

function hitBlock(tx, ty) {
  const lvl = game.level;
  const t = lvl.map[ty][tx];
  if (t === T.EMPTY) return;

  const p = game.player;

  if (t === T.QUESTION) {
    lvl.map[ty][tx] = T.USED;
    addBump(tx, ty);

    if (lvl.questionItems.has(tx + ',' + ty)) {
      const type = p.state === 'small' ? 'mushroom' : 'flower';
      game.items.push(makeItem(type, tx, ty - 1));
      Sound.play('powerup');
    } else {
      game.coinCount += 1;
      game.score += 200;
      addText(tx * TILE + 2, ty * TILE - 6, '200');
      addParticle(tx * TILE + 8, ty * TILE - 2, 0, -180, '#fcd800', 5);
      Sound.play('coin');
    }
    return;
  }

  if (t === T.BRICK) {
    if (p.state !== 'small') {
      lvl.map[ty][tx] = T.EMPTY;
      game.score += 50;
      for (let i = 0; i < 6; i++) {
        addParticle(
          tx * TILE + 8,
          ty * TILE + 8,
          (Math.random() - 0.5) * 220,
          -120 - Math.random() * 140,
          '#c84c0c',
          4
        );
      }
      Sound.play('brick');
    } else {
      addBump(tx, ty);
      Sound.play('bump');
    }
  }
}

/* ---------------- Enemigos ---------------- */

function updateEnemies(dt) {
  const lvl = game.level;
  const p = game.player;

  game.enemies.forEach((e) => {
    if (!e.alive) return;

    if (e.type === 'piranha') {
      e.t += dt * 1.7;
      const cycle = (Math.sin(e.t) + 1) / 2;
      e.visible = cycle > 0.08;
      e.y = e.pipeTop - 22 * cycle;
      return;
    }

    if (e.squash > 0) {
      e.squash -= dt;
      if (e.squash <= 0) e.alive = false;
      return;
    }

    /* Movimiento */
    if (e.shell) {
      e.vx = e.shellVx || 0;
    }

    if (e.vx !== 0) {
      e.x += e.vx * dt;
      const dir = Math.sign(e.vx);
      const edgeX = dir > 0 ? e.x + e.w : e.x;
      const tx = Math.floor(edgeX / TILE);
      const top = Math.floor(e.y / TILE);
      const bottom = Math.floor((e.y + e.h - 1) / TILE);

      for (let ty = top; ty <= bottom; ty++) {
        if (isSolidTile(tx, ty)) {
          if (e.shell) {
            e.shellVx = -e.shellVx;
            e.x = dir > 0 ? tx * TILE - e.w : (tx + 1) * TILE;
            Sound.play('bump');
          } else {
            e.vx = -e.vx;
            e.x = dir > 0 ? tx * TILE - e.w : (tx + 1) * TILE;
          }
          break;
        }
      }
    }

    /* Gravedad */
    e.vy = Math.min(e.vy + GRAVITY * dt, MAX_FALL);
    e.y += e.vy * dt;

    if (e.vy > 0) {
      const ty = Math.floor((e.y + e.h) / TILE);
      const left = Math.floor(e.x / TILE);
      const right = Math.floor((e.x + e.w - 1) / TILE);
      for (let tx = left; tx <= right; tx++) {
        if (isSolidTile(tx, ty)) {
          e.y = ty * TILE - e.h;
          e.vy = 0;
          break;
        }
      }
    }

    /* Caparazón girando: mata a otros enemigos */
    if (e.shell && Math.abs(e.shellVx || 0) > 1) {
      game.enemies.forEach((other) => {
        if (other === e || !other.alive || other.type === 'piranha') return;
        if (aabb(e, other)) {
          other.alive = false;
          game.score += 200;
          Sound.play('kick');
        }
      });
    }

    if (e.y > VIEW_H + 40) e.alive = false;

    /* Colisión con el jugador */
    if (!p.alive || p.invuln > 0) return;
    if (e.type === 'piranha' && !e.visible) return;
    if (!aabb(p, e)) return;

    const stomping = p.vy > 0 && p.y + p.h - e.y < 14 && p.y + p.h > e.y;

    if (stomping && e.type !== 'piranha') {
      p.vy = game.keys.Space || game.keys.KeyZ ? -370 : -260;

      if (e.type === 'koopa' && !e.shell) {
        e.shell = true;
        e.y += e.h - 14;
        e.h = 14;
        e.shellVx = 0;
        e.vx = 0;
      } else if (e.type === 'koopa' && e.shell && Math.abs(e.shellVx || 0) < 1) {
        e.shellVx = p.x < e.x ? 190 : -190;
        Sound.play('kick');
      } else {
        e.squash = 0.35;
        Sound.play('stomp');
      }

      game.score += 100;
      addText(e.x, e.y - 6, '100');
      return;
    }

    /* Patear caparazón quieto */
    if (e.type === 'koopa' && e.shell && Math.abs(e.shellVx || 0) < 1) {
      e.shellVx = p.x < e.x ? 190 : -190;
      game.score += 100;
      Sound.play('kick');
      return;
    }

    hurtPlayer();
  });

  game.enemies = game.enemies.filter((e) => e.alive || e.squash > 0);
}

function hurtPlayer() {
  const p = game.player;
  if (!p.alive || p.invuln > 0) return;

  if (p.state === 'small') {
    loseLife();
  } else {
    setPlayerState(p, 'small');
    p.invuln = 2;
    Sound.play('powerdown');
  }
}

/* ---------------- Ítems ---------------- */

function updateItems(dt) {
  const p = game.player;

  game.items.forEach((it) => {
    if (!it.alive) return;

    if (it.emerge > 0) {
      it.emerge -= dt;
      it.y -= 22 * dt;
      return;
    }

    if (it.type === 'mushroom') {
      it.vx = 55;
      it.x += it.vx * dt;

      const dir = Math.sign(it.vx);
      const tx = Math.floor((dir > 0 ? it.x + it.w : it.x) / TILE);
      const top = Math.floor(it.y / TILE);
      const bottom = Math.floor((it.y + it.h - 1) / TILE);
      for (let ty = top; ty <= bottom; ty++) {
        if (isSolidTile(tx, ty)) {
          it.vx = -it.vx;
          it.x = dir > 0 ? tx * TILE - it.w : (tx + 1) * TILE;
          break;
        }
      }

      it.vy = Math.min(it.vy + GRAVITY * dt, MAX_FALL);
      it.y += it.vy * dt;

      const ty = Math.floor((it.y + it.h) / TILE);
      const left = Math.floor(it.x / TILE);
      const right = Math.floor((it.x + it.w - 1) / TILE);
      for (let txi = left; txi <= right; txi++) {
        if (isSolidTile(txi, ty)) {
          it.y = ty * TILE - it.h;
          it.vy = 0;
          break;
        }
      }
    }

    if (it.y > VIEW_H + 20) it.alive = false;

    if (p.alive && aabb(p, it)) {
      it.alive = false;
      game.score += 1000;
      Sound.play('powerup');

      if (it.type === 'mushroom') {
        if (p.state === 'small') setPlayerState(p, 'super');
      } else {
        setPlayerState(p, 'fire');
      }
    }
  });

  game.items = game.items.filter((it) => it.alive);
}

/* ---------------- Bolas de fuego ---------------- */

function updateFireballs(dt) {
  game.fireballs.forEach((f) => {
    if (!f.alive) return;

    f.x += f.vx * dt;
    f.vy = Math.min(f.vy + GRAVITY * 0.8 * dt, 420);
    f.y += f.vy * dt;

    /* Rebote en el suelo */
    const ty = Math.floor((f.y + f.h) / TILE);
    const tx = Math.floor((f.x + f.w / 2) / TILE);
    if (f.vy > 0 && isSolidTile(tx, ty)) {
      f.y = ty * TILE - f.h;
      f.vy = -240;
    }

    if (f.x < -16 || f.x > game.level.width * TILE + 16 || f.y > VIEW_H + 20) {
      f.alive = false;
    }

    game.enemies.forEach((e) => {
      if (!e.alive || e.type === 'piranha') return;
      if (!aabb(f, e)) return;
      e.alive = false;
      f.alive = false;
      game.score += 100;
      Sound.play('kick');
      for (let i = 0; i < 4; i++) {
        addParticle(e.x + 7, e.y + 7, (Math.random() - 0.5) * 160, -Math.random() * 120, '#ffb000', 3);
      }
    });
  });

  game.fireballs = game.fireballs.filter((f) => f.alive);
}

/* ---------------- Monedas / partículas / textos ---------------- */

function updateCoins() {
  const p = game.player;
  if (!p || !p.alive) return;

  game.coins.forEach((c) => {
    if (c.taken) return;
    if (
      p.x < c.x + 10 &&
      p.x + p.w > c.x &&
      p.y < c.y + 14 &&
      p.y + p.h > c.y
    ) {
      c.taken = true;
      game.coinCount += 1;
      game.score += 200;
      addText(c.x, c.y - 4, '200');
      Sound.play('coin');
    }
  });
}

function updateParticles(dt) {
  game.particles.forEach((pt) => {
    pt.vy += GRAVITY * 0.7 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  });
  game.particles = game.particles.filter((pt) => pt.life > 0);

  game.texts.forEach((t) => {
    t.y -= 26 * dt;
    t.life -= dt;
  });
  game.texts = game.texts.filter((t) => t.life > 0);
}

function updateCamera() {
  const p = game.player;
  const maxCam = game.level.width * TILE - VIEW_W;
  const target = p.x - VIEW_W * 0.42;
  game.camera = clamp(target, 0, Math.max(0, maxCam));
}

function updateTimer(dt) {
  game.time -= dt * 2.5;

  if (game.time <= 0) {
    game.time = 0;
    if (game.player.alive) loseLife();
    return;
  }

  /* Bandera */
  if (game.player.alive && game.player.x + game.player.w >= game.level.flagX) {
    completeLevel();
  }
}

/* =========================================================
   12. Render
   ========================================================= */

const C = {
  sky: '#5c94fc',
  brick: '#c84c0c',
  brickLight: '#e07a2c',
  brickDark: '#8a3008',
  black: '#000000',
  green: '#00a800',
  greenLight: '#80d010',
  greenDark: '#006000',
  question: '#e39d25',
  questionDark: '#b8761a',
  gold: '#fcd800',
  white: '#ffffff',
  tan: '#fcd8a8',
  skin: '#fbc99d',
  red: '#e52521',
  blue: '#2b53d8',
  brown: '#6b3a12',
};

function px(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function render() {
  const lvl = game.level;
  if (!lvl) return;

  const cam = Math.round(game.camera);
  const shake = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 6 : 0;

  ctx.save();
  ctx.translate(Math.round(shake), 0);

  px(0, 0, VIEW_W, VIEW_H, C.sky);

  drawBackground(cam);

  const startX = Math.max(0, Math.floor(cam / TILE) - 1);
  const endX = Math.min(lvl.width - 1, Math.ceil((cam + VIEW_W) / TILE) + 1);

  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = startX; tx <= endX; tx++) {
      const tile = lvl.map[ty][tx];
      if (!tile) continue;

      let off = 0;
      const bump = game.bumps.find((b) => b.tx === tx && b.ty === ty);
      if (bump) off = -Math.sin(bump.t * Math.PI) * 7;

      drawTile(tile, tx * TILE - cam, ty * TILE + off);
    }
  }

  drawFlag(cam);
  drawCoins(cam);
  drawItems(cam);

  game.enemies.forEach((e) => {
    if (e.alive) drawEnemy(e, cam);
  });

  game.fireballs.forEach((f) => drawFireball(f, cam));

  if (game.player) drawPlayer(game.player, cam);

  drawParticles(cam);
  drawTexts(cam);
  drawIntro();

  ctx.restore();
}

/* ---------------- Fondo ---------------- */

function drawBackground(cam) {
  const lvl = game.level;

  lvl.decor.clouds.forEach((cloud) => {
    const x = cloud.x - cam * 0.45;
    if (x < -80 || x > VIEW_W + 80) return;
    drawCloud(x, cloud.y, cloud.s);
  });

  lvl.decor.hills.forEach((hill) => {
    const x = hill.x - cam * 0.7;
    if (x < -120 || x > VIEW_W + 120) return;
    drawHill(x, 13 * TILE, hill.s);
  });

  lvl.decor.bushes.forEach((bush) => {
    const x = bush.x - cam * 0.85;
    if (x < -60 || x > VIEW_W + 60) return;
    drawBush(x, 13 * TILE, bush.s);
  });
}

function drawCloud(x, y, s) {
  const g = Math.round(10 * s);
  px(x, y + g * 0.4, g * 3, g * 0.9, C.white);
  px(x + g * 0.5, y, g * 1.4, g * 1.2, C.white);
  px(x + g * 1.6, y + g * 0.15, g * 1.1, g * 1.05, C.white);
}

function drawHill(x, groundY, s) {
  const w = Math.round(56 * s);
  const h = Math.round(40 * s);

  ctx.fillStyle = C.green;
  ctx.beginPath();
  ctx.moveTo(x, groundY);
  ctx.lineTo(x + w / 2, groundY - h);
  ctx.lineTo(x + w, groundY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = C.greenLight;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, groundY - h);
  ctx.lineTo(x + w * 0.68, groundY - h * 0.55);
  ctx.lineTo(x + w * 0.55, groundY - h * 0.55);
  ctx.lineTo(x + w * 0.4, groundY);
  ctx.lineTo(x + w * 0.32, groundY);
  ctx.closePath();
  ctx.fill();

  px(x + w * 0.36, groundY - h * 0.28, 4, 4, C.greenDark);
  px(x + w * 0.56, groundY - h * 0.34, 4, 4, C.greenDark);
}

function drawBush(x, groundY, s) {
  const w = Math.round(46 * s);
  const h = Math.round(18 * s);
  px(x, groundY - h, w, h, C.green);
  px(x + w * 0.12, groundY - h - h * 0.55, w * 0.34, h * 1.1, C.green);
  px(x + w * 0.44, groundY - h - h * 0.85, w * 0.3, h * 1.4, C.green);
  px(x + w * 0.74, groundY - h - h * 0.4, w * 0.26, h * 1.1, C.green);
  px(x + w * 0.18, groundY - h * 0.7, 3, 3, C.greenLight);
  px(x + w * 0.5, groundY - h * 1.2, 3, 3, C.greenLight);
}

/* ---------------- Tiles ---------------- */

function drawTile(tile, x, y) {
  switch (tile) {
    case T.GROUND:
      drawGroundTile(x, y);
      break;
    case T.BRICK:
      drawBrickTile(x, y);
      break;
    case T.QUESTION:
      drawQuestionTile(x, y);
      break;
    case T.USED:
      drawUsedTile(x, y);
      break;
    case T.PIPE_TL:
    case T.PIPE_TR:
    case T.PIPE_BL:
    case T.PIPE_BR:
      drawPipeTile(tile, x, y);
      break;
    case T.HARD:
      drawHardTile(x, y);
      break;
  }
}

function drawGroundTile(x, y) {
  px(x, y, 16, 16, C.brick);
  px(x, y, 16, 1, C.black);
  px(x, y + 1, 16, 2, C.brickLight);
  px(x, y + 8, 16, 1, C.black);
  px(x + 7, y + 3, 2, 5, C.black);
  px(x, y + 9, 2, 7, C.black);
  px(x + 14, y + 9, 2, 7, C.black);
}

function drawBrickTile(x, y) {
  px(x, y, 16, 16, C.brick);
  px(x, y, 16, 1, C.black);
  px(x, y + 15, 16, 1, C.black);
  px(x, y, 1, 16, C.black);
  px(x + 15, y, 1, 16, C.black);
  px(x + 1, y + 1, 14, 1, C.brickLight);
  px(x, y + 7, 16, 1, C.black);
  px(x + 7, y + 1, 1, 6, C.black);
  px(x + 3, y + 8, 1, 7, C.black);
  px(x + 11, y + 8, 1, 7, C.black);
}

function drawQuestionTile(x, y) {
  const bright = Math.floor(game.frame / 10) % 2 === 0;
  px(x, y, 16, 16, bright ? C.question : C.questionDark);
  px(x, y, 16, 2, C.black);
  px(x, y + 14, 16, 2, C.black);
  px(x, y, 2, 16, C.black);
  px(x + 14, y, 2, 16, C.black);
  px(x + 3, y + 3, 2, 2, C.black);
  px(x + 11, y + 3, 2, 2, C.black);
  px(x + 3, y + 11, 2, 2, C.black);
  px(x + 11, y + 11, 2, 2, C.black);
  px(x + 5, y + 4, 6, 2, C.white);
  px(x + 10, y + 6, 2, 2, C.white);
  px(x + 8, y + 8, 3, 2, C.white);
  px(x + 7, y + 10, 2, 2, C.white);
  px(x + 7, y + 12, 2, 1, C.white);
}

function drawUsedTile(x, y) {
  px(x, y, 16, 16, '#8a5a20');
  px(x, y, 16, 2, C.black);
  px(x, y + 14, 16, 2, C.black);
  px(x, y, 2, 16, C.black);
  px(x + 14, y, 2, 16, C.black);
  px(x + 4, y + 4, 8, 2, '#a97430');
}

function drawPipeTile(tile, x, y) {
  const isLeft = tile === T.PIPE_TL || tile === T.PIPE_BL;
  const isTop = tile === T.PIPE_TL || tile === T.PIPE_TR;

  px(x, y, 16, 16, C.green);

  if (isLeft) {
    px(x + 1, y, 2, 16, C.greenDark);
    px(x + 3, y, 4, 16, C.greenLight);
  } else {
    px(x + 13, y, 2, 16, C.greenDark);
  }

  if (isTop) {
    if (isLeft) {
      px(x - 2, y, 18, 6, C.green);
      px(x - 2, y, 18, 1, C.greenDark);
      px(x - 2, y + 5, 18, 1, C.greenDark);
      px(x + 1, y + 1, 4, 4, C.greenLight);
      px(x - 2, y, 1, 6, C.greenDark);
    } else {
      px(x, y, 18, 6, C.green);
      px(x, y, 18, 1, C.greenDark);
      px(x, y + 5, 18, 1, C.greenDark);
      px(x + 15, y, 1, 6, C.greenDark);
    }
  }
}

function drawHardTile(x, y) {
  px(x, y, 16, 16, C.brick);
  px(x, y, 16, 1, C.black);
  px(x, y + 15, 16, 1, C.black);
  px(x, y, 1, 16, C.black);
  px(x + 15, y, 1, 16, C.black);
  px(x + 1, y + 1, 4, 2, C.brickLight);
  px(x + 1, y + 1, 2, 12, C.brickLight);
  px(x + 12, y + 3, 2, 11, C.brickDark);
}

/* ---------------- Bandera ---------------- */

function drawFlag(cam) {
  const x = game.level.flagX - cam;

  if (x > -40 && x < VIEW_W + 40) {
    px(x + 6, 3 * TILE, 2, 10 * TILE, '#b8b8b8');
    px(x + 5, 3 * TILE - 4, 4, 4, C.white);
    px(x + 7, 3 * TILE - 9, 4, 5, C.green);

    /* Bandera ondeando */
    const wave = Math.sin(game.frame * 0.12) * 2;
    ctx.fillStyle = C.white;
    ctx.beginPath();
    ctx.moveTo(x + 8, 4 * TILE);
    ctx.lineTo(x + 26 + wave, 4 * TILE + 6);
    ctx.lineTo(x + 8, 4 * TILE + 12);
    ctx.closePath();
    ctx.fill();
    px(x + 12, 4 * TILE + 4, 4, 4, C.green);
  }
}

/* ---------------- Monedas ---------------- */

function drawCoins(cam) {
  game.coins.forEach((c) => {
    if (c.taken) return;

    const x = Math.round(c.x - cam);
    if (x < -14 || x > VIEW_W + 14) return;

    const phase = Math.floor(game.frame / 5 + c.x) % 4;
    const w = phase === 0 ? 8 : phase === 1 ? 6 : phase === 2 ? 3 : 6;
    const ox = (8 - w) / 2;

    px(x + ox, c.y, w, 13, C.gold);
    px(x + ox, c.y, w, 1, '#fff1a0');
    px(x + ox, c.y + 12, w, 1, '#c89000');
  });
}

/* ---------------- Ítems ---------------- */

function drawItems(cam) {
  game.items.forEach((it) => {
    const x = it.x - cam;

    if (it.type === 'mushroom') {
      px(x, it.y + 2, 13, 5, C.red);
      px(x + 1, it.y + 1, 11, 2, C.red);
      px(x + 3, it.y + 3, 2, 2, C.white);
      px(x + 8, it.y + 3, 2, 2, C.white);
      px(x + 1, it.y + 7, 11, 6, C.tan);
      px(x + 4, it.y + 9, 2, 2, C.black);
      px(x + 7, it.y + 9, 2, 2, C.black);
    } else {
      const pulse = Math.floor(game.frame / 8) % 2 === 0;
      px(x + 5, it.y + 6, 3, 7, C.green);
      px(x + 2, it.y + 9, 3, 4, C.greenLight);
      px(x + 9, it.y + 9, 3, 4, C.greenLight);
      px(x + 2, it.y + 1, 9, 6, pulse ? C.red : '#ff6a3d');
      px(x + 4, it.y + 2, 5, 4, C.white);
    }
  });
}

function drawFireball(f, cam) {
  const x = f.x - cam;
  const spin = Math.floor(game.frame / 3) % 2;
  px(x, f.y, 6, 6, '#ff7a00');
  px(x + (spin ? 1 : 2), f.y + 1, 3, 3, C.gold);
}

/* ---------------- Enemigos ---------------- */

function drawEnemy(e, cam) {
  const x = Math.round(e.x - cam);
  const y = Math.round(e.y);

  if (x < -30 || x > VIEW_W + 30) return;

  if (e.type === 'piranha') {
    if (!e.visible) return;
    const top = y;

    px(x + 4, top + 10, 6, 12, C.green);
    px(x + 2, top + 8, 3, 4, C.greenLight);
    px(x + 9, top + 8, 3, 4, C.greenLight);

    px(x + 1, top, 12, 7, C.red);
    px(x + 2, top - 1, 10, 2, C.red);
    px(x + 3, top + 1, 2, 2, C.white);
    px(x + 9, top + 1, 2, 2, C.white);
    px(x + 3, top + 4, 8, 2, C.white);
    return;
  }

  if (e.type === 'goomba') {
    if (e.squash > 0) {
      px(x, y + e.h - 4, 14, 4, '#a34b1c');
      return;
    }

    px(x + 1, y + 2, 12, 9, '#a34b1c');
    px(x + 2, y + 1, 10, 2, '#a34b1c');
    px(x + 2, y + 11, 10, 2, C.tan);
    px(x, y + 12, 4, 2, '#5c2a0c');
    px(x + 10, y + 12, 4, 2, '#5c2a0c');

    px(x + 3, y + 4, 3, 4, C.white);
    px(x + 8, y + 4, 3, 4, C.white);
    px(x + 4, y + 5, 1, 2, C.black);
    px(x + 9, y + 5, 1, 2, C.black);
    px(x + 3, y + 3, 3, 1, C.black);
    px(x + 8, y + 3, 3, 1, C.black);
    return;
  }

  /* Koopa */
  if (e.shell) {
    px(x + 1, y + 2, 12, 10, C.green);
    px(x + 2, y + 1, 10, 2, C.greenLight);
    px(x + 2, y + 11, 10, 2, C.greenDark);
    px(x + 5, y + 4, 4, 5, C.white);
    return;
  }

  px(x + 8, y, 6, 8, C.tan);
  px(x + 10, y + 2, 2, 2, C.black);
  px(x + 2, y + 6, 12, 11, C.green);
  px(x + 1, y + 8, 2, 7, C.greenLight);
  px(x + 13, y + 8, 1, 7, C.greenDark);
  px(x + 5, y + 9, 6, 4, C.greenLight);
  px(x + 2, y + 17, 4, 2, C.tan);
  px(x + 9, y + 17, 4, 2, C.tan);
}

/* ---------------- Mario ---------------- */

function drawPlayer(p, cam) {
  if (!p) return;
  if (p.invuln > 0 && Math.floor(game.frame / 4) % 2 === 0) return;

  const x = Math.round(p.x - cam);
  const y = Math.round(p.y);
  const big = p.state !== 'small';

  ctx.save();
  if (p.facing < 0) {
    ctx.translate(x + p.w, 0);
    ctx.scale(-1, 1);
    drawMarioSprite(0, y, big, p);
  } else {
    drawMarioSprite(x, y, big, p);
  }
  ctx.restore();
}

function drawMarioSprite(x, y, big, p) {
  const R = C.red;
  const S = C.skin;
  const B = C.brown;
  const U = C.blue;
  const K = C.black;
  const W = C.white;

  if (!big) {
    /* Gorra */
    px(x + 3, y, 6, 1, R);
    px(x + 2, y + 1, 8, 2, R);
    px(x + 1, y + 3, 11, 1, R);

    /* Cara */
    px(x + 2, y + 4, 9, 3, S);
    px(x + 2, y + 7, 2, 1, B);
    px(x + 9, y + 4, 2, 1, B);
    px(x + 7, y + 4, 2, 2, K);
    px(x + 5, y + 6, 5, 1, B);

    /* Cuerpo */
    px(x + 1, y + 8, 11, 3, R);
    px(x + 3, y + 9, 7, 4, U);
    px(x + 2, y + 8, 1, 3, U);
    px(x + 10, y + 8, 1, 3, U);

    /* Brazos */
    px(x, y + 9, 2, 2, R);
    px(x + 11, y + 9, 2, 2, R);
    px(x, y + 11, 2, 1, S);
    px(x + 11, y + 11, 2, 1, S);

    /* Piernas */
    const walk = p.onGround && Math.abs(p.vx) > 6;
    const frame = walk ? Math.floor(p.anim) % 4 : 0;

    if (!p.onGround) {
      px(x + 2, y + 13, 4, 2, B);
      px(x + 7, y + 12, 4, 3, B);
    } else if (!walk || frame === 0 || frame === 2) {
      px(x + 3, y + 13, 3, 2, U);
      px(x + 7, y + 13, 3, 2, U);
      px(x + 2, y + 14, 4, 1, B);
      px(x + 7, y + 14, 4, 1, B);
    } else if (frame === 1) {
      px(x + 2, y + 13, 3, 2, U);
      px(x + 8, y + 13, 3, 2, U);
      px(x + 1, y + 14, 4, 1, B);
      px(x + 8, y + 14, 4, 1, B);
    } else {
      px(x + 3, y + 13, 3, 2, U);
      px(x + 7, y + 13, 3, 2, U);
      px(x + 2, y + 14, 5, 1, B);
      px(x + 7, y + 14, 4, 1, B);
    }

    return;
  }

  /* ---- Mario grande (26 px de alto) ---- */

  /* Gorra */
  px(x + 3, y, 6, 1, R);
  px(x + 2, y + 1, 8, 2, R);
  px(x + 1, y + 3, 11, 2, R);

  /* Cara */
  px(x + 2, y + 5, 9, 5, S);
  px(x + 2, y + 5, 2, 2, B);
  px(x + 9, y + 5, 2, 1, B);
  px(x + 7, y + 6, 2, 2, K);
  px(x + 5, y + 8, 5, 1, B);
  px(x + 4, y + 9, 5, 1, S);

  /* Camisa */
  px(x + 1, y + 10, 11, 5, R);
  px(x + 4, y + 10, 5, 2, U);

  /* Overol */
  px(x + 2, y + 14, 9, 6, U);
  px(x + 3, y + 12, 1, 3, U);
  px(x + 9, y + 12, 1, 3, U);
  px(x + 5, y + 15, 1, 3, C.gold);
  px(x + 8, y + 15, 1, 3, C.gold);

  /* Brazos */
  px(x, y + 11, 2, 4, R);
  px(x + 11, y + 11, 2, 4, R);
  px(x, y + 15, 2, 2, S);
  px(x + 11, y + 15, 2, 2, S);

  /* Piernas */
  const walk = p.onGround && Math.abs(p.vx) > 6;
  const frame = walk ? Math.floor(p.anim) % 4 : 0;

  if (!p.onGround) {
    px(x + 2, y + 20, 4, 5, U);
    px(x + 7, y + 19, 4, 5, U);
    px(x + 1, y + 24, 5, 2, B);
    px(x + 7, y + 23, 5, 2, B);
  } else if (!walk || frame === 0 || frame === 2) {
    px(x + 3, y + 20, 3, 4, U);
    px(x + 7, y + 20, 3, 4, U);
    px(x + 2, y + 24, 4, 2, B);
    px(x + 7, y + 24, 4, 2, B);
  } else if (frame === 1) {
    px(x + 2, y + 20, 3, 4, U);
    px(x + 8, y + 20, 3, 4, U);
    px(x + 1, y + 24, 4, 2, B);
    px(x + 8, y + 24, 4, 2, B);
  } else {
    px(x + 3, y + 20, 3, 4, U);
    px(x + 7, y + 20, 3, 4, U);
    px(x + 2, y + 24, 5, 2, B);
    px(x + 7, y + 24, 4, 2, B);
  }

  /* Detalle de fuego: camisa blanca */
  if (p.state === 'fire') {
    px(x + 1, y + 11, 11, 3, W);
    px(x + 4, y + 10, 5, 2, W);
    px(x + 3, y + 12, 2, 3, U);
    px(x + 8, y + 12, 2, 3, U);
  }
}

/* ---------------- Partículas y textos ---------------- */

function drawParticles(cam) {
  game.particles.forEach((pt) => {
    ctx.globalAlpha = Math.min(1, pt.life * 2);
    px(pt.x - cam, pt.y, pt.size, pt.size, pt.color);
    ctx.globalAlpha = 1;
  });
}

function drawTexts(cam) {
  game.texts.forEach((t) => {
    ctx.globalAlpha = Math.min(1, t.life * 2);
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.fillStyle = C.white;
    ctx.fillText(t.text, Math.round(t.x - cam), Math.round(t.y));
    ctx.globalAlpha = 1;
  });
}

function drawIntro() {
  if (game.intro <= 0) return;

  const alpha = Math.min(1, game.intro * 2);
  ctx.globalAlpha = alpha;

  px(0, 96, VIEW_W, 40, C.black);
  ctx.fillStyle = C.white;
  ctx.font = '10px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`MUNDO ${levelName(game.levelIndex)}`, VIEW_W / 2, 114);
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.fillText(`VIDAS × ${game.lives}`, VIEW_W / 2, 128);
  ctx.textAlign = 'left';

  ctx.globalAlpha = 1;
}

/* =========================================================
   13. Bucle
   ========================================================= */

function loop(now) {
  requestAnimationFrame(loop);

  try {
    if (!game.last) game.last = now;
    const dt = Math.min(0.05, (now - game.last) / 1000 || 0.016);
    game.last = now;

    update(dt);
    render();
  } catch (err) {
    console.error('Error en el bucle:', err);
  }
}

/* =========================================================
   14. Arranque y pantallas
   ========================================================= */

function toggleMute() {
  const muted = Sound.toggleMute();
  ui.btnMute.textContent = muted ? '🔇' : '🔊';
  ui.btnMute.classList.toggle('is-off', muted);
}

ui.btnMute.addEventListener('click', toggleMute);

document.getElementById('btnPlay').addEventListener('click', () => {
  Sound.unlock();
  game.score = 0;
  game.coinCount = 0;
  game.lives = 3;
  startLevel(save.current);
});

document.getElementById('btnSelect').addEventListener('click', () => {
  Sound.unlock();
  openLevelSelect();
});

document.getElementById('btnSelectBack').addEventListener('click', () => {
  game.screen = 'start';
  game.level = generateLevel(save.current);
  game.camera = 0;
  refreshStart();
  showScreen(ui.screenStart);
});

/* Refresca los textos de la pantalla de inicio (récord y botón continuar) */
function refreshStart() {
  ui.startBest.textContent =
    save.best > 0 ? `MEJOR PUNTAJE: ${String(save.best).padStart(6, '0')}` : 'NUEVO JUEGO';

  const btn = document.getElementById('btnPlay');
  if (save.unlocked > 1) {
    btn.textContent = `▶ CONTINUAR (${levelName(save.current)})`;
  } else {
    btn.textContent = '▶ JUGAR';
  }
}

document.getElementById('btnResume').addEventListener('click', togglePause);

document.getElementById('btnRestart').addEventListener('click', () => {
  startLevel(game.levelIndex);
});

document.getElementById('btnToSelect').addEventListener('click', openLevelSelect);

/* Estado inicial: mostramos el nivel guardado detrás del menú */
game.level = generateLevel(save.current);
game.player = makePlayer(game.level.spawn.x, game.level.spawn.y);
game.camera = 0;
ui.btnMute.textContent = Sound.muted ? '🔇' : '🔊';
ui.btnMute.classList.toggle('is-off', Sound.muted);
refreshStart();

updateHud();
requestAnimationFrame(loop);

/* Hook de depuración para pruebas automatizadas */
window.MarioDebug = {
  game,
  startLevel,
  update,
  render,
  generateLevel,
};
