/* =========================================================
   TRAFIC RACER — motor 3D
   Auto de lujo, avenida nocturna, tráfico y choques.
   Three.js r149 (build clásico, sin módulos)
   ========================================================= */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     Utilidades
     --------------------------------------------------------- */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function loadJSON(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key) || 'null');
      return v && typeof v === 'object' ? v : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {
      /* sin almacenamiento */
    }
  }
  function loadBest() {
    try {
      const n = Number(localStorage.getItem('trafficRacer.best'));
      return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    } catch (e) {
      return 0;
    }
  }
  function saveBest(v) {
    try {
      localStorage.setItem('trafficRacer.best', String(Math.floor(v)));
    } catch (e) {
      /* sin almacenamiento */
    }
  }
  const fmt = (n) => Math.round(n).toLocaleString('es-AR');

  /* ---------------------------------------------------------
     Configuración
     --------------------------------------------------------- */
  const SETTINGS_KEY = 'trafficRacer.settings';
  const CAREER_KEY = 'trafficRacer.career';
  const DEFAULT_SETTINGS = { density: 1, transmission: 'automatica', sound: 1 };
  const CAR_CATALOG = [
    { id: 'vortex', name: 'VORTEX GT', kind: 'Deportivo', style: 'V12 biturbo · 780 CV', price: 0, color: 0xff7a12, scale: [1, 1, 1], top: 238 },
    { id: 'falcon', name: 'FALCON RS', kind: 'Sedán deportivo', style: 'V8 · 640 CV', price: 1200, color: 0x27b8ff, scale: [1.06, 1.04, 1.05], top: 226 },
    { id: 'titan', name: 'TITAN S', kind: 'Sedán', style: 'Turbo · 590 CV', price: 2500, color: 0x72c850, scale: [1.1, 1.1, 1.06], top: 205 },
    { id: 'cobra', name: 'COBRA R', kind: 'Deportivo', style: 'Biturbo · 720 CV', price: 4500, color: 0xe33d4e, scale: [1.02, 0.96, 0.96], top: 242 },
    { id: 'nebula', name: 'NEBULA E', kind: 'Deportivo eléctrico', style: 'Eléctrico · 900 CV', price: 7000, color: 0xa56bff, scale: [0.98, 0.96, 1.02], top: 255 },
    { id: 'apex', name: 'APEX HYPER', kind: 'Superdeportivo', style: 'V16 híbrido · 1100 CV', price: 11000, color: 0xf4d34e, scale: [1.08, 0.94, 1.08], top: 270 },
  ];
  const savedCareer = loadJSON(CAREER_KEY, {});
  const career = {
    money: Math.max(0, Math.floor(Number(savedCareer.money) || 0)),
    unlockedLevel: clamp(Math.floor(Number(savedCareer.unlockedLevel) || 1), 1, 60),
    selectedLevel: clamp(Math.floor(Number(savedCareer.selectedLevel) || 1), 1, 60),
    mode: savedCareer.mode === 'levels' ? 'levels' : 'free',
    selectedCar: typeof savedCareer.selectedCar === 'string' ? savedCareer.selectedCar : 'vortex',
    ownedCars: Array.isArray(savedCareer.ownedCars)
      ? savedCareer.ownedCars.filter((id) => CAR_CATALOG.some((car) => car.id === id))
      : ['vortex'],
  };
  if (!career.ownedCars.includes('vortex')) career.ownedCars.unshift('vortex');
  if (!career.ownedCars.includes(career.selectedCar)) career.selectedCar = 'vortex';
  career.selectedLevel = Math.min(career.selectedLevel, career.unlockedLevel);
  const LANE_X = [-5.4, -1.8, 1.8, 5.4];
  /* Límite lateral del centro del auto: permite recorrer los cuatro carriles
     sin atravesar las barandas. */
  const ROAD_LIMIT = 6;
  const LATERAL_SPEED = 7.2;
  const MAX_KMH = 238;
  const BOOST_KMH = 278;
  const MAX_SPEED = MAX_KMH / 3.6;
  const BOOST_SPEED = BOOST_KMH / 3.6;
  const GEAR_TOP = [0, 44, 76, 110, 148, 190, 238];
  const PLAYER_HALF_W = 0.98;
  const PLAYER_HALF_L = 2.3;
  const TRAFFIC_COUNT = [14, 22, 30];

  let settings = { ...DEFAULT_SETTINGS, ...loadJSON(SETTINGS_KEY, {}) };
  settings.density = clamp(Number(settings.density) || 0, 0, 2);
  settings.transmission = settings.transmission === 'manual' ? 'manual' : 'automatica';
  settings.sound = settings.sound ? 1 : 0;

  const state = {
    phase: 'menu',
    raceLevel: 1,
    gameMode: 'free',
    elapsed: 0,
    timeLimit: 0,
    levelFailed: false,
    speed: 0,
    x: 0,
    steer: 0,
    gear: 1,
    rpm: 900,
    revLimiter: false,
    shiftTimer: 0,
    distance: 0,
    score: 0,
    nearMiss: 0,
    topSpeed: 0,
    nitro: 100,
    boosting: false,
    lights: 1,
    hazard: false,
    hazardT: 0,
    lightFlash: 0,
    crashT: 0,
    shake: 0,
    countdown: 0,
    invuln: 0,
    time: 0,
    best: loadBest(),
    menuAngle: 0,
    lastBeep: null,
    pausedFrom: 'race',
    brakeIn: 0,
    coinsCollected: 0,
    rewardsGranted: false,
    levelComplete: false,
  };

  /* Persecución policial */
  const police = {
    active: false,
    mesh: null,
    z: 60,
    x: 0,
    speed: 0,
    escape: 0,
    hitT: 0,
    lightT: 0,
    cooldown: 14,
    everStarted: false,
  };

  /* ---------------------------------------------------------
     Referencias del DOM
     --------------------------------------------------------- */
  const canvas = $('#scene');
  const el = {
    hud: $('#hud'),
    menu: $('#menu'),
    pause: $('#pause'),
    over: $('#over'),
    score: $('#score'),
    best: $('#best'),
    dist: $('#dist'),
    wallet: $('#wallet'),
    menuWallet: $('#menuWallet'),
    levelLabel: $('#levelLabel'),
    objectiveLabel: $('#objectiveLabel'),
    timerPanel: $('#timerPanel'),
    raceTimer: $('#raceTimer'),
    speed: $('#speed'),
    gear: $('#gear'),
    rpmFill: $('#rpmFill'),
    rpmValue: $('#rpmValue'),
    modeLabel: $('#modeLabel'),
    nitroFill: $('#nitroFill'),
    nitroPct: $('#nitroPct'),
    lampLow: $('#lampLow'),
    lampHigh: $('#lampHigh'),
    lampHazard: $('#lampHazard'),
    popup: $('#popup'),
    countdown: $('#countdown'),
    flash: $('#flash'),
    damage: $('#damage'),
    menuBest: $('#menuBest'),
    overDist: $('#overDist'),
    overScore: $('#overScore'),
    overTop: $('#overTop'),
    overNear: $('#overNear'),
    overBest: $('#overBest'),
    overLevel: $('#overLevel'),
    overEarned: $('#overEarned'),
    overText: $('#overText'),
    overTitle: $('.modal__title--crash'),
    speedo: $('#speedo'),
    pursuit: $('#pursuit'),
    pursuitFill: $('#pursuitFill'),
    pursuitHint: $('#pursuitHint'),
    btnPlay: $('#btnPlay'),
    btnPause: $('#btnPause'),
    btnResume: $('#btnResume'),
    btnRestartPause: $('#btnRestartPause'),
    btnMenuPause: $('#btnMenuPause'),
    btnRestart: $('#btnRestart'),
    btnMenuOver: $('#btnMenuOver'),
    levelSelect: $('#levelSelect'),
    garage: $('#garage'),
    garageOverlay: $('#garageOverlay'),
    modeLevelOption: $('#modeLevelOption'),
    btnOpenGarage: $('#btnOpenGarage'),
    btnCloseGarage: $('#btnCloseGarage'),
    selectedCarName: $('#selectedCarName'),
    selectedCarInfo: $('#selectedCarInfo'),
    gearControls: $('#gearControls'),
  };

  /* ---------------------------------------------------------
     Renderer, escena y cámara
     --------------------------------------------------------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0a0d16, 0.0034);

  const camera = new THREE.PerspectiveCamera(
    68,
    window.innerWidth / window.innerHeight,
    0.1,
    1200
  );
  camera.position.set(0, 1.7, 6.5);
  camera.lookAt(0, 0.9, -20);

  /* Luces generales */
  scene.add(new THREE.HemisphereLight(0x3a4c7a, 0x08090d, 0.85));

  const moonLight = new THREE.DirectionalLight(0x9fc4ff, 0.55);
  moonLight.position.set(-18, 26, 12);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.left = -22;
  moonLight.shadow.camera.right = 22;
  moonLight.shadow.camera.top = 26;
  moonLight.shadow.camera.bottom = -26;
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 70;
  moonLight.shadow.bias = -0.0015;
  scene.add(moonLight);
  scene.add(moonLight.target);

  /* ---------------------------------------------------------
     Texturas procedurales
     --------------------------------------------------------- */
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }

  const glowTex = canvasTex(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.22, 'rgba(255,236,190,0.8)');
    grd.addColorStop(0.55, 'rgba(255,180,90,0.22)');
    grd.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });

  const asphaltTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#14171e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = 18 + Math.random() * 22;
      g.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.25 + Math.random() * 0.4})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2);
    }
    g.strokeStyle = 'rgba(255,255,255,0.022)';
    g.lineWidth = 2;
    for (let i = 0; i < 30; i++) {
      g.beginPath();
      g.moveTo(Math.random() * w, 0);
      g.lineTo(Math.random() * w, h);
      g.stroke();
    }
  });
  asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping;
  asphaltTex.repeat.set(2, 40);

  const windowTexA = makeWindows(0xffc978, 0x3a5c8a);
  const windowTexB = makeWindows(0xffe6b0, 0x263a58);
  const windowTexC = makeWindows(0x9be8ff, 0x1d2c46);

  function makeWindows(warm, cool) {
    return canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#070a10';
      g.fillRect(0, 0, w, h);
      const cols = 8;
      const rows = 10;
      const cw = w / cols;
      const ch = h / rows;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (Math.random() < 0.42) continue;
          const warmLit = Math.random() < 0.6;
          g.fillStyle = warmLit ? warm : cool;
          g.globalAlpha = 0.35 + Math.random() * 0.6;
          g.fillRect(x * cw + cw * 0.22, y * ch + ch * 0.2, cw * 0.56, ch * 0.5);
        }
      }
      g.globalAlpha = 1;
    });
  }

  /* ---------------------------------------------------------
     Entorno del auto (reflejos)
     --------------------------------------------------------- */
  (function buildEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0a0e18);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(40, 16, 10),
      new THREE.MeshBasicMaterial({ color: 0x101a2e, side: THREE.BackSide })
    );
    envScene.add(dome);

    const strip = (color, x, y, z, w, h, d) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ color })
      );
      m.position.set(x, y, z);
      envScene.add(m);
    };
    strip(0xff8a2a, 8, 7, -4, 1, 8, 26);
    strip(0xffc46a, 4, 12, -8, 1, 6, 18);
    strip(0x37e0ff, -9, 5, 6, 1, 7, 22);
    strip(0xffffff, -3, 16, 2, 10, 1, 10);
    strip(0x2a3350, 0, 2, 18, 30, 1, 1);

    const rt = pmrem.fromScene(envScene, 0.06);
    scene.environment = rt.texture;
    envScene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    pmrem.dispose();
  })();

  /* ---------------------------------------------------------
     Cielo, luna y estrellas
     --------------------------------------------------------- */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(850, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x03050c) },
        mid: { value: new THREE.Color(0x141a33) },
        bottom: { value: new THREE.Color(0x4a2338) },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 top;
        uniform vec3 mid;
        uniform vec3 bottom;
        varying vec3 vWorld;
        void main() {
          float h = clamp(normalize(vWorld).y, -1.0, 1.0);
          vec3 col = mix(bottom, mid, smoothstep(-0.12, 0.22, h));
          col = mix(col, top, smoothstep(0.2, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(sky);

  const starsGeo = new THREE.BufferGeometry();
  {
    const n = 620;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const y = 0.08 + Math.pow(Math.random(), 0.7) * 0.9;
      const r = 760;
      const horiz = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * horiz * r;
      pos[i * 3 + 1] = y * r + 25;
      pos[i * 3 + 2] = Math.sin(a) * horiz * r;
    }
    starsGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  }
  scene.add(
    new THREE.Points(
      starsGeo,
      new THREE.PointsMaterial({
        color: 0xdbe6ff,
        size: 1.7,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.85,
        fog: false,
        depthWrite: false,
      })
    )
  );

  const moonSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: canvasTex(256, 256, (g, w, h) => {
        const grd = g.createRadialGradient(w * 0.5, h * 0.5, 30, w * 0.5, h * 0.5, 120);
        grd.addColorStop(0, 'rgba(255,246,220,1)');
        grd.addColorStop(0.55, 'rgba(255,230,180,0.22)');
        grd.addColorStop(1, 'rgba(255,200,120,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, h);
        g.beginPath();
        g.fillStyle = '#fff4d8';
        g.arc(w * 0.5, h * 0.5, 46, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(210,190,150,0.55)';
        g.beginPath();
        g.arc(w * 0.46, h * 0.47, 9, 0, TAU);
        g.arc(w * 0.55, h * 0.53, 6, 0, TAU);
        g.arc(w * 0.5, h * 0.58, 4, 0, TAU);
        g.fill();
      }),
      transparent: true,
      depthWrite: false,
      fog: false,
    })
  );
  moonSprite.position.set(-190, 150, -620);
  moonSprite.scale.set(120, 120, 1);
  scene.add(moonSprite);

  /* ---------------------------------------------------------
     Suelo y asfalto
     --------------------------------------------------------- */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1000, 1000),
    new THREE.MeshStandardMaterial({ color: 0x07090e, roughness: 0.95, metalness: 0.05 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.03, -320);
  ground.receiveShadow = true;
  scene.add(ground);

  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(14.6, 900),
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      color: 0xffffff,
      roughness: 0.44,
      metalness: 0.28,
      envMapIntensity: 0.7,
    })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -340);
  road.receiveShadow = true;
  scene.add(road);

  /* Banquinas con brillo húmedo */
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 900),
      new THREE.MeshStandardMaterial({ color: 0x0c0f16, roughness: 0.32, metalness: 0.35 })
    );
    shoulder.rotation.x = -Math.PI / 2;
    shoulder.position.set(sx * 13.8, -0.005, -340);
    scene.add(shoulder);
  }

  /* Barandas */
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x2a3140,
    metalness: 0.85,
    roughness: 0.32,
  });
  const railGlowMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, toneMapped: false });
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 900), railMat);
    rail.position.set(sx * 7.55, 0.55, -340);
    scene.add(rail);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 900), railGlowMat);
    glow.position.set(sx * 7.52, 0.82, -340);
    scene.add(glow);
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 900),
      new THREE.MeshStandardMaterial({ color: 0x11151d, metalness: 0.4, roughness: 0.6 })
    );
    skirt.position.set(sx * 7.6, 0.18, -340);
    scene.add(skirt);
  }

  /* Líneas de carril (instanciadas y en movimiento) */
  const DASH_COUNT = 3 * 68;
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf2efe2, toneMapped: false });
  const dashMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.14, 0.012, 3.1),
    dashMat,
    DASH_COUNT
  );
  dashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dashMesh.frustumCulled = false;
  scene.add(dashMesh);
  const dashDummy = new THREE.Object3D();
  const dashZ = new Float32Array(DASH_COUNT);
  for (let line = 0; line < 3; line++) {
    for (let i = 0; i < 68; i++) {
      dashZ[line * 68 + i] = 22 - i * 5.2;
    }
  }
  const dashX = [-3.6, 0, 3.6];
  for (let i = 0; i < DASH_COUNT; i++) {
    const line = Math.floor(i / 68);
    dashDummy.position.set(dashX[line], 0.012, dashZ[i]);
    dashDummy.rotation.set(0, 0, 0);
    dashDummy.updateMatrix();
    dashMesh.setMatrixAt(i, dashDummy.matrix);
  }
  dashMesh.instanceMatrix.needsUpdate = true;

  /* Marcas laterales de la banquina */
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffc46a, toneMapped: false });
  for (const sx of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 900), edgeMat);
    edge.position.set(sx * 6.95, 0.012, -340);
    scene.add(edge);
  }

  /* ---------------------------------------------------------
     Columnas de luz de la avenida
     --------------------------------------------------------- */
  const lampPosts = [];
  {
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 7.4, 8);
    const armGeo = new THREE.BoxGeometry(1.7, 0.14, 0.16);
    const headGeo = new THREE.BoxGeometry(0.62, 0.14, 0.3);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1d2330, metalness: 0.7, roughness: 0.4 });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      emissive: 0xffcf8a,
      emissiveIntensity: 2.2,
    });
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffc27a,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    for (let i = 0; i < 18; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const post = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 3.7;
      post.add(pole);
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(-side * 0.8, 7.35, 0);
      post.add(arm);
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(-side * 1.55, 7.28, 0);
      post.add(head);
      const glow = new THREE.Sprite(glowMat);
      glow.position.set(-side * 1.55, 7.2, 0);
      glow.scale.set(5.5, 5.5, 1);
      post.add(glow);
      post.position.set(side * 8.7, 0, 40 - i * 42);
      scene.add(post);
      lampPosts.push(post);
    }
  }

  /* ---------------------------------------------------------
     Edificios y carteles de neón
     --------------------------------------------------------- */
  const buildings = [];
  {
    const tints = [0x1a2232, 0x141a26, 0x1d1b2a];
    const winMaps = [windowTexA, windowTexB, windowTexC];
    const tags = ['V12', 'NITRO', 'RACER', 'GARAGE', 'SECTOR 7', 'NOCTURNO', 'TURBO', 'MOTOR'];
    const neonColors = ['#ff8a2a', '#37e0ff', '#ff3d81', '#ffd05a'];

    for (let i = 0; i < 26; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const w = rand(10, 22);
      const d = rand(10, 20);
      const h = rand(12, 62);
      const variant = i % 3;
      const mat = new THREE.MeshStandardMaterial({
        color: tints[variant],
        roughness: 0.85,
        metalness: 0.12,
        map: winMaps[variant],
        emissive: 0xffffff,
        emissiveMap: winMaps[variant],
        emissiveIntensity: 1.15,
      });
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      b.position.set(side * rand(22, 58), h / 2, -440 + (i / 26) * 540 + rand(-14, 14));
      scene.add(b);
      buildings.push(b);

      if (i % 4 === 1) {
        const word = tags[i % tags.length];
        const color = neonColors[i % neonColors.length];
        const signTex = canvasTex(512, 160, (g, sw, sh) => {
          g.clearRect(0, 0, sw, sh);
          g.fillStyle = 'rgba(4,6,10,0.72)';
          g.fillRect(6, 6, sw - 12, sh - 12);
          g.strokeStyle = color;
          g.lineWidth = 6;
          g.strokeRect(12, 12, sw - 24, sh - 24);
          g.font = '900 84px Impact, "Arial Black", sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.shadowColor = color;
          g.shadowBlur = 26;
          g.fillStyle = color;
          g.fillText(word, sw / 2, sh / 2 + 4);
        });
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(rand(8, 13), 2.6),
          new THREE.MeshBasicMaterial({ map: signTex, transparent: true, fog: false, toneMapped: false })
        );
        sign.position.set(-side * (w / 2 + 0.08), h * rand(0.32, 0.72), 0);
        sign.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        b.add(sign);
      }
    }
  }

  /* Pórticos de neón sobre la avenida */
  const gantries = [];
  {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x171b25, metalness: 0.7, roughness: 0.4 });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, toneMapped: false });
    const words = ['TRAFIC RACER', 'AUTOPISTA 9', 'NOCTURNO', 'V12 BITURBO', 'SECTOR 7'];
    for (let i = 0; i < 5; i++) {
      const grp = new THREE.Group();
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 7.4, 0.35), postMat);
        post.position.set(sx * 8.6, 3.7, 0);
        grp.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.4, 0.5), postMat);
      beam.position.y = 7.3;
      grp.add(beam);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.08, 0.08), neonMat);
      strip.position.y = 7.05;
      grp.add(strip);

      const bannerTex = canvasTex(1024, 128, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = 'rgba(6,8,12,0.55)';
        g.fillRect(0, 8, w, h - 16);
        g.font = '900 74px Impact, "Arial Black", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.shadowColor = '#ff8a2a';
        g.shadowBlur = 24;
        g.fillStyle = '#ffd05a';
        g.fillText(words[i], w / 2, h / 2 + 4);
      });
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(12.5, 1.6),
        new THREE.MeshBasicMaterial({ map: bannerTex, transparent: true, fog: false, toneMapped: false })
      );
      banner.position.set(0, 6.1, 0.3);
      grp.add(banner);

      grp.position.z = -40 - i * 118;
      scene.add(grp);
      gantries.push(grp);
    }
  }

  /* ---------------------------------------------------------
     Materiales compartidos del auto
     --------------------------------------------------------- */
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xff7a12,
    metalness: 0.62,
    roughness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.5,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x15181f,
    metalness: 0.55,
    roughness: 0.42,
    envMapIntensity: 0.9,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd7dce6,
    metalness: 1,
    roughness: 0.16,
    envMapIntensity: 1.6,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.4,
    roughness: 0.08,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.6,
    clearcoat: 1,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x2b2f38,
    metalness: 0.9,
    roughness: 0.25,
    envMapIntensity: 1.2,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x2a0a05,
    emissive: 0xff2a08,
    emissiveIntensity: 0.6,
  });
  const headMatCar = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    emissive: 0xfff2cf,
    emissiveIntensity: 0,
  });
  const tailMatCar = new THREE.MeshStandardMaterial({
    color: 0x2a0503,
    emissive: 0xff2308,
    emissiveIntensity: 2.2,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x66d9ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  /* ---------------------------------------------------------
     Auto del jugador: Vortex GT
     --------------------------------------------------------- */
  const carRoot = new THREE.Group();
  scene.add(carRoot);
  const wheels = [];
  const flames = [];
  let headlightL, headlightR;

  (function buildPlayerCar() {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.36, 4.5), paintMat);
    body.position.y = 0.48;
    body.castShadow = true;
    carRoot.add(body);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 0.8), paintMat);
    nose.position.set(0, 0.5, -2.28);
    nose.rotation.x = 0.06;
    nose.castShadow = true;
    carRoot.add(nose);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 1.5), paintMat);
    hood.position.set(0, 0.66, -1.35);
    hood.rotation.x = 0.055;
    hood.castShadow = true;
    carRoot.add(hood);

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.09, 0.6), carbonMat);
    splitter.position.set(0, 0.19, -2.22);
    carRoot.add(splitter);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.4, 1.95), glassMat);
    cabin.position.set(0, 0.87, 0.18);
    cabin.castShadow = true;
    carRoot.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 1.45), paintMat);
    roof.position.set(0, 1.09, 0.24);
    carRoot.add(roof);

    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.2, 1.15), paintMat);
    rearDeck.position.set(0, 0.62, 1.72);
    rearDeck.rotation.x = -0.05;
    rearDeck.castShadow = true;
    carRoot.add(rearDeck);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.5), carbonMat);
    diffuser.position.set(0, 0.2, 2.2);
    carRoot.add(diffuser);

    for (const sx of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.17, 3.1), carbonMat);
      skirt.position.set(sx * 1.0, 0.33, 0.05);
      carRoot.add(skirt);

      const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.08), carbonMat);
      mirrorArm.position.set(sx * 0.92, 0.88, -0.72);
      carRoot.add(mirrorArm);

      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.24), paintMat);
      mirror.position.set(sx * 1.0, 0.91, -0.72);
      carRoot.add(mirror);
    }

    /* Alerón */
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.06, 0.42), carbonMat);
    wing.position.set(0, 1.0, 2.02);
    wing.castShadow = true;
    carRoot.add(wing);
    for (const sx of [-1, 1]) {
      const support = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.1), carbonMat);
      support.position.set(sx * 0.62, 0.84, 2.05);
      carRoot.add(support);
    }

    /* Luces */
    for (const sx of [-1, 1]) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.06), headMatCar);
      head.position.set(sx * 0.63, 0.6, -2.31);
      carRoot.add(head);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.03), new THREE.MeshBasicMaterial({ color: 0xffe1a8, toneMapped: false }));
      drl.position.set(sx * 0.63, 0.53, -2.32);
      carRoot.add(drl);
    }

    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.07, 0.05), tailMatCar);
    tailBar.position.set(0, 0.78, 2.3);
    carRoot.add(tailBar);
    for (const sx of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.05), tailMatCar);
      tail.position.set(sx * 0.7, 0.66, 2.3);
      carRoot.add(tail);
    }

    /* Escape y llamas de nitro */
    for (const sx of [-1, 1]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.2, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx * 0.4, 0.3, 2.32);
      carRoot.add(pipe);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.75, 8), flameMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(sx * 0.4, 0.3, 2.75);
      flame.visible = false;
      carRoot.add(flame);
      flames.push(flame);
    }

    /* Ruedas */
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 20);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.31, 12);
    rimGeo.rotateZ(Math.PI / 2);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(sx * 0.95, 0.36, sz * 1.5);
        w.castShadow = true;
        carRoot.add(w);
        wheels.push(w);

        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.copy(w.position);
        carRoot.add(rim);

        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.325, 14), brakeMat);
        disc.geometry.rotateZ(Math.PI / 2);
        disc.position.copy(w.position);
        carRoot.add(disc);
      }
    }

    /* Luz bajo el auto */
    const glowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 5.2),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: 0xff7a18,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.y = 0.015;
    carRoot.add(glowPlane);

    /* Faros reales */
    headlightL = new THREE.SpotLight(0xfff0cc, 3.4, 90, 0.44, 0.55, 1.1);
    headlightL.position.set(-0.63, 0.62, -2.2);
    headlightL.target.position.set(-1.7, -1.3, -42);
    headlightR = new THREE.SpotLight(0xfff0cc, 3.4, 90, 0.44, 0.55, 1.1);
    headlightR.position.set(0.63, 0.62, -2.2);
    headlightR.target.position.set(1.7, -1.3, -42);
    carRoot.add(headlightL, headlightL.target, headlightR, headlightR.target);
  })();

  function selectedCar() {
    return CAR_CATALOG.find((car) => car.id === career.selectedCar) || CAR_CATALOG[0];
  }

  function applySelectedCar() {
    const car = selectedCar();
    paintMat.color.setHex(car.color);
    carRoot.scale.set(car.scale[0], car.scale[1], car.scale[2]);
  }

  /* ---------------------------------------------------------
     Tráfico
     --------------------------------------------------------- */
  const TRAFFIC_TYPES = [
    { type: 'sedan', w: 1.9, l: 4.4, speed: [60, 96] },
    { type: 'suv', w: 2.05, l: 4.9, speed: [55, 88] },
    { type: 'pickup', w: 2.1, l: 5.3, speed: [52, 84] },
    { type: 'van', w: 2.15, l: 5.6, speed: [48, 78] },
    { type: 'bus', w: 2.5, l: 10.5, speed: [38, 65] },
    { type: 'truck', w: 2.45, l: 8.2, speed: [42, 68] },
    { type: 'trailer', w: 2.55, l: 13.5, speed: [38, 62] },
    { type: 'tractor', w: 2.25, l: 6.6, speed: [22, 42] },
  ];
  const TRAFFIC_COLORS = [0xd8dde6, 0x7e8796, 0x11141b, 0xb3261e, 0x1e3f7a, 0xd7b23c, 0x3d4a5c, 0x6d1f4a];
  const traffic = [];
  let trafficList = [];
  function clearTraffic() {
    for (const it of trafficList) {
      if (it.mesh && it.mesh.group) {
        try { scene.remove(it.mesh.group); } catch (e) {}
      }
    }
    trafficList = [];
  }
  const bodyMatCache = new Map();

  function trafficBodyMat(color) {
    if (!bodyMatCache.has(color)) {
      bodyMatCache.set(
        color,
        new THREE.MeshStandardMaterial({
          color,
          metalness: 0.5,
          roughness: 0.4,
          envMapIntensity: 0.8,
        })
      );
    }
    return bodyMatCache.get(color);
  }

  function buildTrafficCar(type, color) {
    const spec = TRAFFIC_TYPES.find((t) => t.type === type) || TRAFFIC_TYPES[0];
    const g = new THREE.Group();
    const paint = trafficBodyMat(color);

    if (type === 'truck' || type === 'trailer' || type === 'tractor') {
      const cabW = type === 'tractor' ? 1.9 : 2.3;
      const cabL = type === 'tractor' ? 2.8 : 2.0;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(cabW, 1.5, cabL), paint);
      cab.position.set(0, 1.0, -spec.l / 2 + cabL / 2 + 0.25);
      cab.castShadow = true;
      g.add(cab);
      if (type !== 'tractor') {
        const trailerLength = spec.l - cabL - 0.5;
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(spec.w, type === 'trailer' ? 2.8 : 2.3, trailerLength),
          new THREE.MeshStandardMaterial({ color: type === 'truck' ? 0x2c313d : 0xe0e3e9, metalness: 0.3, roughness: 0.7 })
        );
        box.position.set(0, type === 'trailer' ? 1.65 : 1.5, 0.65);
        box.castShadow = true;
        g.add(box);
        if (type === 'truck') {
          const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(spec.w + 0.02, 0.16, trailerLength),
            new THREE.MeshBasicMaterial({ color: 0xff8a2a, toneMapped: false })
          );
          stripe.position.set(0, 1.65, 0.65);
          g.add(stripe);
        }
      }
    } else {
      const bodyHeight = type === 'bus' || type === 'van' ? 1.75 : 0.62;
      const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, bodyHeight, spec.l), paint);
      body.position.y = bodyHeight / 2;
      body.castShadow = true;
      g.add(body);

      if (type !== 'van' && type !== 'bus') {
        const roofH = type === 'suv' || type === 'pickup' ? 0.62 : 0.46;
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.84, roofH, spec.l * 0.48), glassMat);
        cabin.position.set(0, 0.62 + roofH / 2 + 0.2, 0.1);
        cabin.castShadow = true;
        g.add(cabin);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.8, 0.06, spec.l * 0.42), paint);
        roof.position.set(0, 0.66 + roofH + 0.2, 0.1);
        g.add(roof);
      } else {
        const windows = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.82, 0.66, spec.l * 0.78), glassMat);
        windows.position.set(0, 1.22, 0.05);
        g.add(windows);
      }
    }

    /* Ruedas */
    const tw = 0.32;
    const wheelGeo = new THREE.CylinderGeometry(tw, tw, 0.24, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const zOff = spec.l / 2 - 0.85;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(sx * (spec.w / 2 - 0.02), tw, sz * zOff);
        g.add(w);
      }
    }

    /* Luces traseras */
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0x2a0503,
      emissive: 0xff2006,
      emissiveIntensity: 1.8,
    });
    const rearZ = spec.l / 2 + 0.01;
    for (const sx of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.13, 0.04), tailMat);
      t.position.set(sx * (spec.w / 2 - 0.32), type === 'truck' || type === 'trailer' ? 0.95 : 0.72, rearZ);
      g.add(t);
    }

    g.userData.width = spec.w;
    g.userData.length = spec.l;
    return { group: g, spec };
  }

  function spawnTrafficCar(item, initial) {
    const car = buildTrafficCar(item.type, item.color);
    car.group.position.set(item.x, 0, item.z);
    scene.add(car.group);
    item.mesh = car;
    item.prevZ = item.z;
    return car;
  }

  const coins = [];
  const coinMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd34e,
    emissive: 0xa66a08,
    emissiveIntensity: 1.8,
    metalness: 0.78,
    roughness: 0.2,
  });
  function createCoins() {
    for (const coin of coins) scene.remove(coin.mesh);
    coins.length = 0;
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.16, 10, 24), coinMaterial);
      mesh.rotation.y = Math.PI / 2;
      mesh.position.set(pick(LANE_X), 1.15, -75 - i * 100 - rand(0, 45));
      scene.add(mesh);
      coins.push({ mesh, z: mesh.position.z, x: mesh.position.x });
    }
  }

  /* ---------------------------------------------------------
     Patrulla de policía (persecución)
     --------------------------------------------------------- */
  const policeRedMat = new THREE.MeshBasicMaterial({ color: 0xff2233, toneMapped: false });
  const policeBlueMat = new THREE.MeshBasicMaterial({ color: 0x2b7bff, toneMapped: false });

  function buildPoliceCar() {
    const g = new THREE.Group();

    const white = new THREE.MeshStandardMaterial({
      color: 0xf2f4f8,
      metalness: 0.45,
      roughness: 0.35,
      envMapIntensity: 0.9,
    });
    const black = new THREE.MeshStandardMaterial({
      color: 0x0d1016,
      metalness: 0.5,
      roughness: 0.42,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.6, 4.6), white);
    body.position.y = 0.62;
    body.castShadow = true;
    g.add(body);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.2, 1.3), black);
    hood.position.set(0, 0.94, -1.5);
    g.add(hood);

    const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 1.0), black);
    trunk.position.set(0, 0.94, 1.65);
    g.add(trunk);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.52, 2.0), glassMat);
    cabin.position.set(0, 1.1, 0.1);
    g.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.6), black);
    roof.position.set(0, 1.4, 0.1);
    g.add(roof);

    /* Torreta de luces roja y azul */
    const barBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.09, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x11141a, metalness: 0.6, roughness: 0.4 })
    );
    barBase.position.set(0, 1.48, -0.1);
    g.add(barBase);

    const redLamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.24), policeRedMat);
    redLamp.position.set(-0.3, 1.58, -0.1);
    const blueLamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.24), policeBlueMat);
    blueLamp.position.set(0.3, 1.58, -0.1);
    g.add(redLamp, blueLamp);

    const redGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xff2233,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    redGlow.scale.set(3.2, 3.2, 1);
    redGlow.position.set(-0.3, 1.6, -0.1);
    g.add(redGlow);

    const blueGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x2b7bff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    blueGlow.scale.set(3.2, 3.2, 1);
    blueGlow.position.set(0.3, 1.6, -0.1);
    g.add(blueGlow);

    /* Faros y balizas traseras */
    for (const sx of [-1, 1]) {
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.1, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x22262e, emissive: 0xfff2cf, emissiveIntensity: 2.4 })
      );
      head.position.set(sx * 0.62, 0.66, -2.32);
      g.add(head);
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.12, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x2a0503, emissive: 0xff2308, emissiveIntensity: 2.4 })
      );
      tail.position.set(sx * 0.68, 0.72, 2.32);
      g.add(tail);
    }

    /* Ruedas */
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(sx * 0.96, 0.36, sz * 1.5);
        g.add(w);
      }
    }

    g.visible = false;
    scene.add(g);
    police.mesh = g;
    police.lamps = { red: redLamp, blue: blueLamp, redGlow, blueGlow };
    return g;
  }

  function resetPolice() {
    police.active = false;
    police.escape = 0;
    police.hitT = 0;
    police.z = 60;
    police.speed = 0;
    police.cooldown = 0;
    police.everStarted = false;
    if (police.mesh) police.mesh.visible = false;
    updatePursuitHud(false);
  }

  function startPoliceChase() {
    if (police.active || police.cooldown > 0) return;
    police.active = true;
    police.everStarted = true;
    police.escape = 0;
    police.hitT = 0;
    police.z = 58;
    police.x = state.x;
    police.speed = Math.max(20, state.speed);
    if (police.mesh) {
      police.mesh.visible = true;
      police.mesh.position.set(police.x, 0, police.z);
    }
    toast('¡PATRULLA TRAS VOS! ¡ESCAPÁ!');
    if (settings.sound) {
      AudioFX.tone(740, 0.3, 'square', 0.07);
      setTimeout(() => AudioFX.tone(560, 0.3, 'square', 0.07), 260);
    }
    updatePursuitHud(true);
  }

  function endPoliceChase(escaped) {
    police.active = false;
    police.cooldown = escaped ? rand(18, 26) : 8;
    if (police.mesh) police.mesh.visible = false;
    updatePursuitHud(false);
    if (escaped) {
      state.score += 2000;
      state.nitro = Math.min(100, state.nitro + 35);
      toast('¡LOS PERDISTE! +2000');
      if (settings.sound) AudioFX.beep(true);
    }
  }

  function updatePursuitHud(on) {
    if (!el.pursuit) return;
    el.pursuit.hidden = !on;
    if (on && el.pursuitFill) {
      el.pursuitFill.style.transform = `scaleX(${clamp(1 - police.escape / 100, 0, 1)})`;
    }
  }

  /* Comportamiento de la patrulla durante la carrera */
  function updatePolice(dt) {
    if (!police.active) {
      police.cooldown = Math.max(0, police.cooldown - dt);
      return;
    }

    let targetSpeed = clamp(state.speed + 7, 8, 120 / 3.6);
    let trafficSpeedLimit = Infinity;
    for (const it of trafficList) {
      const gap = police.z - it.z;
      if (gap > 0 && gap < 20 && Math.abs(it.x - police.x) < (it.width + 2.2) / 2) {
        targetSpeed = Math.min(targetSpeed, it.speed);
        trafficSpeedLimit = Math.min(trafficSpeedLimit, it.speed);
      }
    }
    police.speed = lerp(police.speed, targetSpeed, Math.min(1, dt * 1.6));
    police.speed = Math.min(police.speed, trafficSpeedLimit);
    police.z += (state.speed - police.speed) * dt;
    police.z = clamp(police.z, -12, 150);

    police.x = lerp(police.x, clamp(state.x, -6.2, 6.2), Math.min(1, dt * 0.8));

    /* Luces intermitentes rojo / azul */
    police.lightT += dt;
    const blink = Math.floor(police.lightT * 6) % 2 === 0;
    if (police.lamps) {
      police.lamps.red.emissiveIntensity = blink ? 3.2 : 0.15;
      police.lamps.blue.emissiveIntensity = blink ? 0.15 : 3.2;
      police.lamps.redGlow.material.opacity = blink ? 0.9 : 0.12;
      police.lamps.blueGlow.material.opacity = blink ? 0.12 : 0.9;
    }
    if (police.mesh) {
      police.mesh.position.set(police.x, 0, police.z);
      police.mesh.rotation.y = 0;
      police.mesh.visible = police.z > -12 && police.z < 150;
    }

    const fast = state.boosting || state.speed * 3.6 >= 120;
    police.escape += (state.boosting ? 30 : state.speed * 3.6 >= 120 ? 12 : -18) * dt;
    police.escape = clamp(police.escape, 0, 100);

    /* La patrulla alcanza al jugador si lo obliga a frenar demasiado. */
    const dz = Math.abs(police.z);
    const dx = Math.abs(police.x - state.x);
    if (police.z >= 0 && state.invuln <= 0 && dz < 4.6 && dx < 2.5) {
      police.hitT += dt;
      if (police.hitT > 0.14) {
        impact(null);
        return;
      }
    } else {
      police.hitT = 0;
    }

    if (police.escape >= 100) {
      endPoliceChase(true);
      return;
    }

    if (el.pursuitFill) {
      el.pursuitFill.style.transform = `scaleX(${clamp(1 - police.escape / 100, 0, 1)})`;
    }
    if (el.pursuitHint) {
      el.pursuitHint.textContent = fast ? '¡Escapando!' : 'MANTENÉ 120 KM/H PARA HUIR';
    }
  }

  /* ---------------------------------------------------------
     Partículas de choque
     --------------------------------------------------------- */
  const SPARK_MAX = 140;
  const sparkPos = new Float32Array(SPARK_MAX * 3);
  const sparkVel = new Float32Array(SPARK_MAX * 3);
  const sparkLife = new Float32Array(SPARK_MAX);
  for (let i = 0; i < SPARK_MAX; i++) {
    sparkPos[i * 3 + 1] = -50;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      color: 0xffb15a,
      size: 0.55,
      map: glowTex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  sparks.frustumCulled = false;
  scene.add(sparks);

  /* Estelas de velocidad */
  const STREAK_COUNT = 80;
  const streakPos = new Float32Array(STREAK_COUNT * 6);
  const streakSeed = [];
  for (let i = 0; i < STREAK_COUNT; i++) {
    streakSeed.push({
      x: rand(-16, 16),
      y: rand(0.3, 11),
      z: rand(-260, -6),
      len: rand(2, 7),
    });
    streakPos[i * 6] = streakSeed[i].x;
    streakPos[i * 6 + 1] = streakSeed[i].y;
    streakPos[i * 6 + 2] = streakSeed[i].z;
    streakPos[i * 6 + 3] = streakSeed[i].x;
    streakPos[i * 6 + 4] = streakSeed[i].y;
    streakPos[i * 6 + 5] = streakSeed[i].z + streakSeed[i].len;
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const streaks = new THREE.LineSegments(
    streakGeo,
    new THREE.LineBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  streaks.frustumCulled = false;
  scene.add(streaks);

  /* ---------------------------------------------------------
     Audio procedural
     --------------------------------------------------------- */
  const AudioFX = {
    ctx: null,
    master: null,
    engine: null,
    musicTimer: null,
    musicStepIndex: 0,
    ready: false,

    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'square';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      filter.Q.value = 1.2;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc1.start();
      osc2.start();
      this.engine = { osc1, osc2, filter, gain };
      this.ready = true;
    },

    setEnabled(on) {
      if (!this.master) return;
      this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.05);
      if (!on) this.stopMusic();
    },

    startMusic() {
      if (!this.ctx || !settings.sound || this.musicTimer) return;
      this.musicStepIndex = 0;
      this.musicTimer = setInterval(() => {
        const step = this.musicStepIndex++ % 16;
        if (step % 4 === 0) this.tone(105, 0.16, 'sine', 0.17, 42);
        if (step === 4 || step === 12) this.tone(185, 0.09, 'triangle', 0.08, 90);
        if (step % 2 === 0) this.tone(1450, 0.025, 'square', 0.018, 900);
        if (step === 0 || step === 4 || step === 8 || step === 12) {
          const bass = [55, 55, 65.4, 73.4][Math.floor(step / 4)];
          this.tone(bass, 0.18, 'sawtooth', 0.045);
        }
        if (step === 2 || step === 6 || step === 10 || step === 14) {
          const notes = [440, 523.25, 659.25, 523.25];
          this.tone(notes[Math.floor(step / 4)], 0.11, 'triangle', 0.026);
        }
      }, 125);
    },

    stopMusic() {
      if (this.musicTimer) clearInterval(this.musicTimer);
      this.musicTimer = null;
    },

    engineUpdate(rpm, throttle, active, revLimiter) {
      if (!this.ready || !this.ctx) return;
      const t = this.ctx.currentTime;
      const base = 38 + (rpm / 7000) * 150;
      this.engine.osc1.frequency.setTargetAtTime(base, t, 0.04);
      this.engine.osc2.frequency.setTargetAtTime(base * 0.5, t, 0.04);
      this.engine.filter.frequency.setTargetAtTime(320 + rpm * 0.22 + throttle * 700, t, 0.05);
      let amp = active ? 0.02 + throttle * 0.07 + (rpm / 7000) * 0.035 : 0;
      if (revLimiter && Math.floor(t * 18) % 2 === 0) amp = 0;
      this.engine.gain.gain.setTargetAtTime(amp, t, 0.06);
    },

    stopEngine() {
      if (!this.ready || !this.ctx) return;
      this.engine.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    },

    tone(freq, dur, type, vol, slideTo) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    },

    horn() {
      if (!this.ctx) return;
      this.tone(392, 0.62, 'square', 0.09);
      this.tone(494, 0.62, 'square', 0.07);
      this.tone(588, 0.62, 'sawtooth', 0.035);
    },

    beep(high) {
      this.tone(high ? 990 : 640, 0.14, 'square', 0.07);
    },

    whoosh() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const dur = 0.26;
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(1800, t);
      filter.frequency.exponentialRampToValueAtTime(350, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t);
    },

    crash() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const dur = 0.9;
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const k = 1 - i / data.length;
        data[i] = (Math.random() * 2 - 1) * (0.4 + k * 0.9);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, t);
      filter.frequency.exponentialRampToValueAtTime(260, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.55, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t);

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.5);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.5, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      osc.connect(og);
      og.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.75);
    },
  };
  /* ---------------------------------------------------------
     Lógica de juego
     --------------------------------------------------------- */
  const keys = {};
  function shiftManualGear(direction) {
    if (state.phase !== 'race' || settings.transmission !== 'manual' || state.shiftTimer > 0) return;
    const nextGear = clamp(state.gear + direction, 1, 6);
    if (nextGear === state.gear) return;
    const nextGearTop = nextGear === 6 ? selectedCar().top : GEAR_TOP[nextGear];
    if (direction < 0 && state.speed * 3.6 > nextGearTop * 0.96) {
      toast('BAJÁ LA VELOCIDAD ANTES DE REDUCIR');
      return;
    }
    state.gear = nextGear;
    state.shiftTimer = 0.28;
    state.revLimiter = false;
    if (settings.sound) AudioFX.beep(direction > 0);
    toast('MARCHA ' + state.gear);
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys[e.key.toLowerCase()] = true;
    AudioFX.ensure();
    if (settings.sound) AudioFX.setEnabled(true);

    if (e.key === 'Escape') {
      e.preventDefault();
      if (state.phase === 'race') {
        pauseGame();
      } else if (state.phase === 'pause') {
        resumeGame();
      }
      return;
    }

    if (e.key.toLowerCase() === 'p' && state.phase === 'race') {
      pauseGame();
      return;
    }

    if ((e.key.toLowerCase() === 'e' || e.key.toLowerCase() === 'q')
      && state.phase === 'race' && settings.transmission === 'manual') {
      shiftManualGear(e.key.toLowerCase() === 'e' ? 1 : -1);
      return;
    }

    if (e.key.toLowerCase() === 't' && state.phase === 'race') {
      settings.transmission = settings.transmission === 'manual' ? 'automatica' : 'manual';
      el.gearControls.hidden = settings.transmission !== 'manual';
      saveJSON(SETTINGS_KEY, settings);
      toast(settings.transmission === 'manual' ? 'CAJA MANUAL' : 'CAJA AUTOMÁTICA');
      AudioFX.beep(false);
      return;
    }

    if (e.key.toLowerCase() === 'l') {
      if (state.phase === 'race') {
        state.lights = (state.lights + 1) % 3;
        toast(state.lights === 0 ? 'LUCES APAGADAS' : state.lights === 1 ? 'LUCES BAJAS' : 'LUCES ALTAS');
        AudioFX.beep(false);
      }
      return;
    }

    if (e.key.toLowerCase() === 'f') {
      if (state.phase === 'race') {
        state.hazard = !state.hazard;
        state.hazardT = 0;
        state.lightFlash = 0.28;
        if (state.hazard) {
          toast('BALIZAS ENCENDIDAS');
        } else {
          toast('BALIZAS APAGADAS');
        }
        if (settings.sound) AudioFX.horn();
      }
      return;
    }
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
  });
  /* Si la ventana pierde el foco, soltamos todas las teclas para que el auto
     no siga acelerando solo (bug de keyup perdido). */
  function releaseKeys() {
    for (const k in keys) keys[k] = false;
  }
  const controlKeys = { left: 'a', right: 'd', accelerate: 'w', brake: 's' };
  $$('[data-control]').forEach((button) => {
    const control = button.dataset.control;
    const key = controlKeys[control];
    if (!key) return;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      keys[key] = true;
      button.setPointerCapture(event.pointerId);
    });
    const release = () => { keys[key] = false; };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  });
  $$('#gearControls [data-shift]').forEach((button) => {
    button.addEventListener('click', () => {
      shiftManualGear(Number(button.dataset.shift));
    });
  });
  window.addEventListener('blur', releaseKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseKeys();
  });

  /* Menú */
  function updateMusic() {
    if (!settings.sound) AudioFX.stopMusic();
  }
  function updateMenuSeg() {
    $$('.seg').forEach((seg) => {
      const group = seg.dataset.group;
      let val;
      if (group === 'density') val = String(settings.density);
      else if (group === 'transmission') val = settings.transmission;
      else if (group === 'sound') val = String(settings.sound);
      else if (group === 'mode') val = career.mode;
      $$('button', seg).forEach((b) => {
        b.classList.toggle('is-active', b.dataset.value === val);
      });
    });
    el.modeLabel.textContent = settings.transmission === 'manual' ? 'CAJA MANUAL' : 'CAJA AUTOMÁTICA';
    el.gearControls.hidden = settings.transmission !== 'manual';
    renderCareerMenu();
  }

  function renderCareerMenu() {
    el.menuWallet.textContent = fmt(career.money);
    el.modeLevelOption.hidden = career.mode !== 'levels';
    el.btnPlay.innerHTML = career.mode === 'levels'
      ? `CORRER NIVEL ${career.selectedLevel} <span>▸</span>`
      : 'JUEGO LIBRE <span>▸</span>';
    el.levelSelect.innerHTML = '';
    for (let level = 1; level <= 60; level++) {
      const option = document.createElement('option');
      option.value = String(level);
      option.textContent = level <= career.unlockedLevel
        ? `Nivel ${level} · ${fmt(levelTarget(level))} m / ${levelTimeLimit(level)} s`
        : `Nivel ${level} · bloqueado`;
      option.disabled = level > career.unlockedLevel;
      option.selected = level === career.selectedLevel;
      el.levelSelect.appendChild(option);
    }
    el.garage.replaceChildren();
    for (const car of CAR_CATALOG) {
      const owned = career.ownedCars.includes(car.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'garage-car' + (career.selectedCar === car.id ? ' is-selected' : '');
      button.dataset.car = car.id;
      button.disabled = !owned && career.money < car.price;
      const name = document.createElement('b');
      name.textContent = car.name;
      const detail = document.createElement('span');
      detail.textContent = `${car.kind} · ${owned ? (career.selectedCar === car.id ? 'Seleccionado' : 'Elegir') : '$' + fmt(car.price)}`;
      const image = document.createElement('img');
      image.className = 'garage-car__image';
      image.src = garageCarImage(car);
      image.alt = `Ilustración del ${car.kind.toLowerCase()} ${car.name}`;
      button.append(image, name, detail);
      el.garage.appendChild(button);
    }
    const car = selectedCar();
    el.selectedCarName.textContent = car.name;
    el.selectedCarInfo.textContent = `${car.kind} · ${car.style}`;
  }

  $$('[data-group="mode"] button').forEach((button) => {
    button.addEventListener('click', () => {
      career.mode = button.dataset.value === 'levels' ? 'levels' : 'free';
      saveCareer();
      updateMenuSeg();
    });
  });
  function garageCarImage(car) {
    const color = `#${car.color.toString(16).padStart(6, '0')}`;
    const sedan = car.kind.toLowerCase().includes('sedán');
    const cabin = sedan
      ? '<path d="M80 62h18l14-19h45l20 19h17v23H80z" fill="#17202d" stroke="#dce6f2" stroke-opacity=".55" stroke-width="2"/><path d="M116 60l11-14h26v14zM159 46l15 14h-21V46z" fill="#82c9e8" fill-opacity=".76"/>'
      : '<path d="M83 65h28l19-22h37l25 22h16v20H83z" fill="#17202d" stroke="#dce6f2" stroke-opacity=".55" stroke-width="2"/><path d="M119 63l15-17h29v17zM168 46l19 17h-33V46z" fill="#82c9e8" fill-opacity=".76"/>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 120"><defs><linearGradient id="road" x2="0" y2="1"><stop stop-color="#252b36"/><stop offset="1" stop-color="#10131a"/></linearGradient><linearGradient id="paint" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".38"/><stop offset=".42" stop-color="${color}"/><stop offset="1" stop-color="#090b10"/></linearGradient></defs><rect width="260" height="120" rx="12" fill="url(#road)"/><path d="M14 95h232" stroke="#ffb23f" stroke-opacity=".3" stroke-dasharray="10 9"/><ellipse cx="141" cy="91" rx="81" ry="9" fill="#000" fill-opacity=".55"/><path d="M63 83l8-18 19-5 20-16q5-5 16-5h37q13 0 23 10l15 13 18 5 7 16v9H63z" fill="url(#paint)" stroke="#fff" stroke-opacity=".48" stroke-width="2"/>${cabin}<path d="M65 78h172" stroke="#fff" stroke-opacity=".3" stroke-width="2"/><path d="M67 73l13-3v8H65zM227 73l12 3v6h-12z" fill="#ffefc0"/><circle cx="98" cy="88" r="14" fill="#080a0f" stroke="#8e9aaa" stroke-width="4"/><circle cx="98" cy="88" r="5" fill="#dce3ea"/><circle cx="201" cy="88" r="14" fill="#080a0f" stroke="#8e9aaa" stroke-width="4"/><circle cx="201" cy="88" r="5" fill="#dce3ea"/></svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  el.levelSelect.addEventListener('change', () => {
    career.selectedLevel = clamp(Number(el.levelSelect.value) || 1, 1, career.unlockedLevel);
    saveCareer();
    renderCareerMenu();
  });
  el.garage.addEventListener('click', (event) => {
    const button = event.target.closest('[data-car]');
    if (!button) return;
    const car = CAR_CATALOG.find((item) => item.id === button.dataset.car);
    if (!car) return;
    if (!career.ownedCars.includes(car.id)) {
      if (career.money < car.price) {
        toast('TE FALTA DINERO PARA ESTE AUTO');
        return;
      }
      career.money -= car.price;
      career.ownedCars.push(car.id);
    }
    career.selectedCar = car.id;
    saveCareer();
    applySelectedCar();
    renderCareerMenu();
    el.garageOverlay.hidden = true;
  });
  el.btnOpenGarage.addEventListener('click', () => {
    el.garageOverlay.hidden = false;
  });
  el.btnCloseGarage.addEventListener('click', () => {
    el.garageOverlay.hidden = true;
  });
  el.garageOverlay.addEventListener('click', (event) => {
    if (event.target === el.garageOverlay) el.garageOverlay.hidden = true;
  });
  $$('.seg').forEach((seg) => {
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const group = seg.dataset.group;
      if (group === 'density') settings.density = clamp(Number(btn.dataset.value), 0, 2);
      if (group === 'transmission') settings.transmission = btn.dataset.value === 'manual' ? 'manual' : 'automatica';
      if (group === 'sound') settings.sound = btn.dataset.value === '1' ? 1 : 0;
      if (!settings.sound && AudioFX.master) AudioFX.master.gain.setTargetAtTime(0, AudioFX.ctx.currentTime, 0.01);
      if (settings.sound && AudioFX.master && AudioFX.ctx) AudioFX.master.gain.setTargetAtTime(0.5, AudioFX.ctx.currentTime, 0.01);
      saveJSON(SETTINGS_KEY, settings);
      updateMenuSeg(); updateMusic();
    });
  });
  el.btnPlay.addEventListener('click', () => {
    AudioFX.ensure();
    if (settings.sound) AudioFX.setEnabled(true);
    startRace();
  });
  el.btnPause.addEventListener('click', () => pauseGame());
  el.btnResume.addEventListener('click', () => resumeGame());
  el.btnRestartPause.addEventListener('click', () => {
    el.pause.hidden = true;
    startRace();
  });
  el.btnMenuPause.addEventListener('click', () => {
    el.pause.hidden = true;
    goToMenu();
  });
  el.btnRestart.addEventListener('click', () => {
    el.over.hidden = true;
    startRace();
  });
  el.btnMenuOver.addEventListener('click', () => {
    el.over.hidden = true;
    goToMenu();
  });

  function toast(msg) {
    el.popup.textContent = msg;
    el.popup.classList.remove('is-on');
    void el.popup.offsetWidth;
    el.popup.classList.add('is-on');
  }

  function updateHUD() {
    el.score.textContent = fmt(state.score);
    el.best.textContent = fmt(state.best);
    el.dist.textContent = fmt(state.distance);
    el.wallet.textContent = fmt(career.money);
    el.levelLabel.textContent = state.gameMode === 'levels' ? 'NIVEL ' + state.raceLevel : 'JUEGO LIBRE';
    el.raceTimer.textContent = fmtTimer(Math.max(0, state.timeLimit - state.elapsed));
    el.timerPanel.classList.toggle('is-urgent', state.gameMode === 'levels' && state.timeLimit - state.elapsed <= 10);
    el.speed.textContent = Math.round(state.speed * 3.6);
    const gtxt = settings.transmission === 'manual' ? String(state.gear) : 'D' + state.gear;
    el.gear.textContent = gtxt;
    el.rpmValue.textContent = `${Math.round(state.rpm)} RPM`;
    el.rpmFill.style.transform = `scaleX(${clamp(state.rpm / 7200, 0, 1)})`;
    el.rpmFill.classList.toggle('is-redline', state.revLimiter || state.rpm >= 6500);
    el.hud.classList.toggle('is-accelerating', state.speed * 3.6 > 45 && (keys.w || keys.arrowup));
    el.hud.classList.toggle('is-boosting', state.boosting);
    $$('#gearControls [data-shift]').forEach((button) => {
      const direction = Number(button.dataset.shift);
      button.disabled = settings.transmission !== 'manual'
        || state.shiftTimer > 0
        || (direction > 0 && state.gear >= 6)
        || (direction < 0 && state.gear <= 1);
    });
    const np = clamp(state.nitro, 0, 100);
    el.nitroFill.style.transform = `scaleX(${np / 100})`;
    el.nitroFill.classList.toggle('is-low', np < 25);
    el.nitroPct.textContent = Math.round(np) + '%';
    el.lampLow.classList.toggle('is-on', state.lights === 1);
    el.lampHigh.classList.toggle('is-on', state.lights === 2);
    el.lampHazard.classList.toggle('is-on', state.hazard);
  }

  function fmtTimer(seconds) {
    const wholeSeconds = Math.ceil(seconds);
    const minutes = Math.floor(wholeSeconds / 60);
    return `${String(minutes).padStart(2, '0')}:${String(wholeSeconds % 60).padStart(2, '0')}`;
  }

  /* Velocímetro dibujo */
  const spCtx = el.speedo.getContext('2d');
  function drawSpeedo() {
    const W = 440, H = 440;
    const cx = W / 2, cy = H / 2;
    spCtx.clearRect(0, 0, W, H);
    spCtx.save();
    spCtx.translate(cx, cy);
    spCtx.rotate(-Math.PI * 0.78);
    for (let i = 0; i <= 30; i++) {
      const ang = (i / 30) * Math.PI * 1.56;
      const outer = 188;
      const inner = i % 5 === 0 ? 162 : 174;
      spCtx.beginPath();
      spCtx.arc(0, 0, outer, ang, ang + 0.008);
      spCtx.strokeStyle = i >= 26 ? '#ff3b30' : i >= 22 ? '#ffb23f' : 'rgba(200,214,255,0.5)';
      spCtx.lineWidth = i % 5 === 0 ? 6 : 3;
      spCtx.stroke();
      if (i % 5 === 0) {
        spCtx.save();
        spCtx.rotate(ang + 0.004);
        spCtx.fillStyle = i >= 26 ? '#ff6b4a' : '#dfe7ff';
        spCtx.font = 'bold 16px Orbitron';
        spCtx.textAlign = 'center';
        spCtx.fillText(String(i * 12), 146, 6);
        spCtx.restore();
      }
    }
    const kmh = state.speed * 3.6;
    const prog = clamp(kmh / MAX_KMH, 0, 1);
    const ang = prog * Math.PI * 1.56;
    spCtx.beginPath();
    spCtx.moveTo(0, 0);
    spCtx.arc(0, 0, 152, ang - 0.016, ang);
    const grd = spCtx.createRadialGradient(0, 0, 40, 0, 0, 170);
    grd.addColorStop(0, '#fff6d8');
    grd.addColorStop(1, '#ff7a18');
    spCtx.strokeStyle = grd;
    spCtx.lineWidth = 9;
    spCtx.lineCap = 'round';
    spCtx.stroke();
    spCtx.beginPath();
    spCtx.arc(0, 0, 18, 0, TAU);
    spCtx.fillStyle = '#141820';
    spCtx.fill();
    spCtx.restore();
  }

  function resetScene() {
    clearTraffic();
    for (const coin of coins) scene.remove(coin.mesh);
    coins.length = 0;
    resetPolice();
    state.x = 0;
    state.speed = 0;
    state.steer = 0;
    state.gear = 1;
    state.rpm = 900;
    state.revLimiter = false;
    state.shiftTimer = 0;
    state.distance = 0;
    state.score = 0;
    state.nearMiss = 0;
    state.topSpeed = 0;
    state.nitro = 100;
    state.boosting = false;
    state.crashT = 0;
    state.shake = 0;
    state.invuln = 0;
    state.lightFlash = 0;
    state.hazard = false;
    state.coinsCollected = 0;
    state.rewardsGranted = false;
    state.levelComplete = false;
    state.levelFailed = false;
    state.elapsed = 0;
    carRoot.position.set(0, 0, 0);
    carRoot.rotation.set(0, 0, 0);
    camera.position.set(0, 1.7, 6.5);
    camera.rotation.set(0, 0, 0);
    el.damage.hidden = true;
    el.flash.classList.remove('is-on');
  }

  function levelTarget(level) {
    return 700 + level * 30;
  }

  function levelTimeLimit(level) {
    return Math.max(40, 70 - level * 0.5);
  }

  function saveCareer() {
    saveJSON(CAREER_KEY, career);
  }

  function buildTraffic() {
    const count = (TRAFFIC_COUNT[settings.density] || 16) + Math.min(12, Math.floor((career.selectedLevel - 1) / 5));
    const regularTraffic = TRAFFIC_TYPES.filter((vehicle) => vehicle.type !== 'tractor');
    clearTraffic();
    for (let i = 0; i < count; i++) {
      const type = Math.random() < 0.06 ? 'tractor' : pick(regularTraffic).type;
      const lane = LANE_X[i % 4];
      const z = -55 - (i / count) * 520 - Math.random() * 24;
      const color = pick(TRAFFIC_COLORS);
      const spec = TRAFFIC_TYPES.find((vehicle) => vehicle.type === type);
      const base = rand(spec.speed[0], spec.speed[1]) + Math.min(15, career.selectedLevel * 0.25);
      trafficList.push({
        type,
        color,
        x: lane + rand(-0.25, 0.25),
        z,
        speed: base / 3.6,
        width: spec.w,
        length: spec.l,
        mesh: null,
      });
    }
    for (const it of trafficList) spawnTrafficCar(it, true);
    createCoins();
  }

  /* Transición / fases */
  function goToMenu() {
    state.phase = 'menu';
    AudioFX.stopMusic();
    AudioFX.stopEngine();
    resetScene();
    clearTraffic();
    el.hud.hidden = true;
    el.pause.hidden = true;
    el.over.hidden = true;
    el.menu.hidden = false;
    el.damage.hidden = true;
    el.best.textContent = fmt(state.best);
    el.menuBest.textContent = fmt(state.best);
    updateMenuSeg();
    camera.position.set(6.2, 2.1, 9.4);
    camera.lookAt(-1.2, 0.9, -8);
    state.menuAngle = 0;
  }

  function startRace() {
    AudioFX.ensure();
    AudioFX.setEnabled(!!settings.sound);
    if (settings.sound) AudioFX.startMusic();
    applySelectedCar();
    state.gameMode = career.mode;
    state.raceLevel = career.selectedLevel;
    state.timeLimit = state.gameMode === 'levels' ? levelTimeLimit(state.raceLevel) : 0;
    state.phase = 'countdown';
    releaseKeys();
    resetScene();
    buildTraffic();
    el.menu.hidden = true;
    el.hud.hidden = false;
    el.pause.hidden = true;
    el.over.hidden = true;
    el.damage.hidden = true;
    el.levelLabel.textContent = 'NIVEL ' + career.selectedLevel;
    el.timerPanel.hidden = state.gameMode !== 'levels';
    el.raceTimer.textContent = fmtTimer(state.timeLimit);
    el.objectiveLabel.textContent = state.gameMode === 'levels'
      ? `META ${fmt(levelTarget(state.raceLevel))} M`
      : 'CONDUCCIÓN LIBRE';
    el.countdown.hidden = false;
    el.countdown.classList.remove('is-go');
    el.countdown.textContent = '3';
    let c = 3;
    const iv = setInterval(() => {
      c -= 1;
      if (c > 0) {
        el.countdown.textContent = String(c);
        if (settings.sound) AudioFX.beep(false);
      } else {
        clearInterval(iv);
        el.countdown.textContent = '¡YA!';
        el.countdown.classList.add('is-go');
        if (settings.sound) AudioFX.beep(true);
        setTimeout(() => {
          el.countdown.hidden = true;
          state.phase = 'race';
        }, 580);
      }
    }, 780);
  }

  function pauseGame() {
    if (state.phase !== 'race') return;
    state.phase = 'pause';
    AudioFX.stopEngine();
    state.pausedFrom = 'race';
    el.pause.hidden = false;
  }
  function resumeGame() {
    if (state.phase !== 'pause') return;
    state.phase = 'race';
    el.pause.hidden = true;
  }

  function gameOver() {
    if (state.phase === 'over') return;
    state.phase = 'over';
    AudioFX.stopMusic();
    AudioFX.stopEngine();
    if (settings.sound && (state.levelComplete || state.levelFailed)) {
      AudioFX.tone(740, 0.2, 'triangle', 0.1);
      if (state.levelComplete) setTimeout(() => AudioFX.tone(990, 0.28, 'triangle', 0.1), 160);
    } else if (settings.sound) {
      AudioFX.crash();
    }
    if (!state.rewardsGranted) {
      state.rewardsGranted = true;
      const earned = Math.floor(state.score / 10) + state.coinsCollected * 15;
      career.money += earned;
      if (state.gameMode === 'levels' && state.levelComplete && state.raceLevel >= career.unlockedLevel) {
        career.unlockedLevel = Math.min(60, state.raceLevel + 1);
        career.selectedLevel = Math.min(60, state.raceLevel + 1);
      }
      saveCareer();
      renderCareerMenu();
      el.overEarned.textContent = '$' + fmt(earned);
    }
    if (state.score > state.best) {
      state.best = Math.floor(state.score);
      saveBest(state.best);
    }
    el.hud.hidden = true;
    el.over.hidden = false;
    el.damage.hidden = state.levelComplete || state.levelFailed;
    el.overDist.textContent = fmt(state.distance) + ' m';
    el.overLevel.textContent = state.gameMode === 'levels'
      ? `NIVEL ${state.raceLevel}${state.levelComplete ? ' · COMPLETADO' : state.levelFailed ? ' · TIEMPO AGOTADO' : ''}`
      : 'JUEGO LIBRE';
    el.overScore.textContent = fmt(state.score);
    el.overTop.textContent = Math.round(state.topSpeed * 3.6) + ' km/h';
    el.overNear.textContent = String(state.nearMiss);
    el.overBest.textContent = fmt(state.best);
    el.overTitle.textContent = state.levelComplete ? '¡NIVEL COMPLETADO!' : state.levelFailed ? '¡SE ACABÓ EL TIEMPO!' : '¡CHOQUE!';
    el.overText.textContent = state.levelComplete
      ? `¡Llegaste a la meta del nivel ${state.raceLevel} a tiempo! Ya podés correr el siguiente.`
      : state.levelFailed
        ? `No alcanzaste los ${fmt(levelTarget(state.raceLevel))} m antes de que terminara el tiempo.`
        : 'Cada carrera suma puntos y dinero para desbloquear autos.';
    toast(state.levelComplete ? '¡NIVEL COMPLETADO!' : state.levelFailed ? '¡TIEMPO AGOTADO!' : 'CARRERA FINALIZADA');
  }

  /* Partículas */
  let sparkNext = 0;
  function spawnSpark(x, y, z) {
    for (let k = 0; k < 16; k++) {
      const i = sparkNext;
      sparkNext = (sparkNext + 1) % SPARK_MAX;
      sparkPos[i * 3] = x + rand(-0.4, 0.4);
      sparkPos[i * 3 + 1] = y + rand(0.2, 0.6);
      sparkPos[i * 3 + 2] = z + rand(-0.4, 0.4);
      sparkVel[i * 3] = rand(-6, 6);
      sparkVel[i * 3 + 1] = rand(3, 9);
      sparkVel[i * 3 + 2] = rand(-4, 2);
      sparkLife[i] = 0.28 + Math.random() * 0.22;
    }
  }

  /* Bucle principal */
  const clock = new THREE.Clock();
  function update(dt) {
    state.time += dt;
    if (state.phase === 'menu') {
      state.menuAngle += dt * 0.14;
      camera.position.x = Math.sin(state.menuAngle) * 8.2;
      camera.position.y = 2.0 + Math.sin(state.menuAngle * 0.6) * 0.25;
      camera.position.z = 10 - Math.cos(state.menuAngle) * 2.2;
      camera.lookAt(0, 0.8, -12);
      carRoot.position.x = Math.sin(state.menuAngle * 0.8) * 1.2;
      carRoot.rotation.y = Math.sin(state.menuAngle * 0.6) * 0.18;
      carRoot.position.y = 0;
    }

    if (state.phase !== 'race') {
      for (let i = 0; i < SPARK_MAX; i++) {
        if (sparkLife[i] > 0) sparkLife[i] -= dt;
        if (sparkLife[i] > 0) {
          sparkPos[i * 3] += sparkVel[i * 3] * dt;
          sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
          sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
          sparkVel[i * 3 + 1] -= 16 * dt;
        } else {
          sparkPos[i * 3 + 1] = -50;
        }
      }
      sparkGeo.attributes.position.needsUpdate = true;
      drawSpeedo();
      renderer.render(scene, camera);
      return;
    }

    /* Entrada */
    if (state.gameMode === 'levels') {
      state.elapsed += dt;
      if (state.elapsed >= state.timeLimit) {
        state.elapsed = state.timeLimit;
        state.levelFailed = true;
        gameOver();
        return;
      }
    }
    const accelIn = keys['w'] || keys['arrowup'] ? 1 : 0;
    const brakeIn = keys['s'] || keys['arrowdown'] ? 1 : 0;
    let steerIn = 0;
    if (keys['a'] || keys['arrowleft']) steerIn = 1;
    if (keys['d'] || keys['arrowright']) steerIn = -1;
    const handbrake = keys[' '] ? 1 : 0;
    const nitroIn = keys['shift'] ? 1 : 0;
    state.shiftTimer = Math.max(0, state.shiftTimer - dt);

    /* Nitro */
    state.boosting = nitroIn && state.nitro > 2 && state.speed > 25 / 3.6;
    if (state.boosting) {
      state.nitro -= dt * 16;
      if (Math.random() < 0.6) {
        const f = pick(flames);
        f.scale.set(1.25 + Math.random() * 0.4, 1, 1);
      }
    } else {
      state.nitro = Math.min(100, state.nitro + dt * 6);
    }
    if (state.nitro <= 0) state.boosting = false;
    for (const f of flames) f.visible = state.boosting;

    /* Dirección: movimiento lateral libre por los cuatro carriles. */
    const targetSteer = steerIn * 0.9;
    state.steer = lerp(state.steer, targetSteer, Math.min(1, dt * 9));
    state.x = clamp(
      state.x - state.steer * LATERAL_SPEED * dt,
      -ROAD_LIMIT,
      ROAD_LIMIT
    );

    /* Física simplificada */
    const car = selectedCar();
    const carMaxSpeed = car.top / 3.6;
    const maxS = state.boosting ? Math.min(BOOST_SPEED, (car.top + 40) / 3.6) : carMaxSpeed;
    const gear = settings.transmission === 'manual'
      ? state.gear
      : autoGear(state.speed, state.rpm, state.gear, car.top);
    if (settings.transmission === 'automatica') state.gear = gear;
    const gearTopKmh = gear === 6 ? car.top : Math.min(GEAR_TOP[gear] || MAX_KMH, car.top);
    const gTop = gearTopKmh / 3.6;
    state.brakeIn = brakeIn;
    let accel = 0;
    const torqueByGear = [0, 1, 0.88, 0.78, 0.69, 0.61, 0.54];
    let torque = torqueByGear[gear] || 1;
    if (settings.transmission === 'manual' && gear > 1) {
      const lugSpeed = [0, 0, 12, 24, 38, 52, 68][gear] / 3.6;
      if (state.speed < lugSpeed) {
        const lowSpeedGrip = clamp(state.speed / lugSpeed, 0, 1);
        torque *= lerp(gear === 2 ? 0.22 : 0.04, 1, lowSpeedGrip);
      }
    }
    state.revLimiter = settings.transmission === 'manual'
      && accelIn
      && state.speed >= gTop * 0.985;
    if (accelIn) accel += (state.boosting ? 36 : 24) * torque * (state.revLimiter ? 0.025 : 1);
    if (brakeIn && state.speed > 0) accel -= handbrake ? 42 : 31;
    /* Sin acelerador ni freno el auto se detiene por freno de motor. */
    if (!accelIn && !brakeIn) accel -= Math.abs(state.speed) > 1 ? 1.2 : 0;
    state.speed += accel * dt;

    /* Rozamiento: sin pedal, la velocidad cae hasta detenerse por completo. */
    if (!accelIn && !brakeIn) {
      if (Math.abs(state.speed) < 0.7) {
        state.speed = 0;
      } else if (state.speed > 0) {
        state.speed *= 0.998;
      } else {
        state.speed *= 0.998;
      }
    }
    if (brakeIn && state.speed > 0) state.speed *= 0.985;
    const speedLimit = settings.transmission === 'manual' ? Math.min(maxS, gTop) : maxS;
    state.speed = clamp(state.speed, 0, speedLimit);

    /* RPM */
    const rpmRatio = clamp(state.speed / Math.max(gTop, 0.1), 0, 1);
    const targetRpm = state.revLimiter
      ? 6900 + Math.sin(state.time * 42) * 70
      : 850 + rpmRatio * 6100 + accelIn * torque * 300;
    state.rpm = lerp(state.rpm, targetRpm, Math.min(1, dt * 12));
    AudioFX.engineUpdate(state.rpm, accelIn * torque, true, state.revLimiter);

    /* Movimiento */
    carRoot.position.x = state.x;
    carRoot.rotation.z = -state.steer * 0.16;
    carRoot.rotation.y = -state.steer * 0.08;
    carRoot.position.y = Math.sin(state.time * 14) * 0.004 + (handbrake ? 0.002 : 0);

    /* Cámara: acompaña el auto para que los carriles externos sigan a la vista. */
    camera.position.x = lerp(camera.position.x, state.x * 0.55, dt * 6);
    camera.position.y = lerp(camera.position.y, 1.78 + (state.speed / maxS) * 0.12, dt * 4);
    camera.position.z = lerp(camera.position.z, 6.6 - (state.speed / maxS) * 0.9, dt * 4);
    camera.lookAt(carRoot.position.x * 0.6, 1.0, carRoot.position.z - 18);
    camera.fov = lerp(camera.fov, state.boosting ? 79 : accelIn ? 73 : 68, Math.min(1, dt * 2.2));
    camera.updateProjectionMatrix();

    /* Ruedas */
    const rot = (state.speed * dt) * 1.6;
    for (const w of wheels) w.rotation.x += rot;

    /* Persecución policial */
    updatePolice(dt);

    /* Tráfico */
    for (const it of trafficList) {
      /* Velocidad relativa: si el jugador va más rápido, el auto se acerca. */
      it.prevZ = it.z;
      it.z += (state.speed - it.speed) * dt;
      if (!police.active && police.cooldown <= 0 && state.speed * 3.6 >= 120 && it.prevZ < -4 && it.z >= -4) {
        startPoliceChase();
      }
      if (it.mesh && it.mesh.group) {
        it.mesh.group.position.set(it.x, 0, it.z);
        it.mesh.group.rotation.y = 0;
        it.mesh.group.visible = it.z > -430 && it.z < 90;
      }
      /* Reciclamos los autos dentro de la zona visible para que nunca
         desaparezcan al acelerar: reaparecen más adelante en la ruta. */
      if (it.z > 30) {
        it.z -= 560 + Math.random() * 110;
        it.x = pick(LANE_X) + rand(-0.14, 0.14);
        it.prevZ = it.z;
        if (it.mesh && it.mesh.group) {
          it.mesh.group.position.set(it.x, 0, it.z);
          it.mesh.group.visible = true;
        }
      }
      if (it.z < -600) {
        it.z = -600 - Math.random() * 60;
        it.x = pick(LANE_X) + rand(-0.14, 0.14);
        it.prevZ = it.z;
        if (it.mesh && it.mesh.group) {
          it.mesh.group.position.set(it.x, 0, it.z);
          it.mesh.group.visible = true;
        }
      }

      /* Colisión */
      if (state.invuln <= 0) {
        const dz = Math.abs(it.z - carRoot.position.z);
        const dx = Math.abs(it.x - carRoot.position.x);
        if (dz < (PLAYER_HALF_L + it.length * 0.5) && dx < (PLAYER_HALF_W + it.width * 0.5) * 0.78) {
          impact(it);
        } else if (dz < 5.6 && dx < (PLAYER_HALF_W + it.width * 0.5) * 1.08 && state.speed > 40 / 3.6) {
          /* roce */
          if (state.time - (it.lastNear || 0) > 0.5) {
            it.lastNear = state.time;
            state.nearMiss += 1;
            state.score += 150;
            state.nitro = Math.min(100, state.nitro + 9);
            toast('ROCE AL LÍMITE +' + 150);
            if (settings.sound) AudioFX.beep(true);
            spawnSpark(carRoot.position.x, 0.5, carRoot.position.z - 1.2);
          }
        }
      }
    }
    state.invuln = Math.max(0, state.invuln - dt);

    for (const coin of coins) {
      coin.z += state.speed * dt;
      coin.mesh.position.z = coin.z;
      coin.mesh.rotation.z += dt * 1.7;
      coin.mesh.rotation.y = Math.sin(state.time * 2 + coin.z) * 0.25;
      if (coin.z > -2 && coin.z < 3 && Math.abs(coin.x - state.x) < 1.5) {
        state.coinsCollected += 1;
        state.score += 250;
        toast('MONEDA +$15');
        if (settings.sound) AudioFX.beep(true);
        coin.z = -620 - rand(0, 140);
        coin.x = pick(LANE_X);
      } else if (coin.z > 30) {
        coin.z = -620 - rand(0, 140);
        coin.x = pick(LANE_X);
      }
      coin.mesh.position.set(coin.x, 1.15, coin.z);
    }

    /* Carretera que se mueve */
    road.position.z = -340 + (state.distance % 20);
    asphaltTex.offset.y = state.distance / 9;

    /* Trazas */
    const sd = Math.max(0, state.speed / MAX_SPEED);
    for (let i = 0; i < DASH_COUNT; i++) {
      const line = Math.floor(i / 68);
      const baseZ = dashZ[i];
      let z = baseZ + (state.distance % 5.2);
      if (z > 26) z -= 353.6;
      dashDummy.position.set(dashX[line], 0.012, z);
      dashDummy.updateMatrix();
      dashMesh.setMatrixAt(i, dashDummy.matrix);
    }
    dashMesh.instanceMatrix.needsUpdate = true;

    /* Estelas */
    streaks.material.opacity = sd * 0.8;
    for (let i = 0; i < STREAK_COUNT; i++) {
      const s = streakSeed[i];
      let z = s.z + (state.distance % 280);
      if (z > 6) z -= 286;
      const off = (Math.random() - 0.5) * 0.8;
      streakPos[i * 6] = s.x + carRoot.position.x + off;
      streakPos[i * 6 + 1] = s.y;
      streakPos[i * 6 + 2] = z;
      streakPos[i * 6 + 3] = s.x + carRoot.position.x + off;
      streakPos[i * 6 + 4] = s.y;
      streakPos[i * 6 + 5] = z + s.len * (0.6 + sd);
    }
    streakGeo.attributes.position.needsUpdate = true;

    /* Balizas */
    if (state.hazard) {
      state.hazardT += dt;
      if (state.hazardT > 0.46) {
        state.hazardT = 0;
        state.lightFlash = Math.max(state.lightFlash, 0.16);
      }
    }
    state.lightFlash = Math.max(0, state.lightFlash - dt * 5);

    /* Luces del auto */
    const headOn = state.lights >= 1;
    const highOn = state.lights === 2;
    headMatCar.emissiveIntensity = headOn || state.lightFlash > 0.01 ? (highOn ? 4.2 : 2.8) : 0;
    headlightL.intensity = headOn || state.lightFlash > 0.01 ? (highOn ? 5.2 : 3.4) : 0;
    headlightR.intensity = headlightL.intensity;
    tailMatCar.emissiveIntensity = (state.brakeIn ? 4.2 : 2.2) + (state.hazard && state.lightFlash > 0.08 ? 2.4 : 0);

    /* Estadísticas */
    state.distance += state.speed * dt * 1.0;
    const spk = state.speed * 3.6;
    if (spk > state.topSpeed) state.topSpeed = spk;
    state.score += Math.floor(spk * dt * 1.6);
    if (state.boosting) state.score += Math.floor(dt * 40);
    if (state.score > state.best) state.best = Math.floor(state.score);
    if (state.gameMode === 'levels' && state.distance >= levelTarget(state.raceLevel)) {
      state.levelComplete = true;
      gameOver();
      return;
    }

    /* Chispas */
    for (let i = 0; i < SPARK_MAX; i++) {
      if (sparkLife[i] > 0) {
        sparkLife[i] -= dt;
        sparkPos[i * 3] += sparkVel[i * 3] * dt;
        sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
        sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
        sparkVel[i * 3 + 1] -= 16 * dt;
        sparkVel[i * 3] *= 0.92;
        sparkVel[i * 3 + 2] *= 0.92;
      } else {
        sparkPos[i * 3 + 1] = -50;
      }
    }
    sparkGeo.attributes.position.needsUpdate = true;

    /* Temblor */
    if (state.shake > 0) {
      state.shake -= dt * 6;
      camera.position.x += (Math.random() - 0.5) * state.shake * 0.6;
      camera.position.y += (Math.random() - 0.5) * state.shake * 0.4;
    }

    updateHUD();
    drawSpeedo();
    renderer.render(scene, camera);
  }

  function impact() {
    if (state.phase !== 'race' || state.crashT > 0) return;
    state.crashT = 1;
    state.shake = 1.0;
    state.lightFlash = 0.42;
    el.flash.classList.remove('is-on');
    void el.flash.offsetWidth;
    el.flash.classList.add('is-on');
    spawnSpark(carRoot.position.x, 0.6, carRoot.position.z);
    spawnSpark(carRoot.position.x + 0.4, 0.5, carRoot.position.z - 0.2);
    state.speed *= 0.38;
    state.boosting = false;
    state.nitro = Math.max(0, state.nitro - 18);
    setTimeout(() => gameOver(), 320);
  }

  function autoGear(speed, rpm, currentGear, carTop) {
    const gear = clamp(currentGear || 1, 1, 6);
    const gearTop = (gear === 6 ? carTop : Math.min(GEAR_TOP[gear], carTop)) / 3.6;
    if (gear < 6 && rpm >= 6100 && speed >= gearTop * 0.82) return gear + 1;
    if (gear > 1 && rpm <= 2300 && speed <= gearTop * 0.34) return gear - 1;
    return gear;
  }

  /* Redimensionar */
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* Inicio */
  function init() { updateMusic();
    updateMenuSeg();
    el.best.textContent = fmt(state.best);
    el.menuBest.textContent = fmt(state.best);
    el.hud.hidden = true;
    el.pause.hidden = true;
    el.over.hidden = true;
    el.countdown.hidden = true;
    el.damage.hidden = true;
    drawSpeedo();
    carRoot.position.set(0, 0, 0);
    buildPoliceCar();
    goToMenu();
    renderer.render(scene, camera);
    const tick = () => {
      const dt = clock.getDelta();
      update(Math.min(dt, 0.033));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  init();
})();
