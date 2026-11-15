(() => {
'use strict';

// ============================================================================
// SOCKBOUND: REMAKE AUDIO DIRECTOR — Procedural WebAudio Orchestra & SFX
// Zero external MP3s: instant load, adaptive biome themes + boss combat layer
// ============================================================================

const SCALES = {
  hearth:     [293.66, 329.63, 349.23, 440.00, 493.88, 587.33, 659.25], // D Dorian warm
  hall:       [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 659.25], // C Major grand
  cosmos:     [329.63, 369.99, 415.30, 493.88, 554.37, 659.25, 739.99], // E Lydian starry
  greenhouse: [293.66, 349.23, 392.00, 440.00, 523.25, 587.33, 698.46], // D Minor botanical
  stairs:     [246.94, 293.66, 329.63, 369.99, 440.00, 493.88, 587.33], // B Aeolian mystery
  kitchen:    [349.23, 392.00, 440.00, 523.25, 587.33, 698.46, 783.99], // F Major playful
  chamber:    [220.00, 233.08, 293.66, 329.63, 349.23, 440.00, 466.16], // A Phrygian serpent
  courtyard:  [293.66, 349.23, 440.00, 466.16, 587.33, 659.25, 880.00]  // D Harmonic dramatic
};

const PATTERN = [0, 2, 4, 3, 6, 4, 2, 5, 0, 3, 5, 4, 6, 5, 3, 1];

const RemakeAudio = {
  enabled: false,
  ctx: null,
  master: null,
  theme: 'hearth',
  bossActive: false,
  inGame: false,
  step: 0,
  timerId: null,

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch (_) {}
      }
      return this.ctx;
    }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.24;
      this.master.connect(this.ctx.destination);
    } catch (_) {
      this.ctx = null;
    }
    return this.ctx;
  },

  setEnabled(flag) {
    this.enabled = !!flag;
    if (this.enabled) {
      this.ensure();
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  },

  setMood(theme, inGame, bossActive) {
    this.theme = theme || 'hearth';
    this.inGame = !!inGame;
    this.bossActive = !!bossActive;
  },

  startMusicLoop() {
    if (this.timerId || typeof setInterval !== 'function') return;
    this.timerId = setInterval(() => this.musicTick(), 240);
  },

  stopMusicLoop() {
    if (this.timerId && typeof clearInterval === 'function') {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  },

  tone(freq, dur = 0.14, type = 'sine', vol = 0.14, delay = 0, slideTo = 0) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freq), t0);
      if (slideTo > 20) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.018, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (_) {}
  },

  musicTick() {
    if (!this.enabled || !this.inGame) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const scale = SCALES[this.theme] || SCALES.hearth;
    const idx = PATTERN[this.step % PATTERN.length];
    const note = scale[idx % scale.length];

    // Celesta / music-box melody
    if (this.step % 2 === 0 || this.bossActive) {
      this.tone(note, 0.22, 'triangle', this.bossActive ? 0.055 : 0.045, 0);
      if (this.step % 4 === 0) {
        this.tone(note * 2, 0.16, 'sine', 0.022, 0.01); // Celesta sparkle harmonic
      }
    }

    // Pizzicato bass on beats 0 & 4
    if (this.step % 4 === 0) {
      const root = scale[(this.step / 4) % 2 === 0 ? 0 : 3] * 0.5;
      this.tone(root, 0.28, 'sine', 0.065, 0);
    }

    // Adaptive Boss Combat Percussion & Tension Pulse!
    if (this.bossActive) {
      if (this.step % 2 === 0) {
        this.tone(110, 0.11, 'triangle', 0.09, 0, 52); // Timpani thump
      } else {
        this.tone(scale[0] * 0.75, 0.09, 'sawtooth', 0.028, 0);
      }
    }
    this.step++;
  },

  play(event) {
    if (!this.enabled || !event) return;
    const type = typeof event === 'string' ? event : event.type;
    switch (type) {
      case 'jump':
        this.tone(290, 0.11, 'sine', 0.11, 0, 520);
        break;
      case 'dash':
        this.tone(540, 0.09, 'triangle', 0.09, 0, 880);
        this.tone(820, 0.07, 'sine', 0.05, 0.03, 420);
        break;
      case 'toss':
        this.tone(330, 0.14, 'triangle', 0.13, 0, 740);
        this.tone(660, 0.14, 'sine', 0.09, 0.05, 990);
        break;
      case 'spring':
        this.tone(240, 0.20, 'sine', 0.15, 0, 780);
        break;
      case 'spell': {
        const h = (event.house || 0) % 4;
        const base = 620 + h * 65;
        this.tone(base, 0.09, 'triangle', 0.085, 0, base * 1.35);
        break;
      }
      case 'surge':
        // Majestic Patronus Tether Surge chord!
        [523.25, 659.25, 783.99, 1046.5, 1174.66].forEach((f, i) => {
          this.tone(f, 0.34, i % 2 ? 'triangle' : 'sine', 0.09, i * 0.025);
        });
        break;
      case 'shield_clink':
        this.tone(1180, 0.07, 'square', 0.045, 0, 920);
        break;
      case 'shield_break':
        this.tone(880, 0.18, 'sawtooth', 0.11, 0, 220);
        this.tone(587.33, 0.28, 'triangle', 0.13, 0.04, 1174.66);
        break;
      case 'brazier_lit':
        this.tone(440, 0.16, 'triangle', 0.11, 0, 660);
        this.tone(880, 0.20, 'sine', 0.08, 0.05);
        break;
      case 'gate_open':
        [392, 493.88, 587.33, 783.99].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.11, i * 0.055));
        break;
      case 'deflect':
        this.tone(740, 0.10, 'sine', 0.11, 0, 1320);
        break;
      case 'bonus_sock':
        this.tone(659.25, 0.12, 'sine', 0.12, 0);
        this.tone(987.77, 0.18, 'triangle', 0.12, 0.07);
        break;
      case 'relic_sock':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.26, 'triangle', 0.13, i * 0.06));
        break;
      case 'checkpoint':
        [440, 554.37, 659.25].forEach((f, i) => this.tone(f, 0.20, 'triangle', 0.11, i * 0.06));
        break;
      case 'boss_intro':
      case 'boss_phase':
        [196, 233.08, 293.66].forEach((f, i) => this.tone(f, 0.35, 'sawtooth', 0.075, i * 0.09));
        break;
      case 'boss_slam':
      case 'boss_pillar_crash':
        this.tone(135, 0.22, 'triangle', 0.16, 0, 44);
        break;
      case 'boss_defeated':
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.13, i * 0.07));
        break;
      case 'hurt':
        this.tone(210, 0.15, 'sawtooth', 0.09, 0, 95);
        break;
      case 'wipe':
        [311.13, 277.18, 220, 164.81].forEach((f, i) => this.tone(f, 0.18, 'sawtooth', 0.08, i * 0.06));
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.tone(f, 0.38, 'triangle', 0.14, i * 0.075));
        break;
    }
  }
};

if (typeof window !== 'undefined') {
  window.RemakeAudio = RemakeAudio;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = RemakeAudio;
}
})();
