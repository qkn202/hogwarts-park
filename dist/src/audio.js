// HOGWARTS BOOM ONLINE v15.0 — WebAudio Procedural 8-Theme Hogwarts BGM, Sudden Death 1.27x & SFX

const NORMAL_STEP_MS = 142;
const SUDDEN_DEATH_STEP_MS = 112; // ~1.27x tempo boost

const TRACKS = {
  // 1. Sunny, bouncy Crazy Arcade Village 10 pop groove (64 steps ~9s loop!)
  village: {
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.042,
    bassVol: 0.062,
    lead: [
      72, 76, 79, 84, 81, 79, 76, 0, 74, 77, 81, 79, 76, 74, 72, 0,
      79, 81, 84, 86, 84, 81, 79, 76, 74, 76, 79, 74, 72, 0, 72, 0,
      76, 79, 84, 84, 81, 79, 76, 72, 74, 77, 81, 81, 79, 76, 74, 0,
      84, 83, 81, 79, 76, 79, 81, 79, 74, 76, 74, 71, 72, 0, 0, 0
    ],
    bass: [
      48, 0, 55, 0, 53, 0, 55, 0, 50, 0, 55, 0, 48, 52, 55, 0,
      48, 0, 55, 0, 53, 0, 57, 0, 50, 0, 55, 0, 48, 0, 55, 0,
      45, 0, 52, 0, 53, 0, 57, 0, 50, 0, 57, 0, 55, 0, 59, 0,
      48, 0, 55, 0, 53, 0, 55, 0, 55, 0, 50, 0, 48, 0, 0, 0
    ]
  },

  // 2. Quirky Diagon Alley upbeat jazz-arcade bounce
  diagon: {
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.042,
    bassVol: 0.062,
    lead: [
      74, 77, 81, 0, 82, 81, 77, 74, 76, 79, 82, 0, 81, 79, 76, 0,
      74, 77, 81, 86, 84, 81, 77, 74, 79, 77, 76, 74, 76, 0, 0, 0,
      81, 84, 86, 0, 84, 81, 79, 77, 76, 79, 81, 0, 79, 77, 74, 0,
      74, 76, 77, 79, 81, 79, 77, 76, 74, 0, 81, 0, 74, 0, 0, 0
    ],
    bass: [
      50, 0, 57, 0, 46, 0, 53, 0, 48, 0, 55, 0, 45, 0, 52, 0,
      50, 0, 57, 0, 46, 0, 53, 0, 48, 0, 55, 0, 45, 52, 57, 0,
      46, 0, 53, 0, 48, 0, 55, 0, 45, 0, 52, 0, 50, 0, 57, 0,
      46, 0, 48, 0, 50, 0, 55, 0, 50, 0, 57, 0, 50, 0, 0, 0
    ]
  },

  // 3. Mysterious Slytherin Potions Dungeon celesta motif (E minor)
  dungeon: {
    leadWave: 'triangle',
    bassWave: 'triangle',
    leadVol: 0.045,
    bassVol: 0.062,
    lead: [
      71, 76, 79, 78, 76, 0, 83, 81, 78, 0, 76, 79, 78, 75, 76, 0,
      71, 76, 79, 78, 76, 0, 83, 86, 85, 83, 79, 83, 81, 0, 0, 0,
      83, 81, 79, 78, 76, 79, 83, 0, 81, 79, 78, 76, 75, 71, 75, 0,
      76, 79, 83, 79, 78, 75, 71, 75, 76, 0, 0, 0, 76, 0, 0, 0
    ],
    bass: [
      40, 0, 47, 0, 52, 0, 47, 0, 42, 0, 47, 0, 47, 0, 40, 0,
      40, 0, 47, 0, 52, 0, 47, 0, 45, 0, 52, 0, 47, 0, 47, 0,
      48, 0, 55, 0, 47, 0, 54, 0, 45, 0, 52, 0, 47, 0, 51, 0,
      40, 0, 47, 0, 47, 0, 51, 0, 40, 0, 47, 0, 40, 0, 0, 0
    ]
  },

  // 4. Heroic Great Hall Basilisk Boss Raid battle anthem!
  greathall: {
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.042,
    bassVol: 0.062,
    lead: [
      69, 69, 72, 76, 74, 72, 71, 0, 69, 69, 76, 79, 81, 79, 76, 0,
      81, 81, 83, 84, 83, 81, 79, 76, 74, 76, 79, 76, 74, 0, 71, 0,
      69, 72, 76, 81, 79, 76, 74, 72, 71, 74, 79, 76, 74, 71, 69, 0,
      76, 79, 81, 84, 83, 81, 79, 76, 81, 0, 81, 0, 81, 0, 0, 0
    ],
    bass: [
      45, 45, 52, 0, 45, 45, 52, 0, 41, 41, 48, 0, 43, 43, 50, 0,
      45, 45, 52, 0, 48, 48, 55, 0, 43, 43, 50, 0, 40, 40, 47, 0,
      45, 45, 52, 0, 41, 41, 48, 0, 43, 43, 50, 0, 40, 40, 47, 0,
      41, 41, 48, 0, 43, 43, 50, 0, 45, 0, 45, 0, 45, 0, 0, 0
    ]
  },

  // 5. Hogsmeade Village — Sparkling snow waltz (celesta / snow-bell triangle + high sine shimmer)
  hogsmeade: {
    leadWave: 'triangle',
    shimmerWave: 'sine',
    shimmerOffset: 12,
    shimmerVol: 0.017,
    bassWave: 'sine',
    leadVol: 0.046,
    bassVol: 0.068,
    lead: [
      79, 0, 83, 86, 0, 83, 84, 0, 81, 83, 0, 79, 78, 81, 86, 0,
      79, 0, 83, 86, 0, 91, 90, 0, 88, 86, 0, 83, 84, 83, 81, 0,
      88, 0, 86, 84, 0, 83, 84, 0, 81, 79, 0, 76, 81, 0, 84, 83,
      86, 0, 83, 84, 0, 81, 79, 81, 83, 78, 0, 81, 79, 0, 0, 0
    ],
    bass: [
      55, 0, 62, 52, 0, 59, 48, 0, 55, 55, 0, 59, 50, 0, 57, 0,
      55, 0, 62, 59, 0, 54, 48, 0, 55, 55, 0, 62, 50, 54, 57, 0,
      52, 0, 59, 48, 0, 55, 45, 0, 52, 52, 0, 59, 50, 0, 57, 0,
      55, 0, 62, 48, 0, 55, 50, 0, 57, 50, 0, 54, 55, 0, 0, 0
    ]
  },

  // 6. Forbidden Forest — Mystical ancient woodland melody (D Dorian / D Harmonic Minor warm tones)
  forest: {
    leadWave: 'triangle',
    shimmerWave: 'sine',
    shimmerOffset: -12,
    shimmerVol: 0.014,
    bassWave: 'sine',
    leadVol: 0.048,
    bassVol: 0.072,
    lead: [
      74, 0, 77, 76, 74, 0, 72, 74, 77, 0, 79, 77, 76, 74, 73, 0,
      74, 0, 77, 81, 79, 0, 77, 76, 77, 79, 81, 77, 76, 0, 0, 0,
      79, 0, 81, 79, 77, 76, 74, 0, 72, 74, 76, 72, 73, 76, 81, 0,
      77, 76, 74, 72, 74, 0, 70, 69, 73, 0, 76, 73, 74, 0, 0, 0
    ],
    bass: [
      50, 0, 0, 57, 48, 0, 0, 55, 46, 0, 0, 53, 45, 0, 52, 0,
      50, 0, 0, 57, 43, 0, 0, 50, 41, 0, 48, 0, 45, 0, 52, 0,
      43, 0, 50, 0, 50, 0, 57, 0, 48, 0, 55, 0, 45, 0, 52, 0,
      50, 0, 57, 0, 46, 0, 53, 0, 45, 0, 52, 0, 50, 0, 0, 0
    ]
  },

  // 7. Quidditch Stadium — Energetic brassy match-day march (square fanfare + rapid driving bass)
  stadium: {
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.042,
    bassVol: 0.068,
    extraBeat: true,
    lead: [
      72, 72, 76, 79, 84, 0, 79, 76, 77, 77, 81, 84, 83, 0, 79, 0,
      84, 84, 83, 81, 79, 76, 79, 84, 86, 84, 83, 81, 79, 0, 79, 0,
      81, 84, 86, 88, 86, 84, 81, 77, 79, 83, 84, 86, 84, 83, 79, 0,
      84, 79, 84, 88, 86, 83, 79, 83, 84, 84, 84, 0, 84, 0, 0, 0
    ],
    bass: [
      48, 0, 55, 48, 48, 0, 55, 52, 53, 0, 60, 53, 55, 0, 59, 55,
      48, 0, 55, 48, 52, 0, 55, 52, 50, 0, 57, 50, 55, 55, 50, 0,
      53, 0, 60, 53, 53, 0, 57, 53, 55, 0, 62, 55, 55, 0, 59, 55,
      48, 0, 55, 48, 55, 0, 50, 55, 48, 55, 48, 0, 48, 0, 0, 0
    ]
  },

  // 8. Triwizard Maze — High-tension dramatic minor labyrinth pursuit
  maze: {
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    leadVol: 0.030,
    bassVol: 0.068,
    extraBeat: true,
    lead: [
      72, 75, 79, 78, 79, 0, 80, 79, 75, 74, 72, 74, 75, 0, 71, 0,
      72, 75, 79, 84, 83, 0, 80, 79, 77, 75, 74, 75, 79, 0, 0, 0,
      84, 83, 80, 79, 77, 79, 80, 77, 79, 78, 79, 83, 84, 0, 83, 0,
      84, 80, 79, 75, 77, 74, 75, 71, 72, 75, 74, 71, 72, 0, 0, 0
    ],
    bass: [
      48, 48, 55, 48, 48, 48, 56, 55, 44, 44, 51, 44, 43, 43, 50, 47,
      48, 48, 55, 48, 47, 47, 55, 47, 41, 41, 48, 41, 43, 43, 50, 0,
      48, 48, 55, 48, 41, 41, 48, 41, 43, 43, 50, 43, 48, 48, 47, 0,
      44, 44, 51, 44, 41, 41, 48, 41, 43, 43, 47, 43, 48, 0, 0, 0
    ]
  }
};

export class BoomAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicRunning = false;
    this.suddenDeath = false;
    this.theme = 'village';
    this.timer = null;
    this.step = 0;
  }

  unlock() {
    try {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.38;
      this.master.connect(this.ctx.destination);
      this.startMusicLoop();
    } catch (_) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.38, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  setTheme(theme) {
    if (TRACKS[theme]) {
      if (this.theme !== theme) this.step = 0;
      this.theme = theme;
    }
  }

  setMusicPlaying(on) {
    this.musicRunning = Boolean(on);
  }

  setSuddenDeath(active) {
    this.suddenDeath = Boolean(active);
  }

  vibrate(pattern) {
    try {
      if (this.muted || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      navigator.vibrate(pattern);
    } catch (_) {}
  }

  tone(freq, dur = 0.12, type = 'square', vol = 0.16, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const safeFreq = Math.max(20, freq);
    const safeVol = Math.max(0.002, vol);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(safeFreq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
    }
    g.gain.setValueAtTime(safeVol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur = 0.18, vol = 0.2, cutoff = 1100, filterType = 'lowpass') {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.002, vol), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now);
  }

  playMatchEnd(didWin = true) {
    if (!this.ctx || this.muted) return;
    const notes = didWin ? [523, 659, 784, 1046] : [392, 349, 311, 261];
    notes.forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.2, didWin ? 'square' : 'triangle', 0.2), i * 105);
    });
  }

  playEvent(kind, meta = null) {
    if (!this.ctx || this.muted) return;
    switch (kind) {
      case 'countdown':
        this.tone(523, 0.12, 'square', 0.18);
        break;
      case 'match_go':
        this.tone(784, 0.25, 'square', 0.22, 1046);
        break;
      case 'place_bomb':
        // Classic soft Boom Online water-balloon "bloop"!
        this.tone(240, 0.09, 'sine', 0.22, 430);
        break;
      case 'kick_bomb':
        this.tone(180, 0.08, 'triangle', 0.2, 340);
        break;
      case 'explode':
        this.noise(0.22, 0.24, 980);
        this.tone(155, 0.20, 'triangle', 0.22, 58);
        break;
      case 'block_drop':
        this.noise(0.14, 0.22, 420);
        this.tone(110, 0.14, 'triangle', 0.22, 48);
        break;
      case 'pickup':
        this.tone(784, 0.06, 'square', 0.14);
        setTimeout(() => this.tone(1046, 0.09, 'square', 0.14), 55);
        break;
      case 'trapped':
        this.tone(440, 0.18, 'sine', 0.22, 220);
        break;
      case 'rescue':
      case 'needle_escape':
        this.tone(659, 0.08, 'square', 0.18);
        setTimeout(() => this.tone(987, 0.14, 'square', 0.18), 65);
        break;
      case 'pop_ko':
        // Crisp Crazy Arcade water bubble POP!
        this.tone(700, 0.07, 'sine', 0.24, 180);
        this.noise(0.14, 0.18, 1700);
        break;
      case 'mount_save':
        this.tone(520, 0.14, 'triangle', 0.2, 260);
        break;
      case 'fire_dart':
        this.tone(1100, 0.09, 'sawtooth', 0.16, 480);
        break;
      case 'magic_pass':
        this.tone(1320, 0.06, 'sine', 0.1, 1760);
        break;
      case 'floo_tp':
        this.tone(360, 0.18, 'triangle', 0.18, 880);
        break;
      case 'boss_attack':
        this.tone(210, 0.18, 'sawtooth', 0.18, 120);
        break;
      case 'boss_hit':
        this.noise(0.24, 0.25, 700);
        this.tone(120, 0.22, 'sawtooth', 0.22, 55);
        break;
      case 'boss_defeated':
        this.noise(0.32, 0.28, 900);
        this.tone(440, 0.26, 'triangle', 0.22, 880);
        break;

      // === v15.0 New Hogwarts SFX ===
      case 'ult_cast': {
        // Shimmering soaring magical chord arpeggio
        const chord = [523, 659, 784, 1046, 1318];
        this.noise(0.18, 0.10, 2600, 'bandpass');
        chord.forEach((f, idx) => {
          setTimeout(() => {
            this.tone(f, 0.18, 'triangle', 0.14, f * 1.12);
            this.tone(f * 2, 0.14, 'sine', 0.06);
          }, idx * 36);
        });
        break;
      }
      case 'throw_bomb':
        // Parabolic air whoosh + bouncy water-bomb bloop
        this.noise(0.14, 0.16, 1500, 'bandpass');
        this.tone(300, 0.10, 'sine', 0.19, 640);
        setTimeout(() => this.tone(460, 0.09, 'triangle', 0.15, 280), 85);
        break;
      case 'shield_block':
        // Crystal barrier resonant chime
        this.tone(1046, 0.16, 'sine', 0.18, 1318);
        this.tone(1568, 0.18, 'triangle', 0.13);
        setTimeout(() => this.tone(2093, 0.16, 'sine', 0.12), 40);
        break;
      case 'remote_detonate':
        // Crisp electronic dual-beep trigger then detonation
        this.tone(1420, 0.04, 'square', 0.14);
        setTimeout(() => this.tone(1920, 0.045, 'square', 0.15), 42);
        setTimeout(() => {
          this.noise(0.20, 0.22, 1150);
          this.tone(165, 0.18, 'triangle', 0.20, 54);
        }, 88);
        break;
      case 'stun':
        // Playful spinning stars warble
        this.tone(880, 0.07, 'sine', 0.16, 620);
        setTimeout(() => this.tone(988, 0.07, 'triangle', 0.15, 700), 68);
        setTimeout(() => this.tone(830, 0.08, 'sine', 0.14, 587), 136);
        break;
      case 'emote':
        // Gentle friendly pop-ding
        this.tone(380, 0.055, 'sine', 0.13, 720);
        setTimeout(() => this.tone(1175, 0.10, 'triangle', 0.10), 46);
        break;
      case 'killstreak': {
        // Ascending fanfare scaling pitch with streak count (Double / Triple / Quadra / Legendary!)
        const count = Math.max(2, Number(meta && meta.count) || 2);
        const shift = Math.pow(2, Math.min(count - 2, 5) * 2 / 12);
        const baseNotes = count >= 4 ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
        baseNotes.forEach((f, idx) => {
          setTimeout(() => {
            const pitch = f * shift;
            this.tone(pitch, idx === baseNotes.length - 1 ? 0.22 : 0.11, 'square', 0.15);
            this.tone(pitch * 0.5, 0.12, 'triangle', 0.10);
          }, idx * 62);
        });
        break;
      }
      case 'boss_phase2':
        // Dramatic enraged boss roar + urgent warning brass
        this.noise(0.36, 0.26, 620);
        this.tone(165, 0.34, 'sawtooth', 0.22, 58);
        this.tone(110, 0.38, 'triangle', 0.22, 46);
        setTimeout(() => this.tone(311, 0.12, 'sawtooth', 0.15, 293), 120);
        setTimeout(() => this.tone(233, 0.24, 'sawtooth', 0.18, 174), 250);
        break;
      case 'loot_drop': {
        // Sparkling cascading treasure chimes
        const glints = [880, 1175, 1397, 1760];
        glints.forEach((f, idx) => {
          setTimeout(() => this.tone(f, 0.08, idx % 2 === 0 ? 'sine' : 'triangle', 0.11), idx * 36);
        });
        break;
      }
      // === Adventure 777-Stage SFX ===
      case 'monster_ko':
        this.tone(587, 0.07, 'square', 0.15, 880);
        setTimeout(() => this.tone(1046, 0.10, 'triangle', 0.14), 50);
        break;
      case 'relic_pickup':
        [784, 988, 1175, 1568].forEach((f, idx) => {
          setTimeout(() => this.tone(f, 0.10, 'triangle', 0.15), idx * 45);
        });
        break;
      case 'totem_break':
        this.noise(0.24, 0.22, 650);
        this.tone(220, 0.22, 'sawtooth', 0.18, 90);
        break;
      case 'portal_open':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, idx) => {
          setTimeout(() => this.tone(f, 0.16, 'sine', 0.16), idx * 48);
        });
        break;
      case 'adventure_hurt':
        this.noise(0.16, 0.22, 700);
        this.tone(330, 0.18, 'sawtooth', 0.20, 140);
        break;
      case 'wave_spawn':
        this.tone(330, 0.10, 'triangle', 0.16);
        setTimeout(() => this.tone(440, 0.14, 'triangle', 0.18), 90);
        break;
      case 'stage_clear':
        [523, 659, 784, 1046, 1318].forEach((f, idx) => {
          setTimeout(() => this.tone(f, idx === 4 ? 0.30 : 0.14, 'square', 0.18), idx * 80);
        });
        break;
    }
  }

  startMusicLoop() {
    if (this.timer) return;
    const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

    const tick = () => {
      if (this.musicRunning && !this.muted && this.ctx && this.ctx.state === 'running') {
        const track = TRACKS[this.theme] || TRACKS.village;
        const i = this.step % track.lead.length;
        const fast = this.suddenDeath;
        const leadNote = track.lead[i];
        const bassNote = track.bass[i];
        const leadDur = fast ? 0.085 : 0.10;
        const bassDur = fast ? 0.10 : 0.12;
        const leadWave = track.leadWave || (this.theme === 'dungeon' ? 'triangle' : 'square');
        const bassWave = track.bassWave || 'triangle';
        const leadVol = track.leadVol ?? 0.042;
        const bassVol = track.bassVol ?? 0.062;

        if (leadNote) {
          this.tone(midi(leadNote), leadDur, leadWave, leadVol);
          if (track.shimmerWave) {
            this.tone(
              midi(leadNote + (track.shimmerOffset ?? 12)),
              leadDur * 0.9,
              track.shimmerWave,
              track.shimmerVol ?? 0.016
            );
          }
        }
        if (bassNote) {
          this.tone(midi(bassNote), bassDur, bassWave, bassVol);
        }

        if (fast) {
          // Sudden Death: punchy kick + crisp snare + rapid hi-hat pulse
          if (i % 4 === 0) this.tone(118, 0.06, 'triangle', 0.068, 46);
          if (i % 4 === 2) this.noise(0.042, 0.040, 2900);
          else if (i % 2 === 1) this.noise(0.022, 0.020, 4200);
        } else {
          if (i % 4 === 2) this.noise(0.035, 0.025, 2500);
          if (track.extraBeat && i % 4 === 0) this.tone(108, 0.05, 'triangle', 0.046, 48);
        }

        this.step++;
      }
      this.timer = setTimeout(tick, this.suddenDeath ? SUDDEN_DEATH_STEP_MS : NORMAL_STEP_MS);
    };

    this.timer = setTimeout(tick, this.suddenDeath ? SUDDEN_DEATH_STEP_MS : NORMAL_STEP_MS);
  }
}
