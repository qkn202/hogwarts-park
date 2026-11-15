'use strict';

// ============================================================================
// HOGWARTS SOCIAL DEDUCTION — Procedural WebAudio Celesta & Spell SFX Engine
// ============================================================================

(function () {
  class HogwartsAudio {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this.master = null;
      this.musicTimer = null;
      this.noteStep = 0;
      this.mood = 'roam'; // 'roam' | 'ritual' | 'meeting'
    }

    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.26;
      this.master.connect(this.ctx.destination);
      return true;
    }

    toggle() {
      if (!this.ensure()) return false;
      this.enabled = !this.enabled;
      if (this.enabled) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        this.startMusic();
        this.play('lumos');
      } else {
        this.stopMusic();
      }
      return this.enabled;
    }

    setMood(mood) {
      this.mood = mood || 'roam';
    }

    startMusic() {
      this.stopMusic();
      // Celesta / Hedwig-flavored mysterious E-minor arpeggio
      const roamMelody = [329.63, 392.0, 493.88, 466.16, 493.88, 587.33, 523.25, 440.0, 392.0, 493.88, 466.16, 369.99];
      const ritualMelody = [164.81, 174.61, 164.81, 220.0, 164.81, 155.56];
      this.musicTimer = setInterval(() => {
        if (!this.enabled || !this.ctx || document.hidden) return;
        const t = this.ctx.currentTime;
        if (this.mood === 'ritual') {
          const f = ritualMelody[this.noteStep % ritualMelody.length];
          this.tone(f, t, 0.24, 'sawtooth', 0.08);
        } else if (this.mood === 'roam') {
          const f = roamMelody[this.noteStep % roamMelody.length];
          this.tone(f, t, 0.36, 'sine', 0.065);
          this.tone(f * 2, t + 0.01, 0.22, 'triangle', 0.025);
        }
        this.noteStep++;
      }, 360);
    }

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    tone(freq, start, dur, type = 'sine', peak = 0.12, slideTo = null) {
      if (!this.enabled || !this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }

    play(name) {
      if (!this.enabled || !this.ensure()) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const t = this.ctx.currentTime;
      switch (name) {
        case 'depulso':
          this.tone(740, t, 0.16, 'triangle', 0.16, 260);
          break;
        case 'petrify':
          this.tone(240, t, 0.28, 'sawtooth', 0.2, 85);
          this.tone(180, t + 0.06, 0.32, 'square', 0.12, 65);
          break;
        case 'cauldron_boom':
          this.tone(150, t, 0.48, 'sawtooth', 0.28, 38);
          this.tone(95, t + 0.04, 0.52, 'square', 0.2, 32);
          break;
        case 'floo_puff':
          this.tone(280, t, 0.26, 'sine', 0.15, 620);
          break;
        case 'task_complete':
          this.tone(523.25, t, 0.14, 'triangle', 0.14);
          this.tone(659.25, t + 0.09, 0.16, 'triangle', 0.14);
          this.tone(783.99, t + 0.18, 0.26, 'sine', 0.16);
          break;
        case 'meeting':
          this.tone(440, t, 0.35, 'triangle', 0.22);
          this.tone(554.37, t + 0.14, 0.35, 'triangle', 0.22);
          this.tone(659.25, t + 0.28, 0.55, 'sine', 0.25);
          break;
        case 'vote':
          this.tone(620, t, 0.09, 'sine', 0.12);
          break;
        case 'lumos':
          this.tone(587.33, t, 0.18, 'sine', 0.12, 880);
          break;
        case 'victory':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
            this.tone(f, t + idx * 0.11, 0.32, 'triangle', 0.16);
          });
          break;
        default:
          this.tone(480, t, 0.1, 'sine', 0.08);
      }
    }
  }

  window.HogwartsAudio = new HogwartsAudio();
})();
