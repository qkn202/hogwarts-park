'use strict';

// ============================================================================
// HOGWARTS: KẺ PHẢN BỘI ÁO CHÙNG — Main Client Game Loop, HUD, Courtroom & Net
// ============================================================================

(function () {
  const E = window.HogwartsEngine;
  const AudioFX = window.HogwartsAudio;
  const Renderer3D = window.HogwartsRenderer3D;
  const $ = id => document.getElementById(id);

  // Selected Player Profile
  const profile = {
    name: localStorage.getItem('hw_name') || 'Harry',
    house: Number(localStorage.getItem('hw_house') || 0) % 4,
    robeColor: localStorage.getItem('hw_color') || E.ROBE_PALETTE[0].hex
  };

  let localRoom = null;
  let session = null; // { code, id, token, role, isOnline }
  let eventSource = null;
  let state = null;
  let lastPhase = null;
  let lastEffectIds = new Set();
  let splashShownForRound = 0;
  let splashTimeout = null;
  let lastVoteGridSig = '';
  let lastChatSig = '';
  let lastGhostChatSig = '';
  let lastSurvSig = '';
  let lastResultSig = '';

  function makePortraitCanvas(spec) {
    const c = document.createElement('canvas');
    c.className = 'portrait-thumb';
    c.width = 88;
    c.height = 88;
    c.setAttribute('aria-hidden', 'true');
    if (typeof window.drawWizardPortrait2D === 'function') {
      window.drawWizardPortrait2D(c, spec);
    }
    return c;
  }

  function refreshLobbyPortrait() {
    const c = $('lobby-avatar-canvas');
    if (c && typeof window.drawWizardPortrait2D === 'function') {
      window.drawWizardPortrait2D(c, {
        name: profile.name,
        house: profile.house,
        robeColor: profile.robeColor,
        alive: true
      });
    }
  }

  // Input & Aiming State
  const keysHeld = { left: false, right: false, up: false, down: false };
  const joyVec = { x: 0, y: 0, active: false };
  let aimAngle = null;
  let lastInputPushAt = 0;

  // Fixed-step 60 Hz accumulator
  let lastFrameMs = 0;
  let simAccumMs = 0;
  const STEP_MS = 1000 / 60;

  // ==========================================================================
  // DIALOGS & IME-SAFE CHAT SETUP (modern-web-guidance compliant)
  // ==========================================================================
  function setupModernDialogs() {
    const dialogs = document.querySelectorAll('dialog[closedby="any"]');
    for (const dlg of dialogs) {
      dlg.addEventListener('close', () => {
        dlg.returnValue = '';
      });

      // Fallback for browsers without native <dialog closedby="any"> support (e.g. Safari)
      if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
        let pressedOutside = false;
        const outside = e => {
          const r = dlg.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        dlg.addEventListener('pointerdown', e => {
          pressedOutside = outside(e);
        });
        dlg.addEventListener('pointerup', e => {
          if (pressedOutside && outside(e)) dlg.close();
        });
      }
    }
  }

  function bindIMESafeEnterSubmit(inputEl, formEl) {
    if (!inputEl || !formEl) return;
    inputEl.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        // Block premature submission while Vietnamese / CJK IME is composing
        if (event.isComposing || event.keyCode === 229) return;
        if (typeof formEl.requestSubmit === 'function') formEl.requestSubmit();
        else formEl.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });
  }

  // ==========================================================================
  // CUSTOMIZATION SWATCHES & LOBBY CONTROLS
  // ==========================================================================
  function renderSwatches() {
    for (const containerId of ['color-swatches', 'modal-color-swatches']) {
      const wrap = $(containerId);
      if (!wrap) continue;
      wrap.replaceChildren();
      for (const c of E.ROBE_PALETTE) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'swatch-btn' + (profile.robeColor === c.hex ? ' selected' : '');
        btn.style.backgroundColor = c.hex;
        btn.title = c.name;
        btn.setAttribute('aria-label', `Màu áo ${c.name}`);
        btn.addEventListener('click', () => {
          profile.robeColor = c.hex;
          localStorage.setItem('hw_color', c.hex);
          renderSwatches();
        });
        wrap.appendChild(btn);
      }
    }
    refreshLobbyPortrait();
  }

  function saveProfileInputs() {
    const nEl = $('player-name');
    const hEl = $('house-select');
    if (nEl) {
      profile.name = (nEl.value || 'Harry').trim().slice(0, 16) || 'Harry';
      localStorage.setItem('hw_name', profile.name);
    }
    if (hEl) {
      profile.house = Number(hEl.value || 0) % 4;
      localStorage.setItem('hw_house', String(profile.house));
    }
    refreshLobbyPortrait();
  }

  function showLobbyError(msg) {
    const el = $('lobby-error');
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
    } else {
      el.hidden = false;
      el.textContent = msg;
    }
  }

  // ==========================================================================
  // SOLO / LOCAL QUICK-PLAY WITH SMART AI WIZARDS
  // ==========================================================================
  function startLocalMatch() {
    saveProfileInputs();
    showLobbyError('');
    closeOnlineSession(false);

    const total = Number(($('solo-bot-count') && $('solo-bot-count').value) || 8);
    localRoom = {
      code: 'HOGWRT',
      edition: 'hogwarts',
      host: 'local_p0',
      targetCount: total,
      fillBots: true,
      players: [
        {
          id: 'local_p0',
          name: profile.name,
          house: profile.house,
          robeColor: profile.robeColor,
          connected: true,
          keys: {}
        }
      ],
      spectators: [],
      status: 'lobby'
    };

    session = { code: 'HOGWRT', id: 'local_p0', role: 'player', isOnline: false };
    splashShownForRound = 0;
    E.init(localRoom, { fillBots: true });
    receiveState(E.snapshot(localRoom, 'local_p0'));
  }

  // ==========================================================================
  // ONLINE MULTIPLAYER (SERVER SSE + ANTI-CHEAT PER-PLAYER STREAM)
  // ==========================================================================
  async function apiPost(endpoint, payload = {}) {
    const res = await fetch(`/api/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Không thể kết nối máy chủ.');
    return data;
  }

  function connectEventStream(sess) {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    const qs = new URLSearchParams({ code: sess.code, id: sess.id, token: sess.token });
    eventSource = new EventSource(`/api/events?${qs.toString()}`);
    eventSource.onmessage = ev => {
      try {
        const snap = JSON.parse(ev.data);
        receiveState(snap);
      } catch (_) {}
    };
  }

  async function refreshOpenRooms() {
    const box = $('online-rooms-list');
    if (!box) return;
    try {
      const res = await fetch('/api/rooms');
      const list = await res.json();
      box.replaceChildren();
      if (!Array.isArray(list) || !list.length) {
        box.textContent = 'Chưa có phòng mở — hãy tạo phòng mới nhé!';
        return;
      }
      for (const rm of list) {
        const row = document.createElement('div');
        row.className = 'room-row';
        const info = document.createElement('span');
        info.textContent = `🏰 ${rm.code} · Chủ: ${rm.hostName} (${rm.humanCount}/${rm.maxPlayers})`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tiny-btn';
        btn.textContent = rm.status === 'lobby' ? 'Vào' : 'Xem';
        btn.addEventListener('click', () => {
          $('join-code-input').value = rm.code;
          if (rm.status === 'lobby') joinOnlineRoom(rm.code, false);
          else joinOnlineRoom(rm.code, true);
        });
        row.append(info, btn);
        box.appendChild(row);
      }
    } catch (_) {
      box.textContent = 'Máy chủ LAN sẵn sàng khi chạy npm start.';
    }
  }

  async function createOnlineRoom() {
    try {
      saveProfileInputs();
      showLobbyError('');
      const targetCount = Number(($('online-max-count') && $('online-max-count').value) || 8);
      const fillBots = Boolean($('online-fill-bots') && $('online-fill-bots').checked);
      const resp = await apiPost('create', {
        edition: 'hogwarts',
        name: profile.name,
        house: profile.house,
        robeColor: profile.robeColor,
        targetCount,
        fillBots
      });
      localRoom = null;
      session = { ...resp, isOnline: true };
      splashShownForRound = 0;
      connectEventStream(session);
    } catch (err) {
      showLobbyError(err.message);
    }
  }

  async function joinOnlineRoom(explicitCode, asSpectator = false) {
    try {
      saveProfileInputs();
      showLobbyError('');
      const code = String(explicitCode || ($('join-code-input') && $('join-code-input').value) || '').trim().toUpperCase();
      if (!code) {
        showLobbyError('Hãy nhập mã phòng 6 ký tự trước nhé!');
        return;
      }
      const resp = await apiPost(asSpectator ? 'spectate' : 'join', {
        code,
        name: profile.name,
        house: profile.house,
        robeColor: profile.robeColor
      });
      localRoom = null;
      session = { ...resp, isOnline: true };
      splashShownForRound = 0;
      connectEventStream(session);
    } catch (err) {
      showLobbyError(err.message);
    }
  }

  function closeOnlineSession(notifyServer = true) {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (notifyServer && session && session.isOnline && session.token) {
      fetch('/api/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: session.code, id: session.id, token: session.token })
      }).catch(() => {});
    }
    session = null;
    localRoom = null;
    state = null;
    updateOverlaysForIdle();
  }

  // ==========================================================================
  // SEND PLAYER ACTION (UNIFIED LOCAL & ONLINE)
  // ==========================================================================
  function sendAction(actionObj) {
    if (!session) return;
    if (localRoom && !session.isOnline) {
      const res = E.performAction(localRoom, session.id, actionObj);
      if (res && res.ok) playFeedbackForAction(actionObj.type);
      receiveState(E.snapshot(localRoom, session.id));
      return;
    }
    if (session.isOnline && session.role !== 'spectator') {
      playFeedbackForAction(actionObj.type);
      apiPost('action', {
        code: session.code,
        id: session.id,
        token: session.token,
        action: actionObj
      }).catch(() => {});
    }
  }

  function playFeedbackForAction(type) {
    if (!AudioFX) return;
    if (type === 'depulso') AudioFX.play('depulso');
    else if (type === 'kill') AudioFX.play('petrify');
    else if (type === 'floo') AudioFX.play('floo_puff');
    else if (type === 'vote') AudioFX.play('vote');
    else AudioFX.play('default');
  }

  // ==========================================================================
  // STATE RECEIVER & REACTIVE UI UPDATER
  // ==========================================================================
  function updateOverlaysForIdle() {
    $('lobby').hidden = false;
    $('hud-bar').hidden = true;
    $('action-deck').hidden = true;
    $('sabotage-banner').hidden = true;
    $('meeting-overlay').hidden = true;
    $('result').hidden = true;
    $('surveillance-panel').hidden = true;
    $('sabotage-menu').hidden = true;
    $('ghost-chat-panel').hidden = true;
    $('waiting-room').hidden = true;
    $('room-code-pill').hidden = true;
    $('touch').hidden = true;
  }

  function receiveState(nextState) {
    if (!nextState) return;
    if (nextState.status === 'ended') {
      closeOnlineSession(false);
      showLobbyError('Phòng chơi đã đóng.');
      return;
    }

    state = nextState;

    // Waiting Room (Online Lobby)
    if (state.status === 'lobby') {
      $('lobby').hidden = false;
      $('hud-bar').hidden = true;
      $('action-deck').hidden = true;
      $('meeting-overlay').hidden = true;
      $('result').hidden = true;
      $('waiting-room').hidden = false;
      $('wait-code').textContent = state.code;
      $('wait-count').textContent = `${state.players.length}/12 phù thủy`;
      const wp = $('wait-players');
      wp.replaceChildren();
      for (const p of state.players) {
        const chip = document.createElement('span');
        chip.className = 'wait-chip';
        chip.style.borderColor = p.robeColor;
        chip.textContent = `${p.id === state.host ? '👑 ' : ''}${p.name}`;
        wp.appendChild(chip);
      }
      $('host-start-btn').hidden = !session || session.id !== state.host;
      return;
    }

    // Active Match or End Match
    $('lobby').hidden = true;
    $('hud-bar').hidden = false;
    $('room-code-pill').hidden = !session || !session.isOnline;
    if (session && session.isOnline) $('hud-room-code').textContent = state.code;

    const me = (state.players || []).find(p => session && p.id === session.id) || null;
    const isSpectator = !me || (session && session.role === 'spectator');
    $('spectator-badge').hidden = !isSpectator;

    // Audio triggers for new world effects & phase transitions
    if (AudioFX) {
      if (state.phase === 'meeting' && lastPhase !== 'meeting') {
        AudioFX.setMood('meeting');
        AudioFX.play('meeting');
      } else if (state.status === 'ended_match' && lastPhase !== 'ended_match') {
        AudioFX.setMood('roam');
        AudioFX.play('victory');
      } else if (state.sabotage && state.sabotage.active === 'ritual') {
        AudioFX.setMood('ritual');
      } else {
        AudioFX.setMood('roam');
      }
      for (const ef of state.effects || []) {
        if (!lastEffectIds.has(ef.id)) {
          lastEffectIds.add(ef.id);
          if (ef.type === 'cauldron_boom') AudioFX.play('cauldron_boom');
          else if (ef.type === 'petrify') AudioFX.play('petrify');
          else if (ef.type === 'task_complete' || ef.type === 'lumos_restore') AudioFX.play('task_complete');
          else if (ef.type === 'floo_puff') AudioFX.play('floo_puff');
        }
      }
      if (lastEffectIds.size > 120) lastEffectIds.clear();
    }
    lastPhase = state.status === 'ended_match' ? 'ended_match' : state.phase;

    // 1. Update Task Progress Bar
    const pct = Math.round(state.taskProgress || 0);
    $('task-pct').textContent = `${pct}%`;
    $('task-bar-fill').style.width = `${pct}%`;
    $('task-progressbar').setAttribute('aria-valuenow', String(pct));

    // 2. Role Badge & Round 1 Role Splash
    if (me && me.roleId && E.ROLES[me.roleId]) {
      const rSpec = E.ROLES[me.roleId];
      $('my-role-pill').textContent = `${rSpec.icon} ${rSpec.name}${!me.alive ? ' (Hồn Ma)' : ''}`;
      $('my-role-pill').style.borderColor = rSpec.color;
      $('my-role-pill').title = rSpec.summary;

      if (state.roundNumber === 1 && splashShownForRound !== 1 && state.phase === 'roam' && state.ticks < 180) {
        splashShownForRound = 1;
        showRoleSplash(rSpec);
      }
    } else if (isSpectator) {
      $('my-role-pill').textContent = '👁️ Chế độ Quan sát Toàn cảnh';
    }

    if (me && me.currentRoom) {
      $('location-pill').textContent = `🏰 ${E.roomName(me.currentRoom)}`;
    }

    // 3. Global Sabotage Alert Banner
    const sab = state.sabotage;
    if (sab && sab.active && state.phase === 'roam') {
      $('sabotage-banner').hidden = false;
      if (sab.active === 'ritual') {
        $('sabotage-text').textContent = `🩸 NGHI THỨC HẮC ÁM (${sab.secondsLeft}s)! Cần 2 người đứng giải ấn tại Độc Dược [${sab.sealAHolders}/1] & Nhà Kính [${sab.sealBHolders}/1]!`;
      } else if (sab.active === 'darkness') {
        $('sabotage-text').textContent = '🕯️ BỘT TẮT NẾN TỨC THÌ! Tầm nhìn Học Sinh bị thu hẹp — hãy tới Lò Lửa Thư Viện thắp sáng!';
      } else if (sab.active === 'confundus') {
        $('sabotage-text').textContent = `🌑 BÙA HỖN LOẠN BÓNG ĐEN (${sab.secondsLeft}s)! Mọi phù thủy đều bị ẩn danh — coi chừng bắn nhầm bóp team!`;
      }
    } else {
      $('sabotage-banner').hidden = true;
    }

    // 4. Ghost Chat Toggle
    const showGhostBtn = Boolean(me && !me.alive && state.status === 'playing');
    $('ghost-chat-toggle').hidden = !showGhostBtn;
    if (showGhostBtn) {
      const gItems = state.ghostChatLog || [];
      const gSig = `${gItems.length}:${gItems.length ? gItems[gItems.length - 1].id || gItems[gItems.length - 1].text : ''}`;
      if (gSig !== lastGhostChatSig) {
        lastGhostChatSig = gSig;
        renderChatList($('ghost-chat-log'), gItems);
      }
    }

    // 5. Surveillance Panel (`marauder` | `portraits` | `vitals`)
    if (me && me.viewing && state.phase === 'roam') {
      renderSurveillancePanel(me.viewing);
    } else {
      $('surveillance-panel').hidden = true;
      lastSurvSig = '';
    }

    // 6. Action Deck & Touch Joystick
    const canActInRoam = Boolean(me && !isSpectator && state.status === 'playing' && state.phase === 'roam');
    $('action-deck').hidden = !canActInRoam;
    const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    $('touch').hidden = !(canActInRoam && isCoarsePointer);

    if (canActInRoam) {
      updateActionDeck(me);
    } else {
      $('sabotage-menu').hidden = true;
    }

    // 7. Great Hall Emergency Meeting Overlay
    if (state.status === 'playing' && state.phase === 'meeting' && state.meeting) {
      $('meeting-overlay').hidden = false;
      renderMeetingOverlay(me, isSpectator);
    } else {
      $('meeting-overlay').hidden = true;
      lastVoteGridSig = '';
      lastChatSig = '';
    }

    // 8. End-of-Match Victory Unmasking Overlay
    if (state.status === 'ended_match') {
      $('result').hidden = false;
      renderEndResult();
    } else {
      $('result').hidden = true;
      lastResultSig = '';
    }
  }

  function showRoleSplash(rSpec) {
    const el = $('role-splash');
    $('splash-role-title').textContent = `${rSpec.icon} ${rSpec.name}`;
    const facMap = {
      student: '🎓 PHE HỌC SINH HOGWARTS',
      death_eater: '🐍 PHE TỬ THẦN THỰC TỬ',
      neutral: '🃏 PHE THỨ 3 TRUNG LẬP'
    };
    $('splash-role-faction').textContent = facMap[rSpec.faction] || '';
    $('splash-role-faction').style.color = rSpec.color;
    $('splash-role-desc').textContent = rSpec.summary;
    el.hidden = false;
    if (splashTimeout) clearTimeout(splashTimeout);
    splashTimeout = setTimeout(() => {
      el.hidden = true;
    }, 3400);
  }

  function updateActionDeck(me) {
    if (!me.alive) {
      // Ghost Action Deck!
      $('act-interact-label').textContent = me.ghostCd > 0 ? `👻 Phụ Bài Tập (${me.ghostCd}s)` : '👻 Phụ Bài Tập (+5%)';
      $('act-interact').disabled = me.ghostCd > 0;
      $('act-depulso').hidden = true;
      $('act-kill').hidden = true;
      $('act-special').hidden = true;
      $('act-report').hidden = true;

      if (me.faction === 'student') {
        $('act-role').hidden = false;
        $('act-role-label').textContent = me.ghostCd > 0 ? `🛡️ Khiên Protego (${me.ghostCd}s)` : '🛡️ Buff Khiên Protego';
        $('act-role').disabled = me.ghostCd > 0;
      } else {
        $('act-role').hidden = true;
      }
      $('act-sabotage').hidden = me.faction !== 'death_eater';
      return;
    }

    $('act-depulso').hidden = false;
    $('act-report').hidden = false;

    // Interact label
    if (me.carrying) {
      $('act-interact-label').textContent = me.carrying === 'rune' ? '💎 Đặt Đá Cổ Ngữ' : '🧪 Thả Vào Vạc Chung';
    } else {
      $('act-interact-label').textContent = '✋ Tương Tác / Nhiệm Vụ';
    }
    $('act-interact').disabled = false;

    // Depulso push spell
    $('act-depulso-label').textContent = me.depulsoCd > 0 ? `⚡ Đẩy Depulso (${me.depulsoCd}s)` : '⚡ Đẩy Depulso';
    $('act-depulso').disabled = me.depulsoCd > 0;

    // Death Eater Kill button
    if (me.faction === 'death_eater') {
      $('act-kill').hidden = false;
      $('act-kill-label').textContent = me.killCd > 0 ? `🐍 Hóa Đá (${me.killCd}s)` : '🐍 Hóa Đá Ám Sát';
      $('act-kill').disabled = me.killCd > 0;
      $('act-sabotage').hidden = false;
    } else {
      $('act-kill').hidden = true;
      $('act-sabotage').hidden = true;
    }

    // Special Role button (`Q`)
    const roleBtn = $('act-role');
    const roleLbl = $('act-role-label');
    const cd = me.roleCd || 0;
    if (me.roleId === 'prefect') {
      roleBtn.hidden = false;
      roleLbl.textContent = cd > 0 ? `⚡ Trừng Phạt (${cd}s)` : '⚡ Bắn Trừng Phạt';
      roleBtn.disabled = cd > 0;
    } else if (me.roleId === 'seer') {
      roleBtn.hidden = false;
      roleLbl.textContent = cd > 0 ? `🔮 Thấu Thị (${cd}s)` : '🔮 Soi Dấu Chân';
      roleBtn.disabled = cd > 0;
    } else if (me.roleId === 'weasley_twin') {
      roleBtn.hidden = false;
      roleLbl.textContent = me.inFloo ? '🔥 Chui Ra Lò Floo' : cd > 0 ? `🔥 Lò Floo (${cd}s)` : '🔥 Chui Lò Floo';
      roleBtn.disabled = !me.inFloo && cd > 0;
    } else if (me.roleId === 'morphling') {
      roleBtn.hidden = false;
      roleLbl.textContent = cd > 0
        ? `🧪 Đa Dịch (${cd}s)`
        : me.sampledTargetId
          ? '🧪 Hóa Hình Ngay (18s)!'
          : '🧪 Lấy Mẫu Tóc';
      roleBtn.disabled = cd > 0;
    } else if (me.roleId === 'swooper') {
      roleBtn.hidden = false;
      roleLbl.textContent = cd > 0 ? `🧥 Tàng Hình (${cd}s)` : '🧥 Khoác Áo Tàng Hình';
      roleBtn.disabled = cd > 0;
    } else if (me.roleId === 'cleaner') {
      roleBtn.hidden = false;
      roleLbl.textContent = cd > 0 ? `🌀 Giấu Xác (${cd}s)` : '🌀 Evanesco Xóa Xác';
      roleBtn.disabled = cd > 0;
    } else if (me.roleId === 'soul_thief') {
      roleBtn.hidden = false;
      roleLbl.textContent = `👻 Hút Hồn (${me.soulsCollected || 0}/${state.targetSouls})`;
      roleBtn.disabled = cd > 0;
    } else {
      roleBtn.hidden = true;
    }

    // Anonymous Poison / Floo shortcut (`F`)
    const nearCaulOrMandrake =
      Math.hypot(me.x - E.STATIONS.cauldron.x, me.y - E.STATIONS.cauldron.y) <= 135 ||
      Math.hypot(me.x - E.STATIONS.mandrake.x, me.y - E.STATIONS.mandrake.y) <= 135;
    const nearFloo = E.FLOO_NETWORK.some(f => Math.hypot(me.x - f.x, me.y - f.y) <= 95);

    if ((me.faction === 'death_eater' || me.roleId === 'peeves') && nearCaulOrMandrake) {
      $('act-special').hidden = false;
      $('act-special-label').textContent = '🍄 Bỏ Độc Ẩn Danh!';
    } else if ((me.faction === 'death_eater' || me.roleId === 'weasley_twin') && (nearFloo || me.inFloo)) {
      $('act-special').hidden = false;
      $('act-special-label').textContent = me.inFloo ? '🔥 Nhảy Sang Lò Kế / Ra' : '🔥 Chui Lò Sưởi Floo';
    } else {
      $('act-special').hidden = true;
    }
  }

  function renderSurveillancePanel(viewType) {
    const panel = $('surveillance-panel');
    const title = $('surv-title');
    const body = $('surv-body');
    panel.hidden = false;

    const sig = JSON.stringify({
      viewType,
      mc: viewType === 'marauder' ? state.marauderCounts : null,
      vl: viewType === 'vitals' ? state.vitalsList : null
    });
    if (sig === lastSurvSig) return;
    lastSurvSig = sig;
    body.replaceChildren();

    if (viewType === 'marauder' && state.marauderCounts) {
      title.textContent = '🗺️ Bản Đồ Đạo Tặc (Số bước chân ẩn danh theo phòng)';
      const grid = document.createElement('div');
      grid.className = 'marauder-grid';
      for (const rm of E.ROOMS) {
        const card = document.createElement('div');
        card.className = 'marauder-room';
        const st = document.createElement('strong');
        st.textContent = rm.name;
        const cnt = state.marauderCounts[rm.id] || 0;
        const sp = document.createElement('span');
        sp.textContent = cnt > 0 ? `👣 ${cnt} phù thủy` : 'Trống';
        card.append(st, sp);
        grid.appendChild(card);
      }
      body.appendChild(grid);
    } else if (viewType === 'vitals' && state.vitalsList) {
      title.textContent = '⏳ Đồng Hồ Cát Sinh Mệnh (Bệnh Thất)';
      const grid = document.createElement('div');
      grid.className = 'vote-grid';
      for (const v of state.vitalsList) {
        const row = document.createElement('div');
        row.className = 'suspect-card' + (v.alive ? '' : ' dead');
        const left = document.createElement('div');
        left.className = 'suspect-info';
        const thumb = makePortraitCanvas(v);
        const nameSpan = document.createElement('strong');
        nameSpan.textContent = v.name;
        left.append(thumb, nameSpan);
        const statusSpan = document.createElement('span');
        statusSpan.textContent = v.alive ? '🟢 Sống' : '🗿 Hóa Đá';
        row.append(left, statusSpan);
        grid.appendChild(row);
      }
      body.appendChild(grid);
    } else if (viewType === 'portraits') {
      title.textContent = '🖼️ Tranh Chân Dung Canh Gác (Mắt tranh đang phát sáng vàng!)';
      const note = document.createElement('p');
      note.className = 'mode-hint';
      note.textContent = 'Đang truyền hình ảnh trực tiếp từ 4 ngã tư hành lang lên màn hình 3D của bạn! Lưu ý: Kẻ gian nhìn thấy mắt tranh phát sáng vàng sẽ biết có người đang theo dõi.';
      body.appendChild(note);
    }
  }

  function renderChatList(container, items) {
    if (!container) return;
    container.replaceChildren();
    for (const msg of items) {
      const div = document.createElement('div');
      div.className = 'chat-line';
      if (msg.badge) {
        const b = document.createElement('span');
        b.className = 'chat-badge';
        b.textContent = msg.badge;
        div.appendChild(b);
      }
      const author = document.createElement('strong');
      author.style.color = msg.color || '#fde68a';
      author.textContent = `${msg.senderName}: `;
      const txt = document.createElement('span');
      txt.textContent = msg.text;
      div.append(author, txt);
      container.appendChild(div);
    }
    container.scrollTop = container.scrollHeight;
  }

  function renderMeetingOverlay(me, isSpectator) {
    const m = state.meeting;
    $('meeting-badge').textContent = m.type === 'body' ? '📢 PHÁT HIỆN TƯỢNG HÓA ĐÁ' : '🔔 TRIỆU TẬP TỪ CỐC LỬA';
    $('meeting-title').textContent = m.type === 'body'
      ? `${m.callerName} báo án tượng của ${m.victimName} tại ${m.bodyRoomName}!`
      : `${m.callerName} triệu tập Họp Khẩn Cấp tại Đại Sảnh Đường!`;
    $('meeting-timer').textContent = `${m.secondsLeft}s`;

    // Seer Private Forensic Note
    if (m.forensicHint) {
      $('seer-clue-banner').hidden = false;
      $('seer-clue-banner').textContent = `🔮 Thấu Thị Tiên Tri: Tượng của ${m.forensicHint.victimName} bị hạ cách lúc báo án khoảng ${m.forensicHint.ageSec}s · Dấu vết hung thủ phóng về hướng ${m.forensicHint.compass}!`;
    } else {
      $('seer-clue-banner').hidden = true;
    }

    if (m.phase === 'tally' && m.resultText) {
      $('meeting-result-banner').hidden = false;
      $('meeting-result-banner').textContent = m.resultText;
    } else {
      $('meeting-result-banner').hidden = true;
    }

    // Populate Quick-Accuse dropdowns if empty or player count changed
    const qaPlayer = $('qa-player');
    if (qaPlayer.options.length !== state.players.length) {
      qaPlayer.replaceChildren();
      for (const p of state.players) {
        const opt = document.createElement('option');
        opt.value = p.name;
        opt.textContent = p.name;
        qaPlayer.appendChild(opt);
      }
    }
    const qaRoom = $('qa-room');
    if (!qaRoom.options.length) {
      for (const rm of E.ROOMS) {
        const opt = document.createElement('option');
        opt.value = rm.name;
        opt.textContent = rm.name;
        qaRoom.appendChild(opt);
      }
    }

    // Suspect Voting Grid
    const canVote = Boolean(me && me.alive && !isSpectator && m.phase === 'discuss_vote' && !m.myVote);
    $('vote-skip-btn').disabled = !canVote;
    $('vote-status-hint').textContent = m.myVote
      ? '✅ Bạn đã bỏ phiếu — đang chờ kiểm phiếu...'
      : !me || !me.alive
        ? '👻 Hồn Ma chỉ quan sát phiên bỏ phiếu'
        : 'Hãy chọn 1 nghi phạm hoặc Bỏ Phiếu Trắng';

    // Tally counts if revealed
    const tallyCounts = {};
    if (m.votes) {
      for (const target of Object.values(m.votes)) {
        tallyCounts[target] = (tallyCounts[target] || 0) + 1;
      }
    }

    const voteSig = JSON.stringify({
      phase: m.phase,
      myVote: m.myVote,
      votedIds: m.votedIds,
      votes: m.votes,
      canVote,
      players: state.players.map(p => [p.id, p.name, p.alive, p.robeColor, p.house])
    });

    if (voteSig !== lastVoteGridSig) {
      lastVoteGridSig = voteSig;
      const grid = $('vote-grid');
      grid.replaceChildren();
      for (const p of state.players) {
        const card = document.createElement('div');
        card.className = 'suspect-card' + (!p.alive ? ' dead' : '') + (m.myVote === p.id ? ' voted-me' : '');

        const left = document.createElement('div');
        left.className = 'suspect-info';
        const thumb = makePortraitCanvas(p);
        const nm = document.createElement('strong');
        const votedMark = (m.votedIds || []).includes(p.id) ? ' ✉️' : '';
        nm.textContent = `${p.name}${votedMark}`;
        left.append(thumb, nm);

        card.appendChild(left);

        if (m.votes && tallyCounts[p.id]) {
          const badge = document.createElement('span');
          badge.className = 'pill-badge';
          badge.textContent = `${tallyCounts[p.id]} phiếu`;
          card.appendChild(badge);
        } else if (p.alive && canVote && (!me || p.id !== me.id)) {
          const vBtn = document.createElement('button');
          vBtn.type = 'button';
          vBtn.className = 'vote-btn';
          vBtn.textContent = 'Vote';
          vBtn.addEventListener('click', () => sendAction({ type: 'vote', targetId: p.id }));
          card.appendChild(vBtn);
        } else if (!p.alive) {
          const deadLbl = document.createElement('small');
          deadLbl.textContent = '🗿 Đã loại';
          card.appendChild(deadLbl);
        }

        grid.appendChild(card);
      }
    }

    const cItems = state.chatLog || [];
    const cSig = `${cItems.length}:${cItems.length ? cItems[cItems.length - 1].id || cItems[cItems.length - 1].text : ''}`;
    if (cSig !== lastChatSig) {
      lastChatSig = cSig;
      renderChatList($('chat-log'), cItems);
    }
  }

  function renderEndResult() {
    const titleMap = {
      student: '🏆 PHE HỌC SINH BẢO VỆ THÀNH CÔNG HOGWARTS!',
      death_eater: '🐍 TỬ THẦN THỰC TỬ CHIẾM ĐOẠT LÂU ĐÀI!',
      peeves: '🃏 YÊU TINH PEEVES LỪA CẢ ĐẠI SẢNH ĐƯỜNG THẮNG ĐỘC LẬP!',
      soul_thief: '👻 KẺ TRỘM HỒN THU THẬP ĐỦ LINH HỒN THẮNG ĐỘC LẬP!'
    };
    $('result-title').textContent = titleMap[state.winner] || 'KẾT THÚC VÁN ĐẤU';
    $('result-reason').textContent = state.winReason || '';

    const rSig = JSON.stringify({
      winner: state.winner,
      winnerIds: state.winnerIds,
      players: (state.players || []).map(p => [p.id, p.name, p.roleId, p.robeColor, p.house])
    });
    if (rSig !== lastResultSig) {
      lastResultSig = rSig;
      const roster = $('result-roster');
      roster.replaceChildren();
      for (const p of state.players || []) {
        const rSpec = E.ROLES[p.roleId] || E.ROLES.student;
        const card = document.createElement('div');
        card.className = 'suspect-card';
        card.style.borderColor = (state.winnerIds || []).includes(p.id) ? '#fbbf24' : 'rgba(148,163,184,0.22)';

        const info = document.createElement('div');
        info.className = 'suspect-info';
        const thumb = makePortraitCanvas({ ...p, alive: true });
        const txt = document.createElement('div');
        const nEl = document.createElement('strong');
        nEl.textContent = p.name;
        const rEl = document.createElement('div');
        rEl.style.fontSize = '0.76rem';
        rEl.style.color = rSpec.color;
        rEl.textContent = `${rSpec.icon} ${rSpec.name}`;
        txt.append(nEl, rEl);
        info.append(thumb, txt);
        card.appendChild(info);
        roster.appendChild(card);
      }
    }

    $('play-again-btn').hidden = Boolean(session && session.isOnline && session.id !== state.host);
  }

  // ==========================================================================
  // INPUT HANDLING (WASD + MOUSE AIM + HOTKEYS + VIRTUAL JOYSTICK)
  // ==========================================================================
  function currentMovePayload() {
    if (joyVec.active) {
      return { moveX: Number(joyVec.x.toFixed(3)), moveY: Number(joyVec.y.toFixed(3)) };
    }
    let mx = 0;
    let my = 0;
    if (keysHeld.left) mx -= 1;
    if (keysHeld.right) mx += 1;
    if (keysHeld.up) my -= 1;
    if (keysHeld.down) my += 1;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    return { moveX: mx, moveY: my, left: keysHeld.left, right: keysHeld.right, up: keysHeld.up, down: keysHeld.down };
  }

  function isTypingInField() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function bindInputs() {
    window.addEventListener('keydown', e => {
      if (isTypingInField()) return;
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keysHeld.left = true;
      else if (k === 'd' || e.key === 'ArrowRight') keysHeld.right = true;
      else if (k === 'w' || e.key === 'ArrowUp') keysHeld.up = true;
      else if (k === 's' || e.key === 'ArrowDown') keysHeld.down = true;
      else if (k === 'e') sendAction({ type: 'interact' });
      else if (e.code === 'Space') {
        e.preventDefault();
        sendAction({ type: 'depulso', angle: aimAngle });
      } else if (k === 'q') {
        const me = state && (state.players || []).find(p => session && p.id === session.id);
        if (me && !me.alive) sendAction({ type: 'ghost_power' });
        else sendAction({ type: 'role_ability' });
      } else if (k === 'k') {
        sendAction({ type: 'kill' });
      } else if (k === 'f') {
        triggerSpecialContextAction();
      } else if (k === 'r') {
        sendAction({ type: 'report' });
      } else if (k === 'x') {
        const me = state && (state.players || []).find(p => session && p.id === session.id);
        if (me && me.faction === 'death_eater') {
          $('sabotage-menu').hidden = !$('sabotage-menu').hidden;
        }
      } else if (e.key === 'Escape') {
        $('sabotage-menu').hidden = true;
        if (state && state.phase === 'roam') sendAction({ type: 'close_view' });
      }
    });

    window.addEventListener('keyup', e => {
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') keysHeld.left = false;
      else if (k === 'd' || e.key === 'ArrowRight') keysHeld.right = false;
      else if (k === 'w' || e.key === 'ArrowUp') keysHeld.up = false;
      else if (k === 's' || e.key === 'ArrowDown') keysHeld.down = false;
    });

    const stage = $('stage-box');
    if (stage) {
      stage.addEventListener('pointermove', e => {
        const rect = stage.getBoundingClientRect();
        const dx = e.clientX - (rect.left + rect.width * 0.5);
        const dy = e.clientY - (rect.top + rect.height * 0.5);
        if (Math.hypot(dx, dy) > 12) {
          aimAngle = Math.atan2(dy, dx);
        }
      });
    }

    // Mobile Virtual Joystick
    const joyBase = $('joystick-base');
    const joyStick = $('joystick-stick');
    if (joyBase && joyStick) {
      const updateStick = e => {
        const r = joyBase.getBoundingClientRect();
        const cx = r.left + r.width * 0.5;
        const cy = r.top + r.height * 0.5;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const maxR = 36;
        const d = Math.hypot(dx, dy);
        if (d > maxR) {
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
        joyVec.x = dx / maxR;
        joyVec.y = dy / maxR;
        if (d > 8) aimAngle = Math.atan2(dy, dx);
      };

      joyBase.addEventListener('pointerdown', e => {
        joyVec.active = true;
        joyBase.setPointerCapture(e.pointerId);
        updateStick(e);
      });
      joyBase.addEventListener('pointermove', e => {
        if (joyVec.active) updateStick(e);
      });
      const resetStick = () => {
        joyVec.active = false;
        joyVec.x = 0;
        joyVec.y = 0;
        joyStick.style.transform = 'translate(0px, 0px)';
      };
      joyBase.addEventListener('pointerup', resetStick);
      joyBase.addEventListener('pointercancel', resetStick);
    }
  }

  function triggerSpecialContextAction() {
    if (!state || !session) return;
    const me = (state.players || []).find(p => p.id === session.id);
    if (!me) return;
    const nearCaulOrMandrake =
      Math.hypot(me.x - E.STATIONS.cauldron.x, me.y - E.STATIONS.cauldron.y) <= 135 ||
      Math.hypot(me.x - E.STATIONS.mandrake.x, me.y - E.STATIONS.mandrake.y) <= 135;
    if ((me.faction === 'death_eater' || me.roleId === 'peeves') && nearCaulOrMandrake) {
      sendAction({ type: 'poison' });
    } else {
      sendAction({ type: 'floo', cycle: Boolean(me.inFloo) });
    }
  }

  // ==========================================================================
  // RESIZE & MAIN ANIMATION LOOP
  // ==========================================================================
  function resizeCanvases() {
    const stage = $('stage-box');
    const c2d = $('game');
    const c3d = $('game-3d');
    if (!stage || !c2d) return;
    const w = Math.max(320, stage.clientWidth || 1200);
    const h = Math.max(260, stage.clientHeight || 680);
    c2d.width = w;
    c2d.height = h;
    if (Renderer3D) {
      Renderer3D.init(c3d);
      Renderer3D.resize(w, h);
    }
  }

  function frameLoop(nowMs) {
    if (!lastFrameMs) lastFrameMs = nowMs;
    const dtMs = Math.min(100, Math.max(0, nowMs - lastFrameMs));
    lastFrameMs = nowMs;

    const move = currentMovePayload();

    // Local 60 Hz authoritative simulation with AI Wizards
    if (localRoom && session && !session.isOnline && localRoom.status === 'playing') {
      const human = localRoom.players.find(p => p.id === session.id);
      if (human) human.keys = move;

      simAccumMs += dtMs;
      let stepped = false;
      while (simAccumMs >= STEP_MS) {
        E.tick(localRoom);
        simAccumMs -= STEP_MS;
        stepped = true;
      }
      if (stepped) {
        receiveState(E.snapshot(localRoom, session.id));
      }
    } else if (session && session.isOnline && session.role !== 'spectator' && state && state.status === 'playing' && state.phase === 'roam') {
      if (nowMs - lastInputPushAt > 55) {
        lastInputPushAt = nowMs;
        apiPost('input', {
          code: session.code,
          id: session.id,
          token: session.token,
          ...move
        }).catch(() => {});
      }
    }

    if (state && state.status !== 'lobby' && Renderer3D) {
      Renderer3D.init($('game-3d'));
      Renderer3D.render(state, session ? session.id : null, $('game'), nowMs * 0.001);
    }

    requestAnimationFrame(frameLoop);
  }

  // ==========================================================================
  // BOOTSTRAP UI LISTENERS
  // ==========================================================================
  function initUI() {
    $('player-name').value = profile.name;
    $('house-select').value = String(profile.house);
    $('player-name').addEventListener('input', saveProfileInputs);
    $('house-select').addEventListener('change', saveProfileInputs);
    renderSwatches();
    setupModernDialogs();
    bindInputs();

    $('solo-bot-count').addEventListener('input', e => {
      $('solo-count-label').textContent = `${e.target.value} Phù Thủy`;
    });
    $('online-max-count').addEventListener('input', e => {
      $('online-count-label').textContent = `${e.target.value} Phù Thủy`;
    });

    $('solo-tab').addEventListener('click', () => {
      $('solo-tab').classList.add('active');
      $('online-tab').classList.remove('active');
      $('solo-tab').setAttribute('aria-selected', 'true');
      $('online-tab').setAttribute('aria-selected', 'false');
      $('solo-setup').hidden = false;
      $('online-setup').hidden = true;
    });

    $('online-tab').addEventListener('click', () => {
      $('online-tab').classList.add('active');
      $('solo-tab').classList.remove('active');
      $('online-tab').setAttribute('aria-selected', 'true');
      $('solo-tab').setAttribute('aria-selected', 'false');
      $('online-setup').hidden = false;
      $('solo-setup').hidden = true;
      refreshOpenRooms();
    });

    $('local-start').addEventListener('click', startLocalMatch);
    $('online-create').addEventListener('click', createOnlineRoom);
    $('online-join').addEventListener('click', () => joinOnlineRoom(null, false));
    $('online-spectate').addEventListener('click', () => joinOnlineRoom(null, true));
    $('refresh-rooms-btn').addEventListener('click', refreshOpenRooms);

    $('host-start-btn').addEventListener('click', () => {
      if (!session || !session.isOnline) return;
      const targetCount = Number(($('online-max-count') && $('online-max-count').value) || 8);
      const fillBots = Boolean($('online-fill-bots') && $('online-fill-bots').checked);
      apiPost('start', {
        code: session.code,
        id: session.id,
        token: session.token,
        targetCount,
        fillBots
      }).catch(err => showLobbyError(err.message));
    });

    $('leave-lobby-btn').addEventListener('click', () => closeOnlineSession(true));
    $('leave-match-btn').addEventListener('click', () => closeOnlineSession(true));

    // Header Modals & Audio
    $('open-wardrobe').addEventListener('click', () => {
      const d = $('wardrobe-dialog');
      if (d && typeof d.showModal === 'function') d.showModal();
    });
    $('help-btn').addEventListener('click', () => {
      const d = $('guide-dialog');
      if (d && typeof d.showModal === 'function') d.showModal();
    });
    $('sound-btn').addEventListener('click', () => {
      if (!AudioFX) return;
      const on = AudioFX.toggle();
      $('sound-btn').textContent = on ? '🔊' : '♫';
    });

    // Action Deck Clicks
    $('act-interact').addEventListener('click', () => sendAction({ type: 'interact' }));
    $('act-depulso').addEventListener('click', () => sendAction({ type: 'depulso', angle: aimAngle }));
    $('act-role').addEventListener('click', () => {
      const me = state && (state.players || []).find(p => session && p.id === session.id);
      if (me && !me.alive) sendAction({ type: 'ghost_power' });
      else sendAction({ type: 'role_ability' });
    });
    $('act-kill').addEventListener('click', () => sendAction({ type: 'kill' }));
    $('act-special').addEventListener('click', triggerSpecialContextAction);
    $('act-report').addEventListener('click', () => sendAction({ type: 'report' }));
    $('act-sabotage').addEventListener('click', () => {
      $('sabotage-menu').hidden = !$('sabotage-menu').hidden;
    });
    $('close-sab-btn').addEventListener('click', () => {
      $('sabotage-menu').hidden = true;
    });
    $('close-surv-btn').addEventListener('click', () => sendAction({ type: 'close_view' }));

    for (const btn of document.querySelectorAll('.sab-btn')) {
      btn.addEventListener('click', () => {
        const sabId = btn.getAttribute('data-sab');
        const me = state && (state.players || []).find(p => session && p.id === session.id);
        sendAction({
          type: 'sabotage',
          sabotageId: sabId,
          targetRoom: me && me.currentRoom ? me.currentRoom : 'great_hall'
        });
        $('sabotage-menu').hidden = true;
      });
    }

    // Meeting Voting, Quick-Accuse & IME-Safe Chat
    $('vote-skip-btn').addEventListener('click', () => sendAction({ type: 'vote', targetId: 'skip' }));

    $('qa-send-btn').addEventListener('click', () => {
      const intent = $('qa-intent').value;
      const target = $('qa-player').value;
      const rm = $('qa-room').value;
      let text = '';
      if (intent === 'NGHI NGỜ') text = `Mình cực kỳ nghi ${target} khả nghi quanh khu ${rm}!`;
      else if (intent === 'NHÂN CHỨNG') text = `Mình nhìn thấy ${target} có mặt tại ${rm}!`;
      else text = `Mình đi làm bài tập chung với ${target} ở ${rm}, tạm bảo lãnh nhé!`;
      sendAction({ type: 'chat', badge: intent, text });
    });

    const chatForm = $('chat-form');
    const chatInput = $('chat-input');
    bindIMESafeEnterSubmit(chatInput, chatForm);
    chatForm.addEventListener('submit', e => {
      e.preventDefault();
      const val = chatInput.value.trim();
      if (!val) return;
      sendAction({ type: 'chat', text: val });
      chatInput.value = '';
    });

    $('ghost-chat-toggle').addEventListener('click', () => {
      $('ghost-chat-panel').hidden = !$('ghost-chat-panel').hidden;
    });
    $('close-ghost-chat').addEventListener('click', () => {
      $('ghost-chat-panel').hidden = true;
    });
    const ghostForm = $('ghost-chat-form');
    const ghostInput = $('ghost-chat-input');
    bindIMESafeEnterSubmit(ghostInput, ghostForm);
    ghostForm.addEventListener('submit', e => {
      e.preventDefault();
      const val = ghostInput.value.trim();
      if (!val) return;
      sendAction({ type: 'chat', text: val });
      ghostInput.value = '';
    });

    // End Screen Buttons
    $('play-again-btn').addEventListener('click', () => {
      if (localRoom && session && !session.isOnline) {
        startLocalMatch();
      } else if (session && session.isOnline) {
        apiPost('retry', { code: session.code, id: session.id, token: session.token }).catch(() => {});
      }
    });
    $('back-lobby-btn').addEventListener('click', () => {
      if (session && session.isOnline) {
        if (state && session.id === state.host) {
          apiPost('lobby', { code: session.code, id: session.id, token: session.token }).catch(() => {});
        } else {
          closeOnlineSession(true);
        }
      } else {
        closeOnlineSession(false);
      }
    });

    window.addEventListener('resize', resizeCanvases);
    resizeCanvases();
    requestAnimationFrame(frameLoop);
  }

  initUI();
})();
