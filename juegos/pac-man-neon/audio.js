/* =========================================================
   PAC-MAN NEÓN — audio procedural
   Sonidos sintetizados con Web Audio API, inspirados en las
   máquinas arcade clásicas. Sin archivos externos.
   ========================================================= */
(function () {
  'use strict';

  const AC = window.AudioContext || window.webkitAudioContext;

  class PacAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfx = null;
      this.sirenNodes = null;
      this.sirenTimer = null;
      this.powerMode = false;
      this.muted = false;
      this.lastWaka = 0;
      this.wakaStep = 0;
      this.enabled = true;
    }

    init() {
      if (!AC) {
        this.enabled = false;
        return;
      }
      if (!this.ctx) {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.55;
        this.master.connect(this.ctx.destination);

        this.sfx = this.ctx.createGain();
        this.sfx.gain.value = 0.9;
        this.sfx.connect(this.master);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(value) {
      this.muted = !!value;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.03);
      }
      if (this.muted) this.sirenStop();
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    tone(freq, dur, type, gain, when, endFreq) {
      if (!this.ctx || !this.sfx || this.muted) return;
      try {
        const t0 = this.ctx.currentTime + (when || 0);
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type || 'square';
        osc.frequency.setValueAtTime(Math.max(20, freq), t0);
        if (endFreq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
        }
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.1), t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g);
        g.connect(this.sfx);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
      } catch (e) {
        /* audio no disponible */
      }
    }

    noise(dur, gain, when) {
      if (!this.ctx || !this.sfx || this.muted) return;
      try {
        const rate = this.ctx.sampleRate;
        const len = Math.max(1, Math.floor(rate * dur));
        const buffer = this.ctx.createBuffer(1, len, rate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        }
        const src = this.ctx.createBufferSource();
        const g = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        g.gain.value = gain || 0.08;
        src.buffer = buffer;
        src.connect(filter);
        filter.connect(g);
        g.connect(this.sfx);
        src.start(this.ctx.currentTime + (when || 0));
      } catch (e) {
        /* audio no disponible */
      }
    }

    /* ---------- sirena de fondo ---------- */

    sirenStart() {
      if (!this.ctx || !this.master || this.sirenNodes || this.muted) return;
      try {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'square';
        sub.type = 'triangle';
        osc.frequency.value = this.powerMode ? 520 : 240;
        sub.frequency.value = this.powerMode ? 260 : 120;
        filter.type = 'lowpass';
        filter.frequency.value = 1450;
        filter.Q.value = 0.8;
        gain.gain.value = 0.0001;
        osc.connect(filter);
        sub.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        osc.start();
        sub.start();
        gain.gain.exponentialRampToValueAtTime(0.038, ctx.currentTime + 0.18);
        this.sirenNodes = { osc, sub, gain };
        this._sirenLoop();
      } catch (e) {
        /* audio no disponible */
      }
    }

    _sirenLoop() {
      if (!this.sirenNodes || !this.ctx) return;
      const { osc, sub } = this.sirenNodes;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const base = this.powerMode ? 500 : 245;
      const peak = base * (this.powerMode ? 1.52 : 1.4);
      const dur = this.powerMode ? 0.19 : 0.46;
      try {
        osc.frequency.cancelScheduledValues(t);
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.linearRampToValueAtTime(peak, t + dur);
        osc.frequency.linearRampToValueAtTime(base, t + dur * 2);
        sub.frequency.cancelScheduledValues(t);
        sub.frequency.setValueAtTime(base / 2, t);
        sub.frequency.linearRampToValueAtTime(peak / 2, t + dur * 2);
      } catch (e) {
        /* programación de audio cancelada */
      }
      this.sirenTimer = setTimeout(() => this._sirenLoop(), (dur * 2 + 0.04) * 1000);
    }

    sirenStop() {
      if (this.sirenTimer) {
        clearTimeout(this.sirenTimer);
        this.sirenTimer = null;
      }
      if (!this.sirenNodes || !this.ctx) {
        this.sirenNodes = null;
        return;
      }
      const { osc, sub, gain } = this.sirenNodes;
      this.sirenNodes = null;
      try {
        gain.gain.cancelScheduledValues(this.ctx.currentTime);
        gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
        osc.stop(this.ctx.currentTime + 0.1);
        sub.stop(this.ctx.currentTime + 0.1);
      } catch (e) {
        /* ya detenido */
      }
    }

    setPower(on) {
      const next = !!on;
      if (this.powerMode === next) return;
      this.powerMode = next;
      if (this.sirenNodes) {
        /* El próximo ciclo de la sirena toma la nueva velocidad. */
        if (this.sirenTimer) clearTimeout(this.sirenTimer);
        this.sirenTimer = setTimeout(() => this._sirenLoop(), 30);
      }
    }

    /* ---------- efectos ---------- */

    waka() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastWaka < 0.055) return;
      this.lastWaka = now;
      this.wakaStep = (this.wakaStep + 1) % 2;
      const base = this.wakaStep ? 300 : 205;
      this.tone(base, 0.065, 'square', 0.075, 0, base * 0.58);
    }

    power() {
      this.tone(180, 0.22, 'sawtooth', 0.11, 0, 760);
      this.tone(740, 0.14, 'square', 0.07, 0.2, 300);
    }

    eatGhost(combo) {
      const steps = Math.min(5, 2 + (combo || 0));
      for (let i = 0; i < steps; i += 1) {
        const f = 360 * Math.pow(1.22, i);
        this.tone(f, 0.09, 'square', 0.1, i * 0.055, f * 1.4);
      }
    }

    fruit() {
      this.tone(880, 0.09, 'square', 0.09, 0, 990);
      this.tone(1174, 0.09, 'square', 0.08, 0.08, 1318);
      this.tone(1568, 0.14, 'triangle', 0.07, 0.16, 1760);
    }

    extraLife() {
      const notes = [784, 988, 1318, 1568];
      notes.forEach((f, i) => this.tone(f, 0.13, 'square', 0.09, i * 0.09));
    }

    ready() {
      this.tone(392, 0.1, 'square', 0.08);
      this.tone(523, 0.1, 'square', 0.08, 0.11);
      this.tone(659, 0.16, 'square', 0.09, 0.22);
    }

    intro() {
      const seq = [
        [523, 0.08], [659, 0.08], [784, 0.08], [1046, 0.14],
        [784, 0.08], [1046, 0.08], [1318, 0.18],
        [1174, 0.08], [1318, 0.08], [1568, 0.24],
      ];
      let at = 0;
      seq.forEach(([f, d]) => {
        this.tone(f, d, 'square', 0.085, at);
        at += d * 0.86;
      });
      this.tone(196, 0.5, 'triangle', 0.04, 0);
    }

    levelClear() {
      const notes = [523, 659, 784, 1046, 1318];
      notes.forEach((f, i) => this.tone(f, 0.12, 'square', 0.09, i * 0.1));
      this.tone(1046, 0.35, 'triangle', 0.06, 0.5);
      this.tone(1568, 0.35, 'triangle', 0.045, 0.5);
    }

    death() {
      this.sirenStop();
      const notes = [740, 620, 520, 430, 350, 280, 220, 165];
      notes.forEach((f, i) => this.tone(f, 0.12, 'square', 0.1, i * 0.095, f * 0.9));
      this.noise(0.5, 0.045, 0.25);
    }

    gameOver() {
      const notes = [392, 330, 262, 196, 147];
      notes.forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.1, i * 0.19));
      this.tone(98, 0.7, 'sawtooth', 0.06, 0.8);
    }

    victory() {
      const notes = [523, 659, 784, 1046, 1318, 1568, 2093];
      notes.forEach((f, i) => this.tone(f, 0.14, 'square', 0.085, i * 0.11));
      this.tone(1046, 0.6, 'triangle', 0.07, 0.8);
      this.tone(1318, 0.6, 'triangle', 0.05, 0.8);
    }

    click() {
      this.tone(660, 0.045, 'square', 0.05, 0, 560);
    }

    timeWarning() {
      this.tone(880, 0.08, 'square', 0.08);
      this.tone(660, 0.1, 'square', 0.08, 0.1);
    }
  }

  window.PacAudio = new PacAudio();
})();
