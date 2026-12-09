// HOGWARTS BOOM ONLINE — Main Loop, Pause, Daily Quests, Cosmetics, 4-Starter Store, PC-Feel Mobile Steering, 8-Theme Audio, WS/SSE & PWA (v17.4)
import { CHAR_BY_ID, ULTIMATE_ARCHETYPES, EMOTE_BY_ID, TILE } from '../shared/catalog.mjs';
import { MAPS } from '../shared/maps.mjs';
import * as Engine from '../shared/boom-engine.mjs';
import {
  createDynamicSwipeController,
  resolveBufferedTurn,
  dirToFlags
} from '../shared/mobile-steer.mjs';
import { BoomRenderer } from './boom-renderer.js';
import { BoomAudio } from './audio.js';
import { BoomNetClient } from './net.js';
import { BoomHUD } from './hud.js';
import {
  getSafeSelectedCharId,
  getEquippedCosmetics,
  getStoreToken,
  waitForStoreSync,
  grantMatchGalleonReward
} from './store-manager.js';
import { recordMatchQuestStats } from './quest-manager.js';
import { ADVENTURE_TOTAL_STAGES } from '../shared/adventure-data.mjs';
import {
  loadAdventureProgress,
  startNewAdventureRun,
  recordAdventureClear,
  advanceRunAfterClear,
  restoreRunLivesForRetry,
  rollBuffChoices
} from './adventure-store.js';
import {
  preloadBootAssets,
  ensureMatchAssets
} from './asset-loader.js';

const AUDIO_THEME_MAP = Object.freeze({
  village: 'village',
  diagon: 'diagon',
  dungeon: 'dungeon',
  greathall: 'greathall',
  hogsmeade: 'hogsmeade',
  forest: 'forest',
  stadium: 'stadium',
  maze: 'maze'
});

const EMOTE_HOTKEYS = Object.freeze({
  F1: 'sos',
  Digit7: 'sos',
  F2: 'haha',
  Digit8: 'haha',
  F3: 'warn',
  Digit9: 'warn',
  F4: 'gg',
  Digit0: 'gg'
});

function resolveAudioTheme(theme) {
  return AUDIO_THEME_MAP[theme] || 'village';
}

const canvas = document.getElementById('boom-canvas');
const renderer = new BoomRenderer(canvas);
const audio = new BoomAudio();
const net = new BoomNetClient();

const FTUE_STORAGE_KEY = 'hogwarts_boom_ftue_v1';
function loadFtueFlags() {
  try {
    const raw = window.localStorage?.getItem(FTUE_STORAGE_KEY);
    if (!raw) return { mobileHintDismissed: false, desktopHintDismissed: false };
    const parsed = JSON.parse(raw);
    return {
      mobileHintDismissed: Boolean(parsed?.mobileHintDismissed),
      desktopHintDismissed: Boolean(parsed?.desktopHintDismissed)
    };
  } catch (_) {
    return { mobileHintDismissed: false, desktopHintDismissed: false };
  }
}
function saveFtueFlags(flags) {
  try {
    window.localStorage?.setItem(FTUE_STORAGE_KEY, JSON.stringify(flags));
  } catch (_) {}
}
const ftueFlags = loadFtueFlags();

const state = {
  isOnline: false,
  paused: false,
  rafId: 0,
  localRoom: null,
  onlineSnap: null,
  lastSnap: null,
  myId: 'player_1',
  spectateId: null,
  lastStatus: 'lobby',
  suddenDeathActive: false,
  lastMinimapAt: 0,
  accumulator: 0,
  fps: 60,
  fpsFrames: 0,
  fpsTimer: 0,
  rematchPending: false,
  mobileZoomMode: 'zoom',
  isMobileLayout: false,
  canvasCssW: 0,
  canvasCssH: 0,
  pendingTrigger: {
    bombUntil: 0,
    needleUntil: 0,
    dartUntil: 0,
    ultimateUntil: 0,
    remoteUntil: 0,
    throwUntil: 0
  },
  matchTelemetry: {
    bombsPlaced: 0,
    ultsCast: 0,
    rescues: 0,
    bossHits: 0
  }
};

function resetMatchTelemetry() {
  state.matchTelemetry.bombsPlaced = 0;
  state.matchTelemetry.ultsCast = 0;
  state.matchTelemetry.rescues = 0;
  state.matchTelemetry.bossHits = 0;
}

function syncRendererCosmetics() {
  renderer.setPlayerCosmetics?.(getEquippedCosmetics());
}
syncRendererCosmetics();

function canPauseCurrentMatch() {
  return Boolean(
    !state.isOnline &&
    state.localRoom &&
    (state.localRoom.status === 'playing' || state.localRoom.status === 'countdown') &&
    hud?.el?.gameView &&
    !hud.el.gameView.hidden
  );
}

function requestMatchAssetsForSnap(snap, map) {
  const charIds = Array.from(new Set((snap?.players || []).map((p) => p.charId).filter(Boolean)));
  const bossId = snap?.boss?.bossId || snap?.bossId || null;
  const mapTheme = map?.theme || 'village';
  ensureMatchAssets({ charIds, mapTheme, bossId })
    .then((changed) => {
      if (changed) {
        renderer.floorCache?.clear?.();
        renderer.skinnedBombCache?.clear?.();
        hud.refreshAssets();
      }
    })
    .catch(() => {});
}

function startGameLoop() {
  if (state.rafId) return;
  lastTime = performance.now();
  state.rafId = requestAnimationFrame(loop);
}

function stopGameLoop() {
  if (!state.rafId) return;
  cancelAnimationFrame(state.rafId);
  state.rafId = 0;
}

function setPaused(paused, { showDialog = true } = {}) {
  const wantPause = Boolean(paused);
  if (wantPause) {
    if (!canPauseCurrentMatch()) {
      if (showDialog && state.isOnline && !hud.el.gameView.hidden) {
        clearAllInputs();
        net.sendInput(buildInput(performance.now()));
        hud.openPauseDialog?.(audio, { isOnline: true });
      }
      return;
    }
    state.paused = true;
    clearAllInputs();
    audio.setMusicPlaying(false);
    syncSuddenDeathAudio(null);
    stopGameLoop();
    if (showDialog) hud.openPauseDialog?.(audio, { isOnline: false });
    return;
  }
  state.paused = false;
  hud.closePauseDialog?.();
  lastTime = performance.now();
  state.accumulator = 0;
  if (
    !state.isOnline &&
    state.localRoom &&
    (state.localRoom.status === 'playing' || state.localRoom.status === 'countdown') &&
    !hud.el.gameView.hidden
  ) {
    audio.setMusicPlaying(true);
    startGameLoop();
  }
}

function computeRoyaleRank(snap, myId) {
  if (typeof hud.computePlayerRank === 'function') {
    return hud.computePlayerRank(snap, myId);
  }
  const players = snap?.players || [];
  if (!players.length) return null;
  const me = players.find((p) => p.id === myId);
  if (!me) return null;
  if (snap.winnerTeam !== null && snap.winnerTeam === me.team) return 1;
  const aliveCount = players.filter((p) => (p.status || p.state) !== 'dead').length;
  return Math.max(2, aliveCount + 1);
}

const keys = new Set();
const touch = {
  up: false,
  down: false,
  left: false,
  right: false,
  bomb: false,
  needle: false,
  dart: false,
  ultimate: false,
  remote: false,
  throwBomb: false
};

let clearTouchNavigation = null;
const touchActionResetters = [];

function clearAllInputs() {
  keys.clear();
  touch.up = false;
  touch.down = false;
  touch.left = false;
  touch.right = false;
  touch.bomb = false;
  touch.needle = false;
  touch.dart = false;
  touch.ultimate = false;
  touch.remote = false;
  touch.throwBomb = false;
  state.pendingTrigger.bombUntil = 0;
  state.pendingTrigger.needleUntil = 0;
  state.pendingTrigger.dartUntil = 0;
  state.pendingTrigger.ultimateUntil = 0;
  state.pendingTrigger.remoteUntil = 0;
  state.pendingTrigger.throwUntil = 0;
  for (const entry of touchActionResetters) entry.reset();
  clearTouchNavigation?.();
}

function syncSuddenDeathAudio(snap) {
  const active = Boolean(
    snap &&
    (snap.status === 'playing' || snap.status === 'countdown') &&
    (snap.suddenDeath || (snap.fallingBlocks && snap.fallingBlocks.length > 0))
  );
  if (active !== state.suddenDeathActive) {
    state.suddenDeathActive = active;
    audio.setSuddenDeath(active);
  }
}

function buildInput(now = performance.now()) {
  return {
    up: keys.has('ArrowUp') || keys.has('KeyW') || touch.up,
    down: keys.has('ArrowDown') || keys.has('KeyS') || touch.down,
    left: keys.has('ArrowLeft') || keys.has('KeyA') || touch.left,
    right: keys.has('ArrowRight') || keys.has('KeyD') || touch.right,
    bomb: keys.has('Space') || keys.has('KeyJ') || touch.bomb || now < state.pendingTrigger.bombUntil,
    needle: keys.has('KeyE') || keys.has('Digit1') || touch.needle || now < state.pendingTrigger.needleUntil,
    dart: keys.has('KeyQ') || keys.has('Digit2') || touch.dart || now < state.pendingTrigger.dartUntil,
    ultimate: keys.has('KeyR') || touch.ultimate || now < state.pendingTrigger.ultimateUntil,
    remote: keys.has('KeyX') || touch.remote || now < state.pendingTrigger.remoteUntil,
    throwBomb: keys.has('KeyF') || touch.throwBomb || now < state.pendingTrigger.throwUntil
  };
}

function triggerLocalOrOnlineEmote(emoteId) {
  if (!emoteId || !Object.hasOwn(EMOTE_BY_ID, emoteId)) return;
  const snap = state.isOnline ? state.onlineSnap : state.lastSnap;
  if (!snap || (snap.status !== 'playing' && snap.status !== 'countdown')) return;
  audio.unlock();
  hud.emoteCooldownUntil = performance.now() + 1200;
  if (state.isOnline && net.session) {
    net.sendEmote(emoteId).catch(() => {});
  } else if (state.localRoom) {
    Engine.triggerEmote(state.localRoom, state.myId, emoteId);
  }
}

function resetSpectate() {
  state.spectateId = null;
  state.lastMinimapAt = 0;
  renderer.setSpectateTarget?.(null);
}

function getPlayerState(p) {
  return p?.status || p?.state || 'alive';
}

function syncSpectateTarget(snap) {
  if (!snap || (!snap.isMega && (snap.players?.length || 0) <= 4)) return;
  const players = snap.players || [];
  const me = players.find((p) => p.id === state.myId);
  if (!me || getPlayerState(me) !== 'dead') {
    if (state.spectateId !== null) {
      state.spectateId = null;
      renderer.setSpectateTarget?.(null);
    }
    return;
  }

  const cur = state.spectateId ? players.find((p) => p.id === state.spectateId) : null;
  if (cur && getPlayerState(cur) !== 'dead') return;

  const living = players.filter((p) => p.id !== state.myId && getPlayerState(p) !== 'dead');
  if (!living.length) {
    state.spectateId = null;
    renderer.setSpectateTarget?.(null);
    return;
  }
  // Prefer living teammate in 10v10 team mode, otherwise highest-kill living contender
  const ally = snap.mode === 'team' ? living.find((p) => p.team === me.team) : null;
  const next = ally || [...living].sort((a, b) => (b.kills || 0) - (a.kills || 0))[0];
  state.spectateId = next.id;
  renderer.setSpectateTarget?.(next.id);
}

function cycleSpectateTarget() {
  const snap = state.isOnline ? state.onlineSnap : state.lastSnap;
  if (!snap || snap.status === 'lobby' || snap.status === 'finished') return;
  if (!snap.isMega && (snap.players?.length || 0) <= 4) return;
  const players = snap.players || [];
  const me = players.find((p) => p.id === state.myId);
  if (!me || getPlayerState(me) !== 'dead') return;
  const living = players.filter((p) => p.id !== state.myId && getPlayerState(p) !== 'dead');
  if (!living.length) return;
  const curIdx = living.findIndex((p) => p.id === state.spectateId);
  const next = living[(curIdx + 1) % living.length];
  state.spectateId = next.id;
  renderer.setSpectateTarget?.(next.id);
  state.lastMinimapAt = 0;
  hud.showBanner(`👁 ĐANG XEM: ${String(next.name || '').toUpperCase()}`, 1.25);
}

function renderVisibleMinimaps(snap, now) {
  if (!snap || (!snap.isMega && (snap.players?.length || 0) <= 4)) return;
  if (typeof renderer.renderMinimap !== 'function') return;
  if (state.lastMinimapAt > 0 && now - state.lastMinimapAt < 50) return;

  // Avoid forced synchronous layout reads (`offsetWidth`) inside 60Hz loop by using tracked HUD visibility flags!
  let drew = false;
  const hudMini = hud.el.hudMinimap;
  const hudMiniActive = hudMini && !hud.el.hudRoyalePanel?.hidden && (!hud.isNarrowViewport() || hud.el.sideHud?.classList.contains('drawer-open'));
  if (hudMiniActive) {
    renderer.renderMinimap(hudMini, snap, state.myId);
    drew = true;
  }
  const cornerMini = hud.el.cornerMinimap;
  if (cornerMini && !cornerMini.hidden && !hud.el.gameView?.hidden) {
    renderer.renderMinimap(cornerMini, snap, state.myId);
    drew = true;
  }
  if (drew) state.lastMinimapAt = now;
}

function formatKillstreakBanner(count) {
  if (count >= 5) return '👑 HUYỀN THOẠI HOGWARTS!';
  if (count === 4) return '💥 QUADRA KO!';
  if (count === 3) return '⚡ TRIPLE KO!';
  return '🔥 DOUBLE KO!';
}

function processEvents(events = [], myId, map = null, snap = null) {
  if (!events.length) return;
  renderer.handleEvents(events, map);
  const isMega = Boolean(snap?.isMega || map?.isMega || (snap?.players?.length || 0) > 4);
  const playedAudio = new Set();
  let hapticPattern = null;
  const hasStreakForMe = events.some((e) => e.kind === 'killstreak' && (e.id === myId || !isMega));

  for (const ev of events) {
    // Live Daily Quest telemetry counters (only count local player's actions)
    if (ev.kind === 'place_bomb' && ev.id === myId) {
      state.matchTelemetry.bombsPlaced += 1;
    } else if (ev.kind === 'ult_cast' && ev.id === myId) {
      state.matchTelemetry.ultsCast += 1;
    } else if ((ev.kind === 'needle_escape' || ev.kind === 'shield_block') && ev.id === myId) {
      state.matchTelemetry.rescues += 1;
    } else if (ev.kind === 'boss_hit' && ev.ownerId === myId) {
      state.matchTelemetry.bossHits += 1;
    }

    const soundKind = ev.kind === 'barrel_boom'
      ? 'explode'
      : ev.kind === 'bumper_bounce'
        ? 'kick_bomb'
        : ev.kind === 'wall_crack'
          ? 'block_drop'
          : ev.kind;
    if (!playedAudio.has(soundKind)) {
      playedAudio.add(soundKind);
      audio.playEvent(soundKind, ev);
    }

    // Mobile Haptics priority selection (at most one vibrate call per tick)
    if (ev.kind === 'boss_phase2') {
      hapticPattern = [50, 35, 70];
    } else if (ev.kind === 'pop_ko' && (ev.killerId === myId || ev.victimId === myId)) {
      if (!hapticPattern) hapticPattern = [30, 25, 45];
    } else if (ev.kind === 'ult_cast' && ev.id === myId) {
      if (!hapticPattern) hapticPattern = [24, 20, 36];
    } else if (ev.kind === 'shield_block' && ev.id === myId) {
      if (!hapticPattern) hapticPattern = [18, 16, 28];
    } else if (ev.kind === 'boss_hit') {
      if (!hapticPattern) hapticPattern = 28;
    } else if (ev.kind === 'explode' || ev.kind === 'barrel_boom' || ev.kind === 'remote_detonate') {
      if (!hapticPattern) hapticPattern = 18;
    }

    if (ev.kind === 'countdown') {
      hud.showBanner(`${ev.value}`, 0.9);
    } else if (ev.kind === 'match_go') {
      hud.showBanner('BẮT ĐẦU!', 1.15);
    } else if (ev.kind === 'trapped' && ev.adventureNeedleHint && ev.id === myId) {
      hud.showBanner('DÍNH BÓNG! BẤM [E] DÙNG KIM ĐỂ KHÔNG MẤT TIM!', 2.0);
    } else if (ev.kind === 'trapped' && ev.id === myId) {
      hud.showBanner('DÍNH BÓNG NƯỚC! BẤM [E] HOẶC ĐỢI CỨU!', 2.2);
    } else if (ev.kind === 'rescue') {
      if (!isMega || ev.savedId === myId) {
        hud.showBanner(`ĐÃ CỨU ${String(ev.savedName || '').toUpperCase()}!`, 1.5);
      }
    } else if (ev.kind === 'needle_escape' && ev.id === myId) {
      hud.showBanner('KIM CHÍCH THOÁT HIỂM!', 1.4);
    } else if (ev.kind === 'shield_block' && ev.id === myId) {
      hud.showBanner('🛡️ KHIÊN PHÉP ĐÃ CHẮN ĐÒN!', 1.35);
    } else if (ev.kind === 'ult_cast') {
      const caster = (snap?.players || []).find((p) => p.id === ev.id);
      const ultDef = caster ? CHAR_BY_ID[caster.charId]?.ultimate : null;
      const fallbackUlt = ULTIMATE_ARCHETYPES[ev.ultId];
      if (ev.id === myId) {
        const ultTitle = ultDef?.name || fallbackUlt?.name || 'TUYỆT CHIÊU';
        hud.showBanner(`⚡ ${ultTitle.toUpperCase()}!`, 1.35);
      } else if (!isMega && caster) {
        const ultShort = ultDef?.shortName || fallbackUlt?.name || 'CHIÊU';
        hud.showBanner(`⚡ ${String(caster.name || '').toUpperCase()}: ${ultShort.toUpperCase()}!`, 1.15);
      }
    } else if (ev.kind === 'pop_ko') {
      if (ev.victimId === myId && isMega) {
        hud.showBanner('BẠN ĐÃ BỊ HẠ! NHẤN [V] ĐỂ XEM TRẬN!', 2.2);
      } else if (!hasStreakForMe) {
        if (!isMega) {
          hud.showBanner(`BỤP KO! ${String(ev.victimName || '').toUpperCase()}!`, 1.5);
        } else if (ev.killerId === myId) {
          hud.showBanner(`BỤP KO! ${String(ev.victimName || '').toUpperCase()}!`, 1.4);
        }
      }
    } else if (ev.kind === 'killstreak') {
      if (!isMega || ev.id === myId || (ev.count || 0) >= 3) {
        const streakMsg = formatKillstreakBanner(ev.count || 2);
        const prefix = ev.id !== myId && ev.name ? `${String(ev.name).toUpperCase()} · ` : '';
        hud.showBanner(`${prefix}${streakMsg}`, 1.9, { streak: true });
      }
    } else if (ev.kind === 'boss_phase2') {
      hud.showBanner(`🔥 ${String(ev.name || 'TRÙM HOGWARTS').toUpperCase()} NỔI GIẬN — PHA 2!`, 2.2, { streak: true });
    } else if (ev.kind === 'boss_defeated') {
      hud.showBanner(`🏆 ${String(ev.name || 'TRÙM HOGWARTS').toUpperCase()} ĐÃ BỊ HẠ GỤC!`, 2.2, { streak: true });
    } else if (ev.kind === 'portal_open') {
      hud.showBanner('🌀 CỔNG KHÓA CẢNG ĐÃ MỞ! BƯỚC VÀO ĐỂ QUA MÀN!', 2.4, { streak: true });
    } else if (ev.kind === 'wave_spawn' && ev.wave) {
      hud.showBanner(`🛡️ ĐỢT QUÁI ${ev.wave} / ${ev.total} XUẤT HIỆN!`, 1.8);
    } else if (ev.kind === 'adventure_hurt' && (ev.lives || 0) > 0) {
      hud.showBanner(`💔 MẤT 1 TIM! CÒN ${ev.lives} TIM`, 1.4);
    }
  }

  if (hapticPattern !== null) {
    audio.vibrate(hapticPattern);
  }
}

const hud = new BoomHUD(renderer.atlas, {
  onStorePurchase: () => {
    audio.unlock();
    audio.playEvent('pickup');
    audio.vibrate(14);
  },
  onSelectChar: (charId, name, team) => {
    audio.unlock();
    const safeCharId = getSafeSelectedCharId(charId);
    const cos = getEquippedCosmetics();
    if (state.isOnline && net.session) {
      net.selectChar(safeCharId, name, team, {
        balloonId: cos.balloonId,
        trailId: cos.trailId,
        storeToken: getStoreToken()
      }).catch((err) => {
        if (err?.message) hud.setOnlineMessage(err.message, true);
      });
    }
  },
  onSelectMap: (mapIndex, extraSettings = null) => {
    if (state.isOnline && net.session) {
      const payload = extraSettings ? { ...extraSettings, mapIndex } : { mapIndex };
      net.updateSettings(payload).catch((err) => {
        hud.setOnlineMessage(err.message || 'Không thể đổi bản đồ.', true);
        if (state.onlineSnap) hud.renderOnlineLobby(state.onlineSnap, state.myId);
      });
    }
  },
  onOnlineSettings: (settings) => {
    if (state.isOnline && net.session) {
      net.updateSettings(settings).catch((err) => {
        hud.setOnlineMessage(err.message || 'Không thể đổi cài đặt phòng.', true);
        if (state.onlineSnap) hud.renderOnlineLobby(state.onlineSnap, state.myId);
      });
    }
  },
  onStartAdventure: ({ stage, charId, name, resumeRun = false, freshRun = false }) => {
    const safeCharId = getSafeSelectedCharId(charId);
    audio.unlock();
    net.leaveRoom();
    hud.updateNetStatus(null);
    hud.closeAdventureDialogs();
    state.isOnline = false;
    state.paused = false;
    hud.closePauseDialog?.();
    state.onlineSnap = null;
    state.myId = 'player_1';
    resetSpectate();
    renderer.resetInterpolation?.();
    renderer.resetMatchFX?.();
    syncSuddenDeathAudio(null);

    let prog = loadAdventureProgress();
    let activeRun = prog.activeRun;
    if (freshRun || !resumeRun || !activeRun || activeRun.currentStage !== stage || activeRun.charId !== safeCharId) {
      if (!resumeRun && activeRun && activeRun.currentStage === stage && activeRun.charId === safeCharId && !freshRun) {
        // Keep active run if launching its exact current stage
      } else {
        prog = startNewAdventureRun(safeCharId, stage);
        activeRun = prog.activeRun;
      }
    }

    const cos = getEquippedCosmetics();
    const room = Engine.createBoomRoom({
      mode: 'adventure',
      adventureStage: stage,
      adventureRun: activeRun,
      online: false,
      seed: ((stage * 2654435761) ^ 0x517cc1b7) >>> 0
    });
    Engine.addLobbyPlayer(room, {
      id: state.myId,
      name,
      charId: safeCharId,
      balloonId: cos.balloonId,
      trailId: cos.trailId
    });
    Engine.startMatch(room, { mode: 'adventure', adventureStage: stage, adventureRun: activeRun });
    state.localRoom = room;
    state.lastStatus = room.status;
    resetMatchTelemetry();
    syncRendererCosmetics();
    const map = MAPS[room.mapIndex] || MAPS[0];
    clearTouchNavigation();
    hud.setScreen('game');
    syncMobileViewport();
    maybeShowMatchHints();
    audio.setTheme(resolveAudioTheme(map.theme));
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(room, true);
    state.lastSnap = snap;
    requestMatchAssetsForSnap(snap, map);
    startGameLoop();
    processEvents(snap.events, state.myId, map, snap);
    hud.showBanner(`🗺️ TẦNG #${stage}: ${room.adventure?.title || ''}`, 2.1);
  },
  onAdventureChooseBuff: (buffId) => {
    if (!state.localRoom || state.localRoom.mode !== 'adventure') return;
    const adv = state.localRoom.adventure;
    const livePlayer = state.localRoom.players[0];
    if (!adv || !livePlayer) return;
    const nextStage = Math.min(ADVENTURE_TOTAL_STAGES, adv.stage + 1);
    const prog = advanceRunAfterClear(nextStage, buffId, livePlayer, adv.lives, adv.maxLives, adv.score);
    const run = prog.activeRun;
    hud.adventureStage = nextStage;

    audio.unlock();
    state.paused = false;
    hud.closePauseDialog?.();
    resetSpectate();
    clearTouchNavigation?.();
    renderer.resetInterpolation?.();
    renderer.resetMatchFX?.();
    syncSuddenDeathAudio(null);
    const cos = getEquippedCosmetics();
    const room = Engine.createBoomRoom({
      mode: 'adventure',
      adventureStage: nextStage,
      adventureRun: run,
      online: false,
      seed: ((nextStage * 2654435761) ^ 0x517cc1b7) >>> 0
    });
    Engine.addLobbyPlayer(room, {
      id: state.myId,
      name: livePlayer.name,
      charId: livePlayer.charId,
      balloonId: cos.balloonId,
      trailId: cos.trailId
    });
    Engine.startMatch(room, { mode: 'adventure', adventureStage: nextStage, adventureRun: run });
    state.localRoom = room;
    state.lastStatus = room.status;
    resetMatchTelemetry();
    syncRendererCosmetics();
    hud.resetMatchState();
    const map = MAPS[room.mapIndex] || MAPS[0];
    audio.setTheme(resolveAudioTheme(map.theme));
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(room, true);
    state.lastSnap = snap;
    requestMatchAssetsForSnap(snap, map);
    startGameLoop();
    processEvents(snap.events, state.myId, map, snap);
    hud.showBanner(`🗺️ TẦNG #${nextStage}: ${room.adventure?.title || ''}`, 2.1);
  },
  onAdventureRetryStage: () => {
    if (!state.localRoom || state.localRoom.mode !== 'adventure') return;
    const curStage = state.localRoom.adventureStage || 1;
    const livePlayer = state.localRoom.players[0];
    const prog = restoreRunLivesForRetry(curStage);
    const run = prog.activeRun;
    audio.unlock();
    state.paused = false;
    hud.closePauseDialog?.();
    resetSpectate();
    clearTouchNavigation?.();
    renderer.resetInterpolation?.();
    renderer.resetMatchFX?.();
    syncSuddenDeathAudio(null);
    const cos = getEquippedCosmetics();
    state.localRoom.lobbyPlayers = state.localRoom.lobbyPlayers.filter((p) => !p.isBot);
    for (const lp of state.localRoom.lobbyPlayers) {
      if (lp.id === state.myId) {
        lp.balloonId = cos.balloonId;
        lp.trailId = cos.trailId;
      }
    }
    Engine.startMatch(state.localRoom, { mode: 'adventure', adventureStage: curStage, adventureRun: run });
    state.lastStatus = state.localRoom.status;
    resetMatchTelemetry();
    syncRendererCosmetics();
    hud.resetMatchState();
    hud.closeEndModal?.();
    const map = MAPS[state.localRoom.mapIndex] || MAPS[0];
    audio.setTheme(resolveAudioTheme(map.theme));
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(state.localRoom, true);
    state.lastSnap = snap;
    requestMatchAssetsForSnap(snap, map);
    startGameLoop();
    processEvents(snap.events, state.myId, map, snap);
    if (livePlayer) hud.showBanner(`↻ THỬ LẠI TẦNG #${curStage}!`, 1.6);
  },
  onStartOffline: ({ mode, mapIndex, bossId, charId, name }) => {
    const safeCharId = getSafeSelectedCharId(charId);
    audio.unlock();
    net.leaveRoom();
    hud.updateNetStatus(null);
    state.isOnline = false;
    state.paused = false;
    hud.closePauseDialog?.();
    state.onlineSnap = null;
    state.myId = 'player_1';
    resetSpectate();
    renderer.resetInterpolation?.();
    renderer.resetMatchFX?.();
    syncSuddenDeathAudio(null);

    const cos = getEquippedCosmetics();
    const room = Engine.createBoomRoom({ mode, mapIndex, bossId, online: false, seed: (Date.now() & 0xffffff) });
    Engine.addLobbyPlayer(room, {
      id: state.myId,
      name,
      charId: safeCharId,
      balloonId: cos.balloonId,
      trailId: cos.trailId
    });
    Engine.startMatch(room, { mode, mapIndex, bossId });
    state.localRoom = room;
    state.lastStatus = room.status;
    resetMatchTelemetry();
    syncRendererCosmetics();
    const map = MAPS[room.mapIndex] || MAPS[0];
    clearTouchNavigation();
    hud.setScreen('game');
    syncMobileViewport();
    maybeShowMatchHints();
    audio.setTheme(resolveAudioTheme(map.theme));
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(room, true);
    state.lastSnap = snap;
    requestMatchAssetsForSnap(snap, map);
    startGameLoop();
    processEvents(snap.events, state.myId, map, snap);
  },
  onRefreshRooms: async (opts = {}) => {
    const silent = Boolean(opts && opts.silent);
    const ok = await net.checkServer();
    if (!ok) {
      hud.setStaticHostDetected?.(true);
      if (!silent) {
        hud.setOnlineMessage('Chưa có máy chủ Online — điền firebaseConfig trong boom/src/firebase-config.js (hoặc tiêm window.HOGWARTS_BOOM_FIREBASE_CONFIG) để chơi nhiều người khác mạng!', true);
      }
      hud.renderOpenRooms([]);
      return;
    }
    hud.setStaticHostDetected?.(false);
    if (!silent) {
      const backendName = net.getBackendLabel?.() || 'Boom Online';
      hud.setOnlineMessage(`Đã kết nối ${backendName}! Tạo phòng mới hoặc nhập mã 6 ký tự để chơi nhiều người khác mạng.`, false);
    }
    try {
      hud.renderOpenRooms(await net.listRooms());
    } catch (err) {
      if (!silent) hud.setOnlineMessage(err.message, true);
    }
  },
  onCreateRoom: async ({ name, charId, mode, mapIndex, bossId }) => {
    const safeCharId = getSafeSelectedCharId(charId);
    const cos = getEquippedCosmetics();
    audio.unlock();
    try {
      await waitForStoreSync(1500);
      const res = await net.createRoom({
        name,
        charId: safeCharId,
        balloonId: cos.balloonId,
        trailId: cos.trailId,
        storeToken: getStoreToken(),
        mode,
        mapIndex,
        bossId,
        fillBots: false
      });
      state.isOnline = true;
      state.localRoom = null;
      state.myId = res.id;
      state.onlineSnap = res.snapshot;
      hud.setOnlineMessage(`Đã tạo phòng #${res.code}! Gửi mã cho bạn bè cùng chiến.`, false);
      hud.renderOnlineLobby(res.snapshot, state.myId);
    } catch (err) {
      hud.setOnlineMessage(err.message, true);
    }
  },
  onJoinRoom: async ({ code, name, charId }) => {
    const safeCharId = getSafeSelectedCharId(charId);
    const cos = getEquippedCosmetics();
    audio.unlock();
    try {
      await waitForStoreSync(1500);
      const res = await net.joinRoom({
        code,
        name,
        charId: safeCharId,
        balloonId: cos.balloonId,
        trailId: cos.trailId,
        storeToken: getStoreToken()
      });
      state.isOnline = true;
      state.localRoom = null;
      state.myId = res.id;
      state.onlineSnap = res.snapshot;
      hud.setOnlineMessage(`Đã vào phòng #${res.code}!`, false);
      hud.renderOnlineLobby(res.snapshot, state.myId);
    } catch (err) {
      hud.setOnlineMessage(err.message, true);
    }
  },
  onStartOnline: async () => {
    audio.unlock();
    try {
      const res = await net.startMatch();
      if (res && res.snapshot) net.onSnapshot(res.snapshot);
    } catch (err) {
      hud.setOnlineMessage(err.message, true);
    }
  },
  onLeaveOnline: async () => {
    await net.leaveRoom();
    hud.updateNetStatus(null);
    state.isOnline = false;
    state.onlineSnap = null;
    state.lastSnap = null;
    state.lastStatus = 'lobby';
    syncSuddenDeathAudio(null);
    hud.renderOnlineLobby(null, state.myId);
    hud.setOnlineMessage('Đã rời phòng.', false);
    try {
      hud.renderOpenRooms(await net.listRooms());
    } catch (_) {}
  },
  onToggleCrt: () => hud.updateCrtLabel(renderer.toggleMode()),
  onToggleMute: () => {
    audio.unlock();
    const muted = audio.toggleMute();
    hud.updateMuteLabel(muted);
    hud.syncAudioControls?.(audio);
  },
  onSetBgmVolume: (val) => {
    audio.unlock();
    audio.setBgmVolume(val);
    hud.updateMuteLabel(audio.muted);
    hud.syncAudioControls?.(audio);
  },
  onSetSfxVolume: (val) => {
    audio.unlock();
    audio.setSfxVolume(val);
    hud.updateMuteLabel(audio.muted);
    hud.syncAudioControls?.(audio);
  },
  onTogglePause: () => {
    audio.unlock();
    if (hud.el.pauseDialog?.open || state.paused) {
      setPaused(false);
    } else {
      setPaused(true, { showDialog: true });
    }
  },
  onResumePause: () => setPaused(false),
  onTriggerItem: (which) => {
    audio.unlock();
    const until = performance.now() + 90;
    if (which === 'needle') state.pendingTrigger.needleUntil = until;
    else if (which === 'dart') state.pendingTrigger.dartUntil = until;
    else if (which === 'ultimate') state.pendingTrigger.ultimateUntil = until;
    else if (which === 'remote') state.pendingTrigger.remoteUntil = until;
    else if (which === 'throwBomb') state.pendingTrigger.throwUntil = until;
  },
  onEmote: (emoteId) => triggerLocalOrOnlineEmote(emoteId),
  onCycleSpectate: () => cycleSpectateTarget(),
  onToggleMobileZoom: () => {
    state.mobileZoomMode = state.mobileZoomMode === 'zoom' ? 'fit' : 'zoom';
    syncMobileViewport();
    hud.showBanner(
      state.mobileZoomMode === 'zoom' ? '🔍 ĐÃ PHÓNG TO MÀN HÌNH!' : '🗺️ XEM TOÀN BẢN ĐỒ',
      1.15
    );
  },
  onRematch: async () => {
    audio.unlock();
    if (state.isOnline) {
      const snap = state.onlineSnap;
      if (
        state.rematchPending ||
        !snap ||
        snap.host !== state.myId ||
        snap.status === 'playing' ||
        snap.status === 'countdown' ||
        snap.status !== 'finished'
      ) {
        return;
      }
      state.rematchPending = true;
      try {
        // Flush any in-flight /api/boom/claim-match-reward BEFORE rematch resets room._matchRewards!
        await waitForStoreSync(1500);
        const res = await net.startMatch();
        if (res && res.snapshot) net.onSnapshot(res.snapshot);
      } catch (err) {
        if (err?.message) hud.showBanner(err.message, 2.4);
      } finally {
        state.rematchPending = false;
      }
      return;
    }
    if (!state.localRoom) return;
    if (state.localRoom.mode === 'adventure') {
      hud.closeAdventureDialogs();
      hud.cb.onAdventureRetryStage?.();
      return;
    }
    state.paused = false;
    hud.closePauseDialog?.();
    resetSpectate();
    clearTouchNavigation?.();
    renderer.resetInterpolation?.();
    renderer.resetMatchFX?.();
    syncSuddenDeathAudio(null);
    const { mode, mapIndex, bossId } = state.localRoom;
    const cos = getEquippedCosmetics();
    state.localRoom.lobbyPlayers = state.localRoom.lobbyPlayers.filter((p) => !p.isBot);
    for (const lp of state.localRoom.lobbyPlayers) {
      if (lp.id === state.myId) {
        lp.balloonId = cos.balloonId;
        lp.trailId = cos.trailId;
      }
    }
    Engine.startMatch(state.localRoom, { mode, mapIndex, bossId });
    state.lastStatus = state.localRoom.status;
    resetMatchTelemetry();
    syncRendererCosmetics();
    hud.resetMatchState();
    hud.closeEndModal?.();
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(state.localRoom, true);
    state.lastSnap = snap;
    requestMatchAssetsForSnap(snap, MAPS[mapIndex] || MAPS[0]);
    startGameLoop();
    processEvents(snap.events, state.myId, MAPS[mapIndex] || MAPS[0], snap);
  },
  onReturnMenu: async () => {
    state.paused = false;
    hud.closePauseDialog?.();
    hud.closeEndModal?.();
    stopGameLoop();
    audio.setMusicPlaying(false);
    syncSuddenDeathAudio(null);
    clearAllInputs();
    const wasOnline = state.isOnline;
    if (wasOnline) {
      // Flush any in-flight /api/boom/claim-match-reward BEFORE leaving/closing the Online room!
      await waitForStoreSync(1500);
      await net.leaveRoom();
    }
    hud.updateNetStatus(null);
    state.isOnline = false;
    state.onlineSnap = null;
    state.lastSnap = null;
    state.localRoom = null;
    state.lastStatus = 'lobby';
    resetSpectate();
    renderer.resetInterpolation?.();
    renderer.resetMatchFX?.();
    hud.setScreen('menu');
    hud.renderOnlineLobby(null, state.myId);
    if (wasOnline || hud.selectedMode === 'online') {
      try {
        hud.renderOpenRooms(await net.listRooms());
      } catch (_) {}
    }
  }
});

// Tier 0 Boot Asset Preload (4 starters + selected char + items/fx/bombs; lazy-loads match & portraits on demand!)
async function loadOption5AAssets() {
  try {
    const selectedId = getSafeSelectedCharId(hud?.selectedCharId);
    await preloadBootAssets([selectedId]);
    if (renderer.floorCache && typeof renderer.floorCache.clear === 'function') {
      renderer.floorCache.clear();
    }
    hud.refreshAssets();
  } catch (_) {
    // Graceful fallback to procedural BoomSpriteAtlas sprites
  }
}

net.onStatus = (st) => hud.updateNetStatus(st);

net.onSnapshot = (snap) => {
  if (snap.status === 'closed') {
    net.closeStream();
    net.session = null;
    hud.updateNetStatus(null);
    hud.closePauseDialog?.();
    hud.closeEndModal?.();
    stopGameLoop();
    clearAllInputs();
    state.isOnline = false;
    state.paused = false;
    state.onlineSnap = null;
    state.lastSnap = null;
    state.lastStatus = 'lobby';
    resetSpectate();
    renderer.resetInterpolation?.();
    renderer.resetMatchFX?.();
    syncSuddenDeathAudio(null);
    audio.setMusicPlaying(false);
    hud.setScreen('menu');
    hud.renderOnlineLobby(null, state.myId);
    hud.setOnlineMessage('Phòng đã đóng.', true);
    if (hud.selectedMode === 'online') {
      net.listRooms().then((rooms) => hud.renderOpenRooms(rooms)).catch(() => {});
    }
    return;
  }
  state.onlineSnap = snap;
  state.lastSnap = snap;
  const snapMap = MAPS[snap.mapIndex] || MAPS[0];

  if (snap.status === 'lobby') {
    stopGameLoop();
    if (state.lastStatus !== 'lobby') {
      hud.closePauseDialog?.();
      hud.closeEndModal?.();
      resetSpectate();
      renderer.resetInterpolation?.();
      renderer.resetMatchFX?.();
      syncSuddenDeathAudio(null);
      audio.setMusicPlaying(false);
    }
    if (snap.events?.length) processEvents(snap.events, state.myId, snapMap, snap);
    if (hud.el.menu.hidden) hud.setScreen('menu');
    hud.renderOnlineLobby(snap, state.myId);
    state.lastOnlineHost = snap.host || null;
  } else {
    const statusChanged = snap.status !== state.lastStatus;
    const screenWasMenu = !hud.el.menu.hidden;
    const hostChanged = snap.host !== state.lastOnlineHost;
    const enteringMatch =
      (snap.status === 'countdown' && state.lastStatus !== 'countdown') ||
      (snap.status === 'playing' && (state.lastStatus === 'lobby' || state.lastStatus === 'finished'));
    if (enteringMatch) {
      state.paused = false;
      hud.closePauseDialog?.();
      hud.closeEndModal?.();
      resetSpectate();
      resetMatchTelemetry();
      syncRendererCosmetics();
      clearTouchNavigation();
      renderer.resetInterpolation?.();
      renderer.resetMatchFX?.();
      hud.resetMatchEffects();
      syncSuddenDeathAudio(null);
      requestMatchAssetsForSnap(snap, snapMap);
    }
    // Only touch layout/screen/audio state on real screen or phase transitions (eliminates 60/sec forced reflows!)
    if (enteringMatch || screenWasMenu || statusChanged) {
      hud.setScreen('game');
      syncMobileViewport();
      maybeShowMatchHints();
      audio.setTheme(resolveAudioTheme(snapMap.theme));
    }
    if (!state.rafId) startGameLoop();
    if (snap.events?.length) processEvents(snap.events, state.myId, snapMap, snap);
    if (snap.status === 'finished' && state.lastStatus !== 'finished') {
      syncSuddenDeathAudio(null);
      hud.closePauseDialog?.();
      hud.updateMatchHUD(snapMap, snap, state.myId, 0, state.fps, state.spectateId);
      const me = (snap.players || []).find((p) => p.id === state.myId);
      const didWin = Boolean(me && snap.winnerTeam !== null && snap.winnerTeam === me.team);
      const myRank = snap.mode === 'royale' ? computeRoyaleRank(snap, state.myId) : null;
      audio.playMatchEnd(didWin);
      const reward = grantMatchGalleonReward({
        mode: snap.mode,
        didWin,
        rank: myRank,
        kills: me?.kills || 0,
        rescues: me?.rescues || 0,
        bossDamage: me?.bossDamage || 0
      }, net.backend === 'node' ? net.session : null);
      const qRes = recordMatchQuestStats({
        matchesPlayed: 1,
        wins: didWin ? 1 : 0,
        kills: me?.kills || 0,
        bombsPlaced: state.matchTelemetry.bombsPlaced,
        ultsCast: state.matchTelemetry.ultsCast,
        bossHits: Math.max(me?.bossDamage || 0, state.matchTelemetry.bossHits),
        rescues: Math.max(me?.rescues || 0, state.matchTelemetry.rescues)
      });
      reward.newlyCompletedQuests = qRes.newlyCompleted;
      hud.refreshStoreState();
      hud.refreshQuestState?.();
      hud.showEndModal(snap, state.myId, reward);
      audio.setMusicPlaying(false);
    } else if (snap.status === 'finished') {
      if (statusChanged) syncSuddenDeathAudio(null);
      if (statusChanged || hostChanged) hud.syncHostControls(snap, state.myId);
    } else {
      syncSuddenDeathAudio(snap);
      if (statusChanged || hostChanged || enteringMatch) {
        hud.syncHostControls(snap, state.myId);
        hud.closeEndModal?.();
        audio.setMusicPlaying(true);
      }
    }
    state.lastOnlineHost = snap.host || null;
  }
  state.lastStatus = snap.status;
};
net.onError = (msg) => hud.setOnlineMessage(msg, true);

// Keyboard Controls
const PREVENT_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ',
  'KeyE', 'KeyQ', 'KeyR', 'KeyX', 'KeyF',
  'Digit1', 'Digit2', 'Digit7', 'Digit8', 'Digit9', 'Digit0',
  'F1', 'F2', 'F3', 'F4',
  'KeyV', 'KeyP', 'KeyM'
]);
function hasOpenModalDialog() {
  return Boolean(document.querySelector('dialog[open]'));
}

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable)) return;
  if (e.code === 'Enter' && !hud.el.menu.hidden && !hasOpenModalDialog()) {
    const interactiveEl = e.target?.closest?.('a, button, input, select, textarea, [role="button"], [role="tab"], [role="radio"]');
    if (!interactiveEl) {
      e.preventDefault();
      hud.triggerPlay();
      return;
    }
  }
  if (e.code === 'KeyM' && !hud.el.menu.hidden && !hasOpenModalDialog() && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    audio.unlock();
    const muted = audio.toggleMute();
    hud.updateMuteLabel(muted);
    hud.syncAudioControls?.(audio);
    return;
  }
  if (hud.el.gameView.hidden) return;
  if (e.code === 'Escape') {
    if (hud.el.pauseDialog?.open || state.paused) {
      e.preventDefault();
      setPaused(false);
      return;
    }
    if (hasOpenModalDialog()) {
      // Non-dismissable end/clear/fail dialog is open -> never open Pause underneath it
      return;
    }
    if (hud.isNarrowViewport() && hud.el.sideHud?.classList.contains('drawer-open')) {
      e.preventDefault();
      hud.setSideHudOpen(false);
      return;
    }
    const activeSnap = state.isOnline ? state.onlineSnap : state.localRoom;
    if (activeSnap && (activeSnap.status === 'playing' || activeSnap.status === 'countdown')) {
      e.preventDefault();
      setPaused(true, { showDialog: true });
      return;
    }
    return;
  }
  // Never hijack Tab/Space/WASD/skills while paused OR while ANY modal <dialog> (End, Adventure Clear/Fail, Online Pause) is open!
  if (state.paused || hasOpenModalDialog()) return;
  if (e.code === 'Tab') {
    e.preventDefault();
    hud.toggleSideHud();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (PREVENT_KEYS.has(e.code)) e.preventDefault();
  if (EMOTE_HOTKEYS[e.code]) {
    triggerLocalOrOnlineEmote(EMOTE_HOTKEYS[e.code]);
    return;
  }
  if (e.code === 'KeyV') {
    cycleSpectateTarget();
    return;
  }
  keys.add(e.code);
  audio.unlock();
  if (e.code === 'KeyP') hud.updateCrtLabel(renderer.toggleMode());
  else if (e.code === 'KeyM') {
    const muted = audio.toggleMute();
    hud.updateMuteLabel(muted);
    hud.syncAudioControls?.(audio);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  clearAllInputs();
  if (canPauseCurrentMatch() && !state.paused) {
    setPaused(true, { showDialog: true });
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && canPauseCurrentMatch() && !state.paused) {
    setPaused(true, { showDialog: true });
  }
});

// Mobile PC-Feel Direct-Touch Movement:
// 1. Dynamic Floating Anchor 4-Way Swipe (instant 90deg L-turns & 180deg U-turns anywhere on canvas)
// 2. Hybrid Quick-Tap (smart zero-GC BFS pathfinding to tapped tile)
// 3. Smart Corridor Turn Buffering (glides cleanly around pillar corners without snagging)
const swipeSteer = createDynamicSwipeController();
const touchNav = {
  activePointerId: null,
  startedOnCanvas: false,
  mode: 'none', // 'none' | 'pending' | 'swipe' | 'tap'
  goalX: 0,
  goalY: 0,
  expiresAt: 0,
  lastHapticAt: 0,
  hintDismissed: ftueFlags.mobileHintDismissed
};

const arenaFrameEl = document.querySelector('.arena-frame');
const domSwipeCompassEl = document.getElementById('mobile-swipe-compass');
const domSwipeKnobEl = domSwipeCompassEl?.querySelector('.msc-knob') || null;
const domSwipeArrowEls = domSwipeCompassEl
  ? {
      up: domSwipeCompassEl.querySelector('[data-dir="up"]'),
      down: domSwipeCompassEl.querySelector('[data-dir="down"]'),
      left: domSwipeCompassEl.querySelector('[data-dir="left"]'),
      right: domSwipeCompassEl.querySelector('[data-dir="right"]')
    }
  : null;
let cachedArenaFrameRect = null;
let domSwipeCompassVisible = false;

function refreshArenaFrameRect() {
  if (!arenaFrameEl || typeof arenaFrameEl.getBoundingClientRect !== 'function') {
    cachedArenaFrameRect = null;
    return null;
  }
  const r = arenaFrameEl.getBoundingClientRect();
  cachedArenaFrameRect = (r && r.width > 0 && r.height > 0)
    ? { left: r.left, top: r.top, width: r.width, height: r.height }
    : null;
  return cachedArenaFrameRect;
}

function syncDomSwipeCompass(vis) {
  if (!domSwipeCompassEl) return;
  if (!vis) {
    if (domSwipeCompassVisible) {
      domSwipeCompassVisible = false;
      domSwipeCompassEl.classList.remove('active');
    }
    return;
  }
  const rect = cachedArenaFrameRect || refreshArenaFrameRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;

  const ringR = 32;
  const ax = Math.max(ringR + 4, Math.min(rect.width - ringR - 4, vis.anchorClientX - rect.left));
  const ay = Math.max(ringR + 4, Math.min(rect.height - ringR - 4, vis.anchorClientY - rect.top));
  const dx = vis.fingerClientX - vis.anchorClientX;
  const dy = vis.fingerClientY - vis.anchorClientY;
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(dist, ringR * 0.56);
  const kx = dist > 0.001 ? (dx / dist) * clamped : 0;
  const ky = dist > 0.001 ? (dy / dist) * clamped : 0;

  domSwipeCompassEl.style.transform = `translate3d(${ax.toFixed(1)}px, ${ay.toFixed(1)}px, 0)`;
  if (domSwipeKnobEl) {
    domSwipeKnobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
  }
  if (domSwipeArrowEls) {
    for (const dir of ['up', 'down', 'left', 'right']) {
      const aEl = domSwipeArrowEls[dir];
      if (!aEl) continue;
      aEl.classList.toggle('is-active', vis.activeDir === dir);
      aEl.classList.toggle('is-buffered', vis.bufferedDir === dir);
    }
  }
  if (!domSwipeCompassVisible) {
    domSwipeCompassVisible = true;
    domSwipeCompassEl.classList.add('active');
  }
}

const touchHintEl = document.getElementById('mobile-touch-hint');
const desktopHintEl = document.getElementById('desktop-controls-hint');
const desktopHintDismissBtn = document.getElementById('btn-dismiss-desktop-hint');
let touchHintTimer = null;
let desktopHintTimer = null;

function dismissTouchHint() {
  touchNav.hintDismissed = true;
  if (!ftueFlags.mobileHintDismissed) {
    ftueFlags.mobileHintDismissed = true;
    saveFtueFlags(ftueFlags);
  }
  if (touchHintTimer) {
    clearTimeout(touchHintTimer);
    touchHintTimer = null;
  }
  if (touchHintEl) {
    touchHintEl.hidden = true;
    touchHintEl.classList.remove('visible');
  }
}

function dismissDesktopHint() {
  if (!ftueFlags.desktopHintDismissed) {
    ftueFlags.desktopHintDismissed = true;
    saveFtueFlags(ftueFlags);
  }
  if (desktopHintTimer) {
    clearTimeout(desktopHintTimer);
    desktopHintTimer = null;
  }
  if (desktopHintEl) {
    desktopHintEl.hidden = true;
    desktopHintEl.classList.remove('visible');
  }
}

desktopHintDismissBtn?.addEventListener('click', dismissDesktopHint);

function maybeShowMatchHints() {
  if (state.isMobileLayout) {
    if (!touchHintEl || touchNav.hintDismissed) return;
    touchHintEl.hidden = false;
    touchHintEl.classList.add('visible');
    if (touchHintTimer) clearTimeout(touchHintTimer);
    touchHintTimer = setTimeout(() => {
      dismissTouchHint();
    }, 4500);
  } else {
    if (!desktopHintEl || ftueFlags.desktopHintDismissed) return;
    desktopHintEl.hidden = false;
    desktopHintEl.classList.add('visible');
    if (desktopHintTimer) clearTimeout(desktopHintTimer);
    desktopHintTimer = setTimeout(() => {
      dismissDesktopHint();
    }, 6500);
  }
}

function setTouchMoveDir(up, down, left, right) {
  touch.up = up;
  touch.down = down;
  touch.left = left;
  touch.right = right;
}

clearTouchNavigation = () => {
  touchNav.activePointerId = null;
  touchNav.startedOnCanvas = false;
  touchNav.mode = 'none';
  touchNav.expiresAt = 0;
  swipeSteer.reset();
  setTouchMoveDir(false, false, false, false);
  syncDomSwipeCompass(null);
  renderer.setTouchNavVisual?.(null);
};

function isWalkableNavTile(grid, gridW, gridH, tx, ty, blockedSet, startKey) {
  if (tx < 0 || tx >= gridW || ty < 0 || ty >= gridH) return false;
  const t = grid[ty * gridW + tx];
  const passable =
    t === TILE.EMPTY ||
    t === TILE.BUSH ||
    t === TILE.ICE_FLOOR ||
    (t >= TILE.CONV_R && t <= TILE.CONV_D) ||
    t === TILE.FLOO_A ||
    t === TILE.FLOO_B;
  if (!passable) return false;
  const key = ty * gridW + tx;
  if (key !== startKey && blockedSet.has(key)) return false;
  return true;
}

// Reusable zero-GC BFS & Turn-Buffer scratch buffers (resized only if grid dimensions grow)
let navBufCap = 0;
let navVisited = new Uint8Array(0);
let navPrev = new Int32Array(0);
let navQueue = new Int32Array(0);
const navBlockedSet = new Set();

function populateDynamicBlockers(gridW, gridH, bombs, totems, splashes = null) {
  navBlockedSet.clear();
  for (let i = 0; i < (bombs?.length || 0); i++) {
    const b = bombs[i];
    const btx = Math.floor(b.x);
    const bty = Math.floor(b.y);
    if (btx >= 0 && btx < gridW && bty >= 0 && bty < gridH) {
      navBlockedSet.add(bty * gridW + btx);
    }
  }
  // Living Adventure Dark Spawner Totems occupy TILE.EMPTY cells but block player movement
  for (let i = 0; i < (totems?.length || 0); i++) {
    const tm = totems[i];
    if (!tm || tm.alive === false || tm.destroyed || (tm.hp !== undefined && tm.hp <= 0)) continue;
    const ttx = Math.floor(tm.x);
    const tty = Math.floor(tm.y);
    if (ttx >= 0 && ttx < gridW && tty >= 0 && tty < gridH) {
      navBlockedSet.add(tty * gridW + ttx);
    }
  }
  // Active water splashes (used by Turn Buffer so it never auto-glides a player into danger)
  for (let i = 0; i < (splashes?.length || 0); i++) {
    const sp = splashes[i];
    if (!sp) continue;
    const stx = Math.floor(sp.x);
    const sty = Math.floor(sp.y);
    if (stx >= 0 && stx < gridW && sty >= 0 && sty < gridH) {
      navBlockedSet.add(sty * gridW + stx);
    }
  }
}

function ensureNavScratch(total) {
  if (navBufCap < total) {
    navBufCap = total;
    navVisited = new Uint8Array(total);
    navPrev = new Int32Array(total);
    navQueue = new Int32Array(total);
  } else {
    navVisited.fill(0, 0, total);
  }
  navPrev.fill(-1, 0, total);
}

function computeTouchPath(grid, gridW, gridH, bombs, totems, splashes, me, targetX, targetY) {
  const startTx = Math.max(0, Math.min(gridW - 1, Math.floor(me.x)));
  const startTy = Math.max(0, Math.min(gridH - 1, Math.floor(me.y)));
  const startKey = startTy * gridW + startTx;

  populateDynamicBlockers(gridW, gridH, bombs, totems, splashes);

  let goalTx = Math.max(0, Math.min(gridW - 1, Math.floor(targetX)));
  let goalTy = Math.max(0, Math.min(gridH - 1, Math.floor(targetY)));
  let snappedFromBlocked = false;

  if (!isWalkableNavTile(grid, gridW, gridH, goalTx, goalTy, navBlockedSet, startKey)) {
    snappedFromBlocked = true;
    let bestTx = -1;
    let bestTy = -1;
    let bestScore = Infinity;
    for (let rad = 1; rad <= 3 && bestTx < 0; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const cx = goalTx + dx;
          const cy = goalTy + dy;
          if (!isWalkableNavTile(grid, gridW, gridH, cx, cy, navBlockedSet, startKey)) continue;
          const dTap = Math.hypot(cx + 0.5 - targetX, cy + 0.5 - targetY);
          const dMe = Math.hypot(cx + 0.5 - me.x, cy + 0.5 - me.y);
          const score = dTap * 1.6 + dMe * 0.25;
          if (score < bestScore) {
            bestScore = score;
            bestTx = cx;
            bestTy = cy;
          }
        }
      }
    }
    if (bestTx >= 0) {
      goalTx = bestTx;
      goalTy = bestTy;
    } else {
      return { goalX: me.x, goalY: me.y, path: [], reachable: false };
    }
  }

  const goalKey = goalTy * gridW + goalTx;
  const finalX = snappedFromBlocked
    ? goalTx + 0.5
    : Math.max(goalTx + 0.22, Math.min(goalTx + 0.78, targetX));
  const finalY = snappedFromBlocked
    ? goalTy + 0.5
    : Math.max(goalTy + 0.22, Math.min(goalTy + 0.78, targetY));

  if (goalKey === startKey) {
    return { goalX: finalX, goalY: finalY, path: [], reachable: true };
  }

  const total = gridW * gridH;
  ensureNavScratch(total);
  let head = 0;
  let tail = 0;

  navVisited[startKey] = 1;
  navQueue[tail++] = startKey;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];
  let found = false;
  let closestKey = startKey;
  let closestDist = Math.hypot(startTx - goalTx, startTy - goalTy);

  while (head < tail) {
    const cur = navQueue[head++];
    if (cur === goalKey) {
      found = true;
      break;
    }
    const cx = cur % gridW;
    const cy = (cur - cx) / gridW;
    for (let d = 0; d < 4; d++) {
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (!isWalkableNavTile(grid, gridW, gridH, nx, ny, navBlockedSet, startKey)) continue;
      const nKey = ny * gridW + nx;
      if (navVisited[nKey]) continue;
      navVisited[nKey] = 1;
      navPrev[nKey] = cur;
      navQueue[tail++] = nKey;
      const hd = Math.hypot(nx - goalTx, ny - goalTy);
      if (hd < closestDist) {
        closestDist = hd;
        closestKey = nKey;
      }
    }
  }

  const endKey = found ? goalKey : closestKey;
  if (endKey === startKey) {
    return { goalX: finalX, goalY: finalY, path: [], reachable: false };
  }

  const rev = [];
  let k = endKey;
  while (k !== -1 && k !== startKey) {
    const tx = k % gridW;
    const ty = (k - tx) / gridW;
    rev.push({ x: tx + 0.5, y: ty + 0.5, tx, ty });
    k = navPrev[k];
  }
  rev.reverse();
  if (found && rev.length > 0) {
    const last = rev[rev.length - 1];
    last.x = finalX;
    last.y = finalY;
  }
  const endTx = endKey % gridW;
  const endTy = (endKey - endTx) / gridW;
  return {
    goalX: found ? finalX : endTx + 0.5,
    goalY: found ? finalY : endTy + 0.5,
    path: rev,
    reachable: found
  };
}

function updateTouchNavigation(now) {
  if (touchNav.mode === 'none' || touchNav.mode === 'pending') {
    setTouchMoveDir(false, false, false, false);
    return;
  }
  // Stop immediately if mobile Side HUD drawer is open so wizard never walks blindly behind the drawer
  if (hud.el.sideHud?.classList.contains('drawer-open')) {
    clearTouchNavigation();
    return;
  }
  // Keyboard directional keys immediately take over if pressed
  if (
    keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('ArrowLeft') || keys.has('ArrowRight') ||
    keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD')
  ) {
    clearTouchNavigation();
    return;
  }

  const src = state.isOnline ? state.onlineSnap : state.localRoom;
  if (!src || (src.status !== 'playing' && src.status !== 'countdown')) {
    clearTouchNavigation();
    return;
  }
  const me = (src.players || []).find((p) => p.id === state.myId);
  const meStatus = getPlayerState(me);
  if (!me || meStatus === 'dead') {
    clearTouchNavigation();
    return;
  }

  const grid = src.grid;
  const gridW = src.gridW || renderer.gridW || 15;
  const gridH = src.gridH || renderer.gridH || 13;
  if (!grid || grid.length < gridW * gridH) {
    setTouchMoveDir(false, false, false, false);
    return;
  }

  // Mode A: PC-Feel Dynamic Floating Anchor 4-Way Swipe + Smart Corridor Turn Buffering
  if (touchNav.mode === 'swipe') {
    const steerVis = swipeSteer.getVisualState();
    const wantDir = swipeSteer.state.dir;
    if (!steerVis || !wantDir) {
      setTouchMoveDir(false, false, false, false);
      renderer.setTouchNavVisual?.(null);
      return;
    }

    const startTx = Math.max(0, Math.min(gridW - 1, Math.floor(me.x)));
    const startTy = Math.max(0, Math.min(gridH - 1, Math.floor(me.y)));
    const startKey = startTy * gridW + startTx;
    populateDynamicBlockers(gridW, gridH, src.bombs, src.adventure?.totems, src.splashes);

    const { outDir, buffered } = resolveBufferedTurn({
      wantDir,
      prevDir: swipeSteer.state.prevDir,
      lastDirChangeAt: swipeSteer.state.lastDirChangeAt,
      now,
      playerX: me.x,
      playerY: me.y,
      gridW,
      gridH,
      isSafeWalkable: (tx, ty) => isWalkableNavTile(grid, gridW, gridH, tx, ty, navBlockedSet, startKey)
    });

    const flags = dirToFlags(outDir);
    setTouchMoveDir(flags.up, flags.down, flags.left, flags.right);
    // In Mobile Toàn cảnh (fit) mode — or whenever dragging inside the dark letterbox area outside #boom-canvas —
    // render the floating swipe compass in the full-frame DOM overlay so it tracks the thumb cleanly in the black space!
    const useDomCompass = Boolean(
      domSwipeCompassEl &&
      ((state.isMobileLayout && state.mobileZoomMode === 'fit') || !touchNav.startedOnCanvas)
    );
    const visPayload = {
      mode: 'swipe',
      anchorClientX: steerVis.anchorClientX,
      anchorClientY: steerVis.anchorClientY,
      fingerClientX: steerVis.fingerClientX,
      fingerClientY: steerVis.fingerClientY,
      radiusPx: steerVis.radiusPx,
      activeDir: outDir,
      bufferedDir: buffered ? wantDir : null,
      renderedInDom: useDomCompass
    };
    syncDomSwipeCompass(useDomCompass ? visPayload : null);
    renderer.setTouchNavVisual?.(visPayload);
    return;
  }
  syncDomSwipeCompass(null);

  // Mode B: Quick-Tap Hands-Free BFS Pathfinding
  if (touchNav.mode === 'tap' && now > touchNav.expiresAt) {
    clearTouchNavigation();
    return;
  }

  const targetX = touchNav.goalX;
  const targetY = touchNav.goalY;
  const nav = computeTouchPath(grid, gridW, gridH, src.bombs, src.adventure?.totems, src.splashes, me, targetX, targetY);
  renderer.setTouchNavVisual?.({
    x: nav.goalX,
    y: nav.goalY,
    mode: 'tap',
    path: nav.path
  });

  const path = nav.path;
  // Slightly gentler arrival/deadzone tolerance online to prevent RTT oscillation
  const stopRadius = state.isOnline ? 0.22 : 0.16;
  const axisDeadzone = state.isOnline ? 0.09 : 0.06;
  const distToGoal = Math.hypot(nav.goalX - me.x, nav.goalY - me.y);

  if ((path.length === 0 && distToGoal <= stopRadius) || (path.length === 0 && !nav.reachable)) {
    clearTouchNavigation();
    return;
  }

  const wp = path.length > 0 ? path[0] : { x: nav.goalX, y: nav.goalY, tx: Math.floor(nav.goalX), ty: Math.floor(nav.goalY) };
  const myTx = Math.floor(me.x);
  const myTy = Math.floor(me.y);
  const dx = wp.x - me.x;
  const dy = wp.y - me.y;

  let up = false;
  let down = false;
  let left = false;
  let right = false;

  if (path.length > 0 && (wp.tx !== myTx || wp.ty !== myTy)) {
    const stepX = wp.tx - myTx;
    const stepY = wp.ty - myTy;
    if (stepX !== 0) {
      const offY = (myTy + 0.5) - me.y;
      if (Math.abs(offY) > 0.34) {
        if (offY < 0) up = true;
        else down = true;
      } else {
        if (stepX < 0) left = true;
        else right = true;
      }
    } else if (stepY !== 0) {
      const offX = (myTx + 0.5) - me.x;
      if (Math.abs(offX) > 0.34) {
        if (offX < 0) left = true;
        else right = true;
      } else {
        if (stepY < 0) up = true;
        else down = true;
      }
    }
  } else if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx < -axisDeadzone) left = true;
    else if (dx > axisDeadzone) right = true;
  } else {
    if (dy < -axisDeadzone) up = true;
    else if (dy > axisDeadzone) down = true;
  }

  setTouchMoveDir(up, down, left, right);
}

(function initDirectCanvasTouch() {
  const steerSurface = arenaFrameEl || canvas;
  if (!steerSurface) return;

  steerSurface.addEventListener('pointerdown', (e) => {
    if (hud.el.gameView.hidden || state.paused) return;
    if (!state.isMobileLayout && e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    if (hud.el.sideHud?.classList.contains('drawer-open')) return;
    // Never hijack clicks on interactive overlays inside .arena-frame (buttons, dismiss pills, etc.)
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('button, a, input, select, textarea, [data-touch]')) {
      return;
    }
    const startedOnCanvas = e.target === canvas;
    // Outside #boom-canvas (dark letterbox space in Mobile Toàn cảnh mode), enable floating swipe joystick!
    if (!startedOnCanvas && !state.isMobileLayout) return;
    e.preventDefault();
    audio.unlock();
    dismissTouchHint();
    // Refresh cached rects once on pointerdown in case #boss-hp-bar or mobile browser chrome shifted layout
    renderer.refreshCanvasClientRect?.();
    refreshArenaFrameRect();

    if (touchNav.activePointerId !== null) return;

    // Immediately pause any ongoing Tap-to-Move auto-walk on new touch for instant stop/steer safety
    touchNav.activePointerId = e.pointerId;
    touchNav.startedOnCanvas = startedOnCanvas;
    touchNav.mode = 'pending';
    touchNav.expiresAt = 0;
    setTouchMoveDir(false, false, false, false);
    syncDomSwipeCompass(null);
    renderer.setTouchNavVisual?.(null);
    swipeSteer.begin(e.clientX, e.clientY, performance.now());
    try { steerSurface.setPointerCapture(e.pointerId); } catch (_) {}
  });

  steerSurface.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touchNav.activePointerId) return;
    e.preventDefault();
    const now = performance.now();
    const res = swipeSteer.move(e.clientX, e.clientY, now);
    if (res.engaged) {
      touchNav.mode = 'swipe';
      if (res.changed && now - touchNav.lastHapticAt >= 55) {
        touchNav.lastHapticAt = now;
        audio.vibrate(5);
      }
    }
  });

  const endCanvasPointer = (e) => {
    if (e.pointerId !== touchNav.activePointerId) return;
    const now = performance.now();
    const startedOnCanvas = touchNav.startedOnCanvas;
    const { wasQuickTap, tapX, tapY } = swipeSteer.end(now, e.type !== 'pointerup');
    touchNav.activePointerId = null;
    touchNav.startedOnCanvas = false;
    syncDomSwipeCompass(null);

    // Quick-Tap BFS pathfinding applies ONLY to taps on the arena canvas itself;
    // a quick tap in the dark letterbox region simply stops movement safely!
    if (wasQuickTap && startedOnCanvas) {
      const w = renderer.screenToWorld?.(tapX, tapY);
      const src = state.isOnline ? state.onlineSnap : state.localRoom;
      const me = src?.players?.find((p) => p.id === state.myId);
      if (w && me && Math.hypot(w.tileX - me.x, w.tileY - me.y) < 0.55) {
        clearTouchNavigation();
        return;
      }
      if (w) {
        touchNav.mode = 'tap';
        touchNav.goalX = w.tileX;
        touchNav.goalY = w.tileY;
        touchNav.expiresAt = now + 6500;
        return;
      }
    }
    clearTouchNavigation();
  };

  steerSurface.addEventListener('pointerup', endCanvasPointer);
  steerSurface.addEventListener('pointercancel', endCanvasPointer);
  steerSurface.addEventListener('lostpointercapture', endCanvasPointer);
})();

// Mobile Touch Action Pads (Bomb, Ultimate [R], Remote [X], Throw [F], Needle [E], Dart [Q])
// Uses pointer capture + per-pointer tracking + short trigger latch so ultra-fast phone taps NEVER drop!
document.querySelectorAll('[data-touch]').forEach((btn) => {
  const act = btn.dataset.touch;
  if (!Object.hasOwn(touch, act)) return;
  const activePointers = new Set();
  const latchKey = {
    bomb: 'bombUntil',
    needle: 'needleUntil',
    dart: 'dartUntil',
    ultimate: 'ultimateUntil',
    remote: 'remoteUntil',
    throwBomb: 'throwUntil'
  }[act];

  const syncPressed = () => {
    if (btn.disabled || btn.hidden) {
      activePointers.clear();
    }
    const down = activePointers.size > 0;
    touch[act] = down;
    btn.classList.toggle('pressed', down);
  };

  const resetBtn = () => {
    if (activePointers.size === 0 && !touch[act] && !btn.classList.contains('pressed')) return;
    activePointers.clear();
    touch[act] = false;
    btn.classList.remove('pressed');
  };

  touchActionResetters.push({ btn, reset: resetBtn });

  btn.addEventListener('pointerdown', (e) => {
    if (btn.disabled || btn.hidden) return;
    e.preventDefault();
    audio.unlock();
    activePointers.add(e.pointerId);
    try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    syncPressed();
    if (latchKey) {
      state.pendingTrigger[latchKey] = Math.max(state.pendingTrigger[latchKey], performance.now() + 115);
    }
    if (act === 'bomb') audio.vibrate(12);
    else if (act === 'ultimate' || act === 'remote' || act === 'throwBomb') audio.vibrate(16);
    else if (act === 'needle' || act === 'dart') audio.vibrate(10);
  });

  const releasePointer = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    syncPressed();
  };

  btn.addEventListener('pointerup', releasePointer);
  btn.addEventListener('pointercancel', releasePointer);
  btn.addEventListener('lostpointercapture', releasePointer);
});

// Keep action button activePointers & pressed state clean if HUD disables/hides a button mid-press (zero DOM query per frame!)
function sanitizeDisabledTouchButtons() {
  for (let i = 0; i < touchActionResetters.length; i++) {
    const entry = touchActionResetters[i];
    if (entry.btn.disabled || entry.btn.hidden) {
      entry.reset();
    }
  }
}

// Synchronize Mobile Fullscreen Arena Layout + Dynamic Renderer Zoom across Portrait, Landscape & Resize!
function detectMobileViewport() {
  const vw = window.innerWidth || 0;
  const vh = window.innerHeight || 0;
  const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const anyCoarse = Boolean(window.matchMedia && window.matchMedia('(any-pointer: coarse)').matches);
  const hoverNone = Boolean(window.matchMedia && window.matchMedia('(hover: none)').matches);
  const isPhonePortrait = vw <= 820 && vh >= vw;
  const isPhoneLandscape = vh <= 540 && vw <= 1180 && vw > vh;
  const isTouchCompact = (coarse || anyCoarse || hoverNone) && vw <= 1080;
  const isMobile = isPhonePortrait || isPhoneLandscape || isTouchCompact;
  const isLandscape = vw > vh;
  return { isMobile, isLandscape, vw, vh };
}

function syncMobileViewport() {
  const { isMobile, isLandscape } = detectMobileViewport();
  const wasMobile = state.isMobileLayout;
  state.isMobileLayout = isMobile;
  if (wasMobile && !isMobile) {
    clearTouchNavigation?.();
    for (const entry of touchActionResetters) entry.reset();
    hud.el.sideHud?.classList.remove('drawer-open');
    hud.el.hudBackdrop?.classList.remove('visible');
  }
  const gameEl = hud.el.gameView;
  if (gameEl) {
    gameEl.classList.toggle('is-mobile-arena', isMobile);
    gameEl.classList.toggle('is-mobile-portrait', isMobile && !isLandscape);
    gameEl.classList.toggle('is-mobile-landscape', isMobile && isLandscape);
    gameEl.classList.toggle('is-mobile-zoom', isMobile && state.mobileZoomMode === 'zoom');
    gameEl.classList.toggle('is-mobile-fit', isMobile && state.mobileZoomMode === 'fit');
  }
  state.canvasCssW = canvas?.clientWidth || state.canvasCssW || 0;
  state.canvasCssH = canvas?.clientHeight || state.canvasCssH || 0;
  refreshArenaFrameRect();
  hud.updateMobileZoomButton(state.mobileZoomMode, isMobile);
  renderer.setViewportProfile({
    isMobile,
    zoomMode: state.mobileZoomMode,
    cssW: state.canvasCssW,
    cssH: state.canvasCssH
  });
}

if (typeof ResizeObserver !== 'undefined' && canvas) {
  const canvasRO = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    const w = Math.round(entry.contentRect.width);
    const h = Math.round(entry.contentRect.height);
    if (w > 0 && h > 0 && (w !== state.canvasCssW || h !== state.canvasCssH)) {
      state.canvasCssW = w;
      state.canvasCssH = h;
      renderer.setViewportProfile({
        isMobile: state.isMobileLayout,
        zoomMode: state.mobileZoomMode,
        cssW: w,
        cssH: h
      });
    }
  });
  canvasRO.observe(canvas);
}

window.addEventListener('resize', syncMobileViewport, { passive: true });
window.addEventListener('orientationchange', () => {
  syncMobileViewport();
  setTimeout(syncMobileViewport, 120);
}, { passive: true });
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncMobileViewport, { passive: true });
}

// Safe PWA Service Worker Registration (zero console errors if unsupported)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    } catch (_) {}
  });
}

if (window.location.hash === '#store') {
  window.location.replace('./store.html');
}
hud.setScreen('menu');
hud.updateCrtLabel('glossy');
hud.updateMuteLabel(audio.muted);
hud.syncAudioControls?.(audio);
syncMobileViewport();
loadOption5AAssets();

const syncLobbyStoreOnReturn = () => {
  syncRendererCosmetics();
  audio.syncFromStorage?.();
  hud.updateMuteLabel(audio.muted);
  hud.syncAudioControls?.(audio);
  hud.refreshStoreState();
  hud.refreshQuestState?.();
  if (!hud.el.menu || hud.el.menu.hidden) return;
  hud.renderCharGrid();
  hud.renderCharSpotlight?.();
  hud.updateCharHighlight({ scrollToActive: true, instantScroll: true });
};
window.addEventListener('pageshow', syncLobbyStoreOnReturn);
window.addEventListener('storage', syncLobbyStoreOnReturn);
window.addEventListener('hogwarts:store-reconciled', (ev) => {
  hud.refreshStoreState();
  hud.refreshQuestState?.();
  const detail = ev?.detail || {};
  if (detail.kind === 'online_match' && hud.el.endRewardBanner && !hud.el.endRewardBanner.hidden) {
    if (detail.rejected) {
      hud.el.endRewardBanner.textContent = detail.error
        ? `ℹ️ ${detail.error}`
        : 'ℹ️ Trận chưa đủ điều kiện ghi nhận Galleon máy chủ.';
    } else if (detail.synced && Number.isFinite(detail.added)) {
      hud.el.endRewardBanner.textContent = `🪙 +${detail.added.toLocaleString('vi-VN')} Galleon · ${detail.label || 'Thưởng trận Online'} (Ví: ${(detail.state?.galleons ?? 0).toLocaleString('vi-VN')})`;
    }
  }
});
// Flush any pending server storeToken sync before navigating to store.html so signed rewards are never lost!
document.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const link = e.target?.closest?.('a[href*="store.html"]');
  if (!link) return;
  const href = link.getAttribute('href');
  if (!href) return;
  e.preventDefault();
  waitForStoreSync(1500).finally(() => {
    window.location.href = href;
  });
});
window.addEventListener('hashchange', () => {
  if (window.location.hash === '#store') {
    window.location.href = './store.html';
  }
});

let lastTime = performance.now();
function loop(now) {
  state.rafId = 0;
  if (!state.localRoom && !(state.isOnline && state.onlineSnap && state.onlineSnap.status !== 'lobby')) {
    return;
  }
  state.rafId = requestAnimationFrame(loop);

  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  state.fpsFrames++;
  state.fpsTimer += dt;
  if (state.fpsTimer >= 0.5) {
    state.fps = state.fpsFrames / state.fpsTimer;
    state.fpsFrames = 0;
    state.fpsTimer = 0;
  }

  let snap = null;
  let map = MAPS[hud.selectedMapIndex] || MAPS[0];

  if (state.isOnline && state.onlineSnap) {
    snap = state.onlineSnap;
    map = MAPS[snap.mapIndex] || MAPS[0];
    if (snap.status === 'playing' || snap.status === 'countdown') {
      updateTouchNavigation(now);
      net.sendInput(buildInput(now));
    } else {
      clearTouchNavigation();
    }
  } else if (state.localRoom) {
    const room = state.localRoom;
    if (!state.paused) {
      state.accumulator += dt;
      while (state.accumulator >= Engine.DT) {
        if (room.status === 'playing' || room.status === 'countdown') {
          updateTouchNavigation(now);
          Engine.setPlayerInput(room, state.myId, buildInput(now));
        } else {
          clearTouchNavigation();
        }
        const prev = room.status;
        Engine.tick(room, Engine.DT);
        state.accumulator -= Engine.DT;
        if (room.status === 'finished' && prev !== 'finished') {
          const sEnd = Engine.getSnapshot(room, true);
          const endMap = MAPS[room.mapIndex] || MAPS[0];
          state.lastSnap = sEnd;
          syncSuddenDeathAudio(null);
          processEvents(sEnd.events, state.myId, endMap, sEnd);
          hud.updateMatchHUD(endMap, sEnd, state.myId, 0, state.fps, state.spectateId);
          audio.setMusicPlaying(false);
          if (sEnd.mode === 'adventure' && sEnd.adventure) {
            const adv = sEnd.adventure;
            const didWin = Boolean(adv.completed && sEnd.winnerTeam === 0);
            audio.playMatchEnd(didWin);
            if (didWin) {
              const prog = recordAdventureClear(adv.stage, adv.starsEarned, adv.stageScore, adv.score);
              const isBossStg = Boolean(adv.isBossStage || adv.stage % 7 === 0);
              const reward = grantMatchGalleonReward({
                mode: 'adventure',
                didWin: true,
                starsEarned: adv.starsEarned,
                isBossStage: isBossStg
              });
              const meAdv = (sEnd.players || []).find((p) => p.id === state.myId);
              const qRes = recordMatchQuestStats({
                matchesPlayed: 1,
                wins: 1,
                kills: meAdv?.kills || 0,
                bombsPlaced: state.matchTelemetry.bombsPlaced,
                ultsCast: state.matchTelemetry.ultsCast,
                bossHits: (isBossStg ? 1 : 0) + Math.max(meAdv?.bossDamage || 0, state.matchTelemetry.bossHits),
                advClears: 1,
                rescues: Math.max(meAdv?.rescues || 0, state.matchTelemetry.rescues)
              });
              reward.newlyCompletedQuests = qRes.newlyCompleted;
              hud.refreshStoreState();
              hud.refreshQuestState?.();
              const buffs = rollBuffChoices(prog.activeRun, adv.stage, adv.lives, adv.maxLives);
              hud.showAdventureClearDialog(sEnd, buffs, reward);
            } else {
              const meAdv = (sEnd.players || []).find((p) => p.id === state.myId);
              const reward = grantMatchGalleonReward({
                mode: 'adventure',
                didWin: false,
                kills: meAdv?.kills || 0,
                rescues: meAdv?.rescues || 0
              });
              const qRes = recordMatchQuestStats({
                matchesPlayed: 1,
                kills: meAdv?.kills || 0,
                bombsPlaced: state.matchTelemetry.bombsPlaced,
                ultsCast: state.matchTelemetry.ultsCast,
                bossHits: Math.max(meAdv?.bossDamage || 0, state.matchTelemetry.bossHits),
                rescues: Math.max(meAdv?.rescues || 0, state.matchTelemetry.rescues)
              });
              reward.newlyCompletedQuests = qRes.newlyCompleted;
              hud.refreshStoreState();
              hud.refreshQuestState?.();
              hud.showAdventureFailDialog(sEnd, reward);
            }
          } else {
            const me = (sEnd.players || []).find((p) => p.id === state.myId);
            const didWin = Boolean(me && sEnd.winnerTeam !== null && sEnd.winnerTeam === me.team);
            const myRank = sEnd.mode === 'royale' ? computeRoyaleRank(sEnd, state.myId) : null;
            audio.playMatchEnd(didWin);
            const reward = grantMatchGalleonReward({
              mode: sEnd.mode,
              didWin,
              rank: myRank,
              kills: me?.kills || 0,
              rescues: me?.rescues || 0,
              bossDamage: me?.bossDamage || 0
            });
            const qRes = recordMatchQuestStats({
              matchesPlayed: 1,
              wins: didWin ? 1 : 0,
              kills: me?.kills || 0,
              bombsPlaced: state.matchTelemetry.bombsPlaced,
              ultsCast: state.matchTelemetry.ultsCast,
              bossHits: Math.max(me?.bossDamage || 0, state.matchTelemetry.bossHits),
              rescues: Math.max(me?.rescues || 0, state.matchTelemetry.rescues)
            });
            reward.newlyCompletedQuests = qRes.newlyCompleted;
            hud.refreshStoreState();
            hud.refreshQuestState?.();
            hud.showEndModal(sEnd, state.myId, reward);
          }
        }
      }
      snap = Engine.getSnapshot(room, true);
      state.lastSnap = snap;
      map = MAPS[room.mapIndex] || MAPS[0];
      processEvents(snap.events, state.myId, map, snap);
    } else {
      snap = state.lastSnap || Engine.getSnapshot(room, false, { omitEvents: true });
      map = MAPS[room.mapIndex] || MAPS[0];
    }
  }

  if (snap && snap.status !== 'lobby') {
    syncSuddenDeathAudio(state.paused ? null : snap);
    syncSpectateTarget(snap);
    renderer.render(map, snap, state.myId, state.paused ? 0 : dt, { isOnline: state.isOnline });
    hud.updateMatchHUD(map, snap, state.myId, state.paused ? 0 : dt, state.fps, state.spectateId);
    sanitizeDisabledTouchButtons();
    renderVisibleMinimaps(snap, now);
  }
}
