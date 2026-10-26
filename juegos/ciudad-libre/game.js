'use strict';

/* =====================================================================
   CIUDAD LIBRE â€” JUEGOS PRO
   ConducciÃ³n urbana libre en primera persona.
   Three.js r149 (vendor local) Â· Web Audio Â· sin assets externos.

   Secciones (el archivo se arma por partes y se une al final):
     1. Utilidades, estado y escena
     2. Ciudad (calles, edificios, luces, neones)
     3. TrÃ¡fico y peatones
     4. Coche y cabina FPV
     5. Espejos y pantallas
     6. FÃ­sica, controles y audio
     7. MenÃº, HUD, pausa y bucle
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
   Ajustes de sesiÃ³n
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
   Render, cÃ¡mara y cielo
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

/* Textura de neÃ³n para carteles */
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

/* ---------------------------------------------------------------------
   2. Ciudad
   --------------------------------------------------------------------- */
const CELL = 64;
const ROAD_HALF = 8;
const BLOCK_HALF = 24;
const ROADS = [];
for (let i = -5; i <= 5; i++) ROADS.push(i * CELL);

const city = {
  group: new THREE.Group(),
  colliders: [],
  blocks: [],
  buildings: [],
  lamps: [],
  pointLights: [],
  neonGroup: null,
  buildingMats: [],
  lampHeadMat: null,
  glowMat: null,
  storeMat: null,
  trafficMats: [],
  groundMat: null,
  sidewalkMat: null,
};
scene.add(city.group);

const _dummy = new THREE.Object3D();

function buildInstances(geo, mat, list, colors) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  mesh.count = list.length;
  if (!list.length) mesh.visible = false;
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    _dummy.position.set(t.x, t.y, t.z);
    _dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    _dummy.scale.set(t.sx === undefined ? 1 : t.sx, t.sy === undefined ? 1 : t.sy, t.sz === undefined ? 1 : t.sz);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
    if (colors && colors[i] !== undefined) mesh.setColorAt(i, colors[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  city.group.add(mesh);
  return mesh;
}

function makeRadialTexture(inner, mid, outer, size) {
  const c = document.createElement('canvas');
  c.width = size || 128;
  c.height = size || 128;
  const g = c.getContext('2d');
  const r = c.width / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.35, mid);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  return canvasTexture(c, 1, 1);
}

const glowPoolTex = makeRadialTexture('rgba(255,214,150,0.9)', 'rgba(255,178,90,0.28)', 'rgba(0,0,0,0)', 128);

function buildCity() {
  /* ---------------- Suelo, asfalto y veredas ---------------- */
  const asphalt = makeAsphaltTexture();
  city.groundMat = new THREE.MeshStandardMaterial({
    map: asphalt,
    color: 0x8f99a6,
    roughness: 0.82,
    metalness: 0.08,
    envMap: envDay,
    envMapIntensity: 0.12,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(820, 820), city.groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  city.group.add(ground);

  const sidewalkTex = makeSidewalkTexture();
  city.sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    color: 0xa7abb2,
    roughness: 0.9,
    metalness: 0.02,
  });
  const sidewalkGeo = new THREE.BoxGeometry(BLOCK_HALF * 2, 0.16, BLOCK_HALF * 2);
  const sidewalkList = [];

  /* ---------------- Bloques, edificios y parques ---------------- */
  const facadeVariants = facadeCache.map((pair) => {
    const mat = new THREE.MeshStandardMaterial({
      map: pair.map,
      emissiveMap: pair.emissive,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.62,
      metalness: 0.18,
      envMap: envDay,
      envMapIntensity: 0.2,
    });
    city.buildingMats.push(mat);
    return mat;
  });

  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.6, metalness: 0.5 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x141a22, roughness: 0.85, metalness: 0.2 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x2d4a2a, roughness: 0.95, metalness: 0 });

  const storeList = [];
  const neonGroup = new THREE.Group();
  neonGroup.visible = false;
  city.neonGroup = neonGroup;
  city.group.add(neonGroup);

  const signWords = [
    ['NOVA', '#ff4d94'],
    ['HOTEL', '#7fe0ff'],
    ['SUSHI', '#ffd166'],
    ['CLUB', '#c084fc'],
    ['CAFÃ‰', '#ffb257'],
    ['MARKET', '#5ef7c4'],
    ['24 H', '#ff6b6b'],
    ['CINE', '#ffd166'],
    ['PIZZA', '#ff9f43'],
    ['BAR', '#ff5c8a'],
    ['GYM', '#66e0ff'],
    ['TECH', '#9b8cff'],
    ['RAMEN', '#ffd166'],
    ['MODA', '#ff8acb'],
    ['AUTO', '#7dd3fc'],
    ['TEATRO', '#fca5a5'],
  ];
  let signIndex = 0;

  for (let ix = -5; ix <= 4; ix++) {
    for (let iz = -5; iz <= 4; iz++) {
      const cx = ix * CELL + CELL / 2;
      const cz = iz * CELL + CELL / 2;
      const dist = Math.hypot(cx, cz);
      const isPark = cityRand() < 0.085 && Math.abs(cx) > 60 && Math.abs(cz) > 60;
      sidewalkList.push({ x: cx, y: 0.08, z: cz });

      if (isPark) {
        const grass = new THREE.Mesh(new THREE.BoxGeometry(43, 0.1, 43), grassMat);
        grass.position.set(cx, 0.18, cz);
        city.group.add(grass);

        const pathMat = new THREE.MeshStandardMaterial({ color: 0x5b5a52, roughness: 0.95 });
        const pathA = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 40), pathMat);
        pathA.position.set(cx, 0.24, cz);
        const pathB = new THREE.Mesh(new THREE.BoxGeometry(40, 0.06, 4.4), pathMat);
        pathB.position.set(cx, 0.24, cz);
        city.group.add(pathA, pathB);

        for (let t = 0; t < 5; t++) {
          city.trees = city.trees || [];
          city.trees.push({ x: cx + rand(-16, 16), z: cz + rand(-16, 16) });
        }
        city.blocks.push({ cx, cz, park: true });
        city.colliders.push({ x0: cx - BLOCK_HALF, x1: cx + BLOCK_HALF, z0: cz - BLOCK_HALF, z1: cz + BLOCK_HALF });
        continue;
      }

      const split = cityRand() < 0.3;
      const distNorm = clamp(dist / 380, 0, 1);
      const baseH = rand(9, 23) + (1 - distNorm) * rand(14, 58);
      const tower = cityRand() < 0.11 ? rand(18, 44) : 0;

      const parts = [];
      if (split) {
        const w = rand(24, 37);
        const d1 = rand(11, 17);
        const d2 = rand(11, 17);
        parts.push({ ox: 0, oz: -11.5, w, d: d1, h: baseH });
        parts.push({ ox: 0, oz: 11.5, w: w + rand(-4, 4), d: d2, h: baseH + rand(-6, 10) + tower });
      } else {
        parts.push({
          ox: rand(-2.5, 2.5),
          oz: rand(-2.5, 2.5),
          w: rand(23, 39),
          d: rand(23, 39),
          h: baseH + tower,
        });
      }

      for (const part of parts) {
        const w = clamp(part.w, 14, 40);
        const d = clamp(part.d, 12, 40);
        const h = clamp(part.h, 8, 118);
        const bx = cx + part.ox;
        const bz = cz + part.oz;

        const geo = new THREE.BoxGeometry(w, h, d);
        const uv = geo.attributes.uv;
        const repX = Math.max(1, Math.round(w / 6.5));
        const repY = Math.max(1, Math.round(h / 8));
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * repY);
        }
        geo.attributes.uv.needsUpdate = true;

        const mat = pick(facadeVariants);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(bx, h / 2 + 0.16, bz);
        city.group.add(mesh);

        /* Remate de techo */
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.34, d + 0.5), roofMat);
        cap.position.set(bx, h + 0.33, bz);
        city.group.add(cap);

        /* Tanque / antena en torres altas */
        if (h > 45) {
          const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, rand(3, 9), 5), darkMetal);
          antenna.position.set(bx + rand(-4, 4), h + 2, bz + rand(-4, 4));
          city.group.add(antenna);
          const beacon = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 6, 5),
            new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false })
          );
          beacon.position.set(antenna.position.x, h + 2 + antenna.geometry.parameters.height / 2, antenna.position.z);
          city.group.add(beacon);
        }

        city.buildings.push({ x: bx, z: bz, w, d, h });

        /* Vidriera iluminada a nivel de calle */
        const signX = bx >= 0 ? -1 : 1;
        storeList.push({
          x: bx + signX * (w / 2 + 0.11),
          y: 1.65,
          z: bz,
          sx: 0.16,
          sy: 2.5,
          sz: d * 0.78,
        });

        /* Cartel de neÃ³n */
        if (h > 11 && cityRand() < 0.42 && Math.hypot(bx, bz) < 280) {
          const [word, color] = signWords[signIndex % signWords.length];
          signIndex++;
          const tex = makeSignTexture(word, color, 'rgba(5,8,14,0.92)');
          const signW = rand(4.2, 6.4);
          const signH = signW * 0.3;
          const signMat = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            side: THREE.DoubleSide,
            toneMapped: false,
            depthWrite: false,
          });
          const plane = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
          const onX = cityRand() < 0.62;
          if (onX) {
            plane.position.set(bx + signX * (w / 2 + 0.55), clamp(h - 2.5, 7, 26), bz + rand(-d * 0.18, d * 0.18));
            plane.rotation.y = signX * Math.PI / 2;
          } else {
            const signZ = bz >= 0 ? -1 : 1;
            plane.position.set(bx + rand(-w * 0.18, w * 0.18), clamp(h - 2.5, 7, 26), bz + signZ * (d / 2 + 0.55));
            plane.rotation.y = signZ > 0 ? 0 : Math.PI;
          }
          neonGroup.add(plane);

          const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, signH * 0.8, 0.1), darkMetal);
          bracket.position.copy(plane.position);
          neonGroup.add(bracket);
        }
      }

      city.blocks.push({ cx, cz, park: false });
      city.colliders.push({ x0: cx - BLOCK_HALF, x1: cx + BLOCK_HALF, z0: cz - BLOCK_HALF, z1: cz + BLOCK_HALF });
    }
  }

  buildInstances(sidewalkGeo, city.sidewalkMat, sidewalkList);

  /* ---------------- Marcas viales ---------------- */
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe6e2d2, toneMapped: false });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xe3b23c, toneMapped: false });
  const dashUnit = new THREE.BoxGeometry(1, 1, 1);

  const centerDashes = [];
  for (const road of ROADS) {
    for (let t = -312; t <= 312; t += 8) {
      if (Math.abs(((t % CELL) + CELL) % CELL) < 6.5) continue;
      centerDashes.push({ x: road, y: 0.015, z: t, sx: 0.15, sy: 0.02, sz: 3.4 });
      centerDashes.push({ x: t, y: 0.015, z: road, sx: 3.4, sy: 0.02, sz: 0.15 });
    }
  }
  buildInstances(dashUnit, yellowMat, centerDashes);

  const edgeLines = [];
  for (const road of ROADS) {
    for (let s = -288; s <= 288; s += CELL) {
      edgeLines.push({ x: road - 7.45, y: 0.014, z: s, sx: 0.14, sy: 0.02, sz: CELL - 8 });
      edgeLines.push({ x: road + 7.45, y: 0.014, z: s, sx: 0.14, sy: 0.02, sz: CELL - 8 });
      edgeLines.push({ x: s, y: 0.014, z: road - 7.45, sx: CELL - 8, sy: 0.02, sz: 0.14 });
      edgeLines.push({ x: s, y: 0.014, z: road + 7.45, sx: CELL - 8, sy: 0.02, sz: 0.14 });
    }
  }
  buildInstances(dashUnit, lineMat, edgeLines);

  const zebra = [];
  for (const rx of ROADS) {
    for (const rz of ROADS) {
      for (let k = -3; k <= 3; k++) {
        zebra.push({ x: rx + k * 2.2, y: 0.018, z: rz - 10.4, sx: 1.15, sy: 0.02, sz: 2.4 });
        zebra.push({ x: rx + k * 2.2, y: 0.018, z: rz + 10.4, sx: 1.15, sy: 0.02, sz: 2.4 });
        zebra.push({ x: rx - 10.4, y: 0.018, z: rz + k * 2.2, sx: 2.4, sy: 0.02, sz: 1.15 });
        zebra.push({ x: rx + 10.4, y: 0.018, z: rz + k * 2.2, sx: 2.4, sy: 0.02, sz: 1.15 });
      }
    }
  }
  buildInstances(dashUnit, lineMat, zebra);

  /* ---------------- Alumbrado pÃºblico ---------------- */
  const lampList = [];
  for (const road of ROADS) {
    for (let p = -288; p <= 288; p += CELL) {
      lampList.push({ x: road + 8.9, z: p, ry: 0 });
      lampList.push({ x: p, z: road + 8.9, ry: Math.PI / 2 });
    }
  }
  city.lamps = lampList;

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b313a, roughness: 0.55, metalness: 0.7 });
  city.lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xe8e2cf,
    emissive: 0xffc477,
    emissiveIntensity: 0,
    roughness: 0.35,
    metalness: 0.2,
  });
  city.glowMat = new THREE.MeshBasicMaterial({
    map: glowPoolTex,
    color: 0xffb877,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  city.storeMat = new THREE.MeshStandardMaterial({
    color: 0x2a251e,
    emissive: 0xffb877,
    emissiveIntensity: 0,
    roughness: 0.3,
    metalness: 0.4,
    envMap: envDay,
    envMapIntensity: 0.3,
  });

  const poles = [];
  const arms = [];
  const heads = [];
  const glows = [];
  for (const l of lampList) {
    const dirX = l.ry === 0 ? -1 : 0;
    const dirZ = l.ry === 0 ? 0 : -1;
    poles.push({ x: l.x, y: 3.1, z: l.z, sx: 1, sy: 1, sz: 1 });
    arms.push({
      x: l.x + dirX * 0.75,
      y: 6.12,
      z: l.z + dirZ * 0.75,
      sx: 1,
      sy: 1,
      sz: 1,
      ry: l.ry,
    });
    heads.push({
      x: l.x + dirX * 1.5,
      y: 6.03,
      z: l.z + dirZ * 1.5,
      sx: 1,
      sy: 1,
      sz: 1,
      ry: l.ry,
    });
    glows.push({
      x: l.x + dirX * 1.5,
      y: 0.025,
      z: l.z + dirZ * 1.5,
      rx: -Math.PI / 2,
      sx: 9,
      sy: 9,
      sz: 1,
    });
  }
  buildInstances(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 6), poleMat, poles);
  buildInstances(new THREE.BoxGeometry(1.55, 0.1, 0.1), poleMat, arms);
  buildInstances(new THREE.BoxGeometry(0.56, 0.12, 0.3), city.lampHeadMat, heads);
  city.glowMesh = buildInstances(new THREE.PlaneGeometry(1, 1), city.glowMat, glows);

  /* ---------------- Vidrieras ---------------- */
  buildInstances(new THREE.BoxGeometry(1, 1, 1), city.storeMat, storeList);

  /* ---------------- Ãrboles ---------------- */
  if (!city.trees) city.trees = [];
  for (const b of city.blocks) {
    if (b.park) continue;
    const n = cityRand() < 0.7 ? 2 : 0;
    for (let i = 0; i < n; i++) {
      city.trees.push({
        x: b.cx + (cityRand() < 0.5 ? -19 : 19) + rand(-1.5, 1.5),
        z: b.cz + rand(-20, 20),
      });
    }
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2e22, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  const trunks = [];
  const leaves = [];
  const leafColors = [];
  const greens = [0x2f5a33, 0x386b3c, 0x28502d, 0x467a3f];
  for (const t of city.trees) {
    trunks.push({ x: t.x, y: 1.25, z: t.z, sx: 1, sy: 1, sz: 1 });
    leaves.push({ x: t.x, y: 3.15, z: t.z, sx: rand(0.85, 1.25), sy: rand(0.9, 1.35), sz: rand(0.85, 1.25) });
    leafColors.push(new THREE.Color(pick(greens)));
  }
  buildInstances(new THREE.CylinderGeometry(0.12, 0.19, 2.5, 6), trunkMat, trunks);
  buildInstances(new THREE.IcosahedronGeometry(1.55, 1), leafMat, leaves, leafColors);

  /* ---------------- SemÃ¡foros ---------------- */
  const trafficPoles = [];
  const trafficHeads = [];
  const redLights = [];
  const greenLights = [];
  const signalRed = new THREE.MeshStandardMaterial({
    color: 0x2a1111,
    emissive: 0xff2b2b,
    emissiveIntensity: 1.8,
    roughness: 0.4,
  });
  const signalGreen = new THREE.MeshStandardMaterial({
    color: 0x0f2418,
    emissive: 0x27e07a,
    emissiveIntensity: 1.8,
    roughness: 0.4,
  });
  city.trafficMats.push(signalRed, signalGreen);
  const trafficDark = new THREE.MeshStandardMaterial({ color: 0x22262d, roughness: 0.6 });

  for (const inter of [
    { x: 0, z: 192 },
    { x: 0, z: 128 },
    { x: 0, z: 256 },
    { x: 64, z: 192 },
  ]) {
    for (let k = 0; k < 2; k++) {
      const sideX = k === 0 ? -1 : 1;
      const sideZ = k === 0 ? 1 : -1;
      const px = inter.x + sideX * 10;
      const pz = inter.z + sideZ * 10;
      trafficPoles.push({ x: px, y: 2.1, z: pz, sx: 1, sy: 1, sz: 1 });
      trafficHeads.push({ x: px, y: 4.28, z: pz, sx: 1, sy: 1, sz: 1, ry: sideX > 0 ? Math.PI / 2 : -Math.PI / 2 });
      redLights.push({ x: px + sideX * 0.02, y: 4.46, z: pz, sx: 1, sy: 1, sz: 1 });
      greenLights.push({ x: px + sideX * 0.02, y: 4.08, z: pz, sx: 1, sy: 1, sz: 1 });
    }
  }
  buildInstances(new THREE.CylinderGeometry(0.08, 0.11, 4.2, 6), trafficDark, trafficPoles);
  buildInstances(new THREE.BoxGeometry(0.34, 0.9, 0.3), trafficDark, trafficHeads);
  buildInstances(new THREE.SphereGeometry(0.1, 8, 6), signalRed, redLights);
  buildInstances(new THREE.SphereGeometry(0.1, 8, 6), signalGreen, greenLights);

  /* ---------------- Skyline lejano ---------------- */
  const skyline = [];
  const skylineColors = [];
  for (let i = 0; i < 70; i++) {
    const ang = (i / 70) * TAU + rand(-0.03, 0.03);
    const radius = rand(400, 520);
    const w = rand(22, 60);
    const h = rand(24, 96);
    skyline.push({
      x: Math.cos(ang) * radius,
      y: h / 2,
      z: Math.sin(ang) * radius,
      sx: w,
      sy: h,
      sz: w,
      ry: rand(0, Math.PI),
    });
    skylineColors.push(new THREE.Color().setHSL(0.58, 0.22, rand(0.04, 0.08)));
  }
  const skylineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.05 });
  buildInstances(new THREE.BoxGeometry(1, 1, 1), skylineMat, skyline, skylineColors);

  /* ---------------- Luces dinÃ¡micas de calle ---------------- */
  for (let i = 0; i < 4; i++) {
    const light = new THREE.PointLight(0xffc477, 0, 24, 2);
    light.position.set(0, 5.8, 0);
    city.group.add(light);
    city.pointLights.push(light);
  }
}

/* ---------------------------------------------------------------------
   3. Coche y cabina FPV
   --------------------------------------------------------------------- */
const carPaint = new THREE.MeshStandardMaterial({
  color: 0xb7c3d2,
  metalness: 0.92,
  roughness: 0.24,
  envMap: envNight,
  envMapIntensity: 1.05,
});
const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd6dde6, metalness: 1, roughness: 0.18, envMap: envNight, envMapIntensity: 1.2 });
const tireMat = new THREE.MeshStandardMaterial({ color: 0x0d0f13, roughness: 0.95, metalness: 0.05 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0x9ba4ae, metalness: 0.95, roughness: 0.28, envMap: envNight, envMapIntensity: 1 });
const glassCarMat = new THREE.MeshStandardMaterial({
  color: 0xa9c6d8,
  metalness: 0.4,
  roughness: 0.06,
  transparent: true,
  opacity: 0.14,
  envMap: envNight,
  envMapIntensity: 1.4,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const dashMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.72, metalness: 0.12 });
const leatherMat = new THREE.MeshStandardMaterial({ color: 0x23252b, roughness: 0.62, metalness: 0.14 });
const seatMat = new THREE.MeshStandardMaterial({ color: 0x2b2b31, roughness: 0.78, metalness: 0.08 });
const alcantaraMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9, metalness: 0.02 });
const carbonMat = new THREE.MeshStandardMaterial({ color: 0x272b33, roughness: 0.4, metalness: 0.6, envMap: envNight, envMapIntensity: 0.6 });
const consoleMat = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.5, metalness: 0.35, envMap: envNight, envMapIntensity: 0.5 });
const brushedMat = new THREE.MeshStandardMaterial({ color: 0x646b76, roughness: 0.35, metalness: 0.95, envMap: envNight, envMapIntensity: 0.9 });
const carpetMat = new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.98 });
const headlightMat = new THREE.MeshStandardMaterial({
  color: 0xd9e8ef,
  emissive: 0xfff2cf,
  emissiveIntensity: 0,
  roughness: 0.18,
  metalness: 0.3,
});
const tailMat = new THREE.MeshStandardMaterial({
  color: 0x3a0a0c,
  emissive: 0xff2222,
  emissiveIntensity: 0.4,
  roughness: 0.35,
  metalness: 0.2,
});
const accentMat = new THREE.MeshStandardMaterial({
  color: 0x3a2a18,
  emissive: 0xffa94d,
  emissiveIntensity: 0.55,
  roughness: 0.4,
  metalness: 0.2,
});

const carBody = new THREE.Group();
const cockpit = new THREE.Group();
const steeringSpin = new THREE.Group();
const mirrors = [];
const screenMats = {};

const headlightL = new THREE.SpotLight(0xfff0cd, 0, 62, 0.5, 0.42, 1.2);
const headlightR = new THREE.SpotLight(0xfff0cd, 0, 62, 0.5, 0.42, 1.2);
let interiorLight = null;

function cbox(w, h, d, mat, x, y, z, rx, ry, rz, parent) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rx) mesh.rotation.x = rx;
  if (ry) mesh.rotation.y = ry;
  if (rz) mesh.rotation.z = rz;
  (parent || cockpit).add(mesh);
  return mesh;
}

function ccyl(rt, rb, h, mat, x, y, z, rx, ry, rz, parent, seg) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat);
  mesh.position.set(x, y, z);
  if (rx) mesh.rotation.x = rx;
  if (ry) mesh.rotation.y = ry;
  if (rz) mesh.rotation.z = rz;
  (parent || cockpit).add(mesh);
  return mesh;
}

function buildCar() {
  carRoot.add(carBody);

  /* CarrocerÃ­a exterior */
  cbox(1.84, 0.4, 4.34, carPaint, 0, 0.56, 0, 0, 0, 0, carBody);
  cbox(1.9, 0.2, 4.1, carPaint, 0, 0.36, 0, 0, 0, 0, carBody);
  cbox(1.7, 0.09, 1.5, carPaint, 0, 0.87, -1.55, 0.025, 0, 0, carBody);
  cbox(1.76, 0.1, 1.35, carPaint, 0, 0.88, 1.62, -0.02, 0, 0, carBody);
  cbox(0.34, 0.13, 1.5, carPaint, -0.79, 0.89, -1.52, 0, 0, 0, carBody);
  cbox(0.34, 0.13, 1.5, carPaint, 0.79, 0.89, -1.52, 0, 0, 0, carBody);
  cbox(1.64, 0.07, 1.45, carPaint, 0, 1.56, 0.08, 0, 0, 0, carBody);
  cbox(1.9, 0.16, 0.42, dashMat, 0, 0.44, -2.16, 0, 0, 0, carBody);
  cbox(1.9, 0.16, 0.42, dashMat, 0, 0.48, 2.17, 0, 0, 0, carBody);
  cbox(1.88, 0.05, 0.5, carbonMat, 0, 0.55, -2.2, 0, 0, 0, carBody);

  /* Faros y pilotos */
  cbox(0.38, 0.12, 0.08, headlightMat, -0.62, 0.83, -2.18, 0, 0, 0, carBody);
  cbox(0.38, 0.12, 0.08, headlightMat, 0.62, 0.83, -2.18, 0, 0, 0, carBody);
  cbox(1.28, 0.08, 0.07, tailMat, 0, 0.86, 2.19, 0, 0, 0, carBody);
  const plate = cbox(0.42, 0.12, 0.04, chromeMat, 0, 0.5, 2.21, 0, 0, 0, carBody);
  plate.material = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.7 });

  /* Ruedas */
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 18), tireMat);
      wheel.position.set(sx * 0.86, 0.35, sz * 1.42);
      wheel.rotation.z = Math.PI / 2;
      carBody.add(wheel);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.26, 12), rimMat);
      rim.position.copy(wheel.position);
      rim.rotation.z = Math.PI / 2;
      carBody.add(rim);
    }
  }

  /* Luces delanteras reales */
  headlightL.position.set(-0.62, 0.84, -2.05);
  headlightL.target.position.set(-1.9, -0.5, -26);
  headlightR.position.set(0.62, 0.84, -2.05);
  headlightR.target.position.set(1.9, -0.5, -26);
  headlightL.castShadow = false;
  headlightR.castShadow = false;
  carRoot.add(headlightL, headlightL.target, headlightR, headlightR.target);

  buildCockpit();
}

/* ---------------------------------------------------------------------
   Cabina
   --------------------------------------------------------------------- */
function buildCockpit() {
  carRoot.add(cockpit);

  /* Piso y tÃºnel */
  cbox(1.82, 0.05, 2.75, carpetMat, 0, 0.38, 0.12);
  cbox(0.42, 0.3, 2.3, consoleMat, 0.12, 0.54, 0.25);
  cbox(0.5, 0.04, 2.2, leatherMat, 0.12, 0.7, 0.25);

  /* Tablero (techo a ~1.04 para no tapar la vista) */
  cbox(1.82, 0.34, 0.64, dashMat, 0, 0.79, -0.8);
  cbox(0.31, 0.075, 0.48, dashMat, -0.755, 0.985, -0.72, 0.03, 0, 0);
  cbox(1.06, 0.075, 0.48, dashMat, 0.38, 0.985, -0.72, 0.03, 0, 0);
  cbox(0.29, 0.035, 0.46, leatherMat, -0.755, 1.028, -0.72, 0.03, 0, 0);
  cbox(1.0, 0.035, 0.46, leatherMat, 0.38, 1.028, -0.72, 0.03, 0, 0);
  cbox(1.6, 0.014, 0.02, accentMat, 0, 1.0, -0.478);
  cbox(1.5, 0.012, 0.1, alcantaraMat, 0, 1.0475, -0.86);
  /* Binnacle del instrumental, encajado entre las dos piezas del tablero */
  cbox(0.44, 0.18, 0.28, consoleMat, -0.38, 1.02, -0.75);

  /* Volante */
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(-0.38, 0.85, -0.44);
  wheelGroup.rotation.x = -0.34;
  cockpit.add(wheelGroup);

  const rimOuter = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.026, 12, 40), leatherMat);
  wheelGroup.add(rimOuter);

  const rimInner = new THREE.Mesh(new THREE.TorusGeometry(0.143, 0.007, 8, 40), chromeMat);
  rimInner.position.z = 0.012;
  wheelGroup.add(rimInner);

  steeringSpin.position.z = 0.004;
  wheelGroup.add(steeringSpin);

  for (let i = 0; i < 3; i++) {
    const ang = Math.PI / 2 + (i * TAU) / 3;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.14, 0.026), brushedMat);
    spoke.position.set(Math.cos(ang) * 0.105, Math.sin(ang) * 0.105, 0);
    spoke.rotation.z = ang - Math.PI / 2;
    steeringSpin.add(spoke);
  }

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.06, 20), carbonMat);
  hub.rotation.x = Math.PI / 2;
  steeringSpin.add(hub);

  const emblem = new THREE.Mesh(
    new THREE.CircleGeometry(0.024, 20),
    new THREE.MeshStandardMaterial({ color: 0xd8b46a, metalness: 0.9, roughness: 0.25, envMap: envNight, envMapIntensity: 0.8 })
  );
  emblem.position.z = 0.033;
  steeringSpin.add(emblem);

  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 24), chromeMat);
  hubRing.position.z = 0.031;
  steeringSpin.add(hubRing);

  ccyl(0.042, 0.05, 0.22, consoleMat, -0.38, 0.85, -0.52, Math.PI / 2, 0, 0);
  cbox(0.03, 0.03, 0.2, carbonMat, -0.38, 0.91, -0.5);
  cbox(0.18, 0.055, 0.03, carbonMat, -0.55, 0.82, -0.4, 0, 0, 0.15);
  cbox(0.18, 0.055, 0.03, carbonMat, -0.21, 0.82, -0.4, 0, 0, -0.15);

  /* Paletas y mandos */
  cbox(0.16, 0.05, 0.045, brushedMat, -0.61, 0.83, -0.4, 0, 0, 0.2);
  cbox(0.16, 0.05, 0.045, brushedMat, -0.15, 0.83, -0.4, 0, 0, -0.2);
  ccyl(0.016, 0.016, 0.18, consoleMat, -0.63, 0.84, -0.36, 0, 0, Math.PI / 2);
  ccyl(0.016, 0.016, 0.18, consoleMat, -0.13, 0.84, -0.36, 0, 0, Math.PI / 2);

  /* Instrumental (pantalla detrÃ¡s del volante) */
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 512;
  clusterCanvas.height = 256;
  const clusterTex = canvasTexture(clusterCanvas, 1, 1);
  clusterTex.minFilter = THREE.LinearFilter;
  clusterTex.generateMipmaps = false;
  screenMats.cluster = new THREE.MeshBasicMaterial({ map: clusterTex, toneMapped: false });
  const clusterPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.15), screenMats.cluster);
  clusterPlane.position.set(-0.38, 1.04, -0.6);
  clusterPlane.rotation.x = -0.1;
  cockpit.add(clusterPlane);
  const clusterBezel = clusterPlane;

  /* Consola central: pantalla GPS */
  cbox(0.36, 0.3, 0.12, consoleMat, 0.05, 0.94, -0.455);
  const gpsCanvas = document.createElement('canvas');
  gpsCanvas.width = 640;
  gpsCanvas.height = 400;
  const gpsTex = canvasTexture(gpsCanvas, 1, 1);
  gpsTex.minFilter = THREE.LinearFilter;
  gpsTex.generateMipmaps = false;
  screenMats.gps = new THREE.MeshBasicMaterial({ map: gpsTex, toneMapped: false });
  const gpsPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.175), screenMats.gps);
  gpsPlane.position.set(0.05, 1.0, -0.365);
  gpsPlane.rotation.x = -0.12;
  gpsPlane.rotation.y = -0.1;
  cockpit.add(gpsPlane);

  /* Clima, botones y salidas de aire */
  cbox(0.34, 0.09, 0.03, carbonMat, 0.58, 0.92, -0.468);
  for (let i = 0; i < 3; i++) {
    ccyl(0.022, 0.022, 0.012, brushedMat, 0.47 + i * 0.11, 0.92, -0.452, Math.PI / 2, 0, 0, cockpit, 10);
  }
  cbox(0.34, 0.075, 0.03, carbonMat, 0.58, 0.84, -0.468);
  for (let i = 0; i < 3; i++) {
    ccyl(0.018, 0.018, 0.014, brushedMat, 0.47 + i * 0.11, 0.84, -0.45, Math.PI / 2, 0, 0, cockpit, 10);
  }
  cbox(0.12, 0.07, 0.14, chromeMat, 0.12, 0.73, -0.35, 0.2, 0, 0);
  cbox(0.4, 0.025, 0.22, carbonMat, 0.12, 0.705, -0.2);
  cbox(0.5, 0.09, 0.55, leatherMat, 0.12, 0.62, -0.08);
  ccyl(0.03, 0.034, 0.2, brushedMat, 0.12, 0.78, -0.1, 0.2, 0, 0);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), carbonMat);
  knob.position.set(0.12, 0.885, -0.115);
  cockpit.add(knob);

  /* Guantera y salpicadero acompaÃ±ante */
  cbox(0.55, 0.18, 0.02, leatherMat, 0.58, 0.7, -0.475);

  /* Asientos */
  for (const sx of [-0.4, 0.43]) {
    cbox(0.5, 0.14, 0.56, seatMat, sx, 0.56, 0.34);
    cbox(0.5, 0.7, 0.14, seatMat, sx, 0.88, 0.66, -0.12, 0, 0);
    cbox(0.3, 0.2, 0.12, seatMat, sx, 1.3, 0.72, -0.12, 0, 0);
    cbox(0.11, 0.24, 0.6, seatMat, sx - 0.26, 0.68, 0.34);
    cbox(0.11, 0.24, 0.6, seatMat, sx + 0.26, 0.68, 0.34);
    cbox(0.06, 0.06, 0.5, accentMat, sx - 0.31, 0.72, 0.34);
    cbox(0.06, 0.06, 0.5, accentMat, sx + 0.31, 0.72, 0.34);
  }

  /* Puertas, laterales y techo */
  for (const sx of [-1, 1]) {
    cbox(0.07, 0.52, 1.9, leatherMat, sx * 0.92, 0.8, 0.18);
    cbox(0.09, 0.09, 0.72, leatherMat, sx * 0.86, 0.86, 0.16);
    cbox(0.05, 0.05, 1.2, accentMat, sx * 0.9, 0.61, 0.1);
    cbox(0.05, 0.03, 0.4, accentMat, sx * 0.9, 1.02, -0.2);
    ccyl(0.075, 0.075, 0.03, carbonMat, sx * 0.87, 0.7, 0.2, 0, 0, Math.PI / 2, cockpit, 14);
    cbox(0.05, 0.38, 1.32, glassCarMat, sx * 0.92, 1.26, 0.04, 0, 0, 0);
    cbox(0.09, 0.06, 0.14, brushedMat, sx * 0.88, 1.0, 0.42);
  }

  cbox(1.78, 0.06, 1.42, alcantaraMat, 0, 1.53, 0.12);
  cbox(1.6, 0.04, 0.3, alcantaraMat, 0, 1.5, -0.32);
  cbox(0.5, 0.035, 0.26, alcantaraMat, -0.4, 1.47, -0.3, 0.06, 0, 0);
  cbox(0.5, 0.035, 0.26, alcantaraMat, 0.4, 1.47, -0.3, 0.06, 0, 0);
  cbox(1.78, 0.72, 0.07, alcantaraMat, 0, 0.98, 1.16);
  cbox(1.4, 0.5, 0.06, glassCarMat, 0, 1.31, 1.13, -0.35, 0, 0);

  /* Parabrisas */
  const windshield = cbox(1.66, 0.52, 0.015, glassCarMat, 0, 1.235, -0.79, 0.68, 0, 0);
  windshield.renderOrder = 2;
  cbox(1.72, 0.06, 0.09, leatherMat, 0, 1.47, -0.6, 0.3, 0, 0);
  cbox(0.09, 0.58, 0.09, leatherMat, -0.88, 1.24, -0.8, 0.55, 0, 0);
  cbox(0.09, 0.58, 0.09, leatherMat, 0.88, 1.24, -0.8, 0.55, 0, 0);
  cbox(0.46, 0.018, 0.018, carbonMat, -0.35, 1.042, -0.955, 0, 0, 0.25);
  cbox(0.46, 0.018, 0.018, carbonMat, 0.25, 1.042, -0.955, 0, 0, 0.25);

  /* Espejo retrovisor central (soporte) */
  cbox(0.32, 0.115, 0.055, consoleMat, 0.02, 1.42, -0.36);
  ccyl(0.018, 0.018, 0.16, consoleMat, 0.02, 1.5, -0.36, 0.25, 0, 0);
  cbox(0.24, 0.075, 0.02, consoleMat, 0.02, 1.42, -0.33);
  cbox(0.06, 0.015, 0.012, accentMat, 0.02, 1.372, -0.33);

  /* Espejos laterales: carcasa */
  cbox(0.17, 0.13, 0.1, consoleMat, -1.02, 1.07, -0.52);
  cbox(0.17, 0.13, 0.1, consoleMat, 1.02, 1.07, -0.52);
  cbox(0.12, 0.05, 0.05, consoleMat, -0.95, 1.02, -0.54);
  cbox(0.12, 0.05, 0.05, consoleMat, 0.95, 1.02, -0.54);
  cbox(0.14, 0.1, 0.012, consoleMat, -1.02, 1.07, -0.466, 0, 0.68, 0);
  cbox(0.14, 0.1, 0.012, consoleMat, 1.02, 1.07, -0.466, 0, -0.68, 0);

  /* Luz interior tenue */
  interiorLight = new THREE.PointLight(0xffd9a8, 0.28, 4.5, 2);
  interiorLight.position.set(0, 1.34, 0.05);
  cockpit.add(interiorLight);

  /* Textura inicial de las pantallas */
  drawCluster();
  drawGPS();
  clusterBezel.visible = true;
  return cockpit;
}

/* ---------------------------------------------------------------------
   4. Espejos funcionales
   --------------------------------------------------------------------- */
function buildMirrors() {
  const defs = [
    {
      name: 'rear',
      w: 384,
      h: 176,
      fov: 42,
      pos: new THREE.Vector3(0.02, 1.41, -0.3),
      target: new THREE.Vector3(0.02, 1.12, 16),
      glass: new THREE.Vector3(0.02, 1.42, -0.315),
      rotY: 0,
      size: [0.25, 0.076],
    },
    {
      name: 'left',
      w: 256,
      h: 130,
      fov: 58,
      pos: new THREE.Vector3(-1.0, 1.06, -0.5),
      target: new THREE.Vector3(-3.4, 0.65, 12),
      glass: new THREE.Vector3(-1.0, 1.07, -0.46),
      rotY: 0.68,
      size: [0.132, 0.082],
    },
    {
      name: 'right',
      w: 256,
      h: 130,
      fov: 58,
      pos: new THREE.Vector3(1.0, 1.06, -0.5),
      target: new THREE.Vector3(3.4, 0.65, 12),
      glass: new THREE.Vector3(1.0, 1.07, -0.46),
      rotY: -0.68,
      size: [0.132, 0.082],
    },
  ];

  for (const d of defs) {
    const rt = new THREE.WebGLRenderTarget(d.w, d.h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    rt.texture.repeat.x = -1;
    rt.texture.offset.x = 1;
    rt.texture.wrapS = THREE.RepeatWrapping;
    rt.texture.anisotropy = Math.min(4, maxAniso);

    const cam = new THREE.PerspectiveCamera(d.fov, d.w / d.h, 0.05, 420);
    cam.rotation.order = 'YXZ';

    const mat = new THREE.MeshBasicMaterial({
      map: rt.texture,
      color: 0xffffff,
      toneMapped: false,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(d.size[0], d.size[1]), mat);
    plane.position.copy(d.glass);
    plane.rotation.y = d.rotY;
    cockpit.add(plane);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(d.size[0] + 0.02, d.size[1] + 0.02, 0.008), consoleMat);
    rim.position.copy(d.glass);
    rim.position.z -= 0.006;
    rim.rotation.y = d.rotY;
    cockpit.add(rim);
    plane.renderOrder = 3;

    mirrors.push({
      name: d.name,
      rt,
      cam,
      plane,
      localPos: d.pos.clone(),
      localTarget: d.target.clone(),
      frame: 0,
    });
  }
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

function updateMirrors() {
  if (!mirrors.length) return;
  state.mirrorTick++;
  if (state.mirrorTick % 4 !== 0) return;
  const mirror = mirrors[state.mirrorIndex % mirrors.length];
  state.mirrorIndex++;

  carRoot.updateMatrixWorld(true);
  _v1.copy(mirror.localPos);
  carRoot.localToWorld(_v1);
  _v2.copy(mirror.localTarget);
  carRoot.localToWorld(_v2);

  mirror.cam.position.copy(_v1);
  mirror.cam.lookAt(_v2);
  mirror.cam.updateMatrixWorld(true);

  carRoot.visible = false;
  renderer.setRenderTarget(mirror.rt);
  renderer.clear();
  renderer.render(scene, mirror.cam);
  renderer.setRenderTarget(null);
  carRoot.visible = true;
}

/* ---------------------------------------------------------------------
   5. Pantallas: GPS e instrumental
   --------------------------------------------------------------------- */
function drawGPS() {
  const canvas = screenMats.gps.map.image;
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const mapW = W;
  const mapH = H;

  g.fillStyle = '#0a1520';
  g.fillRect(0, 0, W, H);

  const scale = 2.0;
  const cx = W / 2;
  const cy = H / 2 + 16;
  const toX = (x) => cx + (x - veh.x) * scale;
  const toY = (z) => cy + (z - veh.z) * scale;

  /* Manzanas */
  g.fillStyle = '#10202c';
  for (const ix of [-5, -3, -1, 1, 3]) {
    for (const iz of [-5, -3, -1, 1, 3]) {
      const bx = ix * CELL + CELL;
      const bz = iz * CELL + CELL;
      const x = toX(bx - 20);
      const y = toY(bz - 20);
      g.fillRect(x, y, 40 * scale, 40 * scale);
    }
  }

  /* Parques */
  g.fillStyle = '#12301f';
  for (const b of city.blocks) {
    if (!b.park) continue;
    g.fillRect(toX(b.cx - 20), toY(b.cz - 20), 40 * scale, 40 * scale);
  }

  /* Calles */
  for (const road of ROADS) {
    g.strokeStyle = '#29414f';
    g.lineWidth = 16 * scale;
    g.beginPath();
    g.moveTo(toX(road), 0);
    g.lineTo(toX(road), mapH);
    g.stroke();
    g.beginPath();
    g.moveTo(0, toY(road));
    g.lineTo(mapW, toY(road));
    g.stroke();
  }

  /* Avenida central destacada */
  g.strokeStyle = '#3c6177';
  g.lineWidth = 17 * scale;
  g.beginPath();
  g.moveTo(toX(0), 0);
  g.lineTo(toX(0), mapH);
  g.stroke();

  /* Ruta */
  g.strokeStyle = '#5ad1ff';
  g.lineWidth = 7;
  g.setLineDash([]);
  g.shadowColor = '#5ad1ff';
  g.shadowBlur = 12;
  g.beginPath();
  g.moveTo(toX(veh.x), toY(veh.z));
  g.lineTo(toX(WAYPOINT.x), toY(veh.z));
  g.lineTo(toX(WAYPOINT.x), toY(WAYPOINT.z));
  g.lineTo(toX(DESTINATION.x), toY(DESTINATION.z));
  g.stroke();
  g.shadowBlur = 0;

  /* Destino */
  const dx = toX(DESTINATION.x);
  const dy = toY(DESTINATION.z);
  if (dx > -20 && dx < W + 20 && dy > -20 && dy < H + 20) {
    g.fillStyle = '#ff5470';
    g.beginPath();
    g.arc(dx, dy, 10, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(dx, dy, 4, 0, TAU);
    g.fill();
  }

  /* VehÃ­culo */
  g.save();
  g.translate(toX(veh.x), toY(veh.z));
  g.rotate(-veh.heading);
  g.shadowColor = '#5ad1ff';
  g.shadowBlur = 14;
  g.fillStyle = '#5ad1ff';
  g.beginPath();
  g.moveTo(0, -13);
  g.lineTo(9, 10);
  g.lineTo(0, 5);
  g.lineTo(-9, 10);
  g.closePath();
  g.fill();
  g.restore();
  g.shadowBlur = 0;

  /* Barra superior */
  g.fillStyle = 'rgba(4,10,16,0.94)';
  g.fillRect(0, 0, W, 58);
  g.fillStyle = '#5ad1ff';
  g.font = '700 22px "Segoe UI", Arial, sans-serif';
  g.fillText('MAPS', 22, 37);
  const dist = Math.hypot(DESTINATION.x - veh.x, DESTINATION.z - veh.z) / 1000;
  const mins = Math.max(1, Math.round((dist / 26) * 60));
  g.fillStyle = '#dceaf4';
  g.font = '600 21px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'right';
  g.fillText(`${mins} min Â· ${dist.toFixed(1)} km`, W - 22, 37);
  g.textAlign = 'left';

  /* InstrucciÃ³n inferior */
  const nextTurnLeft = DESTINATION.x < veh.x;
  g.fillStyle = 'rgba(4,10,16,0.92)';
  g.fillRect(0, H - 66, W, 66);
  g.fillStyle = '#5ad1ff';
  g.font = '700 30px "Segoe UI", Arial, sans-serif';
  g.fillText(nextTurnLeft ? 'â†' : 'â†’', 22, H - 22);
  g.fillStyle = '#eef6fb';
  g.font = '600 21px "Segoe UI", Arial, sans-serif';
  const meters = Math.max(40, Math.round(Math.abs(WAYPOINT.z - veh.z)) * 2);
  g.fillText(nextTurnLeft ? `GirÃ¡ a la izquierda en ${meters} m` : `GirÃ¡ a la derecha en ${meters} m`, 62, H - 28);
  g.fillStyle = 'rgba(238,246,251,0.45)';
  g.font = '500 15px "Segoe UI", Arial, sans-serif';
  g.fillText('AV. CENTRAL Â· destino: Plaza del Puerto', 62, H - 8);

  screenMats.gps.map.needsUpdate = true;
}

function drawCluster() {
  const canvas = screenMats.cluster.map.image;
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const kmh = Math.abs(veh.speed) * 3.6;

  g.fillStyle = '#06090e';
  g.fillRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,178,87,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  /* Arco de RPM */
  const cx = 128;
  const cy = 132;
  const r = 84;
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(255,255,255,0.09)';
  g.beginPath();
  g.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
  g.stroke();
  const rpmT = clamp(veh.rpm / 7200, 0, 1);
  g.strokeStyle = rpmT > 0.82 ? '#ff4d4d' : '#ffb257';
  g.shadowColor = rpmT > 0.82 ? '#ff4d4d' : '#ffb257';
  g.shadowBlur = 18;
  g.beginPath();
  g.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 0.78 + Math.PI * 1.44 * rpmT);
  g.stroke();
  g.shadowBlur = 0;

  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * 0.78 + (Math.PI * 1.44 * i) / 8;
    const x1 = cx + Math.cos(a) * (r - 16);
    const y1 = cy + Math.sin(a) * (r - 16);
    const x2 = cx + Math.cos(a) * (r - 8);
    const y2 = cy + Math.sin(a) * (r - 8);
    g.strokeStyle = i > 6 ? 'rgba(255,90,90,0.85)' : 'rgba(255,255,255,0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }

  g.textAlign = 'center';
  g.fillStyle = '#eef4f9';
  g.font = '300 62px "Segoe UI", Arial, sans-serif';
  g.fillText(String(Math.round(kmh)), cx, 128);
  g.fillStyle = 'rgba(238,244,249,0.4)';
  g.font = '500 15px "Segoe UI", Arial, sans-serif';
  g.fillText('km/h', cx, 152);
  g.fillStyle = '#ffb257';
  g.font = '700 24px "Segoe UI", Arial, sans-serif';
  g.fillText(veh.gear === -1 ? 'R' : veh.gear === 0 ? 'N' : String(veh.gear), cx, 196);
  g.fillStyle = 'rgba(255,178,87,0.45)';
  g.font = '600 12px "Segoe UI", Arial, sans-serif';
  g.fillText('RPM x1000', cx, 218);

  /* Columna derecha */
  const rx = 300;
  g.textAlign = 'left';
  g.fillStyle = 'rgba(238,244,249,0.42)';
  g.font = '600 12px "Segoe UI", Arial, sans-serif';
  g.fillText('COMBUSTIBLE', rx, 46);
  g.fillStyle = 'rgba(255,255,255,0.1)';
  g.fillRect(rx, 56, 170, 8);
  g.fillStyle = '#5ad1ff';
  g.fillRect(rx, 56, 170 * 0.72, 8);

  g.fillStyle = 'rgba(238,244,249,0.42)';
  g.font = '600 12px "Segoe UI", Arial, sans-serif';
  g.fillText('AIRE', rx, 92);
  g.fillStyle = 'rgba(255,255,255,0.1)';
  g.fillRect(rx, 102, 170, 8);
  g.fillStyle = '#ffb257';
  g.fillRect(rx, 102, 170 * 0.48, 8);

  g.fillStyle = 'rgba(238,244,249,0.42)';
  g.font = '600 12px "Segoe UI", Arial, sans-serif';
  g.fillText('HORA', rx, 138);
  g.fillStyle = '#eef4f9';
  g.font = '500 26px "Segoe UI", Arial, sans-serif';
  const now = new Date();
  g.fillText(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, rx, 166);
  g.fillStyle = 'rgba(238,244,249,0.55)';
  g.font = '600 15px "Segoe UI", Arial, sans-serif';
  g.fillText('18 Â°C', rx + 96, 166);

  g.fillStyle = 'rgba(238,244,249,0.36)';
  g.font = '600 12px "Segoe UI", Arial, sans-serif';
  g.fillText('RADIO', rx, 200);
  const st = window.Radio && Radio.station ? Radio.station() : null;
  g.fillStyle = '#ffb257';
  g.font = '600 17px "Segoe UI", Arial, sans-serif';
  g.fillText(st ? `${st.name} Â· ${st.freq}` : 'NOVA FM Â· 101.5', rx, 224);

  /* OdomÃ©tro */
  g.fillStyle = 'rgba(238,244,249,0.3)';
  g.font = '500 12px "Segoe UI", Arial, sans-serif';
  g.fillText(`${veh.distance.toFixed(1)} km recorridos`, rx, 246);

  screenMats.cluster.map.needsUpdate = true;
}

/* ---------------------------------------------------------------------
   6. TrÃ¡fico
   --------------------------------------------------------------------- */
const TRAFFIC_COUNTS = [6, 18, 32, 50];
const MAX_TRAFFIC = 52;
const PED_COUNTS = [0, 26, 58];
const MAX_PEDS = 60;

const traffic = {
  cars: [],
  active: 0,
  body: null,
  cabin: null,
  wheels: null,
  heads: null,
  tails: null,
  bodyMat: null,
};

const pedSim = {
  peds: [],
  active: 0,
  bodies: null,
  heads: null,
  legs: null,
  bodyMat: null,
};

function buildTraffic() {
  traffic.bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.62,
    roughness: 0.32,
    envMap: envNight,
    envMapIntensity: 0.85,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x111821,
    metalness: 0.7,
    roughness: 0.18,
    envMap: envNight,
    envMapIntensity: 1,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.9 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff4d4, toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false });

  const colors = [0xd7dde3, 0x1a1c20, 0x8d98a3, 0xb03038, 0x2f5f9e, 0xd6b13a, 0x2e6b4f, 0x6a4a8a, 0xe0e2e5];
  const lanes = [];
  for (let i = 0; i < MAX_TRAFFIC; i++) {
    const axis = cityRand() < 0.5 ? 'z' : 'x';
    const road = pick(ROADS);
    const dir = cityRand() < 0.5 ? 1 : -1;
    const lane = axis === 'z' ? -dir * 3.4 : dir * 3.4;
    const pos = rand(-320, 320);
    lanes.push({
      axis,
      road,
      dir,
      lane,
      pos,
      speed: rand(6.5, 14.5),
      color: new THREE.Color(pick(colors)),
    });
  }
  traffic.cars = lanes;

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);

  traffic.body = new THREE.InstancedMesh(unitBox, traffic.bodyMat, MAX_TRAFFIC);
  traffic.cabin = new THREE.InstancedMesh(unitBox, cabinMat, MAX_TRAFFIC);
  traffic.wheels = new THREE.InstancedMesh(wheelGeo, wheelMat, MAX_TRAFFIC * 4);
  traffic.heads = new THREE.InstancedMesh(unitBox, headMat, MAX_TRAFFIC);
  traffic.tails = new THREE.InstancedMesh(unitBox, tailMat, MAX_TRAFFIC);

  for (let i = 0; i < MAX_TRAFFIC; i++) {
    traffic.body.setColorAt(i, lanes[i].color);
  }
  if (traffic.body.instanceColor) traffic.body.instanceColor.needsUpdate = true;

  for (const m of [traffic.body, traffic.cabin, traffic.wheels, traffic.heads, traffic.tails]) {
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
  }
}

function placeTrafficCar(car, i) {
  const yaw = car.axis === 'z' ? (car.dir > 0 ? Math.PI : 0) : car.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
  let x;
  let z;
  if (car.axis === 'z') {
    x = car.road + car.lane;
    z = car.pos;
  } else {
    x = car.pos;
    z = car.road + car.lane;
  }

  _dummy.rotation.order = 'YXZ';
  _dummy.position.set(x, 0.63, z);
  _dummy.rotation.set(0, yaw, 0);
  _dummy.scale.set(1.86, 0.52, 4.24);
  _dummy.updateMatrix();
  traffic.body.setMatrixAt(i, _dummy.matrix);

  const cx = x + Math.sin(yaw) * 0.12;
  const cz = z + Math.cos(yaw) * 0.12;
  _dummy.position.set(cx, 1.09, cz);
  _dummy.scale.set(1.56, 0.52, 2.1);
  _dummy.updateMatrix();
  traffic.cabin.setMatrixAt(i, _dummy.matrix);

  let w = 0;
  for (const ox of [-0.82, 0.82]) {
    for (const oz of [-1.36, 1.36]) {
      const wx = x + ox * Math.cos(yaw) + oz * Math.sin(yaw);
      const wz = z - ox * Math.sin(yaw) + oz * Math.cos(yaw);
      _dummy.position.set(wx, 0.34, wz);
      _dummy.rotation.set(0, yaw, Math.PI / 2);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      traffic.wheels.setMatrixAt(i * 4 + w, _dummy.matrix);
      w++;
    }
  }

  const fx = x + Math.sin(yaw) * -2.14;
  const fz = z + Math.cos(yaw) * -2.14;
  _dummy.position.set(fx, 0.84, fz);
  _dummy.rotation.set(0, yaw, 0);
  _dummy.scale.set(1.24, 0.1, 0.06);
  _dummy.updateMatrix();
  traffic.heads.setMatrixAt(i, _dummy.matrix);

  const tx = x + Math.sin(yaw) * 2.14;
  const tz = z + Math.cos(yaw) * 2.14;
  _dummy.position.set(tx, 0.84, tz);
  _dummy.scale.set(1.26, 0.09, 0.06);
  _dummy.updateMatrix();
  traffic.tails.setMatrixAt(i, _dummy.matrix);
}

function applyTrafficDensity() {
  const count = TRAFFIC_COUNTS[settings.traffic] || 0;
  traffic.active = count;
  if (!traffic.body) return;
  traffic.body.count = count;
  traffic.cabin.count = count;
  traffic.wheels.count = count * 4;
  traffic.heads.count = count;
  traffic.tails.count = count;
  for (let i = 0; i < count; i++) {
    placeTrafficCar(traffic.cars[i], i);
  }
  traffic.body.instanceMatrix.needsUpdate = true;
  traffic.cabin.instanceMatrix.needsUpdate = true;
  traffic.wheels.instanceMatrix.needsUpdate = true;
  traffic.heads.instanceMatrix.needsUpdate = true;
  traffic.tails.instanceMatrix.needsUpdate = true;
}

function updateTraffic(dt) {
  if (!traffic.active) return;
  for (let i = 0; i < traffic.active; i++) {
    const car = traffic.cars[i];
    car.pos += car.dir * car.speed * dt;
    if (car.pos > 330) car.pos = -330;
    if (car.pos < -330) car.pos = 330;
    placeTrafficCar(car, i);
  }
  traffic.body.instanceMatrix.needsUpdate = true;
  traffic.cabin.instanceMatrix.needsUpdate = true;
  traffic.wheels.instanceMatrix.needsUpdate = true;
  traffic.heads.instanceMatrix.needsUpdate = true;
  traffic.tails.instanceMatrix.needsUpdate = true;
}

/* Choque simple contra el trÃ¡fico: empuja al jugador y frena */
function resolveTrafficCollision(px, pz) {
  let hit = false;
  for (let i = 0; i < traffic.active; i++) {
    const car = traffic.cars[i];
    let x;
    let z;
    if (car.axis === 'z') {
      x = car.road + car.lane;
      z = car.pos;
    } else {
      x = car.pos;
      z = car.road + car.lane;
    }
    const dx = px - x;
    const dz = pz - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 8.1) {
      const d = Math.max(0.001, Math.sqrt(d2));
      const push = (2.85 - d) / d;
      veh.x += dx * push;
      veh.z += dz * push;
      hit = true;
    }
  }
  if (hit) {
    veh.speed *= 0.35;
    state.shake = Math.max(state.shake, 0.55);
    if (state.mode === 'drive') toast('Â¡Cuidado con el trÃ¡fico!');
  }
  return hit;
}

/* ---------------------------------------------------------------------
   7. Peatones
   --------------------------------------------------------------------- */
function buildPeds() {
  pedSim.bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.02,
  });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xc79a75, roughness: 0.8 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.9 });

  const bodyGeo = new THREE.CapsuleGeometry(0.21, 0.56, 3, 7);
  const headGeo = new THREE.SphereGeometry(0.145, 8, 6);
  const legGeo = new THREE.BoxGeometry(0.14, 0.62, 0.16);

  pedSim.bodies = new THREE.InstancedMesh(bodyGeo, pedSim.bodyMat, MAX_PEDS);
  pedSim.heads = new THREE.InstancedMesh(headGeo, headMat, MAX_PEDS);
  pedSim.legs = new THREE.InstancedMesh(legGeo, legMat, MAX_PEDS * 2);

  const palette = [0x3b6ea5, 0x9e3b3b, 0x2f6b4f, 0x8a6b2f, 0x6b4a8a, 0xc7c3b8, 0x2c2f36, 0xb56b3a, 0x4a7a8a, 0xb04f7a];
  const peds = [];
  for (let i = 0; i < MAX_PEDS; i++) {
    const block = pick(city.blocks);
    peds.push({
      cx: block.cx,
      cz: block.cz,
      side: randInt(0, 3),
      u: cityRand(),
      dir: cityRand() < 0.5 ? 1 : -1,
      speed: rand(0.75, 1.5),
      phase: rand(0, TAU),
      color: new THREE.Color(pick(palette)),
      height: rand(0.92, 1.06),
    });
    pedSim.bodies.setColorAt(i, peds[i].color);
    if (pedSim.bodies.instanceColor) pedSim.bodies.instanceColor.needsUpdate = true;
  }
  pedSim.peds = peds;

  for (const m of [pedSim.bodies, pedSim.heads, pedSim.legs]) {
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
  }
}

const PED_RADIUS = 21.1;

function pedPosition(p) {
  const R = PED_RADIUS;
  let x;
  let z;
  if (p.side === 0) {
    x = p.cx - R + p.u * R * 2;
    z = p.cz - R;
  } else if (p.side === 1) {
    x = p.cx + R;
    z = p.cz - R + p.u * R * 2;
  } else if (p.side === 2) {
    x = p.cx + R - p.u * R * 2;
    z = p.cz + R;
  } else {
    x = p.cx - R;
    z = p.cz + R - p.u * R * 2;
  }
  return { x, z };
}

function applyPedDensity() {
  const count = PED_COUNTS[settings.peds] || 0;
  pedSim.active = count;
  if (!pedSim.bodies) return;
  pedSim.bodies.count = count;
  pedSim.heads.count = count;
  pedSim.legs.count = count * 2;
  updatePeds(0);
}

function updatePeds(dt) {
  if (!pedSim.active) return;
  const t = state.clock;
  for (let i = 0; i < pedSim.active; i++) {
    const p = pedSim.peds[i];
    p.u += (p.dir * p.speed * dt) / (PED_RADIUS * 2);
    if (p.u > 1) {
      p.u -= 1;
      p.side = (p.side + 1) % 4;
    } else if (p.u < 0) {
      p.u += 1;
      p.side = (p.side + 3) % 4;
    }

    const pos = pedPosition(p);
    const baseYaw = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][p.side];
    const yaw = p.dir > 0 ? baseYaw : baseYaw + Math.PI;
    const bob = Math.sin(t * 7 + p.phase) * 0.035;
    const swing = Math.sin(t * 7 + p.phase) * 0.55;

    _dummy.rotation.order = 'YXZ';
    _dummy.position.set(pos.x, 1.04 + bob, pos.z);
    _dummy.rotation.set(0, yaw, 0);
    _dummy.scale.set(1, p.height, 1);
    _dummy.updateMatrix();
    pedSim.bodies.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(pos.x, 1.72 + bob * 1.4, pos.z);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    pedSim.heads.setMatrixAt(i, _dummy.matrix);

    for (let k = 0; k < 2; k++) {
      const off = k === 0 ? -0.11 : 0.11;
      const ox = off * Math.cos(yaw);
      const oz = -off * Math.sin(yaw);
      _dummy.position.set(pos.x + ox, 0.36, pos.z + oz);
      _dummy.rotation.set(yaw, yaw, swing * (k === 0 ? 1 : -1));
      _dummy.rotation.order = 'YXZ';
      _dummy.rotation.set(k === 0 ? swing : -swing, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      pedSim.legs.setMatrixAt(i * 2 + k, _dummy.matrix);
    }
  }
  pedSim.bodies.instanceMatrix.needsUpdate = true;
  pedSim.heads.instanceMatrix.needsUpdate = true;
  pedSim.legs.instanceMatrix.needsUpdate = true;
}

/* ---------------------------------------------------------------------
   8. VehÃ­culo: estado, fÃ­sica y controles
   --------------------------------------------------------------------- */
const veh = {
  x: SPAWN.x,
  z: SPAWN.z,
  heading: SPAWN.heading,
  speed: 0,
  steer: 0,
  gear: 1,
  rpm: 900,
  throttle: 0,
  distance: 0,
  clutch: false,
  lights: 0,
  hazard: false,
  hazardPhase: 0,
  hazardOn: false,
  reverseTimer: 0,
  shiftTimer: 0,
  crashTimer: 0,
  handbrake: false,
};

const GEAR_TOPS = [0, 9, 15.5, 22.5, 30.5, 39, 48];
const WHEELBASE = 2.72;

/* Indicadores Ã¡mbar de balizas */
const indicatorMat = new THREE.MeshStandardMaterial({
  color: 0x3a2a12,
  emissive: 0xffa22e,
  emissiveIntensity: 0.08,
  roughness: 0.45,
  metalness: 0.2,
});
(function buildIndicators() {
  const positions = [
    [-0.76, 0.86, -2.17],
    [0.76, 0.86, -2.17],
    [-0.72, 0.88, 2.16],
    [0.72, 0.88, 2.16],
  ];
  for (const p of positions) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.04), indicatorMat);
    mesh.position.set(p[0], p[1], p[2]);
    carBody.add(mesh);
  }
})();

const app = {
  renderer,
  scene,
  camera,
  city,
  traffic,
  pedSim,
  veh,
  state,
  settings,
  mirrors,
  get carRoot() {
    return carRoot;
  },
  get cockpit() {
    return cockpit;
  },
};

/* ---------------------------------------------------------------------
   Audio del vehÃ­culo
   --------------------------------------------------------------------- */
const autoAudio = {
  ctx: null,
  master: null,
  engineGain: null,
  engineFilter: null,
  o1: null,
  o2: null,
  o3: null,
  windGain: null,
  skidGain: null,
  started: false,

  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(comp);
    this.master = master;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    filter.connect(gain);
    gain.connect(master);
    this.engineFilter = filter;
    this.engineGain = gain;

    const mk = (type, freq, vol) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = vol;
      o.connect(g);
      g.connect(filter);
      o.start();
      return o;
    };
    this.o1 = mk('sawtooth', 55, 0.5);
    this.o2 = mk('square', 110, 0.16);
    this.o3 = mk('sine', 27.5, 0.55);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 620;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    wind.start();
    this.windGain = windGain;

    const skid = ctx.createBufferSource();
    skid.buffer = noise;
    skid.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1700;
    skidFilter.Q.value = 1.1;
    const skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skid.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(master);
    skid.start();
    this.skidGain = skidGain;

    this.started = true;
    return true;
  },

  start() {
    if (!this.init()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },

  update(rpm, throttle, speed, skid, active) {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    const base = 46 + clamp((rpm - 800) / 6400, 0, 1) * 330;
    this.o1.frequency.setTargetAtTime(base, t, 0.05);
    this.o2.frequency.setTargetAtTime(base * 2.01, t, 0.05);
    this.o3.frequency.setTargetAtTime(base * 0.5, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(380 + (rpm / 7000) * 2400, t, 0.08);
    const load = active ? 0.032 + throttle * 0.035 + Math.min(Math.abs(speed), 40) * 0.00055 : 0;
    this.engineGain.gain.setTargetAtTime(load, t, 0.1);
    this.windGain.gain.setTargetAtTime(active ? Math.min(0.055, speed * speed * 0.00004) : 0, t, 0.2);
    this.skidGain.gain.setTargetAtTime(active && skid ? 0.07 : 0, t, 0.05);
  },

  horn() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
    g.gain.setValueAtTime(0.11, t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    g.connect(this.master);
    for (const f of [415, 523]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(g);
      o.start(t);
      o.stop(t + 0.45);
    }
  },

  tick(strong) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = strong ? 980 : 1450;
    g.gain.setValueAtTime(strong ? 0.028 : 0.016, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.06);
  },
};

/* ---------------------------------------------------------------------
   FÃ­sica del coche
   --------------------------------------------------------------------- */
function gearLabel() {
  if (veh.gear === -1) return 'R';
  if (veh.gear === 0) return 'N';
  return settings.transmission === 'automatica' ? `D${veh.gear}` : String(veh.gear);
}

function autoGear(dt, throttleIn, brakeIn) {
  if (veh.gear === -1) {
    if (throttleIn && veh.speed > -0.6) veh.gear = 1;
    return;
  }
  let target = 1;
  const sp = Math.abs(veh.speed);
  for (let g = 1; g <= 5; g++) {
    if (sp > GEAR_TOPS[g] * 0.8) target = g + 1;
  }
  veh.gear = target;

  if (brakeIn && sp < 0.6 && !throttleIn) {
    veh.reverseTimer += dt;
    if (veh.reverseTimer > 0.45) {
      veh.gear = -1;
      veh.reverseTimer = 0;
      toast('Marcha atrÃ¡s (R)');
    }
  } else {
    veh.reverseTimer = 0;
  }
}

function updateDriving(dt) {
  const throttleIn = keys.w || keys.arrowup ? 1 : 0;
  const brakeIn = keys.s || keys.arrowdown ? 1 : 0;
  const steerIn = (keys.a || keys.arrowleft ? 1 : 0) - (keys.d || keys.arrowright ? 1 : 0);
  veh.handbrake = !!keys[' '];
  veh.clutch = !!keys.shift;
  veh.throttle = lerp(veh.throttle, throttleIn, Math.min(1, dt * 7));

  if (settings.transmission === 'automatica') {
    autoGear(dt, throttleIn, brakeIn);
  } else {
    veh.reverseTimer = 0;
  }

  const sp = veh.speed;
  const gearTop = GEAR_TOPS[Math.max(1, veh.gear)];
  let accel = 0;

  if (veh.gear > 0) {
    if (throttleIn && sp < gearTop) {
      const power = 6.9 * (1 - clamp(sp / gearTop, 0, 1) * 0.72);
      accel += power * (veh.clutch ? 0.08 : 1);
    }
    if (brakeIn) {
      if (sp > 0.15) accel -= 12.5;
    }
  } else if (veh.gear === -1) {
    if (brakeIn && sp > -9) accel -= 5.8;
    if (throttleIn && sp < -0.15) accel += 12;
  }

  if (veh.handbrake) {
    if (Math.abs(sp) > 0.2) accel -= Math.sign(sp) * 11;
  }

  if (veh.gear !== -1) {
    if (!throttleIn && !brakeIn && Math.abs(sp) > 0.05) accel -= Math.sign(sp) * 0.9;
    if (throttleIn && veh.gear > 0 && sp >= gearTop) accel -= 0.6;
  }

  const drag = Math.sign(sp) * (0.28 + Math.abs(sp) * 0.014);
  if (Math.abs(sp) > 0.05) accel -= drag;

  veh.speed = sp + accel * dt;
  if (veh.speed > 50) veh.speed = 50;
  if (veh.speed < -9) veh.speed = -9;

  if (brakeIn && veh.gear > 0 && veh.speed < 0.35 && !veh.handbrake) veh.speed = Math.max(0, veh.speed);
  if (throttleIn && veh.gear === -1 && veh.speed > -0.35) veh.speed = Math.min(0, veh.speed);
  if (veh.gear === 0 && Math.abs(veh.speed) < 0.25) veh.speed = 0;

  /* DirecciÃ³n */
  const speedAbs = Math.abs(veh.speed);
  const steerMax = 0.5 / (1 + speedAbs * 0.055);
  const steerTarget = steerIn * steerMax;
  veh.steer = lerp(veh.steer, steerTarget, Math.min(1, dt * 7.5));
  if (speedAbs > 0.12) {
    const grip = veh.handbrake ? 0.5 : clamp(1 - speedAbs / 90, 0.55, 1);
    veh.heading += (veh.speed / WHEELBASE) * Math.tan(veh.steer) * grip * dt;
  }

  /* PosiciÃ³n */
  const oldX = veh.x;
  const oldZ = veh.z;
  veh.x += -Math.sin(veh.heading) * veh.speed * dt;
  veh.z += -Math.cos(veh.heading) * veh.speed * dt;
  veh.distance += Math.abs(veh.speed) * dt / 1000;

  resolveCityCollision();
  resolveTrafficCollision(veh.x, veh.z);

  /* Balizas */
  veh.hazardPhase += dt;
  if (veh.hazard && veh.hazardPhase > 0.46) {
    veh.hazardPhase = 0;
    veh.hazardOn = !veh.hazardOn;
    autoAudio.tick(true);
  }
  if (!veh.hazard) {
    veh.hazardOn = false;
    veh.hazardPhase = 0;
  }
  indicatorMat.emissiveIntensity = veh.hazardOn ? 3.2 : 0.06;

  /* RPM */
  let rpmTarget;
  if (veh.gear === 0) {
    rpmTarget = 900 + throttleIn * 2400;
  } else if (veh.clutch) {
    rpmTarget = 1000 + throttleIn * 4200;
  } else {
    const top = GEAR_TOPS[Math.max(1, veh.gear)];
    rpmTarget = 900 + clamp(Math.abs(veh.speed) / top, 0, 1.12) * 6300 + throttleIn * 380;
  }
  veh.rpm = lerp(veh.rpm, clamp(rpmTarget, 800, 7200), Math.min(1, dt * 6));

  if (veh.crashTimer > 0) veh.crashTimer -= dt;
  if (Math.abs(veh.speed) < 0.05) veh.speed = 0;

  autoAudio.update(veh.rpm, veh.throttle, Math.abs(veh.speed), veh.handbrake && Math.abs(veh.speed) > 4, true);
  return oldX !== veh.x || oldZ !== veh.z;
}

function resolveCityCollision() {
  let hit = false;
  for (const c of city.colliders) {
    if (veh.x < c.x0 - 30 || veh.x > c.x1 + 30 || veh.z < c.z0 - 30 || veh.z > c.z1 + 30) continue;
    const r = 1.15;
    const x0 = c.x0 - r;
    const x1 = c.x1 + r;
    const z0 = c.z0 - r;
    const z1 = c.z1 + r;
    if (veh.x > x0 && veh.x < x1 && veh.z > z0 && veh.z < z1) {
      const dxL = veh.x - x0;
      const dxR = x1 - veh.x;
      const dzT = veh.z - z0;
      const dzB = z1 - veh.z;
      const min = Math.min(dxL, dxR, dzT, dzB);
      if (min === dxL) veh.x = x0;
      else if (min === dxR) veh.x = x1;
      else if (min === dzT) veh.z = z0;
      else veh.z = z1;
      hit = true;
    }
  }

  if (veh.x < -338) {
    veh.x = -338;
    hit = true;
  }
  if (veh.x > 338) {
    veh.x = 338;
    hit = true;
  }
  if (veh.z < -338) {
    veh.z = -338;
    hit = true;
  }
  if (veh.z > 338) {
    veh.z = 338;
    hit = true;
  }

  if (hit) {
    veh.speed *= 0.28;
    state.shake = Math.max(state.shake, 0.7);
    if (veh.crashTimer <= 0) {
      veh.crashTimer = 1.8;
      toast('Cuidado con el cordÃ³n y los edificios');
      autoAudio.tick(true);
    }
  }
}

function updateCamera(dt) {
  carRoot.position.set(veh.x, 0, veh.z);
  carRoot.rotation.y = veh.heading;

  const speedN = clamp(Math.abs(veh.speed) / 34, 0, 1);
  const bob = Math.sin(state.clock * 15) * 0.0016 * speedN + Math.sin(state.clock * 1.6) * 0.0009;
  state.shake = Math.max(0, state.shake - dt * 1.8);
  const shake = state.shake * 0.003;

  camera.position.set(-0.38, 1.16 + bob, 0.16);
  camera.rotation.x = -0.045 + Math.sin(state.clock * 2.3) * 0.0012;
  const targetZ = -veh.steer * 0.12 * speedN - shake * Math.sin(state.clock * 42);
  camera.rotation.z = lerp(camera.rotation.z, targetZ, Math.min(1, dt * 6));
  camera.rotation.y = shake * Math.cos(state.clock * 37);
}

/* Luces del coche */
function setLights(mode) {
  veh.lights = clamp(mode, 0, 2);
  const night = settings.time === 'noche';
  const k = veh.lights;
  headlightMat.emissiveIntensity = k === 0 ? 0 : k === 1 ? 1.5 : 2.4;
  const base = k === 0 ? 0 : night ? (k === 1 ? 3.1 : 5.4) : 0.75;
  headlightL.intensity = base;
  headlightR.intensity = base;
  headlightL.angle = k === 2 ? 0.4 : 0.52;
  headlightR.angle = k === 2 ? 0.4 : 0.52;
  headlightL.distance = k === 2 ? 95 : 62;
  headlightR.distance = k === 2 ? 95 : 62;
  headlightL.target.position.set(-1.9, k === 2 ? 1.6 : -0.5, -30);
  headlightR.target.position.set(1.9, k === 2 ? 1.6 : -0.5, -30);
  updateHUD(0);
}

function cycleLights() {
  setLights((veh.lights + 1) % 3);
  toast(
    veh.lights === 0
      ? 'Luces apagadas'
      : veh.lights === 1
      ? 'Luces bajas encendidas'
      : 'Luces altas encendidas'
  );
}

function toggleHazards() {
  veh.hazard = !veh.hazard;
  veh.hazardPhase = 0;
  veh.hazardOn = false;
  toast(veh.hazard ? 'Balizas encendidas' : 'Balizas apagadas');
  updateHUD(0);
}

function manualShift(dir) {
  if (settings.transmission !== 'manual') {
    toast('TransmisiÃ³n automÃ¡tica');
    return;
  }
  if (!veh.clutch) {
    toast('PisÃ¡ el embrague (Shift) para cambiar');
    return;
  }
  const next = clamp(veh.gear + dir, -1, 6);
  if (next === veh.gear) return;
  veh.gear = next;
  autoAudio.tick(false);
  toast(`Cambio: ${gearLabel()}`);
}

/* Puntos de calle cercanos para luz dinÃ¡mica */
function updateStreetLights(dt) {
  state.streetTick += dt;
  if (state.streetTick < 0.28) return;
  state.streetTick = 0;
  const night = settings.time === 'noche';
  if (!night) {
    for (const l of city.pointLights) l.intensity = 0;
    return;
  }

  const best = [];
  for (const lamp of city.lamps) {
    const dx = veh.x - lamp.x;
    const dz = veh.z - lamp.z;
    const d2 = dx * dx + dz * dz;
    if (best.length < 4) {
      best.push({ lamp, d2 });
      best.sort((a, b) => a.d2 - b.d2);
    } else if (d2 < best[3].d2) {
      best[3] = { lamp, d2 };
      best.sort((a, b) => a.d2 - b.d2);
    }
  }

  for (let i = 0; i < city.pointLights.length; i++) {
    const light = city.pointLights[i];
    const entry = best[i];
    if (!entry) {
      light.intensity = 0;
      continue;
    }
    const hx = entry.lamp.x + (entry.lamp.ry === 0 ? -1.5 : 0);
    const hz = entry.lamp.z + (entry.lamp.ry === 0 ? 0 : -1.5);
    light.position.set(hx, 5.9, hz);
    light.intensity = clamp(1.5 - entry.d2 / 9000, 0.25, 1.5);
  }
}

/* ---------------------------------------------------------------------
   9. HUD, radio y avisos
   --------------------------------------------------------------------- */
function toast(message) {
  if (!el.toast) return;
  el.toast.textContent = message;
  el.toast.classList.add('is-on');
  state.toastTimer = 2.4;
}

function syncRadioHud(payload) {
  const st = payload && payload.station ? payload.station : window.Radio ? Radio.station() : null;
  if (st) {
    if (el.radioStation) el.radioStation.textContent = st.name;
    if (el.radioFreq) el.radioFreq.textContent = st.freq;
  }
  if (el.radioTrack) {
    const title = payload && payload.title ? payload.title : window.Radio ? Radio.currentTitle() : 'â€”';
    el.radioTrack.textContent = title === 'â€”' ? 'MÃºsica en vivo' : title;
  }
  if (el.radioVolFill) {
    const vol = payload ? payload.volume : window.Radio ? Radio.volume : 0.42;
    const muted = payload ? payload.muted : window.Radio ? Radio.muted : false;
    el.radioVolFill.style.width = muted ? '0%' : `${Math.round(vol * 100)}%`;
  }
}

function updateHUD(dt) {
  if (el.hudGear) {
    const g = el.hudGear.firstElementChild;
    const s = el.hudGear.lastElementChild;
    if (g) g.textContent = gearLabel();
    if (s) s.textContent = `${Math.round(Math.abs(veh.speed) * 3.6)} km/h`;
  }
  if (el.hudTime) el.hudTime.textContent = settings.time === 'noche' ? 'NOCHE' : 'DÃA';
  for (const lamp of el.lamps) {
    const kind = lamp.dataset.lamp;
    let on = false;
    if (kind === 'low') on = veh.lights >= 1;
    if (kind === 'high') on = veh.lights === 2;
    if (kind === 'hazard') on = veh.hazard;
    lamp.classList.toggle('is-on', on);
  }
  if (dt && state.toastTimer > 0) {
    state.toastTimer -= dt;
    if (state.toastTimer <= 0 && el.toast) el.toast.classList.remove('is-on');
  }
}

/* ---------------------------------------------------------------------
   10. Ajustes de sesiÃ³n (menÃº y pausa)
   --------------------------------------------------------------------- */
const TRAFFIC_LABELS = ['Bajo', 'Medio', 'Alto', 'Hora pico'];
const PED_LABELS = ['VacÃ­o', 'Moderado', 'Concurrido'];

function settingsMarkup() {
  return `
    <div class="opt">
      <div class="opt__row"><span class="opt__label">Modo de tiempo</span><span class="opt__val" data-out="time">Noche</span></div>
      <div class="seg" data-seg="time">
        <button type="button" data-set="time" data-value="dia">DÃ­a</button>
        <button type="button" data-set="time" data-value="noche">Noche</button>
      </div>
    </div>
    <div class="opt">
      <div class="opt__row"><span class="opt__label">TrÃ¡fico</span><span class="opt__val" data-out="traffic">Medio</span></div>
      <input type="range" min="0" max="3" step="1" value="1" data-range="traffic" aria-label="Densidad de trÃ¡fico">
      <div class="ticks" data-ticks="traffic">
        <span>Bajo</span><span>Medio</span><span>Alto</span><span>Hora pico</span>
      </div>
    </div>
    <div class="opt">
      <div class="opt__row"><span class="opt__label">Peatones</span><span class="opt__val" data-out="peds">Moderado</span></div>
      <input type="range" min="0" max="2" step="1" value="1" data-range="peds" aria-label="Cantidad de peatones">
      <div class="ticks" data-ticks="peds">
        <span>VacÃ­o</span><span>Moderado</span><span>Concurrido</span>
      </div>
    </div>
    <div class="opt">
      <div class="opt__row"><span class="opt__label">TransmisiÃ³n</span><span class="opt__val" data-out="transmission">AutomÃ¡tica</span></div>
      <div class="seg" data-seg="transmission">
        <button type="button" data-set="transmission" data-value="manual">Manual</button>
        <button type="button" data-set="transmission" data-value="automatica">AutomÃ¡tica</button>
      </div>
    </div>
  `;
}

function mountSettings() {
  for (const root of el.segRoots) {
    root.innerHTML = settingsMarkup();
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-set]');
      if (!btn) return;
      const key = btn.dataset.set;
      const value = btn.dataset.value;
      settings[key] = value;
      if (key === 'transmission' && value === 'automatica' && veh.gear === -1) veh.gear = 1;
      applySettings();
      autoAudio.tick(false);
    });
    root.addEventListener('input', (e) => {
      const range = e.target.closest('input[data-range]');
      if (!range) return;
      settings[range.dataset.range] = parseInt(range.value, 10);
      applySettings();
    });
  }
}

function syncSettingsUI() {
  for (const root of el.segRoots) {
    for (const btn of root.querySelectorAll('button[data-set]')) {
      const key = btn.dataset.set;
      btn.classList.toggle('is-active', settings[key] === btn.dataset.value);
    }
    for (const range of root.querySelectorAll('input[data-range]')) {
      const key = range.dataset.range;
      range.value = settings[key];
      const max = parseInt(range.max, 10);
      const pct = max > 0 ? (settings[key] / max) * 100 : 0;
      range.style.setProperty('--fill', `${pct}%`);
    }
    const timeOut = root.querySelector('[data-out="time"]');
    if (timeOut) timeOut.textContent = settings.time === 'noche' ? 'Noche' : 'DÃ­a';
    const trafficOut = root.querySelector('[data-out="traffic"]');
    if (trafficOut) trafficOut.textContent = TRAFFIC_LABELS[settings.traffic];
    const pedOut = root.querySelector('[data-out="peds"]');
    if (pedOut) pedOut.textContent = PED_LABELS[settings.peds];
    const transOut = root.querySelector('[data-out="transmission"]');
    if (transOut) transOut.textContent = settings.transmission === 'manual' ? 'Manual' : 'AutomÃ¡tica';

    for (const ticks of root.querySelectorAll('[data-ticks]')) {
      const key = ticks.dataset.ticks;
      [...ticks.children].forEach((span, i) => span.classList.toggle('is-on', i === settings[key]));
    }
  }
}

/* ---------------------------------------------------------------------
   11. DÃ­a / noche y aplicaciÃ³n de ajustes
   --------------------------------------------------------------------- */
function applyTimeOfDay() {
  const night = settings.time === 'noche';
  const day = !night;

  skyUniforms.topColor.value.setHex(night ? 0x03060d : 0x3f7fc4);
  skyUniforms.bottomColor.value.setHex(night ? 0x0a1322 : 0x9dc4e2);
  skyUniforms.horizonColor.value.setHex(night ? 0x17243a : 0xdfeaf3);
  skyUniforms.sunColor.value.setHex(night ? 0x0a1222 : 0xffedc4);
  skyUniforms.exponent.value = night ? 0.9 : 0.72;

  sunLight.intensity = day ? 2.2 : 0;
  moonLight.intensity = night ? 0.55 : 0;
  hemi.intensity = night ? 0.22 : 0.9;
  hemi.color.setHex(night ? 0x8aa8d8 : 0xbdd8ff);
  hemi.groundColor.setHex(night ? 0x161410 : 0x4a4032);
  ambient.intensity = night ? 0.18 : 0.3;
  ambient.color.setHex(night ? 0x2c3a52 : 0x5a6c7d);

  scene.fog.color.setHex(night ? 0x050a14 : 0xb9cfe0);
  scene.fog.density = night ? 0.0031 : 0.0017;
  renderer.toneMappingExposure = night ? 1.16 : 1.0;

  starMat.opacity = night ? 0.85 : 0;
  stars.visible = night;
  sunSprite.visible = day;
  moonSprite.visible = night;

  for (const mat of city.buildingMats) {
    mat.emissiveIntensity = night ? 1.25 : 0;
    mat.envMap = night ? envNight : envDay;
    mat.envMapIntensity = night ? 0.35 : 0.18;
  }
  if (city.storeMat) {
    city.storeMat.emissiveIntensity = night ? 1.25 : 0;
    city.storeMat.envMap = night ? envNight : envDay;
  }
  if (city.lampHeadMat) city.lampHeadMat.emissiveIntensity = night ? 2.6 : 0;
  if (city.glowMat) city.glowMat.opacity = night ? 0.5 : 0;
  if (city.neonGroup) city.neonGroup.visible = night;
  if (city.groundMat) {
    city.groundMat.envMap = night ? envNight : envDay;
    city.groundMat.envMapIntensity = night ? 0.75 : 0.12;
    city.groundMat.roughness = night ? 0.32 : 0.82;
    city.groundMat.metalness = night ? 0.55 : 0.08;
  }

  carPaint.envMap = night ? envNight : envDay;
  carPaint.envMapIntensity = night ? 1.15 : 0.7;
  chromeMat.envMap = night ? envNight : envDay;
  rimMat.envMap = night ? envNight : envDay;
  glassCarMat.envMap = night ? envNight : envDay;
  carbonMat.envMap = night ? envNight : envDay;
  consoleMat.envMap = night ? envNight : envDay;
  brushedMat.envMap = night ? envNight : envDay;
  traffic.bodyMat.envMap = night ? envNight : envDay;

  accentMat.emissiveIntensity = night ? 1.35 : 0.5;
  if (interiorLight) interiorLight.intensity = night ? 0.18 : 0.14;

  setLights(veh.lights);
  updateStreetLights(10);
  syncRadioHud(null);
  updateHUD(0);
}

function applySettings() {
  settings.traffic = clamp(settings.traffic, 0, 3);
  settings.peds = clamp(settings.peds, 0, 2);
  saveSettings();
  applyTimeOfDay();
  applyTrafficDensity();
  applyPedDensity();
  syncSettingsUI();
  updateHUD(0);
}

/* ---------------------------------------------------------------------
   12. SesiÃ³n: arranque, pausa, reinicio
   --------------------------------------------------------------------- */
function updateVehicleTransform() {
  carRoot.position.set(veh.x, 0, veh.z);
  carRoot.rotation.y = veh.heading;
  camera.position.set(-0.38, 1.16, 0.16);
  camera.rotation.set(-0.045, 0, 0);
}

function resetVehicle() {
  veh.x = SPAWN.x;
  veh.z = SPAWN.z;
  veh.heading = SPAWN.heading;
  veh.speed = 0;
  veh.steer = 0;
  veh.gear = 1;
  veh.rpm = 900;
  veh.throttle = 0;
  veh.distance = 0;
  veh.lights = 0;
  veh.hazard = false;
  veh.hazardOn = false;
  veh.hazardPhase = 0;
  veh.handbrake = false;
  veh.crashTimer = 0;
  state.shake = 0;
  updateVehicleTransform();
  setLights(0);
  indicatorMat.emissiveIntensity = 0.06;
  updateHUD(0);
}

function startDrive() {
  if (state.mode === 'drive') return;
  resetVehicle();
  state.mode = 'drive';
  state.sessionTime = 0;
  el.menu.hidden = true;
  el.pause.hidden = true;
  el.hud.hidden = false;
  applySettings();
  if (window.Radio) {
    Radio.start();
    syncRadioHud(null);
  }
  autoAudio.start();
  autoAudio.tick(false);
  clock.getDelta();
  toast(settings.transmission === 'manual' ? 'Manual: Shift + Q/E para cambiar' : 'AutomÃ¡tica: acelerÃ¡ con W');
}

function pauseGame() {
  if (state.mode !== 'drive') return;
  state.mode = 'pause';
  el.pause.hidden = false;
  el.hud.hidden = true;
  syncSettingsUI();
  autoAudio.suspend();
}

function resumeGame() {
  if (state.mode !== 'pause') return;
  state.mode = 'drive';
  el.pause.hidden = true;
  el.hud.hidden = false;
  autoAudio.resume();
  clock.getDelta();
}

function restartDrive() {
  resetVehicle();
  state.mode = 'drive';
  el.pause.hidden = true;
  el.hud.hidden = false;
  autoAudio.resume();
  toast('Recorrido reiniciado');
  clock.getDelta();
}

/* ---------------------------------------------------------------------
   13. Entrada
   --------------------------------------------------------------------- */
function onKeyDown(e) {
  const k = e.key.toLowerCase();
  const repeat = e.repeat;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys[k] = true;
  if (k === 'shift') keys.shift = true;

  if (k === 'escape') {
    if (state.mode === 'drive') pauseGame();
    else if (state.mode === 'pause') resumeGame();
    return;
  }

  if (state.mode !== 'drive' || repeat) return;

  if (k === 'l') cycleLights();
  if (k === 'h') toggleHazards();
  if (k === 'r') {
    if (window.Radio) {
      const st = Radio.next();
      toast(`Emisora: ${st.name} Â· ${st.freq}`);
    }
  }
  if (k === ',') {
    if (window.Radio) {
      Radio.changeVolume(-0.1);
      toast(`Volumen radio: ${Math.round(Radio.volume * 100)}%`);
    }
  }
  if (k === '.') {
    if (window.Radio) {
      Radio.changeVolume(0.1);
      toast(`Volumen radio: ${Math.round(Radio.volume * 100)}%`);
    }
  }
  if (k === 'm') {
    if (window.Radio) {
      const muted = Radio.toggleMute();
      toast(muted ? 'Radio silenciada' : 'Radio encendida');
    }
  }
  if (k === 'f') autoAudio.horn();
  if (k === 'q') manualShift(-1);
  if (k === 'e') manualShift(1);
}

function onKeyUp(e) {
  const k = e.key.toLowerCase();
  keys[k] = false;
  if (k === 'shift') keys.shift = false;
}

window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
});

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

/* ---------------------------------------------------------------------
   14. Pantallas periÃ³dicas
   --------------------------------------------------------------------- */
function updateScreens(dt) {
  state.gpsTick += dt;
  state.clusterTick += dt;
  if (state.gpsTick > 0.2) {
    state.gpsTick = 0;
    drawGPS();
  }
  if (state.clusterTick > 0.12) {
    state.clusterTick = 0;
    drawCluster();
  }
}

/* ---------------------------------------------------------------------
   15. Bucle principal
   --------------------------------------------------------------------- */
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  state.clock += dt;

  if (state.mode === 'drive') {
    updateDriving(dt);
    state.sessionTime += dt;
  } else if (state.mode === 'menu') {
    /* La ciudad sigue viva detrÃ¡s del menÃº */
  }

  if (state.mode !== 'pause') {
    updateTraffic(dt);
    updatePeds(dt);
  }

  updateCamera(dt);
  updateStreetLights(dt);
  updateScreens(dt);
  updateHUD(dt);
  updateMirrors();
  renderer.render(scene, camera);
}

/* ---------------------------------------------------------------------
   16. Arranque
   --------------------------------------------------------------------- */
function exposeDebug() {
  window.CiudadLibre = app;
  window.CiudadLibreDebug = {
    app,
    veh,
    carRoot,
    camera,
    renderer,
    scene,
    settings,
    state,
    city,
    traffic,
    peds: pedSim,
    Radio: window.Radio || null,
    applySettings,
    applyTimeOfDay,
    startDrive,
    pauseGame,
    resumeGame,
    restartDrive,
    updateDriving,
    updateTraffic,
    updatePeds,
    updateMirrors,
    updateHUD,
    drawGPS,
    drawCluster,
    lights: { setLights, cycleLights, toggleHazards },
    audio: autoAudio,
  };
}

function init() {
  mountSettings();
  buildCity();
  buildTraffic();
  buildPeds();
  buildCar();
  buildMirrors();

  if (window.Radio) {
    Radio.onChange = (payload) => syncRadioHud(payload);
    syncRadioHud(null);
  }

  resetVehicle();
  applySettings();
  updateVehicleTransform();
  updateHUD(0);

  el.menu.hidden = false;
  el.hud.hidden = true;
  el.pause.hidden = true;
  state.ready = true;

  setTimeout(() => {
    el.loading.classList.add('is-out');
    setTimeout(() => {
      el.loading.hidden = true;
    }, 800);
  }, 380);

  exposeDebug();
  clock.start();
  requestAnimationFrame(frame);
}

/* Botones de interfaz */
if (el.btnDrive) el.btnDrive.addEventListener('click', startDrive);
if (el.btnPause) el.btnPause.addEventListener('click', pauseGame);
if (el.btnResume) el.btnResume.addEventListener('click', resumeGame);
if (el.btnRestart) el.btnRestart.addEventListener('click', restartDrive);
if (el.btnHudRadio)
  el.btnHudRadio.addEventListener('click', () => {
    if (!window.Radio) return;
    const st = Radio.next();
    toast(`Emisora: ${st.name} Â· ${st.freq}`);
  });
if (el.btnHudLights) el.btnHudLights.addEventListener('click', cycleLights);
const radioChip = $('radioChip');
if (radioChip) {
  radioChip.addEventListener('click', () => {
    if (!window.Radio) return;
    const muted = Radio.toggleMute();
    toast(muted ? 'Radio silenciada' : 'Radio encendida');
  });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    for (const k of Object.keys(keys)) keys[k] = false;
  }
});

init();
