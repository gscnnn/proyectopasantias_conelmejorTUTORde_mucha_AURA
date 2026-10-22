'use strict';

/* =========================================================
   🎧 Música ambiental de la biblioteca
   ------------------------------------------------------------
   Todo se sintetiza con la Web Audio API: no hay .mp3 ni .wav.
   - Pad de acordes cálidos con ataque y caída lentos.
   - Bajo suave marcando la fundamental.
   - Campanillas pentatónicas aleatorias.
   - Reverb por convolución generada en el momento.
   - Capa de "aire" (ruido filtrado) para dar profundidad.

   API: Ambiente.start(), .stop(), .toggle(), .armAutoStart(),
        .enabled, .playing, .onChange
   ========================================================= */

const Ambiente = (() => {
  const KEY = 'juegospro.musica';
  const VOLUME = 0.5;
  const CHORD_SECONDS = 9;
  const CHORD_INTERVAL = 8000;

  /* Am7 · Fmaj7 · Cmaj7 · G  (progresión cálida y tranquila) */
  const CHORDS = [
    { root: 110.0, notes: [130.81, 164.81, 196.0] },
    { root: 87.31, notes: [130.81, 174.61, 220.0] },
    { root: 130.81, notes: [164.81, 196.0, 246.94] },
    { root: 98.0, notes: [123.47, 146.83, 196.0] },
  ];

  /* Escala pentatónica de La menor, dos octavas */
  const PENTA = [440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

  let ctx = null;
  let master = null;
  let padBus = null;
  let airSource = null;
  let chordTimer = null;
  let bellTimer = null;
  let step = 0;
  let running = false;
  let enabled = readPref();

  const listeners = [];

  /* ---------------- Preferencias ---------------- */

  function readPref() {
    try {
      return localStorage.getItem(KEY) !== 'off';
    } catch (e) {
      return true;
    }
  }

  function savePref() {
    try {
      localStorage.setItem(KEY, enabled ? 'on' : 'off');
    } catch (e) {
      /* sin persistencia */
    }
  }

  function emit() {
    listeners.forEach((fn) => {
      try {
        fn({ enabled, playing: running });
      } catch (e) {
        /* un listener roto no debe romper el audio */
      }
    });
  }

  /* ---------------- Utilidades de audio ---------------- */

  function makeImpulse(seconds, decay) {
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  function makeNoise(seconds) {
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /* ---------------- Inicialización ---------------- */

  function init() {
    if (ctx) return true;

    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;

    try {
      ctx = new AudioCtor();
    } catch (e) {
      return false;
    }

    master = ctx.createGain();
    master.gain.value = 0.0001;

    /* Filtro general: quita agudos duros y deja un sonido "cálido" */
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    tone.Q.value = 0.4;

    /* Reverb generado al vuelo */
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(3, 2.4);

    const wet = ctx.createGain();
    wet.gain.value = 0.55;

    const dry = ctx.createGain();
    dry.gain.value = 0.75;

    padBus = ctx.createGain();
    padBus.gain.value = 1;

    padBus.connect(tone);
    tone.connect(dry);
    dry.connect(master);
    tone.connect(reverb);
    reverb.connect(wet);
    wet.connect(master);

    master.connect(ctx.destination);

    /* Aire: ruido muy filtrado y bajísimo */
    airSource = ctx.createBufferSource();
    airSource.buffer = makeNoise(5);
    airSource.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = 520;

    const airGain = ctx.createGain();
    airGain.gain.value = 0.02;

    airSource.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(master);
    airSource.start();

    return true;
  }

  /* ---------------- Voces ---------------- */

  function playChord() {
    if (!ctx || !running) return;

    const t = ctx.currentTime + 0.05;
    const chord = CHORDS[step % CHORDS.length];
    const dur = CHORD_SECONDS;

    /* Pad: cada nota con dos osciladores ligeramente desafinados */
    chord.notes.forEach((freq) => {
      [0.9972, 1.0028].forEach((detune) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq * detune;

        const gain = ctx.createGain();
        const peak = 0.05;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(peak, t + 2.6);
        gain.gain.setValueAtTime(peak, t + dur - 2.4);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        osc.connect(gain);
        gain.connect(padBus);
        osc.start(t);
        osc.stop(t + dur + 0.2);
      });
    });

    /* Bajo */
    const bass = ctx.createOscillator();
    bass.type = 'sine';
    bass.frequency.value = chord.root / 2;

    const bassGain = ctx.createGain();
    bassGain.gain.setValueAtTime(0.0001, t);
    bassGain.gain.exponentialRampToValueAtTime(0.085, t + 1.4);
    bassGain.gain.setValueAtTime(0.085, t + dur - 2.2);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    bass.connect(bassGain);
    bassGain.connect(padBus);
    bass.start(t);
    bass.stop(t + dur + 0.2);

    step += 1;
  }

  function playBell() {
    if (!ctx || !running) return;

    const t = ctx.currentTime + 0.02;
    const freq = PENTA[Math.floor(Math.random() * PENTA.length)];

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);

    osc.connect(gain);
    gain.connect(padBus);
    osc.start(t);
    osc.stop(t + 3.5);

    /* Quinta suave por encima */
    const harm = ctx.createOscillator();
    harm.type = 'sine';
    harm.frequency.value = freq * 1.5;

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.0001, t);
    harmGain.gain.exponentialRampToValueAtTime(0.016, t + 0.05);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);

    harm.connect(harmGain);
    harmGain.connect(padBus);
    harm.start(t);
    harm.stop(t + 2.3);

    scheduleBell();
  }

  function scheduleBell() {
    if (!running) return;
    const wait = 2600 + Math.random() * 3200;
    bellTimer = setTimeout(playBell, wait);
  }

  function fadeTo(value, seconds) {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.exponentialRampToValueAtTime(Math.max(0.0001, value), now + seconds);
  }

  /* ---------------- Control ---------------- */

  async function start() {
    if (!init()) return false;
    if (running) return true;

    try {
      await ctx.resume();
    } catch (e) {
      /* el navegador pedirá un gesto */
    }

    if (ctx.state !== 'running') return false;

    running = true;
    step = 0;

    fadeTo(VOLUME, 2.5);
    playChord();

    clearInterval(chordTimer);
    chordTimer = setInterval(playChord, CHORD_INTERVAL);

    clearTimeout(bellTimer);
    scheduleBell();

    emit();
    return true;
  }

  function stop() {
    running = false;

    clearInterval(chordTimer);
    chordTimer = null;
    clearTimeout(bellTimer);
    bellTimer = null;

    fadeTo(0.0001, 1.2);
    emit();
  }

  function toggle() {
    enabled = !enabled;
    savePref();

    if (enabled) start();
    else stop();

    return enabled;
  }

  /* Arranca solo en el primer gesto del usuario (política de autoplay) */
  function armAutoStart() {
    if (!enabled) return;

    const tryStart = () => {
      if (!enabled) return;
      start().then((ok) => {
        if (ok) detach();
      });
    };

    const detach = () => {
      window.removeEventListener('pointerdown', tryStart);
      window.removeEventListener('keydown', tryStart);
      window.removeEventListener('touchstart', tryStart);
    };

    window.addEventListener('pointerdown', tryStart);
    window.addEventListener('keydown', tryStart);
    window.addEventListener('touchstart', tryStart, { passive: true });

    /* Intento inmediato: si el navegador lo permite, arranca ya */
    tryStart();
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  return {
    start,
    stop,
    toggle,
    armAutoStart,
    onChange,
    get enabled() {
      return enabled;
    },
    get playing() {
      return running;
    },
  };
})();
