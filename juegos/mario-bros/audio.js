'use strict';

/* =========================================================
   🔊 Audio de Super Mario Bros (100% procedural)
   ---------------------------------------------------------
   No hay archivos .mp3 ni .wav: todo se sintetiza con la
   Web Audio API, con ondas cuadradas/triángulo y ruido,
   igual que un chip de NES.

   API: Sound.init(), Sound.play(nombre), Sound.startMusic(),
        Sound.stopMusic(), Sound.toggleMute(), Sound.muted
   ========================================================= */

const Sound = (() => {
  const KEY = 'mariobros.mute';
  const STEP = 0.15;          // 1/8 a 200 BPM
  const BASS_EVERY = 2;       // el bajo toca cada negra

  let ctx = null;
  let master = null;
  let musicBus = null;
  let sfxBus = null;
  let muted = false;
  let musicOn = false;
  let timer = null;
  let nextTime = 0;
  let step = 0;

  try {
    muted = localStorage.getItem(KEY) === '1';
  } catch (e) {
    muted = false;
  }

  /* ---------------- Notas ---------------- */

  const NOTE_INDEX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

  function freq(name) {
    const m = /^([A-G]#?)(-?\d)$/.exec(name);
    if (!m) return 0;
    const midi = NOTE_INDEX[m[1]] + (parseInt(m[2], 10) + 1) * 12;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /* Melodía principal (tema de la pradera), en pasos de 1/8.
     '-' = silencio. 5 frases de 16 pasos = 10 compases. */
  const MELODY = [
    // A
    'E5', 'E5', '-', 'E5', '-', 'C5', 'E5', '-',
    'G5', '-', '-', '-', 'G4', '-', '-', '-',
    // B
    'C5', '-', '-', 'G4', '-', '-', 'E4', '-',
    '-', 'A4', '-', 'B4', '-', 'A#4', 'A4', '-',
    // C
    'G4', 'E5', 'G5', 'A5', '-', 'F5', 'G5', '-',
    'E5', '-', 'C5', 'D5', 'B4', '-', '-', '-',
    // B
    'C5', '-', '-', 'G4', '-', '-', 'E4', '-',
    '-', 'A4', '-', 'B4', '-', 'A#4', 'A4', '-',
    // C
    'G4', 'E5', 'G5', 'A5', '-', 'F5', 'G5', '-',
    'E5', '-', 'C5', 'D5', 'B4', '-', '-', '-',
  ];

  const BASS = [
    'C3', 'G3', 'C3', 'G3',
    'A2', 'E3', 'A2', 'E3',
    'F2', 'C3', 'F2', 'C3',
    'G2', 'D3', 'G2', 'D3',
  ];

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
    master.gain.value = muted ? 0.0001 : 0.85;
    master.connect(ctx.destination);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.22;
    musicBus.connect(master);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.42;
    sfxBus.connect(master);

    return true;
  }

  function unlock() {
    if (!init()) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  /* ---------------- Primitivas ---------------- */

  function tone(freqValue, dur, opts = {}) {
    if (!ctx) return;
    const t0 = (opts.when || ctx.currentTime) + 0.002;
    const osc = ctx.createOscillator();
    osc.type = opts.type || 'square';
    osc.frequency.setValueAtTime(Math.max(20, freqValue), t0);
    if (opts.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
    }

    const gain = ctx.createGain();
    const vol = opts.gain === undefined ? 0.18 : opts.gain;

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(gain);
    gain.connect(opts.bus || sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noise(dur, opts = {}) {
    if (!ctx) return;
    const t0 = (opts.when || ctx.currentTime) + 0.002;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = opts.freq || 1100;
    filter.Q.value = 0.8;

    const gain = ctx.createGain();
    gain.gain.value = opts.gain === undefined ? 0.25 : opts.gain;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(opts.bus || sfxBus);
    source.start(t0);
  }

  function arpeggio(notes, stepDur, opts = {}) {
    if (!ctx) return;
    notes.forEach((n, i) => {
      tone(freq(n), stepDur * 1.4, {
        when: ctx.currentTime + i * stepDur,
        gain: opts.gain === undefined ? 0.16 : opts.gain,
        type: opts.type || 'square',
        bus: opts.bus,
      });
    });
  }

  /* ---------------- Efectos ---------------- */

  const SFX = {
    jump() {
      tone(300, 0.16, { slideTo: 780, gain: 0.16 });
    },
    coin() {
      const t = ctx.currentTime;
      tone(freq('B5'), 0.07, { when: t, gain: 0.15 });
      tone(freq('E6'), 0.3, { when: t + 0.07, gain: 0.15 });
    },
    stomp() {
      noise(0.09, { freq: 420, gain: 0.22 });
      tone(140, 0.1, { type: 'square', slideTo: 80, gain: 0.14 });
    },
    bump() {
      tone(180, 0.09, { slideTo: 90, gain: 0.16 });
    },
    brick() {
      noise(0.16, { freq: 900, gain: 0.24 });
      tone(200, 0.12, { slideTo: 60, gain: 0.13 });
    },
    powerup() {
      arpeggio(['C5', 'E5', 'G5', 'C6', 'E6'], 0.07, { gain: 0.14 });
    },
    powerdown() {
      arpeggio(['E5', 'C5', 'G4', 'E4'], 0.08, { gain: 0.14 });
    },
    fireball() {
      tone(760, 0.12, { slideTo: 220, gain: 0.14 });
    },
    kick() {
      noise(0.07, { freq: 700, gain: 0.2 });
      tone(240, 0.08, { slideTo: 520, gain: 0.1 });
    },
    pipe() {
      tone(600, 0.22, { slideTo: 120, gain: 0.15 });
    },
    oneup() {
      arpeggio(['E5', 'G5', 'E6', 'C6', 'D6', 'G6'], 0.09, { gain: 0.14 });
    },
    die() {
      if (!ctx) return;
      const seq = ['B4', 'F4', 'F4', 'F4', 'E4', 'D4', 'C4', 'E3', 'C3'];
      seq.forEach((n, i) => {
        tone(freq(n), 0.16, {
          when: ctx.currentTime + i * 0.14,
          gain: 0.16,
        });
      });
    },
    clear() {
      if (!ctx) return;
      const seq = [
        ['C5', 0.1], ['E5', 0.1], ['G5', 0.1], ['C6', 0.1],
        ['E6', 0.1], ['G6', 0.24],
        ['E6', 0.12], ['G6', 0.4],
      ];
      let t = ctx.currentTime;
      seq.forEach(([n, d]) => {
        tone(freq(n), d * 1.3, { when: t, gain: 0.16 });
        t += d;
      });
    },
  };

  function play(name) {
    if (!ctx || muted) return;
    const fn = SFX[name];
    if (fn) fn();
  }

  /* ---------------- Música ---------------- */

  function playMusicStep(index, when) {
    const note = MELODY[index];
    if (note && note !== '-') {
      tone(freq(note), STEP * 1.5, {
        when,
        gain: 0.13,
        bus: musicBus,
      });
    }

    if (index % BASS_EVERY === 0) {
      const bassNote = BASS[Math.floor(index / BASS_EVERY) % BASS.length];
      tone(freq(bassNote) / 2, STEP * 1.7, {
        when,
        gain: 0.2,
        type: 'triangle',
        bus: musicBus,
      });
    }
  }

  function schedule() {
    if (!ctx || !musicOn) return;
    while (nextTime < ctx.currentTime + 0.2) {
      playMusicStep(step, nextTime);
      nextTime += STEP;
      step = (step + 1) % MELODY.length;
    }
  }

  function startMusic() {
    if (!unlock()) return;

    musicOn = true;

    const begin = () => {
      if (!musicOn || !ctx) return;
      step = 0;
      nextTime = ctx.currentTime + 0.08;
      clearInterval(timer);
      timer = setInterval(schedule, 25);
      schedule();
    };

    if (ctx.state === 'running') {
      begin();
    } else {
      ctx.resume().then(begin).catch(() => {});
    }
  }

  function stopMusic() {
    musicOn = false;
    clearInterval(timer);
    timer = null;
  }

  function toggleMute() {
    muted = !muted;

    if (init()) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(muted ? 0.0001 : 0.85, now, 0.02);
    }

    try {
      localStorage.setItem(KEY, muted ? '1' : '0');
    } catch (e) {
      /* sin persistencia */
    }

    return muted;
  }

  function setMuted(value) {
    if (muted !== value) toggleMute();
    return muted;
  }

  return {
    init,
    unlock,
    play,
    startMusic,
    stopMusic,
    toggleMute,
    setMuted,
    get muted() {
      return muted;
    },
  };
})();
