
/* ---------------------------------------------------------------------
   8. Vehículo: estado, física y controles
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

/* Indicadores ámbar de balizas */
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
   Audio del vehículo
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
   Física del coche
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
      toast('Marcha atrás (R)');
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

  /* Dirección */
  const speedAbs = Math.abs(veh.speed);
  const steerMax = 0.5 / (1 + speedAbs * 0.055);
  const steerTarget = steerIn * steerMax;
  veh.steer = lerp(veh.steer, steerTarget, Math.min(1, dt * 7.5));
  if (speedAbs > 0.12) {
    const grip = veh.handbrake ? 0.5 : clamp(1 - speedAbs / 90, 0.55, 1);
    veh.heading += (veh.speed / WHEELBASE) * Math.tan(veh.steer) * grip * dt;
  }

  /* Posición */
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
      toast('Cuidado con el cordón y los edificios');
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
    toast('Transmisión automática');
    return;
  }
  if (!veh.clutch) {
    toast('Pisá el embrague (Shift) para cambiar');
    return;
  }
  const next = clamp(veh.gear + dir, -1, 6);
  if (next === veh.gear) return;
  veh.gear = next;
  autoAudio.tick(false);
  toast(`Cambio: ${gearLabel()}`);
}

/* Puntos de calle cercanos para luz dinámica */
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
    const title = payload && payload.title ? payload.title : window.Radio ? Radio.currentTitle() : '—';
    el.radioTrack.textContent = title === '—' ? 'Música en vivo' : title;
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
  if (el.hudTime) el.hudTime.textContent = settings.time === 'noche' ? 'NOCHE' : 'DÍA';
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
   10. Ajustes de sesión (menú y pausa)
   --------------------------------------------------------------------- */
const TRAFFIC_LABELS = ['Bajo', 'Medio', 'Alto', 'Hora pico'];
const PED_LABELS = ['Vacío', 'Moderado', 'Concurrido'];

function settingsMarkup() {
  return `
    <div class="opt">
      <div class="opt__row"><span class="opt__label">Modo de tiempo</span><span class="opt__val" data-out="time">Noche</span></div>
      <div class="seg" data-seg="time">
        <button type="button" data-set="time" data-value="dia">Día</button>
        <button type="button" data-set="time" data-value="noche">Noche</button>
      </div>
    </div>
    <div class="opt">
      <div class="opt__row"><span class="opt__label">Tráfico</span><span class="opt__val" data-out="traffic">Medio</span></div>
      <input type="range" min="0" max="3" step="1" value="1" data-range="traffic" aria-label="Densidad de tráfico">
      <div class="ticks" data-ticks="traffic">
        <span>Bajo</span><span>Medio</span><span>Alto</span><span>Hora pico</span>
      </div>
    </div>
    <div class="opt">
      <div class="opt__row"><span class="opt__label">Peatones</span><span class="opt__val" data-out="peds">Moderado</span></div>
      <input type="range" min="0" max="2" step="1" value="1" data-range="peds" aria-label="Cantidad de peatones">
      <div class="ticks" data-ticks="peds">
        <span>Vacío</span><span>Moderado</span><span>Concurrido</span>
      </div>
    </div>
    <div class="opt">
      <div class="opt__row"><span class="opt__label">Transmisión</span><span class="opt__val" data-out="transmission">Automática</span></div>
      <div class="seg" data-seg="transmission">
        <button type="button" data-set="transmission" data-value="manual">Manual</button>
        <button type="button" data-set="transmission" data-value="automatica">Automática</button>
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
    if (timeOut) timeOut.textContent = settings.time === 'noche' ? 'Noche' : 'Día';
    const trafficOut = root.querySelector('[data-out="traffic"]');
    if (trafficOut) trafficOut.textContent = TRAFFIC_LABELS[settings.traffic];
    const pedOut = root.querySelector('[data-out="peds"]');
    if (pedOut) pedOut.textContent = PED_LABELS[settings.peds];
    const transOut = root.querySelector('[data-out="transmission"]');
    if (transOut) transOut.textContent = settings.transmission === 'manual' ? 'Manual' : 'Automática';

    for (const ticks of root.querySelectorAll('[data-ticks]')) {
      const key = ticks.dataset.ticks;
      [...ticks.children].forEach((span, i) => span.classList.toggle('is-on', i === settings[key]));
    }
  }
}

/* ---------------------------------------------------------------------
   11. Día / noche y aplicación de ajustes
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
   12. Sesión: arranque, pausa, reinicio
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
  toast(settings.transmission === 'manual' ? 'Manual: Shift + Q/E para cambiar' : 'Automática: acelerá con W');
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
      toast(`Emisora: ${st.name} · ${st.freq}`);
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
   14. Pantallas periódicas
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
    /* La ciudad sigue viva detrás del menú */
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
    toast(`Emisora: ${st.name} · ${st.freq}`);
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
