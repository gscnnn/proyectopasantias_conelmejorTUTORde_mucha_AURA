'use strict';

/* =========================================================
   🎵 AUDIO — motor de sonido procedural (Web Audio API)
   ------------------------------------------------------------
   No se usa ningún archivo de audio: todos los efectos y la
   música se generan con osciladores y ruido. Así el juego
   funciona sin assets externos.

   Uso:
     Sound.init()                    -> crear el contexto (tras un click)
     Sound.play('crash')             -> reproducir un efecto
     Sound.startEngine()             -> motor del auto
     Sound.setEngineIntensity(0..1)  -> velocidad del motor
     Sound.startMusic() / stopMusic()
     Sound.toggleMute()
   ========================================================= */

const Sound = (() => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;

  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let engineBus = null;

  let engineOsc = null;
  let engineSub = null;
  let engineFilter = null;

  let noiseBuffer = null;

  let muted = false;
  let musicTimer = null;
  let nextNoteTime = 0;
  let step = 0;
  let intensity = 0;         // 0..1, sube con el nivel del juego

  const lastPlayed = {};     // throttle para no saturar de efectos

  /* ------------------------------------------------------------
     INICIALIZACIÓN
     ------------------------------------------------------------ */
  function init() {
    if (!AudioCtx) return false;

    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }

    ctx = new AudioCtx();

    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = CONFIG.SOUND.SFX_VOLUME;
    sfxBus.connect(master);

    musicBus = ctx.createGain();
    musicBus.gain.value = CONFIG.SOUND.MUSIC_VOLUME;
    musicBus.connect(master);

    engineBus = ctx.createGain();
    engineBus.gain.value = 0;
    engineBus.connect(master);

    // Buffer de ruido blanco reutilizable (para choques y roces)
    const len = Math.floor(ctx.sampleRate * 1);
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    return true;
  }

  /* ------------------------------------------------------------
     BLOQUES BÁSICOS
     ------------------------------------------------------------ */
  function tone({ type = 'sine', freq = 440, freqTo = null, dur = 0.2, gain = 0.3, delay = 0 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t0 + dur);
    }

    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g).connect(sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noise({ dur = 0.3, gain = 0.5, filterType = 'lowpass', freq = 1200, freqTo = null, delay = 0 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(freq, t0);
    if (freqTo !== null) {
      filt.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t0 + dur);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filt).connect(g).connect(sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // Nota genérica con tiempo explícito (para el secuenciador de música)
  function note(time, type, freq, dur, gain, dest) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(gain, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(g).connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  /* ------------------------------------------------------------
     EFECTOS DE SONIDO
     ------------------------------------------------------------ */
  const SFX = {
    start() {
      tone({ type: 'square', freq: 392, freqTo: 784, dur: 0.16, gain: 0.22 });
      tone({ type: 'square', freq: 784, dur: 0.16, gain: 0.18, delay: 0.13 });
    },

    crash() {
      noise({ dur: 0.7, gain: 0.9, filterType: 'lowpass', freq: 2800, freqTo: 110 });
      tone({ type: 'sawtooth', freq: 190, freqTo: 38, dur: 0.55, gain: 0.4 });
      tone({ type: 'square', freq: 90, freqTo: 30, dur: 0.4, gain: 0.22, delay: 0.05 });
    },

    obstacle() {
      noise({ dur: 0.24, gain: 0.45, filterType: 'bandpass', freq: 600, freqTo: 160 });
      tone({ type: 'square', freq: 165, freqTo: 62, dur: 0.2, gain: 0.24 });
    },

    boost() {
      tone({ type: 'sawtooth', freq: 220, freqTo: 1200, dur: 0.45, gain: 0.26 });
      tone({ type: 'square', freq: 440, freqTo: 1800, dur: 0.45, gain: 0.1, delay: 0.05 });
      noise({ dur: 0.4, gain: 0.18, filterType: 'bandpass', freq: 1800, freqTo: 6000 });
    },

    pickup() {
      tone({ type: 'sine', freq: 880, dur: 0.09, gain: 0.28 });
      tone({ type: 'sine', freq: 1320, dur: 0.14, gain: 0.22, delay: 0.08 });
    },

    near() {
      noise({ dur: 0.16, gain: 0.16, filterType: 'bandpass', freq: 700, freqTo: 3200 });
    },

    level() {
      tone({ type: 'triangle', freq: 660, dur: 0.12, gain: 0.22 });
      tone({ type: 'triangle', freq: 990, dur: 0.22, gain: 0.22, delay: 0.11 });
    },

    gameover() {
      tone({ type: 'triangle', freq: 440, freqTo: 210, dur: 0.55, gain: 0.28 });
      tone({ type: 'sine', freq: 220, freqTo: 100, dur: 0.9, gain: 0.18, delay: 0.16 });
    },
  };

  function play(name) {
    if (!ctx || muted) return;
    const fn = SFX[name];
    if (!fn) return;

    // Throttle: evita que un efecto se dispare en cada frame
    const now = ctx.currentTime;
    const minGap = name === 'near' ? 0.3 : 0.05;
    if (now - (lastPlayed[name] || -99) < minGap) return;
    lastPlayed[name] = now;

    fn();
  }

  /* ------------------------------------------------------------
     MOTOR DEL AUTO
     ------------------------------------------------------------ */
  function startEngine() {
    if (!ctx || engineOsc) return;

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 600;
    engineFilter.connect(engineBus);

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.9;
    engineGain.connect(engineFilter);

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 58;
    engineOsc.connect(engineGain);
    engineOsc.start();

    engineSub = ctx.createOscillator();
    engineSub.type = 'square';
    engineSub.frequency.value = 29;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.45;
    engineSub.connect(subGain).connect(engineGain);
    engineSub.start();

    engineBus.gain.setTargetAtTime(CONFIG.SOUND.ENGINE_VOLUME, ctx.currentTime, 0.25);
  }

  function stopEngine() {
    if (!ctx || !engineOsc) return;
    const t = ctx.currentTime;
    engineBus.gain.setTargetAtTime(0, t, 0.12);
    const osc = engineOsc;
    const sub = engineSub;
    engineOsc = null;
    engineSub = null;
    setTimeout(() => {
      try { osc.stop(); sub.stop(); } catch (e) { /* ya detenido */ }
    }, 400);
  }

  function setEngineIntensity(f) {
    if (!ctx || !engineOsc) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(58 + f * 75, t, 0.15);
    engineSub.frequency.setTargetAtTime(29 + f * 38, t, 0.15);
    engineFilter.frequency.setTargetAtTime(500 + f * 1500, t, 0.15);
  }

  /* ------------------------------------------------------------
     MÚSICA PROCEDURAL
     ------------------------------------------------------------ */
  const PROG = [0, 0, -3, -2];              // progresión en semitonos
  const BASE_MIDI = 45;                    // A2
  const SCALE = [0, 3, 5, 7, 10, 12, 15];  // pentatónica menor
  const LEAD_STEPS = [0, 2, 4, 6, 4, 2, 0, 1];

  function playMusicStep(s, time, stepDur) {
    const bar = Math.floor(s / 8) % PROG.length;
    const root = BASE_MIDI + PROG[bar];
    const inBar = s % 8;

    // Bajo
    if (inBar % 2 === 0) {
      note(time, 'triangle', midiToFreq(root - 12), stepDur * 1.7, 0.32, musicBus);
    }

    // Lead (más presente a mayor nivel)
    const idx = LEAD_STEPS[inBar];
    const leadGain = 0.06 + intensity * 0.11;
    note(time, 'square', midiToFreq(root + 12 + SCALE[idx]), stepDur * 0.75, leadGain, musicBus);

    // Armonía cada compás
    if (inBar === 0) {
      note(time, 'sine', midiToFreq(root + 12), stepDur * 7, 0.07 + intensity * 0.05, musicBus);
    }
  }

  function schedule() {
    if (!ctx) return;
    const stepDur = (60 / CONFIG.SOUND.MUSIC_BPM) / 2;   // corcheas
    while (nextNoteTime < ctx.currentTime + 0.2) {
      playMusicStep(step, nextNoteTime, stepDur);
      nextNoteTime += stepDur;
      step++;
    }
  }

  function startMusic() {
    if (!ctx || musicTimer) return;
    nextNoteTime = ctx.currentTime + 0.06;
    step = 0;
    musicTimer = setInterval(schedule, 25);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function setIntensity(v) {
    intensity = Math.max(0, Math.min(1, v));
  }

  /* ------------------------------------------------------------
     MUTE
     ------------------------------------------------------------ */
  function setMuted(value) {
    muted = !!value;
    if (ctx && master) {
      master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  // Info de diagnóstico (útil para depurar el audio en el navegador)
  function debug() {
    return {
      ready: !!ctx,
      state: ctx ? ctx.state : 'none',
      muted,
      engineRunning: !!engineOsc,
      musicRunning: !!musicTimer,
    };
  }

  /* ------------------------------------------------------------
     API PÚBLICA
     ------------------------------------------------------------ */
  return {
    init,
    play,
    startEngine,
    stopEngine,
    setEngineIntensity,
    startMusic,
    stopMusic,
    setIntensity,
    setMuted,
    toggleMute,
    isMuted,
    debug,
  };
})();
