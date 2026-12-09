// HOGWARTS BOOM ONLINE — Standalone Diagon Alley Store Page Controller (v17.4: Wizards · Balloon Skins · Footstep Trails · Vault · Signed Entitlements)
import { CHARACTERS, CHAR_BY_ID } from '../shared/catalog.mjs';
import {
  RARITY_META,
  STORE_OFFER_BY_ID,
  GALLEON_PACKS,
  GALLEON_PACK_BY_ID,
  BALLOON_SKINS,
  BALLOON_SKIN_BY_ID,
  TRAIL_SKINS,
  TRAIL_SKIN_BY_ID,
  isCharacterUnlocked,
  isBalloonUnlocked,
  isTrailUnlocked,
  getOrderedRosterForDock
} from '../shared/store-catalog.mjs';
import {
  loadStoreState,
  saveStoreState,
  reconcileServerStoreState,
  saveSelectedCharId,
  saveSelectedBalloonId,
  saveSelectedTrailId,
  buyCharacterInStore,
  buyBalloonSkinInStore,
  buyTrailSkinInStore,
  topUpGalleonPack,
  enqueueStoreSync,
  waitForStoreSync
} from './store-manager.js';
import { playSharedUiChime, loadAudioPrefs, saveAudioPrefs } from './audio.js';

const ASSET_VER = '17.6';
const CLASSIC_PORTRAIT_IDS = new Set(['harry', 'hermione', 'ron', 'draco', 'luna', 'hagrid']);

const ULT_ICONS = Object.freeze({
  apparate: '🌀',
  patronus: '✨',
  protego: '🛡️',
  fiendfyre: '🔥',
  leviosa: '🌪️'
});

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPortraitSrc(charId) {
  const base = CLASSIC_PORTRAIT_IDS.has(charId)
    ? `./assets/portraits/${encodeURIComponent(charId)}.webp`
    : `./assets/chars/${encodeURIComponent(charId)}_portrait.webp`;
  return `${base}?v=${ASSET_VER}`;
}

function playSuccessChime() {
  playSharedUiChime('store');
}

// Serialized server Store Entitlement sync (FIFO queue prevents topup->buy races & syncs F2P unlocks online!)
function syncServerStoreEndpoint(endpoint, body = {}) {
  return enqueueStoreSync(endpoint, body);
}

/**
 * Draws a crisp procedural 2D preview of a Balloon Skin (glossy tinted water balloon + mini cross-splash + emblem).
 */
function drawBalloonPreviewCanvas(canvas, skin) {
  if (!canvas || !skin) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.52;

  // Mini water-cross splash preview behind balloon
  const armLen = Math.min(w, h) * 0.42;
  const armHalf = Math.min(w, h) * 0.095;
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = skin.splashFoam || '#ffffff';
  ctx.beginPath();
  ctx.roundRect(cx - armLen, cy - armHalf - 3, armLen * 2, (armHalf + 3) * 2, armHalf + 3);
  ctx.roundRect(cx - armHalf - 3, cy - armLen * 0.84, (armHalf + 3) * 2, armLen * 1.68, armHalf + 3);
  ctx.fill();

  const stops = skin.splashStops || ['#0284c7', '#06b6d4', '#38f2ff'];
  const sg = ctx.createRadialGradient(cx, cy, 4, cx, cy, armLen);
  sg.addColorStop(0, stops[2] || '#38f2ff');
  sg.addColorStop(0.55, stops[1] || '#06b6d4');
  sg.addColorStop(1, stops[0] || '#0284c7');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.roundRect(cx - armLen + 3, cy - armHalf, (armLen - 3) * 2, armHalf * 2, armHalf);
  ctx.roundRect(cx - armHalf, cy - armLen * 0.84 + 3, armHalf * 2, (armLen * 0.84 - 3) * 2, armHalf);
  ctx.fill();
  ctx.restore();

  // Soft pedestal shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 31, 25, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ambient aura glow
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 44);
  glow.addColorStop(0, skin.ringGlow || 'rgba(56,189,248,0.45)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.fill();

  // Golden Snitch wings behind balloon
  if (skin.emblem === 'wings') {
    ctx.save();
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + side * 24, cy - 6);
      ctx.scale(side, 1);
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(18, -14, 30, -8);
      ctx.quadraticCurveTo(22, 4, 15, 7);
      ctx.quadraticCurveTo(8, 12, 0, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Balloon knot at top
  const bodyColor = stops[1] || '#06b6d4';
  const darkRim = stops[0] || '#0284c7';
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy - 28);
  ctx.lineTo(cx + 7, cy - 28);
  ctx.lineTo(cx + 3, cy - 22);
  ctx.lineTo(cx - 3, cy - 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main glossy water balloon orb
  const orbR = 27;
  const bg = ctx.createRadialGradient(cx - 10, cy - 10, 3, cx, cy + 4, orbR + 6);
  bg.addColorStop(0, skin.splashFlash || '#e0f2fe');
  bg.addColorStop(0.32, stops[2] || '#38f2ff');
  bg.addColorStop(0.72, bodyColor);
  bg.addColorStop(1, darkRim);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, orbR, orbR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Crisp Boom Online candy double specular highlights
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.ellipse(cx - 10, cy - 9, 8.2, 4.2, -0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx - 1, cy - 15, 3.4, 2.0, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle skin emblem details
  ctx.save();
  if (skin.emblem === 'snowflake') {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let a = 0; a < 3; a++) {
      const ang = (a * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * -10, cy + 4 + Math.sin(ang) * -10);
      ctx.lineTo(cx + Math.cos(ang) * 10, cy + 4 + Math.sin(ang) * 10);
      ctx.stroke();
    }
  } else if (skin.emblem === 'flame') {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.quadraticCurveTo(cx + 10, cy + 2, cx, cy + 14);
    ctx.quadraticCurveTo(cx - 10, cy + 2, cx, cy - 10);
    ctx.fill();
  } else if (skin.emblem === 'fangs') {
    ctx.fillStyle = '#ecfdf5';
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 1);
    ctx.lineTo(cx - 4, cy + 12);
    ctx.lineTo(cx - 1, cy - 1);
    ctx.moveTo(cx + 1, cy - 1);
    ctx.lineTo(cx + 4, cy + 12);
    ctx.lineTo(cx + 9, cy - 1);
    ctx.fill();
  } else if (skin.emblem === 'petal') {
    ctx.fillStyle = '#fff1f2';
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5 - Math.PI * 0.5;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(ang) * 6.5, cy + 4 + Math.sin(ang) * 6.5, 4.5, 2.6, ang, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (skin.emblem === 'rune') {
    ctx.strokeStyle = '#f3e8ff';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 9.5, 0, Math.PI * 2);
    ctx.moveTo(cx, cy - 5.5);
    ctx.lineTo(cx + 8, cy + 9);
    ctx.lineTo(cx - 8, cy + 9);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawMiniStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a rich procedural 2D preview of a Footstep Trail sweeping across a Hogwarts stone floor!
 */
function drawTrailPreviewCanvas(canvas, trail) {
  if (!canvas || !trail) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle floor grid perspective lines
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < w; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, 14);
    ctx.lineTo(gx, h - 14);
    ctx.stroke();
  }
  for (let gy = 22; gy < h; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(14, gy);
    ctx.lineTo(w - 14, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Flowing ribbon glow along S-curve path
  const pts = [];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = 22 + t * (w - 48);
    const y = h * 0.56 + Math.sin(t * Math.PI * 1.9) * 18;
    pts.push({ x, y, t });
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = trail.puffColor || 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();

  const colors = trail.colors || ['#ffffff'];
  pts.forEach((p, i) => {
    const col = colors[i % colors.length];
    const jitterY = ((i % 3) - 1) * 7;
    const size = 4.5 + p.t * 5.2;
    ctx.save();
    ctx.globalAlpha = 0.32 + p.t * 0.68;
    if (trail.shape === 'star') {
      drawMiniStar(ctx, p.x, p.y + jitterY, size, col);
    } else if (trail.shape === 'coin') {
      ctx.fillStyle = col;
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + jitterY, size * 0.72, size * 0.85, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (i % 3 === 0) drawMiniStar(ctx, p.x + 4, p.y + jitterY - 8, 4.5, '#ffffff');
    } else if (trail.shape === 'feather') {
      ctx.translate(p.x, p.y + jitterY);
      ctx.rotate(-0.45 + (i % 3) * 0.2);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 1.15, size * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (trail.shape === 'confetti') {
      ctx.translate(p.x, p.y + jitterY);
      ctx.rotate(i * 0.7);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(-size * 0.65, -size * 0.4, size * 1.3, size * 0.8, 2);
      ctx.fill();
    } else {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y + jitterY, size * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // Glowing wizard marker at front of path
  const head = pts[pts.length - 1];
  const hg = ctx.createRadialGradient(head.x, head.y, 2, head.x, head.y, 16);
  hg.addColorStop(0, '#ffffff');
  hg.addColorStop(0.5, trail.accent || '#38bdf8');
  hg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
  ctx.fill();
}

const el = {
  ownedPill: document.getElementById('store-owned-pill'),
  walletAmount: document.getElementById('store-wallet-amount'),
  btnVaultJump: document.getElementById('btn-store-vault-jump'),
  tablist: document.getElementById('store-tablist'),
  wizardSubbar: document.getElementById('store-wizard-subbar'),
  statusFilters: document.getElementById('store-status-filters'),
  houseFilters: document.getElementById('store-house-filters'),
  wizardsPanel: document.getElementById('store-wizards-panel'),
  wizardGrid: document.getElementById('store-wizard-grid'),
  balloonsPanel: document.getElementById('store-balloons-panel'),
  balloonGrid: document.getElementById('store-balloon-grid'),
  equippedBalloonPill: document.getElementById('store-equipped-balloon-pill'),
  trailsPanel: document.getElementById('store-trails-panel'),
  trailGrid: document.getElementById('store-trail-grid'),
  equippedTrailPill: document.getElementById('store-equipped-trail-pill'),
  vaultPanel: document.getElementById('store-vault-panel'),
  vaultGrid: document.getElementById('store-vault-grid'),
  toast: document.getElementById('store-toast'),
  dialog: document.getElementById('store-purchase-dialog'),
  dialogTitle: document.getElementById('store-dialog-title'),
  dialogBody: document.getElementById('store-dlg-body'),
  btnDlgClose: document.getElementById('btn-store-dlg-close'),
  btnDlgVault: document.getElementById('btn-store-dlg-vault'),
  btnDlgConfirm: document.getElementById('btn-store-dlg-confirm')
};

const state = {
  store: loadStoreState(),
  tab: 'wizards', // 'wizards' | 'balloons' | 'trails' | 'vault'
  wfilter: 'all', // 'all' | 'locked' | 'owned' | 'legendary' | 'epic_rare'
  house: 'all',
  pendingDialog: null,
  toastTimer: null
};

function showToast(msg, kind = 'success') {
  if (!el.toast) return;
  el.toast.textContent = msg;
  el.toast.classList.toggle('warn', kind === 'warn');
  el.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 3400);
}

function syncHeaderUI() {
  const bal = (state.store.galleons || 0).toLocaleString('vi-VN');
  const ownedWizards = state.store.unlockedChars.length;
  const lockedWizards = Math.max(0, CHARACTERS.length - ownedWizards);
  const ownedBalloons = state.store.unlockedBalloons.length;
  const ownedTrails = state.store.unlockedTrails.length;

  if (el.walletAmount) el.walletAmount.textContent = bal;
  if (el.ownedPill) el.ownedPill.textContent = `🔓 ${ownedWizards} / ${CHARACTERS.length} PHÙ THỦY`;

  if (el.tablist) {
    const tWiz = el.tablist.querySelector('[data-store-tab="wizards"]');
    const tBal = el.tablist.querySelector('[data-store-tab="balloons"]');
    const tTrl = el.tablist.querySelector('[data-store-tab="trails"]');
    if (tWiz) tWiz.textContent = `🧙 Phù Thủy (${ownedWizards}/${CHARACTERS.length})`;
    if (tBal) tBal.textContent = `🎈 Skin Bóng Nước (${ownedBalloons}/${BALLOON_SKINS.length})`;
    if (tTrl) tTrl.textContent = `✨ Vệt Bước Chân (${ownedTrails}/${TRAIL_SKINS.length})`;
  }

  if (el.statusFilters) {
    const fAll = el.statusFilters.querySelector('[data-wfilter="all"]');
    const fLocked = el.statusFilters.querySelector('[data-wfilter="locked"]');
    const fOwned = el.statusFilters.querySelector('[data-wfilter="owned"]');
    if (fAll) fAll.textContent = `Tất cả (${CHARACTERS.length})`;
    if (fLocked) fLocked.textContent = `🔒 Chưa mở (${lockedWizards})`;
    if (fOwned) fOwned.textContent = `✅ Đã sở hữu (${ownedWizards})`;
    el.statusFilters.querySelectorAll('.store-house-chip').forEach((chip) => {
      const active = chip.dataset.wfilter === state.wfilter;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  if (el.houseFilters) {
    el.houseFilters.querySelectorAll('.store-house-chip').forEach((chip) => {
      const active = chip.dataset.house === state.house;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  const eqBalloon = BALLOON_SKIN_BY_ID[state.store.selectedBalloonId] || BALLOON_SKINS[0];
  if (el.equippedBalloonPill && eqBalloon) {
    el.equippedBalloonPill.textContent = `${eqBalloon.emoji} Đang dùng: ${eqBalloon.name}`;
  }
  const eqTrail = TRAIL_SKIN_BY_ID[state.store.selectedTrailId] || TRAIL_SKINS[0];
  if (el.equippedTrailPill && eqTrail) {
    el.equippedTrailPill.textContent = `${eqTrail.emoji} Đang dùng: ${eqTrail.name}`;
  }
}

function setTab(rawTabId) {
  const wizardFilterAliases = new Set(['all', 'locked', 'owned', 'legendary', 'epic_rare']);
  let nextTab = rawTabId;
  if (wizardFilterAliases.has(rawTabId)) {
    state.wfilter = rawTabId;
    nextTab = 'wizards';
  }
  const validTabs = new Set(['wizards', 'balloons', 'trails', 'vault']);
  state.tab = validTabs.has(nextTab) ? nextTab : 'wizards';

  if (el.tablist) {
    const tabs = [...el.tablist.querySelectorAll('[role="tab"]')];
    for (const tab of tabs) {
      const active = tab.dataset.storeTab === state.tab;
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
      if (active) tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }

  if (el.wizardSubbar) el.wizardSubbar.hidden = state.tab !== 'wizards';
  if (el.wizardsPanel) el.wizardsPanel.hidden = state.tab !== 'wizards';
  if (el.balloonsPanel) el.balloonsPanel.hidden = state.tab !== 'balloons';
  if (el.trailsPanel) el.trailsPanel.hidden = state.tab !== 'trails';
  if (el.vaultPanel) el.vaultPanel.hidden = state.tab !== 'vault';
  renderPage();
}

function renderWizards() {
  if (!el.wizardGrid) return;
  const balance = state.store.galleons || 0;
  const ordered = getOrderedRosterForDock(state.store);
  const filtered = ordered.filter((c) => {
    const unlocked = isCharacterUnlocked(state.store, c.id);
    const offer = STORE_OFFER_BY_ID[c.id];
    if (state.wfilter === 'locked' && unlocked) return false;
    if (state.wfilter === 'owned' && !unlocked) return false;
    if (state.wfilter === 'legendary' && offer?.rarity !== 'legendary') return false;
    if (state.wfilter === 'epic_rare' && offer?.rarity !== 'epic' && offer?.rarity !== 'rare') return false;
    if (state.house !== 'all' && c.house !== state.house) return false;
    return true;
  });

  el.wizardGrid.innerHTML = '';
  if (!filtered.length) {
    el.wizardGrid.innerHTML = '<div class="empty-note">Không có phù thủy nào khớp bộ lọc hiện tại!</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  for (const c of filtered) {
    const unlocked = isCharacterUnlocked(state.store, c.id);
    const equipped = unlocked && state.store.selectedCharId === c.id;
    const offer = STORE_OFFER_BY_ID[c.id] || { price: 250000, rarity: 'epic', isStarter: false };
    const rarity = RARITY_META[offer.rarity] || RARITY_META.epic;
    const canAfford = balance >= offer.price;
    const ult = c.ultimate;
    const ultIco = ult ? (ULT_ICONS[ult.id] || '✨') : '✨';

    const card = document.createElement('article');
    card.className = `store-card${unlocked ? ' is-owned' : ' is-locked'}${equipped ? ' is-equipped' : ''}`;
    card.dataset.charId = c.id;
    card.style.setProperty('--card-accent', c.primary);
    card.style.setProperty('--rarity-col', rarity.color);

    const priceHtml = offer.isStarter
      ? '<span class="store-price-label free">🎁 Khởi đầu</span>'
      : unlocked
        ? '<span class="store-price-label free">✓ Đã mở khóa</span>'
        : `<span class="store-price-label">🪙 ${offer.price.toLocaleString('vi-VN')}</span>`;

    const btnCls = equipped
      ? 'equipped'
      : unlocked
        ? 'equip'
        : `buy${canAfford ? '' : ' unaffordable'}`;
    const btnTxt = equipped
      ? '✓ Đang dùng'
      : unlocked
        ? '✨ Trang bị'
        : canAfford
          ? '🔓 Mở khóa'
          : '🔒 Xem & Mua';

    card.innerHTML = `
      <div class="store-card-media" data-inspect-char="${escHtml(c.id)}">
        <div class="store-card-badges">
          <span class="store-rarity-badge">${escHtml(rarity.label)}</span>
          <span class="store-lock-tag${unlocked ? ' owned' : ''}">${unlocked ? (offer.isStarter ? 'Khởi đầu' : 'Đã mở') : '🔒 Khóa'}</span>
        </div>
        <img class="store-card-img" src="${getPortraitSrc(c.id)}" alt="${escHtml(c.name)}" width="92" height="92" decoding="async" />
      </div>
      <header class="store-card-header">
        <h3>${escHtml(c.name)}</h3>
        <p class="store-card-role">${escHtml(c.role)}</p>
      </header>
      <div class="store-card-content">
        <div class="store-stat-row">
          <span class="store-stat-chip" title="Bóng khởi đầu / tối đa">💧 ${c.start.bombs}/${c.max.bombs}</span>
          <span class="store-stat-chip" title="Độ dài tia khởi đầu / tối đa">🔥 ${c.start.power}/${c.max.power}</span>
          <span class="store-stat-chip" title="Tốc độ khởi đầu / tối đa">⚡ ${c.start.speed}/${c.max.speed}</span>
          ${c.start.kick ? '<span class="store-stat-chip">🥾 Đá</span>' : ''}
          ${c.start.needle > 0 ? `<span class="store-stat-chip">💉×${c.start.needle}</span>` : ''}
          ${c.start.dart > 0 ? `<span class="store-stat-chip">🎯×${c.start.dart}</span>` : ''}
        </div>
        ${ult ? `<div class="store-ult-pill" style="--ult-col:${escHtml(ult.color)}"><span>${ultIco}</span><strong>[R] ${escHtml(ult.name)}</strong></div>` : ''}
      </div>
      <footer class="store-card-footer">
        ${priceHtml}
        <button type="button" class="store-action-btn ${btnCls}" data-store-action="${unlocked ? 'equip' : 'buy'}" data-char-id="${escHtml(c.id)}" ${equipped ? 'disabled' : ''}>${btnTxt}</button>
      </footer>
    `;

    const onTrigger = () => {
      if (!unlocked) openCharDialog(c.id);
      else if (!equipped) equipCharacter(c.id);
    };
    card.querySelector('.store-card-media')?.addEventListener('click', onTrigger);
    card.querySelector('[data-store-action]')?.addEventListener('click', onTrigger);
    frag.appendChild(card);
  }
  el.wizardGrid.appendChild(frag);
}

function renderBalloons() {
  if (!el.balloonGrid) return;
  const balance = state.store.galleons || 0;
  el.balloonGrid.innerHTML = '';
  const frag = document.createDocumentFragment();

  for (const skin of BALLOON_SKINS) {
    const unlocked = isBalloonUnlocked(state.store, skin.id);
    const equipped = unlocked && state.store.selectedBalloonId === skin.id;
    const rarity = RARITY_META[skin.rarity] || RARITY_META.rare;
    const canAfford = balance >= skin.price;

    const card = document.createElement('article');
    card.className = `store-card store-cosmetic-card${unlocked ? ' is-owned' : ' is-locked'}${equipped ? ' is-equipped' : ''}`;
    card.dataset.balloonId = skin.id;
    card.style.setProperty('--card-accent', skin.accent);
    card.style.setProperty('--rarity-col', rarity.color);

    const priceHtml = skin.isStarter
      ? '<span class="store-price-label free">🎁 Mặc định</span>'
      : unlocked
        ? '<span class="store-price-label free">✓ Đã sở hữu</span>'
        : `<span class="store-price-label">🪙 ${skin.price.toLocaleString('vi-VN')}</span>`;

    const btnCls = equipped
      ? 'equipped'
      : unlocked
        ? 'equip'
        : `buy${canAfford ? '' : ' unaffordable'}`;
    const btnTxt = equipped
      ? '✓ Đang dùng'
      : unlocked
        ? '🎈 Trang bị'
        : canAfford
          ? '🔓 Mở khóa'
          : '🔒 Xem & Mua';

    card.innerHTML = `
      <div class="store-card-media cosmetic-media">
        <div class="store-card-badges">
          <span class="store-rarity-badge">${escHtml(rarity.label)}</span>
          <span class="store-lock-tag${unlocked ? ' owned' : ''}">${unlocked ? escHtml(skin.badge) : '🔒 Khóa'}</span>
        </div>
        <canvas class="cosmetic-preview-canvas" width="160" height="120" aria-hidden="true"></canvas>
      </div>
      <header class="store-card-header">
        <h3>${escHtml(skin.emoji)} ${escHtml(skin.name)}</h3>
        <p class="store-card-role">${escHtml(skin.desc)}</p>
      </header>
      <div class="store-card-content">
        <div class="cosmetic-swatch-row">
          <span class="cosmetic-swatch" style="background:${escHtml(skin.splashStops[0])}"></span>
          <span class="cosmetic-swatch" style="background:${escHtml(skin.splashStops[1])}"></span>
          <span class="cosmetic-swatch" style="background:${escHtml(skin.splashStops[2])}"></span>
          <span class="cosmetic-swatch-lbl">Tia nổ đồng bộ màu</span>
        </div>
      </div>
      <footer class="store-card-footer">
        ${priceHtml}
        <button type="button" class="store-action-btn ${btnCls}" data-balloon-action="${unlocked ? 'equip' : 'buy'}" data-balloon-id="${escHtml(skin.id)}" ${equipped ? 'disabled' : ''}>${btnTxt}</button>
      </footer>
    `;

    drawBalloonPreviewCanvas(card.querySelector('canvas'), skin);
    const onTrigger = () => {
      if (!unlocked) openBalloonDialog(skin.id);
      else if (!equipped) equipBalloon(skin.id);
    };
    card.querySelector('.store-card-media')?.addEventListener('click', onTrigger);
    card.querySelector('[data-balloon-action]')?.addEventListener('click', onTrigger);
    frag.appendChild(card);
  }
  el.balloonGrid.appendChild(frag);
}

function renderTrails() {
  if (!el.trailGrid) return;
  const balance = state.store.galleons || 0;
  el.trailGrid.innerHTML = '';
  const frag = document.createDocumentFragment();

  for (const trail of TRAIL_SKINS) {
    const unlocked = isTrailUnlocked(state.store, trail.id);
    const equipped = unlocked && state.store.selectedTrailId === trail.id;
    const rarity = RARITY_META[trail.rarity] || RARITY_META.rare;
    const canAfford = balance >= trail.price;

    const card = document.createElement('article');
    card.className = `store-card store-cosmetic-card${unlocked ? ' is-owned' : ' is-locked'}${equipped ? ' is-equipped' : ''}`;
    card.dataset.trailId = trail.id;
    card.style.setProperty('--card-accent', trail.accent);
    card.style.setProperty('--rarity-col', rarity.color);

    const priceHtml = trail.isStarter
      ? '<span class="store-price-label free">🎁 Mặc định</span>'
      : unlocked
        ? '<span class="store-price-label free">✓ Đã sở hữu</span>'
        : `<span class="store-price-label">🪙 ${trail.price.toLocaleString('vi-VN')}</span>`;

    const btnCls = equipped
      ? 'equipped'
      : unlocked
        ? 'equip'
        : `buy${canAfford ? '' : ' unaffordable'}`;
    const btnTxt = equipped
      ? '✓ Đang dùng'
      : unlocked
        ? '✨ Trang bị'
        : canAfford
          ? '🔓 Mở khóa'
          : '🔒 Xem & Mua';

    card.innerHTML = `
      <div class="store-card-media cosmetic-media">
        <div class="store-card-badges">
          <span class="store-rarity-badge">${escHtml(rarity.label)}</span>
          <span class="store-lock-tag${unlocked ? ' owned' : ''}">${unlocked ? escHtml(trail.badge) : '🔒 Khóa'}</span>
        </div>
        <canvas class="cosmetic-preview-canvas" width="210" height="110" aria-hidden="true"></canvas>
      </div>
      <header class="store-card-header">
        <h3>${escHtml(trail.emoji)} ${escHtml(trail.name)}</h3>
        <p class="store-card-role">${escHtml(trail.desc)}</p>
      </header>
      <div class="store-card-content">
        <div class="cosmetic-swatch-row">
          ${trail.colors.map((col) => `<span class="cosmetic-swatch" style="background:${escHtml(col)}"></span>`).join('')}
          <span class="cosmetic-swatch-lbl">Hiệu ứng chạy thực tế</span>
        </div>
      </div>
      <footer class="store-card-footer">
        ${priceHtml}
        <button type="button" class="store-action-btn ${btnCls}" data-trail-action="${unlocked ? 'equip' : 'buy'}" data-trail-id="${escHtml(trail.id)}" ${equipped ? 'disabled' : ''}>${btnTxt}</button>
      </footer>
    `;

    drawTrailPreviewCanvas(card.querySelector('canvas'), trail);
    const onTrigger = () => {
      if (!unlocked) openTrailDialog(trail.id);
      else if (!equipped) equipTrail(trail.id);
    };
    card.querySelector('.store-card-media')?.addEventListener('click', onTrigger);
    card.querySelector('[data-trail-action]')?.addEventListener('click', onTrigger);
    frag.appendChild(card);
  }
  el.trailGrid.appendChild(frag);
}

function renderVault() {
  if (!el.vaultGrid) return;
  el.vaultGrid.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const pack of GALLEON_PACKS) {
    const card = document.createElement('article');
    card.className = 'vault-pack-card';
    card.style.setProperty('--pack-accent', pack.accent);
    card.innerHTML = `
      <div class="vault-pack-top">
        <span class="vault-pack-emoji" aria-hidden="true">${escHtml(pack.emoji)}</span>
        ${pack.bonusLabel ? `<span class="vault-pack-tag">${escHtml(pack.bonusLabel)}</span>` : ''}
      </div>
      <header>
        <h3>${escHtml(pack.name)}</h3>
        <div class="vault-pack-amount">+${pack.galleons.toLocaleString('vi-VN')} 🪙</div>
      </header>
      <p class="vault-pack-desc">${escHtml(pack.desc)}</p>
      <footer class="vault-pack-footer">
        <span class="vault-pack-vnd">${escHtml(pack.displayPrice)}</span>
        <button type="button" class="g-btn gold sm" data-pack-id="${escHtml(pack.id)}">NẠP NGAY</button>
      </footer>
    `;
    card.querySelector('[data-pack-id]')?.addEventListener('click', () => openPackDialog(pack.id));
    frag.appendChild(card);
  }
  el.vaultGrid.appendChild(frag);
}

function renderPage() {
  syncHeaderUI();
  if (state.tab === 'wizards') renderWizards();
  else if (state.tab === 'balloons') renderBalloons();
  else if (state.tab === 'trails') renderTrails();
  else renderVault();
}

function equipCharacter(charId) {
  if (!isCharacterUnlocked(state.store, charId)) return;
  state.store = saveSelectedCharId(charId);
  renderPage();
  const c = CHAR_BY_ID[charId];
  showToast(`✅ Đã trang bị ${c?.name || charId}! Bấm "Về Sảnh Chơi" để vào trận.`);
}

function equipBalloon(skinId) {
  if (!isBalloonUnlocked(state.store, skinId)) return;
  state.store = saveSelectedBalloonId(skinId);
  renderPage();
  const skin = BALLOON_SKIN_BY_ID[skinId];
  showToast(`🎈 Đã trang bị ${skin?.name || skinId}! Bóng nước & tia nổ sẽ đổi màu ngay trong trận.`);
}

function equipTrail(trailId) {
  if (!isTrailUnlocked(state.store, trailId)) return;
  state.store = saveSelectedTrailId(trailId);
  renderPage();
  const trail = TRAIL_SKIN_BY_ID[trailId];
  showToast(`✨ Đã trang bị ${trail?.name || trailId}! Vệt bước chân sẽ tỏa sáng khi bạn di chuyển.`);
}

function openModalDialog() {
  if (!el.dialog || el.dialog.open) return;
  el.dialog.returnValue = '';
  if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
  else el.dialog.setAttribute('open', '');
}

function closeDialog() {
  state.pendingDialog = null;
  if (!el.dialog) return;
  if (el.dialog.open && typeof el.dialog.close === 'function') el.dialog.close();
  else el.dialog.removeAttribute('open');
}

function openCharDialog(charId) {
  const c = CHAR_BY_ID[charId];
  const offer = STORE_OFFER_BY_ID[charId];
  if (!el.dialog || !c || !offer) return;
  state.store = loadStoreState();
  const balance = state.store.galleons || 0;
  const canAfford = balance >= offer.price;
  const rarity = RARITY_META[offer.rarity] || RARITY_META.epic;
  state.pendingDialog = { type: 'char', charId };

  if (el.dialogTitle) el.dialogTitle.textContent = `🔓 MỞ KHÓA ${c.shortName.toUpperCase()}`;
  if (el.dialogBody) {
    const remaining = balance - offer.price;
    el.dialogBody.innerHTML = `
      <div class="store-dlg-hero" style="--house-accent:${escHtml(c.primary)}">
        <img class="store-dlg-portrait" src="${getPortraitSrc(c.id)}" alt="${escHtml(c.name)}" width="96" height="96" />
        <div class="store-dlg-meta">
          <span class="store-rarity-badge" style="--rarity-col:${escHtml(rarity.color)}">${escHtml(rarity.label)} · ${escHtml(c.house)}</span>
          <h3>${escHtml(c.name)}</h3>
          <p>${escHtml(c.perk)}</p>
        </div>
      </div>
      ${c.ultimate ? `<div class="store-ult-pill" style="--ult-col:${escHtml(c.ultimate.color)}"><span>${ULT_ICONS[c.ultimate.id] || '✨'}</span><span><strong>[R] ${escHtml(c.ultimate.name)} (${c.ultimate.cooldown}s):</strong> ${escHtml(c.ultimate.desc)}</span></div>` : ''}
      <div class="store-dlg-ledger">
        <div class="store-ledger-row"><span>Giá mở khóa vĩnh viễn</span><strong>🪙 ${offer.price.toLocaleString('vi-VN')}</strong></div>
        <div class="store-ledger-row"><span>Số dư ví hiện tại</span><strong>🪙 ${balance.toLocaleString('vi-VN')}</strong></div>
        <div class="store-ledger-row total${canAfford ? '' : ' shortfall'}">
          <span>${canAfford ? 'Số dư còn lại sau khi mua' : 'Còn thiếu để mở khóa'}</span>
          <strong>🪙 ${Math.abs(remaining).toLocaleString('vi-VN')}</strong>
        </div>
      </div>
    `;
  }
  if (el.btnDlgConfirm) {
    el.btnDlgConfirm.hidden = !canAfford;
    el.btnDlgConfirm.disabled = !canAfford;
    el.btnDlgConfirm.textContent = `🪙 Thanh Toán (${offer.price.toLocaleString('vi-VN')})`;
  }
  if (el.btnDlgVault) el.btnDlgVault.hidden = canAfford;
  openModalDialog();
}

function openBalloonDialog(skinId) {
  const skin = BALLOON_SKIN_BY_ID[skinId];
  if (!el.dialog || !skin) return;
  state.store = loadStoreState();
  const balance = state.store.galleons || 0;
  const canAfford = balance >= skin.price;
  const rarity = RARITY_META[skin.rarity] || RARITY_META.rare;
  state.pendingDialog = { type: 'balloon', skinId };

  if (el.dialogTitle) el.dialogTitle.textContent = `🎈 MỞ KHÓA ${skin.name.toUpperCase()}`;
  if (el.dialogBody) {
    const remaining = balance - skin.price;
    el.dialogBody.innerHTML = `
      <div class="store-dlg-hero" style="--house-accent:${escHtml(skin.accent)}">
        <canvas id="dlg-cosmetic-canvas" class="store-dlg-cosmetic-canvas" width="128" height="104" aria-hidden="true"></canvas>
        <div class="store-dlg-meta">
          <span class="store-rarity-badge" style="--rarity-col:${escHtml(rarity.color)}">${escHtml(rarity.label)} · Skin Bóng Nước</span>
          <h3>${escHtml(skin.emoji)} ${escHtml(skin.name)}</h3>
          <p>${escHtml(skin.desc)}</p>
        </div>
      </div>
      <div class="store-dlg-ledger">
        <div class="store-ledger-row"><span>Giá mở khóa vĩnh viễn</span><strong>🪙 ${skin.price.toLocaleString('vi-VN')}</strong></div>
        <div class="store-ledger-row"><span>Số dư ví hiện tại</span><strong>🪙 ${balance.toLocaleString('vi-VN')}</strong></div>
        <div class="store-ledger-row total${canAfford ? '' : ' shortfall'}">
          <span>${canAfford ? 'Số dư còn lại sau khi mua' : 'Còn thiếu để mở khóa'}</span>
          <strong>🪙 ${Math.abs(remaining).toLocaleString('vi-VN')}</strong>
        </div>
      </div>
    `;
    drawBalloonPreviewCanvas(el.dialogBody.querySelector('#dlg-cosmetic-canvas'), skin);
  }
  if (el.btnDlgConfirm) {
    el.btnDlgConfirm.hidden = !canAfford;
    el.btnDlgConfirm.disabled = !canAfford;
    el.btnDlgConfirm.textContent = `🪙 Thanh Toán (${skin.price.toLocaleString('vi-VN')})`;
  }
  if (el.btnDlgVault) el.btnDlgVault.hidden = canAfford;
  openModalDialog();
}

function openTrailDialog(trailId) {
  const trail = TRAIL_SKIN_BY_ID[trailId];
  if (!el.dialog || !trail) return;
  state.store = loadStoreState();
  const balance = state.store.galleons || 0;
  const canAfford = balance >= trail.price;
  const rarity = RARITY_META[trail.rarity] || RARITY_META.rare;
  state.pendingDialog = { type: 'trail', trailId };

  if (el.dialogTitle) el.dialogTitle.textContent = `✨ MỞ KHÓA ${trail.name.toUpperCase()}`;
  if (el.dialogBody) {
    const remaining = balance - trail.price;
    el.dialogBody.innerHTML = `
      <div class="store-dlg-hero" style="--house-accent:${escHtml(trail.accent)}">
        <canvas id="dlg-cosmetic-canvas" class="store-dlg-cosmetic-canvas" width="144" height="96" aria-hidden="true"></canvas>
        <div class="store-dlg-meta">
          <span class="store-rarity-badge" style="--rarity-col:${escHtml(rarity.color)}">${escHtml(rarity.label)} · Vệt Bước Chân</span>
          <h3>${escHtml(trail.emoji)} ${escHtml(trail.name)}</h3>
          <p>${escHtml(trail.desc)}</p>
        </div>
      </div>
      <div class="store-dlg-ledger">
        <div class="store-ledger-row"><span>Giá mở khóa vĩnh viễn</span><strong>🪙 ${trail.price.toLocaleString('vi-VN')}</strong></div>
        <div class="store-ledger-row"><span>Số dư ví hiện tại</span><strong>🪙 ${balance.toLocaleString('vi-VN')}</strong></div>
        <div class="store-ledger-row total${canAfford ? '' : ' shortfall'}">
          <span>${canAfford ? 'Số dư còn lại sau khi mua' : 'Còn thiếu để mở khóa'}</span>
          <strong>🪙 ${Math.abs(remaining).toLocaleString('vi-VN')}</strong>
        </div>
      </div>
    `;
    drawTrailPreviewCanvas(el.dialogBody.querySelector('#dlg-cosmetic-canvas'), trail);
  }
  if (el.btnDlgConfirm) {
    el.btnDlgConfirm.hidden = !canAfford;
    el.btnDlgConfirm.disabled = !canAfford;
    el.btnDlgConfirm.textContent = `🪙 Thanh Toán (${trail.price.toLocaleString('vi-VN')})`;
  }
  if (el.btnDlgVault) el.btnDlgVault.hidden = canAfford;
  openModalDialog();
}

function openPackDialog(packId) {
  const pack = GALLEON_PACK_BY_ID[packId];
  if (!el.dialog || !pack) return;
  state.store = loadStoreState();
  const balance = state.store.galleons || 0;
  state.pendingDialog = { type: 'pack', packId };

  if (el.dialogTitle) el.dialogTitle.textContent = `🏦 NẠP ${pack.name.toUpperCase()}`;
  if (el.dialogBody) {
    el.dialogBody.innerHTML = `
      <div class="store-dlg-ledger">
        <div class="store-ledger-row"><span>Gói Gringotts</span><strong>${escHtml(pack.emoji)} ${escHtml(pack.name)}</strong></div>
        <div class="store-ledger-row"><span>Galleon nhận ngay</span><strong>+🪙 ${pack.galleons.toLocaleString('vi-VN')}</strong></div>
        <div class="store-ledger-row"><span>Giá hiển thị (Demo)</span><strong>${escHtml(pack.displayPrice)} (Mô phỏng)</strong></div>
        <div class="store-ledger-row total"><span>Số dư sau khi nạp</span><strong>🪙 ${(balance + pack.galleons).toLocaleString('vi-VN')}</strong></div>
      </div>
    `;
  }
  if (el.btnDlgVault) el.btnDlgVault.hidden = true;
  if (el.btnDlgConfirm) {
    el.btnDlgConfirm.hidden = false;
    el.btnDlgConfirm.disabled = false;
    el.btnDlgConfirm.textContent = `🏦 Xác Nhận Nạp +${pack.galleons.toLocaleString('vi-VN')} 🪙`;
  }
  openModalDialog();
}

let confirmingTx = false;

async function confirmDialog() {
  const pending = state.pendingDialog;
  if (!pending || confirmingTx) return;
  confirmingTx = true;
  if (el.btnDlgConfirm) el.btnDlgConfirm.disabled = true;

  try {
    const isStaticFallback = (srv) => srv === null || srv.status === 404 || srv.status === 405;
    const handleServerRejection = (srv, fallbackMsg) => {
      if (srv?.state) {
        state.store = reconcileServerStoreState(srv.state);
      } else {
        state.store = loadStoreState();
      }
      closeDialog();
      renderPage();
      showToast(`⚠️ ${srv?.error || fallbackMsg}`, 'warn');
    };

    if (pending.type === 'char') {
      const offer = STORE_OFFER_BY_ID[pending.charId];
      const cur = loadStoreState();
      if (!offer || (cur.galleons || 0) < offer.price) {
        const missing = Math.max(0, (offer?.price || 0) - (cur.galleons || 0));
        closeDialog();
        showToast(`⚠️ Thiếu ${missing.toLocaleString('vi-VN')} Galleon! Hãy làm Nhiệm Vụ Ngày hoặc nạp thêm tại Kho Gringotts.`, 'warn');
        renderPage();
        return;
      }
      const srv = await syncServerStoreEndpoint('/api/store/buy', { kind: 'char', id: pending.charId });
      if (!isStaticFallback(srv) && !srv.ok) {
        handleServerRejection(srv, 'Máy chủ từ chối giao dịch — số dư chưa khớp hoặc thao tác quá nhanh.');
        return;
      }
      if (srv?.ok && srv.state) {
        state.store = reconcileServerStoreState(srv.state, { selectedCharId: pending.charId });
      } else {
        const res = buyCharacterInStore(pending.charId);
        state.store = res.state;
        if (!res.ok) {
          closeDialog();
          renderPage();
          return;
        }
      }
      closeDialog();
      playSuccessChime();
      renderPage();
      const c = CHAR_BY_ID[pending.charId];
      showToast(`🎉 Đã mở khóa & trang bị ${c?.name || pending.charId}! Bấm "Về Sảnh Chơi" để chiến ngay.`);
      return;
    }

    if (pending.type === 'balloon') {
      const skin = BALLOON_SKIN_BY_ID[pending.skinId];
      const cur = loadStoreState();
      if (!skin || (cur.galleons || 0) < skin.price) {
        const missing = Math.max(0, (skin?.price || 0) - (cur.galleons || 0));
        closeDialog();
        showToast(`⚠️ Thiếu ${missing.toLocaleString('vi-VN')} Galleon để mở khóa Skin Bóng Nước này!`, 'warn');
        renderPage();
        return;
      }
      const srv = await syncServerStoreEndpoint('/api/store/buy', { kind: 'balloon', id: pending.skinId });
      if (!isStaticFallback(srv) && !srv.ok) {
        handleServerRejection(srv, 'Máy chủ từ chối mở khóa Skin Bóng Nước.');
        return;
      }
      if (srv?.ok && srv.state) {
        state.store = reconcileServerStoreState(srv.state, { selectedBalloonId: pending.skinId });
      } else {
        const res = buyBalloonSkinInStore(pending.skinId);
        state.store = res.state;
        if (!res.ok) {
          closeDialog();
          renderPage();
          return;
        }
      }
      closeDialog();
      playSuccessChime();
      renderPage();
      showToast(`🎈 Đã mở khóa & trang bị ${skin.name}! Vào trận để xem bóng & tia nổ mới!`);
      return;
    }

    if (pending.type === 'trail') {
      const trail = TRAIL_SKIN_BY_ID[pending.trailId];
      const cur = loadStoreState();
      if (!trail || (cur.galleons || 0) < trail.price) {
        const missing = Math.max(0, (trail?.price || 0) - (cur.galleons || 0));
        closeDialog();
        showToast(`⚠️ Thiếu ${missing.toLocaleString('vi-VN')} Galleon để mở khóa Vệt Bước Chân này!`, 'warn');
        renderPage();
        return;
      }
      const srv = await syncServerStoreEndpoint('/api/store/buy', { kind: 'trail', id: pending.trailId });
      if (!isStaticFallback(srv) && !srv.ok) {
        handleServerRejection(srv, 'Máy chủ từ chối mở khóa Vệt Bước Chân.');
        return;
      }
      if (srv?.ok && srv.state) {
        state.store = reconcileServerStoreState(srv.state, { selectedTrailId: pending.trailId });
      } else {
        const res = buyTrailSkinInStore(pending.trailId);
        state.store = res.state;
        if (!res.ok) {
          closeDialog();
          renderPage();
          return;
        }
      }
      closeDialog();
      playSuccessChime();
      renderPage();
      showToast(`✨ Đã mở khóa & trang bị ${trail.name}! Bước chạy của bạn đã tỏa sáng!`);
      return;
    }

    if (pending.type === 'pack') {
      const pack = GALLEON_PACK_BY_ID[pending.packId];
      if (!pack) return;
      const srv = await syncServerStoreEndpoint('/api/store/topup', { packId: pending.packId });
      if (!isStaticFallback(srv) && !srv.ok) {
        handleServerRejection(srv, 'Máy chủ đã tắt nạp Demo hoặc bạn thao tác quá nhanh.');
        return;
      }
      let added = pack.galleons;
      if (srv?.ok && srv.state) {
        state.store = reconcileServerStoreState(srv.state);
        added = srv.added || pack.galleons;
      } else {
        const res = topUpGalleonPack(pending.packId);
        state.store = res.state;
        if (!res.ok) {
          closeDialog();
          renderPage();
          return;
        }
        added = res.added;
      }
      closeDialog();
      playSuccessChime();
      renderPage();
      showToast(`🪙 Đã nạp thành công +${added.toLocaleString('vi-VN')} Galleon vào ví Gringotts!`);
    }
  } finally {
    confirmingTx = false;
    if (el.btnDlgConfirm) el.btnDlgConfirm.disabled = false;
  }
}

// Store Topbar Mute toggle synced with hogwarts_boom_audio_v1
const btnStoreMute = document.getElementById('btn-store-mute');
function syncStoreMuteBtn() {
  if (!btnStoreMute) return;
  const prefs = loadAudioPrefs();
  btnStoreMute.textContent = prefs.muted ? '🔇' : '🔊';
  btnStoreMute.setAttribute('aria-pressed', prefs.muted ? 'true' : 'false');
  const label = prefs.muted ? 'Bật âm thanh [M]' : 'Tắt âm thanh [M]';
  btnStoreMute.title = label;
  btnStoreMute.setAttribute('aria-label', label);
  btnStoreMute.classList.toggle('is-muted', prefs.muted);
}
if (btnStoreMute) {
  syncStoreMuteBtn();
  const toggleStoreMute = () => {
    const prefs = loadAudioPrefs();
    saveAudioPrefs({ ...prefs, muted: !prefs.muted });
    syncStoreMuteBtn();
    if (prefs.muted) playSuccessChime();
  };
  btnStoreMute.addEventListener('click', toggleStoreMute);
  // Keyboard [M] shortcut parity with Lobby & In-Game
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable)) return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();
    toggleStoreMute();
  });
}

// Flush in-flight server storeToken sync before leaving Store page so token is never dropped!
const btnStoreBack = document.getElementById('btn-store-back');
if (btnStoreBack) {
  btnStoreBack.addEventListener('click', async (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const href = btnStoreBack.getAttribute('href') || './index.html';
    await waitForStoreSync(1500);
    window.location.href = href;
  });
}

// Bind interactions
if (el.btnVaultJump) el.btnVaultJump.addEventListener('click', () => setTab('vault'));
if (el.btnDlgClose) el.btnDlgClose.addEventListener('click', closeDialog);
if (el.btnDlgConfirm) el.btnDlgConfirm.addEventListener('click', confirmDialog);
if (el.btnDlgVault) {
  el.btnDlgVault.addEventListener('click', () => {
    closeDialog();
    setTab('vault');
  });
}

if (el.tablist) {
  const tabs = [...el.tablist.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => setTab(tab.dataset.storeTab));
    tab.addEventListener('keydown', (e) => {
      let targetIdx = null;
      if (e.key === 'ArrowRight') targetIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') targetIdx = 0;
      else if (e.key === 'End') targetIdx = tabs.length - 1;
      if (targetIdx !== null) {
        e.preventDefault();
        tabs[targetIdx].focus();
        setTab(tabs[targetIdx].dataset.storeTab);
      }
    });
  });
}

if (el.statusFilters) {
  el.statusFilters.querySelectorAll('.store-house-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.wfilter = chip.dataset.wfilter || 'all';
      renderPage();
    });
  });
}

if (el.houseFilters) {
  el.houseFilters.querySelectorAll('.store-house-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.house = chip.dataset.house || 'all';
      renderPage();
    });
  });
}

if (el.dialog) {
  el.dialog.addEventListener('close', () => {
    el.dialog.returnValue = '';
    state.pendingDialog = null;
  });
  // Light-dismiss fallback for browsers lacking <dialog closedby="any">
  if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (ev) => {
      const r = el.dialog.getBoundingClientRect();
      return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
    };
    let pressedOutside = false;
    el.dialog.addEventListener('pointerdown', (ev) => { pressedOutside = outside(ev); });
    el.dialog.addEventListener('pointerup', (ev) => {
      if (pressedOutside && outside(ev)) closeDialog();
      pressedOutside = false;
    });
  }
}

// Live sync if another tab updates wallet or unlocks
window.addEventListener('storage', () => {
  state.store = loadStoreState();
  syncStoreMuteBtn();
  renderPage();
});
window.addEventListener('pageshow', () => {
  state.store = loadStoreState();
  syncStoreMuteBtn();
  renderPage();
});

// Safe PWA Service Worker registration
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    } catch (_) {}
  });
}

// Parse URL deep-link query params (?tab=wizards|locked|balloons|trails|vault & ?buy=<charId>)
const params = new URLSearchParams(window.location.search);
const initialTab = params.get('tab');
const buyChar = params.get('buy');
setTab(initialTab || 'wizards');
// Always validate/refresh server storeToken on load AND reconcile UI/localStorage while preserving equipped cosmetics!
syncServerStoreEndpoint('/api/store/session', {}).then((srv) => {
  if (srv?.ok && srv.state) {
    state.store = reconcileServerStoreState(srv.state);
    renderPage();
    if (el.dialog?.open && state.pendingDialog) {
      const pd = state.pendingDialog;
      if (pd.type === 'char') {
        if (isCharacterUnlocked(state.store, pd.charId)) closeDialog();
        else openCharDialog(pd.charId);
      } else if (pd.type === 'balloon') {
        if (isBalloonUnlocked(state.store, pd.skinId)) closeDialog();
        else openBalloonDialog(pd.skinId);
      } else if (pd.type === 'trail') {
        if (isTrailUnlocked(state.store, pd.trailId)) closeDialog();
        else openTrailDialog(pd.trailId);
      } else if (pd.type === 'pack') {
        openPackDialog(pd.packId);
      }
    }
  }
}).catch(() => {});
if (buyChar && Object.hasOwn(CHAR_BY_ID, buyChar) && !isCharacterUnlocked(state.store, buyChar)) {
  openCharDialog(buyChar);
}
