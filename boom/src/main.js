// HOGWARTS BOOM ONLINE — Main Loop, Input Controller, Floating Joystick, 8-Theme Audio, WS/SSE & PWA (v15.0)
import { CHAR_BY_ID, ULTIMATE_ARCHETYPES, EMOTE_BY_ID } from '../shared/catalog.mjs?v=15.1';
import { MAPS } from '../shared/maps.mjs?v=15.1';
import * as Engine from '../shared/boom-engine.mjs?v=15.1';
import * as BoomSprites from './boom-sprites.js?v=16.2';
import { BoomRenderer } from './boom-renderer.js?v=16.2';
import { BoomAudio } from './audio.js?v=16.1';
import { BoomNetClient } from './net.js?v=15.1';
import { BoomHUD } from './hud.js?v=16.2';
import { ADVENTURE_TOTAL_STAGES } from '../shared/adventure-data.mjs?v=15.1';
import {
  loadAdventureProgress,
  startNewAdventureRun,
  recordAdventureClear,
  advanceRunAfterClear,
  restoreRunLivesForRetry,
  rollBuffChoices
} from './adventure-store.js?v=15.1';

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

const state = {
  isOnline: false,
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
  pendingTrigger: {
    bombUntil: 0,
    needleUntil: 0,
    dartUntil: 0,
    ultimateUntil: 0,
    remoteUntil: 0,
    throwUntil: 0
  }
};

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

let resetJoystickVisual = null;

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
  resetJoystickVisual?.();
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

  let drew = false;
  const hudMini = hud.el.hudMinimap;
  if (hudMini && hudMini.offsetWidth > 0 && hudMini.offsetHeight > 0) {
    renderer.renderMinimap(hudMini, snap, state.myId);
    drew = true;
  }
  const cornerMini = hud.el.cornerMinimap;
  if (cornerMini && !cornerMini.hidden && cornerMini.offsetWidth > 0 && cornerMini.offsetHeight > 0) {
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
    } else if (ev.kind === 'trapped' && ev.adventureNeedleHint && ev.id === myId) {
      hud.showBanner('DÍNH BÓNG! BẤM [E] DÙNG KIM ĐỂ KHÔNG MẤT TIM!', 2.0);
    }
  }

  if (hapticPattern !== null) {
    audio.vibrate(hapticPattern);
  }
}

const hud = new BoomHUD(renderer.atlas, {
  onSelectChar: (charId, name, team) => {
    audio.unlock();
    if (state.isOnline && net.session) net.selectChar(charId, name, team).catch(() => {});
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
    audio.unlock();
    net.leaveRoom();
    hud.updateNetStatus(null);
    hud.closeAdventureDialogs();
    state.isOnline = false;
    state.onlineSnap = null;
    state.myId = 'player_1';
    resetSpectate();
    renderer.resetInterpolation?.();
    syncSuddenDeathAudio(null);

    let prog = loadAdventureProgress();
    let activeRun = prog.activeRun;
    if (freshRun || !resumeRun || !activeRun || activeRun.currentStage !== stage || activeRun.charId !== charId) {
      if (!resumeRun && activeRun && activeRun.currentStage === stage && activeRun.charId === charId && !freshRun) {
        // Keep active run if launching its exact current stage
      } else {
        prog = startNewAdventureRun(charId, stage);
        activeRun = prog.activeRun;
      }
    }

    const room = Engine.createBoomRoom({
      mode: 'adventure',
      adventureStage: stage,
      adventureRun: activeRun,
      online: false,
      seed: ((stage * 2654435761) ^ 0x517cc1b7) >>> 0
    });
    Engine.addLobbyPlayer(room, { id: state.myId, name, charId });
    Engine.startMatch(room, { mode: 'adventure', adventureStage: stage, adventureRun: activeRun });
    state.localRoom = room;
    state.lastStatus = room.status;
    const map = MAPS[room.mapIndex] || MAPS[0];
    hud.setScreen('game');
    audio.setTheme(resolveAudioTheme(map.theme));
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(room, true);
    state.lastSnap = snap;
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
    resetSpectate();
    renderer.resetInterpolation?.();
    syncSuddenDeathAudio(null);
    const room = Engine.createBoomRoom({
      mode: 'adventure',
      adventureStage: nextStage,
      adventureRun: run,
      online: false,
      seed: ((nextStage * 2654435761) ^ 0x517cc1b7) >>> 0
    });
    Engine.addLobbyPlayer(room, { id: state.myId, name: livePlayer.name, charId: livePlayer.charId });
    Engine.startMatch(room, { mode: 'adventure', adventureStage: nextStage, adventureRun: run });
    state.localRoom = room;
    state.lastStatus = room.status;
    hud.resetMatchState();
    const map = MAPS[room.mapIndex] || MAPS[0];
    audio.setTheme(resolveAudioTheme(map.theme));
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(room, true);
    state.lastSnap = snap;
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
    resetSpectate();
    renderer.resetInterpolation?.();
    syncSuddenDeathAudio(null);
    state.localRoom.lobbyPlayers = state.localRoom.lobbyPlayers.filter((p) => !p.isBot);
    Engine.startMatch(state.localRoom, { mode: 'adventure', adventureStage: curStage, adventureRun: run });
    state.lastStatus = state.localRoom.status;
    hud.resetMatchState();
    hud.el.endModal.hidden = true;
    const map = MAPS[state.localRoom.mapIndex] || MAPS[0];
    audio.setTheme(resolveAudioTheme(map.theme));
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(state.localRoom, true);
    state.lastSnap = snap;
    processEvents(snap.events, state.myId, map, snap);
    if (livePlayer) hud.showBanner(`↻ THỬ LẠI TẦNG #${curStage}!`, 1.6);
  },
  onStartOffline: ({ mode, mapIndex, bossId, charId, name }) => {
    audio.unlock();
    net.leaveRoom();
    hud.updateNetStatus(null);
    state.isOnline = false;
    state.onlineSnap = null;
    state.myId = 'player_1';
    resetSpectate();
    renderer.resetInterpolation?.();
    syncSuddenDeathAudio(null);

    const room = Engine.createBoomRoom({ mode, mapIndex, bossId, online: false, seed: (Date.now() & 0xffffff) });
    Engine.addLobbyPlayer(room, { id: state.myId, name, charId });
    Engine.startMatch(room, { mode, mapIndex, bossId });
    state.localRoom = room;
    state.lastStatus = room.status;
    const map = MAPS[room.mapIndex] || MAPS[0];
    hud.setScreen('game');
    audio.setTheme(resolveAudioTheme(map.theme));
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(room, true);
    state.lastSnap = snap;
    processEvents(snap.events, state.myId, map, snap);
  },
  onRefreshRooms: async (opts = {}) => {
    const silent = Boolean(opts && opts.silent);
    const ok = await net.checkServer();
    if (!ok) {
      if (!silent) {
        hud.setOnlineMessage('Chế độ tĩnh không có máy chủ Node — chọn chơi Offline đấu AI hoặc chạy "node server.cjs" để chơi Online.', true);
      }
      hud.renderOpenRooms([]);
      return;
    }
    if (!silent) {
      hud.setOnlineMessage('Đã kết nối máy chủ Boom Online! Tạo phòng mới hoặc vào phòng đang mở.', false);
    }
    try {
      hud.renderOpenRooms(await net.listRooms());
    } catch (err) {
      if (!silent) hud.setOnlineMessage(err.message, true);
    }
  },
  onCreateRoom: async ({ name, charId, mode, mapIndex, bossId }) => {
    audio.unlock();
    try {
      const res = await net.createRoom({ name, charId, mode, mapIndex, bossId, fillBots: true });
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
    audio.unlock();
    try {
      const res = await net.joinRoom({ code, name, charId });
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
    hud.updateMuteLabel(audio.toggleMute());
  },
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
        const res = await net.startMatch();
        if (res && res.snapshot) net.onSnapshot(res.snapshot);
      } catch (_) {} finally {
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
    resetSpectate();
    renderer.resetInterpolation?.();
    syncSuddenDeathAudio(null);
    const { mode, mapIndex, bossId } = state.localRoom;
    state.localRoom.lobbyPlayers = state.localRoom.lobbyPlayers.filter((p) => !p.isBot);
    Engine.startMatch(state.localRoom, { mode, mapIndex, bossId });
    state.lastStatus = state.localRoom.status;
    hud.resetMatchState();
    hud.el.endModal.hidden = true;
    audio.setMusicPlaying(true);
    const snap = Engine.getSnapshot(state.localRoom, true);
    state.lastSnap = snap;
    processEvents(snap.events, state.myId, MAPS[mapIndex] || MAPS[0], snap);
  },
  onReturnMenu: async () => {
    audio.setMusicPlaying(false);
    syncSuddenDeathAudio(null);
    clearAllInputs();
    const wasOnline = state.isOnline;
    if (wasOnline) await net.leaveRoom();
    hud.updateNetStatus(null);
    state.isOnline = false;
    state.onlineSnap = null;
    state.lastSnap = null;
    state.localRoom = null;
    state.lastStatus = 'lobby';
    resetSpectate();
    renderer.resetInterpolation?.();
    hud.setScreen('menu');
    hud.renderOnlineLobby(null, state.myId);
    if (wasOnline || hud.selectedMode === 'online') {
      try {
        hud.renderOpenRooms(await net.listRooms());
      } catch (_) {}
    }
  }
});

// Safe Option 5A AI Sprite Asset Bootstrap (re-draws menu portraits, map strip & HUD icons once loaded!)
async function loadOption5AAssets() {
  try {
    const tasks = [];
    if (typeof renderer.atlas?.ensureAssetsLoaded === 'function') {
      tasks.push(renderer.atlas.ensureAssetsLoaded());
    } else if (typeof renderer.atlas?.loadAssets === 'function') {
      tasks.push(renderer.atlas.loadAssets());
    }
    if (typeof BoomSprites.ensureAssetsLoaded === 'function') {
      tasks.push(BoomSprites.ensureAssetsLoaded());
    } else if (typeof BoomSprites.loadAssets === 'function') {
      tasks.push(BoomSprites.loadAssets());
    }
    if (tasks.length) {
      await Promise.allSettled(tasks);
      if (renderer.floorCache && typeof renderer.floorCache.clear === 'function') {
        renderer.floorCache.clear();
      }
      hud.refreshAssets();
    }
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
    clearAllInputs();
    state.isOnline = false;
    state.onlineSnap = null;
    state.lastSnap = null;
    state.lastStatus = 'lobby';
    resetSpectate();
    renderer.resetInterpolation?.();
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
    resetSpectate();
    renderer.resetInterpolation?.();
    syncSuddenDeathAudio(null);
    if (snap.events?.length) processEvents(snap.events, state.myId, snapMap, snap);
    hud.setScreen('menu');
    hud.renderOnlineLobby(snap, state.myId);
    audio.setMusicPlaying(false);
  } else {
    if (snap.status === 'countdown' && state.lastStatus !== 'countdown') {
      resetSpectate();
      renderer.resetInterpolation?.();
      hud.resetMatchEffects();
      syncSuddenDeathAudio(null);
    }
    hud.setScreen('game');
    if (snap.events?.length) processEvents(snap.events, state.myId, snapMap, snap);
    audio.setTheme(resolveAudioTheme(snapMap.theme));
    if (snap.status === 'finished' && state.lastStatus !== 'finished') {
      syncSuddenDeathAudio(null);
      hud.updateMatchHUD(snapMap, snap, state.myId, 0, state.fps, state.spectateId);
      const me = (snap.players || []).find((p) => p.id === state.myId);
      const didWin = Boolean(me && snap.winnerTeam !== null && snap.winnerTeam === me.team);
      audio.playMatchEnd(didWin);
      hud.showEndModal(snap, state.myId);
      audio.setMusicPlaying(false);
    } else if (snap.status === 'finished') {
      syncSuddenDeathAudio(null);
      hud.syncHostControls(snap, state.myId);
    } else {
      syncSuddenDeathAudio(snap);
      hud.syncHostControls(snap, state.myId);
      hud.el.endModal.hidden = true;
      audio.setMusicPlaying(true);
    }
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
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable)) return;
  if (e.code === 'Enter' && !hud.el.menu.hidden) {
    e.preventDefault();
    hud.triggerPlay();
    return;
  }
  if (hud.el.gameView.hidden) return;
  if (e.code === 'Tab') {
    e.preventDefault();
    hud.toggleSideHud();
    return;
  }
  if (e.code === 'Escape' && hud.isNarrowViewport()) {
    hud.setSideHudOpen(false);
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
  else if (e.code === 'KeyM') hud.updateMuteLabel(audio.toggleMute());
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => clearAllInputs());

// Mobile Pro Floating Virtual Joystick (Pointer Events — 34px radius, 10px deadzone, supports both tap & smooth drag)
(function initTouchJoystick() {
  const joyEl = document.getElementById('touch-joystick');
  const knobEl = document.getElementById('joy-knob');
  const baseEl = joyEl?.querySelector('.joy-base');
  if (!joyEl || !knobEl || !baseEl) return;

  const MAX_RADIUS = 34;
  const DEADZONE = 10;
  let activePointerId = null;
  let centerX = 0;
  let centerY = 0;

  const setDirState = (up, down, left, right) => {
    touch.up = up;
    touch.down = down;
    touch.left = left;
    touch.right = right;
    baseEl.classList.toggle('dir-up', up);
    baseEl.classList.toggle('dir-down', down);
    baseEl.classList.toggle('dir-left', left);
    baseEl.classList.toggle('dir-right', right);
  };

  resetJoystickVisual = () => {
    activePointerId = null;
    joyEl.classList.remove('active');
    knobEl.style.transform = 'translate3d(0, 0, 0)';
    setDirState(false, false, false, false);
  };

  const applyPointer = (clientX, clientY) => {
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    knobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;

    if (dist < DEADZONE) {
      setDirState(false, false, false, false);
    } else if (Math.abs(dx) >= Math.abs(dy)) {
      setDirState(false, false, dx < 0, dx > 0);
    } else {
      setDirState(dy < 0, dy > 0, false, false);
    }
  };

  joyEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    try { joyEl.setPointerCapture(e.pointerId); } catch (_) {}
    const rect = baseEl.getBoundingClientRect();
    centerX = rect.left + rect.width / 2;
    centerY = rect.top + rect.height / 2;
    joyEl.classList.add('active');
    applyPointer(e.clientX, e.clientY);
  });

  joyEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    e.preventDefault();
    applyPointer(e.clientX, e.clientY);
  });

  const endPointer = (e) => {
    if (e.pointerId !== activePointerId) return;
    resetJoystickVisual();
  };

  joyEl.addEventListener('pointerup', endPointer);
  joyEl.addEventListener('pointercancel', endPointer);
  joyEl.addEventListener('lostpointercapture', endPointer);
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
    const down = activePointers.size > 0;
    touch[act] = down;
    btn.classList.toggle('pressed', down);
  };

  btn.addEventListener('pointerdown', (e) => {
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
  state.isMobileLayout = isMobile;
  const gameEl = hud.el.gameView;
  if (gameEl) {
    gameEl.classList.toggle('is-mobile-arena', isMobile);
    gameEl.classList.toggle('is-mobile-portrait', isMobile && !isLandscape);
    gameEl.classList.toggle('is-mobile-landscape', isMobile && isLandscape);
    gameEl.classList.toggle('is-mobile-zoom', isMobile && state.mobileZoomMode === 'zoom');
    gameEl.classList.toggle('is-mobile-fit', isMobile && state.mobileZoomMode === 'fit');
  }
  hud.updateMobileZoomButton(state.mobileZoomMode, isMobile);
  renderer.setViewportProfile({
    isMobile,
    zoomMode: state.mobileZoomMode,
    cssW: canvas?.clientWidth || 0,
    cssH: canvas?.clientHeight || 0
  });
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

hud.setScreen('menu');
hud.updateCrtLabel('glossy');
hud.updateMuteLabel(false);
syncMobileViewport();
loadOption5AAssets();

let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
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
      net.sendInput(buildInput(now));
    }
  } else if (state.localRoom) {
    const room = state.localRoom;
    state.accumulator += dt;
    while (state.accumulator >= Engine.DT) {
      if (room.status === 'playing' || room.status === 'countdown') {
        Engine.setPlayerInput(room, state.myId, buildInput(now));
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
            const buffs = rollBuffChoices(prog.activeRun, adv.stage, adv.lives, adv.maxLives);
            hud.showAdventureClearDialog(sEnd, buffs);
          } else {
            hud.showAdventureFailDialog(sEnd);
          }
        } else {
          const me = (sEnd.players || []).find((p) => p.id === state.myId);
          const didWin = Boolean(me && sEnd.winnerTeam !== null && sEnd.winnerTeam === me.team);
          audio.playMatchEnd(didWin);
          hud.showEndModal(sEnd, state.myId);
        }
      }
    }
    snap = Engine.getSnapshot(room, true);
    map = MAPS[room.mapIndex] || MAPS[0];
    state.lastSnap = snap;
    processEvents(snap.events, state.myId, map, snap);
  }

  if (snap && snap.status !== 'lobby') {
    if (state.isMobileLayout && canvas) {
      renderer.setViewportProfile({
        isMobile: true,
        zoomMode: state.mobileZoomMode,
        cssW: canvas.clientWidth,
        cssH: canvas.clientHeight
      });
    }
    syncSuddenDeathAudio(snap);
    syncSpectateTarget(snap);
    renderer.render(map, snap, state.myId, dt, { isOnline: state.isOnline });
    hud.updateMatchHUD(map, snap, state.myId, dt, state.fps, state.spectateId);
    renderVisibleMinimaps(snap, now);
  }
}

requestAnimationFrame(loop);
