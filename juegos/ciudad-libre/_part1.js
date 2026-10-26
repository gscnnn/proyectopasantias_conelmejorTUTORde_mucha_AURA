'use strict';

/* =====================================================================
   CIUDAD LIBRE — JUEGOS PRO
   Conducción urbana libre en primera persona.
   Three.js r149 (vendor local) · Web Audio · sin assets externos.

   Secciones (el archivo se arma por partes y se une al final):
     1. Utilidades, estado y escena
     2. Ciudad (calles, edificios, luces, neones)
     3. Tráfico y peatones
     4. Coche y cabina FPV
     5. Espejos y pantallas
     6. Física, controles y audio
     7. Menú, HUD, pausa y bucle
   ===================================================================== */

/* ---------------------------------------------------------------------
   1. Utilidades
   --------------------------------------------------------------------- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cityRand = mulberry32(24051987);
const rand = (a, b) => a + cityRand() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(cityRand() * arr.length)];

/* ---------------------------------------------------------------------
   Ajustes de sesión
   --------------------------------------------------------------------- */
const SETTINGS_KEY = 'ciudadLibre.settings';
const DEFAULT_SETTINGS = {
  time: 'noche',
  traffic: 1,
  peds: 1,
  transmission: 'automatica',
};

let settings = { ...DEFAULT_SETTINGS };

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return;
    if (raw.time === 'dia' || raw.time === 'noche') settings.time = raw.time;
    if (Number.isInteger(raw.traffic)) settings.traffic = clamp(raw.traffic, 0, 3);
    if (Number.isInteger(raw.peds)) settings.peds = clamp(raw.peds, 0, 2);
    if (raw.transmission === 'manual' || raw.transmission === 'automatica') {
      settings.transmission = raw.transmission;
    }
  } catch (e) {
    /* sin preferencias guardadas */
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    /* almacenamiento bloqueado */
  }
}

loadSettings();

/* ---------------------------------------------------------------------
   Referencias de interfaz
   --------------------------------------------------------------------- */
const el = {
  canvas: $('canvas'),
  loading: $('loading'),
  menu: $('menu'),
  hud: $('hud'),
  pause: $('pause'),
  btnDrive: $('btnDrive'),
  btnPause: $('btnPause'),
  btnResume: $('btnResume'),
  btnRestart: $('btnRestart'),
  btnHudRadio: $('btnHudRadio'),
  btnHudLights: $('btnHudLights'),
  hudTime: $('hudTime'),
  clock: $('hudClock'),
  radioStation: $('radioStation'),
  radioFreq: $('radioFreq'),
  radioTrack: $('radioTrack'),
  radioVolFill: $('radioVolFill'),
  hudGear: $('hudGear'),
  toast: $('toast'),
  lamps: [...document.querySelectorAll('.lamp')],
  segRoots: [...document.querySelectorAll('[data-settings-root]')],
};

/* ---------------------------------------------------------------------
   Estado general
   --------------------------------------------------------------------- */
const SPAWN = { x: 3.5, z: 200, heading: 0 };
const DESTINATION = { x: -128, z: -192 };
const WAYPOINT = { x: 3.5, z: -192 };

const state = {
  mode: 'menu', // menu | drive | pause
  ready: false,
  sessionTime: 0,
  clock: 0,
  gpsTick: 0,
  clusterTick: 0,
  mirrorTick: 0,
  mirrorIndex: 0,
  streetTick: 0,
  toastTimer: 0,
  hintDone: false,
  idle: 0,
};

const keys = Object.create(null);

/* ---------------------------------------------------------------------
   Render, cámara y cielo
   --------------------------------------------------------------------- */
const renderer = new THREE.WebGLRenderer({
  canvas: el.canvas,
  antialias: true,
  powerPreference: 'high-performance',
  stencil: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = false;
renderer.autoClear = true;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a1220, 0.0027);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.04, 900);
camera.rotation.order = 'YXZ';
camera.position.set(-0.38, 1.16, 0.16);
camera.rotation.set(-0.045, 0, 0);

const clock = new THREE.Clock();

const carRoot = new THREE.Group();
carRoot.position.set(SPAWN.x, 0, SPAWN.z);
carRoot.rotation.y = SPAWN.heading;
carRoot.add(camera);
scene.add(carRoot);

/* ---------------------------------------------------------------------
   Cielo procedural
   --------------------------------------------------------------------- */
const skyUniforms = {
  topColor: { value: new THREE.Color(0x05090f) },
  bottomColor: { value: new THREE.Color(0x16233a) },
  horizonColor: { value: new THREE.Color(0x2a3d59) },
  sunColor: { value: new THREE.Color(0x000000) },
  sunDir: { value: new THREE.Vector3(0.35, 0.16, -0.92) },
  offset: { value: 26 },
  exponent: { value: 0.8 },
};

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(820, 40, 24),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorld;
      void main() {
        vec3 dir = normalize(vWorld);
        float h = max(dir.y, 0.0);
        vec3 col = mix(horizonColor, bottomColor, smoothstep(0.0, 0.16, h));
        col = mix(col, topColor, pow(h, exponent));
        float sun = pow(max(dot(dir, normalize(sunDir)), 0.0), 320.0);
        float halo = pow(max(dot(dir, normalize(sunDir)), 0.0), 14.0);
        col += sunColor * sun * 3.0 + sunColor * halo * 0.18;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
);
sky.frustumCulled = false;
scene.add(sky);

/* Estrellas */
const starGeo = new THREE.BufferGeometry();
const starPositions = new Float32Array(1400 * 3);
for (let i = 0; i < 1400; i++) {
  const r = 700 + Math.random() * 90;
  const theta = Math.random() * TAU;
  const phi = Math.acos(Math.random() * 0.92 + 0.04);
  starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
  starPositions[i * 3 + 1] = Math.cos(phi) * r * 0.75;
  starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
const starMat = new THREE.PointsMaterial({
  color: 0xdce8ff,
  size: 1.7,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0.9,
  depthWrite: false,
  fog: false,
});
const stars = new THREE.Points(starGeo, starMat);
stars.frustumCulled = false;
scene.add(stars);

/* Resplandor de sol / luna */
function makeGlowTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 4, 128, 128, 126);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.22, outer);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}

const sunSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,246,210,0.95)', 'rgba(255,172,92,0.45)'),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
);
sunSprite.position.set(250, 150, -640);
sunSprite.scale.set(150, 150, 1);
scene.add(sunSprite);

const moonSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(240,247,255,0.98)', 'rgba(150,180,255,0.28)'),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
);
moonSprite.position.set(-300, 260, -520);
moonSprite.scale.set(70, 70, 1);
scene.add(moonSprite);

/* ---------------------------------------------------------------------
   Luces
   --------------------------------------------------------------------- */
const hemi = new THREE.HemisphereLight(0x9dc4ff, 0x2a241d, 0.7);
scene.add(hemi);

const ambient = new THREE.AmbientLight(0x506070, 0.32);
scene.add(ambient);

const sunLight = new THREE.DirectionalLight(0xfff0d2, 2.1);
sunLight.position.set(160, 220, -180);
scene.add(sunLight);

const moonLight = new THREE.DirectionalLight(0x9db9ff, 0.5);
moonLight.position.set(-180, 200, 120);
scene.add(moonLight);

/* ---------------------------------------------------------------------
   Texturas procedurales
   --------------------------------------------------------------------- */
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

function canvasTexture(canvas, repeatX, repeatY) {
  const t = new THREE.CanvasTexture(canvas);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = maxAniso;
  if (repeatX || repeatY) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX || 1, repeatY || 1);
  }
  return t;
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1e24';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const v = 20 + Math.random() * 34;
    g.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.16 + Math.random() * 0.3})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5);
  }
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = `rgba(90,98,110,${0.03 + Math.random() * 0.05})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(Math.random() * 256, Math.random() * 256);
    g.lineTo(Math.random() * 256, Math.random() * 256);
    g.stroke();
  }
  return canvasTexture(c, 60, 60);
}

function makeSidewalkTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#5a5d62';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = 72 + Math.random() * 46;
    g.fillStyle = `rgba(${v},${v},${v + 3},${0.18 + Math.random() * 0.24})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  g.strokeStyle = 'rgba(38,40,43,0.75)';
  g.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 256);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(256, i);
    g.stroke();
  }
  return canvasTexture(c, 6, 6);
}

/* Fachadas con ventanas encendidas */
function makeFacadePair(base, glass, lit, seed, cols, rows, litChance) {
  const rnd = mulberry32(seed);
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.02})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  const e = document.createElement('canvas');
  e.width = w;
  e.height = h;
  const ge = e.getContext('2d');
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, w, h);

  const mx = 11;
  const my = 9;
  const cw = (w - mx * 2) / cols;
  const ch = (h - my * 2) / rows;
  const ww = cw * 0.66;
  const wh = ch * 0.56;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = mx + col * cw + (cw - ww) / 2;
      const y = my + r * ch + (ch - wh) / 2;
      g.fillStyle = glass;
      g.fillRect(x, y, ww, wh);
      g.strokeStyle = 'rgba(10,12,16,0.55)';
      g.lineWidth = 1;
      g.strokeRect(x, y, ww, wh);
      g.fillStyle = 'rgba(255,255,255,0.09)';
      g.fillRect(x, y, ww, wh * 0.22);
      if (rnd() < litChance) {
        ge.fillStyle = lit;
        ge.fillRect(x + 1, y + 1, ww - 2, wh - 2);
        ge.fillStyle = 'rgba(255,255,255,0.5)';
        ge.fillRect(x + 2, y + 2, ww - 4, 2);
      }
    }
  }

  return { map: canvasTexture(c, 1, 1), emissive: canvasTexture(e, 1, 1) };
}

const facadeCache = [
  makeFacadePair('#252a31', '#1a2c3d', '#ffd9a0', 11, 5, 10, 0.4),
  makeFacadePair('#2c2a2d', '#1d2a33', '#cfe6ff', 22, 4, 8, 0.32),
  makeFacadePair('#1f242b', '#233743', '#ffe3b8', 33, 6, 12, 0.46),
  makeFacadePair('#33302c', '#24323a', '#ffcf93', 44, 5, 9, 0.36),
];

/* Textura de neón para carteles */
function makeSignTexture(text, color, bg) {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 320, 96);
  g.fillStyle = bg;
  const r = 10;
  g.beginPath();
  g.moveTo(r, 0);
  g.lineTo(320 - r, 0);
  g.quadraticCurveTo(320, 0, 320, r);
  g.lineTo(320, 96 - r);
  g.quadraticCurveTo(320, 96, 320 - r, 96);
  g.lineTo(r, 96);
  g.quadraticCurveTo(0, 96, 0, 96 - r);
  g.lineTo(0, r);
  g.quadraticCurveTo(0, 0, r, 0);
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.stroke();

  g.font = '900 46px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = 22;
  g.fillStyle = color;
  g.fillText(text, 160, 50);
  g.shadowBlur = 0;

  return canvasTexture(c, 1, 1);
}

/* Entorno tipo ciudad para reflejos */
function makeEnvCube(night) {
  const faces = [];
  for (let f = 0; f < 6; f++) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    if (f === 2) {
      g.fillStyle = night ? '#0a1424' : '#5f9fd8';
      g.fillRect(0, 0, 64, 64);
    } else if (f === 3) {
      g.fillStyle = night ? '#05070c' : '#2e3640';
      g.fillRect(0, 0, 64, 64);
    } else {
      const grad = g.createLinearGradient(0, 0, 0, 64);
      grad.addColorStop(0, night ? '#0a1222' : '#3d78b4');
      grad.addColorStop(0.55, night ? '#14233a' : '#9ec7e8');
      grad.addColorStop(1, night ? '#070b12' : '#4d5560');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      if (night) {
        for (let i = 0; i < 22; i++) {
          const warm = Math.random() < 0.7;
          g.fillStyle = warm ? 'rgba(255,190,110,0.85)' : 'rgba(120,210,255,0.75)';
          g.fillRect(Math.random() * 64, 30 + Math.random() * 30, 1 + Math.random() * 2, 1 + Math.random() * 2);
        }
      }
    }
    faces.push(c);
  }
  const tex = new THREE.CubeTexture(faces);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

const envDay = makeEnvCube(false);
const envNight = makeEnvCube(true);
const envCurrent = { value: envNight };
