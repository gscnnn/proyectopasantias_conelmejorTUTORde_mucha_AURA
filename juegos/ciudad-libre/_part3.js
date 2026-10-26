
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

  /* Carrocería exterior */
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

  /* Piso y túnel */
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

  /* Instrumental (pantalla detrás del volante) */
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

  /* Guantera y salpicadero acompañante */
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

  /* Vehículo */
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
  g.fillText(`${mins} min · ${dist.toFixed(1)} km`, W - 22, 37);
  g.textAlign = 'left';

  /* Instrucción inferior */
  const nextTurnLeft = DESTINATION.x < veh.x;
  g.fillStyle = 'rgba(4,10,16,0.92)';
  g.fillRect(0, H - 66, W, 66);
  g.fillStyle = '#5ad1ff';
  g.font = '700 30px "Segoe UI", Arial, sans-serif';
  g.fillText(nextTurnLeft ? '←' : '→', 22, H - 22);
  g.fillStyle = '#eef6fb';
  g.font = '600 21px "Segoe UI", Arial, sans-serif';
  const meters = Math.max(40, Math.round(Math.abs(WAYPOINT.z - veh.z)) * 2);
  g.fillText(nextTurnLeft ? `Girá a la izquierda en ${meters} m` : `Girá a la derecha en ${meters} m`, 62, H - 28);
  g.fillStyle = 'rgba(238,246,251,0.45)';
  g.font = '500 15px "Segoe UI", Arial, sans-serif';
  g.fillText('AV. CENTRAL · destino: Plaza del Puerto', 62, H - 8);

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
  g.fillText('18 °C', rx + 96, 166);

  g.fillStyle = 'rgba(238,244,249,0.36)';
  g.font = '600 12px "Segoe UI", Arial, sans-serif';
  g.fillText('RADIO', rx, 200);
  const st = window.Radio && Radio.station ? Radio.station() : null;
  g.fillStyle = '#ffb257';
  g.font = '600 17px "Segoe UI", Arial, sans-serif';
  g.fillText(st ? `${st.name} · ${st.freq}` : 'NOVA FM · 101.5', rx, 224);

  /* Odométro */
  g.fillStyle = 'rgba(238,244,249,0.3)';
  g.font = '500 12px "Segoe UI", Arial, sans-serif';
  g.fillText(`${veh.distance.toFixed(1)} km recorridos`, rx, 246);

  screenMats.cluster.map.needsUpdate = true;
}
