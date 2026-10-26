
/* ---------------------------------------------------------------------
   6. Tráfico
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

/* Choque simple contra el tráfico: empuja al jugador y frena */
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
    if (state.mode === 'drive') toast('¡Cuidado con el tráfico!');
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
