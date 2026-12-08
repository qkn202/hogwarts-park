// HOGWARTS BOOM ONLINE — Option 5A Boom 2007 Classic HUD, 4-Starter Unlock Store, 20-Wizard Roster, 4 Bosses, Ultimates [R], Quick Emotes & Online Lobby (v16.6)
import {
  CHARACTERS,
  CHAR_BY_ID,
  GAME_MODES,
  MOUNTS,
  BOSSES,
  BOSS_BY_ID,
  getDefaultBossForMap,
  EMOTES,
  EMOTE_BY_ID
} from '../shared/catalog.mjs?v=15.1';
import {
  RARITY_META,
  STORE_OFFER_BY_ID,
  GALLEON_PACKS,
  GALLEON_PACK_BY_ID,
  isCharacterUnlocked,
  getUnlockedCharacters,
  getOrderedRosterForDock
} from '../shared/store-catalog.mjs?v=16.6';
import {
  loadStoreState,
  getSafeSelectedCharId,
  buyCharacterInStore,
  topUpGalleonPack
} from './store-manager.js?v=16.6';
import { MAPS } from '../shared/maps.mjs?v=15.1';
import {
  ADVENTURE_TOTAL_STAGES,
  ADVENTURE_ACTS,
  OBJECTIVE_CATALOG,
  MUTATOR_CATALOG,
  ADVENTURE_BUFF_BY_ID,
  getActForStage
} from '../shared/adventure-data.mjs?v=15.1';
import { getAdventureStageSummary } from '../shared/adventure-stages.mjs?v=15.1';
import {
  loadAdventureProgress,
  getTotalStars,
  setSandboxUnlock,
  isStageUnlocked
} from './adventure-store.js?v=15.1';

const ASSET_VER = '15.0';
const CLASSIC_PORTRAIT_IDS = new Set(['harry', 'hermione', 'ron', 'draco', 'luna', 'hagrid']);

const ULT_ICONS = Object.freeze({
  apparate: '🌀',
  patronus: '✨',
  protego: '🛡️',
  fiendfyre: '🔥',
  leviosa: '🌪️'
});

const BOSS_SHORT_LABEL = Object.freeze({
  basilisk: 'TỬ XÀ BASILISK',
  dementor: 'DEMENTOR',
  horntail: 'RỒNG ĐUÔI GAI',
  voldemort: 'VOLDEMORT'
});

const BOSS_CHIP_NAME = Object.freeze({
  basilisk: 'Basilisk',
  dementor: 'Dementor',
  horntail: 'Rồng Đuôi Gai',
  voldemort: 'Voldemort'
});

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec || 0));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function getPlayerState(p) {
  return p?.status || p?.state || 'alive';
}

/**
 * Draw crisp transparent-background Boom Online 2007 Option 5A icons
 * (Pink Needle & Blue-Red Magic Dart) onto the square HUD item canvases
 * as immediate zero-latency fallback until /assets/items/*.png loads.
 */
function drawOption5AItemFallback(canvas, kind) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(w / 72, h / 72);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'needle') {
    // Diagonal glossy silver-pink Boom Online escape needle (matches Option 5A mockup!)
    // Soft shadow behind pin
    ctx.strokeStyle = 'rgba(4, 16, 42, 0.45)';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(15, 59);
    ctx.lineTo(54, 20);
    ctx.stroke();

    // Dark ink outline for tapered steel needle body
    ctx.fillStyle = '#0f2347';
    ctx.beginPath();
    ctx.moveTo(11, 61);
    ctx.lineTo(48, 17);
    ctx.lineTo(55, 24);
    ctx.closePath();
    ctx.fill();

    // Metallic silver-pink gradient needle shaft
    const shaftG = ctx.createLinearGradient(14, 58, 52, 20);
    shaftG.addColorStop(0, '#f8fafc');
    shaftG.addColorStop(0.55, '#fbcfe8');
    shaftG.addColorStop(1, '#f472b6');
    ctx.fillStyle = shaftG;
    ctx.beginPath();
    ctx.moveTo(14, 58);
    ctx.lineTo(47, 20);
    ctx.lineTo(52, 25);
    ctx.closePath();
    ctx.fill();

    // Crisp bright edge highlight along shaft
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(18, 54);
    ctx.lineTo(47, 23);
    ctx.stroke();

    // Glossy pink pin head (classic Boom needle eye/head)
    const headG = ctx.createRadialGradient(50, 15, 1.5, 53, 18, 11);
    headG.addColorStop(0, '#ffffff');
    headG.addColorStop(0.28, '#f9a8d4');
    headG.addColorStop(0.7, '#ec4899');
    headG.addColorStop(1, '#9d174d');
    ctx.beginPath();
    ctx.arc(53, 19, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = headG;
    ctx.fill();
    ctx.strokeStyle = '#4c0519';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Specular shine dot on pin head
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.ellipse(50, 15.5, 3.3, 2.0, -0.65, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'dart') {
    // Diagonal Boom Online Magic Dart (sky-blue tail feathers + crimson body + silver tip!)
    // Tail feathers (upper-right)
    const finG = ctx.createLinearGradient(36, 12, 60, 36);
    finG.addColorStop(0, '#e0f2fe');
    finG.addColorStop(0.5, '#38bdf8');
    finG.addColorStop(1, '#0284c7');

    // Upper wing fin
    ctx.fillStyle = finG;
    ctx.strokeStyle = '#0c2a59';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(41, 24);
    ctx.lineTo(44, 10);
    ctx.lineTo(56, 13);
    ctx.lineTo(52, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lower wing fin
    ctx.beginPath();
    ctx.moveTo(48, 31);
    ctx.lineTo(62, 28);
    ctx.lineTo(59, 16);
    ctx.lineTo(48, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Center tail fin spine
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(44, 28);
    ctx.lineTo(58, 14);
    ctx.stroke();

    // Steel needle point (bottom-left)
    ctx.strokeStyle = '#0f2347';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(12, 60);
    ctx.lineTo(27, 45);
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(12.5, 59.5);
    ctx.lineTo(27, 45);
    ctx.stroke();

    // Glossy crimson-red barrel body
    ctx.save();
    ctx.translate(36, 36);
    ctx.rotate(-Math.PI / 4);
    const bodyG = ctx.createLinearGradient(0, -7, 0, 7);
    bodyG.addColorStop(0, '#fecaca');
    bodyG.addColorStop(0.4, '#ef4444');
    bodyG.addColorStop(1, '#991b1b');
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-16, -6.5, 30, 13, 6);
    ctx.fill();
    ctx.stroke();

    // Golden collar bands on barrel
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-6, -5.5, 3.2, 11);
    ctx.fillRect(3, -5.5, 3.2, 11);

    // Gloss streak on barrel
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.roundRect(-12, -4.5, 21, 3, 1.5);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

export class BoomHUD {
  constructor(atlas, callbacks) {
    this.atlas = atlas;
    this.cb = callbacks;
    this.storeState = loadStoreState();
    this.selectedCharId = getSafeSelectedCharId('harry', this.storeState);
    this.storeTab = 'all';
    this.storeHouse = 'all';
    this.storePendingDialog = null;
    this.storeToastTimer = null;
    this.lastUnlockedSig = '';
    this.selectedMode = 'ffa'; // ffa | adventure | royale | team | boss | online
    this.onlineMode = 'ffa';
    this.selectedMapIndex = 0;
    this.selectedBossId = 'basilisk';
    this.adventureActId = 1;
    this.adventureStage = 1;
    this.adventureFilter = 'all';
    this.adventureProgress = loadAdventureProgress();
    this.lastAdvSelfSig = '';
    this.lastAdvBuffSig = '';
    this.selectedTeam = 0;
    this.inOnlineLobby = false;
    this.roomRefreshTimer = null;
    this.lastNetStatus = null;
    this.emoteCooldownUntil = 0;
    this.bannerTimer = 0;
    this.lastBannerText = '';
    this.lastMatchStatus = '';
    this.lastRosterSig = '';
    this.lastRoyaleSelfSig = '';
    this.lastTop3Sig = '';
    this.assetRev = 0;
    this.itemImgLoaded = { needle: false, dart: false };
    this.prevItemCounts = { needle: null, dart: null };
    this.prevPlayerStates = new Map();
    this.deathOrder = new Map();
    this.deathSeq = 0;
    this.rosterTimerEls = new Map();
    this.rosterBubbleEls = new Map();

    this.el = {
      menu: document.getElementById('screen-menu'),
      menuShell: document.querySelector('#screen-menu .menu-shell'),
      storeScreen: document.getElementById('screen-store'),
      gameView: document.getElementById('screen-game'),
      endModal: document.getElementById('screen-end'),
      endModalBox: document.querySelector('#screen-end .end-modal'),
      // Store & Wallet controls
      btnWalletOpen: document.getElementById('btn-wallet-open'),
      lobbyWalletAmount: document.getElementById('lobby-wallet-amount'),
      btnStoreOpen: document.getElementById('btn-store-open'),
      heroUnlockPill: document.getElementById('hero-unlock-pill'),
      btnStoreBack: document.getElementById('btn-store-back'),
      storeOwnedPill: document.getElementById('store-owned-pill'),
      storeWalletAmount: document.getElementById('store-wallet-amount'),
      btnStoreVaultJump: document.getElementById('btn-store-vault-jump'),
      storeTablist: document.getElementById('store-tablist'),
      storeHouseFilters: document.getElementById('store-house-filters'),
      storeWizardsPanel: document.getElementById('store-wizards-panel'),
      storeWizardGrid: document.getElementById('store-wizard-grid'),
      storeVaultPanel: document.getElementById('store-vault-panel'),
      storeVaultGrid: document.getElementById('store-vault-grid'),
      storeToast: document.getElementById('store-toast'),
      storePurchaseDialog: document.getElementById('store-purchase-dialog'),
      storeDialogTitle: document.getElementById('store-dialog-title'),
      storeDlgBody: document.getElementById('store-dlg-body'),
      btnStoreDlgClose: document.getElementById('btn-store-dlg-close'),
      btnStoreDlgCancel: document.getElementById('btn-store-dlg-cancel'),
      btnStoreDlgVault: document.getElementById('btn-store-dlg-vault'),
      btnStoreDlgConfirm: document.getElementById('btn-store-dlg-confirm'),
      // Menu controls
      charRosterSection: document.getElementById('char-roster-section'),
      charAvatarHalf: document.getElementById('char-avatar-half'),
      charAvatarCanvas: document.getElementById('char-avatar-canvas'),
      heroHouseBadge: document.getElementById('hero-house-badge'),
      heroIndexBadge: document.getElementById('hero-index-badge'),
      charDock: document.getElementById('char-dock'),
      charGrid: document.getElementById('char-grid'),
      charSpotlight: document.getElementById('char-spotlight'),
      btnCharPrev: document.getElementById('btn-char-prev'),
      btnCharNext: document.getElementById('btn-char-next'),
      charCarouselStatus: document.getElementById('char-carousel-status'),
      mapStrip: document.getElementById('map-strip'),
      mapSection: document.getElementById('map-section'),
      mapSectionLabel: document.getElementById('map-section-label'),
      mapModePill: document.getElementById('map-mode-pill'),
      mapBriefingBar: document.getElementById('map-briefing-bar'),
      bossPickerBar: document.getElementById('boss-picker-bar'),
      launchSummary: document.getElementById('launch-summary'),
      controlsDialog: document.getElementById('controls-dialog'),
      btnControlsOpen: document.getElementById('btn-controls-open'),
      btnControlsFooter: document.getElementById('btn-controls-footer'),
      btnControlsClose: document.getElementById('btn-controls-close'),
      // Adventure 777-Stage Campaign Menu
      adventureSection: document.getElementById('adventure-section'),
      advTotalStars: document.getElementById('adv-total-stars'),
      advMaxStage: document.getElementById('adv-max-stage'),
      advRunBadge: document.getElementById('adv-run-badge'),
      btnAdvResume: document.getElementById('btn-adv-resume'),
      btnAdvNewRun: document.getElementById('btn-adv-new-run'),
      advSandboxCheck: document.getElementById('adv-sandbox-check'),
      advActTabs: document.getElementById('adv-act-tabs'),
      advStageGrid: document.getElementById('adv-stage-grid'),
      advStageBriefing: document.getElementById('adv-stage-briefing'),
      advJumpInput: document.getElementById('adv-jump-input'),
      btnAdvJump: document.getElementById('btn-adv-jump'),
      onlineSection: document.getElementById('online-section'),
      onlineJoinBox: document.getElementById('online-join-box'),
      onlineLobbyBox: document.getElementById('online-lobby-box'),
      onlineStatus: document.getElementById('online-status'),
      onlineStatusText: document.getElementById('online-status-text'),
      onlineNetBadge: document.getElementById('online-net-badge'),
      onlineRoomsList: document.getElementById('online-rooms-list'),
      lobbyCodeBadge: document.getElementById('lobby-code-badge'),
      lobbyRoster: document.getElementById('lobby-roster'),
      lobbyHint: document.getElementById('lobby-hint'),
      lobbyModeSelect: document.getElementById('lobby-mode-select'),
      lobbyBossSelect: document.getElementById('lobby-boss-select'),
      lobbyTeamPick: document.getElementById('lobby-team-pick'),
      playerName: document.getElementById('player-name'),
      roomCodeInput: document.getElementById('room-code-input'),
      btnQuickPlay: document.getElementById('btn-quick-play'),
      btnStartOffline: document.getElementById('btn-start-offline'),
      btnCreateRoom: document.getElementById('btn-create-room'),
      btnJoinRoom: document.getElementById('btn-join-room'),
      btnRefreshRooms: document.getElementById('btn-refresh-rooms'),
      btnOnlineStart: document.getElementById('btn-online-start'),
      btnOnlineLeave: document.getElementById('btn-online-leave'),
      // Boss Raid HP Bar & Corner Minimap
      bossHpBar: document.getElementById('boss-hp-bar'),
      bossHpLabel: document.getElementById('boss-hp-label'),
      bossHpFill: document.getElementById('boss-hp-fill'),
      bossHpText: document.getElementById('boss-hp-text'),
      cornerMinimap: document.getElementById('corner-minimap'),
      // Narrow Topbar & Option 5A Right Column / Drawer
      sideHud: document.getElementById('side-hud'),
      hudBackdrop: document.getElementById('hud-backdrop'),
      btnToggleHud: document.getElementById('btn-toggle-hud'),
      btnCloseHud: document.getElementById('btn-close-hud'),
      miniClock: document.getElementById('mini-clock'),
      miniHearts: document.getElementById('mini-hearts'),
      miniAlive: document.getElementById('mini-alive'),
      miniPing: document.getElementById('mini-ping'),
      miniMap: document.getElementById('mini-map'),
      miniStats: document.getElementById('mini-stats'),
      miniZoomToggle: document.getElementById('mini-zoom-toggle'),
      miniSpectate: document.getElementById('mini-spectate'),
      miniUseUlt: document.getElementById('mini-use-ult'),
      miniUseRemote: document.getElementById('mini-use-remote'),
      miniUseNeedle: document.getElementById('mini-use-needle'),
      miniUseDart: document.getElementById('mini-use-dart'),
      miniRematch: document.getElementById('mini-rematch'),
      miniBackMenu: document.getElementById('mini-back-menu'),
      hudClock: document.getElementById('hud-clock'),
      hudMapName: document.getElementById('hud-map-name'),
      hudNetPill: document.getElementById('hud-net-pill'),
      hudModeBadge: document.getElementById('hud-mode-badge'),
      hudBanner: document.getElementById('hud-banner'),
      hudRoster: document.getElementById('hud-roster'),
      // Single Player Adventure Solo Panel
      hudAdventurePanel: document.getElementById('hud-adventure-panel'),
      advHudStageNum: document.getElementById('adv-hud-stage-num'),
      advHudAct: document.getElementById('adv-hud-act'),
      advHudMutator: document.getElementById('adv-hud-mutator'),
      advHudHearts: document.getElementById('adv-hud-hearts'),
      advHudScore: document.getElementById('adv-hud-score'),
      advHudCombo: document.getElementById('adv-hud-combo'),
      advHudObjective: document.getElementById('adv-hud-objective'),
      advSelfSlot: document.getElementById('adv-self-slot'),
      advHudBuffs: document.getElementById('adv-hud-buffs'),
      // Adventure Native <dialog> Modals
      advClearDialog: document.getElementById('adventure-clear-dialog'),
      advClearStars: document.getElementById('adv-clear-stars'),
      advClearTitle: document.getElementById('adv-clear-title'),
      advClearSub: document.getElementById('adv-clear-sub'),
      advClearReward: document.getElementById('adv-clear-reward'),
      advBuffSection: document.getElementById('adv-buff-section'),
      advBuffChoices: document.getElementById('adv-buff-choices'),
      btnAdvClearReplay: document.getElementById('btn-adv-clear-replay'),
      btnAdvClearMap: document.getElementById('btn-adv-clear-map'),
      advFailDialog: document.getElementById('adventure-fail-dialog'),
      advFailTitle: document.getElementById('adv-fail-title'),
      advFailSub: document.getElementById('adv-fail-sub'),
      btnAdvFailRetry: document.getElementById('btn-adv-fail-retry'),
      btnAdvFailMap: document.getElementById('btn-adv-fail-map'),
      // Royale 20P Tactical Panel
      hudRoyalePanel: document.getElementById('hud-royale-panel'),
      royaleAliveCount: document.getElementById('royale-alive-count'),
      royaleMyKo: document.getElementById('royale-my-ko'),
      royaleTeamScore: document.getElementById('royale-team-score'),
      royaleSelfSlot: document.getElementById('royale-self-slot'),
      hudMinimap: document.getElementById('hud-minimap'),
      royaleTop3: document.getElementById('royale-top3'),
      statBombs: document.getElementById('stat-bombs'),
      statPower: document.getElementById('stat-power'),
      statSpeed: document.getElementById('stat-speed'),
      statKick: document.getElementById('stat-kick'),
      statMount: document.getElementById('stat-mount'),
      statKickWrap: document.getElementById('stat-kick-wrap'),
      statGloveWrap: document.getElementById('stat-glove-wrap'),
      statGlove: document.getElementById('stat-glove'),
      statShieldWrap: document.getElementById('stat-shield-wrap'),
      statShield: document.getElementById('stat-shield'),
      statRemoteWrap: document.getElementById('stat-remote-wrap'),
      statRemote: document.getElementById('stat-remote'),
      statMountWrap: document.getElementById('stat-mount-wrap'),
      btnUseNeedle: document.getElementById('btn-use-needle'),
      btnUseDart: document.getElementById('btn-use-dart'),
      btnUseUlt: document.getElementById('btn-use-ult'),
      btnUseRemote: document.getElementById('btn-use-remote'),
      ultCdFill: document.getElementById('ult-cd-fill'),
      ultIcon: document.getElementById('ult-icon'),
      ultCdText: document.getElementById('ult-cd-text'),
      txtUlt: document.getElementById('txt-ult'),
      txtNeedle: document.getElementById('txt-needle'),
      txtDart: document.getElementById('txt-dart'),
      qtyNeedle: document.getElementById('qty-needle'),
      qtyDart: document.getElementById('qty-dart'),
      iconNeedle: document.getElementById('icon-needle'),
      iconDart: document.getElementById('icon-dart'),
      imgNeedle: document.getElementById('img-needle'),
      imgDart: document.getElementById('img-dart'),
      hudFps: document.getElementById('hud-fps'),
      btnToggleCrt: document.getElementById('btn-toggle-crt'),
      btnToggleMute: document.getElementById('btn-toggle-mute'),
      btnRematch: document.getElementById('btn-rematch'),
      btnBackMenu: document.getElementById('btn-back-menu'),
      // Mobile Touch Dynamic Action Buttons
      touchUltBtn: document.getElementById('touch-ult-btn'),
      touchUltIcon: document.getElementById('touch-ult-icon'),
      touchUltLabel: document.getElementById('touch-ult-label'),
      touchRemoteBtn: document.getElementById('touch-remote-btn'),
      touchThrowBtn: document.getElementById('touch-throw-btn'),
      touchNeedleBtn: document.getElementById('touch-needle-btn'),
      touchDartBtn: document.getElementById('touch-dart-btn'),
      touchBombBtn: document.getElementById('touch-bomb-btn'),
      touchBombLabel: document.getElementById('touch-bomb-label'),
      touchBombCount: document.getElementById('touch-bomb-count'),
      // End Modal
      endWinnerShowcase: document.getElementById('end-winner-showcase'),
      endTitle: document.getElementById('end-title'),
      endRewardBanner: document.getElementById('end-reward-banner'),
      endRankBanner: document.getElementById('end-rank-banner'),
      bossMvpBoard: document.getElementById('boss-mvp-board'),
      endTable: document.getElementById('end-table'),
      btnEndReplay: document.getElementById('btn-end-replay'),
      btnEndStore: document.getElementById('btn-end-store'),
      btnEndMenu: document.getElementById('btn-end-menu')
    };

    this.el.needleBox = this.el.btnUseNeedle?.querySelector('.item-box-5a') || null;
    this.el.dartBox = this.el.btnUseDart?.querySelector('.item-box-5a') || null;

    this.buildMenu();
    this.bindEvents();
  }

  triggerTransientAnim(el, cls, animName) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    if (!el._boomAnimBound) el._boomAnimBound = new Set();
    if (!el._boomAnimBound.has(cls)) {
      el._boomAnimBound.add(cls);
      el.addEventListener('animationend', (e) => {
        if (!animName || e.animationName === animName) {
          el.classList.remove(cls);
        }
      });
    }
  }

  resetMatchEffects() {
    this.prevItemCounts.needle = null;
    this.prevItemCounts.dart = null;
    this.prevPlayerStates.clear();
    this.deathOrder.clear();
    this.deathSeq = 0;
    this.el.needleBox?.classList.remove('item-pickup-pop');
    this.el.dartBox?.classList.remove('item-pickup-pop');
    this.el.miniUseNeedle?.classList.remove('item-pickup-pop');
    this.el.miniUseDart?.classList.remove('item-pickup-pop');
  }

  resetMatchState() {
    this.resetMatchEffects();
    this.lastRosterSig = '';
    this.lastRoyaleSelfSig = '';
    this.lastTop3Sig = '';
    this.lastMatchStatus = '';
    this.lastBannerText = '';
    this.bannerTimer = 0;
    this.rosterTimerEls.clear();
    this.rosterBubbleEls.clear();
    if (this.el.hudBanner) {
      this.el.hudBanner.hidden = true;
      this.el.hudBanner.classList.remove('banner-pop-elastic', 'is-countdown', 'is-go', 'streak');
    }
    if (this.el.cornerMinimap) this.el.cornerMinimap.hidden = true;
    if (this.el.miniAlive) this.el.miniAlive.hidden = true;
    if (this.el.miniSpectate) this.el.miniSpectate.hidden = true;
    if (this.el.miniUseRemote) this.el.miniUseRemote.hidden = true;
    if (this.el.miniHearts) this.el.miniHearts.hidden = true;
    this.lastAdvSelfSig = '';
    this.lastAdvBuffSig = '';
    this.closeAdventureDialogs();
    if (this.el.bossMvpBoard) {
      this.el.bossMvpBoard.hidden = true;
      this.el.bossMvpBoard.innerHTML = '';
    }
    if (this.el.gameView) {
      this.el.gameView.classList.remove('is-royale-mode', 'is-spectating');
    }
  }

  setActiveModeTab(mode) {
    this.selectedMode = mode;
    document.querySelectorAll('.mode-tab').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  }

  buildMenu() {
    document.querySelectorAll('.mode-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setActiveModeTab(btn.dataset.mode);
        if (this.selectedMode === 'boss') {
          const boss = BOSS_BY_ID[this.selectedBossId] || BOSSES[0];
          this.selectedMapIndex = boss.defaultMapIndex;
          this.updateMapHighlight();
        } else if (this.selectedMode === 'royale' && this.selectedMapIndex < 4) {
          this.selectedMapIndex = 4;
          this.updateMapHighlight();
        } else if ((this.selectedMode === 'ffa' || this.selectedMode === 'team') && MAPS[this.selectedMapIndex]?.isMega) {
          this.selectedMapIndex = 0;
          this.updateMapHighlight();
        } else if (this.selectedMode === 'adventure') {
          this.refreshAdventureMenu();
        } else if (this.selectedMode === 'online' && this.el.onlineLobbyBox.hidden) {
          this.onlineMode = MAPS[this.selectedMapIndex]?.isMega ? 'royale' : 'ffa';
        }
        this.syncModeUI();
        if (this.selectedMode === 'online') this.cb.onRefreshRooms();
      });
    });

    if (this.el.bossPickerBar) {
      this.el.bossPickerBar.querySelectorAll('.boss-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const bossId = chip.dataset.boss;
          if (!bossId || !Object.hasOwn(BOSS_BY_ID, bossId)) return;
          this.selectedBossId = bossId;
          const boss = BOSS_BY_ID[bossId];
          if (boss && Number.isInteger(boss.defaultMapIndex)) {
            this.selectedMapIndex = boss.defaultMapIndex;
            this.updateMapHighlight();
          }
          this.updateBossChipHighlight();
          this.syncModeUI();
        });
      });
    }

    this.renderCharGrid();
    this.renderMapStrip();
    this.renderItemIcons();
    this.updateBossChipHighlight();
    this.refreshAdventureMenu();
    this.syncWalletUI();
    this.renderStorePage();
    this.syncModeUI();
  }

  // ==================== SINGLE PLAYER ADVENTURE 777-STAGE CAMPAIGN MENU ====================

  closeAdventureDialogs() {
    if (this.el.advClearDialog?.open) {
      this.el.advClearDialog.close();
      this.el.advClearDialog.returnValue = '';
    }
    if (this.el.advFailDialog?.open) {
      this.el.advFailDialog.close();
      this.el.advFailDialog.returnValue = '';
    }
  }

  refreshAdventureMenu(selectStage = null) {
    this.adventureProgress = loadAdventureProgress();
    const prog = this.adventureProgress;
    if (Number.isInteger(selectStage) && selectStage >= 1 && selectStage <= ADVENTURE_TOTAL_STAGES) {
      this.adventureStage = selectStage;
    } else if (!isStageUnlocked(prog, this.adventureStage)) {
      this.adventureStage = prog.activeRun?.currentStage || prog.maxUnlockedStage || 1;
    }
    this.adventureActId = getActForStage(this.adventureStage).id;

    const totalStars = getTotalStars(prog);
    if (this.el.advTotalStars) {
      this.el.advTotalStars.textContent = `⭐ ${totalStars.toLocaleString('vi-VN')} / ${(ADVENTURE_TOTAL_STAGES * 3).toLocaleString('vi-VN')}`;
    }
    if (this.el.advMaxStage) {
      this.el.advMaxStage.textContent = `🏰 Tầng ${prog.maxUnlockedStage} / ${ADVENTURE_TOTAL_STAGES}`;
    }
    if (this.el.advSandboxCheck) {
      this.el.advSandboxCheck.checked = Boolean(prog.sandboxUnlock);
    }

    const run = prog.activeRun;
    if (this.el.advRunBadge && this.el.btnAdvResume) {
      if (run) {
        const hearts = '❤️'.repeat(Math.max(1, run.lives || 3));
        const buffCnt = (run.buffs || []).length;
        this.el.advRunBadge.hidden = false;
        this.el.advRunBadge.textContent = `▶ Chuyến đi: Tầng #${run.currentStage} · ${hearts}${buffCnt ? ` · ${buffCnt} Bùa` : ''}`;
        this.el.btnAdvResume.hidden = false;
        this.el.btnAdvResume.textContent = `▶ TIẾP TỤC TẦNG #${run.currentStage}`;
      } else {
        this.el.advRunBadge.hidden = true;
        this.el.btnAdvResume.hidden = true;
      }
    }

    this.renderAdventureActTabs();
    this.renderAdventureStageGrid();
    this.renderAdventureStageBriefing();
    if (this.selectedMode === 'adventure') this.syncModeUI();
  }

  renderAdventureActTabs() {
    if (!this.el.advActTabs) return;
    const prog = this.adventureProgress;
    this.el.advActTabs.innerHTML = '';
    for (const act of ADVENTURE_ACTS) {
      let actStars = 0;
      for (let s = act.startStage; s <= act.endStage; s++) {
        actStars += prog.stageStars[s] || 0;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = `adv-act-btn${act.id === this.adventureActId ? ' active' : ''}`;
      btn.setAttribute('aria-selected', act.id === this.adventureActId ? 'true' : 'false');
      btn.title = `${act.name} (Tầng ${act.startStage}–${act.endStage}) — ${act.desc}`;
      btn.innerHTML = `
        <strong>${escHtml(act.shortName)}</strong>
        <small>${act.startStage}–${act.endStage}</small>
        <small>⭐${actStars}/${act.count * 3}</small>
      `;
      btn.addEventListener('click', () => {
        this.adventureActId = act.id;
        this.renderAdventureActTabs();
        this.renderAdventureStageGrid();
      });
      this.el.advActTabs.appendChild(btn);
    }
  }

  renderAdventureStageGrid() {
    if (!this.el.advStageGrid) return;
    const prog = this.adventureProgress;
    const act = ADVENTURE_ACTS.find((a) => a.id === this.adventureActId) || ADVENTURE_ACTS[0];
    this.el.advStageGrid.innerHTML = '';

    const stages = [];
    for (let s = act.startStage; s <= act.endStage; s++) {
      const stars = prog.stageStars[s] || 0;
      if (this.adventureFilter === 'boss' && s % 7 !== 0) continue;
      if (this.adventureFilter === 'incomplete' && stars >= 3) continue;
      stages.push(s);
    }

    if (!stages.length) {
      this.el.advStageGrid.innerHTML = '<div class="empty-note">Không có tầng nào khớp bộ lọc trong Năm Học này!</div>';
      return;
    }

    // Group in rows of 7 so Column 7 is ALWAYS a Boss stage when viewing 'all'!
    const rowSize = 7;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < stages.length; i += rowSize) {
      const rowEl = document.createElement('div');
      const rowIdx = Math.floor(i / rowSize);
      // Apply content-visibility: auto ONLY on below-the-fold rows (rowIdx >= 4) per Modern Web Guidance!
      rowEl.className = `adv-stage-row${rowIdx >= 4 ? ' is-deferred' : ''}`;
      const slice = stages.slice(i, i + rowSize);
      for (const s of slice) {
        const sum = getAdventureStageSummary(s);
        const unlocked = isStageUnlocked(prog, s);
        const stars = prog.stageStars[s] || 0;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.disabled = !unlocked;
        const cls = [
          'adv-stage-cell',
          sum.isBossStage ? 'is-boss' : '',
          sum.isMilestoneBoss ? 'is-milestone' : '',
          stars > 0 ? 'is-cleared' : '',
          !unlocked ? 'is-locked' : '',
          s === this.adventureStage ? 'active' : ''
        ].filter(Boolean).join(' ');
        cell.className = cls;
        cell.dataset.stage = String(s);
        cell.title = `Tầng #${s}: ${sum.title} (${sum.mapName})`;

        const objIco = !unlocked
          ? '🔒'
          : sum.isBossStage
            ? (sum.bossEmoji || '👑')
            : (OBJECTIVE_CATALOG[sum.objectiveType]?.emoji || '⚔️');
        const starStr = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : (unlocked ? '···' : '');
        cell.innerHTML = `
          <span class="adv-cell-num">${s}</span>
          <span class="adv-cell-ico" aria-hidden="true">${objIco}</span>
          <span class="adv-cell-stars">${starStr}</span>
        `;
        cell.addEventListener('click', () => {
          if (!unlocked) return;
          this.adventureStage = s;
          this.el.advStageGrid.querySelectorAll('.adv-stage-cell.active').forEach((c) => c.classList.remove('active'));
          cell.classList.add('active');
          this.renderAdventureStageBriefing();
          this.syncModeUI();
        });
        cell.addEventListener('dblclick', () => {
          if (unlocked) this.triggerPlay();
        });
        rowEl.appendChild(cell);
      }
      frag.appendChild(rowEl);
    }
    this.el.advStageGrid.appendChild(frag);
  }

  renderAdventureStageBriefing() {
    if (!this.el.advStageBriefing) return;
    const sum = getAdventureStageSummary(this.adventureStage);
    const prog = this.adventureProgress;
    const stars = prog.stageStars[sum.stage] || 0;
    const bestScore = prog.bestScores[sum.stage] || 0;
    const objDef = OBJECTIVE_CATALOG[sum.objectiveType] || OBJECTIVE_CATALOG.clear;
    const mutDef = MUTATOR_CATALOG[sum.mutator] || MUTATOR_CATALOG.none;
    const sizeTxt = sum.isExpedition ? `${sum.width}×${sum.height} Thám Hiểm` : `${sum.width}×${sum.height} Cổ Điển`;

    this.el.advStageBriefing.innerHTML = `
      <div class="adv-brief-badges">
        <span class="adv-brief-tag">${escHtml(sum.actShort)} · Tầng #${sum.stage}/777</span>
        ${sum.isBossStage ? `<span class="adv-brief-tag boss">${escHtml(sum.bossEmoji || '👑')} ${escHtml(sum.bossName || 'Đại Trùm')}</span>` : ''}
        ${sum.mutator !== 'none' ? `<span class="adv-brief-tag mut">${escHtml(mutDef.badge || mutDef.name)}</span>` : ''}
      </div>
      <h3 class="adv-brief-title">${escHtml(sum.title)}</h3>
      <p class="adv-brief-sub">${escHtml(sum.subtitle)}</p>
      <div class="adv-brief-meta">
        <span>🗺️ ${escHtml(sum.mapName)}</span>
        <span>${objDef.emoji} ${escHtml(objDef.short)}</span>
        <span>📐 ${sizeTxt}</span>
        <span>⭐ ${stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'Chưa vượt'}${bestScore ? ` · ${bestScore.toLocaleString('vi-VN')}đ` : ''}</span>
      </div>
    `;
  }

  showAdventureClearDialog(snap, buffChoices = [], reward = null) {
    const dlg = this.el.advClearDialog;
    if (!dlg) return;
    const adv = snap.adventure;
    if (!adv) return;
    const stars = Math.max(1, Math.min(3, adv.starsEarned || 1));
    const isFinal777 = adv.stage >= ADVENTURE_TOTAL_STAGES;

    if (this.el.advClearStars) {
      this.el.advClearStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    }
    if (this.el.advClearTitle) {
      this.el.advClearTitle.textContent = isFinal777
        ? '👑 HUYỀN THOẠI HOGWARTS! CHINH PHỤC TẦNG 777!'
        : `🏆 VƯỢT TẦNG #${adv.stage} THÀNH CÔNG!`;
    }
    if (this.el.advClearSub) {
      this.el.advClearSub.textContent = `Điểm tầng: +${(adv.stageScore || 0).toLocaleString('vi-VN')} · Tổng điểm chuyến đi: ${(adv.score || 0).toLocaleString('vi-VN')} · Tim còn: ${'❤️'.repeat(Math.max(1, adv.lives || 1))}`;
    }
    if (this.el.advClearReward) {
      if (reward && reward.amount > 0) {
        this.el.advClearReward.hidden = false;
        this.el.advClearReward.textContent = `🪙 +${reward.amount.toLocaleString('vi-VN')} Galleon · ${reward.label}`;
      } else {
        this.el.advClearReward.hidden = true;
      }
    }

    if (this.el.advBuffSection && this.el.advBuffChoices) {
      if (isFinal777 || !buffChoices.length) {
        this.el.advBuffSection.hidden = true;
      } else {
        this.el.advBuffSection.hidden = false;
        this.el.advBuffChoices.innerHTML = '';
        const rarityLabel = { common: 'Thường', rare: 'Hiếm', legendary: 'Huyền Thoại' };
        buffChoices.forEach((b, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `adv-buff-card rarity-${b.rarity || 'common'}`;
          if (idx === 0) btn.autofocus = true;
          btn.innerHTML = `
            <span class="adv-buff-ico" aria-hidden="true">${escHtml(b.emoji)}</span>
            <span class="adv-buff-rarity">${escHtml(rarityLabel[b.rarity] || 'Phép Thuật')}</span>
            <span class="adv-buff-name">${escHtml(b.name)}</span>
            <span class="adv-buff-short">${escHtml(b.short)}</span>
            <span class="adv-buff-desc">${escHtml(b.desc)}</span>
          `;
          btn.addEventListener('click', () => {
            this.closeAdventureDialogs();
            this.cb.onAdventureChooseBuff?.(b.id);
          });
          this.el.advBuffChoices.appendChild(btn);
        });
      }
    }

    if (!dlg.open) {
      dlg.returnValue = '';
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    }
  }

  showAdventureFailDialog(snap) {
    const dlg = this.el.advFailDialog;
    if (!dlg) return;
    const adv = snap.adventure;
    if (this.el.advFailTitle) {
      this.el.advFailTitle.textContent = snap.winnerText || `💔 THẤT BẠI TẠI TẦNG #${adv?.stage || 1}!`;
    }
    if (this.el.advFailSub) {
      this.el.advFailSub.textContent = `Tiến độ mục tiêu: ${adv?.objectiveText || '—'} · Nhấn Thử Lại để hồi đầy Tim và giữ nguyên Bùa của chuyến đi!`;
    }
    if (!dlg.open) {
      dlg.returnValue = '';
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    }
  }

  updateBossChipHighlight() {
    if (this.el.bossPickerBar) {
      this.el.bossPickerBar.querySelectorAll('.boss-chip').forEach((chip) => {
        const isSelected = chip.dataset.boss === this.selectedBossId;
        chip.classList.toggle('active', isSelected);
        chip.setAttribute('aria-checked', isSelected ? 'true' : 'false');
      });
    }
    if (this.el.lobbyBossSelect && Object.hasOwn(BOSS_BY_ID, this.selectedBossId)) {
      this.el.lobbyBossSelect.value = this.selectedBossId;
    }
  }

  syncRoomAutoRefresh() {
    const shouldPoll = Boolean(
      this.el.menu && !this.el.menu.hidden && this.selectedMode === 'online' && !this.inOnlineLobby
    );
    if (shouldPoll && !this.roomRefreshTimer) {
      this.roomRefreshTimer = setInterval(() => {
        if (!this.el.menu.hidden && this.selectedMode === 'online' && !this.inOnlineLobby) {
          this.cb.onRefreshRooms?.({ silent: true });
        }
      }, 5000);
    } else if (!shouldPoll && this.roomRefreshTimer) {
      clearInterval(this.roomRefreshTimer);
      this.roomRefreshTimer = null;
    }
  }

  // ==================== WALLET, 4-STARTER LOCK & DIAGON ALLEY STORE PAGE ====================

  refreshStoreState() {
    this.storeState = loadStoreState();
    this.selectedCharId = getSafeSelectedCharId(this.selectedCharId, this.storeState);
    this.syncWalletUI();
    return this.storeState;
  }

  getPlayableCharacters() {
    return getUnlockedCharacters(this.storeState);
  }

  getPortraitSrc(charId) {
    const portraitMetaPath = this.atlas?.getAssetMeta?.(`char.${charId}.portrait`)?.path;
    const portraitBase = portraitMetaPath
      ? (portraitMetaPath.startsWith('/') ? `.${portraitMetaPath}` : portraitMetaPath)
      : CLASSIC_PORTRAIT_IDS.has(charId)
        ? `./assets/portraits/${encodeURIComponent(charId)}.png`
        : `./assets/chars/${encodeURIComponent(charId)}_portrait.png`;
    return `${portraitBase}?v=${ASSET_VER}`;
  }

  syncWalletUI() {
    const bal = (this.storeState?.galleons || 0).toLocaleString('vi-VN');
    const unlockedCount = this.storeState?.unlockedChars?.length || 4;
    if (this.el.lobbyWalletAmount) this.el.lobbyWalletAmount.textContent = bal;
    if (this.el.storeWalletAmount) this.el.storeWalletAmount.textContent = bal;
    if (this.el.storeOwnedPill) {
      this.el.storeOwnedPill.textContent = `🔓 ${unlockedCount} / ${CHARACTERS.length} SỞ HỮU`;
    }
    if (this.el.heroUnlockPill) {
      this.el.heroUnlockPill.textContent = `🔓 ${unlockedCount}/${CHARACTERS.length} · 🛒`;
    }
    if (this.el.storeTablist) {
      const lockedCount = Math.max(0, CHARACTERS.length - unlockedCount);
      const tAll = this.el.storeTablist.querySelector('[data-store-tab="all"]');
      const tLocked = this.el.storeTablist.querySelector('[data-store-tab="locked"]');
      const tOwned = this.el.storeTablist.querySelector('[data-store-tab="owned"]');
      if (tAll) tAll.textContent = `🧙 Tất cả (${CHARACTERS.length})`;
      if (tLocked) tLocked.textContent = `🔒 Chưa mở (${lockedCount})`;
      if (tOwned) tOwned.textContent = `✅ Đã sở hữu (${unlockedCount})`;
    }
  }

  showStoreToast(message, kind = 'success') {
    const toast = this.el.storeToast;
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('warn', kind === 'warn');
    toast.hidden = false;
    clearTimeout(this.storeToastTimer);
    this.storeToastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  openStore({ tab = null, focusCharId = null } = {}) {
    this.refreshStoreState();
    if (tab) this.storeTab = tab;
    else if (focusCharId && this.storeTab === 'vault') this.storeTab = 'all';
    this.setScreen('store');
    this.renderStorePage();
    if (focusCharId && Object.hasOwn(CHAR_BY_ID, focusCharId)) {
      if (!isCharacterUnlocked(this.storeState, focusCharId)) {
        this.openStoreCharDialog(focusCharId);
      }
    }
  }

  setStoreTab(tabId) {
    this.storeTab = tabId || 'all';
    if (this.el.storeTablist) {
      const tabs = [...this.el.storeTablist.querySelectorAll('[role="tab"]')];
      for (const tab of tabs) {
        const active = tab.dataset.storeTab === this.storeTab;
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
        if (active) {
          tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        }
      }
    }
    const isVault = this.storeTab === 'vault';
    if (this.el.storeHouseFilters) this.el.storeHouseFilters.hidden = isVault;
    if (this.el.storeWizardsPanel) {
      this.el.storeWizardsPanel.hidden = isVault;
      const activeTabEl = this.el.storeTablist?.querySelector(`[data-store-tab="${this.storeTab}"]`);
      if (!isVault && activeTabEl?.id) {
        this.el.storeWizardsPanel.setAttribute('aria-labelledby', activeTabEl.id);
      }
    }
    if (this.el.storeVaultPanel) this.el.storeVaultPanel.hidden = !isVault;
    this.renderStorePage();
  }

  renderStorePage() {
    this.syncWalletUI();
    if (this.el.storeTablist) {
      this.el.storeTablist.querySelectorAll('[role="tab"]').forEach((tab) => {
        const active = tab.dataset.storeTab === this.storeTab;
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
      });
    }
    const isVault = this.storeTab === 'vault';
    if (this.el.storeHouseFilters) this.el.storeHouseFilters.hidden = isVault;
    if (this.el.storeWizardsPanel) this.el.storeWizardsPanel.hidden = isVault;
    if (this.el.storeVaultPanel) this.el.storeVaultPanel.hidden = !isVault;

    if (this.el.storeWizardGrid && !isVault) {
      const balance = this.storeState.galleons || 0;
      const ordered = getOrderedRosterForDock(this.storeState);
      const filtered = ordered.filter((c) => {
        const unlocked = isCharacterUnlocked(this.storeState, c.id);
        const offer = STORE_OFFER_BY_ID[c.id];
        if (this.storeTab === 'locked' && unlocked) return false;
        if (this.storeTab === 'owned' && !unlocked) return false;
        if (this.storeTab === 'legendary' && offer?.rarity !== 'legendary') return false;
        if (this.storeTab === 'epic_rare' && offer?.rarity !== 'epic' && offer?.rarity !== 'rare') return false;
        if (this.storeHouse !== 'all' && c.house !== this.storeHouse) return false;
        return true;
      });

      this.el.storeWizardGrid.innerHTML = '';
      if (!filtered.length) {
        this.el.storeWizardGrid.innerHTML = '<div class="empty-note">Không có phù thủy nào khớp bộ lọc hiện tại!</div>';
      } else {
        const frag = document.createDocumentFragment();
        for (const c of filtered) {
          const unlocked = isCharacterUnlocked(this.storeState, c.id);
          const equipped = unlocked && this.selectedCharId === c.id;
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
              <img class="store-card-img" src="${this.getPortraitSrc(c.id)}" alt="${escHtml(c.name)}" width="92" height="92" decoding="async" />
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

          const media = card.querySelector('.store-card-media');
          if (media) {
            media.addEventListener('click', () => {
              if (!unlocked) this.openStoreCharDialog(c.id);
              else if (!equipped) this.equipCharacterFromStore(c.id);
            });
          }
          const actBtn = card.querySelector('[data-store-action]');
          if (actBtn) {
            actBtn.addEventListener('click', () => {
              if (!unlocked) this.openStoreCharDialog(c.id);
              else if (!equipped) this.equipCharacterFromStore(c.id);
            });
          }
          frag.appendChild(card);
        }
        this.el.storeWizardGrid.appendChild(frag);
      }
    }

    if (this.el.storeVaultGrid) {
      this.el.storeVaultGrid.innerHTML = '';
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
        card.querySelector('[data-pack-id]')?.addEventListener('click', () => {
          this.openStorePackDialog(pack.id);
        });
        frag.appendChild(card);
      }
      this.el.storeVaultGrid.appendChild(frag);
    }
  }

  equipCharacterFromStore(charId) {
    if (!isCharacterUnlocked(this.storeState, charId)) return;
    this.selectCharacterById(charId, { announce: true, scrollToActive: true, instantScroll: true });
    this.renderStorePage();
    const c = CHAR_BY_ID[charId];
    this.showStoreToast(`✅ Đã trang bị ${c?.name || charId}! Bấm "Về Sảnh" để vào trận.`);
  }

  closeStoreDialog() {
    const dlg = this.el.storePurchaseDialog;
    this.storePendingDialog = null;
    if (!dlg) return;
    if (dlg.open && typeof dlg.close === 'function') dlg.close();
    else dlg.removeAttribute('open');
  }

  openStoreCharDialog(charId) {
    const dlg = this.el.storePurchaseDialog;
    const c = CHAR_BY_ID[charId];
    const offer = STORE_OFFER_BY_ID[charId];
    if (!dlg || !c || !offer) return;
    this.refreshStoreState();
    const balance = this.storeState.galleons || 0;
    const canAfford = balance >= offer.price;
    const rarity = RARITY_META[offer.rarity] || RARITY_META.epic;
    this.storePendingDialog = { type: 'char', charId };

    if (this.el.storeDialogTitle) {
      this.el.storeDialogTitle.textContent = `🔓 MỞ KHÓA ${c.shortName.toUpperCase()}`;
    }
    if (this.el.storeDlgBody) {
      const remaining = balance - offer.price;
      this.el.storeDlgBody.innerHTML = `
        <div class="store-dlg-hero" style="--house-accent:${escHtml(c.primary)}">
          <canvas id="store-dlg-preview-cv" class="store-dlg-canvas" width="160" height="160" aria-hidden="true"></canvas>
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
      const cv = this.el.storeDlgBody.querySelector('#store-dlg-preview-cv');
      if (cv) this.drawFigureOnCanvas(cv, c.id);
    }

    if (this.el.btnStoreDlgConfirm) {
      this.el.btnStoreDlgConfirm.hidden = !canAfford;
      this.el.btnStoreDlgConfirm.disabled = !canAfford;
      this.el.btnStoreDlgConfirm.textContent = `🪙 Thanh Toán (${offer.price.toLocaleString('vi-VN')})`;
    }
    if (this.el.btnStoreDlgVault) {
      this.el.btnStoreDlgVault.hidden = canAfford;
    }

    if (!dlg.open) {
      dlg.returnValue = '';
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    }
  }

  openStorePackDialog(packId) {
    const dlg = this.el.storePurchaseDialog;
    const pack = GALLEON_PACK_BY_ID[packId];
    if (!dlg || !pack) return;
    this.refreshStoreState();
    const balance = this.storeState.galleons || 0;
    this.storePendingDialog = { type: 'pack', packId };

    if (this.el.storeDialogTitle) {
      this.el.storeDialogTitle.textContent = `🏦 NẠP ${pack.name.toUpperCase()}`;
    }
    if (this.el.storeDlgBody) {
      this.el.storeDlgBody.innerHTML = `
        <div class="store-dlg-ledger">
          <div class="store-ledger-row"><span>Gói Gringotts</span><strong>${escHtml(pack.emoji)} ${escHtml(pack.name)}</strong></div>
          <div class="store-ledger-row"><span>Galleon nhận ngay</span><strong>+🪙 ${pack.galleons.toLocaleString('vi-VN')}</strong></div>
          <div class="store-ledger-row"><span>Giá hiển thị (Demo)</span><strong>${escHtml(pack.displayPrice)} (Mô phỏng)</strong></div>
          <div class="store-ledger-row total"><span>Số dư sau khi nạp</span><strong>🪙 ${(balance + pack.galleons).toLocaleString('vi-VN')}</strong></div>
        </div>
      `;
    }
    if (this.el.btnStoreDlgVault) this.el.btnStoreDlgVault.hidden = true;
    if (this.el.btnStoreDlgConfirm) {
      this.el.btnStoreDlgConfirm.hidden = false;
      this.el.btnStoreDlgConfirm.disabled = false;
      this.el.btnStoreDlgConfirm.textContent = `🏦 Xác Nhận Nạp +${pack.galleons.toLocaleString('vi-VN')} 🪙`;
    }

    if (!dlg.open) {
      dlg.returnValue = '';
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    }
  }

  confirmStoreDialog() {
    const pending = this.storePendingDialog;
    if (!pending) return;

    if (pending.type === 'char') {
      const res = buyCharacterInStore(pending.charId);
      this.storeState = res.state;
      this.closeStoreDialog();
      if (!res.ok) {
        if (res.reason === 'insufficient_galleons') {
          this.showStoreToast(`⚠️ Thiếu ${res.missing.toLocaleString('vi-VN')} Galleon! Hãy chiến đấu hoặc nạp thêm tại Kho Gringotts.`, 'warn');
        }
        this.renderStorePage();
        return;
      }
      this.selectedCharId = pending.charId;
      this.renderCharGrid();
      this.updateCharHighlight({ scrollToActive: true, instantScroll: true });
      this.renderStorePage();
      this.cb.onSelectChar?.(this.selectedCharId, this.getPlayerName(), this.selectedTeam);
      this.cb.onStorePurchase?.('character', pending.charId);
      const c = CHAR_BY_ID[pending.charId];
      this.showStoreToast(`🎉 Đã mở khóa & trang bị ${c?.name || pending.charId}!`);
      return;
    }

    if (pending.type === 'pack') {
      const res = topUpGalleonPack(pending.packId);
      this.storeState = res.state;
      this.closeStoreDialog();
      if (res.ok) {
        this.cb.onStorePurchase?.('pack', pending.packId);
        this.setStoreTab('locked');
        this.showStoreToast(`🪙 Đã nạp thành công +${res.added.toLocaleString('vi-VN')} Galleon vào ví Gringotts!`);
      }
    }
  }

  drawFigureOnCanvas(cv, charId) {
    if (!cv) return;
    const frontPng = this.atlas.getAsset?.(`char.${charId}.front`);
    if (frontPng) {
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const cw = cv.width;
      const ch = cv.height;
      ctx.clearRect(0, 0, cw, ch);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const bbox = this.atlas.getOpaqueBBox?.(frontPng);
      const sx = bbox ? bbox.sx : 0;
      const sy = bbox ? bbox.sy : 0;
      const sw = bbox ? bbox.sw : (frontPng.naturalWidth || 160);
      const sh = bbox ? bbox.sh : (frontPng.naturalHeight || 160);
      const maxW = cw * 0.88;
      const maxH = ch * 0.90;
      const scale = Math.min(maxW / sw, maxH / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      const dx = (cw - dw) * 0.5;
      const dy = ch - dh - ch * 0.04;
      ctx.drawImage(frontPng, sx, sy, sw, sh, dx, dy, dw, dh);
      return;
    }
    this.atlas.drawPortrait(cv, charId, 'normal');
  }

  drawHeroPedestalFigure(charId) {
    this.drawFigureOnCanvas(this.el.charAvatarCanvas, charId);
  }

  renderCharDock() {
    const dock = this.el.charDock;
    if (!dock) return;
    const ordered = getOrderedRosterForDock(this.storeState);
    const sig = `${this.storeState.unlockedChars.join(',')}|${this.assetRev}`;
    if (dock.dataset.unlockSig === sig && dock.children.length === ordered.length) return;
    dock.dataset.unlockSig = sig;
    dock.innerHTML = '';
    const frag = document.createDocumentFragment();
    ordered.forEach((c) => {
      const unlocked = isCharacterUnlocked(this.storeState, c.id);
      const offer = STORE_OFFER_BY_ID[c.id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `char-dock-btn${unlocked ? '' : ' is-locked'}`;
      btn.dataset.charId = c.id;
      btn.dataset.unlocked = unlocked ? 'true' : 'false';
      btn.style.setProperty('--house-accent', c.primary);
      btn.title = unlocked
        ? `${c.name} — ${c.role}${c.ultimate ? ` · [R] ${c.ultimate.name}` : ''}`
        : `🔒 ${c.name} — Mở khóa tại Cửa Hàng (${(offer?.price || 1000).toLocaleString('vi-VN')} Galleon)`;
      btn.setAttribute(
        'aria-label',
        unlocked
          ? `Chọn ${c.name}`
          : `${c.name} đang khóa — Mở Cửa Hàng để mua (${(offer?.price || 1000).toLocaleString('vi-VN')} Galleon)`
      );
      btn.innerHTML = `
        <img class="char-dock-img" src="${this.getPortraitSrc(c.id)}" alt="" width="34" height="34" decoding="async" />
        <span class="char-dock-name">${escHtml(c.shortName || c.name)}</span>
        ${unlocked ? '' : '<span class="char-dock-lock" aria-hidden="true">🔒</span>'}
      `;
      btn.addEventListener('click', () => {
        if (unlocked) {
          this.selectCharacterById(c.id, { announce: true, scrollToActive: true, instantScroll: true });
        } else {
          this.openStore({ focusCharId: c.id });
        }
      });
      frag.appendChild(btn);
    });
    dock.appendChild(frag);
  }

  renderCharSpotlight() {
    this.selectedCharId = getSafeSelectedCharId(this.selectedCharId, this.storeState);
    const unlocked = this.getPlayableCharacters();
    const idx = Math.max(0, unlocked.findIndex((item) => item.id === this.selectedCharId));
    const c = unlocked[idx] || unlocked[0] || CHARACTERS[0];
    if (!c) return;

    // House ambient lighting across Hero Vault & Pedestal
    if (this.el.charRosterSection) {
      this.el.charRosterSection.style.setProperty('--house-accent', c.primary);
      this.el.charRosterSection.style.setProperty('--house-secondary', c.secondary || '#facc15');
    }
    if (this.el.charAvatarHalf) {
      this.el.charAvatarHalf.style.setProperty('--house-accent', c.primary);
    }
    if (this.el.heroHouseBadge) {
      this.el.heroHouseBadge.textContent = String(c.house || 'HOGWARTS').toUpperCase();
    }
    if (this.el.heroIndexBadge) {
      this.el.heroIndexBadge.textContent = `${idx + 1} / ${unlocked.length}`;
    }
    this.syncWalletUI();
    this.drawHeroPedestalFigure(c.id);

    if (!this.el.charSpotlight) return;
    const bar = (cur, max) =>
      `<span class="s-bar"><em style="inline-size:${Math.round((max / 9) * 100)}%"></em><i style="inline-size:${Math.round((cur / 9) * 100)}%"></i></span><strong class="s-val">${cur}/${max}</strong>`;

    const extraChips = [];
    if (c.start.needle > 0) extraChips.push(`<span class="gear-pill pink">💉 Kim ×${c.start.needle}</span>`);
    if (c.start.dart > 0) extraChips.push(`<span class="gear-pill purple">🎯 Tiêu ×${c.start.dart}</span>`);
    if (c.start.kick) extraChips.push('<span class="gear-pill gold">🥾 Đá Bom</span>');

    const ult = c.ultimate;
    const ultIcon = ult ? (ULT_ICONS[ult.id] || '✨') : '✨';
    const ultHtml = ult
      ? `
        <div class="aaa-ult-card" style="--ult-col:${escHtml(ult.color)}" title="Tuyệt chiêu [R]: ${escHtml(ult.name)} (${ult.cooldown}s) — ${escHtml(ult.desc)}">
          <div class="aaa-ult-top">
            <span class="spot-ult-key">R</span>
            <span class="aaa-ult-ico" aria-hidden="true">${ultIcon}</span>
            <strong class="aaa-ult-name">${escHtml(ult.name)}</strong>
            <span class="aaa-ult-cd">${ult.cooldown}s</span>
          </div>
          <p class="aaa-ult-desc">${escHtml(ult.desc)}</p>
        </div>
      `
      : '';

    this.el.charSpotlight.innerHTML = `
      <div class="char-stats">
        <span><em class="s-lbl">💧 BÓNG</em> ${bar(c.start.bombs, c.max.bombs)}</span>
        <span><em class="s-lbl">🔥 TIA</em> ${bar(c.start.power, c.max.power)}</span>
        <span><em class="s-lbl">⚡ TỐC</em> ${bar(c.start.speed, c.max.speed)}</span>
      </div>
      ${ultHtml}
      ${extraChips.length ? `<div class="char-stat-extras">${extraChips.join('')}</div>` : ''}
    `;
    this.updateLaunchSummary();
  }

  scrollActiveCharIntoTrack({ instant = false } = {}) {
    const track = this.el.charGrid;
    if (!track) return;
    const unlocked = this.getPlayableCharacters();
    const idx = Math.max(0, unlocked.findIndex((c) => c.id === this.selectedCharId));
    const slide = track.children[idx];
    if (!slide) return;
    if (track.clientWidth <= 0) {
      requestAnimationFrame(() => this.scrollActiveCharIntoTrack({ instant: true }));
      return;
    }
    const targetLeft =
      slide.offsetParent === track
        ? slide.offsetLeft
        : Math.round(idx * track.getBoundingClientRect().width);
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (Math.abs(track.scrollLeft - targetLeft) <= 1) {
      this.charScrollPendingIdx = null;
      return;
    }
    if (instant || reduced) {
      track.style.scrollBehavior = 'auto';
      track.scrollLeft = targetLeft;
      track.style.scrollBehavior = '';
      this.charScrollPendingIdx = null;
      return;
    }
    if (typeof track.scrollTo === 'function') {
      track.scrollTo({ left: targetLeft, behavior: 'smooth' });
    } else {
      track.scrollLeft = targetLeft;
    }
  }

  selectCharacterById(charId, opts = {}) {
    if (!isCharacterUnlocked(this.storeState, charId)) {
      this.openStore({ focusCharId: charId });
      return false;
    }
    const unlocked = this.getPlayableCharacters();
    const idx = unlocked.findIndex((item) => item.id === charId);
    if (idx < 0) return false;
    this.selectCharacterByIndex(idx, opts);
    return true;
  }

  selectCharacterByIndex(nextIdx, { announce = true, scrollToActive = true, fromSwipe = false, instantScroll = false } = {}) {
    const unlocked = this.getPlayableCharacters();
    const len = unlocked.length;
    if (!len) return;
    const prevIdx = Math.max(0, unlocked.findIndex((item) => item.id === this.selectedCharId));
    const idx = ((nextIdx % len) + len) % len;
    const c = unlocked[idx];
    if (!c) return;
    const useInstant = instantScroll || Math.abs(idx - prevIdx) > 1;
    this.selectedCharId = c.id;
    clearTimeout(this.charPendingResetTimer);
    if (scrollToActive && !fromSwipe && !useInstant) {
      this.charScrollPendingIdx = idx;
      this.charPendingResetTimer = setTimeout(() => {
        this.charScrollPendingIdx = null;
      }, 650);
    } else {
      this.charScrollPendingIdx = null;
    }
    this.updateCharHighlight({ scrollToActive, instantScroll: useInstant });
    if (this.el.charAvatarCanvas) {
      this.triggerTransientAnim(this.el.charAvatarCanvas, 'avatar-pop', 'charAvatarPop');
    }
    if (announce && this.el.charCarouselStatus) {
      this.el.charCarouselStatus.textContent = `Nhân vật đã mở ${idx + 1} trên ${len}: ${c.name}`;
    }
    this.cb.onSelectChar(c.id, this.getPlayerName(), this.selectedTeam);
  }

  renderCharGrid() {
    this.selectedCharId = getSafeSelectedCharId(this.selectedCharId, this.storeState);
    this.renderCharDock();
    if (!this.el.charGrid) return;
    const unlocked = this.getPlayableCharacters();
    const sig = unlocked.map((c) => c.id).join(',');
    const existingSlides = this.el.charGrid.querySelectorAll('.char-name-slide');
    if (this.lastUnlockedSig === sig && existingSlides.length === unlocked.length) {
      // Fast redraw full-body Hero Pedestal when AI sprites finish loading
      this.renderCharSpotlight();
      return;
    }
    this.lastUnlockedSig = sig;

    this.el.charGrid.innerHTML = '';
    unlocked.forEach((c, idx) => {
      const slide = document.createElement('div');
      slide.className = 'char-name-slide';
      slide.setAttribute('role', 'group');
      slide.setAttribute('aria-roledescription', 'slide');
      slide.setAttribute('aria-label', `${c.name} (${idx + 1} / ${unlocked.length})`);
      slide.dataset.charId = c.id;
      slide.dataset.charIdx = String(idx);
      slide.style.setProperty('--house-accent', c.primary);
      slide.innerHTML = `
        <span class="char-name-main">
          <span class="char-name-dot" aria-hidden="true"></span>
          <strong class="char-name-label">${escHtml(c.name)}</strong>
        </span>
        <span class="char-name-role">${escHtml(c.role)}</span>
      `;
      this.el.charGrid.appendChild(slide);
    });
    this.updateCharHighlight({ scrollToActive: true, instantScroll: true });
  }

  renderMapBriefing() {
    if (!this.el.mapBriefingBar) return;
    const m = MAPS[this.selectedMapIndex] || MAPS[0];
    if (!m) return;
    const isBossMode =
      this.selectedMode === 'boss' ||
      (this.selectedMode === 'online' && !this.el.onlineLobbyBox.hidden && this.onlineMode === 'boss');
    const isRoyaleBadges =
      this.selectedMode === 'royale' ||
      (this.selectedMode === 'online' && !this.el.onlineLobbyBox.hidden && this.onlineMode === 'royale');
    const showMega = Boolean(m.isMega || isRoyaleBadges);
    const sizeLabel = showMega
      ? (isBossMode ? '31×25 · 4P' : '31×25 · 20P')
      : `${m.width}×${m.height}`;

    let bossHint = '';
    if (isBossMode) {
      const b = BOSS_BY_ID[this.selectedBossId] || BOSSES[0];
      if (b) {
        bossHint = `<span class="brief-boss-pill" style="--boss-col:${escHtml(b.color)}">${escHtml(b.emoji)} ${escHtml(b.name)} (${b.hp} HP)</span>`;
      }
    }

    this.el.mapBriefingBar.innerHTML = `
      <div class="brief-preview-frame" aria-hidden="true">
        <canvas class="brief-preview-canvas" width="300" height="260"></canvas>
        <span class="brief-preview-order">0${m.order}</span>
      </div>
      <div class="brief-body">
        <div class="brief-head">
          <span class="brief-badge ${showMega ? 'mega' : 'classic'}">${escHtml(sizeLabel)}</span>
          <strong class="brief-title">${m.order}. ${escHtml(m.name)}</strong>
          ${bossHint}
        </div>
        <p class="brief-gimmick">${escHtml(m.gimmick || m.subtitle)}</p>
        <p class="brief-sub">${escHtml(m.subtitle || '')}</p>
      </div>
    `;
    const previewCv = this.el.mapBriefingBar.querySelector('.brief-preview-canvas');
    if (previewCv) this.atlas.drawMapThumbnail(previewCv, m);
  }

  renderMapStrip() {
    if (!this.el.mapStrip) return;
    const existingPills = this.el.mapStrip.querySelectorAll('.map-pill');
    if (existingPills.length === MAPS.length) {
      existingPills.forEach((pill, idx) => {
        const cv = pill.querySelector('canvas');
        if (cv && MAPS[idx]) this.atlas.drawMapThumbnail(cv, MAPS[idx]);
      });
      this.updateMapHighlight();
      this.renderMapBriefing();
      return;
    }

    const MAP_SHORT_TAGS = {
      quidditch_village: 'Bụi rậm ẩn thân',
      diagon_alley: 'Băng chuyền & Pháo nổ',
      potions_dungeon: 'Cổng Floo & Rào pha lê',
      great_hall_boss: 'Sân rộng · Săn Trùm',
      hogsmeade_snow: 'Tường băng & Sàn trượt',
      forbidden_forest: 'Rừng bụi & Rào pha lê',
      quidditch_stadium: 'Trụ Bludger bật bom',
      triwizard_maze: 'Mê cung · Cúp ở tâm'
    };

    this.el.mapStrip.innerHTML = '';
    MAPS.forEach((m, idx) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `map-pill${m.isMega ? ' is-mega' : ''}`;
      pill.dataset.mapIdx = String(idx);
      const fullSizeLabel = m.isMega ? '31×25 · 20P' : `${m.width}×${m.height}`;
      const compactSizeLabel = m.isMega ? '20P' : `${m.width}×${m.height}`;
      const badgeCls = m.isMega ? 'mega' : 'classic';
      const shortTag = MAP_SHORT_TAGS[m.id] || m.gimmick || m.subtitle;
      pill.title = `${m.order}. ${m.name} (${fullSizeLabel}) — ${m.subtitle}`;
      pill.innerHTML = `
        <div class="map-visual-wrap">
          <canvas class="map-thumb" width="150" height="130"></canvas>
          <span class="map-order-tag">0${m.order}</span>
        </div>
        <div class="map-meta">
          <div class="map-meta-top">
            <strong class="map-title">${escHtml(m.name)}</strong>
            <span class="map-size-badge ${badgeCls}">${compactSizeLabel}</span>
          </div>
          <span class="map-tag">${escHtml(shortTag)}</span>
        </div>
      `;
      this.atlas.drawMapThumbnail(pill.querySelector('canvas'), m);
      pill.addEventListener('click', () => {
        this.selectedMapIndex = idx;
        let extraSettings = null;
        if (this.selectedMode !== 'online') {
          if (m.isMega && this.selectedMode === 'ffa') {
            this.setActiveModeTab('royale');
          }
        } else if (this.el.onlineLobbyBox.hidden) {
          this.onlineMode = m.isMega ? 'royale' : 'ffa';
        } else if (this.onlineMode === 'boss') {
          extraSettings = { bossId: this.selectedBossId };
        } else if (m.isMega && this.onlineMode === 'ffa') {
          this.onlineMode = 'royale';
          if (this.el.lobbyModeSelect) this.el.lobbyModeSelect.value = 'royale';
          extraSettings = { mode: 'royale' };
        }
        this.updateMapHighlight();
        this.syncModeUI();
        this.cb.onSelectMap(idx, extraSettings);
      });
      pill.addEventListener('dblclick', () => {
        if (this.selectedMode !== 'online') this.triggerPlay();
      });
      this.el.mapStrip.appendChild(pill);
    });
    this.updateMapHighlight();
    this.updateMapBadges();
    this.renderMapBriefing();
  }

  renderItemIcons() {
    // Immediate crisp Boom Online 2007 Option 5A canvas fallback
    drawOption5AItemFallback(this.el.iconNeedle, 'needle');
    drawOption5AItemFallback(this.el.iconDart, 'dart');

    // Attempt loading high-craft PNG icons from /assets/items/*.png (silent fallback if missing)
    const tryItemPng = (kind, imgEl, canvasEl) => {
      if (!imgEl || this.itemImgLoaded[kind]) return;
      const probe = new Image();
      probe.decoding = 'async';
      probe.onload = () => {
        if (probe.naturalWidth > 0) {
          this.itemImgLoaded[kind] = true;
          imgEl.src = probe.src;
          imgEl.hidden = false;
          if (canvasEl) canvasEl.hidden = true;
        }
      };
      probe.onerror = () => {
        imgEl.hidden = true;
        if (canvasEl) canvasEl.hidden = false;
      };
      probe.src = `./assets/items/item_${kind}.png?v=${ASSET_VER}`;
    };

    tryItemPng('needle', this.el.imgNeedle, this.el.iconNeedle);
    tryItemPng('dart', this.el.imgDart, this.el.iconDart);
  }

  refreshAssets() {
    this.assetRev++;
    this.renderCharGrid();
    this.renderMapStrip();
    this.renderItemIcons();
    this.lastRosterSig = '';
    this.lastRoyaleSelfSig = '';
    this.lastTop3Sig = '';
  }

  triggerPlay() {
    if (this.selectedMode === 'adventure') {
      this.cb.onStartAdventure?.({
        stage: this.adventureStage,
        charId: this.selectedCharId,
        name: this.getPlayerName(),
        resumeRun: false
      });
      return;
    }
    if (this.selectedMode === 'online') {
      if (!this.el.onlineLobbyBox.hidden && !this.el.btnOnlineStart.disabled) {
        this.cb.onStartOnline();
      }
      return;
    }
    this.cb.onStartOffline({
      mode: this.selectedMode,
      mapIndex: this.selectedMapIndex,
      bossId: this.selectedBossId,
      charId: this.selectedCharId,
      name: this.getPlayerName()
    });
  }

  bindEvents() {
    this.el.btnStartOffline.addEventListener('click', () => this.triggerPlay());
    if (this.el.btnQuickPlay) {
      this.el.btnQuickPlay.addEventListener('click', () => this.triggerPlay());
    }

    this.el.btnCreateRoom.addEventListener('click', () => {
      const curMap = MAPS[this.selectedMapIndex] || MAPS[0];
      const createMode = curMap.isMega ? 'royale' : 'ffa';
      this.onlineMode = createMode;
      this.cb.onCreateRoom({
        name: this.getPlayerName(),
        charId: this.selectedCharId,
        mode: createMode,
        mapIndex: this.selectedMapIndex,
        bossId: this.selectedBossId
      });
    });

    this.el.btnJoinRoom.addEventListener('click', () => {
      const code = this.el.roomCodeInput.value.trim().toUpperCase();
      if (!code) return this.setOnlineMessage('Nhập mã phòng 6 ký tự trước nhé!', true);
      this.cb.onJoinRoom({ code, name: this.getPlayerName(), charId: this.selectedCharId });
    });

    this.el.btnRefreshRooms.addEventListener('click', () => this.cb.onRefreshRooms());
    this.el.btnOnlineStart.addEventListener('click', () => this.cb.onStartOnline());
    this.el.btnOnlineLeave.addEventListener('click', () => this.cb.onLeaveOnline());

    this.el.lobbyModeSelect.addEventListener('change', () => {
      const nextMode = this.el.lobbyModeSelect.value;
      this.onlineMode = nextMode;
      let mapIdx = this.selectedMapIndex;
      if (nextMode === 'boss') {
        const boss = BOSS_BY_ID[this.selectedBossId] || BOSSES[0];
        mapIdx = boss.defaultMapIndex;
      } else if (nextMode === 'royale') {
        if (mapIdx < 4) mapIdx = 4;
      } else if (nextMode === 'ffa' || nextMode === 'team') {
        if (MAPS[mapIdx]?.isMega) mapIdx = 0;
      }
      this.selectedMapIndex = mapIdx;
      this.updateMapHighlight();
      this.syncModeUI();
      this.cb.onOnlineSettings({ mode: this.onlineMode, mapIndex: mapIdx, bossId: this.selectedBossId });
    });

    if (this.el.lobbyBossSelect) {
      this.el.lobbyBossSelect.addEventListener('change', () => {
        const nextBoss = this.el.lobbyBossSelect.value;
        if (!Object.hasOwn(BOSS_BY_ID, nextBoss)) return;
        this.selectedBossId = nextBoss;
        const boss = BOSS_BY_ID[nextBoss];
        if (boss && Number.isInteger(boss.defaultMapIndex)) {
          this.selectedMapIndex = boss.defaultMapIndex;
          this.updateMapHighlight();
        }
        this.updateBossChipHighlight();
        this.syncModeUI();
        this.cb.onOnlineSettings({ mode: this.onlineMode, mapIndex: this.selectedMapIndex, bossId: this.selectedBossId });
      });
    }

    this.el.lobbyTeamPick.querySelectorAll('[data-team]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedTeam = Number(btn.dataset.team) === 1 ? 1 : 0;
        this.cb.onSelectChar(this.selectedCharId, this.getPlayerName(), this.selectedTeam);
      });
    });

    this.el.btnToggleCrt.addEventListener('click', () => this.cb.onToggleCrt());
    this.el.btnToggleMute.addEventListener('click', () => this.cb.onToggleMute());
    this.el.btnUseNeedle.addEventListener('click', () => this.cb.onTriggerItem('needle'));
    this.el.btnUseDart.addEventListener('click', () => this.cb.onTriggerItem('dart'));
    if (this.el.btnUseUlt) this.el.btnUseUlt.addEventListener('click', () => this.cb.onTriggerItem('ultimate'));
    if (this.el.btnUseRemote) this.el.btnUseRemote.addEventListener('click', () => this.cb.onTriggerItem('remote'));
    document.querySelectorAll('.hud-emote-btn[data-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const emoteId = btn.dataset.emote;
        if (!emoteId || !Object.hasOwn(EMOTE_BY_ID, emoteId)) return;
        this.emoteCooldownUntil = performance.now() + 1200;
        this.cb.onEmote?.(emoteId);
      });
    });
    this.el.btnRematch.addEventListener('click', () => this.cb.onRematch());
    this.el.btnBackMenu.addEventListener('click', () => this.cb.onReturnMenu());
    if (this.el.miniUseUlt) this.el.miniUseUlt.addEventListener('click', () => this.cb.onTriggerItem('ultimate'));
    if (this.el.miniUseRemote) this.el.miniUseRemote.addEventListener('click', () => this.cb.onTriggerItem('remote'));
    if (this.el.miniUseNeedle) this.el.miniUseNeedle.addEventListener('click', () => this.cb.onTriggerItem('needle'));
    if (this.el.miniUseDart) this.el.miniUseDart.addEventListener('click', () => this.cb.onTriggerItem('dart'));
    if (this.el.miniZoomToggle) this.el.miniZoomToggle.addEventListener('click', () => this.cb.onToggleMobileZoom?.());
    if (this.el.miniSpectate) this.el.miniSpectate.addEventListener('click', () => this.cb.onCycleSpectate?.());
    if (this.el.miniRematch) this.el.miniRematch.addEventListener('click', () => this.cb.onRematch());
    if (this.el.miniBackMenu) this.el.miniBackMenu.addEventListener('click', () => this.cb.onReturnMenu());
    if (this.el.btnToggleHud) this.el.btnToggleHud.addEventListener('click', () => this.toggleSideHud());
    if (this.el.btnCloseHud) this.el.btnCloseHud.addEventListener('click', () => this.setSideHudOpen(false));
    if (this.el.hudBackdrop) this.el.hudBackdrop.addEventListener('click', () => this.setSideHudOpen(false));
    this.el.btnEndReplay.addEventListener('click', () => this.cb.onRematch());
    if (this.el.btnEndStore) {
      this.el.btnEndStore.addEventListener('click', () => {
        this.cb.onReturnMenu?.();
        this.openStore();
      });
    }
    this.el.btnEndMenu.addEventListener('click', () => this.cb.onReturnMenu());

    // Store Page Navigation, Category Tabs, House Filter & Native <dialog> Checkout
    if (this.el.btnStoreOpen) this.el.btnStoreOpen.addEventListener('click', () => this.openStore());
    if (this.el.btnWalletOpen) this.el.btnWalletOpen.addEventListener('click', () => this.openStore());
    if (this.el.heroUnlockPill) this.el.heroUnlockPill.addEventListener('click', () => this.openStore({ tab: 'locked' }));
    if (this.el.btnStoreBack) this.el.btnStoreBack.addEventListener('click', () => this.setScreen('menu'));
    if (this.el.btnStoreVaultJump) this.el.btnStoreVaultJump.addEventListener('click', () => this.setStoreTab('vault'));

    if (this.el.storeTablist) {
      const tabs = [...this.el.storeTablist.querySelectorAll('[role="tab"]')];
      tabs.forEach((tab, idx) => {
        tab.addEventListener('click', () => this.setStoreTab(tab.dataset.storeTab));
        tab.addEventListener('keydown', (e) => {
          let targetIdx = null;
          if (e.key === 'ArrowRight') targetIdx = (idx + 1) % tabs.length;
          else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') targetIdx = 0;
          else if (e.key === 'End') targetIdx = tabs.length - 1;
          if (targetIdx !== null) {
            e.preventDefault();
            tabs[targetIdx].focus();
            this.setStoreTab(tabs[targetIdx].dataset.storeTab);
          }
        });
      });
    }

    if (this.el.storeHouseFilters) {
      this.el.storeHouseFilters.querySelectorAll('.store-house-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          this.storeHouse = chip.dataset.house || 'all';
          this.el.storeHouseFilters.querySelectorAll('.store-house-chip').forEach((c) => {
            c.classList.toggle('active', c === chip);
          });
          this.renderStorePage();
        });
      });
    }

    if (this.el.btnStoreDlgClose) this.el.btnStoreDlgClose.addEventListener('click', () => this.closeStoreDialog());
    if (this.el.btnStoreDlgConfirm) this.el.btnStoreDlgConfirm.addEventListener('click', () => this.confirmStoreDialog());
    if (this.el.btnStoreDlgVault) {
      this.el.btnStoreDlgVault.addEventListener('click', () => {
        this.closeStoreDialog();
        this.setStoreTab('vault');
      });
    }
    if (this.el.storePurchaseDialog && typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      const dlg = this.el.storePurchaseDialog;
      const outside = (ev) => {
        const r = dlg.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      let pressedOutside = false;
      dlg.addEventListener('pointerdown', (ev) => { pressedOutside = outside(ev); });
      dlg.addEventListener('pointerup', (ev) => {
        if (pressedOutside && outside(ev)) this.closeStoreDialog();
        pressedOutside = false;
      });
    }

    // Adventure 777-Stage Menu & Dialog Controls
    if (this.el.btnAdvResume) {
      this.el.btnAdvResume.addEventListener('click', () => {
        const run = this.adventureProgress?.activeRun;
        if (!run) return;
        this.selectedCharId = getSafeSelectedCharId(run.charId || this.selectedCharId, this.storeState);
        this.updateCharHighlight();
        this.cb.onStartAdventure?.({
          stage: run.currentStage,
          charId: this.selectedCharId,
          name: this.getPlayerName(),
          resumeRun: true
        });
      });
    }
    if (this.el.btnAdvNewRun) {
      this.el.btnAdvNewRun.addEventListener('click', () => {
        this.cb.onStartAdventure?.({
          stage: this.adventureStage,
          charId: this.selectedCharId,
          name: this.getPlayerName(),
          resumeRun: false,
          freshRun: true
        });
      });
    }
    if (this.el.advSandboxCheck) {
      this.el.advSandboxCheck.addEventListener('change', () => {
        setSandboxUnlock(this.el.advSandboxCheck.checked);
        this.refreshAdventureMenu(this.adventureStage);
      });
    }
    document.querySelectorAll('.adv-filter-btn[data-adv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.adventureFilter = btn.dataset.advFilter || 'all';
        document.querySelectorAll('.adv-filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderAdventureStageGrid();
      });
    });
    const jumpToInputStage = () => {
      const val = Math.max(1, Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(this.el.advJumpInput?.value) || 1)));
      const act = getActForStage(val);
      this.adventureActId = act.id;
      if (isStageUnlocked(this.adventureProgress, val)) {
        this.adventureStage = val;
      }
      this.renderAdventureActTabs();
      this.renderAdventureStageGrid();
      this.renderAdventureStageBriefing();
      this.syncModeUI();
      const targetCell = this.el.advStageGrid?.querySelector(`.adv-stage-cell[data-stage="${val}"]`);
      targetCell?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    if (this.el.btnAdvJump) this.el.btnAdvJump.addEventListener('click', jumpToInputStage);
    if (this.el.advJumpInput) {
      this.el.advJumpInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          jumpToInputStage();
        }
      });
    }
    if (this.el.btnAdvClearReplay) {
      this.el.btnAdvClearReplay.addEventListener('click', () => {
        this.closeAdventureDialogs();
        this.cb.onAdventureRetryStage?.();
      });
    }
    if (this.el.btnAdvClearMap) {
      this.el.btnAdvClearMap.addEventListener('click', () => {
        this.closeAdventureDialogs();
        this.cb.onReturnMenu();
      });
    }
    if (this.el.btnAdvFailRetry) {
      this.el.btnAdvFailRetry.addEventListener('click', () => {
        this.closeAdventureDialogs();
        this.cb.onAdventureRetryStage?.();
      });
    }
    if (this.el.btnAdvFailMap) {
      this.el.btnAdvFailMap.addEventListener('click', () => {
        this.closeAdventureDialogs();
        this.cb.onReturnMenu();
      });
    }
    // 2-Half Character Name Box Left/Right Click, Swipe-Snap & Keyboard Navigation (cycles ONLY unlocked wizards!)
    const stepChar = (delta) => {
      const unlocked = this.getPlayableCharacters();
      const curIdx =
        this.charScrollPendingIdx !== null && this.charScrollPendingIdx !== undefined
          ? this.charScrollPendingIdx
          : Math.max(0, unlocked.findIndex((c) => c.id === this.selectedCharId));
      this.selectCharacterByIndex(curIdx + delta, { announce: true, scrollToActive: true });
    };
    if (this.el.btnCharPrev) {
      this.el.btnCharPrev.addEventListener('click', () => stepChar(-1));
    }
    if (this.el.btnCharNext) {
      this.el.btnCharNext.addEventListener('click', () => stepChar(1));
    }
    if (this.el.charGrid) {
      this.el.charGrid.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          stepChar(e.key === 'ArrowRight' ? 1 : -1);
        }
      });
      const onNameTrackSettled = () => {
        const track = this.el.charGrid;
        if (!track || track.clientWidth <= 0) return;
        const unlocked = this.getPlayableCharacters();
        if (!unlocked.length) return;
        const slideW = track.getBoundingClientRect().width || track.clientWidth;
        const settledIdx = Math.max(
          0,
          Math.min(unlocked.length - 1, Math.round(track.scrollLeft / slideW))
        );
        if (this.charScrollPendingIdx !== null && this.charScrollPendingIdx !== undefined) {
          if (settledIdx === this.charScrollPendingIdx) {
            clearTimeout(this.charPendingResetTimer);
            this.charScrollPendingIdx = null;
            return;
          }
          const targetSlide = track.children[this.charScrollPendingIdx];
          const expectedLeft =
            targetSlide && targetSlide.offsetParent === track
              ? targetSlide.offsetLeft
              : Math.round(this.charScrollPendingIdx * slideW);
          if (Math.abs(track.scrollLeft - expectedLeft) > 4) {
            clearTimeout(this.charPendingResetTimer);
            this.charScrollPendingIdx = null;
            return;
          }
          clearTimeout(this.charPendingResetTimer);
          this.charScrollPendingIdx = null;
        }
        const c = unlocked[settledIdx];
        if (c && c.id !== this.selectedCharId) {
          this.selectCharacterByIndex(settledIdx, { announce: true, scrollToActive: false, fromSwipe: true });
        }
      };
      if (typeof window !== 'undefined' && 'onscrollend' in window) {
        this.el.charGrid.addEventListener('scrollend', onNameTrackSettled);
      } else {
        this.el.charGrid.addEventListener(
          'scroll',
          () => {
            clearTimeout(this.charScrollSettleTimer);
            this.charScrollSettleTimer = setTimeout(onNameTrackSettled, 120);
          },
          { passive: true }
        );
      }
      // Keep snapped name slide aligned on viewport resize
      window.addEventListener('resize', () => {
        if (this.el.menu && !this.el.menu.hidden) {
          this.scrollActiveCharIntoTrack({ instant: true });
        }
      });
    }

    // Native <dialog> Controls Guide (Modern Web Guidance)
    const openControls = () => {
      const dlg = this.el.controlsDialog;
      if (!dlg || dlg.open) return;
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    };
    const closeControls = () => {
      const dlg = this.el.controlsDialog;
      if (!dlg) return;
      if (dlg.open && typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
    };
    if (this.el.btnControlsOpen) this.el.btnControlsOpen.addEventListener('click', openControls);
    if (this.el.btnControlsFooter) this.el.btnControlsFooter.addEventListener('click', openControls);
    if (this.el.btnControlsClose) this.el.btnControlsClose.addEventListener('click', closeControls);
    if (this.el.controlsDialog) {
      this.el.controlsDialog.addEventListener('click', (e) => {
        if (e.target === this.el.controlsDialog) closeControls();
      });
    }

    // Reset returnValue on close per Modern Web Guidance!
    for (const dlg of [this.el.advClearDialog, this.el.advFailDialog, this.el.controlsDialog, this.el.storePurchaseDialog]) {
      if (!dlg) continue;
      dlg.addEventListener('close', () => {
        dlg.returnValue = '';
        if (dlg === this.el.storePurchaseDialog) this.storePendingDialog = null;
      });
    }
  }

  getPlayerName() {
    return (this.el.playerName.value || '').trim().slice(0, 18) || 'Phù Thủy';
  }

  updateCharHighlight({ scrollToActive = true, instantScroll = false } = {}) {
    this.el.charGrid.querySelectorAll('.char-name-slide').forEach((slide) => {
      const isActive = slide.dataset.charId === this.selectedCharId;
      slide.classList.toggle('active', isActive);
      slide.setAttribute('aria-current', isActive ? 'true' : 'false');
    });
    if (this.el.charDock) {
      this.el.charDock.querySelectorAll('.char-dock-btn').forEach((btn) => {
        const isActive = btn.dataset.charId === this.selectedCharId;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
    }
    this.renderCharSpotlight();
    if (scrollToActive) this.scrollActiveCharIntoTrack({ instant: instantScroll });
  }

  updateMapHighlight() {
    this.el.mapStrip.querySelectorAll('.map-pill').forEach((pill) => {
      const isActive = Number(pill.dataset.mapIdx) === this.selectedMapIndex;
      pill.classList.toggle('active', isActive);
      pill.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
    this.renderMapBriefing();
    this.updateLaunchSummary();
  }

  updateLaunchSummary() {
    if (!this.el.launchSummary) return;
    const c = CHAR_BY_ID[this.selectedCharId] || CHARACTERS[0];
    const m = MAPS[this.selectedMapIndex] || MAPS[0];
    const modeNames = {
      ffa: 'Đấu Tự Do (4P)',
      adventure: `Phiêu Lưu · Tầng #${this.adventureStage}/777`,
      royale: 'Đại Chiến 20P',
      team: m?.isMega ? 'Chia Đội 10v10' : 'Chia Đội 2v2',
      boss: `Săn ${BOSS_CHIP_NAME[this.selectedBossId] || 'Basilisk'}`,
      online: this.inOnlineLobby ? 'Phòng Online (Đã vào)' : 'Phòng Online'
    };
    const arenaText = this.selectedMode === 'adventure'
      ? `Năm ${this.adventureActId} · ${getAdventureStageSummary(this.adventureStage)?.mapName || 'Hogwarts'}`
      : `${m.order}. ${m.name}`;
    this.el.launchSummary.innerHTML = `
      <span class="summary-pill mode">${escHtml(modeNames[this.selectedMode] || 'Đấu Tự Do')}</span>
      <span class="summary-sep" aria-hidden="true">·</span>
      <span class="summary-pill arena">🗺️ ${escHtml(arenaText)}</span>
      <span class="summary-sep" aria-hidden="true">·</span>
      <span class="summary-pill hero">🧙 ${escHtml(c?.shortName || 'Harry')}</span>
    `;
  }

  updateMapBadges() {
    if (!this.el.mapStrip) return;
    const isBossMode =
      this.selectedMode === 'boss' ||
      (this.selectedMode === 'online' && !this.el.onlineLobbyBox.hidden && this.onlineMode === 'boss');
    const isRoyaleBadges =
      this.selectedMode === 'royale' ||
      (this.selectedMode === 'online' && !this.el.onlineLobbyBox.hidden && this.onlineMode === 'royale');
    this.el.mapStrip.querySelectorAll('.map-pill').forEach((pill) => {
      const idx = Number(pill.dataset.mapIdx);
      const m = MAPS[idx];
      if (!m) return;
      const showMega = Boolean(m.isMega || isRoyaleBadges);
      const fullSizeLabel = showMega
        ? (isBossMode ? '31×25 · 4P' : '31×25 · 20P')
        : `${m.width}×${m.height}`;
      const compactSizeLabel = showMega
        ? (isBossMode ? '31×25' : '20P')
        : `${m.width}×${m.height}`;
      const badge = pill.querySelector('.map-size-badge');
      if (badge) {
        badge.textContent = compactSizeLabel;
        badge.classList.toggle('mega', showMega);
        badge.classList.toggle('classic', !showMega);
      }
      pill.title = `${m.order}. ${m.name} (${fullSizeLabel}) — ${m.subtitle}`;
    });
  }

  syncModeUI() {
    const isOnline = this.selectedMode === 'online';
    const isBoss = this.selectedMode === 'boss';
    const isAdventure = this.selectedMode === 'adventure';
    const curMap = MAPS[this.selectedMapIndex] || MAPS[0];
    const isRoyaleOrMega = !isBoss && !isAdventure && (this.selectedMode === 'royale' || Boolean(curMap?.isMega));
    const isRoyaleBadges =
      this.selectedMode === 'royale' ||
      (isOnline && !this.el.onlineLobbyBox.hidden && this.onlineMode === 'royale');
    this.el.menuShell.classList.toggle('online-mode', isOnline);
    this.el.menuShell.classList.toggle('adventure-mode', isAdventure);
    this.el.onlineSection.hidden = !isOnline;
    if (this.el.mapSection) this.el.mapSection.hidden = isAdventure;
    if (this.el.adventureSection) this.el.adventureSection.hidden = !isAdventure;
    if (this.el.bossPickerBar) {
      this.el.bossPickerBar.hidden = !isBoss;
    }
    this.el.btnStartOffline.hidden = isOnline;
    if (this.el.btnQuickPlay) {
      this.el.btnQuickPlay.hidden = isOnline;
      this.el.btnQuickPlay.disabled = isOnline;
    }
    this.updateMapBadges();
    this.renderMapBriefing();
    if (this.el.mapSectionLabel) {
      if (isBoss) {
        this.el.mapSectionLabel.textContent = 'CHỌN ĐẠI TRÙM & ĐẤU TRƯỜNG';
      } else if (isOnline) {
        this.el.mapSectionLabel.textContent = 'ĐẤU TRƯỜNG PHÒNG ONLINE';
      } else {
        this.el.mapSectionLabel.textContent = isRoyaleBadges
          ? 'ĐẤU TRƯỜNG ĐẠI CHIẾN 20 NGƯỜI'
          : 'ĐẤU TRƯỜNG HOGWARTS';
      }
    }
    if (this.el.mapModePill) {
      if (isBoss) {
        this.el.mapModePill.textContent = '4 ĐẠI TRÙM · CO-OP 4P';
      } else if (isRoyaleBadges) {
        this.el.mapModePill.textContent = '8 BẢN ĐỒ · 31×25 · 20P';
      } else {
        this.el.mapModePill.textContent = '8 BẢN ĐỒ · 15×13 & 31×25';
      }
    }
    if (!isOnline) {
      let ctaText = '▶ VÀO TRẬN ĐẤU TỰ DO';
      if (isAdventure) {
        ctaText = `🗺️ VÀO TẦNG #${this.adventureStage} / ${ADVENTURE_TOTAL_STAGES}`;
      } else if (isBoss) {
        const bName = BOSS_SHORT_LABEL[this.selectedBossId] || 'TỬ XÀ BASILISK';
        ctaText = `⚔️ VÀO SĂN ${bName}`;
      } else if (this.selectedMode === 'royale' || (curMap?.isMega && this.selectedMode !== 'team')) {
        ctaText = '⚔️ VÀO ĐẠI CHIẾN 20P';
      } else if (this.selectedMode === 'team' && curMap?.isMega) {
        ctaText = '⚔️ VÀO ĐẠI CHIẾN 10v10';
      } else {
        const labels = {
          ffa: '▶ VÀO TRẬN ĐẤU TỰ DO',
          team: '🛡️ VÀO CHIA ĐỘI 2v2'
        };
        ctaText = labels[this.selectedMode] || '▶ VÀO TRẬN';
      }
      this.el.btnStartOffline.textContent = ctaText;
      this.el.btnStartOffline.classList.toggle('royale-cta', isRoyaleOrMega);
      this.el.btnStartOffline.classList.toggle('emerald', !isRoyaleOrMega);
    }
    this.updateLaunchSummary();
    this.syncRoomAutoRefresh();
  }

  setOnlineMessage(text, isError = false) {
    if (this.el.onlineStatusText) {
      this.el.onlineStatusText.textContent = text;
    } else if (this.el.onlineStatus) {
      this.el.onlineStatus.textContent = text;
    }
    if (this.el.onlineStatus) {
      this.el.onlineStatus.classList.toggle('error', isError);
    }
  }

  updateNetStatus(status) {
    this.lastNetStatus = status || null;
    const pills = [this.el.hudNetPill, this.el.miniPing, this.el.onlineNetBadge].filter(Boolean);
    if (!status || (!status.connected && !status.reconnecting && !status.transport)) {
      for (const el of pills) el.hidden = true;
      return;
    }

    let text = '';
    let quality = 'warn';
    if (status.reconnecting) {
      text = 'Đang kết nối lại...';
      quality = 'warn';
    } else if (status.connected) {
      const proto = status.transport === 'ws' ? 'WS' : 'SSE';
      const ms = typeof status.pingMs === 'number' ? `${status.pingMs}ms` : '--ms';
      text = `${proto} · ${ms}`;
      if (status.transport === 'ws' && (status.pingMs === null || status.pingMs < 90)) {
        quality = 'good';
      } else if (status.pingMs !== null && status.pingMs >= 200) {
        quality = 'bad';
      } else {
        quality = 'warn';
      }
    } else {
      text = 'Mất kết nối';
      quality = 'bad';
    }

    for (const el of pills) {
      el.hidden = false;
      el.textContent = text;
      el.classList.remove('good', 'warn', 'bad');
      el.classList.add(quality);
    }
  }

  renderOpenRooms(rooms) {
    this.el.onlineRoomsList.innerHTML = '';
    if (!rooms || !rooms.length) {
      this.el.onlineRoomsList.innerHTML = '<div class="empty-note">Chưa có phòng đang mở — bấm "Tạo Phòng Boom Mới" để rủ bạn bè!</div>';
      return;
    }
    for (const r of rooms) {
      const row = document.createElement('div');
      row.className = 'open-room-row';
      const effMax = r.mode === 'boss' ? 4 : (r.maxPlayers || 4);
      const isRoyaleRoom = r.mode !== 'boss' && (effMax > 4 || r.mode === 'royale');
      let modeTag = '💧 FFA';
      let modeCls = '';
      if (r.mode === 'boss') {
        const b = BOSS_BY_ID[r.bossId] || BOSS_BY_ID[getDefaultBossForMap(r.mapIndex)] || BOSSES[0];
        modeTag = `${b.emoji} ${BOSS_CHIP_NAME[b.id] || b.name}`;
        modeCls = 'boss';
      } else if (isRoyaleRoom) {
        modeTag = r.mode === 'team' ? '⚔️ 10v10' : '⚔️ 20P';
        modeCls = 'royale';
      } else if (r.mode === 'team') {
        modeTag = '🛡️ 2v2';
      }
      const canJoin = r.status === 'lobby' && (r.humanCount || 0) < effMax;
      row.innerHTML = `
        <div class="open-room-info">
          <span class="open-room-code">#${escHtml(r.code)}</span>
          <span class="open-room-mode ${modeCls}">${escHtml(modeTag)}</span>
          <span class="open-room-players">👥 ${r.humanCount || 0}/${effMax}</span>
          <span class="open-room-meta">${escHtml(r.hostName)} · ${escHtml(r.mapName)}</span>
        </div>
        <button type="button" class="g-btn emerald sm" ${canJoin ? '' : 'disabled'}>${r.status === 'lobby' ? 'VÀO NGAY' : 'ĐANG ĐẤU'}</button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        this.cb.onJoinRoom({ code: r.code, name: this.getPlayerName(), charId: this.selectedCharId });
      });
      this.el.onlineRoomsList.appendChild(row);
    }
  }

  renderOnlineLobby(snap, myId) {
    const inRoom = Boolean(snap && snap.online && snap.status === 'lobby');
    this.inOnlineLobby = inRoom;
    this.el.onlineLobbyBox.hidden = !inRoom;
    this.el.onlineJoinBox.hidden = inRoom;
    if (!inRoom) {
      this.el.mapStrip.querySelectorAll('.map-pill').forEach((btn) => { btn.disabled = false; });
      if (this.el.lobbyRoster) this.el.lobbyRoster.classList.remove('royale-lobby');
      if (this.el.lobbyBossSelect) this.el.lobbyBossSelect.hidden = true;
      this.onlineMode = MAPS[this.selectedMapIndex]?.isMega ? 'royale' : 'ffa';
      this.syncModeUI();
      return;
    }

    if (Number.isInteger(snap.mapIndex) && snap.mapIndex !== this.selectedMapIndex) {
      this.selectedMapIndex = snap.mapIndex;
      this.updateMapHighlight();
    }
    if (snap.bossId && Object.hasOwn(BOSS_BY_ID, snap.bossId)) {
      this.selectedBossId = snap.bossId;
    } else {
      this.selectedBossId = getDefaultBossForMap(snap.mapIndex);
    }
    this.updateBossChipHighlight();

    const curMap = MAPS[snap.mapIndex] || MAPS[0];
    const maxPlayers = snap.mode === 'boss'
      ? 4
      : (snap.maxPlayers || ((snap.mode === 'royale' || curMap.isMega) ? 20 : 4));
    const isRoyaleLobby = snap.mode !== 'boss' && maxPlayers > 4;

    this.el.lobbyCodeBadge.textContent = snap.code;
    this.el.lobbyRoster.classList.toggle('royale-lobby', isRoyaleLobby);
    this.el.lobbyRoster.innerHTML = '';
    const humans = (snap.lobbyPlayers || []).filter((p) => !p.isBot);
    for (const p of humans) {
      const def = CHAR_BY_ID[p.charId] || CHARACTERS[0];
      const div = document.createElement('div');
      const teamCls = snap.mode === 'team' ? (p.team === 0 ? 'team-red' : 'team-blue') : '';
      div.className = `roster-item ${teamCls}`;
      div.innerHTML = `
        <canvas class="mini-avatar" width="64" height="80"></canvas>
        <div class="hp-info">
          <div class="hp-name">${escHtml(p.name)}</div>
          <div class="muted">${escHtml(def.shortName)}</div>
        </div>
        ${p.id === snap.host ? '<span class="tag-host">CHỦ</span>' : ''}
      `;
      this.atlas.drawPortrait(div.querySelector('canvas'), def.id, 'normal');
      this.el.lobbyRoster.appendChild(div);

      if (p.id === myId) {
        this.selectedTeam = p.team === 1 ? 1 : 0;
      }
    }

    if (isRoyaleLobby) {
      for (let seat = humans.length + 1; seat <= maxPlayers; seat++) {
        const slot = document.createElement('div');
        slot.className = 'roster-item bot-slot';
        slot.textContent = `#${seat} · Bot`;
        this.el.lobbyRoster.appendChild(slot);
      }
    }

    if (this.el.lobbyHint) {
      this.el.lobbyHint.textContent = isRoyaleLobby
        ? `${humans.length}/${maxPlayers} người chơi · tự điền Bot đủ ${maxPlayers} phù thủy`
        : `${humans.length}/${maxPlayers} người chơi · tự điền AI Bot thông minh cho đủ ${maxPlayers} phù thủy khi bắt đầu.`;
    }

    const isHost = snap.host === myId;
    this.el.lobbyModeSelect.disabled = !isHost;
    this.el.lobbyModeSelect.value = snap.mode || 'ffa';
    this.onlineMode = snap.mode || 'ffa';
    if (this.el.lobbyBossSelect) {
      this.el.lobbyBossSelect.hidden = snap.mode !== 'boss';
      this.el.lobbyBossSelect.disabled = !isHost;
      this.el.lobbyBossSelect.value = this.selectedBossId;
    }
    this.el.lobbyTeamPick.hidden = snap.mode !== 'team';
    this.el.lobbyTeamPick.querySelectorAll('[data-team]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.team) === this.selectedTeam);
    });
    this.el.mapStrip.querySelectorAll('.map-pill').forEach((btn) => { btn.disabled = !isHost; });
    this.el.btnOnlineStart.disabled = !isHost;
    this.el.btnOnlineStart.textContent = isHost
      ? (isRoyaleLobby
        ? (snap.mode === 'team' ? 'VÀO ĐẠI CHIẾN 10v10 ONLINE →' : 'VÀO ĐẠI CHIẾN 20P ONLINE →')
        : 'BẮT ĐẦU TRẬN ONLINE →')
      : 'ĐANG ĐỢI CHỦ PHÒNG BẮT ĐẦU...';
    this.syncModeUI();
  }

  isNarrowViewport() {
    if (this.el.gameView?.classList.contains('is-mobile-arena')) return true;
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return (
      window.matchMedia('(max-width: 959px)').matches ||
      window.matchMedia('(max-height: 540px) and (max-width: 1180px)').matches
    );
  }

  updateMobileZoomButton(mode, visible) {
    const btn = this.el.miniZoomToggle;
    if (!btn) return;
    btn.hidden = !visible;
    const isZoom = mode !== 'fit';
    btn.classList.toggle('active', isZoom);
    btn.setAttribute('aria-pressed', String(isZoom));
    btn.textContent = isZoom ? '🔍 Phóng' : '🗺️ Toàn';
    btn.title = isZoom
      ? 'Đang phóng to màn hình ingame — bấm để xem toàn bản đồ'
      : 'Đang xem toàn bản đồ — bấm để phóng to màn hình ingame';
  }

  setSideHudOpen(open) {
    if (!this.el.sideHud) return;
    if (this.isNarrowViewport()) {
      this.el.sideHud.classList.toggle('drawer-open', open);
      if (this.el.hudBackdrop) this.el.hudBackdrop.classList.toggle('visible', open);
      if (this.el.btnToggleHud) this.el.btnToggleHud.textContent = open ? '✕' : '☰';
    } else {
      this.el.gameView.classList.toggle('desktop-hud-collapsed', !open);
      this.el.sideHud.classList.remove('drawer-open');
      if (this.el.hudBackdrop) this.el.hudBackdrop.classList.remove('visible');
      if (this.el.btnToggleHud) this.el.btnToggleHud.textContent = open ? '✕' : '☰ HUD';
    }
    if (!open && document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }

  toggleSideHud() {
    if (!this.el.sideHud) return;
    if (this.isNarrowViewport()) {
      const isOpen = this.el.sideHud.classList.contains('drawer-open');
      this.setSideHudOpen(!isOpen);
    } else {
      const isCollapsed = this.el.gameView.classList.contains('desktop-hud-collapsed');
      this.setSideHudOpen(isCollapsed);
    }
  }

  setScreen(name) {
    const enteringGame = name === 'game' && this.el.gameView.hidden;
    this.el.menu.hidden = name !== 'menu';
    if (this.el.storeScreen) this.el.storeScreen.hidden = name !== 'store';
    this.el.gameView.hidden = name !== 'game';

    if (name !== 'store') {
      this.closeStoreDialog();
    }

    if (name === 'store') {
      this.refreshStoreState();
      this.renderStorePage();
      if (this.el.storeScreen) this.el.storeScreen.scrollTop = 0;
      try {
        if (window.location.hash !== '#store') {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#store`);
        }
      } catch (_) {}
    } else {
      try {
        if (window.location.hash === '#store') {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
      } catch (_) {}
    }

    if (name === 'game') {
      if (enteringGame) {
        this.resetMatchEffects();
        this.lastRosterSig = '';
        this.lastRoyaleSelfSig = '';
        this.lastTop3Sig = '';
        this.lastMatchStatus = '';
        if (this.el.hudBanner && !this.el.hudBanner.hidden) {
          this.triggerTransientAnim(this.el.hudBanner, 'banner-pop-elastic', 'bannerPopElastic');
        }
        // Desktop >= 960px: Option 5A classic right column docked open! Narrow < 960px: drawer closed so arena takes ~92%!
        this.el.gameView.classList.remove('desktop-hud-collapsed');
        if (this.el.sideHud) this.el.sideHud.classList.remove('drawer-open');
        if (this.el.hudBackdrop) this.el.hudBackdrop.classList.remove('visible');
        if (this.el.btnToggleHud) this.el.btnToggleHud.textContent = '☰';
        this.el.gameView.scrollTop = 0;
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
      }
    } else {
      if (this.el.sideHud) this.el.sideHud.classList.remove('drawer-open');
      if (this.el.hudBackdrop) this.el.hudBackdrop.classList.remove('visible');
      if (this.el.bossHpBar) this.el.bossHpBar.hidden = true;
      this.el.gameView?.classList.remove('has-boss-bar');
      if (this.el.hudRoyalePanel) this.el.hudRoyalePanel.hidden = true;
      if (this.el.hudAdventurePanel) this.el.hudAdventurePanel.hidden = true;
      if (this.el.hudRoster) this.el.hudRoster.hidden = false;
      this.closeAdventureDialogs();
      if (name === 'menu') {
        this.refreshStoreState();
        this.renderCharGrid();
        this.updateCharHighlight({ scrollToActive: true, instantScroll: true });
        if (this.selectedMode === 'adventure') this.refreshAdventureMenu();
      }
      if (this.el.endRankBanner) this.el.endRankBanner.hidden = true;
      if (this.el.endRewardBanner) this.el.endRewardBanner.hidden = true;
      if (this.el.bossMvpBoard) this.el.bossMvpBoard.hidden = true;
      this.el.endModal.hidden = true;
      this.resetMatchState();
    }
    this.syncRoomAutoRefresh();
  }

  showBanner(text, duration = 1.6, opts = null) {
    const banner = this.el.hudBanner;
    if (!banner) return;
    const nextText = String(text ?? '');
    const shouldPop = banner.hidden || nextText !== this.lastBannerText;
    this.bannerTimer = duration;
    this.lastBannerText = nextText;
    banner.textContent = nextText;
    const isCountdownNum = /^[1-9]$/.test(nextText.trim());
    const isGoBanner = /BẮT ĐẦU|BOOM!!/i.test(nextText);
    const isStreak = Boolean(opts && opts.streak);
    banner.classList.toggle('is-countdown', isCountdownNum);
    banner.classList.toggle('is-go', isGoBanner);
    banner.classList.toggle('streak', isStreak);
    banner.hidden = false;
    if (shouldPop) {
      this.triggerTransientAnim(banner, 'banner-pop-elastic', 'bannerPopElastic');
    }
  }

  updateCrtLabel(mode) {
    if (!this.el.btnToggleCrt) return;
    const isVivid = mode === 'vivid';
    this.el.btnToggleCrt.textContent = isVivid ? '✨' : 'HD';
    this.el.btnToggleCrt.title = isVivid ? 'Sắc màu: Vivid Glow [P]' : 'Sắc màu: HD Glossy [P]';
  }

  updateMuteLabel(muted) {
    if (!this.el.btnToggleMute) return;
    this.el.btnToggleMute.classList.toggle('is-muted', Boolean(muted));
    this.el.btnToggleMute.innerHTML = muted
      ? '<svg class="util-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z"/><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M16 9l5 6M21 9l-5 6"/></svg>'
      : '<svg class="util-svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.8a8.8 8.8 0 0 1 0 12.4"/></svg>';
    this.el.btnToggleMute.title = muted ? 'Âm thanh: ĐÃ TẮT [M]' : 'Âm thanh: ĐANG BẬT [M]';
    this.el.btnToggleMute.setAttribute('aria-label', muted ? 'Âm thanh đang tắt' : 'Âm thanh đang bật');
  }

  updateBossBar(boss) {
    if (!this.el.bossHpBar) return;
    if (!boss) {
      this.el.bossHpBar.hidden = true;
      this.el.gameView?.classList.remove('has-boss-bar');
      return;
    }
    this.el.bossHpBar.hidden = false;
    this.el.gameView?.classList.add('has-boss-bar');
    const def = BOSS_BY_ID[boss.bossId] || BOSSES[0];
    const emoji = boss.emoji || def.emoji || '🐍';
    const name = boss.name || def.name || 'Tử Xà Basilisk';
    const color = boss.color || def.color || '#22c55e';
    const isPhase2 = boss.phase === 2 || Boolean(boss.enraged);

    this.el.bossHpBar.style.setProperty('--boss-color', color);
    const hp = Math.max(0, boss.hp || 0);
    const maxHp = Math.max(1, boss.maxHp || def.hp || 24);
    const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
    if (this.el.bossHpFill) this.el.bossHpFill.style.inlineSize = `${pct.toFixed(1)}%`;
    if (this.el.bossHpText) this.el.bossHpText.textContent = boss.alive ? `${hp}/${maxHp}` : 'ĐÃ HẠ!';
    if (this.el.bossHpLabel) {
      this.el.bossHpLabel.textContent = !boss.alive
        ? `🏆 ${name.toUpperCase()} ĐÃ BỊ HẠ!`
        : isPhase2
          ? `${emoji} ${name.toUpperCase()} · PHA 2!`
          : `${emoji} ${name.toUpperCase()}`;
    }
    this.el.bossHpBar.classList.toggle('enraged', isPhase2);
    this.el.bossHpBar.classList.toggle('telegraph', Boolean(boss.telegraph && boss.alive));
    this.el.bossHpBar.classList.toggle('hit', (boss.hitFlash || 0) > 0);
  }

  recordEliminations(players = []) {
    const newlyRescued = new Set();
    let anyNewlyDead = false;
    const nextWave = this.deathSeq + 1;
    for (const p of players) {
      const curSt = getPlayerState(p);
      if (this.prevPlayerStates.get(p.id) === 'trapped' && curSt === 'alive') {
        newlyRescued.add(p.id);
      }
      if (curSt === 'dead' && !this.deathOrder.has(p.id)) {
        this.deathOrder.set(p.id, nextWave);
        anyNewlyDead = true;
      }
      this.prevPlayerStates.set(p.id, curSt);
    }
    if (anyNewlyDead) this.deathSeq = nextWave;
    return newlyRescued;
  }

  syncHostControls(snap, myId) {
    const isOnline = Boolean(snap?.online);
    const notHost = isOnline && snap.host !== myId;
    const inProgressOnline = isOnline && (snap.status === 'playing' || snap.status === 'countdown');
    const rematchDisabled = notHost || inProgressOnline;
    const rematchTitle = notHost
      ? 'Chỉ chủ phòng mới có thể chơi lại'
      : inProgressOnline
        ? 'Trận đấu Online đang diễn ra — chỉ chơi lại sau khi kết thúc'
        : 'Chơi lại ván mới';
    if (this.el.btnRematch) {
      this.el.btnRematch.disabled = rematchDisabled;
      this.el.btnRematch.title = rematchTitle;
    }
    if (this.el.miniRematch) {
      this.el.miniRematch.disabled = rematchDisabled;
      this.el.miniRematch.title = rematchTitle;
    }
    if (this.el.btnEndReplay) {
      this.el.btnEndReplay.disabled = rematchDisabled;
      this.el.btnEndReplay.title = notHost
        ? 'Đang đợi chủ phòng bắt đầu ván mới'
        : inProgressOnline
          ? 'Trận đấu Online đang diễn ra'
          : 'Bắt đầu ván mới';
    }
  }

  updateMatchHUD(map, snap, myId, dt, fps = 60, spectateId = null) {
    if (snap.status === 'countdown' && this.lastMatchStatus !== 'countdown') {
      this.resetMatchEffects();
    }
    this.lastMatchStatus = snap.status || '';

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0 && this.el.hudBanner) {
        this.el.hudBanner.hidden = true;
        this.el.hudBanner.classList.remove('banner-pop-elastic', 'is-countdown', 'is-go', 'streak');
        this.lastBannerText = '';
      }
    }

    const players = snap.players || [];
    const isAdventureHud = snap.mode === 'adventure' && Boolean(snap.adventure);
    const isRoyaleHud = !isAdventureHud && players.length > 4;

    const clockStr = fmtClock(snap.timeLeft);
    const fpsStr = `${Math.round(fps)} FPS`;
    if (this.el.hudFps) this.el.hudFps.textContent = fpsStr;
    this.el.hudClock.textContent = clockStr;
    this.el.hudClock.title = fpsStr;
    this.el.hudClock.classList.toggle('sudden', Boolean(snap.suddenDeath));
    this.el.hudMapName.textContent = isAdventureHud ? snap.adventure.title : map.name;

    const activeBossDef = BOSS_BY_ID[snap.boss?.bossId || snap.bossId] || BOSSES[0];
    const bossModeBadge = `SĂN ${activeBossDef.emoji} ${BOSS_SHORT_LABEL[activeBossDef.id] || activeBossDef.name.toUpperCase()}`;
    const modeLabels = {
      ffa: isRoyaleHud ? 'ĐẠI CHIẾN 20 NGƯỜI' : 'ĐẤU TỰ DO (4 NGƯỜI)',
      royale: 'ĐẠI CHIẾN 20 NGƯỜI',
      team: isRoyaleHud ? 'ĐẠI CHIẾN 10v10' : 'CHIA ĐỘI 2v2',
      boss: bossModeBadge,
      adventure: `🗺️ PHIÊU LƯU · TẦNG #${snap.adventure?.stage || 1}`
    };
    this.el.hudModeBadge.textContent =
      modeLabels[snap.mode] || (GAME_MODES[snap.mode]?.name || 'ĐẤU TỰ DO (4 NGƯỜI)').toUpperCase();

    if (this.el.miniClock) {
      this.el.miniClock.textContent = clockStr;
      this.el.miniClock.classList.toggle('sudden', Boolean(snap.suddenDeath));
    }
    if (this.el.miniMap) this.el.miniMap.textContent = isAdventureHud ? `Tầng #${snap.adventure.stage}` : map.name;

    // Slim Boss Raid HP Bar along top edge of arena frame (only when snap.boss exists!)
    this.updateBossBar(snap.boss);

    // Track rescue flashes & elimination order for accurate 20P placement ranking
    const newlyRescued = this.recordEliminations(players);

    // Switch middle well seamlessly: Adventure Solo Panel vs 4P Classic vs 20P Royale Tactical Panel!
    if (this.el.hudAdventurePanel) this.el.hudAdventurePanel.hidden = !isAdventureHud;
    if (this.el.hudRoster) this.el.hudRoster.hidden = isRoyaleHud || isAdventureHud;
    if (this.el.hudRoyalePanel) this.el.hudRoyalePanel.hidden = !isRoyaleHud;
    if (this.el.cornerMinimap) this.el.cornerMinimap.hidden = !Boolean(snap.isMega);

    const me = players.find((p) => p.id === myId) || players[0];
    const aliveCount = typeof snap.aliveCount === 'number'
      ? snap.aliveCount
      : players.filter((p) => getPlayerState(p) !== 'dead').length;
    const meDead = Boolean(me && getPlayerState(me) === 'dead');
    const canSpectate = Boolean(!isAdventureHud && (snap.isMega || isRoyaleHud) && meDead && aliveCount > 0 && snap.status !== 'finished');

    if (this.el.gameView) {
      this.el.gameView.classList.toggle('is-royale-mode', isRoyaleHud);
      this.el.gameView.classList.toggle('is-spectating', canSpectate);
    }
    if (this.el.miniSpectate) {
      this.el.miniSpectate.hidden = !canSpectate;
    }

    if (isAdventureHud) {
      const adv = snap.adventure;
      if (this.el.miniAlive) this.el.miniAlive.hidden = true;
      const heartsText = '❤️'.repeat(Math.max(0, adv.lives)) + '🖤'.repeat(Math.max(0, adv.maxLives - adv.lives));
      if (this.el.miniHearts) {
        this.el.miniHearts.hidden = false;
        this.el.miniHearts.textContent = heartsText;
      }
      if (this.el.advHudStageNum) this.el.advHudStageNum.textContent = `TẦNG #${adv.stage} / ${ADVENTURE_TOTAL_STAGES}`;
      if (this.el.advHudAct) this.el.advHudAct.textContent = adv.actShort || `Năm ${adv.actId}`;
      if (this.el.advHudMutator) {
        const mut = MUTATOR_CATALOG[adv.mutator];
        if (mut && adv.mutator !== 'none') {
          this.el.advHudMutator.hidden = false;
          this.el.advHudMutator.textContent = `${mut.badge || mut.name}`;
        } else {
          this.el.advHudMutator.hidden = true;
        }
      }
      if (this.el.advHudHearts) this.el.advHudHearts.textContent = heartsText;
      if (this.el.advHudScore) this.el.advHudScore.textContent = `${(adv.score || 0).toLocaleString('vi-VN')} đ`;
      if (this.el.advHudCombo) {
        if ((adv.combo || 0) >= 2) {
          this.el.advHudCombo.hidden = false;
          this.el.advHudCombo.textContent = `COMBO ×${adv.combo}`;
        } else {
          this.el.advHudCombo.hidden = true;
        }
      }
      if (this.el.advHudObjective) {
        this.el.advHudObjective.textContent = adv.objectiveText || '⚔️ Chiến đấu!';
        this.el.advHudObjective.classList.toggle('portal-open', Boolean(adv.portal?.open));
      }
      if (me && this.el.advSelfSlot) {
        const meSt = getPlayerState(me);
        const selfSig = `${me.id}|${me.charId}|${me.name}|${meSt}|${adv.lives}|${this.assetRev}`;
        if (selfSig !== this.lastAdvSelfSig) {
          this.lastAdvSelfSig = selfSig;
          const def = CHAR_BY_ID[me.charId] || CHARACTERS[0];
          const isTrapped = meSt === 'trapped';
          const isDead = meSt === 'dead';
          this.el.advSelfSlot.innerHTML = '';
          const card = document.createElement('div');
          card.className = `roster-card-5a me ${isTrapped ? 'trapped' : ''} ${isDead ? 'dead' : ''}`.trim();
          card.innerHTML = `
            <canvas class="portrait-5a-canvas" width="128" height="128"></canvas>
            <span class="roster-name-5a">${escHtml(me.name)}</span>
            <span class="roster-status-5a ${isDead ? 'ko' : 'live'}">${isDead ? 'KO' : (isTrapped ? '[E]!' : 'SOLO')}</span>
          `;
          this.atlas.drawPortrait(card.querySelector('canvas'), def.id, isTrapped ? 'trapped' : (isDead ? 'ko' : 'normal'));
          this.el.advSelfSlot.appendChild(card);
        }
      }
      if (this.el.advHudBuffs) {
        const buffs = adv.buffs || [];
        const bSig = buffs.join(',');
        if (bSig !== this.lastAdvBuffSig) {
          this.lastAdvBuffSig = bSig;
          this.el.advHudBuffs.innerHTML = buffs.length
            ? buffs.map((id) => {
                const b = ADVENTURE_BUFF_BY_ID[id];
                return b ? `<span class="adv-buff-mini" title="${escHtml(b.name)} — ${escHtml(b.short)}">${escHtml(b.emoji)}</span>` : '';
              }).join('')
            : '<span class="muted" style="font-size:0.62rem;color:#93c5fd;">Chưa có Bùa nâng cấp</span>';
        }
      }
    } else if (!isRoyaleHud) {
      if (this.el.miniHearts) this.el.miniHearts.hidden = true;
      if (this.el.miniAlive) this.el.miniAlive.hidden = true;

      // 4 Option 5A Portrait Cards (structural memoization -> zero animation flicker during bubble trap!)
      const structSig =
        players
          .map((p) => `${p.id}|${p.charId}|${p.name}|${p.team}|${getPlayerState(p)}|${p.kills || 0}|${p.rescues || 0}`)
          .join(';') + `|${snap.mode}|${myId}|${this.assetRev}`;

      if (structSig !== this.lastRosterSig) {
        this.lastRosterSig = structSig;
        this.rosterTimerEls.clear();
        this.rosterBubbleEls.clear();
        this.el.hudRoster.innerHTML = '';

        for (const p of players) {
          const def = CHAR_BY_ID[p.charId] || CHARACTERS[0];
          const st = getPlayerState(p);
          const isMe = p.id === myId;
          const isTrapped = st === 'trapped';
          const isDead = st === 'dead';
          const isUrgent = isTrapped && (p.trapTimer || 0) <= 1.8;
          const justRescued = newlyRescued.has(p.id);
          const teamCls = snap.mode === 'team' ? (p.team === 0 ? 'team-red' : 'team-blue') : '';
          const teamTag = snap.mode === 'team' ? (p.team === 0 ? '[ĐỎ] ' : '[XANH] ') : '';

          const card = document.createElement('div');
          card.className = `roster-card-5a ${isMe ? 'me' : ''} ${isTrapped ? 'trapped' : ''} ${isDead ? 'dead' : ''} ${justRescued ? 'rescue-flash' : ''} ${teamCls}`.trim();
          card.title = `${p.name} (${def.shortName}) · Hạ: ${p.kills || 0} · Cứu: ${p.rescues || 0}`;
          if (justRescued) {
            card.addEventListener('animationend', (e) => {
              if (e.animationName === 'rescueCardFlash') card.classList.remove('rescue-flash');
            });
          }

          const statusHtml = isDead
            ? '<span class="roster-status-5a ko">KO</span>'
            : isTrapped
              ? `<span class="roster-status-5a trap-timer-5a${isUrgent ? ' urgent' : ''}">${(p.trapTimer || 0).toFixed(1)}s</span>`
              : '<span class="roster-status-5a live">LIVE</span>';

          const bubbleHtml = isTrapped
            ? `<div class="bubble-trap-overlay${isUrgent ? ' urgent' : ''}"><span class="bubble-rainbow-rim" aria-hidden="true"></span></div>`
            : '';

          const koHtml = (p.kills || 0) > 0 ? `<span class="roster-ko-count">★${p.kills}</span>` : '';

          card.innerHTML = `
            <canvas class="portrait-5a-canvas" width="128" height="128"></canvas>
            ${bubbleHtml}
            <span class="roster-name-5a">${teamTag}${escHtml(p.name)}</span>
            ${koHtml}
            ${statusHtml}
          `;

          this.atlas.drawPortrait(card.querySelector('canvas'), def.id, isTrapped ? 'trapped' : 'normal');
          if (isTrapped) {
            const tEl = card.querySelector('.trap-timer-5a');
            const bEl = card.querySelector('.bubble-trap-overlay');
            if (tEl) this.rosterTimerEls.set(p.id, tEl);
            if (bEl) this.rosterBubbleEls.set(p.id, bEl);
          }
          this.el.hudRoster.appendChild(card);
        }
      } else {
        // Lightweight live countdown update inside water-bubble trapped portraits
        for (const p of players) {
          if (getPlayerState(p) !== 'trapped') continue;
          const t = Math.max(0, p.trapTimer || 0);
          const urgent = t <= 1.8;
          const tEl = this.rosterTimerEls.get(p.id);
          const bEl = this.rosterBubbleEls.get(p.id);
          if (tEl) {
            tEl.textContent = `${t.toFixed(1)}s`;
            tEl.classList.toggle('urgent', urgent);
          }
          if (bEl) bEl.classList.toggle('urgent', urgent);
        }
      }
    } else {
      // 20P Royale / Mega 31x25 Tactical Panel
      if (this.el.miniHearts) this.el.miniHearts.hidden = true;
      const totalPlayers = snap.totalPlayers || players.length;
      const isFinalCircle = aliveCount <= 5;

      if (this.el.royaleAliveCount) {
        this.el.royaleAliveCount.textContent = `${aliveCount} / ${totalPlayers}`;
        this.el.royaleAliveCount.classList.toggle('final-circle', isFinalCircle);
      }
      if (this.el.royaleMyKo) {
        this.el.royaleMyKo.textContent = `Hạ: ${me ? me.kills || 0 : 0}`;
      }
      if (this.el.royaleTeamScore) {
        if (snap.mode === 'team') {
          let t0 = 0;
          let t1 = 0;
          for (const p of players) {
            if (getPlayerState(p) === 'dead') continue;
            if (p.team === 0) t0++;
            else if (p.team === 1) t1++;
          }
          this.el.royaleTeamScore.hidden = false;
          this.el.royaleTeamScore.textContent = `ĐỎ ${t0} · XANH ${t1}`;
        } else {
          this.el.royaleTeamScore.hidden = true;
        }
      }

      // Narrow topbar pills for 20P Royale
      if (this.el.miniAlive) {
        this.el.miniAlive.hidden = false;
        this.el.miniAlive.textContent = `👥 ${aliveCount}/${totalPlayers}`;
        this.el.miniAlive.classList.toggle('final-circle', isFinalCircle);
      }

      // Own Option 5A Portrait Card (+ Crystal Bubble when trapped, XEM TRẬN [V] when KO!)
      if (me && this.el.royaleSelfSlot) {
        const meSt = getPlayerState(me);
        const specTarget = meDead && spectateId ? players.find((p) => p.id === spectateId) : null;
        const specName = specTarget ? specTarget.name : '';
        const selfSig = `${me.id}|${me.charId}|${me.name}|${me.team}|${meSt}|${me.kills || 0}|${snap.mode}|${specName}|${this.assetRev}`;

        if (selfSig !== this.lastRoyaleSelfSig) {
          this.lastRoyaleSelfSig = selfSig;
          this.rosterTimerEls.clear();
          this.rosterBubbleEls.clear();
          this.el.royaleSelfSlot.innerHTML = '';

          const def = CHAR_BY_ID[me.charId] || CHARACTERS[0];
          const isTrapped = meSt === 'trapped';
          const isDead = meSt === 'dead';
          const isUrgent = isTrapped && (me.trapTimer || 0) <= 1.8;
          const justRescued = newlyRescued.has(me.id);
          const teamCls = snap.mode === 'team' ? (me.team === 0 ? 'team-red' : 'team-blue') : '';

          const card = document.createElement('div');
          card.className = `roster-card-5a me ${isTrapped ? 'trapped' : ''} ${isDead ? 'dead' : ''} ${justRescued ? 'rescue-flash' : ''} ${teamCls}`.trim();
          card.title = `${me.name} (${def.shortName}) · Hạ: ${me.kills || 0} · Cứu: ${me.rescues || 0}`;
          if (justRescued) {
            card.addEventListener('animationend', (e) => {
              if (e.animationName === 'rescueCardFlash') card.classList.remove('rescue-flash');
            });
          }

          const bubbleHtml = isTrapped
            ? `<div class="bubble-trap-overlay${isUrgent ? ' urgent' : ''}"><span class="bubble-rainbow-rim" aria-hidden="true"></span></div>`
            : '';

          if (isDead) {
            const specNoteHtml = specName
              ? `<span class="spectate-target-note">👁 ${escHtml(specName)}</span>`
              : '';
            card.innerHTML = `
              <canvas class="portrait-5a-canvas" width="128" height="128"></canvas>
              ${specNoteHtml}
              <button type="button" id="btn-spectate-next" class="spectate-btn-5a" title="Chuyển góc camera sang phù thủy khác [V]">XEM TRẬN [V]</button>
            `;
            const specBtn = card.querySelector('#btn-spectate-next');
            if (specBtn) {
              specBtn.addEventListener('click', () => this.cb.onCycleSpectate?.());
            }
          } else {
            const statusHtml = isTrapped
              ? `<span class="roster-status-5a trap-timer-5a${isUrgent ? ' urgent' : ''}">${(me.trapTimer || 0).toFixed(1)}s</span>`
              : '<span class="roster-status-5a live">LIVE</span>';
            const koHtml = (me.kills || 0) > 0 ? `<span class="roster-ko-count">★${me.kills}</span>` : '';
            card.innerHTML = `
              <canvas class="portrait-5a-canvas" width="128" height="128"></canvas>
              ${bubbleHtml}
              <span class="roster-name-5a">${escHtml(me.name)}</span>
              ${koHtml}
              ${statusHtml}
            `;
          }

          this.atlas.drawPortrait(card.querySelector('canvas'), def.id, isTrapped ? 'trapped' : (isDead ? 'ko' : 'normal'));
          if (isTrapped) {
            const tEl = card.querySelector('.trap-timer-5a');
            const bEl = card.querySelector('.bubble-trap-overlay');
            if (tEl) this.rosterTimerEls.set(me.id, tEl);
            if (bEl) this.rosterBubbleEls.set(me.id, bEl);
          }
          this.el.royaleSelfSlot.appendChild(card);
        } else if (meSt === 'trapped') {
          const t = Math.max(0, me.trapTimer || 0);
          const urgent = t <= 1.8;
          const tEl = this.rosterTimerEls.get(me.id);
          const bEl = this.rosterBubbleEls.get(me.id);
          if (tEl) {
            tEl.textContent = `${t.toFixed(1)}s`;
            tEl.classList.toggle('urgent', urgent);
          }
          if (bEl) bEl.classList.toggle('urgent', urgent);
        }
      }

      // Top-3 Kill Leaders right beneath the minimap
      if (this.el.royaleTop3) {
        const top3 = [...players]
          .sort((a, b) => {
            const kd = (b.kills || 0) - (a.kills || 0);
            if (kd !== 0) return kd;
            const aAlive = getPlayerState(a) !== 'dead' ? 1 : 0;
            const bAlive = getPlayerState(b) !== 'dead' ? 1 : 0;
            if (bAlive !== aAlive) return bAlive - aAlive;
            const rd = (b.rescues || 0) - (a.rescues || 0);
            if (rd !== 0) return rd;
            return (a.slot || 0) - (b.slot || 0);
          })
          .slice(0, 3);

        const top3Sig = top3.map((p) => `${p.id}|${p.name}|${p.kills || 0}|${getPlayerState(p)}`).join(';');
        if (top3Sig !== this.lastTop3Sig) {
          this.lastTop3Sig = top3Sig;
          this.el.royaleTop3.innerHTML = top3
            .map((p, idx) => {
              const cls = [
                'royale-top3-row',
                `rank-${idx + 1}`,
                p.id === myId ? 'is-me' : '',
                getPlayerState(p) === 'dead' ? 'is-dead' : ''
              ].filter(Boolean).join(' ');
              return `<div class="${cls}"><span class="top3-name">#${idx + 1} ${escHtml(p.name)}</span><span class="top3-ko">${p.kills || 0} KO</span></div>`;
            })
            .join('');
        }
      }
    }

    this.syncHostControls(snap, myId);

    // Live Own Stats & Option 5A Skill Slots ([E] Kim, [Q] Tiêu, [R] Tuyệt Chiêu & [X] Remote)
    if (me) {
      const def = CHAR_BY_ID[me.charId] || CHARACTERS[0];
      const meSt = getPlayerState(me);

      const isMyBomb = (b) => {
        if (b.isBossBomb) return false;
        if (b.ownerId) return b.ownerId === me.id;
        return !b.ownerCharId || b.ownerCharId === me.charId;
      };
      const placedRemote = (snap.bombs || []).filter(
        (b) => b.remote && isMyBomb(b)
      ).length;
      const remoteCharges = me.remoteCharges || 0;
      const shieldCharges = me.shieldCharges || 0;
      const hasGlove = Boolean(me.canThrow);
      const hasAnyRemote = placedRemote > 0 || remoteCharges > 0;

      this.el.statBombs.textContent = `${me.maxBombs}`;
      this.el.statBombs.parentElement.title = `Bóng Nước: ${me.maxBombs}/${def.max.bombs}`;
      this.el.statPower.textContent = `${me.power}`;
      this.el.statPower.parentElement.title = `Độ Dài Tia: ${me.power}/${def.max.power}`;
      this.el.statSpeed.textContent = `${me.speed}`;
      this.el.statSpeed.parentElement.title = `Tốc Chạy: ${me.speed}/${def.max.speed}`;

      this.el.statKick.textContent = me.hasKick ? 'CÓ' : '—';
      if (this.el.statKickWrap) this.el.statKickWrap.classList.toggle('active', Boolean(me.hasKick));

      if (this.el.statGloveWrap) {
        this.el.statGloveWrap.classList.toggle('active', hasGlove);
        if (this.el.statGlove) this.el.statGlove.textContent = 'F';
      }
      if (this.el.statShieldWrap) {
        this.el.statShieldWrap.classList.toggle('active', shieldCharges > 0);
        if (this.el.statShield) this.el.statShield.textContent = `${shieldCharges}`;
      }
      if (this.el.statRemoteWrap) {
        this.el.statRemoteWrap.classList.toggle('active', hasAnyRemote);
        if (this.el.statRemote) {
          this.el.statRemote.textContent = placedRemote > 0 ? `${placedRemote}💥` : `${remoteCharges}`;
        }
      }

      const mObj = me.mount ? MOUNTS.find((m) => m.id === me.mount) : null;
      this.el.statMount.textContent = mObj ? mObj.name : 'Không';
      if (this.el.statMountWrap) {
        this.el.statMountWrap.classList.toggle('active', Boolean(mObj));
        this.el.statMountWrap.title = mObj ? `Thú Cưỡi: ${mObj.name}` : 'Chưa có Thú Cưỡi';
      }

      if (this.el.miniStats) {
        const extraBadges =
          `${me.hasKick ? ' 🥾' : ''}` +
          `${hasGlove ? ' 🥊' : ''}` +
          `${shieldCharges > 0 ? ` 🛡️${shieldCharges}` : ''}` +
          `${hasAnyRemote ? ` 📡${placedRemote || remoteCharges}` : ''}`;
        this.el.miniStats.textContent = `💧${me.maxBombs} 🔥${me.power} ⚡${me.speed}${extraBadges}`;
      }

      // [E] Kim Chích
      const needleQty = me.needles || 0;
      if (this.prevItemCounts.needle !== null && needleQty > this.prevItemCounts.needle) {
        this.triggerTransientAnim(this.el.needleBox, 'item-pickup-pop', 'itemPickupPop');
        this.triggerTransientAnim(this.el.miniUseNeedle, 'item-pickup-pop', 'chipPickupPop');
      }
      this.prevItemCounts.needle = needleQty;

      const needleUrgent = meSt === 'trapped' && needleQty > 0;
      if (this.el.txtNeedle) this.el.txtNeedle.textContent = '[E] Kim';
      if (this.el.qtyNeedle) {
        this.el.qtyNeedle.textContent = `×${needleQty}`;
        this.el.qtyNeedle.hidden = needleQty <= 0;
        this.el.qtyNeedle.classList.toggle('has-qty', needleQty > 0);
      }
      const needleDisabled = needleQty <= 0 || meSt === 'dead';
      this.el.btnUseNeedle.disabled = needleDisabled;
      this.el.btnUseNeedle.classList.toggle('urgent', needleUrgent);
      if (this.el.miniUseNeedle) {
        this.el.miniUseNeedle.textContent = `[E] ×${needleQty}`;
        this.el.miniUseNeedle.disabled = needleDisabled;
        this.el.miniUseNeedle.classList.toggle('urgent', needleUrgent);
      }
      if (this.el.touchNeedleBtn) {
        this.el.touchNeedleBtn.textContent = `📌 ×${needleQty}`;
        this.el.touchNeedleBtn.disabled = needleDisabled;
        this.el.touchNeedleBtn.classList.toggle('urgent', needleUrgent);
      }

      // [Q] Phi Tiêu
      const dartQty = me.darts || 0;
      if (this.prevItemCounts.dart !== null && dartQty > this.prevItemCounts.dart) {
        this.triggerTransientAnim(this.el.dartBox, 'item-pickup-pop', 'itemPickupPop');
        this.triggerTransientAnim(this.el.miniUseDart, 'item-pickup-pop', 'chipPickupPop');
      }
      this.prevItemCounts.dart = dartQty;

      const dartDisabled = dartQty <= 0 || meSt !== 'alive';
      if (this.el.txtDart) this.el.txtDart.textContent = '[Q] Tiêu';
      if (this.el.qtyDart) {
        this.el.qtyDart.textContent = `×${dartQty}`;
        this.el.qtyDart.hidden = dartQty <= 0;
        this.el.qtyDart.classList.toggle('has-qty', dartQty > 0);
      }
      this.el.btnUseDart.disabled = dartDisabled;
      if (this.el.miniUseDart) {
        this.el.miniUseDart.textContent = `[Q] ×${dartQty}`;
        this.el.miniUseDart.disabled = dartDisabled;
      }
      if (this.el.touchDartBtn) {
        this.el.touchDartBtn.textContent = `🎯 ×${dartQty}`;
        this.el.touchDartBtn.disabled = dartDisabled;
      }

      // [R] Tuyệt Chiêu (Ultimate)
      const ultDef = def.ultimate;
      const ultColor = ultDef?.color || '#38bdf8';
      const ultShort = ultDef?.shortName || 'Chiêu';
      const ultFull = ultDef?.name || 'Tuyệt Chiêu';
      const ultCd = Math.max(0, Number(me.ultCd) || 0);
      const ultMax = Math.max(1, Number(me.ultMaxCd || ultDef?.cooldown) || 15);
      const ultReady = ultCd <= 0 && meSt === 'alive' && !(me.stunTimer > 0);
      const chargePct = Math.max(0, Math.min(100, ((ultMax - ultCd) / ultMax) * 100));
      const cdText = ultCd <= 0 ? 'SẴN!' : (ultCd >= 10 ? `${Math.ceil(ultCd)}s` : `${ultCd.toFixed(1)}s`);

      if (this.el.btnUseUlt) {
        this.el.btnUseUlt.style.setProperty('--ult-color', ultColor);
        this.el.btnUseUlt.disabled = !ultReady;
        this.el.btnUseUlt.classList.toggle('ready', ultReady);
        this.el.btnUseUlt.title = `[R] ${ultFull} (${ultReady ? 'Sẵn sàng!' : `Hồi ${ultCd.toFixed(1)}s`}) — ${ultDef?.desc || ''}`;
      }
      if (this.el.ultIcon) {
        this.el.ultIcon.textContent = ULT_ICONS[me.ultId || ultDef?.id] || '✨';
      }
      if (this.el.ultCdFill) {
        this.el.ultCdFill.style.blockSize = `${chargePct.toFixed(0)}%`;
      }
      if (this.el.ultCdText) {
        this.el.ultCdText.textContent = cdText;
        this.el.ultCdText.classList.toggle('ready', ultCd <= 0);
      }
      if (this.el.txtUlt) {
        this.el.txtUlt.textContent = `[R] ${ultShort}`;
      }
      if (this.el.miniUseUlt) {
        this.el.miniUseUlt.style.setProperty('--ult-color', ultColor);
        this.el.miniUseUlt.disabled = !ultReady;
        this.el.miniUseUlt.classList.toggle('ready', ultReady);
        this.el.miniUseUlt.textContent = ultCd <= 0 ? '⚡ SẴN [R]' : `⚡ ${cdText}`;
        this.el.miniUseUlt.title = `[R] ${ultFull}`;
      }
      if (this.el.touchUltBtn) {
        this.el.touchUltBtn.style.setProperty('--ult-color', ultColor);
        this.el.touchUltBtn.classList.toggle('ready', ultReady);
        this.el.touchUltBtn.classList.toggle('cooling', ultCd > 0);
        if (this.el.touchUltIcon && this.el.touchUltLabel) {
          this.el.touchUltIcon.textContent = ULT_ICONS[me.ultId || ultDef?.id] || '⚡';
          this.el.touchUltLabel.textContent = ultCd <= 0 ? 'CHIÊU' : cdText;
        } else {
          this.el.touchUltBtn.textContent = ultCd <= 0 ? `CHIÊU [R]` : `⚡ ${cdText}`;
        }
      }

      // [X] Bom Điều Khiển (Remote Detonate)
      const remoteArmed = placedRemote > 0 && meSt === 'alive';
      const remoteEnabled = hasAnyRemote && meSt === 'alive';
      if (this.el.btnUseRemote) {
        this.el.btnUseRemote.disabled = !remoteEnabled;
        this.el.btnUseRemote.classList.toggle('armed', remoteArmed);
        this.el.btnUseRemote.classList.toggle('has-charge', !remoteArmed && remoteCharges > 0);
        this.el.btnUseRemote.textContent = placedRemote > 0
          ? `[X] NỔ ×${placedRemote}`
          : (remoteCharges > 0 ? `[X] 📡×${remoteCharges}` : '[X] Nổ');
        this.el.btnUseRemote.title = placedRemote > 0
          ? `Bấm [X] kích nổ ngay ${placedRemote} Bom Điều Khiển!`
          : (remoteCharges > 0 ? `Còn ${remoteCharges} Bom Điều Khiển — đặt rồi bấm [X] kích nổ` : 'Bom Điều Khiển [X]');
      }
      if (this.el.miniUseRemote) {
        this.el.miniUseRemote.hidden = !hasAnyRemote;
        this.el.miniUseRemote.disabled = !remoteEnabled;
        this.el.miniUseRemote.classList.toggle('armed', remoteArmed);
        this.el.miniUseRemote.textContent = placedRemote > 0 ? `[X] 💥${placedRemote}` : `[X] 📡${remoteCharges}`;
      }
      if (this.el.touchRemoteBtn) {
        this.el.touchRemoteBtn.hidden = !hasAnyRemote;
        this.el.touchRemoteBtn.classList.toggle('armed', remoteArmed);
        this.el.touchRemoteBtn.textContent = placedRemote > 0 ? `💥 NỔ (${placedRemote})` : `📡 ×${remoteCharges}`;
      }
      if (this.el.touchThrowBtn) {
        this.el.touchThrowBtn.hidden = !hasGlove;
      }
      if (this.el.touchBombBtn) {
        const placedMine = (snap.bombs || []).filter((b) => isMyBomb(b)).length;
        const maxBombs = Math.max(1, me.maxBombs || 1);
        const availBombs = Math.max(0, maxBombs - placedMine);
        this.el.touchBombBtn.classList.toggle('has-glove', hasGlove);
        this.el.touchBombBtn.classList.toggle('empty-ammo', availBombs === 0 && !hasGlove);
        if (this.el.touchBombLabel) {
          this.el.touchBombLabel.textContent = hasGlove ? 'ĐẶT / NÉM' : 'ĐẶT BOM';
        } else {
          this.el.touchBombBtn.textContent = hasGlove ? 'ĐẶT / NÉM' : 'ĐẶT BOM';
        }
        if (this.el.touchBombCount) {
          this.el.touchBombCount.textContent = `${availBombs}/${maxBombs}`;
        }
      }

      // Quick Emote cooldown cue
      const emoteCooling = meSt === 'dead' || performance.now() < this.emoteCooldownUntil;
      document.querySelectorAll('.hud-emote-btn').forEach((b) => {
        b.classList.toggle('cooldown', emoteCooling);
      });
    }
  }

  showEndModal(snap, myId, reward = null) {
    this.el.endTitle.textContent = snap.winnerText || 'KẾT THÚC TRẬN ĐẤU';
    if (this.el.endRewardBanner) {
      if (reward && reward.amount > 0) {
        this.el.endRewardBanner.hidden = false;
        this.el.endRewardBanner.textContent = `🪙 +${reward.amount.toLocaleString('vi-VN')} Galleon · ${reward.label}`;
      } else {
        this.el.endRewardBanner.hidden = true;
      }
    }
    const players = snap.players || [];
    // Record any players eliminated on the final tick BEFORE ranking so Runner-Up (#2) is never dropped to #20!
    this.recordEliminations(players);
    const isRoyaleEnd = players.length > 4;
    const winners = snap.winnerTeam !== null
      ? players.filter((p) => p.team === snap.winnerTeam)
      : [];
    const isDefeat = Boolean(
      winners.length === 0 && (snap.winnerTeam === 99 || snap.mode === 'boss')
    );
    const isDraw = winners.length === 0 && !isDefeat;

    this.el.endModal.classList.toggle('has-winner', winners.length > 0);
    this.el.endModal.classList.toggle('is-draw', isDraw);
    this.el.endModal.classList.toggle('is-defeat', isDefeat);
    if (this.el.endModalBox) {
      this.el.endModalBox.classList.toggle('is-royale-end', isRoyaleEnd);
    }

    if (this.el.endWinnerShowcase) {
      this.el.endWinnerShowcase.innerHTML = '';
      if (winners.length > 0) {
        const showcaseList = isRoyaleEnd
          ? [...winners].sort((a, b) => (b.kills || 0) - (a.kills || 0)).slice(0, 3)
          : winners;
        this.el.endWinnerShowcase.hidden = false;
        this.el.endWinnerShowcase.classList.toggle('multi-winner', showcaseList.length > 1);
        showcaseList.forEach((w, idx) => {
          const def = CHAR_BY_ID[w.charId] || CHARACTERS[0];
          const card = document.createElement('div');
          card.className = 'end-winner-card';
          card.innerHTML = `
            <div class="end-winner-frame" style="animation-delay:${(idx * 0.14).toFixed(2)}s">
              <span class="end-winner-crown" aria-hidden="true">👑</span>
              <canvas class="end-winner-portrait" width="160" height="184"></canvas>
            </div>
            <span class="end-winner-name">${escHtml(w.name)}</span>
          `;
          this.atlas.drawPortrait(card.querySelector('canvas'), def.id, 'victory');
          this.el.endWinnerShowcase.appendChild(card);
        });
      } else {
        this.el.endWinnerShowcase.hidden = true;
      }
    }

    // Boss Raid Contribution & MVP Board (ranked by bossDamage -> rescues -> kills)
    if (this.el.bossMvpBoard) {
      if (snap.mode === 'boss' && players.length > 0) {
        const bDef = BOSS_BY_ID[snap.boss?.bossId || snap.bossId] || BOSSES[0];
        const byContrib = [...players].sort((a, b) => {
          const dd = (b.bossDamage || 0) - (a.bossDamage || 0);
          if (dd !== 0) return dd;
          const rd = (b.rescues || 0) - (a.rescues || 0);
          if (rd !== 0) return rd;
          const kd = (b.kills || 0) - (a.kills || 0);
          if (kd !== 0) return kd;
          return (a.slot || 0) - (b.slot || 0);
        });
        const topDmg = Math.max(1, byContrib[0]?.bossDamage || 0);
        const rowsHtml = byContrib
          .map((p, idx) => {
            const isMvp = idx === 0;
            const dmg = p.bossDamage || 0;
            const saves = p.rescues || 0;
            const pct = Math.max(dmg > 0 ? 8 : 0, Math.round((dmg / topDmg) * 100));
            const selfNote = p.id === myId ? ' (BẠN)' : '';
            return `
              <div class="boss-mvp-row${isMvp ? ' is-mvp' : ''}${p.id === myId ? ' is-me' : ''}">
                <span class="boss-mvp-badge${isMvp ? ' mvp' : ''}">${isMvp ? '👑 MVP' : `#${idx + 1}`}</span>
                <div class="boss-mvp-center">
                  <div class="boss-mvp-name">${escHtml(p.name)}${selfNote}</div>
                  <div class="boss-mvp-bar"><i style="inline-size:${pct}%"></i></div>
                </div>
                <div class="boss-mvp-stats">
                  <span class="boss-mvp-dmg" title="Sát thương lên Trùm">💥 ${dmg} ST</span>
                  <span class="boss-mvp-save" title="Cứu đồng đội">🤝 ${saves}</span>
                </div>
              </div>
            `;
          })
          .join('');
        this.el.bossMvpBoard.innerHTML = `
          <div class="boss-mvp-header">
            <span>🏆 BẢNG ĐÓNG GÓP SĂN TRÙM</span>
            <span>${escHtml(bDef.emoji)} ${escHtml(bDef.name)}</span>
          </div>
          ${rowsHtml}
        `;
        this.el.bossMvpBoard.hidden = false;
      } else {
        this.el.bossMvpBoard.hidden = true;
        this.el.bossMvpBoard.innerHTML = '';
      }
    }

    this.el.endTable.innerHTML = '';

    const appendPlayerRow = (p, rankNum = null, totalCount = null) => {
      const def = CHAR_BY_ID[p.charId] || CHARACTERS[0];
      const st = getPlayerState(p);
      const isWinner = snap.winnerTeam !== null && snap.winnerTeam === p.team;
      const tr = document.createElement('tr');
      const rowClasses = [];
      if (p.id === myId) rowClasses.push('me');
      if (isWinner) rowClasses.push('winner-row');
      if (rowClasses.length) tr.className = rowClasses.join(' ');

      const rankHtml = rankNum !== null
        ? `<span class="rank-badge${rankNum <= 3 ? ` r${rankNum}` : ''}">#${rankNum}${totalCount ? `/${totalCount}` : ''}</span>`
        : '';
      const selfTag = p.id === myId && isRoyaleEnd ? ' (BẠN)' : '';

      tr.innerHTML = `
        <td style="display:flex;align-items:center;gap:6px;">
          ${rankHtml}
          <canvas class="mini-avatar" width="52" height="64" style="inline-size:24px;block-size:30px;"></canvas>
          <span>${isWinner ? '👑 ' : ''}${escHtml(p.name)}${selfTag}</span>
        </td>
        <td>${st === 'dead' ? 'Bị hạ (KO)' : 'Sống sót'}</td>
        <td>${p.kills}</td>
        <td>${p.rescues}</td>
      `;
      this.atlas.drawPortrait(
        tr.querySelector('canvas'),
        def.id,
        isWinner ? 'victory' : (st === 'dead' ? 'ko' : 'normal')
      );
      this.el.endTable.appendChild(tr);
    };

    if (!isRoyaleEnd) {
      if (this.el.endRankBanner) this.el.endRankBanner.hidden = true;
      for (const p of players) {
        appendPlayerRow(p, null, null);
      }
    } else {
      // Rank all 20 wizards: winner -> alive -> survived longer (higher deathOrder) -> kills -> rescues -> slot
      const ranked = [...players].sort((a, b) => {
        const aWin = (snap.winnerTeam !== null && a.team === snap.winnerTeam) ? 1 : 0;
        const bWin = (snap.winnerTeam !== null && b.team === snap.winnerTeam) ? 1 : 0;
        if (bWin !== aWin) return bWin - aWin;

        const aAlive = getPlayerState(a) !== 'dead' ? 1 : 0;
        const bAlive = getPlayerState(b) !== 'dead' ? 1 : 0;
        if (bAlive !== aAlive) return bAlive - aAlive;

        const aDeath = this.deathOrder.get(a.id) ?? (aAlive ? Infinity : 0);
        const bDeath = this.deathOrder.get(b.id) ?? (bAlive ? Infinity : 0);
        if (bDeath !== aDeath) return bDeath - aDeath;

        const kd = (b.kills || 0) - (a.kills || 0);
        if (kd !== 0) return kd;

        const rd = (b.rescues || 0) - (a.rescues || 0);
        if (rd !== 0) return rd;

        return (a.slot || 0) - (b.slot || 0);
      });

      const totalCount = snap.totalPlayers || ranked.length;
      const myIdx = ranked.findIndex((p) => p.id === myId);
      const myRank = myIdx >= 0 ? myIdx + 1 : totalCount;
      const mePlayer = myIdx >= 0 ? ranked[myIdx] : null;

      if (this.el.endRankBanner) {
        this.el.endRankBanner.hidden = false;
        this.el.endRankBanner.className = `end-rank-banner${myRank === 1 ? ' rank-1' : myRank <= 3 ? ' top3' : ''}`;
        this.el.endRankBanner.textContent = `HẠNG CHUNG CUỘC CỦA BẠN: #${myRank} / ${totalCount}${mePlayer ? ` · Hạ: ${mePlayer.kills || 0} KO` : ''}`;
      }

      const topCount = Math.min(6, ranked.length);
      for (let i = 0; i < topCount; i++) {
        appendPlayerRow(ranked[i], i + 1, null);
      }

      if (myIdx >= topCount && mePlayer) {
        const sep = document.createElement('tr');
        sep.className = 'rank-sep';
        sep.innerHTML = '<td colspan="4">⋯</td>';
        this.el.endTable.appendChild(sep);
        appendPlayerRow(mePlayer, myRank, totalCount);
      }
    }

    this.syncHostControls(snap, myId);
    this.el.endModal.hidden = false;
  }
}
