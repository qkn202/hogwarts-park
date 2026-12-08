// HOGWARTS BOOM ONLINE — Standalone Diagon Alley Store Page Controller (v16.7)
import { CHARACTERS, CHAR_BY_ID } from '../shared/catalog.mjs?v=15.1';
import {
  RARITY_META,
  STORE_OFFER_BY_ID,
  GALLEON_PACKS,
  GALLEON_PACK_BY_ID,
  isCharacterUnlocked,
  getOrderedRosterForDock
} from '../shared/store-catalog.mjs?v=16.7';
import {
  loadStoreState,
  saveSelectedCharId,
  buyCharacterInStore,
  topUpGalleonPack
} from './store-manager.js?v=16.7';

const ASSET_VER = '15.0';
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
    ? `./assets/portraits/${encodeURIComponent(charId)}.png`
    : `./assets/chars/${encodeURIComponent(charId)}_portrait.png`;
  return `${base}?v=${ASSET_VER}`;
}

function playSuccessChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.065;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
    setTimeout(() => { try { ctx.close(); } catch (_) {} }, 600);
  } catch (_) {}
}

const el = {
  ownedPill: document.getElementById('store-owned-pill'),
  walletAmount: document.getElementById('store-wallet-amount'),
  btnVaultJump: document.getElementById('btn-store-vault-jump'),
  tablist: document.getElementById('store-tablist'),
  houseFilters: document.getElementById('store-house-filters'),
  wizardsPanel: document.getElementById('store-wizards-panel'),
  wizardGrid: document.getElementById('store-wizard-grid'),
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
  tab: 'all',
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
  const ownedCount = state.store.unlockedChars.length;
  const lockedCount = Math.max(0, CHARACTERS.length - ownedCount);
  if (el.walletAmount) el.walletAmount.textContent = bal;
  if (el.ownedPill) el.ownedPill.textContent = `🔓 ${ownedCount} / ${CHARACTERS.length} SỞ HỮU`;
  if (el.tablist) {
    const tAll = el.tablist.querySelector('[data-store-tab="all"]');
    const tLocked = el.tablist.querySelector('[data-store-tab="locked"]');
    const tOwned = el.tablist.querySelector('[data-store-tab="owned"]');
    if (tAll) tAll.textContent = `🧙 Tất cả (${CHARACTERS.length})`;
    if (tLocked) tLocked.textContent = `🔒 Chưa mở (${lockedCount})`;
    if (tOwned) tOwned.textContent = `✅ Đã sở hữu (${ownedCount})`;
  }
}

function setTab(tabId) {
  const valid = new Set(['all', 'locked', 'owned', 'legendary', 'epic_rare', 'vault']);
  state.tab = valid.has(tabId) ? tabId : 'all';
  if (el.tablist) {
    const tabs = [...el.tablist.querySelectorAll('[role="tab"]')];
    for (const tab of tabs) {
      const active = tab.dataset.storeTab === state.tab;
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
      if (active) tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }
  const isVault = state.tab === 'vault';
  if (el.houseFilters) el.houseFilters.hidden = isVault;
  if (el.wizardsPanel) {
    el.wizardsPanel.hidden = isVault;
    const activeTabEl = el.tablist?.querySelector(`[data-store-tab="${state.tab}"]`);
    if (!isVault && activeTabEl?.id) el.wizardsPanel.setAttribute('aria-labelledby', activeTabEl.id);
  }
  if (el.vaultPanel) el.vaultPanel.hidden = !isVault;
  renderPage();
}

function renderWizards() {
  if (!el.wizardGrid) return;
  const balance = state.store.galleons || 0;
  const ordered = getOrderedRosterForDock(state.store);
  const filtered = ordered.filter((c) => {
    const unlocked = isCharacterUnlocked(state.store, c.id);
    const offer = STORE_OFFER_BY_ID[c.id];
    if (state.tab === 'locked' && unlocked) return false;
    if (state.tab === 'owned' && !unlocked) return false;
    if (state.tab === 'legendary' && offer?.rarity !== 'legendary') return false;
    if (state.tab === 'epic_rare' && offer?.rarity !== 'epic' && offer?.rarity !== 'rare') return false;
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
    const offer = STORE_OFFER_BY_ID[c.id] || { price: 1000, rarity: 'epic', isStarter: false };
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
  if (state.tab !== 'vault') renderWizards();
  else renderVault();
}

function equipCharacter(charId) {
  if (!isCharacterUnlocked(state.store, charId)) return;
  state.store = saveSelectedCharId(charId);
  renderPage();
  const c = CHAR_BY_ID[charId];
  showToast(`✅ Đã trang bị ${c?.name || charId}! Bấm "Về Sảnh Chơi" để vào trận.`);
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
          <h2>${escHtml(c.name)}</h2>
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

  if (!el.dialog.open) {
    el.dialog.returnValue = '';
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
  }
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

  if (!el.dialog.open) {
    el.dialog.returnValue = '';
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
  }
}

function confirmDialog() {
  const pending = state.pendingDialog;
  if (!pending) return;

  if (pending.type === 'char') {
    const res = buyCharacterInStore(pending.charId);
    state.store = res.state;
    closeDialog();
    if (!res.ok) {
      if (res.reason === 'insufficient_galleons') {
        showToast(`⚠️ Thiếu ${res.missing.toLocaleString('vi-VN')} Galleon! Hãy chiến đấu hoặc nạp thêm tại Kho Gringotts.`, 'warn');
      }
      renderPage();
      return;
    }
    playSuccessChime();
    renderPage();
    const c = CHAR_BY_ID[pending.charId];
    showToast(`🎉 Đã mở khóa & trang bị ${c?.name || pending.charId}! Bấm "Về Sảnh Chơi" để chiến ngay.`);
    return;
  }

  if (pending.type === 'pack') {
    const res = topUpGalleonPack(pending.packId);
    state.store = res.state;
    closeDialog();
    if (res.ok) {
      playSuccessChime();
      setTab('locked');
      showToast(`🪙 Đã nạp thành công +${res.added.toLocaleString('vi-VN')} Galleon vào ví Gringotts!`);
    }
  }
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

if (el.houseFilters) {
  el.houseFilters.querySelectorAll('.store-house-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.house = chip.dataset.house || 'all';
      el.houseFilters.querySelectorAll('.store-house-chip').forEach((c) => c.classList.toggle('active', c === chip));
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
  renderPage();
});
window.addEventListener('pageshow', () => {
  state.store = loadStoreState();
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

// Parse URL deep-link query params (?tab=locked|vault|owned & ?buy=<charId>)
const params = new URLSearchParams(window.location.search);
const initialTab = params.get('tab');
const buyChar = params.get('buy');
setTab(initialTab || (buyChar ? 'all' : 'all'));
if (buyChar && Object.hasOwn(CHAR_BY_ID, buyChar) && !isCharacterUnlocked(state.store, buyChar)) {
  openCharDialog(buyChar);
}
