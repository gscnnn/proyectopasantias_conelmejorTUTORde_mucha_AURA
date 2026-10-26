/* =====================================================================
   TESLA ROADSTER DASH — JUEGOS PRO
   Runner 3D infinito: volar, giros en el aire, nitro y boost.
   ===================================================================== */

/* ---------------------------------------------------------------------
   1. Utilidades y referencias del DOM
   --------------------------------------------------------------------- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

const canvas = $('canvas');
const elLoading = $('loading');
const elMenu = $('menu');
const elGameover = $('gameover');
const elUi = $('ui');
const elFlash = $('flash');
const btnStart = $('btnStart');
const btnRetry = $('btnRetry');
const btnMenu = $('btnMenu');
const btnMusic = $('btnMusic');
const elScore = $('score');
const elSpd = $('spd');
const elDist = $('dist');
const elNitroFill = $('nitroFill');
const elNitroCount = $('nitroCount');
const elMenuBest = $('menuBest');
const elGoPoints = $('goPoints');
const elGoDist = $('goDist');
const elGoBest = $('goBest');
const elPursuit = $('pursuit');
const elPursuitFill = $('pursuitFill');
const elPursuitHint = $('pursuitHint');
const elChaseMsg = $('chaseMsg');

const SAVE_KEY = 'teslaRoadster.record';
const MUSIC_KEY = 'teslaRoadster.musica';

// Almacenamiento seguro: si el navegador bloquea localStorage (modo privado
// o file://), el juego sigue funcionando sin guardar el récord.
const STORE = {
  get(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  },
  set(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* sin persistencia */ }
  },
};

/* ---------------------------------------------------------------------
   2. Audio procedural (motor, propulsores, choques y música)
   --------------------------------------------------------------------- */
const AUDIO = (() => {
  let ctx = null;
  let master = null;
  let noiseBuf = null;

  let musicOn = STORE.get(MUSIC_KEY) !== 'off';
  let musicTimer = null;
  let stepIndex = 0;
  let nextStepTime = 0;

  let engineOn = false;
  let engineOscA = null;
  let engineOscB = null;
  let engineFilter = null;
  let engineGain = null;

  const BPM = 102;
  const STEP = 60 / BPM / 4; // semicorchea
  const BASS = [
    82.41, 0, 0, 82.41, 0, 82.41, 0, 0,
    98.0, 0, 0, 98.0, 0, 110.0, 0, 98.0,
  ];

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);

    // Buffer de ruido reutilizable
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function toneAt(freq, start, dur, type, vol, slideTo) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  function noiseAt(start, dur, vol, freq, q) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq || 1200;
    filter.Q.value = q || 1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  /* --- Efectos cortos --- */
  function thruster() {
    if (!init()) return;
    resume();
    const t = ctx.currentTime;
    noiseAt(t, 0.16, 0.06, rand(700, 1300), 0.8);
    toneAt(rand(110, 150), t, 0.14, 'square', 0.025, 55);
  }

  function pickup() {
    if (!init()) return;
    resume();
    const t = ctx.currentTime;
    toneAt(660, t, 0.09, 'sine', 0.09);
    toneAt(990, t + 0.07, 0.14, 'sine', 0.08);
  }

  function pickupNitro() {
    if (!init()) return;
    resume();
    const t = ctx.currentTime;
    toneAt(440, t, 0.1, 'square', 0.07, 660);
    toneAt(880, t + 0.08, 0.18, 'sine', 0.08, 1320);
  }

  function crash() {
    if (!init()) return;
    resume();
    const t = ctx.currentTime;
    noiseAt(t, 0.9, 0.3, 420, 0.6);
    toneAt(95, t, 0.9, 'sawtooth', 0.18, 32);
    toneAt(180, t, 0.5, 'square', 0.1, 40);
  }

  function boost() {
    if (!init()) return;
    resume();
    const t = ctx.currentTime;
    noiseAt(t, 0.5, 0.1, 1900, 1.3);
    toneAt(150, t, 0.45, 'sawtooth', 0.07, 900);
  }

  function nitroBlast() {
    if (!init()) return;
    resume();
    const t = ctx.currentTime;
    noiseAt(t, 0.7, 0.16, 2400, 1.1);
    toneAt(220, t, 0.7, 'sawtooth', 0.1, 1400);
    toneAt(110, t, 0.7, 'square', 0.06, 700);
  }

  // Sirena de policía: dos tonos alternados.
  function alert() {
    if (!init()) return;
    resume();
    const t = ctx.currentTime;
    toneAt(760, t, 0.28, 'square', 0.07);
    toneAt(560, t + 0.3, 0.28, 'square', 0.07);
    toneAt(760, t + 0.6, 0.28, 'square', 0.07);
  }

  // Sonido al perder a la policía.
  function escape() {
    if (!init()) return;
    resume();
    const t = ctx.currentTime;
    toneAt(660, t, 0.12, 'sine', 0.09);
    toneAt(880, t + 0.11, 0.12, 'sine', 0.09);
    toneAt(1320, t + 0.23, 0.26, 'sine', 0.08);
  }

  /* --- Motor continuo --- */
  function startEngine() {
    if (!init() || engineOn) return;
    resume();
    engineOscA = ctx.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscA.frequency.value = 58;
    engineOscB = ctx.createOscillator();
    engineOscB.type = 'square';
    engineOscB.frequency.value = 87;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 380;
    engineFilter.Q.value = 4;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;
    engineOscA.connect(engineFilter);
    engineOscB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOscA.start();
    engineOscB.start();
    engineGain.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 0.5);
    engineOn = true;
  }

  function setEngine(intensity) {
    if (!engineOn || !ctx) return;
    const i = clamp(intensity, 0, 1);
    const t = ctx.currentTime;
    engineOscA.frequency.setTargetAtTime(55 + i * 65, t, 0.1);
    engineOscB.frequency.setTargetAtTime(84 + i * 95, t, 0.1);
    engineFilter.frequency.setTargetAtTime(320 + i * 900, t, 0.1);
  }

  function stopEngine() {
    if (!engineOn || !ctx) return;
    engineOn = false;
    const t = ctx.currentTime;
    engineGain.gain.cancelScheduledValues(t);
    engineGain.gain.setTargetAtTime(0.0001, t, 0.12);
    const a = engineOscA;
    const b = engineOscB;
    setTimeout(() => {
      try { a.stop(); b.stop(); } catch (e) { /* ya detenidos */ }
    }, 500);
    engineOscA = null;
    engineOscB = null;
  }

  /* --- Música estilo muscle car --- */
  function kick(t) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  function snare(t) {
    noiseAt(t, 0.16, 0.13, 1900, 0.8);
    toneAt(190, t, 0.1, 'triangle', 0.06, 120);
  }

  function hat(t, vol) {
    noiseAt(t, 0.045, vol, 8200, 1.6);
  }

  function bass(freq, t, dur) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + dur);
    filter.Q.value = 6;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function chord(t) {
    const freqs = [164.81, 196.0, 246.94];
    freqs.forEach((f, i) => {
      toneAt(f, t, 0.5, 'triangle', 0.028 - i * 0.004);
    });
  }

  function playStep(i, t) {
    if (i === 0 || i === 3 || i === 8 || i === 11) kick(t);
    if (i === 4 || i === 12) snare(t);
    hat(t, i % 2 === 0 ? 0.05 : 0.028);
    if (BASS[i]) bass(BASS[i], t, STEP * 3.2);
    if (i === 0) chord(t);
  }

  function schedule() {
    if (!ctx || !musicOn) return;
    while (nextStepTime < ctx.currentTime + 0.15) {
      playStep(stepIndex, nextStepTime);
      stepIndex = (stepIndex + 1) % 16;
      nextStepTime += STEP;
    }
  }

  function startMusic() {
    if (!init() || !musicOn) return;
    resume();
    if (musicTimer) return;
    stepIndex = 0;
    nextStepTime = ctx.currentTime + 0.08;
    musicTimer = setInterval(schedule, 25);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function toggleMusic() {
    musicOn = !musicOn;
    STORE.set(MUSIC_KEY, musicOn ? 'on' : 'off');
    if (musicOn) startMusic();
    else stopMusic();
    return musicOn;
  }

  function isMusicOn() {
    return musicOn;
  }

  return {
    thruster, pickup, pickupNitro, crash, boost, nitroBlast, alert, escape,
    startEngine, setEngine, stopEngine,
    startMusic, stopMusic, toggleMusic, isMusicOn,
    resume,
  };
})();

function syncMusicButton() {
  btnMusic.textContent = AUDIO.isMusicOn() ? '♫ PAUSAR' : '♫ MÚSICA';
}

btnMusic.addEventListener('click', () => {
  AUDIO.toggleMusic();
  syncMusicButton();
});

/* ---------------------------------------------------------------------
   3. Escena, cámara y luces
   --------------------------------------------------------------------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (e) {
  document.querySelector('.loading-text').textContent = 'TU NAVEGADOR NO SOPORTA WEBGL';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);
scene.fog = new THREE.Fog(0x05070d, 60, 230);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 600);
camera.position.set(0, 3.4, 9.2);
camera.lookAt(0, 1.4, -16);

scene.add(new THREE.HemisphereLight(0x8899ff, 0x080810, 1.1));

const keyLight = new THREE.DirectionalLight(0xff5566, 1.6);
keyLight.position.set(12, 22, 10);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x00d9ff, 1.2);
rimLight.position.set(-14, 8, -18);
scene.add(rimLight);

/* ---------------------------------------------------------------------
   4. Mundo: pista, neones, pilares y estelas de velocidad
   --------------------------------------------------------------------- */
const ROAD_LEN = 420;
const ROAD_REPEAT = 10;

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');

  g.fillStyle = '#0a0e15';
  g.fillRect(0, 0, 256, 512);

  // textura de asfalto
  for (let i = 0; i < 900; i++) {
    const shade = 12 + Math.floor(Math.random() * 14);
    g.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }

  // líneas laterales
  g.fillStyle = '#ff2d55';
  g.fillRect(8, 0, 5, 512);
  g.fillRect(243, 0, 5, 512);

  // línea central discontinua
  g.fillStyle = '#cfe9ff';
  for (let y = 0; y < 512; y += 80) {
    g.fillRect(124, y, 4, 46);
    g.fillRect(132, y, 4, 46);
  }

  // líneas de carril
  g.fillStyle = 'rgba(120, 190, 230, 0.45)';
  for (let y = 20; y < 512; y += 80) {
    g.fillRect(66, y, 3, 34);
    g.fillRect(190, y, 3, 34);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, ROAD_REPEAT);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

const roadTex = makeRoadTexture();
const road = new THREE.Mesh(
  new THREE.PlaneGeometry(24, ROAD_LEN),
  new THREE.MeshStandardMaterial({
    map: roadTex,
    color: 0xbfd6e6,
    roughness: 0.55,
    metalness: 0.55,
    emissive: 0x061018,
    emissiveIntensity: 0.6,
  })
);
road.rotation.x = -Math.PI / 2;
road.position.z = -ROAD_LEN / 2 + 20;
scene.add(road);

// Barandas de neón
[-11.7, 11.7].forEach((x, i) => {
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.5, ROAD_LEN),
    new THREE.MeshBasicMaterial({ color: i === 0 ? 0x00e5ff : 0xff2d55 })
  );
  rail.position.set(x, 0.3, -ROAD_LEN / 2 + 20);
  scene.add(rail);
});

// Pilares / ciudad futurista reciclable
const PILLAR_SLOTS = 26;
const PILLAR_GAP = 16;
const pillars = [];

function buildPillarPair() {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const dist = rand(15, 24);
    const w = rand(2.4, 5);
    const h = rand(9, 34);
    const geo = new THREE.BoxGeometry(w, h, rand(2.4, 5));
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0a111c,
      metalness: 0.75,
      roughness: 0.45,
      emissive: side < 0 ? 0x062435 : 0x2a0710,
      emissiveIntensity: 1,
    });
    const box = new THREE.Mesh(geo, mat);
    box.position.set(side * dist, h / 2, 0);
    group.add(box);

    const neon = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, h * 0.62, 0.18),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0x00e5ff : 0xff2d55 })
    );
    neon.position.set(side * (dist - w / 2 - 0.12), h * 0.48, 0);
    group.add(neon);
  }
  scene.add(group);
  return group;
}

for (let i = 0; i < PILLAR_SLOTS; i++) {
  const p = buildPillarPair();
  p.position.z = 20 - i * PILLAR_GAP;
  pillars.push(p);
}

// Estelas de velocidad
const STREAKS = 150;
const streakPositions = new Float32Array(STREAKS * 6);
const streakData = [];
for (let i = 0; i < STREAKS; i++) {
  streakData.push({
    x: rand(-17, 17),
    y: rand(0.5, 13),
    z: rand(-380, 20),
    len: rand(2, 8),
  });
}
const streakGeo = new THREE.BufferGeometry();
streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
const streakMat = new THREE.LineBasicMaterial({
  color: 0x8ce9ff,
  transparent: true,
  opacity: 0.3,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const streaks = new THREE.LineSegments(streakGeo, streakMat);
streaks.frustumCulled = false;
scene.add(streaks);

/* ---------------------------------------------------------------------
   5. Auto (Tesla Roadster procedural)
   --------------------------------------------------------------------- */
const carRoot = new THREE.Group();
carRoot.position.set(0, 0.62, 0);
scene.add(carRoot);

const carBody = new THREE.Group();
carRoot.add(carBody);

const paint = new THREE.MeshStandardMaterial({
  color: 0xd61f2c,
  metalness: 0.92,
  roughness: 0.22,
  emissive: 0x2a0004,
  emissiveIntensity: 0.7,
});

const darkMat = new THREE.MeshStandardMaterial({ color: 0x08090c, metalness: 0.6, roughness: 0.5 });
const glassMat = new THREE.MeshStandardMaterial({
  color: 0x0b2233,
  metalness: 0.9,
  roughness: 0.08,
  transparent: true,
  opacity: 0.85,
});

// Carrocería principal
const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.42, 3.9), paint);
mainBody.position.y = 0.55;
carBody.add(mainBody);

// Morro y cola
const nose = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.26, 1.05), paint);
nose.position.set(0, 0.44, -2.05);
carBody.add(nose);

const tail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 0.5), paint);
tail.position.set(0, 0.62, 1.85);
carBody.add(tail);

// Cabina
const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.4, 1.5), glassMat);
cabin.position.set(0, 0.94, 0.15);
carBody.add(cabin);

// Techo
const roof = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 1.1), paint);
roof.position.set(0, 1.16, 0.2);
carBody.add(roof);

// Faldones
[-0.96, 0.96].forEach((x) => {
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 3.5), darkMat);
  skirt.position.set(x, 0.34, 0);
  carBody.add(skirt);
});

// Alerón
const wing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.42), darkMat);
wing.position.set(0, 1.02, 1.86);
carBody.add(wing);
[-0.62, 0.62].forEach((x) => {
  const support = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.08), darkMat);
  support.position.set(x, 0.85, 1.86);
  carBody.add(support);
});

// Luces
[-0.58, 0.58].forEach((x) => {
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.12, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xdff4ff })
  );
  head.position.set(x, 0.56, -2.56);
  carBody.add(head);

  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.1, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xff2d55 })
  );
  tailLight.position.set(x, 0.66, 2.1);
  carBody.add(tailLight);
});

// Ruedas
const wheels = [];
const wheelGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.3, 20);
wheelGeo.rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.32, 8);
rimGeo.rotateZ(Math.PI / 2);
const rimMat = new THREE.MeshStandardMaterial({ color: 0xc9d4e0, metalness: 1, roughness: 0.15 });

function makeWheel(x, z) {
  const w = new THREE.Mesh(wheelGeo, darkMat);
  w.position.set(x, 0.37, z);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.copy(w.position);
  // rayos para que se note el giro
  const spokeGeo = new THREE.BoxGeometry(0.34, 0.5, 0.06);
  const spoke = new THREE.Mesh(spokeGeo, rimMat);
  spoke.rotation.x = Math.PI / 2;
  spoke.position.copy(w.position);
  carBody.add(w, rim);
  const holder = new THREE.Group();
  holder.position.set(x, 0.37, z);
  holder.add(spoke);
  carBody.add(holder);
  wheels.push({ mesh: w, rim, spoke: holder });
  return w;
}

makeWheel(-0.94, -1.28);
makeWheel(0.94, -1.28);
makeWheel(-0.94, 1.3);
makeWheel(0.94, 1.3);

// Propulsores
const thrusterMat = new THREE.MeshStandardMaterial({
  color: 0x00e5ff,
  emissive: 0x00e5ff,
  emissiveIntensity: 3,
  metalness: 0.6,
  roughness: 0.2,
});
const thrusterGeo = new THREE.ConeGeometry(0.2, 0.75, 12);
thrusterGeo.rotateX(Math.PI / 2); // apunta hacia atrás (+Z)

[-0.55, 0.55].forEach((x) => {
  const t = new THREE.Mesh(thrusterGeo, thrusterMat);
  t.position.set(x, 0.55, 2.15);
  carBody.add(t);
});

// Resplandor de los propulsores
function makeGlowTexture(inner) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.45, 'rgba(0, 190, 255, 0.5)');
  grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

const glowTex = makeGlowTexture('rgba(255, 255, 255, 1)');
const glows = [];
[-0.55, 0.55].forEach((x) => {
  const mat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0x4fe6ff,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(x, 0.55, 2.6);
  sprite.scale.set(1.1, 1.1, 1.1);
  carBody.add(sprite);
  glows.push(sprite);
});

// Luz bajo el auto
const carLight = new THREE.PointLight(0x00d9ff, 2.2, 16);
carLight.position.set(0, 0.5, 1.6);
carRoot.add(carLight);

/* ---------------------------------------------------------------------
   5b. Patrulla de policía (persecución)
   --------------------------------------------------------------------- */
const police = {
  active: false,
  mesh: null,
  lamps: null,
  z: -120,
  x: 0,
  speed: 0,
  escape: 0,
  hitT: 0,
  lightT: 0,
  cooldown: 0,
  everStarted: false,
};

let chaseMsgToken = 0;

function buildPoliceCar() {
  const group = new THREE.Group();

  const white = new THREE.MeshStandardMaterial({
    color: 0xf1f4fa,
    metalness: 0.72,
    roughness: 0.3,
  });
  const black = new THREE.MeshStandardMaterial({
    color: 0x0a0d13,
    metalness: 0.6,
    roughness: 0.42,
  });

  // Carrocería y capó
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.5, 4.35), white);
  body.position.y = 0.62;
  group.add(body);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 1.15), black);
  hood.position.set(0, 0.9, 1.55);
  group.add(hood);

  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 0.95), black);
  trunk.position.set(0, 0.9, -1.7);
  group.add(trunk);

  // Cabina
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.46, 1.95), glassMat);
  cabin.position.set(0, 1.04, -0.1);
  group.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.7), black);
  roof.position.set(0, 1.3, -0.1);
  group.add(roof);

  // Torreta roja / azul
  const barBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.09, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x11151d, metalness: 0.7, roughness: 0.35 })
  );
  barBase.position.set(0, 1.36, -0.1);
  group.add(barBase);

  const redMat = new THREE.MeshStandardMaterial({
    color: 0x3a0508,
    emissive: 0xff2233,
    emissiveIntensity: 3,
  });
  const blueMat = new THREE.MeshStandardMaterial({
    color: 0x050c2e,
    emissive: 0x2b7bff,
    emissiveIntensity: 0.2,
  });

  const redLamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.26), redMat);
  redLamp.position.set(-0.3, 1.46, -0.1);
  const blueLamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.26), blueMat);
  blueLamp.position.set(0.3, 1.46, -0.1);
  group.add(redLamp, blueLamp);

  const redGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff2233,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  redGlow.scale.set(2.8, 2.8, 1);
  redGlow.position.set(-0.3, 1.5, -0.1);
  group.add(redGlow);

  const blueGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x2b7bff,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  blueGlow.scale.set(2.8, 2.8, 1);
  blueGlow.position.set(0.3, 1.5, -0.1);
  group.add(blueGlow);

  // Faros delanteros (mira hacia el jugador) y balizas traseras
  for (const sx of [-1, 1]) {
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.12, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x22262e,
        emissive: 0xfff2cf,
        emissiveIntensity: 3,
      })
    );
    head.position.set(sx * 0.62, 0.68, 2.19);
    group.add(head);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.12, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x2a0503,
        emissive: 0xff2308,
        emissiveIntensity: 2.4,
      })
    );
    tail.position.set(sx * 0.66, 0.72, -2.19);
    group.add(tail);
  }

  // Paragolpes de empuje
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.18, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x2c313b, metalness: 0.9, roughness: 0.25 })
  );
  bar.position.set(0, 0.5, 2.32);
  group.add(bar);

  // Ruedas
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(wheelGeo, darkMat);
      wheel.position.set(sx * 0.94, 0.36, sz * 1.42);
      group.add(wheel);
    }
  }

  group.visible = false;
  scene.add(group);
  police.mesh = group;
  police.lamps = { redMat, blueMat, redGlow, blueGlow };
  return group;
}

function resetPolice() {
  police.active = false;
  police.escape = 0;
  police.hitT = 0;
  police.lightT = 0;
  police.z = -120;
  police.x = 0;
  police.speed = 0;
  police.cooldown = 0;
  police.everStarted = false;
  if (police.mesh) police.mesh.visible = false;
  if (elPursuit) elPursuit.hidden = true;
  if (elPursuitFill) elPursuitFill.style.width = '0%';
  if (elChaseMsg) {
    elChaseMsg.hidden = true;
    chaseMsgToken++;
  }
}

function showChaseMsg(text, color) {
  if (!elChaseMsg) return;
  elChaseMsg.textContent = text;
  elChaseMsg.style.color = color || '#ff3b3b';
  elChaseMsg.hidden = false;
  const token = ++chaseMsgToken;
  window.setTimeout(() => {
    if (token === chaseMsgToken) elChaseMsg.hidden = true;
  }, 2200);
}

function startPoliceChase() {
  police.active = true;
  police.everStarted = true;
  police.escape = 0;
  police.hitT = 0;
  police.z = -42;
  police.x = carRoot.position.x * 0.6;
  police.speed = Math.max(18, state.speed * 0.85);
  if (police.mesh) {
    police.mesh.visible = true;
    police.mesh.position.set(police.x, 0, police.z);
  }
  if (elPursuit) elPursuit.hidden = false;
  if (elPursuitFill) elPursuitFill.style.width = '0%';
  if (elPursuitHint) elPursuitHint.textContent = '¡ESQUIVALO!';
  showChaseMsg('¡LA POLICÍA TE PERSIGUE!', '#ff4b5c');
  AUDIO.resume();
  AUDIO.alert();
}

function endPoliceChase(escaped) {
  police.active = false;
  police.cooldown = escaped ? rand(26, 38) : 18;
  if (police.mesh) police.mesh.visible = false;
  if (elPursuit) elPursuit.hidden = true;
  if (escaped) {
    state.score += 1200;
    state.nitro = Math.min(3, state.nitro + 1);
    showChaseMsg('¡LOS PERDISTE! +1200', '#5eeaff');
    AUDIO.escape();
    updateHud();
  }
}

function updatePursuitHud() {
  if (!elPursuitFill) return;
  elPursuitFill.style.width = clamp(police.escape, 0, 100).toFixed(1) + '%';
  if (elPursuitHint) {
    if (state.nitroActive) {
      elPursuitHint.textContent = '¡ESCAPANDO!';
      elPursuitHint.style.color = '#5eeaff';
    } else if (police.z < -4) {
      elPursuitHint.textContent = '¡ESQUIVALO!';
      elPursuitHint.style.color = '#ffd23f';
    } else if (police.escape > 0) {
      elPursuitHint.textContent = '¡NITRO PARA ESCAPAR!';
      elPursuitHint.style.color = '#5eeaff';
    } else {
      elPursuitHint.textContent = '¡LO PASASTE! ¡NITRO!';
      elPursuitHint.style.color = '#5eeaff';
    }
  }
}

function updatePolice(dt) {
  if (!police.active) {
    police.cooldown = Math.max(0, police.cooldown - dt);
    if (!police.everStarted && state.time > 20) startPoliceChase();
    else if (police.everStarted && police.cooldown <= 0) startPoliceChase();
    return;
  }

  // La patrulla se pega delante y frena para bloquear; con nitro se abre
  // y queda atrás. La distancia oscila para obligarte a esquivar.
  let targetSpeed;
  if (state.nitroActive) {
    targetSpeed = state.speed - 22;
  } else {
    const gapTarget = -8 + Math.sin(state.time * 0.9) * 4.5;
    const gapErr = police.z - gapTarget;
    targetSpeed = state.speed + clamp(gapErr * 0.6, -26, 26);
  }
  targetSpeed = clamp(targetSpeed, 12, 150);
  police.speed += (targetSpeed - police.speed) * Math.min(1, dt * 1.8);
  police.z += (state.speed - police.speed) * dt;
  police.z = clamp(police.z, -140, 12);

  // Se cruza entre carriles para bloquear; con nitro se aparta a un lado.
  let targetX;
  if (state.nitroActive) {
    const side = carRoot.position.x >= 0 ? -1 : 1;
    targetX = clamp(carRoot.position.x + side * 5.5, -8.2, 8.2);
  } else {
    targetX = clamp(carRoot.position.x * 0.7 + Math.sin(state.time * 1.15) * 4.8, -8.2, 8.2);
  }
  police.x += (targetX - police.x) * Math.min(1, dt * 1.25);

  // Luces intermitentes rojo / azul
  police.lightT += dt;
  const blink = Math.floor(police.lightT * 7) % 2 === 0;
  if (police.lamps) {
    const { redMat, blueMat, redGlow, blueGlow } = police.lamps;
    redMat.emissiveIntensity = blink ? 3.4 : 0.15;
    blueMat.emissiveIntensity = blink ? 0.15 : 3.4;
    redGlow.material.opacity = blink ? 0.95 : 0.1;
    blueGlow.material.opacity = blink ? 0.1 : 0.95;
  }

  if (police.mesh) {
    police.mesh.position.set(police.x, 0, police.z);
    police.mesh.rotation.y = Math.sin(state.time * 2.2) * 0.07;
    police.mesh.rotation.z = clamp((targetX - police.x) * 0.08, -0.12, 0.12);
    police.mesh.visible = police.z > -150;
  }

  // Escape: el nitro es la herramienta clave.
  if (state.nitroActive) {
    police.escape += 46 * dt;
  } else if (police.z > 2) {
    police.escape += 7 * dt;
  } else {
    police.escape -= 9 * dt;
  }
  police.escape = clamp(police.escape, 0, 100);
  updatePursuitHud();

  // Choque: solo si volás bajo y compartís el carril. Durante el nitro
  // la patrulla se abre y no puede embestirte.
  const low = carRoot.position.y < 1.75;
  const dz = Math.abs(police.z);
  const dx = Math.abs(police.x - carRoot.position.x);
  if (!state.nitroActive && low && dz < 4.6 && dx < 2.3) {
    police.hitT += dt;
    if (police.hitT > 0.1) {
      crash();
      return;
    }
  } else {
    police.hitT = 0;
  }

  if (police.escape >= 100) endPoliceChase(true);
}

/* ---------------------------------------------------------------------
   6. Obstáculos, recogibles y partículas
   --------------------------------------------------------------------- */
const obstacles = [];
const pickups = [];

const obstaclesGroup = new THREE.Group();
scene.add(obstaclesGroup);
const pickupsGroup = new THREE.Group();
scene.add(pickupsGroup);

function addObstacle(mesh, half, kind) {
  mesh.userData.baseY = mesh.position.y;
  obstaclesGroup.add(mesh);
  obstacles.push({
    mesh,
    kind,
    hx: half.x,
    hy: half.y,
    hz: half.z,
  });
}

function spawnObstacle() {
  const r = Math.random();
  const x = rand(-7.2, 7.2);

  if (r < 0.46) {
    // Cono
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.6, 1.3, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff6a00,
        emissive: 0xff3300,
        emissiveIntensity: 0.9,
        roughness: 0.5,
      })
    );
    cone.position.set(x, 0.65, -170);
    addObstacle(cone, { x: 0.62, y: 0.68, z: 0.62 }, 'cono');
    return;
  }

  if (r < 0.78) {
    // Barrera
    const group = new THREE.Group();
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(3, 0.95, 0.5),
      new THREE.MeshStandardMaterial({
        color: 0xd61f2c,
        emissive: 0x550000,
        emissiveIntensity: 1,
        metalness: 0.6,
        roughness: 0.35,
      })
    );
    group.add(bar);
    for (const off of [-0.9, 0, 0.9]) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.85, 0.54),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      stripe.position.x = off;
      group.add(stripe);
    }
    group.position.set(x, 0.5, -170);
    addObstacle(group, { x: 1.6, y: 0.55, z: 0.35 }, 'barrera');
    return;
  }

  // Dron flotante
  const drone = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62),
    new THREE.MeshStandardMaterial({
      color: 0x2b0a12,
      emissive: 0xff2d55,
      emissiveIntensity: 2.2,
      metalness: 0.9,
      roughness: 0.2,
    })
  );
  drone.add(core);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.07, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xff2d55 })
  );
  ring.rotation.x = Math.PI / 2;
  drone.add(ring);
  drone.position.set(x, rand(2.4, 3.7), -170);
  addObstacle(drone, { x: 0.95, y: 0.7, z: 0.95 }, 'dron');
}

function spawnNitro() {
  const group = new THREE.Group();
  const can = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14),
    new THREE.MeshStandardMaterial({
      color: 0x0066ff,
      emissive: 0x00aaff,
      emissiveIntensity: 2,
      metalness: 0.7,
      roughness: 0.25,
    })
  );
  group.add(can);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.14, 14),
    new THREE.MeshBasicMaterial({ color: 0xd7f8ff })
  );
  cap.position.y = 0.5;
  group.add(cap);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x2aa8ff,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.set(2.2, 2.2, 2.2);
  group.add(halo);
  group.position.set(rand(-7.5, 7.5), rand(1.2, 3.4), -170);
  pickupsGroup.add(group);
  pickups.push({ mesh: group, kind: 'nitro', baseY: group.position.y, phase: rand(0, 6) });
}

function spawnGem() {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42),
    new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0xffaa00,
      emissiveIntensity: 2.2,
      metalness: 0.8,
      roughness: 0.2,
    })
  );
  mesh.position.set(rand(-7.5, 7.5), rand(1.1, 3.8), -170);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffc832,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.set(1.8, 1.8, 1.8);
  mesh.add(halo);
  pickupsGroup.add(mesh);
  pickups.push({ mesh, kind: 'gema', baseY: mesh.position.y, phase: rand(0, 6) });
}

// Partículas (choques y recogidas)
const FX_COUNT = 180;
const fxPositions = new Float32Array(FX_COUNT * 3);
const fxVelocities = new Float32Array(FX_COUNT * 3);
let fxLife = 0;
let fxMaxLife = 1;
const fxGeo = new THREE.BufferGeometry();
fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPositions, 3));
const fxMat = new THREE.PointsMaterial({
  color: 0xff6a33,
  size: 0.4,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const fxPoints = new THREE.Points(fxGeo, fxMat);
fxPoints.frustumCulled = false;
scene.add(fxPoints);

function burst(x, y, z, color, power) {
  fxMat.color.set(color);
  fxMaxLife = 0.9;
  fxLife = fxMaxLife;
  for (let i = 0; i < FX_COUNT; i++) {
    fxPositions[i * 3] = x + rand(-0.8, 0.8);
    fxPositions[i * 3 + 1] = y + rand(-0.5, 0.5);
    fxPositions[i * 3 + 2] = z + rand(-0.8, 0.8);
    fxVelocities[i * 3] = rand(-1, 1) * power;
    fxVelocities[i * 3 + 1] = rand(0.2, 1.6) * power;
    fxVelocities[i * 3 + 2] = rand(-1, 1) * power;
  }
  fxGeo.attributes.position.needsUpdate = true;
}

function updateFx(dt) {
  if (fxLife <= 0) {
    fxMat.opacity = 0;
    return;
  }
  fxLife -= dt;
  for (let i = 0; i < FX_COUNT; i++) {
    fxVelocities[i * 3 + 1] -= 18 * dt;
    fxPositions[i * 3] += fxVelocities[i * 3] * dt;
    fxPositions[i * 3 + 1] += fxVelocities[i * 3 + 1] * dt;
    fxPositions[i * 3 + 2] += fxVelocities[i * 3 + 2] * dt;
  }
  fxGeo.attributes.position.needsUpdate = true;
  fxMat.opacity = Math.max(0, fxLife / fxMaxLife);
}

/* ---------------------------------------------------------------------
   7. Estado del juego y HUD
   --------------------------------------------------------------------- */
const state = {
  phase: 'loading', // loading | menu | playing | gameover
  time: 0,
  score: 0,
  distance: 0,
  speed: 0,
  baseSpeed: 34,
  nitro: 0,
  nitroActive: false,
  nitroTime: 0,
  boostTime: 0,
  turboCd: 0,
  shake: 0,
  spawnTimer: 1,
  pickupTimer: 1.6,
  overShown: false,
};

const keys = Object.create(null);

function readRecord() {
  const n = Number(STORE.get(SAVE_KEY));
  return Number.isFinite(n) ? Math.floor(n) : 0;
}

function writeRecord(value) {
  const best = Math.max(readRecord(), Math.floor(value));
  STORE.set(SAVE_KEY, String(best));
  return best;
}

function updateHud() {
  elScore.textContent = Math.floor(state.score);
  elDist.textContent = Math.floor(state.distance) + 'm';
  elSpd.textContent = Math.floor(state.speed * 3.6);
  elNitroCount.textContent = String(state.nitro);
  elNitroFill.style.width = (state.nitro / 3) * 100 + '%';
}

function updateMenuBest() {
  elMenuBest.textContent = String(readRecord());
}

/* ---------------------------------------------------------------------
   8. Entrada
   --------------------------------------------------------------------- */
const CONTROL_KEYS = [
  'KeyA', 'KeyD', 'KeyW', 'KeyS',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'ShiftLeft', 'ShiftRight', 'Space',
];

window.addEventListener('keydown', (e) => {
  if (CONTROL_KEYS.includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;

  if (state.phase === 'playing') {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') activateNitro();
    if (e.code === 'Space') activateBoost();
    if (['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
      AUDIO.thruster();
    }
  } else if (state.phase === 'menu' || state.phase === 'gameover') {
    if (e.code === 'Enter' || e.code === 'Space') startRun();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    for (const k in keys) keys[k] = false;
  }
});

function activateNitro() {
  if (state.nitro <= 0 || state.nitroActive) return;
  state.nitro -= 1;
  state.nitroActive = true;
  state.nitroTime = 2.6;
  state.shake = Math.max(state.shake, 0.35);
  AUDIO.nitroBlast();
  updateHud();
}

function activateBoost() {
  if (state.turboCd > 0) return;
  state.boostTime = 1.1;
  state.turboCd = 1.5;
  state.shake = Math.max(state.shake, 0.2);
  AUDIO.boost();
}

/* ---------------------------------------------------------------------
   9. Flujo del juego
   --------------------------------------------------------------------- */
function clearWorld() {
  for (const o of obstacles) obstaclesGroup.remove(o.mesh);
  obstacles.length = 0;
  for (const p of pickups) pickupsGroup.remove(p.mesh);
  pickups.length = 0;
}

function resetRun() {
  state.time = 0;
  state.score = 0;
  state.distance = 0;
  state.speed = 34;
  state.baseSpeed = 34;
  state.nitro = 0;
  state.nitroActive = false;
  state.nitroTime = 0;
  state.boostTime = 0;
  state.turboCd = 0;
  state.shake = 0;
  state.spawnTimer = 1.1;
  state.pickupTimer = 1.8;
  state.overShown = false;

  clearWorld();
  resetPolice();
  fxLife = 0;
  fxMat.opacity = 0;

  carRoot.position.set(0, 0.62, 0);
  carRoot.rotation.set(0, 0, 0);
  carBody.rotation.set(0, 0, 0);

  camera.fov = 72;
  camera.updateProjectionMatrix();
  camera.position.set(0, 3.4, 9.2);

  elFlash.classList.remove('on');
  updateHud();
}

function startRun() {
  resetRun();
  for (const k in keys) keys[k] = false;
  state.phase = 'playing';
  elLoading.style.display = 'none';
  elMenu.style.display = 'none';
  elGameover.style.display = 'none';
  elUi.style.display = 'block';
  AUDIO.resume();
  AUDIO.startEngine();
  if (AUDIO.isMusicOn()) AUDIO.startMusic();
  syncMusicButton();
}

function crash() {
  if (state.phase !== 'playing') return;
  state.phase = 'gameover';
  state.shake = 1;
  if (police.active) {
    police.active = false;
    if (police.mesh) police.mesh.visible = false;
    if (elPursuit) elPursuit.hidden = true;
  }
  AUDIO.crash();
  AUDIO.stopEngine();

  burst(carRoot.position.x, carRoot.position.y + 0.6, 0, 0xff5522, 14);

  elFlash.classList.remove('on');
  // reinicia la animación del destello
  void elFlash.offsetWidth;
  elFlash.classList.add('on');

  const best = writeRecord(state.score);
  elGoPoints.textContent = Math.floor(state.score).toLocaleString('es-AR');
  elGoDist.textContent = Math.floor(state.distance) + 'm';
  elGoBest.textContent = best.toLocaleString('es-AR');

  window.setTimeout(() => {
    if (state.phase !== 'gameover' || state.overShown) return;
    state.overShown = true;
    elUi.style.display = 'none';
    elGameover.style.display = 'flex';
    updateMenuBest();
  }, 700);
}

function backToMenu() {
  state.phase = 'menu';
  clearWorld();
  resetPolice();
  fxLife = 0;
  fxMat.opacity = 0;
  state.speed = 0;
  state.nitro = 0;
  state.nitroActive = false;
  state.shake = 0;
  carRoot.position.set(0, 0.62, 0);
  carRoot.rotation.set(0, 0, 0);
  carBody.rotation.set(0, 0, 0);
  camera.fov = 72;
  camera.updateProjectionMatrix();
  elGameover.style.display = 'none';
  elUi.style.display = 'none';
  elMenu.style.display = 'flex';
  elFlash.classList.remove('on');
  AUDIO.stopEngine();
  updateMenuBest();
  updateHud();
}

btnStart.addEventListener('click', startRun);
btnRetry.addEventListener('click', startRun);
btnMenu.addEventListener('click', backToMenu);

/* ---------------------------------------------------------------------
   10. Lógica de juego
   --------------------------------------------------------------------- */
function scrollWorld(dz) {
  // textura de la pista
  roadTex.offset.y += dz / (ROAD_LEN / ROAD_REPEAT);

  // pilares
  for (const p of pillars) {
    p.position.z += dz;
    if (p.position.z > 30) {
      p.position.z -= PILLAR_SLOTS * PILLAR_GAP;
      // reubicar para variar el paisaje
      for (const child of p.children) {
        if (child.geometry && child.geometry.type === 'BoxGeometry') {
          // pequeña variación de altura al reciclar
          child.scale.y = rand(0.8, 1.3);
        }
      }
    }
  }

  // estelas
  for (let i = 0; i < STREAKS; i++) {
    const s = streakData[i];
    s.z += dz * 2.1;
    if (s.z > 25) {
      s.z -= 400;
      s.x = rand(-17, 17);
      s.y = rand(0.5, 13);
      s.len = rand(2, 8);
    }
    const base = i * 6;
    streakPositions[base] = s.x;
    streakPositions[base + 1] = s.y;
    streakPositions[base + 2] = s.z;
    streakPositions[base + 3] = s.x;
    streakPositions[base + 4] = s.y;
    streakPositions[base + 5] = s.z - s.len;
  }
  streakGeo.attributes.position.needsUpdate = true;
}

function updatePlaying(dt) {
  state.time += dt;

  // ---- velocidad ----
  state.baseSpeed = 34 + Math.min(state.time * 0.75, 46);
  let target = state.baseSpeed;
  if (state.nitroActive) target *= 1.75;
  if (state.boostTime > 0) target *= 1.28;
  state.speed += (target - state.speed) * Math.min(1, dt * 3.2);

  const dz = state.speed * dt;
  state.distance += dz * 0.5;
  state.score += dz * 1.15;
  scrollWorld(dz);

  // ---- nitro / boost ----
  if (state.nitroActive) {
    state.nitroTime -= dt;
    if (state.nitroTime <= 0) {
      state.nitroActive = false;
      updateHud();
    }
  }
  if (state.boostTime > 0) state.boostTime -= dt;
  if (state.turboCd > 0) state.turboCd -= dt;

  // ---- movimiento del auto ----
  const left = keys.KeyA || keys.ArrowLeft;
  const right = keys.KeyD || keys.ArrowRight;
  const up = keys.KeyW || keys.ArrowUp;
  const down = keys.KeyS || keys.ArrowDown;

  const lateral = 11 * dt;
  let spinDir = 0;
  if (left) {
    carRoot.position.x -= lateral;
    spinDir = -1;
  }
  if (right) {
    carRoot.position.x += lateral;
    spinDir = 1;
  }
  carRoot.position.x = clamp(carRoot.position.x, -8.4, 8.4);

  if (up) carRoot.position.y += 5.4 * dt;
  else if (down) carRoot.position.y -= 6.4 * dt;
  else carRoot.position.y += (0.62 - carRoot.position.y) * Math.min(1, dt * 2.2);

  carRoot.position.y = clamp(carRoot.position.y, 0.62, 4.6);

  // Giros en el aire
  const airborne = carRoot.position.y > 1.5;
  if (airborne && spinDir !== 0) {
    carBody.rotation.z += spinDir * dt * 11;
  } else {
    // normalizamos el ángulo para volver suave a la horizontal al aterrizar
    carBody.rotation.z = Math.atan2(Math.sin(carBody.rotation.z), Math.cos(carBody.rotation.z));
    const bank = spinDir * -0.32;
    carBody.rotation.z += (bank - carBody.rotation.z) * Math.min(1, dt * 7);
  }
  const pitch = up ? -0.12 : down ? 0.12 : 0;
  carBody.rotation.x += (pitch - carBody.rotation.x) * Math.min(1, dt * 6);

  // ---- generar obstáculos y recogibles ----
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    state.spawnTimer = Math.max(0.52, 1.15 - state.time * 0.011) * rand(0.85, 1.2);
    spawnObstacle();
  }

  state.pickupTimer -= dt;
  if (state.pickupTimer <= 0) {
    state.pickupTimer = rand(1.3, 2.4);
    if (Math.random() < 0.55) spawnNitro();
    else spawnGem();
  }

  // ---- mover obstáculos ----
  const carCX = carRoot.position.x;
  const carCY = carRoot.position.y + 0.55;

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.mesh.position.z += dz;

    if (o.kind === 'dron') {
      o.mesh.rotation.y += dt * 2.5;
      o.mesh.rotation.z += dt * 1.4;
      o.mesh.position.y = o.mesh.userData.baseY + Math.sin(state.time * 3 + i) * 0.25;
    }

    if (o.mesh.position.z > 26) {
      obstaclesGroup.remove(o.mesh);
      obstacles.splice(i, 1);
      continue;
    }

    // colisión AABB
    const hit =
      Math.abs(o.mesh.position.x - carCX) < o.hx + 0.95 &&
      Math.abs(o.mesh.position.y - carCY) < o.hy + 0.5 &&
      Math.abs(o.mesh.position.z) < o.hz + 1.85;

    if (hit) {
      crash();
      return;
    }
  }

  // ---- mover recogibles ----
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.mesh.position.z += dz;
    p.mesh.rotation.y += dt * 3;
    p.mesh.position.y = p.baseY + Math.sin(state.time * 2.4 + p.phase) * 0.22;

    if (p.mesh.position.z > 26) {
      pickupsGroup.remove(p.mesh);
      pickups.splice(i, 1);
      continue;
    }

    const reached =
      Math.abs(p.mesh.position.x - carCX) < 1.5 &&
      Math.abs(p.mesh.position.y - carCY) < 1.5 &&
      Math.abs(p.mesh.position.z) < 2.1;

    if (reached) {
      if (p.kind === 'nitro') {
        state.nitro = Math.min(3, state.nitro + 1);
        AUDIO.pickupNitro();
        burst(p.mesh.position.x, p.mesh.position.y, 0, 0x2aa8ff, 6);
      } else {
        state.score += 150;
        AUDIO.pickup();
        burst(p.mesh.position.x, p.mesh.position.y, 0, 0xffc832, 5);
      }
      pickupsGroup.remove(p.mesh);
      pickups.splice(i, 1);
      updateHud();
    }
  }

  // ---- motor ----
  updatePolice(dt);
  AUDIO.setEngine(clamp((state.speed - 30) / 70, 0, 1));
  state.shake = Math.max(0, state.shake - dt * 2.2);

  updateHud();
}

function updateMenu(dt) {
  state.time += dt;
  scrollWorld(18 * dt);
  carRoot.position.y = 0.62 + Math.sin(state.time * 1.6) * 0.06;
  carBody.rotation.z += (0 - carBody.rotation.z) * Math.min(1, dt * 4);
  carBody.rotation.x += (0 - carBody.rotation.x) * Math.min(1, dt * 4);
  state.speed = 18;
  for (const g of glows) g.material.opacity = 0.4 + Math.sin(state.time * 5) * 0.12;
}

function updateGameOver(dt) {
  state.shake = Math.max(0, state.shake - dt * 1.6);
  state.speed *= Math.pow(0.06, dt);
  carBody.rotation.z += dt * 2.4;
  for (const g of glows) g.material.opacity = 0.15;
}

function updateCarVisuals(dt) {
  const spin = state.phase === 'playing' ? state.speed * 1.6 : state.speed * 0.9;
  for (const w of wheels) {
    w.mesh.rotation.x += spin * dt;
    w.rim.rotation.x += spin * dt;
    w.spoke.rotation.x += spin * dt;
  }

  const boost = state.nitroActive ? 1 : state.boostTime > 0 ? 0.7 : 0;
  const targetOpacity = 0.35 + boost * 0.65;
  const targetScale = 1.1 + boost * 1.4;
  for (const g of glows) {
    if (state.phase !== 'menu') g.material.opacity += (targetOpacity - g.material.opacity) * Math.min(1, dt * 8);
    g.scale.setScalar(g.scale.x + (targetScale - g.scale.x) * Math.min(1, dt * 8));
  }
  carLight.intensity = 2.2 + boost * 5;

  if (state.nitroActive && Math.random() < 0.5) {
    burst(carRoot.position.x, carRoot.position.y + 0.6, 1.6, 0x00d9ff, 3);
  }
}

function updateCamera(dt) {
  const shake = state.shake;
  const targetX = carRoot.position.x * 0.55;
  const targetY = 3.4 + carRoot.position.y * 0.32;
  camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * 6);
  camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 5);
  camera.position.z = 9.2;
  camera.position.x += rand(-1, 1) * shake * 0.22;
  camera.position.y += rand(-1, 1) * shake * 0.18;

  camera.lookAt(carRoot.position.x * 0.6, 1.35 + carRoot.position.y * 0.25, -16);

  let targetFov = 72;
  if (state.phase === 'playing') {
    targetFov += (state.speed - 34) * 0.06;
    if (state.nitroActive) targetFov += 10;
    if (state.boostTime > 0) targetFov += 5;
  }
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
}

/* ---------------------------------------------------------------------
   11. Bucle principal
   --------------------------------------------------------------------- */
const clock = new THREE.Clock();

function loop() {
  requestAnimationFrame(loop);

  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.phase === 'playing') {
    updatePlaying(dt);
    updateCarVisuals(dt);
  } else if (state.phase === 'menu') {
    updateMenu(dt);
    updateCarVisuals(dt);
  } else if (state.phase === 'gameover') {
    updateGameOver(dt);
    updateCarVisuals(dt);
  }

  updateFx(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
}

/* ---------------------------------------------------------------------
   12. Arranque / carga
   --------------------------------------------------------------------- */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Estado inicial del HUD y del menú
updateHud();
updateMenuBest();
syncMusicButton();
state.phase = 'menu';
state.speed = 18;
scrollWorld(0);
buildPoliceCar();

renderer.render(scene, camera);
loop();

// Ocultar la pantalla de carga y mostrar el menú
window.setTimeout(() => {
  elLoading.style.opacity = '0';
  window.setTimeout(() => {
    elLoading.style.display = 'none';
  }, 600);
  elMenu.style.display = 'flex';
}, 900);
