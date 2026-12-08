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

const AUDIO_PREFS_KEY = 'hogwarts_boom_audio_v1';

export function loadAudioPrefs() {
  const defaults = { muted: false, bgmVolume: 0.75, sfxVolume: 0.9 };
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      muted: Boolean(parsed?.muted),
      bgmVolume: Number.isFinite(Number(parsed?.bgmVolume)) ? Math.max(0, Math.min(1, Number(parsed.bgmVolume))) : defaults.bgmVolume,
      sfxVolume: Number.isFinite(Number(parsed?.sfxVolume)) ? Math.max(0, Math.min(1, Number(parsed.sfxVolume))) : defaults.sfxVolume
    };
  } catch (_) {
    return defaults;
  }
}

export function saveAudioPrefs(prefs) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify({
      muted: Boolean(prefs.muted),
      bgmVolume: Math.max(0, Math.min(1, Number(prefs.bgmVolume) || 0)),
      sfxVolume: Math.max(0, Math.min(1, Number(prefs.sfxVolume) || 0))
    }));
  } catch (_) {}
}

let sharedUiCtx = null;

/**
 * Singleton WebAudio UI chime for Store & Daily Quests — respects saved Mute & SFX volume with ZERO AudioContext leak!
 */
export function playSharedUiChime(kind = 'success') {
  const prefs = loadAudioPrefs();
  if (prefs.muted || prefs.sfxVolume <= 0.01) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!sharedUiCtx || sharedUiCtx.state === 'closed') sharedUiCtx = new AC();
    if (sharedUiCtx.state === 'suspended') sharedUiCtx.resume().catch(() => {});
    const notes = kind === 'quest' ? [587.33, 739.99, 880, 1174.66] : [523.25, 659.25, 783.99, 1046.5];
    const baseGain = 0.12 * prefs.sfxVolume;
    const now = sharedUiCtx.currentTime;
    notes.forEach((freq, i) => {
      const osc = sharedUiCtx.createOscillator();
      const gain = sharedUiCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.062);
      const t = now + i * 0.062;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.002, baseGain), t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(sharedUiCtx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  } catch (_) {}
}

export class BoomAudio {
  constructor() {
    const prefs = loadAudioPrefs();
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.muted = prefs.muted;
    this.bgmVolume = prefs.bgmVolume;
    this.sfxVolume = prefs.sfxVolume;
    this.musicRunning = false;
    this.suddenDeath = false;
    this.theme = 'village';
    this.timer = null;
    this.step = 0;

    if (typeof document !== 'undefined') {
      this._onVisChange = () => {
        if (!this.ctx) return;
        if (document.hidden) {
          this.stopMusicLoop();
          if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
        } else {
          if (!this.muted && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          this._syncMusicLoopState();
        }
      };
      document.addEventListener('visibilitychange', this._onVisChange);
    }
  }

  _syncGains() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, now, 0.025);
    if (this.bgmGain) this.bgmGain.gain.setTargetAtTime(this.bgmVolume, now, 0.025);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.025);
  }

  unlock() {
    try {
      if (this.ctx) {
        if (!document.hidden && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        this._syncGains();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmVolume;
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.bgmGain.connect(this.master);
      this.sfxGain.connect(this.master);
      this.master.connect(this.ctx.destination);
      this._syncMusicLoopState();
    } catch (_) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    saveAudioPrefs({ muted: this.muted, bgmVolume: this.bgmVolume, sfxVolume: this.sfxVolume });
    this._syncGains();
    this._syncMusicLoopState();
    return this.muted;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    saveAudioPrefs({ muted: this.muted, bgmVolume: this.bgmVolume, sfxVolume: this.sfxVolume });
    this._syncGains();
    this._syncMusicLoopState();
    return this.muted;
  }

  setBgmVolume(v) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(v) || 0));
    saveAudioPrefs({ muted: this.muted, bgmVolume: this.bgmVolume, sfxVolume: this.sfxVolume });
    this._syncGains();
    this._syncMusicLoopState();
    return this.bgmVolume;
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
    saveAudioPrefs({ muted: this.muted, bgmVolume: this.bgmVolume, sfxVolume: this.sfxVolume });
    this._syncGains();
    return this.sfxVolume;
  }

  syncFromStorage() {
    const prefs = loadAudioPrefs();
    this.muted = prefs.muted;
    this.bgmVolume = prefs.bgmVolume;
    this.sfxVolume = prefs.sfxVolume;
    this._syncGains();
    this._syncMusicLoopState();
    return prefs;
  }

  setTheme(theme) {
    if (TRACKS[theme]) {
      if (this.theme !== theme) this.step = 0;
      this.theme = theme;
    }
  }

  setMusicPlaying(on) {
    this.musicRunning = Boolean(on);
    this._syncMusicLoopState();
  }

  stopMusicLoop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  _syncMusicLoopState() {
    const shouldRun = Boolean(
      this.ctx &&
      this.musicRunning &&
      !this.muted &&
      this.bgmVolume > 0.005 &&
      (typeof document === 'undefined' || !document.hidden)
    );
    if (shouldRun) this.startMusicLoop();
    else this.stopMusicLoop();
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

  tone(freq, dur = 0.12, type = 'square', vol = 0.16, slideTo = null, offsetSec = 0, bus = 'sfx') {
    if (!this.ctx || this.muted) return;
    if (bus === 'bgm' && this.bgmVolume <= 0.005) return;
    if (bus !== 'bgm' && this.sfxVolume <= 0.005) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec || 0);
    const safeFreq = Math.max(20, freq);
    const safeVol = Math.max(0.002, vol);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(safeFreq, t0);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    }
    g.gain.setValueAtTime(safeVol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(bus === 'bgm' ? (this.bgmGain || this.master) : (this.sfxGain || this.master));
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.18, vol = 0.2, cutoff = 1100, filterType = 'lowpass', offsetSec = 0, bus = 'sfx') {
    if (!this.ctx || this.muted) return;
    if (bus === 'bgm' && this.bgmVolume <= 0.005) return;
    if (bus !== 'bgm' && this.sfxVolume <= 0.005) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec || 0);
    // Reuse a cached 1-second white-noise AudioBuffer (zero steady-state BGM AudioBuffer allocations!)
    if (!this._noiseBuf || this._noiseBuf.sampleRate !== this.ctx.sampleRate) {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * 1.0));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._noiseBuf = buf;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = dur > 0.95;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.002, vol), t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(bus === 'bgm' ? (this.bgmGain || this.master) : (this.sfxGain || this.master));
    src.start(t0, Math.random() * 0.4, dur + 0.02);
  }

  playMatchEnd(didWin = true) {
    if (!this.ctx || this.muted) return;
    const notes = didWin ? [523, 659, 784, 1046] : [392, 349, 311, 261];
    notes.forEach((f, i) => {
      this.tone(f, 0.2, didWin ? 'square' : 'triangle', 0.2, null, i * 0.105);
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
      case 'powerup':
        this.tone(784, 0.06, 'square', 0.14);
        this.tone(1046, 0.09, 'square', 0.14, null, 0.055);
        break;
      case 'trapped':
        this.tone(440, 0.18, 'sine', 0.22, 220);
        break;
      case 'rescue':
      case 'needle_escape':
        this.tone(659, 0.08, 'square', 0.18);
        this.tone(987, 0.14, 'square', 0.18, null, 0.065);
        break;
      case 'pop_ko':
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

      // === v15.0 New Hogwarts SFX (hardware-timed via ctx.currentTime!) ===
      case 'ult_cast': {
        const chord = [523, 659, 784, 1046, 1318];
        this.noise(0.18, 0.10, 2600, 'bandpass');
        chord.forEach((f, idx) => {
          this.tone(f, 0.18, 'triangle', 0.14, f * 1.12, idx * 0.036);
          this.tone(f * 2, 0.14, 'sine', 0.06, null, idx * 0.036);
        });
        break;
      }
      case 'throw_bomb':
        this.noise(0.14, 0.16, 1500, 'bandpass');
        this.tone(300, 0.10, 'sine', 0.19, 640);
        this.tone(460, 0.09, 'triangle', 0.15, 280, 0.085);
        break;
      case 'shield_block':
        this.tone(1046, 0.16, 'sine', 0.18, 1318);
        this.tone(1568, 0.18, 'triangle', 0.13);
        this.tone(2093, 0.16, 'sine', 0.12, null, 0.04);
        break;
      case 'remote_detonate':
        this.tone(1420, 0.04, 'square', 0.14);
        this.tone(1920, 0.045, 'square', 0.15, null, 0.042);
        this.noise(0.20, 0.22, 1150, 'lowpass', 0.088);
        this.tone(165, 0.18, 'triangle', 0.20, 54, 0.088);
        break;
      case 'stun':
        this.tone(880, 0.07, 'sine', 0.16, 620);
        this.tone(988, 0.07, 'triangle', 0.15, 700, 0.068);
        this.tone(830, 0.08, 'sine', 0.14, 587, 0.136);
        break;
      case 'emote':
        this.tone(380, 0.055, 'sine', 0.13, 720);
        this.tone(1175, 0.10, 'triangle', 0.10, null, 0.046);
        break;
      case 'killstreak': {
        const count = Math.max(2, Number(meta && meta.count) || 2);
        const shift = Math.pow(2, Math.min(count - 2, 5) * 2 / 12);
        const baseNotes = count >= 4 ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
        baseNotes.forEach((f, idx) => {
          const pitch = f * shift;
          this.tone(pitch, idx === baseNotes.length - 1 ? 0.22 : 0.11, 'square', 0.15, null, idx * 0.062);
          this.tone(pitch * 0.5, 0.12, 'triangle', 0.10, null, idx * 0.062);
        });
        break;
      }
      case 'boss_phase2':
        this.noise(0.36, 0.26, 620);
        this.tone(165, 0.34, 'sawtooth', 0.22, 58);
        this.tone(110, 0.38, 'triangle', 0.22, 46);
        this.tone(311, 0.12, 'sawtooth', 0.15, 293, 0.12);
        this.tone(233, 0.24, 'sawtooth', 0.18, 174, 0.25);
        break;
      case 'loot_drop': {
        const glints = [880, 1175, 1397, 1760];
        glints.forEach((f, idx) => {
          this.tone(f, 0.08, idx % 2 === 0 ? 'sine' : 'triangle', 0.11, null, idx * 0.036);
        });
        break;
      }
      case 'monster_ko':
        this.tone(587, 0.07, 'square', 0.15, 880);
        this.tone(1046, 0.10, 'triangle', 0.14, null, 0.05);
        break;
      case 'relic_pickup':
        [784, 988, 1175, 1568].forEach((f, idx) => {
          this.tone(f, 0.10, 'triangle', 0.15, null, idx * 0.045);
        });
        break;
      case 'totem_break':
        this.noise(0.24, 0.22, 650);
        this.tone(220, 0.22, 'sawtooth', 0.18, 90);
        break;
      case 'portal_open':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, idx) => {
          this.tone(f, 0.16, 'sine', 0.16, null, idx * 0.048);
        });
        break;
      case 'adventure_hurt':
        this.noise(0.16, 0.22, 700);
        this.tone(330, 0.18, 'sawtooth', 0.20, 140);
        break;
      case 'wave_spawn':
        this.tone(330, 0.10, 'triangle', 0.16);
        this.tone(440, 0.14, 'triangle', 0.18, null, 0.09);
        break;
      case 'stage_clear':
        [523, 659, 784, 1046, 1318].forEach((f, idx) => {
          this.tone(f, idx === 4 ? 0.30 : 0.14, 'square', 0.18, null, idx * 0.08);
        });
        break;
    }
  }

  startMusicLoop() {
    if (this.timer) return;
    const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

    const tick = () => {
      this.timer = null;
      if (!this.musicRunning || this.muted || this.bgmVolume <= 0.005 || (typeof document !== 'undefined' && document.hidden) || !this.ctx) {
        return;
      }
      if (this.ctx.state === 'running') {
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
          this.tone(midi(leadNote), leadDur, leadWave, leadVol, null, 0, 'bgm');
          if (track.shimmerWave) {
            this.tone(
              midi(leadNote + (track.shimmerOffset ?? 12)),
              leadDur * 0.9,
              track.shimmerWave,
              track.shimmerVol ?? 0.016,
              null,
              0,
              'bgm'
            );
          }
        }
        if (bassNote) {
          this.tone(midi(bassNote), bassDur, bassWave, bassVol, null, 0, 'bgm');
        }

        if (fast) {
          if (i % 4 === 0) this.tone(118, 0.06, 'triangle', 0.068, 46, 0, 'bgm');
          if (i % 4 === 2) this.noise(0.042, 0.040, 2900, 'lowpass', 0, 'bgm');
          else if (i % 2 === 1) this.noise(0.022, 0.020, 4200, 'lowpass', 0, 'bgm');
        } else {
          if (i % 4 === 2) this.noise(0.035, 0.025, 2500, 'lowpass', 0, 'bgm');
          if (track.extraBeat && i % 4 === 0) this.tone(108, 0.05, 'triangle', 0.046, 48, 0, 'bgm');
        }

        this.step++;
      }
      this.timer = setTimeout(tick, this.suddenDeath ? SUDDEN_DEATH_STEP_MS : NORMAL_STEP_MS);
    };

    this.timer = setTimeout(tick, this.suddenDeath ? SUDDEN_DEATH_STEP_MS : NORMAL_STEP_MS);
  }
}
