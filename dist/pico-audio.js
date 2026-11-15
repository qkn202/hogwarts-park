'use strict';

// ============================================================================
// SOCKBOUND PASTEL AUDIO — Toybox Marimba, Kalimba & Monument Celesta Synth
// ============================================================================

(function () {
  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  class PicoAudio {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this.bgmTimer = null;
      this.stepIdx = 0;
    }

    ensureContext() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.ensureContext();
        this.startBgm();
        this.playChord([523.25, 659.25, 783.99], 0.16);
      } else {
        this.stopBgm();
      }
      return this.enabled;
    }

    playNote(freq, dur = 0.14, type = 'sine', gainPeak = 0.08, delay = 0) {
      if (!this.enabled) return;
      this.ensureContext();
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    playChord(freqs, dur = 0.24) {
      freqs.forEach((f, i) => this.playNote(f, dur, 'triangle', 0.06, i * 0.035));
    }

    handleEvents(events) {
      if (!this.enabled || !Array.isArray(events)) return;
      for (const ev of events) {
        if (ev.type === 'jump') {
          const idx = Math.min(PENTATONIC.length - 1, ev.stack || 0);
          this.playNote(PENTATONIC[idx], 0.11, 'triangle', 0.07);
        } else if (ev.type === 'block_slide') {
          this.playNote(220, 0.07, 'sine', 0.05);
        } else if (ev.type === 'bridge_locked' || ev.type === 'switch_latch' || ev.type === 'laser_unlock') {
          this.playChord([587.33, 783.99, 1046.5], 0.22);
        } else if (ev.type === 'orb_boop' || ev.type === 'rope_clear') {
          const n = PENTATONIC[(ev.bounces || ev.clears || 0) % PENTATONIC.length];
          this.playNote(n, 0.15, 'sine', 0.08);
        } else if (ev.type === 'toggle_blocks') {
          this.playNote(ev.parity ? 659.25 : 523.25, 0.09, 'triangle', 0.065);
        } else if (ev.type === 'sock_taken' || ev.type === 'orb_goal' || ev.type === 'key_spawn') {
          this.playChord([523.25, 659.25, 783.99, 1046.5], 0.28);
        } else if (ev.type === 'door_enter') {
          this.playNote(PENTATONIC[Math.min(7, (ev.count || 1) + 2)], 0.14, 'sine', 0.08);
        } else if (ev.type === 'stage_clear' || ev.type === 'game_won') {
          this.playChord([523.25, 659.25, 783.99, 1046.5, 1318.51], 0.36);
        } else if (ev.type === 'wipe' || ev.type === 'rope_trip') {
          this.playNote(293.66, 0.16, 'triangle', 0.06);
          this.playNote(220.0, 0.20, 'triangle', 0.06, 0.07);
        } else if (ev.type === 'whistle') {
          this.playNote(880, 0.08, 'sine', 0.06);
          this.playNote(1174.66, 0.11, 'sine', 0.06, 0.07);
        }
      }
    }

    startBgm() {
      this.stopBgm();
      const pattern = [0, 2, 4, 5, 4, 2, 3, 1];
      this.bgmTimer = setInterval(() => {
        if (!this.enabled || document.hidden) return;
        const note = PENTATONIC[pattern[this.stepIdx % pattern.length]] * 0.5;
        this.playNote(note, 0.28, 'sine', 0.024);
        this.stepIdx++;
      }, 420);
    }

    stopBgm() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }
  }

  window.PicoAudio = new PicoAudio();
})();
