'use strict';

/* =====================================================================
   CIUDAD LIBRE — RADIO
   Emisoras con música original generada en tiempo real (Web Audio API).
   Cada emisora imita un género contemporáneo: pop/dance, urbano, EDM
   y chill. No usa archivos de audio ni canciones con derechos.
   ===================================================================== */

window.Radio = (function () {
  /* ---------------------------------------------------------------
     1. Emisoras
     --------------------------------------------------------------- */
  const STATIONS = [
    {
      id: 'nova',
      name: 'NOVA FM',
      freq: '101.5',
      genre: 'POP · DANCE',
      color: '#ff3d81',
      bpm: 118,
      style: 'pop',
      lead: 'sawtooth',
      tracks: ['Luces de neón', 'Gravedad cero', 'Amanecer contigo'],
      chords: [
        [57, 60, 64, 69], // Am7
        [53, 57, 60, 65], // Fmaj7
        [48, 55, 60, 64], // Cmaj7
        [55, 59, 62, 67], // G
      ],
      melody: [64, null, 67, 69, null, 67, 64, null, 62, null, 64, 67, null, 69, 67, null],
    },
    {
      id: 'urbana',
      name: 'URBANA',
      freq: '92.5',
      genre: 'REGGAETÓN · URBANO',
      color: '#ff8a2b',
      bpm: 96,
      style: 'urbano',
      lead: 'square',
      tracks: ['Bailamos otra vez', 'La calle me llama', 'Toda la noche'],
      chords: [
        [50, 53, 57, 60], // Dm
        [46, 50, 53, 57], // Bb
        [53, 57, 60, 65], // F
        [48, 52, 55, 60], // C
      ],
      melody: [62, null, 65, null, 69, null, 65, 62, null, 60, null, 62, null, 65, null, null],
    },
    {
      id: 'pulso',
      name: 'PULSO',
      freq: '105.9',
      genre: 'EDM · FUTURE HOUSE',
      color: '#37e0ff',
      bpm: 126,
      style: 'edm',
      lead: 'sawtooth',
      tracks: ['Sintético', 'Media noche', 'Pulso eléctrico'],
      chords: [
        [53, 57, 60, 65], // F
        [57, 60, 64, 69], // Am
        [55, 59, 62, 67], // G
        [52, 55, 59, 64], // Em
      ],
      melody: [69, null, 69, 72, 69, null, 67, 64, null, 65, 64, 60, null, 64, 67, null],
    },
    {
      id: 'noche',
      name: 'NOCHE',
      freq: '88.1',
      genre: 'CHILL · LO-FI',
      color: '#a78bfa',
      bpm: 82,
      style: 'chill',
      lead: 'sine',
      tracks: ['Ciudad dormida', 'Café a las dos', 'Kilómetros suaves'],
      chords: [
        [48, 52, 55, 59], // Cmaj7
        [45, 48, 52, 55], // Am7
        [50, 53, 57, 60], // Dm7
        [55, 59, 62, 65], // G7
      ],
      melody: [72, null, null, 71, null, 67, null, null, 64, null, 67, null, 71, null, null, null],
    },
  ];

  /* ---------------------------------------------------------------
     2. Estado y utilidades
     --------------------------------------------------------------- */
  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  let ctx = null;
  let master = null;
  let delaySend = null;
  let noiseBuffer = null;

  let stationIndex = 0;
  let volume = 0.42;
  let muted = false;
  let playing = false;
  let timer = null;

  let nextStepTime = 0;
  let globalStep = 0;
  let titleTimer = null;

  const STORE_KEY = 'ciudadLibre.radio';

  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (typeof raw.volume === 'number') volume = Math.max(0, Math.min(1, raw.volume));
        if (typeof raw.station === 'number') stationIndex = Math.max(0, Math.min(STATIONS.length - 1, raw.station));
        if (typeof raw.muted === 'boolean') muted = raw.muted;
      }
    } catch (e) {
      /* sin preferencias guardadas */
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({ volume, station: stationIndex, muted })
      );
    } catch (e) {
      /* almacenamiento bloqueado */
    }
  }

  function station() {
    return STATIONS[stationIndex];
  }

  function emit() {
    if (typeof Radio.onChange === 'function') {
      Radio.onChange({
        station: station(),
        volume,
        muted,
        playing,
        title: currentTitle(),
      });
    }
  }

  function currentTitle() {
    if (!playing) return '—';
    const st = station();
    return st.tracks[Math.floor(globalStep / (16 * 8)) % st.tracks.length];
  }

  /* ---------------------------------------------------------------
     3. Contexto de audio
     --------------------------------------------------------------- */
  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;

    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 24;
    comp.ratio.value = 3;
    comp.attack.value = 0.006;
    comp.release.value = 0.24;

    master.connect(comp);
    comp.connect(ctx.destination);

    // Eco para leads
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.29;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.36;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(master);
    delaySend = ctx.createGain();
    delaySend.gain.value = 1;
    delaySend.connect(delay);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    return ctx;
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  /* ---------------------------------------------------------------
     4. Instrumentos
     --------------------------------------------------------------- */
  function kick(t, vol) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  function snare(t, vol) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + 0.2);

    const tone = ctx.createOscillator();
    const toneGain = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(210, t);
    tone.frequency.exponentialRampToValueAtTime(140, t + 0.1);
    toneGain.gain.setValueAtTime(vol * 0.5, t);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    tone.connect(toneGain);
    toneGain.connect(master);
    tone.start(t);
    tone.stop(t + 0.14);
  }

  function clap(t, vol) {
    for (let i = 0; i < 3; i++) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1900;
      filter.Q.value = 1.3;
      const gain = ctx.createGain();
      const start = t + i * 0.011;
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(start);
      src.stop(start + 0.11);
    }
  }

  function hat(t, vol, open) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7600;
    const gain = ctx.createGain();
    const dur = open ? 0.22 : 0.045;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function bass(midi, t, dur, style) {
    const f = midiToFreq(midi);
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = f;
    sub.type = 'sine';
    sub.frequency.value = f / 2;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(style === 'chill' ? 320 : 620, t);
    filter.frequency.exponentialRampToValueAtTime(160, t + dur);
    filter.Q.value = style === 'urbano' ? 4 : 2;

    const vol = style === 'urbano' ? 0.3 : style === 'edm' ? 0.22 : 0.2;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.setValueAtTime(vol, t + Math.max(0.03, dur - 0.06));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(master);

    osc.start(t);
    sub.start(t);
    osc.stop(t + dur + 0.03);
    sub.stop(t + dur + 0.03);
  }

  function pluck(midi, t, dur, type, vol, useDelay) {
    const f = midiToFreq(midi);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type || 'triangle';
    osc.frequency.value = f;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(5200, t);
    filter.frequency.exponentialRampToValueAtTime(1200, t + dur);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    if (useDelay && delaySend) gain.connect(delaySend);

    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function padChord(midis, t, dur, style) {
    midis.forEach((m, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = style === 'chill' ? 'sine' : 'sawtooth';
      osc.frequency.value = midiToFreq(m);
      osc.detune.value = (i - 1.5) * 6;
      filter.type = 'lowpass';
      filter.frequency.value = style === 'edm' ? 2400 : 1400;
      filter.Q.value = 0.6;
      const vol = style === 'chill' ? 0.05 : 0.035;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.22);
      gain.gain.setValueAtTime(vol, t + dur - 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  }

  function leadNote(midi, t, dur, type, vol) {
    const f = midiToFreq(midi);
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.value = f;
    osc2.type = type;
    osc2.frequency.value = f * 1.005; // leve desafinación
    osc2.detune.value = 7;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4200, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + dur);
    filter.Q.value = 1.2;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.02);
    gain.gain.setValueAtTime(vol * 0.85, t + dur * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // vibrato suave
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.4;
    lfoGain.gain.value = 4;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    gain.connect(delaySend);

    osc.start(t);
    osc2.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.08);
    osc2.stop(t + dur + 0.08);
    lfo.stop(t + dur + 0.08);
  }

  function vinyl(t) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200;
    filter.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.012, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + 0.55);
  }

  function riser(t, dur) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, t);
    filter.frequency.exponentialRampToValueAtTime(9000, t + dur);
    filter.Q.value = 2.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.03, t + dur * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  /* ---------------------------------------------------------------
     5. Patrones por género
     --------------------------------------------------------------- */
  function playStep(step, time) {
    const st = station();
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const chordIndex = bar % 4;
    const chord = st.chords[chordIndex];
    const style = st.style;
    const accent = bar % 8 === 7;

    /* --- bombo / percusión --- */
    if (style === 'pop') {
      if (s === 0 || s === 4 || s === 8 || s === 12) kick(time, 0.62);
      if (s === 4 || s === 12) clap(time, 0.22);
      if (s % 2 === 0) hat(time, s % 4 === 0 ? 0.055 : 0.032, false);
      if (s === 14) hat(time, 0.05, true);
    } else if (style === 'urbano') {
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) kick(time, 0.58);
      if (s === 3 || s === 7 || s === 11 || s === 15) snare(time, 0.2);
      if (s % 2 === 0) hat(time, 0.04, false);
    } else if (style === 'edm') {
      if (s % 4 === 0) kick(time, 0.66);
      if (s === 4 || s === 12) clap(time, 0.24);
      if (s % 4 === 2) hat(time, 0.045, true);
      else if (s % 2 === 1) hat(time, 0.022, false);
    } else {
      if (s === 0 || s === 10) kick(time, 0.44);
      if (s === 4 || s === 12) snare(time, 0.13);
      if (s % 2 === 1) hat(time, 0.022, false);
      if (s === 0) vinyl(time);
    }

    /* --- bajo --- */
    const bassRoot = chord[0] - 12;
    if (style === 'pop') {
      if (s === 0) bass(bassRoot, time, 0.24, style);
      if (s === 6) bass(bassRoot, time, 0.14, style);
      if (s === 8) bass(bassRoot + 7, time, 0.2, style);
      if (s === 11) bass(bassRoot + 5, time, 0.12, style);
      if (s === 14) bass(bassRoot + 3, time, 0.14, style);
    } else if (style === 'urbano') {
      if (s === 0) bass(bassRoot, time, 0.46, style);
      if (s === 6) bass(bassRoot, time, 0.2, style);
      if (s === 10) bass(bassRoot + 5, time, 0.28, style);
    } else if (style === 'edm') {
      if (s % 4 === 2) bass(bassRoot, time, 0.14, style);
      if (s === 15 && bar % 4 === 3) bass(bassRoot + 7, time, 0.12, style);
    } else {
      if (s === 0) bass(bassRoot, time, 0.8, style);
      if (s === 8) bass(bassRoot + 7, time, 0.6, style);
    }

    /* --- acordes --- */
    if (s === 0) {
      const dur = (60 / st.bpm) * 4 * (style === 'edm' ? 1 : 0.95);
      padChord(chord, time, dur, style);
    }

    /* --- melodía --- */
    const mel = st.melody;
    const note = mel[s % 16];
    if (note !== null && note !== undefined) {
      if (s % 4 === 0 || style === 'edm') {
        if (s === 0 || s === 4 || s === 6 || s === 8 || s === 12) {
          leadNote(note + 12, time, 0.28, st.lead, style === 'chill' ? 0.035 : 0.055);
        }
      }
    }

    /* --- arpegios y detalles --- */
    if (style === 'edm') {
      const arp = chord[(s + Math.floor(bar / 2)) % chord.length] + 12;
      pluck(arp, time, 0.12, 'sawtooth', 0.028, true);
    }
    if (style === 'pop' && (s === 2 || s === 7 || s === 10 || s === 15)) {
      const arp = chord[s % chord.length] + 12;
      pluck(arp, time, 0.18, 'triangle', 0.035, true);
    }
    if (style === 'urbano' && (s === 2 || s === 9)) {
      pluck(chord[2] + 12, time, 0.2, 'square', 0.028, true);
    }
    if (style === 'chill' && s === 6) {
      pluck(chord[3] + 12, time, 0.7, 'sine', 0.04, true);
    }

    /* --- fills --- */
    if (accent) {
      if (s >= 12) snare(time, 0.12 + (s - 12) * 0.03);
      if (s === 0 && (style === 'edm' || style === 'pop')) riser(time, (60 / st.bpm) * 2);
    }
  }

  function schedule() {
    if (!ctx || !playing) return;
    const st = station();
    const stepDur = 60 / st.bpm / 4;
    while (nextStepTime < ctx.currentTime + 0.16) {
      playStep(globalStep, nextStepTime);
      globalStep++;
      nextStepTime += stepDur;
    }
  }

  /* ---------------------------------------------------------------
     6. API pública
     --------------------------------------------------------------- */
  function start() {
    if (!init()) return false;
    resume();
    if (playing) return true;
    playing = true;
    globalStep = 0;
    nextStepTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 25);
    if (titleTimer) clearInterval(titleTimer);
    titleTimer = setInterval(emit, 2000);
    emit();
    return true;
  }

  function stop() {
    playing = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (titleTimer) {
      clearInterval(titleTimer);
      titleTimer = null;
    }
    emit();
  }

  function nextStation() {
    stationIndex = (stationIndex + 1) % STATIONS.length;
    savePrefs();
    if (playing) {
      globalStep = 0;
      nextStepTime = ctx ? ctx.currentTime + 0.08 : 0;
      if (ctx) {
        const t = ctx.currentTime;
        // click de sintonía
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1200;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        src.start(t);
        src.stop(t + 0.2);
      }
    }
    emit();
    return station();
  }

  function prevStation() {
    stationIndex = (stationIndex - 1 + STATIONS.length) % STATIONS.length;
    savePrefs();
    if (playing) {
      globalStep = 0;
      nextStepTime = ctx ? ctx.currentTime + 0.08 : 0;
    }
    emit();
    return station();
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.05);
    }
    savePrefs();
    emit();
    return volume;
  }

  function changeVolume(delta) {
    return setVolume(Math.round((volume + delta) * 100) / 100);
  }

  function toggleMute() {
    muted = !muted;
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.05);
    }
    savePrefs();
    emit();
    return muted;
  }

  function toggle() {
    if (playing) {
      stop();
      return false;
    }
    start();
    return true;
  }

  /* ---------------------------------------------------------------
     7. Arranque
     --------------------------------------------------------------- */
  loadPrefs();

  const Radio = {
    STATIONS,
    init,
    start,
    stop,
    toggle,
    next: nextStation,
    prev: prevStation,
    setVolume,
    changeVolume,
    toggleMute,
    resume,
    station,
    currentTitle,
    get playing() {
      return playing;
    },
    get volume() {
      return volume;
    },
    get muted() {
      return muted;
    },
    get index() {
      return stationIndex;
    },
    onChange: null,
  };

  return Radio;
})();
