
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
    ['CAFÉ', '#ffb257'],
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

        /* Cartel de neón */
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

  /* ---------------- Alumbrado público ---------------- */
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

  /* ---------------- Árboles ---------------- */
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

  /* ---------------- Semáforos ---------------- */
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

  /* ---------------- Luces dinámicas de calle ---------------- */
  for (let i = 0; i < 4; i++) {
    const light = new THREE.PointLight(0xffc477, 0, 24, 2);
    light.position.set(0, 5.8, 0);
    city.group.add(light);
    city.pointLights.push(light);
  }
}
