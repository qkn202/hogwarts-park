// HOGWARTS BOOM ONLINE — Shared Deterministic 60Hz Crazy Arcade BnB Engine (Node + Browser ESM)
import {
  GRID_W,
  GRID_H,
  MEGA_GRID_W,
  MEGA_GRID_H,
  MAX_ROYALE_PLAYERS,
  TILE,
  CHARACTERS,
  CHAR_BY_ID,
  ULTIMATE_ARCHETYPES,
  ITEM_LIST,
  MOUNTS,
  BOSS_BY_ID,
  getDefaultBossForMap,
  EMOTE_BY_ID
} from './catalog.mjs';
import {
  MAPS,
  SUDDEN_DEATH_SPIRAL,
  MEGA_SUDDEN_DEATH_SPIRAL,
  buildSuddenDeathSpiral,
  resolveMapLayout
} from './maps.mjs';
import {
  ADVENTURE_DEFAULT_LIVES,
  ADVENTURE_MAX_LIVES,
  MONSTER_CATALOG,
  applyAdventurePlayerLoadout
} from './adventure-data.mjs';
import { getAdventureStage } from './adventure-stages.mjs';
import {
  BALLOON_SKIN_BY_ID,
  TRAIL_SKIN_BY_ID,
  DEFAULT_BALLOON_ID,
  DEFAULT_TRAIL_ID
} from './store-catalog.mjs';

function normalizeBalloonId(raw) {
  return (typeof raw === 'string' && Object.hasOwn(BALLOON_SKIN_BY_ID, raw)) ? raw : DEFAULT_BALLOON_ID;
}

function normalizeTrailId(raw) {
  return (typeof raw === 'string' && Object.hasOwn(TRAIL_SKIN_BY_ID, raw)) ? raw : DEFAULT_TRAIL_ID;
}

function hasLivingTotemAt(room, tx, ty) {
  const totems = room?.adventure?.totems;
  if (!totems || !totems.length) return false;
  for (let i = 0; i < totems.length; i++) {
    const tm = totems[i];
    if (tm.alive && tm.x === tx && tm.y === ty) return true;
  }
  return false;
}

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
const PLAYER_RADIUS = 0.34;
const BOMB_FUSE = 2.6;
const REMOTE_BOMB_FUSE = 6.5;
const SPLASH_DURATION = 0.48;
const TRAP_DURATION = 5.0;
const ROUND_DURATION = 150; // 2m30s classic; Sudden Death kicks in at <= 45s!
const SUDDEN_START = 45;
const ROYALE_DURATION = 180; // 3m00s Royale/Mega; Sudden Death kicks in at <= 60s!
const ROYALE_SUDDEN_START = 60;
const MAX_BUMPER_BOUNCES = 4;
const THROW_DURATION = 0.42;
const THROW_DIST = 4;
const STUN_DURATION = 0.85;
const EMOTE_DURATION = 2.5;
const EMOTE_COOLDOWN = 1.2;
const KILLSTREAK_WINDOW = 9.0;

export const HOGWARTS_BOT_NAMES = Object.freeze([
  'Seamus', 'Dean', 'Pansy', 'Blaise', 'Lavender', 'Parvati',
  'Oliver', 'Percy', 'Katie', 'Lee', 'Hannah', 'Ernie',
  'Justin', 'Susan', 'Padma', 'Terry', 'Anthony', 'Cormac',
  'Angelina', 'Alicia', 'Colin', 'Dennis', 'Romilda', 'Viktor'
]);

const BASE_CHAR_NAMES = new Set(CHARACTERS.map((c) => c.shortName.toLowerCase()));

const VALID_MODES = new Set(['ffa', 'team', 'boss', 'royale', 'adventure']);

const DIRS = [
  { name: 'down', dx: 0, dy: 1 },
  { name: 'up', dx: 0, dy: -1 },
  { name: 'left', dx: -1, dy: 0 },
  { name: 'right', dx: 1, dy: 0 }
];

const DIAG_DIRS = [
  { name: 'ne', dx: 1, dy: -1 },
  { name: 'nw', dx: -1, dy: -1 },
  { name: 'se', dx: 1, dy: 1 },
  { name: 'sw', dx: -1, dy: 1 }
];

const ALL_8_DIRS = [...DIRS, ...DIAG_DIRS];

function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function makeRng(seed = 2026) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function inBounds(tx, ty, w = GRID_W, h = GRID_H) {
  return tx >= 0 && tx < w && ty >= 0 && ty < h;
}

export function tileAt(grid, tx, ty, w, h) {
  const gw = w ?? (grid && grid.length === MEGA_GRID_W * MEGA_GRID_H ? MEGA_GRID_W : GRID_W);
  const gh = h ?? (grid && grid.length === MEGA_GRID_W * MEGA_GRID_H ? MEGA_GRID_H : GRID_H);
  if (!inBounds(tx, ty, gw, gh)) return TILE.SOLID;
  return grid[ty * gw + tx];
}

export function isSolidTile(t) {
  return (
    t === TILE.SOLID ||
    t === TILE.SOFT ||
    t === TILE.SOFT_ALT ||
    t === TILE.SUDDEN ||
    t === TILE.REINFORCED ||
    t === TILE.REINFORCED_CRACKED ||
    t === TILE.EXPLOSIVE ||
    t === TILE.ICE_WALL ||
    t === TILE.MAGIC_WALL ||
    t === TILE.BUMPER
  );
}

function isDestructibleTile(t) {
  return (
    t === TILE.SOFT ||
    t === TILE.SOFT_ALT ||
    t === TILE.REINFORCED ||
    t === TILE.REINFORCED_CRACKED ||
    t === TILE.EXPLOSIVE ||
    t === TILE.ICE_WALL
  );
}

export function getRoomMaxPlayers(room) {
  if (!room) return 4;
  if (room.mode === 'adventure') return 1;
  if (room.mode === 'boss') return 4;
  if (room.mode === 'royale') return MAX_ROYALE_PLAYERS;
  const map = MAPS[room.mapIndex];
  if (map && map.isMega) return MAX_ROYALE_PLAYERS;
  return 4;
}

function ensureScratch(room) {
  const size = room.gridW * room.gridH;
  if (!room._scratch || room._scratch.size !== size) {
    room._scratch = {
      size,
      danger: new Uint8Array(size),
      bombIdx: new Int16Array(size),
      itemGrid: new Uint8Array(size),
      trappedGrid: new Uint8Array(size),
      bfsVisited: new Uint32Array(size),
      bfsStamp: 0,
      bfsQx: new Int16Array(size),
      bfsQy: new Int16Array(size),
      bfsFirstDir: new Int8Array(size),
      bfsDist: new Uint8Array(size),
      simDirtyIdx: new Int32Array(size),
      simDirtyVal: new Uint8Array(size),
      simQx: new Int16Array(size),
      simQy: new Int16Array(size),
      simQp: new Uint8Array(size),
      simBarrelVisited: new Uint32Array(size),
      simBarrelStamp: 0,
      wallHitTick: new Uint32Array(size)
    };
  }
  return room._scratch;
}

function getSpiralForDims(w, h) {
  if (w === GRID_W && h === GRID_H) return SUDDEN_DEATH_SPIRAL;
  if (w === MEGA_GRID_W && h === MEGA_GRID_H) return MEGA_SUDDEN_DEATH_SPIRAL;
  return buildSuddenDeathSpiral(w, h);
}

export function syncRoomLayout(room) {
  const layout = resolveMapLayout(room.mapIndex, room.mode);
  room.gridW = layout.width;
  room.gridH = layout.height;
  room.isMega = layout.isMega;
  room.flooA = layout.flooA;
  room.flooB = layout.flooB;
  room.bossSpawn = layout.bossSpawn;
  room.suddenStart = (room.mode === 'royale' || layout.isMega) ? ROYALE_SUDDEN_START : SUDDEN_START;
  room.suddenSpiral = getSpiralForDims(layout.width, layout.height);
  if (room.status === 'lobby') {
    room.grid = new Uint8Array(layout.baseGrid);
    room.timeLeft = (room.mode === 'royale' || layout.isMega) ? ROYALE_DURATION : ROUND_DURATION;
  }
  ensureScratch(room);
  return layout;
}

export function sanitizeBoomInput(raw = {}) {
  return {
    up: raw.up === true,
    down: raw.down === true,
    left: raw.left === true,
    right: raw.right === true,
    bomb: raw.bomb === true,
    needle: raw.needle === true,
    dart: raw.dart === true,
    ultimate: raw.ultimate === true,
    remote: raw.remote === true,
    throwBomb: raw.throwBomb === true
  };
}

function makeEmptyInput() {
  return sanitizeBoomInput({});
}

function pickRandomItem(rng) {
  const total = ITEM_LIST.reduce((acc, it) => acc + it.weight, 0);
  let r = rng() * total;
  for (const it of ITEM_LIST) {
    r -= it.weight;
    if (r <= 0) return it.id;
  }
  return 'bomb';
}

export function createBoomRoom(opts = {}) {
  const mode = VALID_MODES.has(opts.mode) ? opts.mode : 'ffa';
  const adventureStage = mode === 'adventure' ? Math.max(1, Math.trunc(Number(opts.adventureStage) || 1)) : 1;
  const advStageDef = mode === 'adventure' ? getAdventureStage(adventureStage) : null;
  const defaultMap = mode === 'boss' ? 3 : 0;
  const rawMapIdx = advStageDef ? advStageDef.mapIndex : Number(opts.mapIndex ?? defaultMap);
  const mapIndex = Number.isFinite(rawMapIdx) ? clamp(Math.trunc(rawMapIdx), 0, MAPS.length - 1) : defaultMap;
  const layout = advStageDef
    ? {
        map: MAPS[mapIndex] || MAPS[0],
        width: advStageDef.width,
        height: advStageDef.height,
        baseGrid: advStageDef.baseGrid,
        spawns: advStageDef.spawns,
        flooA: advStageDef.flooA,
        flooB: advStageDef.flooB,
        bossSpawn: advStageDef.bossSpawn,
        cupPos: null,
        isMega: advStageDef.width > GRID_W || advStageDef.height > GRID_H
      }
    : resolveMapLayout(mapIndex, mode);
  const isRoyaleOrMega = mode === 'royale' || layout.isMega;
  const hasSeed = opts.seed !== undefined && opts.seed !== null && opts.seed !== '' && Number.isFinite(Number(opts.seed));
  const bossId = (typeof opts.bossId === 'string' && Object.hasOwn(BOSS_BY_ID, opts.bossId))
    ? opts.bossId
    : (advStageDef && advStageDef.bossId ? advStageDef.bossId : getDefaultBossForMap(mapIndex));
  const room = {
    code: opts.code || 'LOCAL',
    online: Boolean(opts.online),
    host: opts.host || null,
    mode,
    mapIndex,
    bossId,
    adventureStage,
    adventureRun: opts.adventureRun || null,
    adventure: null,
    gridW: layout.width,
    gridH: layout.height,
    isMega: layout.isMega,
    flooA: layout.flooA,
    flooB: layout.flooB,
    bossSpawn: layout.bossSpawn,
    suddenStart: isRoyaleOrMega ? ROYALE_SUDDEN_START : SUDDEN_START,
    suddenSpiral: getSpiralForDims(layout.width, layout.height),
    fillBots: mode === 'adventure'
      ? false
      : (opts.fillBots !== undefined ? Boolean(opts.fillBots) : !opts.online),
    status: 'lobby', // lobby | countdown | playing | finished
    phaseTimer: 0,
    timeLeft: advStageDef ? advStageDef.timeLimit : (isRoyaleOrMega ? ROYALE_DURATION : ROUND_DURATION),
    matchTime: 0,
    tickCount: 0,
    seed: hasSeed ? Number(opts.seed) : (Date.now() & 0xffffff),
    rng: makeRng(hasSeed ? Number(opts.seed) : 7777),
    lobbyPlayers: [],
    grid: new Uint8Array(layout.baseGrid),
    players: [],
    bombs: [],
    thrownBombs: [],
    splashes: [],
    items: [],
    darts: [],
    fallingBlocks: [],
    suddenIdx: 0,
    suddenTimer: 0,
    boss: null,
    winnerText: '',
    winnerTeam: null,
    events: [],
    nextId: 1,
    created: Date.now(),
    _scratch: null,
    _tickGridValid: false
  };
  ensureScratch(room);
  return room;
}

export function addLobbyPlayer(room, player) {
  const usedChars = new Set(room.lobbyPlayers.map((p) => p.charId));
  const fallback = CHARACTERS.find((c) => !usedChars.has(c.id)) || CHARACTERS[room.lobbyPlayers.length % CHARACTERS.length];
  const charId = (typeof player.charId === 'string' && Object.hasOwn(CHAR_BY_ID, player.charId))
    ? player.charId
    : fallback.id;
  const entry = {
    id: player.id,
    token: player.token || '',
    name: String(player.name || fallback.shortName).trim().slice(0, 18) || fallback.shortName,
    charId,
    balloonId: normalizeBalloonId(player.balloonId),
    trailId: normalizeTrailId(player.trailId),
    team: (player.team === 0 || player.team === 1) ? player.team : (room.lobbyPlayers.length % 2),
    isBot: Boolean(player.isBot),
    connected: player.isBot ? true : !room.online,
    lastSeen: Date.now(),
    wins: 0
  };
  room.lobbyPlayers.push(entry);
  if (!room.host && !entry.isBot) room.host = entry.id;
  return entry;
}

export function setLobbyPlayerChoice(room, playerId, charId, name, team, cosmetics = null) {
  const p = room.lobbyPlayers.find((q) => q.id === playerId);
  if (!p) return false;
  if (typeof charId === 'string' && Object.hasOwn(CHAR_BY_ID, charId)) p.charId = charId;
  if (typeof name === 'string' && name.trim()) p.name = name.trim().slice(0, 18);
  if (team === 0 || team === 1) p.team = team;
  if (cosmetics && typeof cosmetics === 'object') {
    if (typeof cosmetics.balloonId === 'string') p.balloonId = normalizeBalloonId(cosmetics.balloonId);
    if (typeof cosmetics.trailId === 'string') p.trailId = normalizeTrailId(cosmetics.trailId);
  }
  return true;
}

function pushEvent(room, ev) {
  if (room.events.length < 160) {
    room.events.push({ ...ev, t: room.matchTime });
  }
}

function createMatchPlayer(entry, slot, layout, mode) {
  const def = (typeof entry.charId === 'string' && Object.hasOwn(CHAR_BY_ID, entry.charId))
    ? CHAR_BY_ID[entry.charId]
    : CHARACTERS[slot % CHARACTERS.length];
  const sp = layout.spawns[slot % layout.spawns.length];
  const team = (mode === 'boss' || mode === 'adventure')
    ? 0
    : mode === 'team'
      ? ((entry.team === 0 || entry.team === 1) ? entry.team : (slot % 2))
      : slot; // In FFA and Royale every player has their own team id!

  const ultDef = def.ultimate || ULTIMATE_ARCHETYPES.apparate;

  return {
    id: entry.id,
    name: entry.name || def.shortName,
    charId: def.id,
    balloonId: normalizeBalloonId(entry.balloonId),
    trailId: normalizeTrailId(entry.trailId),
    slot,
    team,
    isBot: Boolean(entry.isBot),
    connected: entry.isBot ? true : entry.connected !== false,
    x: sp.x + 0.5,
    y: sp.y + 0.5,
    dir: sp.y < layout.height / 2 ? 'down' : 'up',
    moving: false,
    walkPhase: 0,
    status: 'alive', // alive | trapped | dead
    trapTimer: 0,
    trappedBy: null,
    trappedByName: null,
    invulnTimer: 0,
    flooCooldown: 0,
    bombCooldown: 0,
    throwCooldown: 0,
    dartCooldown: 0,
    // Stats (classic Boom Online progression + v15.0 items & ultimates)
    maxBombs: def.start.bombs,
    power: def.start.power,
    speed: def.start.speed,
    hasKick: Boolean(def.start.kick),
    canThrow: false,
    shieldCharges: 0,
    remoteCharges: 0,
    needles: def.start.needle || 0,
    darts: def.start.dart || 0,
    mount: null, // null | 'owl' | 'broom' | 'niffler'
    ultId: ultDef.id,
    ultCd: 3.5,
    ultMaxCd: ultDef.cooldown,
    stunTimer: 0,
    boostTimer: 0,
    chillTimer: 0,
    kills: 0,
    rescues: 0,
    bossDamage: 0,
    killStreak: 0,
    streakTimer: 0,
    emoteId: null,
    emoteTimer: 0,
    emoteCooldown: 0,
    collectedItems: [],
    cratesBroken: 0,
    input: makeEmptyInput(),
    prevBombPressed: false,
    prevNeedlePressed: false,
    prevDartPressed: false,
    prevUltPressed: false,
    prevRemotePressed: false,
    prevThrowPressed: false,
    aiTimer: 0,
    aiGoal: null,
    aiCachedInput: null,
    aiLastTile: -1
  };
}

function createBoss(layout, rawBossId, hpOverride = null) {
  const bossId = (typeof rawBossId === 'string' && Object.hasOwn(BOSS_BY_ID, rawBossId))
    ? rawBossId
    : 'basilisk';
  const def = BOSS_BY_ID[bossId];
  const sp = layout.bossSpawn || { x: Math.floor(layout.width / 2), y: Math.floor(layout.height / 2) };
  const hp = (Number.isInteger(hpOverride) && hpOverride > 0) ? hpOverride : def.hp;
  return {
    id: `boss_${bossId}`,
    bossId,
    name: def.name,
    emoji: def.emoji,
    color: def.color,
    x: sp.x + 0.5,
    y: sp.y + 0.5,
    radius: 1.15,
    hp,
    maxHp: hp,
    phase: 1,
    hitCooldown: 0,
    hitFlash: 0,
    moveDir: 'left',
    moveTimer: 0.6,
    attackTimer: 2.2,
    specialTimer: 3.2,
    telegraphData: null,
    attackCount: 0,
    enraged: false,
    alive: true
  };
}

function createAdventureMonster(room, spec) {
  const def = MONSTER_CATALOG[spec.kind] || MONSTER_CATALOG.pixie;
  const dirNames = ['down', 'up', 'left', 'right'];
  const startDir = dirNames[Math.floor(room.rng() * 4)];
  return {
    id: room.nextId++,
    kind: def.id,
    name: def.name,
    emoji: def.emoji,
    color: def.color,
    x: spec.x + 0.5,
    y: spec.y + 0.5,
    dir: startDir,
    hp: spec.hp || def.hp,
    maxHp: spec.hp || def.hp,
    speed: spec.speed || def.speed,
    radius: def.radius,
    phaseSoft: def.phaseSoft,
    score: def.score,
    walkPhase: 0,
    aiTimer: 0.1 + room.rng() * 0.25,
    actionTimer: 2.2 + room.rng() * 1.8,
    hitCooldown: 0,
    hitFlash: 0,
    stunTimer: 0,
    alive: true
  };
}

function createAdventureState(room, stageDef, runState = null) {
  const maxLives = clamp(Number(runState?.maxLives ?? ADVENTURE_DEFAULT_LIVES), 1, ADVENTURE_MAX_LIVES);
  const lives = clamp(Number(runState?.lives ?? maxLives), 1, maxLives);
  const monsters = stageDef.initialMonsters.map((m) => createAdventureMonster(room, m));
  const totems = stageDef.totems.map((t) => ({
    id: room.nextId++,
    x: t.x,
    y: t.y,
    hp: t.hp,
    maxHp: t.maxHp,
    spawnTimer: t.spawnInterval * (0.65 + room.rng() * 0.35),
    spawnInterval: t.spawnInterval,
    hitCooldown: 0,
    hitFlash: 0,
    alive: true
  }));
  const relics = stageDef.relics.map((r) => ({
    id: room.nextId++,
    x: r.x,
    y: r.y,
    revealed: Boolean(r.revealed),
    collected: false
  }));
  const waveQueue = stageDef.waves.map((w) => w.map((m) => ({ ...m })));

  let objectiveTarget = 1;
  if (stageDef.objectiveType === 'clear') objectiveTarget = Math.max(1, monsters.length);
  else if (stageDef.objectiveType === 'relics') objectiveTarget = Math.max(1, relics.length);
  else if (stageDef.objectiveType === 'totems') objectiveTarget = Math.max(1, totems.length);
  else if (stageDef.objectiveType === 'survive') objectiveTarget = 1 + waveQueue.length;
  else if (stageDef.objectiveType === 'boss') objectiveTarget = stageDef.bossHp || 14;

  return {
    stage: stageDef.stage,
    actId: stageDef.actId,
    actName: stageDef.actName,
    actShort: stageDef.actShort,
    title: stageDef.title,
    subtitle: stageDef.subtitle,
    isBossStage: stageDef.isBossStage,
    isMilestoneBoss: stageDef.isMilestoneBoss,
    isExpedition: stageDef.isExpedition,
    objectiveType: stageDef.objectiveType,
    mutator: stageDef.mutator,
    timeLimit: stageDef.timeLimit,
    lives,
    maxLives,
    score: Math.max(0, Math.trunc(Number(runState?.score) || 0)),
    stageScore: 0,
    combo: 0,
    comboTimer: 0,
    damageTaken: 0,
    starsEarned: 0,
    monstersTotal: monsters.length,
    monstersKilled: 0,
    monsters,
    totems,
    relics,
    waves: {
      current: 1,
      total: 1 + waveQueue.length,
      queue: waveQueue,
      nextWaveTimer: 0
    },
    portal: {
      x: stageDef.portalPos.x,
      y: stageDef.portalPos.y,
      open: false
    },
    buffs: Array.isArray(runState?.buffs) ? [...runState.buffs] : [],
    objectiveProgress: 0,
    objectiveTarget,
    objectiveText: '',
    completed: false
  };
}

export function startMatch(room, opts = {}) {
  const prevMapIndex = room.mapIndex;
  if (VALID_MODES.has(opts.mode)) {
    room.mode = opts.mode;
  }

  // Dedicated Single Player Adventure 777-Stage Pipeline (1 human wizard, 0 bots!)
  if (room.mode === 'adventure') {
    const stageNum = Math.max(1, Math.trunc(Number(opts.adventureStage ?? room.adventureStage ?? 1)));
    const stageDef = getAdventureStage(stageNum);
    room.adventureStage = stageDef.stage;
    if (opts.adventureRun !== undefined) room.adventureRun = opts.adventureRun;
    room.mapIndex = stageDef.mapIndex;
    room.bossId = stageDef.bossId || getDefaultBossForMap(stageDef.mapIndex);
    room.gridW = stageDef.width;
    room.gridH = stageDef.height;
    room.isMega = stageDef.width > GRID_W || stageDef.height > GRID_H;
    room.flooA = stageDef.flooA;
    room.flooB = stageDef.flooB;
    room.bossSpawn = stageDef.bossSpawn;
    room.suddenStart = 0;
    room.suddenSpiral = getSpiralForDims(stageDef.width, stageDef.height);
    room.fillBots = false;
    ensureScratch(room);

    const humans = room.lobbyPlayers.filter((p) => !p.isBot);
    const soloEntry = humans[0] || {
      id: 'player_1',
      token: '',
      name: 'Phù Thủy',
      charId: 'harry',
      team: 0,
      isBot: false,
      connected: true,
      wins: 0
    };
    soloEntry.team = 0;
    room.host = soloEntry.id;
    room.lobbyPlayers = [soloEntry];

    room.grid = new Uint8Array(stageDef.baseGrid);
    if (room._scratch) room._scratch.wallHitTick.fill(0);
    room.tickCount = 0;
    room.bombs = [];
    room.thrownBombs = [];
    room.splashes = [];
    room.items = [];
    room.darts = [];
    room.fallingBlocks = [];
    room.suddenIdx = 0;
    room.suddenTimer = 0;
    room.events = [];
    room.winnerText = '';
    room.winnerTeam = null;

    const soloPlayer = createMatchPlayer(soloEntry, 0, {
      width: stageDef.width,
      height: stageDef.height,
      spawns: [stageDef.playerSpawn]
    }, 'adventure');
    applyAdventurePlayerLoadout(soloPlayer, stageDef.actId, room.adventureRun, stageDef.mutator);
    room.players = [soloPlayer];

    room.boss = stageDef.isBossStage
      ? createBoss(stageDef, stageDef.bossId, stageDef.bossHp)
      : null;

    room.adventure = createAdventureState(room, stageDef, room.adventureRun);
    syncAdventureObjective(room);

    room.status = 'countdown';
    room.phaseTimer = 1.6;
    room.timeLeft = stageDef.timeLimit;
    room.matchTime = 0;
    pushEvent(room, { kind: 'countdown', value: 2 });
    return room;
  }

  room.adventure = null;
  if (Number.isInteger(opts.mapIndex)) {
    room.mapIndex = clamp(opts.mapIndex, 0, MAPS.length - 1);
  } else if (room.mode === 'boss') {
    room.mapIndex = 3; // Great Hall Boss Arena
  }
  if (typeof opts.bossId === 'string' && Object.hasOwn(BOSS_BY_ID, opts.bossId)) {
    room.bossId = opts.bossId;
  } else if (room.mapIndex !== prevMapIndex || !Object.hasOwn(BOSS_BY_ID, room.bossId)) {
    room.bossId = getDefaultBossForMap(room.mapIndex);
  }

  const layout = resolveMapLayout(room.mapIndex, room.mode);
  room.gridW = layout.width;
  room.gridH = layout.height;
  room.isMega = layout.isMega;
  room.flooA = layout.flooA;
  room.flooB = layout.flooB;
  room.bossSpawn = layout.bossSpawn;
  const isRoyaleOrMega = room.mode === 'royale' || layout.isMega;
  room.suddenStart = isRoyaleOrMega ? ROYALE_SUDDEN_START : SUDDEN_START;
  room.suddenSpiral = getSpiralForDims(layout.width, layout.height);
  ensureScratch(room);

  const humans = room.lobbyPlayers.filter((p) => !p.isBot);
  if (humans.length && !humans.some((h) => h.id === room.host)) {
    room.host = humans[0].id;
  }
  const roster = [...humans];

  // Target roster size: 20 for Royale or Mega FFA/Team (10v10!), 4 for classic or Boss mode!
  let targetPlayers = 4;
  if (room.mode === 'royale') {
    targetPlayers = MAX_ROYALE_PLAYERS;
  } else if (room.mode === 'boss') {
    targetPlayers = 4;
  } else if (layout.isMega && (room.mode === 'team' || room.mode === 'ffa')) {
    targetPlayers = MAX_ROYALE_PLAYERS;
  }

  if (room.fillBots || (!room.online && room.mode !== 'boss' && roster.length < 2)) {
    const usedChars = new Set(roster.map((p) => p.charId));
    const usedNames = new Set(roster.map((p) => String(p.name || '').toLowerCase()));

    // Pass 1: Add unique base Hogwarts characters first (preserves classic 4P roster behavior!)
    for (const def of CHARACTERS) {
      if (roster.length >= targetPlayers) break;
      if (usedChars.has(def.id)) continue;
      const team0Count = roster.filter((r) => r.team === 0).length;
      const team1Count = roster.filter((r) => r.team === 1).length;
      const botName = `${def.shortName} (AI)`;
      roster.push({
        id: `bot_${def.id}`,
        token: '',
        name: botName,
        charId: def.id,
        team: team0Count <= team1Count ? 0 : 1,
        isBot: true,
        connected: true,
        wins: 0
      });
      usedChars.add(def.id);
      usedNames.add(def.shortName.toLowerCase());
      usedNames.add(botName.toLowerCase());
    }

    // Pass 2: Overflow fallback if targetPlayers exceeds unique CHARACTERS, cycling all 20 Hogwarts characters with unique student names!
    let studentIdx = 0;
    let botSerial = 1;
    while (roster.length < targetPlayers) {
      const def = CHARACTERS[(roster.length) % CHARACTERS.length];
      let baseName = null;
      while (studentIdx < HOGWARTS_BOT_NAMES.length) {
        const candidate = HOGWARTS_BOT_NAMES[studentIdx++];
        const lc = candidate.toLowerCase();
        // Never assign any playable Hogwarts character's short name in Pass 2!
        if (BASE_CHAR_NAMES.has(lc)) continue;
        if (!usedNames.has(lc) && !usedNames.has(`${lc} (ai)`)) {
          baseName = candidate;
          break;
        }
      }
      if (!baseName) {
        baseName = `${def.shortName} #${botSerial}`;
      }
      const botName = `${baseName} (AI)`;
      const team0Count = roster.filter((r) => r.team === 0).length;
      const team1Count = roster.filter((r) => r.team === 1).length;
      roster.push({
        id: `bot_hog_${botSerial++}_${def.id}`,
        token: '',
        name: botName,
        charId: def.id,
        team: team0Count <= team1Count ? 0 : 1,
        isBot: true,
        connected: true,
        wins: 0
      });
      usedNames.add(baseName.toLowerCase());
      usedNames.add(botName.toLowerCase());
    }
  }

  // Ensure team mode always has players on both teams (prevents instant Tick-1 victory if all choose same team!)
  if (room.mode === 'team' && roster.length >= 2) {
    let t0 = 0;
    let t1 = 0;
    for (let i = 0; i < roster.length; i++) {
      const t = (roster[i].team === 0 || roster[i].team === 1) ? roster[i].team : (i % 2);
      roster[i].team = t;
      if (t === 0) t0++;
      else t1++;
    }
    if (t0 === 0 || t1 === 0) {
      const targetTeam = t0 === 0 ? 0 : 1;
      const flipCount = Math.floor(roster.length / 2);
      for (let i = roster.length - 1; i >= roster.length - flipCount; i--) {
        roster[i].team = targetTeam;
      }
    }
  }

  room.lobbyPlayers = roster;
  room.grid = new Uint8Array(layout.baseGrid);
  if (room._scratch) room._scratch.wallHitTick.fill(0);
  room.bombs = [];
  room.thrownBombs = [];
  room.splashes = [];
  room.items = [];
  room.darts = [];
  room.fallingBlocks = [];
  room.suddenIdx = 0;
  room.suddenTimer = 0;
  room.events = [];
  room.winnerText = '';
  room.winnerTeam = null;

  // Ensure boss center 5x5 is completely clear in Boss mode (including SOLID pillars, keeping outer border!)
  if (room.mode === 'boss') {
    const bs = layout.bossSpawn || { x: Math.floor(room.gridW / 2), y: Math.floor(room.gridH / 2) };
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const tx = bs.x + dx;
        const ty = bs.y + dy;
        if (tx > 0 && tx < room.gridW - 1 && ty > 0 && ty < room.gridH - 1) {
          room.grid[ty * room.gridW + tx] = TILE.EMPTY;
        }
      }
    }
    room.boss = createBoss(layout, room.bossId);
  } else {
    room.boss = null;
  }

  room.players = roster.map((entry, idx) => createMatchPlayer(entry, idx, layout, room.mode));
  room.status = 'countdown';
  room.phaseTimer = 2.6;
  room.timeLeft = room.mode === 'royale' ? ROYALE_DURATION : (layout.isMega ? ROYALE_DURATION : ROUND_DURATION);
  room.matchTime = 0;
  room.tickCount = 0;
  pushEvent(room, { kind: 'countdown', value: 3 });
  return room;
}

export function setPlayerInput(room, playerId, rawInput) {
  const p = room.players.find((q) => q.id === playerId && !q.isBot);
  if (!p) return false;
  p.input = sanitizeBoomInput(rawInput);
  return true;
}

function bombAtTile(room, tx, ty) {
  if (room._tickGridValid && room._scratch) {
    if (!inBounds(tx, ty, room.gridW, room.gridH)) return undefined;
    const idx = room._scratch.bombIdx[ty * room.gridW + tx];
    return idx >= 0 ? room.bombs[idx] : undefined;
  }
  return room.bombs.find((b) => Math.round(b.x - 0.5) === tx && Math.round(b.y - 0.5) === ty);
}

function isTileBlockedForPlayer(room, player, tx, ty) {
  const t = tileAt(room.grid, tx, ty, room.gridW, room.gridH);
  if (isSolidTile(t)) return true;
  if (room.adventure && room.adventure.totems && room.adventure.totems.length) {
    for (let i = 0; i < room.adventure.totems.length; i++) {
      const tm = room.adventure.totems[i];
      if (tm.alive && tm.x === tx && tm.y === ty) return true;
    }
  }
  const b = bombAtTile(room, tx, ty);
  if (b && !b.passIds.has(player.id)) return true;
  return false;
}

function canStandAt(room, player, nx, ny) {
  const r = PLAYER_RADIUS;
  const corners = [
    [nx - r, ny - r],
    [nx + r, ny - r],
    [nx - r, ny + r],
    [nx + r, ny + r]
  ];
  for (const [cx, cy] of corners) {
    if (isTileBlockedForPlayer(room, player, Math.floor(cx), Math.floor(cy))) {
      return false;
    }
  }
  return true;
}

function tryKickBomb(room, player, dx, dy) {
  if (!player.hasKick || player.status !== 'alive') return false;
  const targetTx = Math.floor(player.x + dx * 0.65);
  const targetTy = Math.floor(player.y + dy * 0.65);
  const b = bombAtTile(room, targetTx, targetTy);
  if (!b || b.passIds.has(player.id) || (b.vx !== 0 || b.vy !== 0)) return false;
  // Check next tile in kick direction is clear
  const nextTx = targetTx + dx;
  const nextTy = targetTy + dy;
  if (isSolidTile(tileAt(room.grid, nextTx, nextTy, room.gridW, room.gridH)) || hasLivingTotemAt(room, nextTx, nextTy) || bombAtTile(room, nextTx, nextTy)) return false;
  b.vx = dx * 9.5;
  b.vy = dy * 9.5;
  pushEvent(room, { kind: 'kick_bomb', x: b.x, y: b.y, id: player.id });
  return true;
}

function movePlayerWithCornerAssist(room, p, dx, dy, spd, dt) {
  if (dx === 0 && dy === 0) {
    p.moving = false;
    return;
  }

  // Always turn facing immediately when directional input is pressed
  if (Math.abs(dx) >= Math.abs(dy)) {
    p.dir = dx > 0 ? 'right' : 'left';
  } else {
    p.dir = dy > 0 ? 'down' : 'up';
  }

  const prevX = p.x;
  const prevY = p.y;
  const mag = Math.hypot(dx, dy) || 1;
  const stepX = (dx / mag) * spd * dt;
  const stepY = (dy / mag) * spd * dt;

  // Move X with Crazy Arcade Corner-Assist!
  if (stepX !== 0) {
    if (canStandAt(room, p, p.x + stepX, p.y)) {
      p.x += stepX;
    } else {
      tryKickBomb(room, p, Math.sign(stepX), 0);
      // Corner-assist: check if slightly nudging Y aligns with an open horizontal lane
      const curTy = Math.floor(p.y);
      const fracY = p.y - curTy;
      const aheadTx = Math.floor(p.x + Math.sign(stepX) * (PLAYER_RADIUS + 0.14));
      if (!isTileBlockedForPlayer(room, p, aheadTx, curTy)) {
        const targetY = curTy + 0.5;
        const nudge = Math.sign(targetY - p.y) * Math.min(Math.abs(targetY - p.y), spd * 1.15 * dt);
        if (canStandAt(room, p, p.x, p.y + nudge)) p.y += nudge;
      } else if (fracY < 0.44 && !isTileBlockedForPlayer(room, p, aheadTx, curTy - 1)) {
        const nudge = -spd * 1.1 * dt;
        if (canStandAt(room, p, p.x, p.y + nudge)) p.y += nudge;
      } else if (fracY > 0.56 && !isTileBlockedForPlayer(room, p, aheadTx, curTy + 1)) {
        const nudge = spd * 1.1 * dt;
        if (canStandAt(room, p, p.x, p.y + nudge)) p.y += nudge;
      }
    }
  }

  // Move Y with Crazy Arcade Corner-Assist!
  if (stepY !== 0) {
    if (canStandAt(room, p, p.x, p.y + stepY)) {
      p.y += stepY;
    } else {
      tryKickBomb(room, p, 0, Math.sign(stepY));
      const curTx = Math.floor(p.x);
      const fracX = p.x - curTx;
      const aheadTy = Math.floor(p.y + Math.sign(stepY) * (PLAYER_RADIUS + 0.14));
      if (!isTileBlockedForPlayer(room, p, curTx, aheadTy)) {
        const targetX = curTx + 0.5;
        const nudge = Math.sign(targetX - p.x) * Math.min(Math.abs(targetX - p.x), spd * 1.15 * dt);
        if (canStandAt(room, p, p.x + nudge, p.y)) p.x += nudge;
      } else if (fracX < 0.44 && !isTileBlockedForPlayer(room, p, curTx - 1, aheadTy)) {
        const nudge = -spd * 1.1 * dt;
        if (canStandAt(room, p, p.x + nudge, p.y)) p.x += nudge;
      } else if (fracX > 0.56 && !isTileBlockedForPlayer(room, p, curTx + 1, aheadTy)) {
        const nudge = spd * 1.1 * dt;
        if (canStandAt(room, p, p.x + nudge, p.y)) p.x += nudge;
      }
    }
  }

  // Only advance walk cycle when the wizard actually moves across the ground (no moonwalking into walls!)
  const movedDist = Math.hypot(p.x - prevX, p.y - prevY);
  if (movedDist > 0.0005) {
    p.moving = true;
    // ~3.05 rad/tile -> 1 full 4-beat stride cycle (2*PI) every ~2.06 tiles, perfectly synced to real speed!
    p.walkPhase += movedDist * 3.05;
  } else {
    p.moving = false;
  }
}

function conveyorDir(tile) {
  if (tile === TILE.CONV_R) return { dx: 1, dy: 0 };
  if (tile === TILE.CONV_L) return { dx: -1, dy: 0 };
  if (tile === TILE.CONV_U) return { dx: 0, dy: -1 };
  if (tile === TILE.CONV_D) return { dx: 0, dy: 1 };
  return null;
}

// Passive conveyor belt push: preserves p.dir, p.moving, p.walkPhase and NEVER auto-kicks bombs!
function pushPlayerByConveyor(room, p, dx, dy, spd, dt) {
  const stepX = dx * spd * dt;
  const stepY = dy * spd * dt;
  if (stepX !== 0) {
    if (canStandAt(room, p, p.x + stepX, p.y)) {
      p.x += stepX;
    } else {
      const curTy = Math.floor(p.y);
      const aheadTx = Math.floor(p.x + Math.sign(stepX) * (PLAYER_RADIUS + 0.14));
      if (!isTileBlockedForPlayer(room, p, aheadTx, curTy)) {
        const targetY = curTy + 0.5;
        const nudge = Math.sign(targetY - p.y) * Math.min(Math.abs(targetY - p.y), spd * 1.15 * dt);
        if (canStandAt(room, p, p.x, p.y + nudge)) p.y += nudge;
      }
    }
  }
  if (stepY !== 0) {
    if (canStandAt(room, p, p.x, p.y + stepY)) {
      p.y += stepY;
    } else {
      const curTx = Math.floor(p.x);
      const aheadTy = Math.floor(p.y + Math.sign(stepY) * (PLAYER_RADIUS + 0.14));
      if (!isTileBlockedForPlayer(room, p, curTx, aheadTy)) {
        const targetX = curTx + 0.5;
        const nudge = Math.sign(targetX - p.x) * Math.min(Math.abs(targetX - p.x), spd * 1.15 * dt);
        if (canStandAt(room, p, p.x + nudge, p.y)) p.x += nudge;
      }
    }
  }
}

function grantOverlapPassIds(room, bx, by, passIds = new Set()) {
  for (let i = 0; i < room.players.length; i++) {
    const other = room.players[i];
    if (other.status === 'dead') continue;
    if (Math.abs(other.x - bx) < 0.85 && Math.abs(other.y - by) < 0.85) {
      passIds.add(other.id);
    }
  }
  return passIds;
}

function playerClipsTile(p, tx, ty) {
  const r = PLAYER_RADIUS;
  return (
    (Math.floor(p.x - r) === tx || Math.floor(p.x + r) === tx) &&
    (Math.floor(p.y - r) === ty || Math.floor(p.y + r) === ty)
  );
}

export function placeBomb(room, p) {
  if (p.status !== 'alive' || p.bombCooldown > 0 || p.stunTimer > 0) return false;
  let activeCount = 0;
  for (let i = 0; i < room.bombs.length; i++) {
    if (room.bombs[i].ownerId === p.id) activeCount++;
  }
  if (room.thrownBombs && room.thrownBombs.length) {
    for (let i = 0; i < room.thrownBombs.length; i++) {
      if (room.thrownBombs[i].ownerId === p.id) activeCount++;
    }
  }
  if (activeCount >= p.maxBombs) return false;

  const tx = Math.floor(p.x);
  const ty = Math.floor(p.y);
  if (!inBounds(tx, ty, room.gridW, room.gridH)) return false;
  const t = tileAt(room.grid, tx, ty, room.gridW, room.gridH);
  if (isSolidTile(t) || hasLivingTotemAt(room, tx, ty)) return false;
  if (bombAtTile(room, tx, ty)) return false;

  const passIds = grantOverlapPassIds(room, tx + 0.5, ty + 0.5);
  const isRemote = p.remoteCharges > 0;
  if (isRemote) p.remoteCharges -= 1;

  const bomb = {
    id: room.nextId++,
    ownerId: p.id,
    ownerCharId: p.charId,
    balloonId: normalizeBalloonId(p.balloonId),
    team: p.team,
    x: tx + 0.5,
    y: ty + 0.5,
    vx: 0,
    vy: 0,
    bounces: 0,
    power: p.power,
    fuse: isRemote ? REMOTE_BOMB_FUSE : BOMB_FUSE,
    age: 0,
    remote: isRemote,
    diagBlast: false,
    passIds,
    isBossBomb: false
  };
  room.bombs.push(bomb);
  if (room._tickGridValid && room._scratch) {
    room._scratch.bombIdx[ty * room.gridW + tx] = room.bombs.length - 1;
  }
  p.bombCooldown = 0.14;
  pushEvent(room, { kind: 'place_bomb', x: tx + 0.5, y: ty + 0.5, id: p.id, remote: isRemote });
  return true;
}

function launchThrownBomb(room, thrower, bombObj, fromTx, fromTy) {
  const idx = room.bombs.indexOf(bombObj);
  if (idx >= 0) {
    room.bombs.splice(idx, 1);
    room._tickGridValid = false;
  }
  const dObj = DIRS.find((d) => d.name === thrower.dir) || DIRS[0];
  const toTx = clamp(fromTx + dObj.dx * THROW_DIST, 0, room.gridW - 1);
  const toTy = clamp(fromTy + dObj.dy * THROW_DIST, 0, room.gridH - 1);
  const fromX = fromTx + 0.5;
  const fromY = fromTy + 0.5;
  const toX = toTx + 0.5;
  const toY = toTy + 0.5;
  room.thrownBombs.push({
    id: bombObj.id,
    ownerId: bombObj.ownerId,
    ownerCharId: bombObj.ownerCharId || thrower.charId,
    balloonId: normalizeBalloonId(bombObj.balloonId || thrower.balloonId),
    team: bombObj.team,
    fromX,
    fromY,
    toX,
    toY,
    dirDx: dObj.dx,
    dirDy: dObj.dy,
    t: 0,
    duration: THROW_DURATION,
    power: bombObj.power,
    fuse: Math.max(0.75, bombObj.fuse || BOMB_FUSE),
    diagBlast: Boolean(bombObj.diagBlast),
    remote: Boolean(bombObj.remote),
    isBossBomb: Boolean(bombObj.isBossBomb),
    throwerId: thrower.id,
    throwerTeam: thrower.team
  });
  thrower.throwCooldown = 0.18;
  pushEvent(room, { kind: 'throw_bomb', id: thrower.id, fromX, fromY, toX, toY });
  return true;
}

function tryThrowBomb(room, p, feetOnlyWithAge = false) {
  if (p.status !== 'alive' || p.stunTimer > 0 || !p.canThrow || p.throwCooldown > 0) return false;
  const px = Math.floor(p.x);
  const py = Math.floor(p.y);
  const feetBomb = bombAtTile(room, px, py);
  if (feetOnlyWithAge) {
    if (!feetBomb || (feetBomb.age || 0) <= 0.18) return false;
    return launchThrownBomb(room, p, feetBomb, Math.floor(feetBomb.x), Math.floor(feetBomb.y));
  }
  if (feetBomb) {
    return launchThrownBomb(room, p, feetBomb, Math.floor(feetBomb.x), Math.floor(feetBomb.y));
  }
  const dObj = DIRS.find((d) => d.name === p.dir) || DIRS[0];
  const ftx = px + dObj.dx;
  const fty = py + dObj.dy;
  const frontBomb = bombAtTile(room, ftx, fty);
  if (frontBomb) {
    return launchThrownBomb(room, p, frontBomb, Math.floor(frontBomb.x), Math.floor(frontBomb.y));
  }
  return false;
}

function detonateRemoteBombs(room, p) {
  if (p.status !== 'alive' || p.stunTimer > 0) return false;
  const targets = room.bombs.filter((b) => b.ownerId === p.id && b.remote);
  if (!targets.length) return false;
  room._tickGridValid = false;
  pushEvent(room, { kind: 'remote_detonate', id: p.id, x: p.x, y: p.y, count: targets.length });
  for (const b of targets) {
    if (room.bombs.includes(b)) detonateBomb(room, b);
  }
  return true;
}

export function castUltimate(room, p) {
  if (!p || p.status !== 'alive' || p.ultCd > 0 || p.stunTimer > 0) return false;
  const gw = room.gridW;
  const gh = room.gridH;
  const ultId = p.ultId || 'apparate';
  const dObj = DIRS.find((d) => d.name === p.dir) || DIRS[0];
  const px = Math.floor(p.x);
  const py = Math.floor(p.y);

  p.ultCd = p.ultMaxCd;

  if (ultId === 'apparate') {
    const fromX = p.x;
    const fromY = p.y;
    let destTx = null;
    let destTy = null;
    for (const dist of [4, 3]) {
      const tx = px + dObj.dx * dist;
      const ty = py + dObj.dy * dist;
      if (inBounds(tx, ty, gw, gh) && !isSolidTile(tileAt(room.grid, tx, ty, gw, gh)) && !hasLivingTotemAt(room, tx, ty)) {
        destTx = tx;
        destTy = ty;
        break;
      }
    }
    if (destTx === null) {
      let bestScore = Infinity;
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          if (dx === 0 && dy === 0) continue;
          const dist = Math.hypot(dx, dy);
          if (dist > 4.05) continue;
          const tx = px + dx;
          const ty = py + dy;
          if (!inBounds(tx, ty, gw, gh)) continue;
          if (isSolidTile(tileAt(room.grid, tx, ty, gw, gh)) || hasLivingTotemAt(room, tx, ty)) continue;
          const forwardDot = (dx * dObj.dx + dy * dObj.dy) / (dist || 1);
          const score = dist - forwardDot * 0.25;
          if (score < bestScore) {
            bestScore = score;
            destTx = tx;
            destTy = ty;
          }
        }
      }
    }
    if (destTx !== null) {
      p.x = destTx + 0.5;
      p.y = destTy + 0.5;
    }
    for (let bi = 0; bi < room.bombs.length; bi++) {
      const b = room.bombs[bi];
      if (Math.abs(b.x - p.x) < 0.85 && Math.abs(b.y - p.y) < 0.85) {
        b.passIds.add(p.id);
      }
    }
    p.invulnTimer = Math.max(p.invulnTimer, 0.45);
    pushEvent(room, { kind: 'ult_cast', ultId: 'apparate', id: p.id, fromX, fromY, x: p.x, y: p.y });
    return true;
  }

  if (ultId === 'patronus') {
    const radius = 3.2;
    for (let bi = 0; bi < room.bombs.length; bi++) {
      const b = room.bombs[bi];
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius) {
        let pushDx = 0;
        let pushDy = 0;
        if (dist < 0.05) {
          pushDx = dObj.dx;
          pushDy = dObj.dy;
        } else if (Math.abs(dx) >= Math.abs(dy)) {
          pushDx = dx >= 0 ? 1 : -1;
        } else {
          pushDy = dy >= 0 ? 1 : -1;
        }
        // If primary push axis is immediately blocked by a wall and there is a secondary axis, try secondary
        const btx = Math.floor(b.x);
        const bty = Math.floor(b.y);
        if (isSolidTile(tileAt(room.grid, btx + pushDx, bty + pushDy, gw, gh))) {
          if (pushDx !== 0 && Math.abs(dy) > 0.1) {
            const altDy = dy >= 0 ? 1 : -1;
            if (!isSolidTile(tileAt(room.grid, btx, bty + altDy, gw, gh))) {
              pushDx = 0;
              pushDy = altDy;
            }
          } else if (pushDy !== 0 && Math.abs(dx) > 0.1) {
            const altDx = dx >= 0 ? 1 : -1;
            if (!isSolidTile(tileAt(room.grid, btx + altDx, bty, gw, gh))) {
              pushDx = altDx;
              pushDy = 0;
            }
          }
        }
        b.vx = pushDx * 10.5;
        b.vy = pushDy * 10.5;
        grantOverlapPassIds(room, b.x, b.y, b.passIds);
        b.passIds.add(p.id);
      }
    }
    p.chillTimer = 0;
    p.invulnTimer = Math.max(p.invulnTimer, 1.1);
    pushEvent(room, { kind: 'ult_cast', ultId: 'patronus', id: p.id, x: p.x, y: p.y, radius });
    return true;
  }

  if (ultId === 'protego') {
    p.shieldCharges = Math.min(2, p.shieldCharges + 1);
    p.invulnTimer = Math.max(p.invulnTimer, 0.4);
    pushEvent(room, { kind: 'ult_cast', ultId: 'protego', id: p.id, x: p.x, y: p.y });
    return true;
  }

  if (ultId === 'fiendfyre') {
    const def = CHAR_BY_ID[p.charId] || CHARACTERS[0];
    const maxPower = def.max.power;
    const superPower = Math.min(maxPower + 2, p.power + 2);
    const existing = bombAtTile(room, px, py);
    if (existing && existing.ownerId === p.id) {
      existing.diagBlast = true;
      existing.power = Math.min(maxPower + 2, existing.power + 2);
    } else if (!existing && inBounds(px, py, gw, gh) && !isSolidTile(tileAt(room.grid, px, py, gw, gh)) && !hasLivingTotemAt(room, px, py)) {
      const bomb = {
        id: room.nextId++,
        ownerId: p.id,
        ownerCharId: p.charId,
        balloonId: normalizeBalloonId(p.balloonId),
        team: p.team,
        x: px + 0.5,
        y: py + 0.5,
        vx: 0,
        vy: 0,
        bounces: 0,
        power: superPower,
        fuse: BOMB_FUSE,
        age: 0,
        remote: false,
        diagBlast: true,
        passIds: grantOverlapPassIds(room, px + 0.5, py + 0.5),
        isBossBomb: false
      };
      room.bombs.push(bomb);
      if (room._tickGridValid && room._scratch) {
        room._scratch.bombIdx[py * gw + px] = room.bombs.length - 1;
      }
    } else {
      // Tile occupied by another player's bomb: drop super bomb on nearest open adjacent tile
      for (let di = 0; di < 4; di++) {
        const tx = px + DIRS[di].dx;
        const ty = py + DIRS[di].dy;
        if (!inBounds(tx, ty, gw, gh) || isSolidTile(tileAt(room.grid, tx, ty, gw, gh)) || hasLivingTotemAt(room, tx, ty) || bombAtTile(room, tx, ty)) continue;
        room.bombs.push({
          id: room.nextId++,
          ownerId: p.id,
          ownerCharId: p.charId,
          balloonId: normalizeBalloonId(p.balloonId),
          team: p.team,
          x: tx + 0.5,
          y: ty + 0.5,
          vx: 0,
          vy: 0,
          bounces: 0,
          power: superPower,
          fuse: BOMB_FUSE,
          age: 0,
          remote: false,
          diagBlast: true,
          passIds: grantOverlapPassIds(room, tx + 0.5, ty + 0.5),
          isBossBomb: false
        });
        room._tickGridValid = false;
        break;
      }
    }
    pushEvent(room, { kind: 'ult_cast', ultId: 'fiendfyre', id: p.id, x: p.x, y: p.y });
    return true;
  }

  if (ultId === 'leviosa') {
    const feetBomb = bombAtTile(room, px, py);
    const frontBomb = feetBomb ? null : bombAtTile(room, px + dObj.dx, py + dObj.dy);
    const chosen = feetBomb || frontBomb;
    if (chosen) {
      launchThrownBomb(room, p, chosen, Math.floor(chosen.x), Math.floor(chosen.y));
    } else {
      const conjured = {
        id: room.nextId++,
        ownerId: p.id,
        ownerCharId: p.charId,
        team: p.team,
        power: p.power,
        fuse: BOMB_FUSE,
        diagBlast: false,
        remote: false,
        isBossBomb: false
      };
      launchThrownBomb(room, p, conjured, px, py);
    }
    p.boostTimer = Math.max(p.boostTimer, 2.2);
    pushEvent(room, { kind: 'ult_cast', ultId: 'leviosa', id: p.id, x: p.x, y: p.y });
    return true;
  }

  return false;
}

export function triggerEmote(room, playerId, emoteId) {
  if (!room || typeof emoteId !== 'string' || !Object.hasOwn(EMOTE_BY_ID, emoteId)) return false;
  const p = room.players.find((q) => q.id === playerId);
  if (!p || p.status === 'dead') return false;
  if (p.emoteCooldown > 0) return false;
  p.emoteId = emoteId;
  p.emoteTimer = EMOTE_DURATION;
  p.emoteCooldown = EMOTE_COOLDOWN;
  pushEvent(room, { kind: 'emote', id: p.id, emoteId, x: p.x, y: p.y });
  return true;
}

function dropLootOnKO(room, victim) {
  const gw = room.gridW;
  const gh = room.gridH;
  const def = CHAR_BY_ID[victim.charId] || CHARACTERS[0];
  const pool = [];

  if (victim.collectedItems && victim.collectedItems.length > 0) {
    for (let i = 0; i < victim.collectedItems.length; i++) {
      pool.push(victim.collectedItems[i]);
    }
  } else {
    if (victim.maxBombs > def.start.bombs) pool.push('bomb');
    if (victim.power > def.start.power) pool.push('power');
    if (victim.speed > def.start.speed) pool.push('speed');
    if (victim.hasKick && !def.start.kick) pool.push('kick');
    if (victim.canThrow) pool.push('glove');
    if (victim.shieldCharges > 0) pool.push('shield');
    if (victim.remoteCharges > 0) pool.push('remote');
    if (victim.needles > (def.start.needle || 0)) pool.push('needle');
    if (victim.darts > (def.start.dart || 0)) pool.push('dart');
    if (victim.mount) pool.push('mount');
  }
  if (!pool.length) return 0;

  const vx = Math.floor(victim.x);
  const vy = Math.floor(victim.y);
  const candidates = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy > 4) continue;
      const tx = vx + dx;
      const ty = vy + dy;
      if (!inBounds(tx, ty, gw, gh)) continue;
      const t = tileAt(room.grid, tx, ty, gw, gh);
      if (isSolidTile(t)) continue;
      if (room.items.some((it) => Math.floor(it.x) === tx && Math.floor(it.y) === ty)) continue;
      candidates.push({ tx, ty, dist: Math.hypot(dx, dy) });
    }
  }
  if (!candidates.length) return 0;

  // Deterministic Fisher-Yates shuffle on BOTH pool and candidates, then stable sort by distance (100% transitive!)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(room.rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(room.rng() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }
  candidates.sort((a, b) => a.dist - b.dist);

  const dropCount = Math.min(3, pool.length, candidates.length);
  for (let i = 0; i < dropCount; i++) {
    const spot = candidates[i];
    room.items.push({
      id: room.nextId++,
      kind: pool[i],
      x: spot.tx + 0.5,
      y: spot.ty + 0.5,
      grace: SPLASH_DURATION + 0.35
    });
  }
  if (dropCount > 0) {
    pushEvent(room, { kind: 'loot_drop', x: victim.x, y: victim.y, count: dropCount });
  }
  return dropCount;
}

function recordPlayerKO(room, victim, killer = null) {
  victim.status = 'dead';
  const stillAlive = room.players.filter((p) => p.status !== 'dead').length;
  victim.elimRank = stillAlive + 1;
  victim.trapTimer = 0;
  victim.trappedBy = null;
  victim.trappedByName = null;

  if (killer && killer.id !== victim.id && killer.team !== victim.team) {
    killer.kills += 1;
    killer.ultCd = Math.max(0, killer.ultCd - 4.0);
    if (killer.streakTimer > 0) {
      killer.killStreak += 1;
    } else {
      killer.killStreak = 1;
    }
    killer.streakTimer = KILLSTREAK_WINDOW;
    pushEvent(room, {
      kind: 'pop_ko',
      x: victim.x,
      y: victim.y,
      victimId: victim.id,
      victimName: victim.name,
      charId: victim.charId,
      killerId: killer.id,
      killerName: killer.name
    });
    if (killer.killStreak >= 2) {
      pushEvent(room, { kind: 'killstreak', id: killer.id, name: killer.name, count: killer.killStreak });
    }
  } else {
    pushEvent(room, {
      kind: 'pop_ko',
      x: victim.x,
      y: victim.y,
      victimId: victim.id,
      victimName: victim.name,
      charId: victim.charId
    });
  }

  dropLootOnKO(room, victim);
}

function useNeedle(room, p) {
  if (p.status !== 'trapped' || p.needles <= 0) return false;
  p.needles -= 1;
  p.status = 'alive';
  p.trapTimer = 0;
  p.trappedBy = null;
  p.trappedByName = null;
  p.invulnTimer = 1.25;
  pushEvent(room, { kind: 'needle_escape', x: p.x, y: p.y, id: p.id, name: p.name });
  return true;
}

function fireDart(room, p) {
  if (p.status !== 'alive' || p.darts <= 0 || p.dartCooldown > 0 || p.stunTimer > 0) return false;
  p.darts -= 1;
  p.dartCooldown = 0.35;
  const dObj = DIRS.find((d) => d.name === p.dir) || DIRS[0];
  room.darts.push({
    id: room.nextId++,
    ownerId: p.id,
    team: p.team,
    x: p.x + dObj.dx * 0.45,
    y: p.y + dObj.dy * 0.45,
    dx: dObj.dx,
    dy: dObj.dy,
    speed: 14.5,
    life: room.isMega ? 2.2 : 1.8,
    bounces: 0,
    lastMagicTile: -1
  });
  pushEvent(room, { kind: 'fire_dart', x: p.x, y: p.y, id: p.id });
  return true;
}

function dropItemAt(room, tx, ty) {
  const itemKind = pickRandomItem(room.rng);
  room.items.push({
    id: room.nextId++,
    kind: itemKind,
    x: tx + 0.5,
    y: ty + 0.5,
    grace: SPLASH_DURATION + 0.12
  });
}

function propagateBlast(room, cx, cy, power, meta, visitedBarrels) {
  const gw = room.gridW;
  const gh = room.gridH;
  const newSplashes = [{
    x: cx,
    y: cy,
    kind: 'center',
    timer: SPLASH_DURATION,
    ownerId: meta.ownerId,
    balloonId: meta.balloonId || DEFAULT_BALLOON_ID,
    team: meta.team,
    isBoss: meta.isBoss
  }];
  const chainBombs = [];
  const chainBarrels = [];
  const dirs = meta.diagBlast ? ALL_8_DIRS : DIRS;

  for (const d of dirs) {
    const isDiag = d.dx !== 0 && d.dy !== 0;
    const endKind = isDiag ? `end_${d.name}` : `end_${d.name[0]}`;
    const midKind = isDiag ? 'diag' : (d.dx !== 0 ? 'h' : 'v');

    for (let step = 1; step <= power; step++) {
      const tx = cx + d.dx * step;
      const ty = cy + d.dy * step;
      if (!inBounds(tx, ty, gw, gh)) break;
      const t = tileAt(room.grid, tx, ty, gw, gh);

      // Immortal walls that block water splash completely
      if (t === TILE.SOLID || t === TILE.SUDDEN || t === TILE.BUMPER) break;

      const tileIdx = ty * gw + tx;
      const wallHitTick = room._scratch ? room._scratch.wallHitTick : null;

      // 1. REINFORCED (2 HP): cracks on 1st hit, stops splash! (Max 1 HP damage per tick!)
      if (t === TILE.REINFORCED) {
        room.grid[tileIdx] = TILE.REINFORCED_CRACKED;
        if (wallHitTick) wallHitTick[tileIdx] = room.tickCount;
        pushEvent(room, { kind: 'wall_crack', type: 'wall_crack', x: tx + 0.5, y: ty + 0.5, tx, ty });
        newSplashes.push({
          x: tx, y: ty,
          kind: endKind,
          timer: SPLASH_DURATION,
          ownerId: meta.ownerId,
          balloonId: meta.balloonId || DEFAULT_BALLOON_ID,
          team: meta.team,
          isBoss: meta.isBoss
        });
        break;
      }

      // 2. REINFORCED_CRACKED (1 HP): breaks on 2nd hit (different tick!) + 100% guaranteed item drop!
      if (t === TILE.REINFORCED_CRACKED) {
        if (wallHitTick && wallHitTick[tileIdx] === room.tickCount) {
          break;
        }
        room.grid[tileIdx] = TILE.EMPTY;
        if (meta.owner) {
          meta.owner.cratesBroken += 1;
          meta.owner.ultCd = Math.max(0, meta.owner.ultCd - 0.5);
        }
        pushEvent(room, { kind: 'block_break', type: 'break_block', x: tx + 0.5, y: ty + 0.5, tx, ty, tile: TILE.REINFORCED_CRACKED });
        dropItemAt(room, tx, ty); // 100% guaranteed drop!
        newSplashes.push({
          x: tx, y: ty,
          kind: endKind,
          timer: SPLASH_DURATION,
          ownerId: meta.ownerId,
          balloonId: meta.balloonId || DEFAULT_BALLOON_ID,
          team: meta.team,
          isBoss: meta.isBoss
        });
        break;
      }

      // 3. EXPLOSIVE (Weasley Barrel): explodes immediately in 3-tile cross chain!
      if (t === TILE.EXPLOSIVE) {
        room.grid[ty * gw + tx] = TILE.EMPTY;
        if (meta.owner) {
          meta.owner.cratesBroken += 1;
          meta.owner.ultCd = Math.max(0, meta.owner.ultCd - 0.5);
        }
        pushEvent(room, { kind: 'barrel_boom', type: 'barrel_boom', x: tx + 0.5, y: ty + 0.5, tx, ty });
        const bKey = ty * gw + tx;
        if (!visitedBarrels.has(bKey)) {
          visitedBarrels.add(bKey);
          chainBarrels.push({ x: tx, y: ty });
        }
        break;
      }

      // 4. ICE_WALL (Glacius): melts into slippery ICE_FLOOR + 45% item drop!
      if (t === TILE.ICE_WALL) {
        room.grid[ty * gw + tx] = TILE.ICE_FLOOR;
        if (meta.owner) {
          meta.owner.cratesBroken += 1;
          meta.owner.ultCd = Math.max(0, meta.owner.ultCd - 0.5);
        }
        pushEvent(room, { kind: 'ice_melt', type: 'ice_melt', x: tx + 0.5, y: ty + 0.5, tx, ty, tile: TILE.ICE_WALL });
        if (room.rng() < 0.45) {
          dropItemAt(room, tx, ty);
        }
        newSplashes.push({
          x: tx, y: ty,
          kind: endKind,
          timer: SPLASH_DURATION,
          ownerId: meta.ownerId,
          balloonId: meta.balloonId || DEFAULT_BALLOON_ID,
          team: meta.team,
          isBoss: meta.isBoss
        });
        break;
      }

      // 5. MAGIC_WALL: blocks players/bombs, but water splash PASSES STRAIGHT THROUGH!
      if (t === TILE.MAGIC_WALL) {
        pushEvent(room, { kind: 'magic_pass', type: 'magic_pass', x: tx + 0.5, y: ty + 0.5, tx, ty });
        const isEnd = step === power;
        const kind = isEnd ? endKind : midKind;
        newSplashes.push({
          x: tx, y: ty, kind, timer: SPLASH_DURATION,
          ownerId: meta.ownerId, balloonId: meta.balloonId || DEFAULT_BALLOON_ID, team: meta.team, isBoss: meta.isBoss
        });
        continue;
      }

      // Classic SOFT / SOFT_ALT destructible crates
      if (t === TILE.SOFT || t === TILE.SOFT_ALT) {
        room.grid[ty * gw + tx] = TILE.EMPTY;
        if (meta.owner) {
          meta.owner.cratesBroken += 1;
          meta.owner.ultCd = Math.max(0, meta.owner.ultCd - 0.5);
        }
        pushEvent(room, { kind: 'block_break', x: tx + 0.5, y: ty + 0.5, tx, ty, tile: t });
        let revealedRelic = false;
        if (room.adventure && room.adventure.relics) {
          for (let ri = 0; ri < room.adventure.relics.length; ri++) {
            const rel = room.adventure.relics[ri];
            if (!rel.revealed && !rel.collected && rel.x === tx && rel.y === ty) {
              rel.revealed = true;
              revealedRelic = true;
              pushEvent(room, { kind: 'relic_reveal', x: tx + 0.5, y: ty + 0.5 });
              break;
            }
          }
        }
        // 46% drop chance for classic Crazy Arcade power-ups (boosted in Adventure Treasure Rush!)
        const dropChance = room.adventure?.mutator === 'treasure_rush' ? 0.76 : 0.46;
        if (!revealedRelic && room.rng() < dropChance) {
          if (room.adventure && room.adventure.lives < room.adventure.maxLives && room.rng() < 0.12) {
            room.items.push({
              id: room.nextId++,
              kind: 'heart',
              x: tx + 0.5,
              y: ty + 0.5,
              grace: SPLASH_DURATION + 0.18
            });
          } else {
            dropItemAt(room, tx, ty);
          }
        }
        newSplashes.push({
          x: tx, y: ty,
          kind: endKind,
          timer: SPLASH_DURATION,
          ownerId: meta.ownerId,
          balloonId: meta.balloonId || DEFAULT_BALLOON_ID,
          team: meta.team,
          isBoss: meta.isBoss
        });
        break;
      }

      // Burn away stealth bush after splash hits it!
      if (t === TILE.BUSH) {
        room.grid[ty * gw + tx] = TILE.EMPTY;
        pushEvent(room, { kind: 'block_break', x: tx + 0.5, y: ty + 0.5, tx, ty, tile: TILE.BUSH });
      }

      const isEnd = step === power;
      const kind = isEnd ? endKind : midKind;
      newSplashes.push({
        x: tx, y: ty, kind, timer: SPLASH_DURATION,
        ownerId: meta.ownerId, balloonId: meta.balloonId || DEFAULT_BALLOON_ID, team: meta.team, isBoss: meta.isBoss
      });

      // Chain-detonate any waiting bomb touched by splash!
      const hitBomb = bombAtTile(room, tx, ty);
      if (hitBomb && !chainBombs.includes(hitBomb)) {
        chainBombs.push(hitBomb);
      }
    }
  }

  for (const sp of newSplashes) room.splashes.push(sp);

  for (const barrel of chainBarrels) {
    pushEvent(room, { kind: 'explode', x: barrel.x + 0.5, y: barrel.y + 0.5, power: 3, isBoss: meta.isBoss, isBarrel: true });
    propagateBlast(room, barrel.x, barrel.y, 3, { ...meta, diagBlast: false }, visitedBarrels);
  }

  for (const cb of chainBombs) {
    if (room.bombs.includes(cb)) detonateBomb(room, cb, visitedBarrels);
  }
}

function detonateBomb(room, bomb, visitedBarrels = new Set()) {
  const idx = room.bombs.indexOf(bomb);
  if (idx >= 0) room.bombs.splice(idx, 1);

  const cx = Math.floor(bomb.x);
  const cy = Math.floor(bomb.y);
  const owner = room.players.find((q) => q.id === bomb.ownerId) || null;
  const meta = {
    ownerId: bomb.ownerId,
    balloonId: normalizeBalloonId(bomb.balloonId || owner?.balloonId),
    team: bomb.team,
    isBoss: bomb.isBossBomb,
    diagBlast: Boolean(bomb.diagBlast),
    owner
  };

  pushEvent(room, { kind: 'explode', x: cx + 0.5, y: cy + 0.5, power: bomb.power, isBoss: bomb.isBossBomb, diagBlast: Boolean(bomb.diagBlast) });
  propagateBlast(room, cx, cy, bomb.power, meta, visitedBarrels);
}

function damageAdventurePlayer(room, p, reason = 'hit') {
  const adv = room.adventure;
  if (!adv || p.status === 'dead') return;
  adv.lives = Math.max(0, adv.lives - 1);
  adv.damageTaken += 1;
  adv.combo = 0;
  adv.comboTimer = 0;
  p.trapTimer = 0;
  p.trappedBy = null;
  p.trappedByName = null;
  if (adv.lives <= 0) {
    p.status = 'dead';
    pushEvent(room, { kind: 'adventure_hurt', x: p.x, y: p.y, id: p.id, lives: 0, reason });
    pushEvent(room, { kind: 'pop_ko', x: p.x, y: p.y, victimId: p.id, victimName: p.name, charId: p.charId });
  } else {
    p.status = 'alive';
    p.invulnTimer = 2.0;
    pushEvent(room, { kind: 'adventure_hurt', x: p.x, y: p.y, id: p.id, lives: adv.lives, maxLives: adv.maxLives, reason });
  }
}

function applySplashHitToPlayer(room, p, source = null) {
  if (p.status !== 'alive' || p.invulnTimer > 0) return;
  if (p.shieldCharges > 0) {
    p.shieldCharges -= 1;
    p.invulnTimer = 0.75;
    pushEvent(room, { kind: 'shield_block', id: p.id, x: p.x, y: p.y });
    return;
  }
  if (p.mount) {
    // Classic Crazy Arcade Mount Protection: mount absorbs the hit!
    const lostMount = p.mount;
    p.mount = null;
    p.invulnTimer = 1.35;
    pushEvent(room, { kind: 'mount_save', x: p.x, y: p.y, id: p.id, mount: lostMount });
    return;
  }
  if (room.mode === 'adventure' && room.adventure) {
    // Solo 3-Heart Survivability: if hit by a water splash while holding a Needle, grant 2.2s bubble window to press [E] and save the Heart!
    if (source !== 'contact' && p.needles > 0) {
      p.status = 'trapped';
      p.trapTimer = 2.2;
      p.trappedBy = null;
      p.trappedByName = null;
      pushEvent(room, { kind: 'trapped', x: p.x, y: p.y, id: p.id, name: p.name, adventureNeedleHint: true });
      return;
    }
    damageAdventurePlayer(room, p, source === 'contact' ? 'contact' : 'splash');
    return;
  }
  p.status = 'trapped';
  p.trapTimer = TRAP_DURATION;
  const attacker = source && !source.isBoss && source.ownerId && source.ownerId !== p.id
    ? room.players.find((q) => q.id === source.ownerId)
    : null;
  const isHostileTrap = Boolean(source?.isBoss || (attacker && attacker.team !== p.team));
  p.trappedByHostile = isHostileTrap;
  if (attacker && attacker.team !== p.team) {
    p.trappedBy = attacker.id;
    p.trappedByName = attacker.name;
  } else {
    p.trappedBy = null;
    p.trappedByName = null;
  }
  pushEvent(room, { kind: 'trapped', x: p.x, y: p.y, id: p.id, name: p.name });
}

function applyItemPickup(room, p, item) {
  const def = CHAR_BY_ID[p.charId] || CHARACTERS[0];
  const advBonusCap = room.mode === 'adventure' ? 1 : 0;
  switch (item.kind) {
    case 'bomb':
      p.maxBombs = Math.min(Math.min(9, def.max.bombs + advBonusCap), p.maxBombs + 1);
      break;
    case 'power':
      p.power = Math.min(Math.min(9, def.max.power + advBonusCap), p.power + 1);
      break;
    case 'max_power':
      p.power = Math.min(9, def.max.power + advBonusCap);
      break;
    case 'speed':
      p.speed = Math.min(Math.min(9, def.max.speed + advBonusCap), p.speed + 1);
      break;
    case 'kick':
      p.hasKick = true;
      break;
    case 'glove':
      p.canThrow = true;
      break;
    case 'shield':
      p.shieldCharges = Math.min(2, p.shieldCharges + 1);
      break;
    case 'remote':
      p.remoteCharges = Math.min(9, p.remoteCharges + 3);
      break;
    case 'needle':
      p.needles = Math.min(3, p.needles + 1);
      break;
    case 'dart':
      p.darts = Math.min(3, p.darts + 1);
      break;
    case 'heart':
      if (room.adventure) {
        if (room.adventure.lives < room.adventure.maxLives) {
          room.adventure.lives += 1;
        } else {
          p.shieldCharges = Math.min(2, p.shieldCharges + 1);
        }
      }
      break;
    case 'mount': {
      const pick = MOUNTS[Math.floor(room.rng() * MOUNTS.length)];
      p.mount = pick.id;
      break;
    }
  }
  if (p.collectedItems && p.collectedItems.length < 16) {
    p.collectedItems.push(item.kind);
  }
  pushEvent(room, { kind: 'pickup', item: item.kind, x: item.x, y: item.y, id: p.id });
}

// =========================================================================
// SMART BOOM ONLINE AI BOT (Single-Pass Danger Grid + Zero-Alloc Flat BFS for 20P @ 60Hz!)
// =========================================================================

function buildTickSpatialGrids(room) {
  const gw = room.gridW;
  const gh = room.gridH;
  const scratch = ensureScratch(room);
  const { danger, bombIdx, itemGrid, trappedGrid } = scratch;
  danger.fill(0);
  bombIdx.fill(-1);
  itemGrid.fill(0);
  trappedGrid.fill(0);

  for (let i = 0; i < room.splashes.length; i++) {
    const sp = room.splashes[i];
    if (inBounds(sp.x, sp.y, gw, gh)) danger[sp.y * gw + sp.x] = 2;
  }

  // Queue blasts from bombs + chained explosive barrels once per tick!
  const blastQueue = [];
  let visitedBarrels = null;
  for (let i = 0; i < room.bombs.length; i++) {
    const b = room.bombs[i];
    const cx = Math.round(b.x - 0.5);
    const cy = Math.round(b.y - 0.5);
    if (inBounds(cx, cy, gw, gh)) {
      bombIdx[cy * gw + cx] = i;
      if (danger[cy * gw + cx] < 1) danger[cy * gw + cx] = 1;
      blastQueue.push(cx, cy, b.power, b.diagBlast ? 1 : 0);
    }
  }

  for (let qi = 0; qi < blastQueue.length; qi += 4) {
    const cx = blastQueue[qi];
    const cy = blastQueue[qi + 1];
    const power = blastQueue[qi + 2];
    const isDiag = blastQueue[qi + 3] === 1;
    const dirs = isDiag ? ALL_8_DIRS : DIRS;
    for (let di = 0; di < dirs.length; di++) {
      const d = dirs[di];
      for (let step = 1; step <= power; step++) {
        const tx = cx + d.dx * step;
        const ty = cy + d.dy * step;
        if (!inBounds(tx, ty, gw, gh)) break;
        const idx = ty * gw + tx;
        const t = room.grid[idx];
        if (t === TILE.MAGIC_WALL) {
          // Splashes pass straight through Magic Crystal Walls!
          continue;
        }
        if (t === TILE.EXPLOSIVE) {
          if (danger[idx] < 1) danger[idx] = 1;
          if (!visitedBarrels) visitedBarrels = new Set();
          if (!visitedBarrels.has(idx)) {
            visitedBarrels.add(idx);
            blastQueue.push(tx, ty, 3, 0);
          }
          break;
        }
        if (isSolidTile(t)) break;
        if (danger[idx] < 1) danger[idx] = 1;
      }
    }
  }

  // Mark active Horntail flame lanes & Voldemort Avada cross telegraphs as danger so Bots dodge smartly
  if (room.boss && room.boss.alive && room.boss.telegraphData) {
    const td = room.boss.telegraphData;
    if (td.lanes) {
      for (let li = 0; li < td.lanes.length; li++) {
        const tiles = td.lanes[li].tiles;
        if (!tiles) continue;
        for (let ti = 0; ti < tiles.length; ti++) {
          const tx = tiles[ti].x;
          const ty = tiles[ti].y;
          if (inBounds(tx, ty, gw, gh) && danger[ty * gw + tx] < 1) danger[ty * gw + tx] = 1;
        }
      }
    }
    if (td.avadaCross) {
      const ac = td.avadaCross;
      if (inBounds(ac.x, ac.y, gw, gh) && danger[ac.y * gw + ac.x] < 1) danger[ac.y * gw + ac.x] = 1;
      for (let di = 0; di < 4; di++) {
        const d = DIRS[di];
        for (let step = 1; step <= ac.range; step++) {
          const tx = ac.x + d.dx * step;
          const ty = ac.y + d.dy * step;
          if (!inBounds(tx, ty, gw, gh)) break;
          const idx = ty * gw + tx;
          const t = room.grid[idx];
          if (t === TILE.MAGIC_WALL) continue;
          if (isSolidTile(t)) break;
          if (danger[idx] < 1) danger[idx] = 1;
        }
      }
    }
  }

  for (let i = 0; i < room.fallingBlocks.length; i++) {
    const fb = room.fallingBlocks[i];
    if (inBounds(fb.x, fb.y, gw, gh)) danger[fb.y * gw + fb.x] = 2;
  }

  for (let i = 0; i < room.items.length; i++) {
    const it = room.items[i];
    const ix = Math.floor(it.x);
    const iy = Math.floor(it.y);
    if (inBounds(ix, iy, gw, gh)) itemGrid[iy * gw + ix] = 1;
  }

  for (let i = 0; i < room.players.length; i++) {
    const p = room.players[i];
    if (p.status === 'trapped') {
      const tx = Math.floor(p.x);
      const ty = Math.floor(p.y);
      if (inBounds(tx, ty, gw, gh)) trappedGrid[ty * gw + tx] = 1;
    }
  }

  return danger;
}

function bfsFindTarget(room, p, danger, predicate, allowDangerStart = false, maxDist = 14) {
  const gw = room.gridW;
  const gh = room.gridH;
  const scratch = room._scratch;
  const sx = Math.floor(p.x);
  const sy = Math.floor(p.y);
  if (!inBounds(sx, sy, gw, gh)) return null;

  scratch.bfsStamp += 1;
  if (scratch.bfsStamp >= 0xfffffff0) {
    scratch.bfsVisited.fill(0);
    scratch.bfsStamp = 1;
  }
  const stamp = scratch.bfsStamp;
  const visited = scratch.bfsVisited;
  const qx = scratch.bfsQx;
  const qy = scratch.bfsQy;
  const qDir = scratch.bfsFirstDir;
  const qDist = scratch.bfsDist;

  let head = 0;
  let tail = 0;
  qx[tail] = sx;
  qy[tail] = sy;
  qDir[tail] = -1;
  qDist[tail] = 0;
  tail++;
  visited[sy * gw + sx] = stamp;

  while (head < tail) {
    const cx = qx[head];
    const cy = qy[head];
    const fDir = qDir[head];
    const dist = qDist[head];
    head++;

    if (dist > 0 && predicate(cx, cy)) {
      return { x: cx, y: cy, firstDir: fDir >= 0 ? DIRS[fDir].name : null, dist };
    }
    if (dist >= maxDist) continue;

    for (let di = 0; di < 4; di++) {
      const d = DIRS[di];
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (!inBounds(nx, ny, gw, gh)) continue;
      const k = ny * gw + nx;
      if (visited[k] === stamp) continue;
      if (isTileBlockedForPlayer(room, p, nx, ny)) continue;
      if (danger[k] === 2) continue; // Never walk straight into active splash!
      if (!allowDangerStart && danger[k] === 1) continue;
      visited[k] = stamp;
      qx[tail] = nx;
      qy[tail] = ny;
      qDir[tail] = fDir >= 0 ? fDir : di;
      qDist[tail] = dist + 1;
      tail++;
    }
  }
  return null;
}

function hasSafeEscapeAfterPlacing(room, p, danger) {
  const gw = room.gridW;
  const gh = room.gridH;
  const scratch = room._scratch;
  const bx = Math.floor(p.x);
  const by = Math.floor(p.y);
  if (!inBounds(bx, by, gw, gh)) return false;

  // Temporarily overlay hypothetical bomb + chained EXPLOSIVE barrel danger in-place (zero allocation!)
  let dirtyCount = 0;
  const mark = (idx) => {
    if (danger[idx] < 1 && dirtyCount < scratch.simDirtyIdx.length) {
      scratch.simDirtyIdx[dirtyCount] = idx;
      scratch.simDirtyVal[dirtyCount] = danger[idx];
      dirtyCount++;
      danger[idx] = 1;
    }
  };

  scratch.simBarrelStamp += 1;
  if (scratch.simBarrelStamp >= 0xfffffff0) {
    scratch.simBarrelVisited.fill(0);
    scratch.simBarrelStamp = 1;
  }
  const bStamp = scratch.simBarrelStamp;
  const bVisited = scratch.simBarrelVisited;
  const sqx = scratch.simQx;
  const sqy = scratch.simQy;
  const sqp = scratch.simQp;
  let qHead = 0;
  let qTail = 0;
  const maxQ = scratch.size;

  sqx[qTail] = bx;
  sqy[qTail] = by;
  sqp[qTail] = p.power;
  qTail++;
  mark(by * gw + bx);

  while (qHead < qTail) {
    const cx = sqx[qHead];
    const cy = sqy[qHead];
    const power = sqp[qHead];
    qHead++;
    for (let di = 0; di < 4; di++) {
      const d = DIRS[di];
      for (let step = 1; step <= power; step++) {
        const tx = cx + d.dx * step;
        const ty = cy + d.dy * step;
        if (!inBounds(tx, ty, gw, gh)) break;
        const idx = ty * gw + tx;
        const t = room.grid[idx];
        if (t === TILE.MAGIC_WALL) continue;
        if (t === TILE.EXPLOSIVE) {
          mark(idx);
          if (bVisited[idx] !== bStamp && qTail < maxQ) {
            bVisited[idx] = bStamp;
            sqx[qTail] = tx;
            sqy[qTail] = ty;
            sqp[qTail] = 3;
            qTail++;
          }
          break;
        }
        if (isSolidTile(t)) break;
        mark(idx);
      }
    }
  }

  const esc = bfsFindTarget(room, p, danger, (x, y) => danger[y * gw + x] === 0, true, 6);

  // Restore danger array cleanly
  for (let i = dirtyCount - 1; i >= 0; i--) {
    danger[scratch.simDirtyIdx[i]] = scratch.simDirtyVal[i];
  }

  return Boolean(esc && esc.dist <= 6);
}

function findBotDartShot(room, p, danger) {
  if (p.darts <= 0 || p.dartCooldown > 0) return null;
  const gw = room.gridW;
  const gh = room.gridH;
  const px = Math.floor(p.x);
  const py = Math.floor(p.y);
  if (!inBounds(px, py, gw, gh) || bombAtTile(room, px, py)) return null;

  const maxRange = room.isMega ? 16 : 14;
  let bestDir = null;
  let bestIsAlly = false;
  let bestDist = Infinity;

  for (let i = 0; i < room.players.length; i++) {
    const o = room.players[i];
    if (o.id === p.id || o.status !== 'trapped') continue;

    const isAlly = o.team === p.team;
    if (bestIsAlly && !isAlly) continue;

    let aimDir = null;
    let dirDx = 0;
    let dirDy = 0;
    let dist = 0;
    if (Math.abs(o.y - p.y) <= 0.50 && Math.abs(o.x - p.x) > 0.75) {
      dirDx = o.x > p.x ? 1 : -1;
      aimDir = dirDx > 0 ? 'right' : 'left';
      dist = Math.abs(o.x - p.x);
    } else if (Math.abs(o.x - p.x) <= 0.50 && Math.abs(o.y - p.y) > 0.75) {
      dirDy = o.y > p.y ? 1 : -1;
      aimDir = dirDy > 0 ? 'down' : 'up';
      dist = Math.abs(o.y - p.y);
    } else {
      continue;
    }

    if (dist > maxRange) continue;
    if (bestDir && isAlly === bestIsAlly && dist >= bestDist) continue;

    // Avoid firing a duplicate dart if we already have one flying along this ray toward the target
    let alreadyInFlight = false;
    for (let di = 0; di < room.darts.length; di++) {
      const d = room.darts[di];
      if (d.ownerId !== p.id || d.dx !== dirDx || d.dy !== dirDy) continue;
      if (dirDx !== 0 && Math.abs(d.y - o.y) <= 0.55 && (o.x - d.x) * dirDx > 0) {
        alreadyInFlight = true;
        break;
      }
      if (dirDy !== 0 && Math.abs(d.x - o.x) <= 0.55 && (o.y - d.y) * dirDy > 0) {
        alreadyInFlight = true;
        break;
      }
    }
    if (alreadyInFlight) continue;

    // If turning to face aimDir would nudge across tile edge into active splash, skip this tick
    if (p.dir !== aimDir) {
      const ntx = Math.floor(p.x + dirDx * 0.16);
      const nty = Math.floor(p.y + dirDy * 0.16);
      if ((ntx !== px || nty !== py) && inBounds(ntx, nty, gw, gh) && danger[nty * gw + ntx] === 2) {
        continue;
      }
    }

    // Verify unobstructed straight line-of-sight (pierces MAGIC_WALL; blocked by other solid tiles, BUMPER, or bombs)
    const targetTx = Math.floor(o.x);
    const targetTy = Math.floor(o.y);
    let clear = true;
    if (dirDx !== 0) {
      for (let tx = px + dirDx; dirDx > 0 ? tx <= targetTx : tx >= targetTx; tx += dirDx) {
        const t = tileAt(room.grid, tx, py, gw, gh);
        if ((t !== TILE.MAGIC_WALL && isSolidTile(t)) || bombAtTile(room, tx, py)) {
          clear = false;
          break;
        }
      }
    } else {
      for (let ty = py + dirDy; dirDy > 0 ? ty <= targetTy : ty >= targetTy; ty += dirDy) {
        const t = tileAt(room.grid, px, ty, gw, gh);
        if ((t !== TILE.MAGIC_WALL && isSolidTile(t)) || bombAtTile(room, px, ty)) {
          clear = false;
          break;
        }
      }
    }
    if (!clear) continue;

    bestDir = aimDir;
    bestIsAlly = isAlly;
    bestDist = dist;
  }

  return bestDir;
}

function computeBotInput(room, p, danger) {
  const inp = makeEmptyInput();
  if (p.status === 'dead') return inp;

  const gw = room.gridW;
  const gh = room.gridH;
  const scratch = room._scratch;
  const maxBfsDist = room.isMega ? 9 : 14;

  // Use Needle automatically if trapped!
  if (p.status === 'trapped') {
    if (p.needles > 0 && p.trapTimer < 4.2) inp.needle = true;
    // Crawl slowly toward nearest living ally!
    let bestAlly = null;
    let bestD = Infinity;
    for (let i = 0; i < room.players.length; i++) {
      const o = room.players[i];
      if (o.id !== p.id && o.team === p.team && o.status === 'alive') {
        const d = Math.abs(o.x - p.x) + Math.abs(o.y - p.y);
        if (d < bestD) { bestD = d; bestAlly = o; }
      }
    }
    if (bestAlly) {
      if (bestAlly.x < p.x - 0.3) inp.left = true;
      else if (bestAlly.x > p.x + 0.3) inp.right = true;
      if (bestAlly.y < p.y - 0.3) inp.up = true;
      else if (bestAlly.y > p.y + 0.3) inp.down = true;
    }
    return inp;
  }

  const px = Math.floor(p.x);
  const py = Math.floor(p.y);
  const curIdx = py * gw + px;
  const inDanger = inBounds(px, py, gw, gh) && danger[curIdx] > 0;

  // Smart Remote Detonation [X]: detonate own remote bomb if bot is safe and an enemy or boss sits in its blast cross!
  if (p.stunTimer <= 0 && !inDanger) {
    for (let bi = 0; bi < room.bombs.length; bi++) {
      const b = room.bombs[bi];
      if (b.ownerId !== p.id || !b.remote) continue;
      const bx = Math.floor(b.x);
      const by = Math.floor(b.y);
      let targetInBlast = false;
      if (room.boss && room.boss.alive) {
        const distBoss = Math.hypot(room.boss.x - b.x, room.boss.y - b.y);
        if (distBoss <= b.power + room.boss.radius) targetInBlast = true;
      }
      if (!targetInBlast) {
        for (let oi = 0; oi < room.players.length; oi++) {
          const o = room.players[oi];
          if (o.id === p.id || o.team === p.team || o.status !== 'alive') continue;
          const ox = Math.floor(o.x);
          const oy = Math.floor(o.y);
          if ((ox === bx && Math.abs(oy - by) <= b.power) || (oy === by && Math.abs(ox - bx) <= b.power)) {
            targetInBlast = true;
            break;
          }
        }
      }
      if (targetInBlast) {
        inp.remote = true;
        break;
      }
    }
  }

  // Priority 1: Escape danger zone immediately! (Use defensive Ultimates smartly if boxed in or surrounded!)
  if (inDanger) {
    if (p.ultCd <= 0 && p.stunTimer <= 0) {
      if (p.ultId === 'patronus') {
        inp.ultimate = true;
      } else if (p.ultId === 'protego' && p.shieldCharges < 2) {
        inp.ultimate = true;
      }
    }
    const safe = bfsFindTarget(room, p, danger, (x, y) => danger[y * gw + x] === 0, true, 8);
    if (safe && safe.firstDir) {
      inp[safe.firstDir] = true;
    } else if (p.ultCd <= 0 && p.stunTimer <= 0 && p.ultId === 'apparate') {
      inp.ultimate = true;
    }
    return inp;
  }

  // Smart chill cleanse / proactive shield Ultimate when safe
  if (p.ultCd <= 0 && p.stunTimer <= 0) {
    if (p.ultId === 'patronus' && p.chillTimer > 0.5) {
      inp.ultimate = true;
      return inp;
    }
    if (p.ultId === 'protego' && p.shieldCharges === 0 && room.matchTime > 4) {
      inp.ultimate = true;
      return inp;
    }
  }

  // Priority 1.5: Fire Magic Dart [Q] along clear line-of-sight (pierces MAGIC_WALL!) — rescue trapped ally first, else pop trapped enemy!
  if (p.darts > 0 && p.dartCooldown <= 0) {
    const dartDir = findBotDartShot(room, p, danger);
    if (dartDir) {
      if (p.dir !== dartDir) inp[dartDir] = true;
      inp.dart = true;
      return inp;
    }
  }

  // Priority 2: Rescue trapped ally or Pop nearby trapped enemy!
  let nearestTrapped = null;
  let nearestTrappedDist = room.isMega ? 11 : 16;
  for (let i = 0; i < room.players.length; i++) {
    const o = room.players[i];
    if (o.id === p.id || o.status !== 'trapped') continue;
    const md = Math.abs(o.x - p.x) + Math.abs(o.y - p.y);
    if (md < nearestTrappedDist) {
      nearestTrappedDist = md;
      nearestTrapped = o;
    }
  }
  if (nearestTrapped) {
    const tx = Math.floor(nearestTrapped.x);
    const ty = Math.floor(nearestTrapped.y);
    if (px === tx && py === ty) {
      const dx = nearestTrapped.x - p.x;
      const dy = nearestTrapped.y - p.y;
      if (Math.abs(dx) > 0.04) inp[dx > 0 ? 'right' : 'left'] = true;
      if (Math.abs(dy) > 0.04) inp[dy > 0 ? 'down' : 'up'] = true;
      if (inp.left || inp.right || inp.up || inp.down) return inp;
    }
    const targetExact = inBounds(tx, ty, gw, gh) && danger[ty * gw + tx] === 0 && !isTileBlockedForPlayer(room, p, tx, ty);
    const step = bfsFindTarget(
      room,
      p,
      danger,
      targetExact ? (x, y) => x === tx && y === ty : (x, y) => Math.abs(x - tx) + Math.abs(y - ty) <= 1,
      false,
      maxBfsDist
    );
    if (step && step.firstDir) {
      inp[step.firstDir] = true;
      return inp;
    }
  }

  // Priority 3: Grab safe nearby item (O(1) itemGrid lookup, including dist === 0 off-center pickup!)
  if (room.items.length > 0) {
    const itemGrid = scratch.itemGrid;
    if (inBounds(px, py, gw, gh) && itemGrid[curIdx] === 1) {
      const dx = (px + 0.5) - p.x;
      const dy = (py + 0.5) - p.y;
      if (Math.abs(dx) > 0.04) inp[dx > 0 ? 'right' : 'left'] = true;
      if (Math.abs(dy) > 0.04) inp[dy > 0 ? 'down' : 'up'] = true;
      if (inp.left || inp.right || inp.up || inp.down) return inp;
    }
    const itemStep = bfsFindTarget(room, p, danger, (x, y) => itemGrid[y * gw + x] === 1, false, 6);
    if (itemStep && itemStep.firstDir) {
      inp[itemStep.firstDir] = true;
      return inp;
    }
  }

  // Priority 4: Attack adjacent destructible block / enemy / Boss if we have a safe escape!
  let activeCount = 0;
  for (let i = 0; i < room.bombs.length; i++) {
    if (room.bombs[i].ownerId === p.id) activeCount++;
  }
  let hasAdjacentTarget = false;
  for (let di = 0; di < 4; di++) {
    const d = DIRS[di];
    const t = tileAt(room.grid, px + d.dx, py + d.dy, gw, gh);
    if (isDestructibleTile(t)) {
      hasAdjacentTarget = true;
      break;
    }
  }
  const strikeRange = Math.min(4.2, p.power + 0.5);
  let nearestEnemy = null;
  let nearestEnemyDist = Infinity;
  for (let i = 0; i < room.players.length; i++) {
    const o = room.players[i];
    if (o.id !== p.id && o.team !== p.team && o.status === 'alive') {
      const dist = Math.hypot(o.x - p.x, o.y - p.y);
      if (dist < nearestEnemyDist) {
        nearestEnemyDist = dist;
        nearestEnemy = o;
      }
      if (dist <= strikeRange) hasAdjacentTarget = true;
    }
  }
  if (room.boss && room.boss.alive && Math.hypot(room.boss.x - p.x, room.boss.y - p.y) <= Math.min(4.5, p.power + 1.2)) {
    hasAdjacentTarget = true;
  }

  if (hasAdjacentTarget && activeCount < p.maxBombs && hasSafeEscapeAfterPlacing(room, p, danger)) {
    if (p.ultCd <= 0 && p.stunTimer <= 0 && p.ultId === 'fiendfyre' && (nearestEnemyDist <= strikeRange + 1.5 || (room.boss && room.boss.alive))) {
      inp.ultimate = true;
      return inp;
    }
    inp.bomb = true;
    return inp;
  }

  // Offensive Leviosa throw [R] when an enemy or boss lines up ~3-5 tiles away
  if (p.ultCd <= 0 && p.stunTimer <= 0 && p.ultId === 'leviosa') {
    const aimTarget = (room.boss && room.boss.alive) ? room.boss : nearestEnemy;
    if (aimTarget) {
      const adx = aimTarget.x - p.x;
      const ady = aimTarget.y - p.y;
      if (Math.abs(ady) < 0.9 && Math.abs(adx) >= 2.6 && Math.abs(adx) <= 5.2) {
        const wantDir = adx > 0 ? 'right' : 'left';
        if (p.dir !== wantDir) inp[wantDir] = true;
        inp.ultimate = true;
        return inp;
      }
      if (Math.abs(adx) < 0.9 && Math.abs(ady) >= 2.6 && Math.abs(ady) <= 5.2) {
        const wantDir = ady > 0 ? 'down' : 'up';
        if (p.dir !== wantDir) inp[wantDir] = true;
        inp.ultimate = true;
        return inp;
      }
    }
  }

  // Already safe & positioned next to a target while waiting for active bomb(s) / nearby blast to clear: hold position cleanly (no 60Hz jitter!)
  if (hasAdjacentTarget) {
    let adjacentDanger = activeCount > 0 || activeCount >= p.maxBombs;
    if (!adjacentDanger) {
      for (let di = 0; di < 4; di++) {
        const nx = px + DIRS[di].dx;
        const ny = py + DIRS[di].dy;
        if (inBounds(nx, ny, gw, gh) && danger[ny * gw + nx] > 0) {
          adjacentDanger = true;
          break;
        }
      }
    }
    if (adjacentDanger) return inp;
  }

  // Priority 5: Move toward nearest destructible block, Boss, or nearby enemy!
  const boss = room.boss && room.boss.alive ? room.boss : null;
  const grid = room.grid;
  const hunt = bfsFindTarget(room, p, danger, (x, y) => {
    if (x > 0 && isDestructibleTile(grid[y * gw + x - 1])) return true;
    if (x + 1 < gw && isDestructibleTile(grid[y * gw + x + 1])) return true;
    if (y > 0 && isDestructibleTile(grid[(y - 1) * gw + x])) return true;
    if (y + 1 < gh && isDestructibleTile(grid[(y + 1) * gw + x])) return true;
    if (boss && Math.abs(boss.x - (x + 0.5)) + Math.abs(boss.y - (y + 0.5)) < 4.0) return true;
    if (nearestEnemy && Math.abs(nearestEnemy.x - (x + 0.5)) + Math.abs(nearestEnemy.y - (y + 0.5)) < 2.6) return true;
    return false;
  }, false, maxBfsDist);

  if (hunt && hunt.firstDir) {
    inp[hunt.firstDir] = true;
    return inp;
  }

  // Priority 6 (Mega Arena long-range convergence): steer safely toward nearest enemy or arena center!
  const centerX = gw * 0.5;
  const centerY = gh * 0.5;
  const pullToCenter = room.timeLeft <= room.suddenStart && room.mode !== 'boss'
    && Math.hypot(p.x - centerX, p.y - centerY) > 3.5;
  const goalX = pullToCenter
    ? centerX
    : (nearestEnemy ? nearestEnemy.x : (boss ? boss.x : centerX));
  const goalY = pullToCenter
    ? centerY
    : (nearestEnemy ? nearestEnemy.y : (boss ? boss.y : centerY));

  let bestDir = null;
  let bestScore = Math.abs((px + 0.5) - goalX) + Math.abs((py + 0.5) - goalY);
  for (let di = 0; di < 4; di++) {
    const d = DIRS[di];
    const nx = px + d.dx;
    const ny = py + d.dy;
    if (!inBounds(nx, ny, gw, gh)) continue;
    if (isTileBlockedForPlayer(room, p, nx, ny)) continue;
    if (danger[ny * gw + nx] > 0) continue;
    const score = Math.abs((nx + 0.5) - goalX) + Math.abs((ny + 0.5) - goalY);
    if (score < bestScore) {
      bestScore = score;
      bestDir = d.name;
    }
  }
  if (bestDir) inp[bestDir] = true;
  return inp;
}

function getBotInputWithCadence(room, p, danger, dt) {
  // Classic 4P arenas run full AI every tick; 20P Mega arenas stagger safe cruise decisions for < 0.6ms/tick!
  if (!room.isMega) {
    return computeBotInput(room, p, danger);
  }
  const px = Math.floor(p.x);
  const py = Math.floor(p.y);
  const tileIdx = inBounds(px, py, room.gridW, room.gridH) ? py * room.gridW + px : -1;
  const inDanger = tileIdx >= 0 && danger[tileIdx] > 0;
  const onItemTile = tileIdx >= 0 && room._scratch && room._scratch.itemGrid[tileIdx] === 1;
  p.aiTimer -= dt;

  const mustRecompute =
    p.status === 'trapped' ||
    inDanger ||
    onItemTile ||
    !p.aiCachedInput ||
    tileIdx !== p.aiLastTile ||
    p.aiTimer <= 0;

  if (mustRecompute) {
    const fresh = computeBotInput(room, p, danger);
    p.aiLastTile = tileIdx;
    p.aiTimer = (inDanger || fresh.bomb || fresh.dart || fresh.ultimate || fresh.remote || fresh.throwBomb)
      ? 0.05
      : (0.10 + (p.slot % 4) * 0.02);
    p.aiCachedInput = {
      up: fresh.up,
      down: fresh.down,
      left: fresh.left,
      right: fresh.right,
      bomb: false,
      needle: false,
      dart: false,
      ultimate: false,
      remote: false,
      throwBomb: false
    };
    return fresh;
  }

  return p.aiCachedInput;
}

function updateThrownBombs(room, dt) {
  if (!room.thrownBombs || !room.thrownBombs.length) return;
  const gw = room.gridW;
  const gh = room.gridH;
  for (let i = room.thrownBombs.length - 1; i >= 0; i--) {
    const tb = room.thrownBombs[i];
    tb.t += dt;
    if (tb.t < tb.duration) continue;
    room.thrownBombs.splice(i, 1);

    let lx = clamp(Math.floor(tb.toX), 0, gw - 1);
    let ly = clamp(Math.floor(tb.toY), 0, gh - 1);

    const isOpenForBomb = (tx, ty) =>
      inBounds(tx, ty, gw, gh) &&
      !isSolidTile(tileAt(room.grid, tx, ty, gw, gh)) &&
      !hasLivingTotemAt(room, tx, ty) &&
      !bombAtTile(room, tx, ty);

    // Bounce forward up to 4 times if landing tile is blocked by wall or another bomb
    if (!isOpenForBomb(lx, ly)) {
      let bounces = 0;
      let cx = lx;
      let cy = ly;
      while (bounces < 4) {
        const nx = cx + tb.dirDx;
        const ny = cy + tb.dirDy;
        if (!inBounds(nx, ny, gw, gh)) break;
        cx = nx;
        cy = ny;
        bounces++;
        if (isOpenForBomb(cx, cy)) {
          lx = cx;
          ly = cy;
          break;
        }
      }
      // Fallback: nearest open tile within radius 4 so bomb NEVER embeds inside a solid wall
      if (!isOpenForBomb(lx, ly)) {
        let found = false;
        for (let r = 1; r <= 4 && !found; r++) {
          for (let dy = -r; dy <= r && !found; dy++) {
            for (let dx = -r; dx <= r && !found; dx++) {
              if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
              const tx = lx + dx;
              const ty = ly + dy;
              if (isOpenForBomb(tx, ty)) {
                lx = tx;
                ly = ty;
                found = true;
              }
            }
          }
        }
        if (!found) {
          // Extreme fallback (completely packed Sudden Death): detonate immediately
          propagateBlast(room, lx, ly, tb.power, {
            ownerId: tb.ownerId,
            balloonId: normalizeBalloonId(tb.balloonId),
            team: tb.team,
            isBoss: tb.isBossBomb,
            diagBlast: tb.diagBlast,
            owner: room.players.find((q) => q.id === tb.ownerId) || null
          }, new Set());
          continue;
        }
      }
    }

    const landX = lx + 0.5;
    const landY = ly + 0.5;

    // Stun any enemy hit on the head at landing tile!
    for (let pi = 0; pi < room.players.length; pi++) {
      const other = room.players[pi];
      if (other.status !== 'alive' || other.id === tb.throwerId || other.team === tb.throwerTeam || other.invulnTimer > 0) continue;
      if (Math.hypot(other.x - landX, other.y - landY) < 0.85) {
        other.stunTimer = Math.max(other.stunTimer, STUN_DURATION);
        pushEvent(room, { kind: 'stun', id: other.id, x: other.x, y: other.y });
      }
    }
    // In Adventure mode, thrown bombs also stun monsters on direct landing!
    if (room.adventure && room.adventure.monsters) {
      for (let mi = 0; mi < room.adventure.monsters.length; mi++) {
        const m = room.adventure.monsters[mi];
        if (!m.alive) continue;
        if (Math.hypot(m.x - landX, m.y - landY) < 0.95) {
          m.stunTimer = Math.max(m.stunTimer, 1.35);
          pushEvent(room, { kind: 'stun', id: m.id, x: m.x, y: m.y });
        }
      }
    }

    // Land as a normal bomb with passIds for all overlapping players (ZERO stuck players!)
    room.bombs.push({
      id: tb.id,
      ownerId: tb.ownerId,
      ownerCharId: tb.ownerCharId,
      balloonId: normalizeBalloonId(tb.balloonId),
      team: tb.team,
      x: landX,
      y: landY,
      vx: 0,
      vy: 0,
      bounces: 0,
      power: tb.power,
      fuse: tb.fuse,
      age: 0,
      remote: tb.remote,
      diagBlast: tb.diagBlast,
      passIds: grantOverlapPassIds(room, landX, landY),
      isBossBomb: tb.isBossBomb
    });
  }
}

function spawnBossBomb(room, b, tx, ty, power, diagBlast = false, fuse = 2.3) {
  const gw = room.gridW;
  const gh = room.gridH;
  if (!inBounds(tx, ty, gw, gh) || isSolidTile(tileAt(room.grid, tx, ty, gw, gh)) || bombAtTile(room, tx, ty)) {
    return false;
  }
  room.bombs.push({
    id: room.nextId++,
    ownerId: b.id,
    ownerCharId: null,
    team: 99,
    x: tx + 0.5,
    y: ty + 0.5,
    vx: 0,
    vy: 0,
    bounces: 0,
    power,
    fuse,
    age: 0,
    remote: false,
    diagBlast,
    passIds: grantOverlapPassIds(room, tx + 0.5, ty + 0.5),
    isBossBomb: true
  });
  return true;
}

function pickBossBlinkDest(room, b, preferOpposite = false) {
  const gw = room.gridW;
  const gh = room.gridH;
  const minX = 2;
  const maxX = Math.max(2, gw - 3);
  const minY = 2;
  const maxY = Math.max(2, gh - 3);
  const living = room.players.filter((p) => p.status !== 'dead');

  // Anchor candidates across 4 quadrants + center
  const anchors = [
    { x: Math.min(maxX, Math.max(minX, Math.floor(gw * 0.25))), y: Math.min(maxY, Math.max(minY, Math.floor(gh * 0.25))) },
    { x: Math.min(maxX, Math.max(minX, Math.floor(gw * 0.75))), y: Math.min(maxY, Math.max(minY, Math.floor(gh * 0.25))) },
    { x: Math.min(maxX, Math.max(minX, Math.floor(gw * 0.25))), y: Math.min(maxY, Math.max(minY, Math.floor(gh * 0.75))) },
    { x: Math.min(maxX, Math.max(minX, Math.floor(gw * 0.75))), y: Math.min(maxY, Math.max(minY, Math.floor(gh * 0.75))) },
    { x: Math.floor(gw * 0.5), y: Math.floor(gh * 0.5) }
  ];

  let best = null;
  let bestScore = -Infinity;
  for (const cand of anchors) {
    // Search small 3x3 around anchor for a non-solid tile
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = clamp(cand.x + dx, minX, maxX);
        const ty = clamp(cand.y + dy, minY, maxY);
        if (isSolidTile(tileAt(room.grid, tx, ty, gw, gh))) continue;
        const distFromBoss = Math.hypot((tx + 0.5) - b.x, (ty + 0.5) - b.y);
        if (distFromBoss < 2.2) continue;
        let minPlayerDist = Infinity;
        for (let i = 0; i < living.length; i++) {
          const pd = Math.hypot((tx + 0.5) - living[i].x, (ty + 0.5) - living[i].y);
          if (pd < minPlayerDist) minPlayerDist = pd;
        }
        if (minPlayerDist < 1.8) continue;
        const score = preferOpposite
          ? distFromBoss + room.rng() * 0.8
          : (distFromBoss * 0.5 + Math.min(minPlayerDist, 6) * 0.6 + room.rng() * 2.5);
        if (score > bestScore) {
          bestScore = score;
          best = { x: tx, y: ty };
        }
      }
    }
  }
  if (best) return best;
  // Fallback: current tile
  return { x: clamp(Math.floor(b.x), minX, maxX), y: clamp(Math.floor(b.y), minY, maxY) };
}

function buildHorntailFlameLanes(room, b) {
  const gw = room.gridW;
  const gh = room.gridH;
  const bx = clamp(Math.floor(b.x), 1, gw - 2);
  const by = clamp(Math.floor(b.y), 1, gh - 2);
  const maxLen = b.phase === 2 ? 9 : 6;

  const traceAxis = (axis) => {
    const tiles = [{ x: bx, y: by }];
    const rayDirs = axis === 'h' ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
    for (const [dx, dy] of rayDirs) {
      for (let step = 1; step <= maxLen; step++) {
        const tx = bx + dx * step;
        const ty = by + dy * step;
        if (!inBounds(tx, ty, gw, gh)) break;
        const t = tileAt(room.grid, tx, ty, gw, gh);
        if (t === TILE.SOLID || t === TILE.SUDDEN || t === TILE.BUMPER) break;
        tiles.push({ x: tx, y: ty });
        if (t !== TILE.MAGIC_WALL && isSolidTile(t)) break;
      }
    }
    return { axis, x: bx, y: by, length: maxLen, tiles };
  };

  if (b.phase === 2) {
    return [traceAxis('h'), traceAxis('v')];
  }
  // Phase 1: aim horizontally or vertically toward nearest living player
  const living = room.players.filter((p) => p.status === 'alive');
  let axis = (b.attackCount % 2 === 0) ? 'h' : 'v';
  if (living.length) {
    let nearest = living[0];
    let bestD = Infinity;
    for (const p of living) {
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < bestD) { bestD = d; nearest = p; }
    }
    axis = Math.abs(nearest.x - b.x) >= Math.abs(nearest.y - b.y) ? 'h' : 'v';
  }
  return [traceAxis(axis)];
}

function fireHorntailFlameLanes(room, b, lanes) {
  const gw = room.gridW;
  const gh = room.gridH;
  const visitedBarrels = new Set();
  const chainBarrels = [];
  const chainBombs = [];
  const meta = { ownerId: b.id, team: 99, isBoss: true, diagBlast: false, owner: null };

  for (const lane of lanes) {
    const tiles = lane.tiles || [];
    for (let i = 0; i < tiles.length; i++) {
      const { x: tx, y: ty } = tiles[i];
      if (!inBounds(tx, ty, gw, gh)) continue;
      const idx = ty * gw + tx;
      const t = room.grid[idx];
      if (t === TILE.SOLID || t === TILE.SUDDEN || t === TILE.BUMPER) continue;
      if (t === TILE.EXPLOSIVE) {
        room.grid[idx] = TILE.EMPTY;
        pushEvent(room, { kind: 'barrel_boom', type: 'barrel_boom', x: tx + 0.5, y: ty + 0.5, tx, ty });
        if (!visitedBarrels.has(idx)) {
          visitedBarrels.add(idx);
          chainBarrels.push({ x: tx, y: ty });
        }
        continue;
      }
      if (t === TILE.SOFT || t === TILE.SOFT_ALT || t === TILE.BUSH) {
        room.grid[idx] = TILE.EMPTY;
        pushEvent(room, { kind: 'block_break', x: tx + 0.5, y: ty + 0.5, tx, ty, tile: t });
      } else if (t === TILE.REINFORCED) {
        const wallHitTick = room._scratch ? room._scratch.wallHitTick : null;
        room.grid[idx] = TILE.REINFORCED_CRACKED;
        if (wallHitTick) wallHitTick[idx] = room.tickCount;
        pushEvent(room, { kind: 'wall_crack', type: 'wall_crack', x: tx + 0.5, y: ty + 0.5, tx, ty });
        continue;
      } else if (t === TILE.REINFORCED_CRACKED) {
        const wallHitTick = room._scratch ? room._scratch.wallHitTick : null;
        if (wallHitTick && wallHitTick[idx] === room.tickCount) continue;
        room.grid[idx] = TILE.EMPTY;
        pushEvent(room, { kind: 'block_break', type: 'break_block', x: tx + 0.5, y: ty + 0.5, tx, ty, tile: TILE.REINFORCED_CRACKED });
        dropItemAt(room, tx, ty);
      } else if (t === TILE.ICE_WALL) {
        room.grid[idx] = TILE.ICE_FLOOR;
        pushEvent(room, { kind: 'ice_melt', type: 'ice_melt', x: tx + 0.5, y: ty + 0.5, tx, ty, tile: t });
      }
      room.splashes.push({
        x: tx,
        y: ty,
        kind: i === 0 ? 'center' : (lane.axis === 'h' ? 'h' : 'v'),
        timer: SPLASH_DURATION,
        ownerId: b.id,
        team: 99,
        isBoss: true
      });
      const hitBomb = bombAtTile(room, tx, ty);
      if (hitBomb && !chainBombs.includes(hitBomb)) chainBombs.push(hitBomb);
    }
  }

  for (const barrel of chainBarrels) {
    pushEvent(room, { kind: 'explode', x: barrel.x + 0.5, y: barrel.y + 0.5, power: 3, isBoss: true, isBarrel: true });
    propagateBlast(room, barrel.x, barrel.y, 3, meta, visitedBarrels);
  }
  for (const cb of chainBombs) {
    if (room.bombs.includes(cb)) detonateBomb(room, cb, visitedBarrels);
  }

  // Drop 1-2 Weasley Explosive Barrels on safe open EMPTY tiles (NEVER overlapping players or bombs!)
  const barrelTarget = b.phase === 2 ? 2 : 1;
  const offsets = [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, 2], [-2, 2], [2, -2]];
  let placed = 0;
  for (const [ox, oy] of offsets) {
    if (placed >= barrelTarget) break;
    const tx = Math.floor(b.x) + ox;
    const ty = Math.floor(b.y) + oy;
    if (tx <= 1 || tx >= gw - 2 || ty <= 1 || ty >= gh - 2) continue;
    if (room.grid[ty * gw + tx] !== TILE.EMPTY) continue;
    if (bombAtTile(room, tx, ty)) continue;
    if (room.adventure?.totems?.some((tm) => tm.alive && tm.x === tx && tm.y === ty)) continue;
    if (Math.hypot((tx + 0.5) - b.x, (ty + 0.5) - b.y) < b.radius + 0.6) continue;
    const playerNear = room.players.some(
      (p) => p.status !== 'dead' && Math.hypot(p.x - (tx + 0.5), p.y - (ty + 0.5)) < 1.25
    );
    if (playerNear) continue;
    room.grid[ty * gw + tx] = TILE.EXPLOSIVE;
    placed++;
  }
}

function applyDementorFrostMist(room, b, maxIceTiles, bombCount) {
  const gw = room.gridW;
  const gh = room.gridH;
  const bx = Math.floor(b.x);
  const by = Math.floor(b.y);
  const iceOffsets = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1], [-2, 0], [2, 0], [0, -2], [0, 2]];
  let iced = 0;
  for (const [ox, oy] of iceOffsets) {
    if (iced >= maxIceTiles) break;
    const tx = bx + ox;
    const ty = by + oy;
    if (tx <= 0 || tx >= gw - 1 || ty <= 0 || ty >= gh - 1) continue;
    if (room.grid[ty * gw + tx] === TILE.EMPTY) {
      room.grid[ty * gw + tx] = TILE.ICE_FLOOR;
      iced++;
    }
  }
  for (let i = 0; i < room.players.length; i++) {
    const p = room.players[i];
    if (p.status !== 'alive') continue;
    if (Math.hypot(p.x - b.x, p.y - b.y) <= 3.2) {
      p.chillTimer = Math.max(p.chillTimer, 2.4);
    }
  }
  const bombOffsets = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1]];
  let dropped = 0;
  for (const [ox, oy] of bombOffsets) {
    if (dropped >= bombCount) break;
    if (spawnBossBomb(room, b, bx + ox, by + oy, b.enraged ? 4 : 3, false, 2.3)) {
      dropped++;
    }
  }
}

function updateBoss(room, dt) {
  const b = room.boss;
  if (!b || !b.alive) return;
  const gw = room.gridW;
  const gh = room.gridH;
  if (b.hitCooldown > 0) b.hitCooldown = Math.max(0, b.hitCooldown - dt);
  if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);

  // Trigger Phase 2 transition once when HP drops <= 50% (consistent integer threshold for odd/even HP!)
  const phase2Hp = Math.floor(b.maxHp * 0.5);
  if (b.phase === 1 && b.hp > 0 && b.hp <= phase2Hp) {
    b.phase = 2;
    b.enraged = true;
    pushEvent(room, { kind: 'boss_phase2', bossId: b.bossId, name: b.name, x: b.x, y: b.y });
  } else {
    b.enraged = b.phase === 2 || (b.hp > 0 && b.hp <= phase2Hp);
  }

  // Handle active special telegraph countdown (Dementor blink, Horntail flame lanes, Voldemort Avada cross)
  if (b.telegraphData) {
    b.telegraphData.timer -= dt;
    if (b.telegraphData.timer <= 0) {
      const td = b.telegraphData;
      b.telegraphData = null;
      b.attackCount = (b.attackCount || 0) + 1;

      if (td.kind === 'dementor_blink') {
        b.x = td.teleportTo.x;
        b.y = td.teleportTo.y;
        applyDementorFrostMist(room, b, 6, 2);
        pushEvent(room, { kind: 'boss_attack', bossId: 'dementor', attack: 'frost_blink', x: b.x, y: b.y });
      } else if (td.kind === 'horntail_flame') {
        fireHorntailFlameLanes(room, b, td.lanes || []);
        b.attackTimer = b.enraged ? 2.1 : 2.9;
        pushEvent(room, { kind: 'boss_attack', bossId: 'horntail', attack: 'flame_breath', x: b.x, y: b.y });
      } else if (td.kind === 'voldemort_avada') {
        b.x = td.teleportTo.x;
        b.y = td.teleportTo.y;
        const ac = td.avadaCross;
        propagateBlast(room, ac.x, ac.y, ac.range, {
          ownerId: b.id,
          team: 99,
          isBoss: true,
          diagBlast: false,
          owner: null
        }, new Set());
        const darkOffsets = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1]];
        const count = b.phase === 2 ? 3 : 2;
        let dropped = 0;
        for (const [ox, oy] of darkOffsets) {
          if (dropped >= count) break;
          if (spawnBossBomb(room, b, ac.x + ox, ac.y + oy, b.phase === 2 ? 4 : 3, b.phase === 2, 2.4)) {
            dropped++;
          }
        }
        b.attackTimer = b.enraged ? 2.1 : 2.8;
        pushEvent(room, { kind: 'boss_attack', bossId: 'voldemort', attack: 'avada_kedavra', x: b.x, y: b.y, phase: b.phase });
      }
    }
  }

  // Move Boss smoothly inside central arena (pauses briefly while channeling a special telegraph)
  if (!b.telegraphData) {
    b.moveTimer -= dt;
    if (b.moveTimer <= 0) {
      b.moveTimer = b.enraged ? 0.85 : 1.3;
      const living = room.players.filter((p) => p.status === 'alive');
      if (living.length) {
        const target = living[Math.floor(room.rng() * living.length)];
        const dx = target.x - b.x;
        const dy = target.y - b.y;
        b.moveDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      }
    }
    const dObj = DIRS.find((d) => d.name === b.moveDir) || DIRS[0];
    const baseSpd = b.bossId === 'dementor' ? 1.85 : (b.bossId === 'voldemort' ? 1.75 : (b.bossId === 'horntail' ? 1.6 : 1.65));
    const spd = b.enraged ? baseSpd * 1.5 : baseSpd;
    const nx = clamp(b.x + dObj.dx * spd * dt, 2.3, gw - 2.3);
    const ny = clamp(b.y + dObj.dy * spd * dt, 2.3, gh - 2.3);
    const aheadTx = Math.floor(nx + dObj.dx * 0.9);
    const aheadTy = Math.floor(ny + dObj.dy * 0.9);
    const aheadTile = tileAt(room.grid, aheadTx, aheadTy, gw, gh);
    if (b.bossId === 'basilisk' && (aheadTile === TILE.SOFT || aheadTile === TILE.SOFT_ALT) && inBounds(aheadTx, aheadTy, gw, gh)) {
      room.grid[aheadTy * gw + aheadTx] = TILE.EMPTY;
      pushEvent(room, { kind: 'block_break', x: aheadTx + 0.5, y: aheadTy + 0.5, tx: aheadTx, ty: aheadTy, tile: aheadTile });
      b.x = nx;
      b.y = ny;
    } else if (!isSolidTile(aheadTile)) {
      b.x = nx;
      b.y = ny;
    } else {
      b.moveTimer = 0;
    }
  }

  // Boss-specific attacks
  if (!b.telegraphData) {
    b.attackTimer -= dt;
    if (b.bossId === 'basilisk') {
      if (b.attackTimer <= 0) {
        b.attackTimer = b.enraged ? 1.85 : 2.75;
        const count = b.enraged ? 4 : 3;
        const offsets = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1]];
        let dropped = 0;
        for (const [ox, oy] of offsets) {
          if (dropped >= count) break;
          if (spawnBossBomb(room, b, Math.floor(b.x) + ox, Math.floor(b.y) + oy, b.enraged ? 4 : 3, false, 2.3)) {
            dropped++;
          }
        }
        pushEvent(room, { kind: 'boss_attack', bossId: 'basilisk', x: b.x, y: b.y });
      }
    } else if (b.bossId === 'dementor') {
      if (b.phase === 2) {
        b.specialTimer -= dt;
        if (b.specialTimer <= 0) {
          b.specialTimer = 5.2;
          const dest = pickBossBlinkDest(room, b, true);
          b.telegraphData = {
            kind: 'dementor_blink',
            timer: 0.65,
            teleportTo: { x: dest.x + 0.5, y: dest.y + 0.5 }
          };
        }
      }
      if (!b.telegraphData && b.attackTimer <= 0) {
        b.attackTimer = b.enraged ? 1.95 : 2.65;
        applyDementorFrostMist(room, b, b.phase === 2 ? 6 : 4, b.phase === 2 ? 3 : 2);
        pushEvent(room, { kind: 'boss_attack', bossId: 'dementor', attack: 'frost_mist', x: b.x, y: b.y });
      }
    } else if (b.bossId === 'horntail') {
      if (b.attackTimer <= 0) {
        const lanes = buildHorntailFlameLanes(room, b);
        b.telegraphData = {
          kind: 'horntail_flame',
          timer: 0.7,
          lanes
        };
      }
    } else if (b.bossId === 'voldemort') {
      if (b.attackTimer <= 0) {
        const dest = pickBossBlinkDest(room, b, false);
        b.telegraphData = {
          kind: 'voldemort_avada',
          timer: 0.7,
          teleportTo: { x: dest.x + 0.5, y: dest.y + 0.5 },
          avadaCross: { x: dest.x, y: dest.y, range: b.phase === 2 ? 6 : 4 }
        };
      }
    }
  }

  // Boss takes damage from player splashes!
  if (b.hitCooldown <= 0) {
    for (const sp of room.splashes) {
      if (sp.isBoss) continue;
      if (Math.hypot((sp.x + 0.5) - b.x, (sp.y + 0.5) - b.y) <= b.radius + 0.35) {
        b.hp = Math.max(0, b.hp - 1);
        b.hitCooldown = 0.78;
        b.hitFlash = 0.4;
        if (sp.ownerId) {
          const attacker = room.players.find((q) => q.id === sp.ownerId);
          if (attacker) attacker.bossDamage += 1;
        }
        pushEvent(room, { kind: 'boss_hit', ownerId: sp.ownerId || null, x: b.x, y: b.y, hp: b.hp, maxHp: b.maxHp, bossId: b.bossId });
        if (b.hp <= 0) {
          b.alive = false;
          b.telegraphData = null;
          pushEvent(room, { kind: 'boss_defeated', x: b.x, y: b.y, bossId: b.bossId, name: b.name });
        } else if (b.phase === 1 && b.hp <= phase2Hp) {
          b.phase = 2;
          b.enraged = true;
          pushEvent(room, { kind: 'boss_phase2', bossId: b.bossId, name: b.name, x: b.x, y: b.y });
        }
        break;
      }
    }
  }

  // Touching Boss traps players!
  if (b.alive) {
    for (const p of room.players) {
      if (p.status !== 'alive') continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) < b.radius + 0.15) {
        applySplashHitToPlayer(room, p, room.mode === 'adventure' ? 'contact' : { isBoss: true });
      }
    }
  }
}

// =========================================================================
// SINGLE PLAYER ADVENTURE ENGINE (777 STAGES · 6 MONSTERS · 5 OBJECTIVES)
// =========================================================================

function syncAdventureObjective(room) {
  const adv = room.adventure;
  if (!adv) return;
  const type = adv.objectiveType;

  if (type === 'clear') {
    const alive = adv.monsters.filter((m) => m.alive).length;
    const total = Math.max(1, adv.monsters.length);
    const done = total - alive;
    adv.objectiveProgress = done;
    adv.objectiveTarget = total;
    adv.objectiveText = adv.portal.open
      ? '🌀 VÀO CỔNG KHÓA CẢNG!'
      : `⚔️ Diệt Quái: ${done} / ${total}`;
  } else if (type === 'relics') {
    const collected = adv.relics.filter((r) => r.collected).length;
    const total = Math.max(1, adv.relics.length);
    adv.objectiveProgress = collected;
    adv.objectiveTarget = total;
    adv.objectiveText = adv.portal.open
      ? '🌀 VÀO CỔNG KHÓA CẢNG!'
      : `✨ Cổ Vật: ${collected} / ${total}`;
  } else if (type === 'totems') {
    const broken = adv.totems.filter((t) => !t.alive).length;
    const total = Math.max(1, adv.totems.length);
    adv.objectiveProgress = broken;
    adv.objectiveTarget = total;
    adv.objectiveText = adv.portal.open
      ? '🌀 VÀO CỔNG KHÓA CẢNG!'
      : `🗿 Phá Trụ Hắc Ám: ${broken} / ${total}`;
  } else if (type === 'survive') {
    const alive = adv.monsters.filter((m) => m.alive).length;
    const remainingWaves = adv.waves.queue.length;
    const completedWaves = adv.waves.total - remainingWaves - (alive > 0 ? 1 : 0);
    adv.objectiveProgress = Math.max(0, completedWaves);
    adv.objectiveTarget = adv.waves.total;
    adv.objectiveText = adv.portal.open
      ? '🌀 VÀO CỔNG KHÓA CẢNG!'
      : `🛡️ Đợt ${adv.waves.current}/${adv.waves.total} · Còn ${alive} quái`;
  } else if (type === 'boss') {
    const b = room.boss;
    const maxHp = b ? b.maxHp : adv.objectiveTarget;
    const dealt = b ? (b.maxHp - Math.max(0, b.hp)) : maxHp;
    adv.objectiveProgress = dealt;
    adv.objectiveTarget = maxHp;
    adv.objectiveText = b && b.alive
      ? `${b.emoji || '👑'} Hạ ${b.name} (${b.hp}/${b.maxHp})`
      : '🏆 ĐÃ HẠ ĐẠI TRÙM!';
  }
}

function completeAdventureStage(room) {
  const adv = room.adventure;
  if (!adv || adv.completed) return;
  adv.completed = true;

  const timeRatio = adv.timeLimit > 0 ? (room.timeLeft / adv.timeLimit) : 0;
  let stars = 1;
  const maxDamageFor3 = adv.isBossStage ? 1 : 0;
  if (adv.damageTaken <= maxDamageFor3 && timeRatio >= 0.35) {
    stars = 3;
  } else if (adv.damageTaken <= 1 || timeRatio >= 0.15) {
    stars = 2;
  }
  adv.starsEarned = stars;

  const timeBonus = Math.round(room.timeLeft * 12);
  const perfectBonus = adv.damageTaken === 0 ? 500 : 0;
  const bossBonus = adv.isBossStage ? (adv.isMilestoneBoss ? 1500 : 800) : 0;
  const totalBonus = timeBonus + perfectBonus + bossBonus;
  adv.stageScore += totalBonus;
  adv.score += totalBonus;

  room.status = 'finished';
  room.winnerTeam = 0;
  room.winnerText = adv.stage === 777
    ? '👑 HUYỀN THOẠI HOGWARTS! CHINH PHỤC TẦNG 777!'
    : `🏆 VƯỢT TẦNG #${adv.stage} THÀNH CÔNG! (${'★'.repeat(stars)}${'☆'.repeat(3 - stars)})`;

  pushEvent(room, {
    kind: 'stage_clear',
    stage: adv.stage,
    stars,
    score: adv.score,
    stageScore: adv.stageScore
  });
  pushEvent(room, { kind: 'match_end', winnerText: room.winnerText });
}

function damageAdventureMonster(room, m, dmg = 1, player = null) {
  const adv = room.adventure;
  if (!adv || !m.alive || m.hitCooldown > 0) return false;
  m.hp = Math.max(0, m.hp - dmg);
  m.hitCooldown = 0.45;
  m.hitFlash = 0.35;

  if (m.hp <= 0) {
    m.alive = false;
    adv.monstersKilled += 1;
    adv.combo = Math.min(20, adv.combo + 1);
    adv.comboTimer = 4.5;
    const pts = Math.round(m.score * (1 + (adv.combo - 1) * 0.15));
    adv.stageScore += pts;
    adv.score += pts;
    if (player) {
      player.kills += 1;
      player.ultCd = Math.max(0, player.ultCd - 1.5);
    }
    pushEvent(room, {
      kind: 'monster_ko',
      id: m.id,
      monsterKind: m.kind,
      name: m.name,
      x: m.x,
      y: m.y,
      score: pts,
      combo: adv.combo
    });
    // Helpful solo drop on monster defeat (30% powerup, or rare Heart if injured!)
    const tx = clamp(Math.floor(m.x), 0, room.gridW - 1);
    const ty = clamp(Math.floor(m.y), 0, room.gridH - 1);
    if (!isSolidTile(tileAt(room.grid, tx, ty, room.gridW, room.gridH)) && !room.items.some((it) => Math.floor(it.x) === tx && Math.floor(it.y) === ty)) {
      if (adv.lives < adv.maxLives && room.rng() < 0.14) {
        room.items.push({ id: room.nextId++, kind: 'heart', x: tx + 0.5, y: ty + 0.5, grace: SPLASH_DURATION + 0.25 });
      } else if (room.rng() < (adv.mutator === 'treasure_rush' ? 0.48 : 0.28)) {
        dropItemAt(room, tx, ty);
      }
    }
  } else {
    pushEvent(room, { kind: 'monster_hit', id: m.id, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp });
  }
  return true;
}

function damageAdventureTotem(room, tm, dmg = 1, player = null) {
  const adv = room.adventure;
  if (!adv || !tm.alive || tm.hitCooldown > 0) return false;
  tm.hp = Math.max(0, tm.hp - dmg);
  tm.hitCooldown = 0.48;
  tm.hitFlash = 0.35;

  if (tm.hp <= 0) {
    tm.alive = false;
    adv.stageScore += 320;
    adv.score += 320;
    if (player) player.ultCd = Math.max(0, player.ultCd - 2.0);
    pushEvent(room, { kind: 'totem_break', id: tm.id, x: tm.x + 0.5, y: tm.y + 0.5 });
    dropItemAt(room, tm.x, tm.y);
  } else {
    pushEvent(room, { kind: 'wall_crack', x: tm.x + 0.5, y: tm.y + 0.5, tx: tm.x, ty: tm.y });
  }
  return true;
}

function canMonsterEnterTile(room, m, tx, ty) {
  const gw = room.gridW;
  const gh = room.gridH;
  if (!inBounds(tx, ty, gw, gh)) return false;
  const t = tileAt(room.grid, tx, ty, gw, gh);
  if (m.phaseSoft) {
    // Ghosts phase through SOFT crates & BUSHES, blocked only by solid/reinforced/crystal/bumper/explosive walls!
    if (
      t === TILE.SOLID ||
      t === TILE.SUDDEN ||
      t === TILE.REINFORCED ||
      t === TILE.REINFORCED_CRACKED ||
      t === TILE.ICE_WALL ||
      t === TILE.MAGIC_WALL ||
      t === TILE.BUMPER
    ) {
      return false;
    }
  } else if (isSolidTile(t)) {
    return false;
  }
  if (room.adventure && room.adventure.totems) {
    for (let i = 0; i < room.adventure.totems.length; i++) {
      const tm = room.adventure.totems[i];
      if (tm.alive && tm.x === tx && tm.y === ty) return false;
    }
  }
  if (!m.phaseSoft) {
    const b = bombAtTile(room, tx, ty);
    if (b && Math.hypot(b.x - m.x, b.y - m.y) > 0.65) return false;
  }
  return true;
}

function monsterPickDirection(room, m, player, danger) {
  const gw = room.gridW;
  const gh = room.gridH;
  const mx = Math.floor(m.x);
  const my = Math.floor(m.y);
  const valid = [];
  for (let i = 0; i < 4; i++) {
    const d = DIRS[i];
    const nx = mx + d.dx;
    const ny = my + d.dy;
    if (!canMonsterEnterTile(room, m, nx, ny)) continue;
    const cellDanger = danger ? danger[ny * gw + nx] : 0;
    valid.push({ name: d.name, dx: d.dx, dy: d.dy, nx, ny, danger: cellDanger });
  }
  if (!valid.length) return m.dir;

  // Smart danger avoidance for deatheater & boggart
  let candidates = valid;
  if (m.kind === 'deatheater' || m.kind === 'boggart') {
    const safe = valid.filter((c) => c.danger === 0);
    if (safe.length) candidates = safe;
  } else {
    const noActiveSplash = valid.filter((c) => c.danger < 2);
    if (noActiveSplash.length) candidates = noActiveSplash;
  }

  // Bludger charges straight until blocked, then bounces 180 or 90 degrees!
  if (m.kind === 'bludger') {
    const straight = candidates.find((c) => c.name === m.dir);
    if (straight) return straight.name;
    const opp = m.dir === 'left' ? 'right' : m.dir === 'right' ? 'left' : m.dir === 'up' ? 'down' : 'up';
    const rev = candidates.find((c) => c.name === opp);
    if (rev && room.rng() < 0.65) return rev.name;
    return candidates[Math.floor(room.rng() * candidates.length)].name;
  }

  // Spider, Ghost, Deatheater & Boggart actively chase player within aggro range!
  if (player && player.status !== 'dead') {
    const distToPlayer = Math.hypot(player.x - m.x, player.y - m.y);
    const aggroRange = m.kind === 'spider' ? 6.5 : (m.kind === 'deatheater' ? 7.0 : (m.kind === 'ghost' ? 5.5 : (m.kind === 'boggart' ? 5.0 : 0)));
    if (aggroRange > 0 && distToPlayer <= aggroRange) {
      candidates.sort((a, b) => {
        const da = Math.abs((a.nx + 0.5) - player.x) + Math.abs((a.ny + 0.5) - player.y);
        const db = Math.abs((b.nx + 0.5) - player.x) + Math.abs((b.ny + 0.5) - player.y);
        return da - db;
      });
      if (room.rng() < 0.82) return candidates[0].name;
    }
  }

  // Pixie / Patrol: prefer continuing or turning at intersections instead of immediately backtracking
  const opp = m.dir === 'left' ? 'right' : m.dir === 'right' ? 'left' : m.dir === 'up' ? 'down' : 'up';
  const nonBack = candidates.filter((c) => c.name !== opp);
  const pickFrom = nonBack.length ? nonBack : candidates;
  return pickFrom[Math.floor(room.rng() * pickFrom.length)].name;
}

function updateAdventure(room, dt, danger) {
  const adv = room.adventure;
  if (!adv || adv.completed) return;
  const gw = room.gridW;
  const gh = room.gridH;
  const player = room.players[0] || null;

  if (adv.comboTimer > 0) {
    adv.comboTimer = Math.max(0, adv.comboTimer - dt);
    if (adv.comboTimer === 0) adv.combo = 0;
  }

  // 1. Update Adventure Monsters
  for (let i = 0; i < adv.monsters.length; i++) {
    const m = adv.monsters[i];
    if (!m.alive) continue;
    if (m.hitCooldown > 0) m.hitCooldown = Math.max(0, m.hitCooldown - dt);
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
    if (m.stunTimer > 0) {
      m.stunTimer = Math.max(0, m.stunTimer - dt);
    } else {
      m.aiTimer -= dt;
      const mx = Math.floor(m.x);
      const my = Math.floor(m.y);
      const nearCenter = Math.abs(m.x - (mx + 0.5)) < 0.12 && Math.abs(m.y - (my + 0.5)) < 0.12;
      const curDir = DIRS.find((d) => d.name === m.dir) || DIRS[0];
      const nextBlocked = !canMonsterEnterTile(room, m, mx + curDir.dx, my + curDir.dy);

      if (nextBlocked || (nearCenter && m.aiTimer <= 0)) {
        m.dir = monsterPickDirection(room, m, player, danger);
        m.aiTimer = m.kind === 'bludger' ? 0.65 : (0.35 + room.rng() * 0.45);
      }

      const dObj = DIRS.find((d) => d.name === m.dir) || DIRS[0];
      const step = m.speed * dt;
      const nx = clamp(m.x + dObj.dx * step, 0.4, gw - 0.4);
      const ny = clamp(m.y + dObj.dy * step, 0.4, gh - 0.4);
      const targetTx = Math.floor(nx + dObj.dx * 0.32);
      const targetTy = Math.floor(ny + dObj.dy * 0.32);

      if (canMonsterEnterTile(room, m, targetTx, targetTy)) {
        // Gently align off-axis to tile center so monsters glide cleanly down corridors!
        if (dObj.dx !== 0) {
          m.x = nx;
          const cy = Math.floor(m.y) + 0.5;
          m.y += Math.sign(cy - m.y) * Math.min(Math.abs(cy - m.y), step * 1.1);
        } else {
          m.y = ny;
          const cx = Math.floor(m.x) + 0.5;
          m.x += Math.sign(cx - m.x) * Math.min(Math.abs(cx - m.x), step * 1.1);
        }
        m.walkPhase += step * 3.2;
      } else {
        m.dir = monsterPickDirection(room, m, player, danger);
        m.aiTimer = 0.2;
      }

      // Special Monster Actions (Death Eater places dark bombs; Boggart chills nearby or summons a Pixie!)
      if (m.kind === 'deatheater') {
        m.actionTimer -= dt;
        if (m.actionTimer <= 0 && player && player.status === 'alive') {
          m.actionTimer = 4.2 + room.rng() * 1.6;
          const distP = Math.hypot(player.x - m.x, player.y - m.y);
          const btx = Math.floor(m.x);
          const bty = Math.floor(m.y);
          const curTileDanger = danger ? danger[bty * gw + btx] : 0;
          if (distP <= 4.5 && curTileDanger === 0 && !bombAtTile(room, btx, bty) && !isSolidTile(tileAt(room.grid, btx, bty, gw, gh))) {
            // Ensure monster has at least 1 safe adjacent escape tile before dropping
            let hasEscape = false;
            for (let di = 0; di < 4; di++) {
              const ex = btx + DIRS[di].dx;
              const ey = bty + DIRS[di].dy;
              if (canMonsterEnterTile(room, m, ex, ey) && (!danger || danger[ey * gw + ex] === 0)) {
                hasEscape = true;
                break;
              }
            }
            if (hasEscape) {
              room.bombs.push({
                id: room.nextId++,
                ownerId: `monster_${m.id}`,
                ownerCharId: null,
                team: 99,
                x: btx + 0.5,
                y: bty + 0.5,
                vx: 0,
                vy: 0,
                bounces: 0,
                power: Math.min(3, 1 + Math.floor(adv.actId / 3)),
                fuse: 2.5,
                age: 0,
                remote: false,
                diagBlast: false,
                passIds: grantOverlapPassIds(room, btx + 0.5, bty + 0.5),
                isBossBomb: true
              });
              pushEvent(room, { kind: 'place_bomb', x: btx + 0.5, y: bty + 0.5, id: `monster_${m.id}` });
            }
          }
        }
      } else if (m.kind === 'boggart') {
        m.actionTimer -= dt;
        if (m.actionTimer <= 0 && player && player.status === 'alive') {
          m.actionTimer = 5.5 + room.rng() * 1.5;
          if (Math.hypot(player.x - m.x, player.y - m.y) <= 3.0) {
            player.chillTimer = Math.max(player.chillTimer, 1.8);
          } else if (adv.stage >= 150 && adv.monsters.filter((x) => x.alive).length < 9) {
            const btx = Math.floor(m.x);
            const bty = Math.floor(m.y);
            for (let di = 0; di < 4; di++) {
              const sx = btx + DIRS[di].dx;
              const sy = bty + DIRS[di].dy;
              if (
                inBounds(sx, sy, gw, gh) &&
                !isSolidTile(tileAt(room.grid, sx, sy, gw, gh)) &&
                !(adv.totems && adv.totems.some((tm) => tm.alive && tm.x === sx && tm.y === sy)) &&
                (!player || Math.hypot(player.x - (sx + 0.5), player.y - (sy + 0.5)) >= 2.2)
              ) {
                adv.monsters.push(createAdventureMonster(room, { kind: 'pixie', x: sx, y: sy, hp: 1, speed: 2.5 }));
                break;
              }
            }
          }
        }
      }
    }

    // Monster takes damage from player splashes (NOT boss/monster splashes)
    if (m.hitCooldown <= 0) {
      for (let si = 0; si < room.splashes.length; si++) {
        const sp = room.splashes[si];
        if (sp.isBoss) continue;
        if (Math.hypot((sp.x + 0.5) - m.x, (sp.y + 0.5) - m.y) <= m.radius + 0.42) {
          damageAdventureMonster(room, m, 1, player);
          break;
        }
      }
    }

    // Monster touches solo player -> Heart damage (blocked by Shield/Mount/Invuln)
    if (m.alive && player && player.status === 'alive') {
      if (Math.hypot(player.x - m.x, player.y - m.y) < m.radius + PLAYER_RADIUS) {
        applySplashHitToPlayer(room, player, 'contact');
      }
    }
  }

  // 2. Update Dark Spawner Totems
  const aliveMonsterCount = () => adv.monsters.filter((m) => m.alive).length;
  for (let i = 0; i < adv.totems.length; i++) {
    const tm = adv.totems[i];
    if (!tm.alive) continue;
    if (tm.hitCooldown > 0) tm.hitCooldown = Math.max(0, tm.hitCooldown - dt);
    if (tm.hitFlash > 0) tm.hitFlash = Math.max(0, tm.hitFlash - dt);

    if (tm.hitCooldown <= 0) {
      for (let si = 0; si < room.splashes.length; si++) {
        const sp = room.splashes[si];
        if (sp.isBoss) continue;
        if (sp.x === tm.x && sp.y === tm.y) {
          damageAdventureTotem(room, tm, 1, player);
          break;
        }
      }
    }
    if (!tm.alive) continue;

    tm.spawnTimer -= dt;
    if (tm.spawnTimer <= 0) {
      tm.spawnTimer = tm.spawnInterval;
      if (aliveMonsterCount() < 10) {
        for (let di = 0; di < 4; di++) {
          const sx = tm.x + DIRS[di].dx;
          const sy = tm.y + DIRS[di].dy;
          if (
            inBounds(sx, sy, gw, gh) &&
            !isSolidTile(tileAt(room.grid, sx, sy, gw, gh)) &&
            !(adv.totems && adv.totems.some((t2) => t2.alive && t2.x === sx && t2.y === sy)) &&
            (!player || Math.hypot(player.x - (sx + 0.5), player.y - (sy + 0.5)) >= 2.2)
          ) {
            const spawnKind = room.rng() < 0.6 ? 'pixie' : 'spider';
            adv.monsters.push(createAdventureMonster(room, { kind: spawnKind, x: sx, y: sy, hp: 1, speed: 2.4 }));
            pushEvent(room, { kind: 'wave_spawn', x: sx + 0.5, y: sy + 0.5 });
            break;
          }
        }
      }
    }
  }

  // 3. Update Golden Relics (auto-reveal if covering tile is gone; collect on touch!)
  for (let i = 0; i < adv.relics.length; i++) {
    const rel = adv.relics[i];
    if (rel.collected) continue;
    if (!rel.revealed && !isSolidTile(tileAt(room.grid, rel.x, rel.y, gw, gh))) {
      rel.revealed = true;
      pushEvent(room, { kind: 'relic_reveal', x: rel.x + 0.5, y: rel.y + 0.5 });
    }
    if (rel.revealed && player && player.status === 'alive') {
      if (Math.hypot(player.x - (rel.x + 0.5), player.y - (rel.y + 0.5)) < 0.64) {
        rel.collected = true;
        adv.stageScore += 250;
        adv.score += 250;
        pushEvent(room, { kind: 'relic_pickup', x: rel.x + 0.5, y: rel.y + 0.5 });
      }
    }
  }

  // 4. Update Survival Waves
  if (adv.objectiveType === 'survive' && aliveMonsterCount() === 0 && adv.waves.queue.length > 0) {
    if (adv.waves.nextWaveTimer <= 0) {
      adv.waves.nextWaveTimer = 1.4;
    } else {
      adv.waves.nextWaveTimer -= dt;
      if (adv.waves.nextWaveTimer <= 0) {
        const nextWaveSpecs = adv.waves.queue.shift();
        adv.waves.current += 1;
        for (const spec of nextWaveSpecs) {
          // Pick an open tile at distance >= 4.5 from player; fallback picks the FARTHEST open tile from player!
          let sx = -1;
          let sy = -1;
          for (let tries = 0; tries < 40; tries++) {
            const cx = Math.floor(room.rng() * gw);
            const cy = Math.floor(room.rng() * gh);
            if (isSolidTile(tileAt(room.grid, cx, cy, gw, gh))) continue;
            if (adv.totems && adv.totems.some((t2) => t2.alive && t2.x === cx && t2.y === cy)) continue;
            if (player && Math.hypot(player.x - (cx + 0.5), player.y - (cy + 0.5)) < 4.5) continue;
            sx = cx;
            sy = cy;
            break;
          }
          if (sx < 0) {
            let bestDist = -1;
            for (let cy = 0; cy < gh; cy++) {
              for (let cx = 0; cx < gw; cx++) {
                if (isSolidTile(tileAt(room.grid, cx, cy, gw, gh))) continue;
                if (adv.totems && adv.totems.some((t2) => t2.alive && t2.x === cx && t2.y === cy)) continue;
                const d = player ? Math.hypot(player.x - (cx + 0.5), player.y - (cy + 0.5)) : 10;
                if (d > bestDist) {
                  bestDist = d;
                  sx = cx;
                  sy = cy;
                }
              }
            }
            if (sx < 0) { sx = gw - 1; sy = gh - 1; }
          }
          adv.monsters.push(createAdventureMonster(room, { ...spec, x: sx, y: sy }));
        }
        pushEvent(room, { kind: 'wave_spawn', wave: adv.waves.current, total: adv.waves.total });
      }
    }
  }

  // 5. Sync Objective & Open Portkey Portal / Complete Stage!
  syncAdventureObjective(room);
  const objectiveDone = adv.objectiveType === 'boss'
    ? Boolean(room.boss && !room.boss.alive)
    : (adv.objectiveProgress >= adv.objectiveTarget);

  if (objectiveDone) {
    if (adv.objectiveType === 'boss') {
      completeAdventureStage(room);
      return;
    }
    if (!adv.portal.open) {
      adv.portal.open = true;
      syncAdventureObjective(room);
      pushEvent(room, { kind: 'portal_open', x: adv.portal.x + 0.5, y: adv.portal.y + 0.5 });
    }
    if (player && player.status === 'alive') {
      if (Math.hypot(player.x - (adv.portal.x + 0.5), player.y - (adv.portal.y + 0.5)) < 0.68) {
        completeAdventureStage(room);
      }
    }
  }
}

function updateSuddenDeath(room, dt) {
  const suddenStart = room.suddenStart ?? SUDDEN_START;
  if (room.timeLeft > suddenStart || room.mode === 'boss' || room.mode === 'adventure') return;
  const gw = room.gridW;
  const gh = room.gridH;
  const spiral = room.suddenSpiral || SUDDEN_DEATH_SPIRAL;
  const dropsPerWave = room.isMega ? 3 : 1;
  const interval = room.isMega ? 0.24 : 0.52;

  room.suddenTimer -= dt;
  if (room.suddenTimer <= 0 && room.suddenIdx < spiral.length) {
    room.suddenTimer = interval;
    let queued = 0;
    while (queued < dropsPerWave && room.suddenIdx < spiral.length) {
      const spot = spiral[room.suddenIdx++];
      const curTile = tileAt(room.grid, spot.x, spot.y, gw, gh);
      if (curTile !== TILE.SOLID && curTile !== TILE.SUDDEN) {
        room.fallingBlocks.push({ x: spot.x, y: spot.y, timer: 0.85 });
        queued++;
      } else if (!room.isMega) {
        // Preserve classic 1-slot-per-tick cadence on 15x13 maps
        break;
      }
    }
  }

  for (let i = room.fallingBlocks.length - 1; i >= 0; i--) {
    const fb = room.fallingBlocks[i];
    fb.timer -= dt;
    if (fb.timer <= 0) {
      room.fallingBlocks.splice(i, 1);
      room.grid[fb.y * gw + fb.x] = TILE.SUDDEN;
      // Crush bombs, items & players on this tile!
      room.bombs = room.bombs.filter((b) => !(Math.floor(b.x) === fb.x && Math.floor(b.y) === fb.y));
      room.items = room.items.filter((it) => !(Math.floor(it.x) === fb.x && Math.floor(it.y) === fb.y));
      for (const p of room.players) {
        if (p.status === 'dead') continue;
        const px = Math.floor(p.x);
        const py = Math.floor(p.y);
        if (px === fb.x && py === fb.y) {
          recordPlayerKO(room, p, null);
          continue;
        }
        if (playerClipsTile(p, fb.x, fb.y)) {
          const r = PLAYER_RADIUS;
          const eps = 0.002;
          const safeX = px > fb.x ? fb.x + 1 + r + eps : (px < fb.x ? fb.x - r - eps : p.x);
          const safeY = py > fb.y ? fb.y + 1 + r + eps : (py < fb.y ? fb.y - r - eps : p.y);
          const candidates = [];
          if (px !== fb.x && py !== fb.y) {
            if (Math.abs(safeX - p.x) <= Math.abs(safeY - p.y)) {
              candidates.push([safeX, p.y], [p.x, safeY]);
            } else {
              candidates.push([p.x, safeY], [safeX, p.y]);
            }
            candidates.push([safeX, safeY], [safeX, py + 0.5], [px + 0.5, safeY], [px + 0.5, py + 0.5]);
          } else if (px !== fb.x) {
            candidates.push([safeX, p.y], [safeX, py + 0.5], [px + 0.5, py + 0.5]);
          } else {
            candidates.push([p.x, safeY], [px + 0.5, safeY], [px + 0.5, py + 0.5]);
          }
          let pushed = false;
          for (let ci = 0; ci < candidates.length; ci++) {
            const cx = candidates[ci][0];
            const cy = candidates[ci][1];
            if (canStandAt(room, p, cx, cy)) {
              p.x = cx;
              p.y = cy;
              pushed = true;
              break;
            }
          }
          if (!pushed) {
            recordPlayerKO(room, p, null);
          }
        }
      }
      pushEvent(room, { kind: 'block_drop', x: fb.x + 0.5, y: fb.y + 0.5 });
    }
  }
}

function checkWinCondition(room) {
  const active = room.players.filter((p) => p.status !== 'dead');

  if (room.mode === 'adventure') {
    const adv = room.adventure;
    if (!adv || adv.completed) return;
    if (active.length === 0 || adv.lives <= 0 || room.timeLeft <= 0) {
      room.status = 'finished';
      room.winnerTeam = 99;
      room.winnerText = room.timeLeft <= 0
        ? `⏰ HẾT GIỜ TẦNG #${adv.stage} — THỬ LẠI NHÉ!`
        : `💔 HẾT TIM TẠI TẦNG #${adv.stage} — THỬ LẠI NHÉ!`;
      pushEvent(room, { kind: 'match_end', winnerText: room.winnerText });
    }
    return;
  }

  if (room.mode === 'boss') {
    const bossTitle = (room.boss?.name || 'Tử Xà Basilisk').toUpperCase();
    if (room.boss && !room.boss.alive) {
      room.status = 'finished';
      room.winnerTeam = 0;
      room.winnerText = `🏆 CHIẾN THẮNG! ĐÃ HẠ GỤC TRÙM ${bossTitle}!`;
      for (const lp of room.lobbyPlayers) {
        const mp = room.players.find((q) => q.id === lp.id);
        if (mp && mp.team === 0) lp.wins = (lp.wins || 0) + 1;
      }
      pushEvent(room, { kind: 'match_end', winnerText: room.winnerText });
      return;
    }
    if (active.length === 0 || room.timeLeft <= 0) {
      room.status = 'finished';
      room.winnerTeam = 99;
      room.winnerText = `💀 TRÙM ${bossTitle} CHIẾN THẮNG — THỬ LẠI NHÉ!`;
      pushEvent(room, { kind: 'match_end', winnerText: room.winnerText });
      return;
    }
    return;
  }

  const livingTeams = new Set(active.map((p) => p.team));
  if (livingTeams.size <= 1 || room.timeLeft <= 0) {
    room.status = 'finished';
    if (livingTeams.size === 1) {
      const winTeam = [...livingTeams][0];
      room.winnerTeam = winTeam;
      if (room.mode === 'team') {
        room.winnerText = winTeam === 0 ? '🏆 ĐỘI ĐỎ (GRYFFINDOR) CHIẾN THẮNG!' : '🏆 ĐỘI XANH (SLYTHERIN) CHIẾN THẮNG!';
      } else if (room.mode === 'royale') {
        const champ = active[0];
        room.winnerText = `👑 ${champ.name.toUpperCase()} VÔ ĐỊCH ĐẠI CHIẾN 20 PHÙ THỦY!`;
      } else {
        const champ = active[0];
        room.winnerText = `🏆 ${champ.name.toUpperCase()} VÔ ĐỊCH BOOM HOGWARTS!`;
      }
      for (const lp of room.lobbyPlayers) {
        const mp = room.players.find((q) => q.id === lp.id);
        if (mp && mp.team === winTeam) lp.wins = (lp.wins || 0) + 1;
      }
    } else {
      room.winnerTeam = null;
      room.winnerText = room.timeLeft <= 0 ? '⚖️ HÒA TRẬN — HẾT GIỜ!' : '⚖️ HÒA TRẬN — CẢ HAI CÙNG BỤP!';
    }
    pushEvent(room, { kind: 'match_end', winnerText: room.winnerText });
  }
}

export function tick(room, dt = DT) {
  room.tickCount += 1;

  if (room.status === 'countdown') {
    const prev = Math.ceil(room.phaseTimer);
    room.phaseTimer -= dt;
    const next = Math.ceil(room.phaseTimer);
    if (next !== prev && next > 0) pushEvent(room, { kind: 'countdown', value: next });
    if (room.phaseTimer <= 0) {
      room.status = 'playing';
      pushEvent(room, { kind: 'match_go' });
    }
    return;
  }

  if (room.status !== 'playing') return;

  const gw = room.gridW;
  const gh = room.gridH;
  room.matchTime += dt;
  room.timeLeft = Math.max(0, room.timeLeft - dt);

  // Build spatial danger/bomb/item grids ONCE per tick for all 20 players!
  const danger = buildTickSpatialGrids(room);
  room._tickGridValid = true;

  // 1. Update Players (Movement, Corner-Assist, Ice Floor/Boost/Chill, Ultimates, Throw, Remote, Bombs, Needles, Darts, Conveyors, Floo!)
  for (const p of room.players) {
    if (p.status === 'dead') continue;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.flooCooldown > 0) p.flooCooldown = Math.max(0, p.flooCooldown - dt);
    if (p.bombCooldown > 0) p.bombCooldown = Math.max(0, p.bombCooldown - dt);
    if (p.throwCooldown > 0) p.throwCooldown = Math.max(0, p.throwCooldown - dt);
    if (p.dartCooldown > 0) p.dartCooldown = Math.max(0, p.dartCooldown - dt);
    if (p.ultCd > 0) p.ultCd = Math.max(0, p.ultCd - dt);
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
    if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
    if (p.chillTimer > 0) p.chillTimer = Math.max(0, p.chillTimer - dt);
    if (p.streakTimer > 0) {
      p.streakTimer = Math.max(0, p.streakTimer - dt);
      if (p.streakTimer === 0) p.killStreak = 0;
    }
    if (p.emoteTimer > 0) {
      p.emoteTimer = Math.max(0, p.emoteTimer - dt);
      if (p.emoteTimer === 0) p.emoteId = null;
    }
    if (p.emoteCooldown > 0) p.emoteCooldown = Math.max(0, p.emoteCooldown - dt);

    const inp = p.isBot ? getBotInputWithCadence(room, p, danger, dt) : p.input;

    // Needle escape (rising edge or bot)
    if (inp.needle && (!p.prevNeedlePressed || p.isBot)) {
      useNeedle(room, p);
    }
    p.prevNeedlePressed = inp.needle;

    if (p.status === 'trapped') {
      p.trapTimer -= dt;
      // Slow crawl inside bubble toward teammates!
      const dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
      movePlayerWithCornerAssist(room, p, dx, dy, 1.05, dt);
      if (p.trapTimer <= 0) {
        if (room.mode === 'adventure' && room.adventure) {
          damageAdventurePlayer(room, p, 'bubble_timeout');
        } else {
          const killer = p.trappedBy ? room.players.find((q) => q.id === p.trappedBy) : null;
          recordPlayerKO(room, p, killer);
        }
      }
      p.prevBombPressed = inp.bomb;
      p.prevDartPressed = inp.dart;
      p.prevUltPressed = inp.ultimate;
      p.prevRemotePressed = inp.remote;
      p.prevThrowPressed = inp.throwBomb;
      continue;
    }

    if (p.stunTimer > 0) {
      p.moving = false;
      const stunTile = tileAt(room.grid, Math.floor(p.x), Math.floor(p.y), gw, gh);
      const stunConv = conveyorDir(stunTile);
      if (stunConv) pushPlayerByConveyor(room, p, stunConv.dx, stunConv.dy, 1.85, dt);
      p.prevBombPressed = inp.bomb;
      p.prevDartPressed = inp.dart;
      p.prevUltPressed = inp.ultimate;
      p.prevRemotePressed = inp.remote;
      p.prevThrowPressed = inp.throwBomb;
      continue;
    }

    // Alive movement speed (base + shoes + mount + ICE_FLOOR +24% + Boost +28% + Chill -28%!)
    const mountBonus = p.mount ? (MOUNTS.find((m) => m.id === p.mount)?.bonusSpeed || 1.0) : 0;
    const preTile = tileAt(room.grid, Math.floor(p.x), Math.floor(p.y), gw, gh);
    const iceSpeedMult = preTile === TILE.ICE_FLOOR ? 1.24 : 1.0;
    const boostMult = p.boostTimer > 0 ? 1.28 : 1.0;
    const chillMult = p.chillTimer > 0 ? 0.72 : 1.0;
    const moveSpd = (2.85 + p.speed * 0.42 + mountBonus * 0.48) * iceSpeedMult * boostMult * chillMult;
    const dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    movePlayerWithCornerAssist(room, p, dx, dy, moveSpd, dt);

    // Conveyor belt gentle passive push (never overwrites p.dir/moving/walkPhase or auto-kicks bombs!)
    const tile = tileAt(room.grid, Math.floor(p.x), Math.floor(p.y), gw, gh);
    const pConv = conveyorDir(tile);
    if (pConv) pushPlayerByConveyor(room, p, pConv.dx, pConv.dy, 1.85, dt);

    // Floo Fireplace Instant Teleport!
    if ((tile === TILE.FLOO_A || tile === TILE.FLOO_B) && p.flooCooldown <= 0) {
      const list = tile === TILE.FLOO_A ? room.flooA : room.flooB;
      const curTx = Math.floor(p.x);
      const curTy = Math.floor(p.y);
      const dest = list.find((f) => {
        if (f.x === curTx && f.y === curTy) return false;
        const destTile = tileAt(room.grid, f.x, f.y, gw, gh);
        return destTile === tile && !isSolidTile(destTile);
      });
      if (dest) {
        p.x = dest.x + 0.5;
        p.y = dest.y + 0.5;
        p.flooCooldown = 2.0;
        for (let bi = 0; bi < room.bombs.length; bi++) {
          const b = room.bombs[bi];
          if (Math.abs(b.x - p.x) < 0.85 && Math.abs(b.y - p.y) < 0.85) {
            b.passIds.add(p.id);
          }
        }
        pushEvent(room, { kind: 'floo_tp', x: p.x, y: p.y, id: p.id });
      }
    }

    // Ultimate [R]
    if (inp.ultimate && (!p.prevUltPressed || p.isBot)) {
      castUltimate(room, p);
    }
    p.prevUltPressed = inp.ultimate;

    // Remote Detonation [X]
    if (inp.remote && (!p.prevRemotePressed || p.isBot)) {
      detonateRemoteBombs(room, p);
    }
    p.prevRemotePressed = inp.remote;

    // Throw Bomb [F] (Power Glove)
    if (inp.throwBomb && (!p.prevThrowPressed || p.isBot)) {
      tryThrowBomb(room, p, false);
    }
    p.prevThrowPressed = inp.throwBomb;

    // Bomb & Dart actions (rising edge for humans; Power Glove also throws bomb at feet if age > 0.18s!)
    if (inp.bomb && (!p.prevBombPressed || p.isBot)) {
      if (!(p.canThrow && tryThrowBomb(room, p, true))) {
        placeBomb(room, p);
      }
    }
    p.prevBombPressed = inp.bomb;

    if (inp.dart && (!p.prevDartPressed || p.isBot)) {
      fireDart(room, p);
    }
    p.prevDartPressed = inp.dart;
  }

  // Bombs may slide or detonate below, so switch bombAtTile back to live list scan
  room._tickGridValid = false;

  // 2. Bubble Rescue (Same Team) & Bubble Pop KO (Enemy Team)!
  for (const trapped of room.players) {
    if (trapped.status !== 'trapped') continue;
    for (const other of room.players) {
      if (other.id === trapped.id || other.status !== 'alive') continue;
      if (Math.hypot(other.x - trapped.x, other.y - trapped.y) < 0.72) {
        if (other.team === trapped.team) {
          const creditRescue = trapped.trappedByHostile !== false;
          trapped.status = 'alive';
          trapped.trapTimer = 0;
          trapped.trappedBy = null;
          trapped.trappedByName = null;
          trapped.trappedByHostile = undefined;
          trapped.invulnTimer = 1.25;
          if (creditRescue) other.rescues += 1;
          pushEvent(room, { kind: 'rescue', x: trapped.x, y: trapped.y, savedId: trapped.id, saverName: other.name, savedName: trapped.name });
        } else {
          recordPlayerKO(room, trapped, other);
        }
        break;
      }
    }
  }

  // 2b. Update Parabolic Thrown Bombs (Glove / Leviosa)
  updateThrownBombs(room, dt);

  // 3. Update Bombs (Pass-through release, Kick/Conveyor slide + corner turns, Ice +30%, Bumper 180° bounce, Fuse detonation!)
  for (const b of [...room.bombs]) {
    if (!room.bombs.includes(b)) continue;
    b.age = (b.age || 0) + dt;
    // Release passIds once player leaves the bomb tile
    for (const pid of [...b.passIds]) {
      const p = room.players.find((q) => q.id === pid);
      if (!p || Math.abs(p.x - b.x) > 0.86 || Math.abs(p.y - b.y) > 0.86) {
        b.passIds.delete(pid);
      }
    }

    // Conveyor pushes stationary bombs and smoothly redirects sliding bombs at perpendicular corners!
    const btx = Math.floor(b.x);
    const bty = Math.floor(b.y);
    const bt = tileAt(room.grid, btx, bty, gw, gh);
    const conv = conveyorDir(bt);
    if (b.vx === 0 && b.vy === 0 && conv) {
      b.vx = conv.dx * 4.6;
      b.vy = conv.dy * 4.6;
    }

    // Sliding bomb motion (+30% speed on ICE_FLOOR, smooth conveyor corner turns, 180° bounce on BUMPER up to 4 times!)
    if (b.vx !== 0 || b.vy !== 0) {
      const bombIceMult = bt === TILE.ICE_FLOOR ? 1.3 : 1.0;
      const nx = b.x + b.vx * bombIceMult * dt;
      const ny = b.y + b.vy * bombIceMult * dt;

      const turnVert = Boolean(conv && conv.dy !== 0 && b.vx !== 0 && ((b.vx > 0 && nx >= btx + 0.5) || (b.vx < 0 && nx <= btx + 0.5)));
      const turnHoriz = Boolean(conv && conv.dx !== 0 && b.vy !== 0 && ((b.vy > 0 && ny >= bty + 0.5) || (b.vy < 0 && ny <= bty + 0.5)));
      const turnBlocked = (turnVert || turnHoriz) && (
        room.bombs.some((o) => o !== b && Math.hypot(o.x - (btx + 0.5), o.y - (bty + 0.5)) < 0.85) ||
        room.players.some((p) => p.status !== 'dead' && !b.passIds.has(p.id) && Math.hypot(p.x - (btx + 0.5), p.y - (bty + 0.5)) < 0.72) ||
        (room.boss && room.boss.alive && Math.hypot(room.boss.x - (btx + 0.5), room.boss.y - (bty + 0.5)) < room.boss.radius + 0.35)
      );

      if ((turnVert || turnHoriz) && !turnBlocked) {
        b.x = btx + 0.5;
        b.y = bty + 0.5;
        b.vx = conv.dx * 4.6;
        b.vy = conv.dy * 4.6;
      } else {
        const aheadTx = Math.floor(nx + Math.sign(b.vx) * 0.45);
        const aheadTy = Math.floor(ny + Math.sign(b.vy) * 0.45);
        const aheadTile = tileAt(room.grid, aheadTx, aheadTy, gw, gh);
        const hitWall = isSolidTile(aheadTile) || hasLivingTotemAt(room, aheadTx, aheadTy);
        const hitOtherBomb = room.bombs.some((o) => o !== b && Math.hypot(o.x - nx, o.y - ny) < 0.85);
        const hitPlayer = room.players.some((p) => p.status !== 'dead' && !b.passIds.has(p.id) && Math.hypot(p.x - nx, p.y - ny) < 0.72);
        const hitBoss = room.boss && room.boss.alive && Math.hypot(room.boss.x - nx, room.boss.y - ny) < room.boss.radius + 0.35;

        if (aheadTile === TILE.BUMPER && !hitOtherBomb && !hitPlayer && !hitBoss && (b.bounces || 0) < MAX_BUMPER_BOUNCES) {
          b.bounces = (b.bounces || 0) + 1;
          b.x = Math.floor(b.x) + 0.5;
          b.y = Math.floor(b.y) + 0.5;
          b.vx = -b.vx;
          b.vy = -b.vy;
          pushEvent(room, { kind: 'bumper_bounce', type: 'bumper_bounce', x: aheadTx + 0.5, y: aheadTy + 0.5, tx: aheadTx, ty: aheadTy, entity: 'bomb' });
        } else if (hitWall || hitOtherBomb || hitPlayer || hitBoss) {
          b.x = Math.floor(b.x) + 0.5;
          b.y = Math.floor(b.y) + 0.5;
          b.vx = 0;
          b.vy = 0;
          grantOverlapPassIds(room, b.x, b.y, b.passIds);
        } else {
          b.x = nx;
          b.y = ny;
        }
      }
    }

    b.fuse -= dt;
    if (b.fuse <= 0 && room.bombs.includes(b)) {
      detonateBomb(room, b);
    }
  }

  // 4. Update Splashes & Hit Players / Items
  for (let i = room.splashes.length - 1; i >= 0; i--) {
    const sp = room.splashes[i];
    sp.timer -= dt;
    for (const p of room.players) {
      if (p.status !== 'alive') continue;
      if (Math.floor(p.x) === sp.x && Math.floor(p.y) === sp.y) {
        applySplashHitToPlayer(room, p, sp);
      }
    }
    // Destroy exposed older items caught in water blast
    for (let j = room.items.length - 1; j >= 0; j--) {
      const it = room.items[j];
      if (it.grace <= 0 && Math.floor(it.x) === sp.x && Math.floor(it.y) === sp.y) {
        room.items.splice(j, 1);
      }
    }
    if (sp.timer <= 0) room.splashes.splice(i, 1);
  }

  // 5. Update Magic Darts (remote detonate bomb, pop/rescue bubble, pass MAGIC_WALL, OR 180° bounce on BUMPER!)
  for (let i = room.darts.length - 1; i >= 0; i--) {
    const d = room.darts[i];
    d.life -= dt;
    const prevX = d.x;
    const prevY = d.y;
    const nextX = d.x + d.dx * d.speed * dt;
    const nextY = d.y + d.dy * d.speed * dt;
    const tx = Math.floor(nextX);
    const ty = Math.floor(nextY);
    const hitTile = tileAt(room.grid, tx, ty, gw, gh);
    let remove = d.life <= 0;

    if (!remove && hitTile === TILE.BUMPER) {
      if ((d.bounces || 0) < MAX_BUMPER_BOUNCES) {
        d.bounces = (d.bounces || 0) + 1;
        d.dx = -d.dx;
        d.dy = -d.dy;
        d.lastMagicTile = -1;
        d.x = d.dx < 0 ? Math.min(prevX, tx - 0.05) : (d.dx > 0 ? Math.max(prevX, tx + 1.05) : prevX);
        d.y = d.dy < 0 ? Math.min(prevY, ty - 0.05) : (d.dy > 0 ? Math.max(prevY, ty + 1.05) : prevY);
        pushEvent(room, { kind: 'bumper_bounce', type: 'bumper_bounce', x: tx + 0.5, y: ty + 0.5, tx, ty, entity: 'dart' });
      } else {
        remove = true;
      }
    } else if (!remove && hitTile === TILE.MAGIC_WALL) {
      const magicKey = ty * gw + tx;
      if (d.lastMagicTile !== magicKey) {
        d.lastMagicTile = magicKey;
        pushEvent(room, { kind: 'magic_pass', type: 'magic_pass', x: tx + 0.5, y: ty + 0.5, tx, ty, entity: 'dart' });
      }
      d.x = nextX;
      d.y = nextY;
    } else if (!remove && isSolidTile(hitTile)) {
      remove = true;
    } else {
      d.lastMagicTile = -1;
      d.x = nextX;
      d.y = nextY;
    }

    if (!remove) {
      const curTx = Math.floor(d.x);
      const curTy = Math.floor(d.y);
      const hitBomb = bombAtTile(room, curTx, curTy);
      if (hitBomb) {
        detonateBomb(room, hitBomb);
        remove = true;
      }
    }
    if (!remove && room.adventure) {
      const dartOwner = room.players.find((q) => q.id === d.ownerId) || null;
      for (let mi = 0; mi < room.adventure.monsters.length; mi++) {
        const m = room.adventure.monsters[mi];
        if (!m.alive) continue;
        if (Math.hypot(m.x - d.x, m.y - d.y) < m.radius + 0.3) {
          damageAdventureMonster(room, m, 1, dartOwner);
          remove = true;
          break;
        }
      }
      if (!remove) {
        for (let ti = 0; ti < room.adventure.totems.length; ti++) {
          const tm = room.adventure.totems[ti];
          if (!tm.alive) continue;
          if (Math.hypot((tm.x + 0.5) - d.x, (tm.y + 0.5) - d.y) < 0.55) {
            damageAdventureTotem(room, tm, 1, dartOwner);
            remove = true;
            break;
          }
        }
      }
    }
    if (!remove && room.boss && room.boss.alive && room.boss.hitCooldown <= 0) {
      if (Math.hypot(room.boss.x - d.x, room.boss.y - d.y) < room.boss.radius + 0.25) {
        const b = room.boss;
        b.hp = Math.max(0, b.hp - 1);
        b.hitCooldown = 0.55;
        b.hitFlash = 0.35;
        const dartOwner = room.players.find((q) => q.id === d.ownerId);
        if (dartOwner) dartOwner.bossDamage += 1;
        pushEvent(room, { kind: 'boss_hit', ownerId: d.ownerId || null, x: b.x, y: b.y, hp: b.hp, maxHp: b.maxHp, bossId: b.bossId });
        if (b.hp <= 0) {
          b.alive = false;
          b.telegraphData = null;
          pushEvent(room, { kind: 'boss_defeated', x: b.x, y: b.y, bossId: b.bossId, name: b.name });
        }
        remove = true;
      }
    }
    if (!remove) {
      for (const p of room.players) {
        if (p.id === d.ownerId || p.status === 'dead') continue;
        if (Math.hypot(p.x - d.x, p.y - d.y) < 0.6) {
          if (p.status !== 'trapped') continue;
          if (p.team !== d.team && p.shieldCharges > 0 && p.invulnTimer <= 0) {
            p.shieldCharges -= 1;
            p.invulnTimer = 0.65;
            pushEvent(room, { kind: 'shield_block', id: p.id, x: p.x, y: p.y });
            remove = true;
            break;
          }
          if (p.team === d.team) {
            const creditRescue = p.trappedByHostile !== false;
            p.status = 'alive'; p.trapTimer = 0; p.trappedBy = null; p.trappedByName = null; p.trappedByHostile = undefined; p.invulnTimer = 1.25;
            const rescuer = room.players.find((q) => q.id === d.ownerId);
            if (rescuer && creditRescue) rescuer.rescues += 1;
            pushEvent(room, { kind: 'rescue', x: p.x, y: p.y, savedId: p.id, savedName: p.name });
          } else {
            const owner = room.players.find((q) => q.id === d.ownerId);
            recordPlayerKO(room, p, owner || null);
          }
          remove = true;
          break;
        }
      }
    }
    if (remove) room.darts.splice(i, 1);
  }

  // 6. Update Items & Pickups
  for (let i = room.items.length - 1; i >= 0; i--) {
    const it = room.items[i];
    if (it.grace > 0) it.grace = Math.max(0, it.grace - dt);
    let picked = false;
    for (const p of room.players) {
      if (p.status !== 'alive') continue;
      if (Math.hypot(p.x - it.x, p.y - it.y) < 0.58) {
        applyItemPickup(room, p, it);
        picked = true;
        break;
      }
    }
    if (picked) room.items.splice(i, 1);
  }

  // 7. Boss, Adventure & Sudden Death & Win Check
  if (room.boss) updateBoss(room, dt);
  if (room.mode === 'adventure' && room.adventure) updateAdventure(room, dt, danger);
  updateSuddenDeath(room, dt);
  checkWinCondition(room);
}

export function getSnapshot(room, flushEvents = false, { omitEvents = false } = {}) {
  const map = MAPS[room.mapIndex];
  const events = omitEvents ? [] : room.events;
  if (flushEvents) room.events = [];
  const gridW = room.gridW || GRID_W;
  const gridH = room.gridH || GRID_H;
  const maxPlayers = getRoomMaxPlayers(room);
  const aliveCount = room.players.filter((p) => p.status !== 'dead').length;
  const suddenStart = room.suddenStart ?? SUDDEN_START;

  return {
    code: room.code,
    online: room.online,
    host: room.host,
    mode: room.mode,
    mapIndex: room.mapIndex,
    bossId: room.bossId || getDefaultBossForMap(room.mapIndex),
    fillBots: Boolean(room.fillBots),
    mapId: map.id,
    mapName: map.name,
    gridW,
    gridH,
    isMega: gridW > GRID_W || gridH > GRID_H,
    maxPlayers,
    aliveCount,
    totalPlayers: room.players.length,
    status: room.status,
    phaseTimer: Math.max(0, Math.round(room.phaseTimer * 10) / 10),
    timeLeft: Math.ceil(room.timeLeft),
    suddenDeath: room.timeLeft <= suddenStart && room.mode !== 'boss' && room.mode !== 'adventure',
    winnerText: room.winnerText,
    winnerTeam: room.winnerTeam,
    grid: Array.from(room.grid),
    lobbyPlayers: room.lobbyPlayers.map((p) => ({
      id: p.id,
      name: p.name,
      charId: p.charId,
      balloonId: normalizeBalloonId(p.balloonId),
      trailId: normalizeTrailId(p.trailId),
      team: p.team,
      isBot: p.isBot,
      connected: p.connected,
      wins: p.wins || 0
    })),
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      charId: p.charId,
      balloonId: normalizeBalloonId(p.balloonId),
      trailId: normalizeTrailId(p.trailId),
      slot: p.slot,
      team: p.team,
      isBot: p.isBot,
      x: Math.round(p.x * 1000) / 1000,
      y: Math.round(p.y * 1000) / 1000,
      dir: p.dir,
      moving: p.moving,
      walkPhase: Math.round(p.walkPhase * 1000) / 1000,
      status: p.status,
      trapTimer: Math.round(p.trapTimer * 10) / 10,
      invulnTimer: Math.round(p.invulnTimer * 10) / 10,
      maxBombs: p.maxBombs,
      power: p.power,
      speed: p.speed,
      hasKick: p.hasKick,
      canThrow: p.canThrow,
      shieldCharges: p.shieldCharges,
      remoteCharges: p.remoteCharges,
      needles: p.needles,
      darts: p.darts,
      mount: p.mount,
      ultId: p.ultId,
      ultCd: Math.round(p.ultCd * 10) / 10,
      ultMaxCd: p.ultMaxCd,
      stunTimer: Math.round(p.stunTimer * 100) / 100,
      boostTimer: Math.round(p.boostTimer * 10) / 10,
      chillTimer: Math.round(p.chillTimer * 10) / 10,
      kills: p.kills,
      rescues: p.rescues,
      bossDamage: p.bossDamage,
      killStreak: p.killStreak,
      elimRank: p.elimRank || null,
      emoteId: p.emoteTimer > 0 ? p.emoteId : null,
      emoteTimer: Math.round(p.emoteTimer * 10) / 10
    })),
    bombs: room.bombs.map((b) => {
      const snapBomb = {
        id: b.id,
        ownerId: b.ownerId || null,
        ownerCharId: b.ownerCharId || null,
        balloonId: normalizeBalloonId(b.balloonId),
        x: Math.round(b.x * 100) / 100,
        y: Math.round(b.y * 100) / 100,
        fuse: Math.round(b.fuse * 100) / 100,
        isBossBomb: b.isBossBomb
      };
      if (b.vx || b.vy) snapBomb.sliding = true;
      if (b.remote) snapBomb.remote = true;
      if (b.diagBlast) snapBomb.diagBlast = true;
      return snapBomb;
    }),
    thrownBombs: (room.thrownBombs || []).map((tb) => ({
      id: tb.id,
      ownerId: tb.ownerId,
      ownerCharId: tb.ownerCharId || null,
      balloonId: normalizeBalloonId(tb.balloonId),
      fromX: Math.round(tb.fromX * 100) / 100,
      fromY: Math.round(tb.fromY * 100) / 100,
      toX: Math.round(tb.toX * 100) / 100,
      toY: Math.round(tb.toY * 100) / 100,
      t: Math.round(tb.t * 1000) / 1000,
      duration: tb.duration,
      power: tb.power,
      diagBlast: Boolean(tb.diagBlast),
      remote: Boolean(tb.remote)
    })),
    splashes: room.splashes.map((s) => ({
      x: s.x,
      y: s.y,
      kind: s.kind,
      timer: Math.round(s.timer * 100) / 100,
      isBoss: s.isBoss,
      ownerId: s.ownerId || null,
      balloonId: normalizeBalloonId(s.balloonId)
    })),
    items: room.items.map((it) => ({
      id: it.id,
      kind: it.kind,
      x: it.x,
      y: it.y
    })),
    darts: room.darts.map((d) => ({
      id: d.id,
      x: Math.round(d.x * 100) / 100,
      y: Math.round(d.y * 100) / 100,
      dx: d.dx,
      dy: d.dy
    })),
    fallingBlocks: room.fallingBlocks.map((fb) => ({
      x: fb.x,
      y: fb.y,
      timer: Math.round(fb.timer * 100) / 100
    })),
    boss: room.boss
      ? {
          id: room.boss.id,
          bossId: room.boss.bossId,
          name: room.boss.name,
          emoji: room.boss.emoji,
          color: room.boss.color,
          x: Math.round(room.boss.x * 100) / 100,
          y: Math.round(room.boss.y * 100) / 100,
          hp: room.boss.hp,
          maxHp: room.boss.maxHp,
          phase: room.boss.phase,
          hitFlash: Math.round(room.boss.hitFlash * 100) / 100,
          enraged: room.boss.enraged,
          alive: room.boss.alive,
          telegraph: !room.boss.alive
            ? false
            : (room.boss.telegraphData
              ? room.boss.telegraphData
              : room.boss.attackTimer <= 0.65)
        }
      : null,
    adventure: room.adventure
      ? {
          stage: room.adventure.stage,
          actId: room.adventure.actId,
          actName: room.adventure.actName,
          actShort: room.adventure.actShort,
          title: room.adventure.title,
          subtitle: room.adventure.subtitle,
          isBossStage: room.adventure.isBossStage,
          isMilestoneBoss: room.adventure.isMilestoneBoss,
          isExpedition: room.adventure.isExpedition,
          objectiveType: room.adventure.objectiveType,
          objectiveProgress: room.adventure.objectiveProgress,
          objectiveTarget: room.adventure.objectiveTarget,
          objectiveText: room.adventure.objectiveText,
          mutator: room.adventure.mutator,
          lives: room.adventure.lives,
          maxLives: room.adventure.maxLives,
          score: room.adventure.score,
          stageScore: room.adventure.stageScore,
          combo: room.adventure.combo,
          damageTaken: room.adventure.damageTaken,
          starsEarned: room.adventure.starsEarned,
          completed: room.adventure.completed,
          buffs: room.adventure.buffs,
          portal: {
            x: room.adventure.portal.x,
            y: room.adventure.portal.y,
            open: room.adventure.portal.open
          },
          waves: {
            current: room.adventure.waves.current,
            total: room.adventure.waves.total
          },
          monsters: room.adventure.monsters
            .filter((m) => m.alive)
            .map((m) => ({
              id: m.id,
              kind: m.kind,
              name: m.name,
              x: Math.round(m.x * 1000) / 1000,
              y: Math.round(m.y * 1000) / 1000,
              dir: m.dir,
              hp: m.hp,
              maxHp: m.maxHp,
              walkPhase: Math.round(m.walkPhase * 100) / 100,
              hitFlash: Math.round(m.hitFlash * 100) / 100,
              stunTimer: Math.round(m.stunTimer * 100) / 100
            })),
          totems: room.adventure.totems
            .filter((t) => t.alive)
            .map((t) => ({
              id: t.id,
              x: t.x,
              y: t.y,
              hp: t.hp,
              maxHp: t.maxHp,
              hitFlash: Math.round(t.hitFlash * 100) / 100
            })),
          relics: room.adventure.relics
            .filter((r) => !r.collected)
            .map((r) => ({
              id: r.id,
              x: r.x,
              y: r.y,
              revealed: r.revealed
            }))
        }
      : null,
    events
  };
}

/**
 * Lossless wire-compact delta encoder for active Online playing/countdown snapshots.
 * Omits unchanged grid tiles (sends flat [idx, tileVal, ...] gridDelta instead of 195..775 tiles),
 * omits lobbyPlayers mid-match, and strips zero/false/default player fields & empty arrays (~70-82% smaller!).
 */
export function packCompactPlayingSnapshot(snap, prevGrid = null) {
  if (!snap || (snap.status !== 'playing' && snap.status !== 'countdown')) return snap;
  const out = {
    _c: 1,
    code: snap.code,
    online: snap.online,
    host: snap.host,
    mode: snap.mode,
    mapIndex: snap.mapIndex,
    gridW: snap.gridW,
    gridH: snap.gridH,
    maxPlayers: snap.maxPlayers,
    aliveCount: snap.aliveCount,
    totalPlayers: snap.totalPlayers,
    status: snap.status,
    phaseTimer: snap.phaseTimer,
    timeLeft: snap.timeLeft
  };
  if (snap.bossId) out.bossId = snap.bossId;
  if (snap.fillBots) out.fillBots = true;
  if (snap.isMega) out.isMega = true;
  if (snap.suddenDeath) out.suddenDeath = true;
  if (snap.winnerText) out.winnerText = snap.winnerText;
  if (snap.winnerTeam !== null && snap.winnerTeam !== undefined) out.winnerTeam = snap.winnerTeam;
  if (snap._seq) out._seq = snap._seq;
  if (snap._ts) out._ts = snap._ts;

  const curGrid = snap.grid;
  if (curGrid && prevGrid && curGrid.length === prevGrid.length) {
    const delta = [];
    for (let i = 0; i < curGrid.length; i++) {
      if (curGrid[i] !== prevGrid[i]) {
        delta.push(i, curGrid[i]);
      }
    }
    if (delta.length > 0) {
      if (delta.length * 2 < curGrid.length) out.gridDelta = delta;
      else out.grid = Array.isArray(curGrid) ? curGrid : Array.from(curGrid);
    }
  } else if (curGrid) {
    out.grid = Array.isArray(curGrid) ? curGrid : Array.from(curGrid);
  }

  out.players = (snap.players || []).map((p) => {
    if (p.status === 'dead') {
      const dp = {
        id: p.id,
        name: p.name,
        charId: p.charId,
        slot: p.slot,
        team: p.team,
        status: 'dead'
      };
      if (p.isBot) dp.isBot = true;
      if (p.kills) dp.kills = p.kills;
      if (p.rescues) dp.rescues = p.rescues;
      if (p.bossDamage) dp.bossDamage = p.bossDamage;
      if (p.elimRank) dp.elimRank = p.elimRank;
      return dp;
    }
    const ap = {
      id: p.id,
      name: p.name,
      charId: p.charId,
      slot: p.slot,
      team: p.team,
      x: p.x,
      y: p.y,
      dir: p.dir,
      status: p.status,
      maxBombs: p.maxBombs,
      power: p.power,
      speed: p.speed
    };
    if (p.isBot) ap.isBot = true;
    if (p.moving) ap.moving = true;
    if (p.walkPhase) ap.walkPhase = p.walkPhase;
    if (p.balloonId && p.balloonId !== 'classic') ap.balloonId = p.balloonId;
    if (p.trailId && p.trailId !== 'none') ap.trailId = p.trailId;
    if (p.trapTimer) ap.trapTimer = p.trapTimer;
    if (p.invulnTimer) ap.invulnTimer = p.invulnTimer;
    if (p.hasKick) ap.hasKick = true;
    if (p.canThrow) ap.canThrow = true;
    if (p.shieldCharges) ap.shieldCharges = p.shieldCharges;
    if (p.remoteCharges) ap.remoteCharges = p.remoteCharges;
    if (p.needles) ap.needles = p.needles;
    if (p.darts) ap.darts = p.darts;
    if (p.mount) ap.mount = p.mount;
    if (p.ultId) ap.ultId = p.ultId;
    if (p.ultCd) ap.ultCd = p.ultCd;
    if (p.ultMaxCd) ap.ultMaxCd = p.ultMaxCd;
    if (p.stunTimer) ap.stunTimer = p.stunTimer;
    if (p.boostTimer) ap.boostTimer = p.boostTimer;
    if (p.chillTimer) ap.chillTimer = p.chillTimer;
    if (p.kills) ap.kills = p.kills;
    if (p.rescues) ap.rescues = p.rescues;
    if (p.bossDamage) ap.bossDamage = p.bossDamage;
    if (p.killStreak) ap.killStreak = p.killStreak;
    if (p.elimRank) ap.elimRank = p.elimRank;
    if (p.emoteId) {
      ap.emoteId = p.emoteId;
      ap.emoteTimer = p.emoteTimer;
    }
    return ap;
  });

  if (snap.bombs && snap.bombs.length) out.bombs = snap.bombs;
  if (snap.thrownBombs && snap.thrownBombs.length) out.thrownBombs = snap.thrownBombs;
  if (snap.splashes && snap.splashes.length) out.splashes = snap.splashes;
  if (snap.items && snap.items.length) out.items = snap.items;
  if (snap.darts && snap.darts.length) out.darts = snap.darts;
  if (snap.fallingBlocks && snap.fallingBlocks.length) out.fallingBlocks = snap.fallingBlocks;
  if (snap.boss) out.boss = snap.boss;
  if (snap.adventure) out.adventure = snap.adventure;
  if (snap.events && snap.events.length) out.events = snap.events;
  return out;
}

/**
 * Reconstructs a full BoomEngine snapshot transparently from either a full or compact-delta payload.
 */
export function hydrateCompactSnapshot(raw, cache) {
  if (!raw || typeof raw !== 'object') return raw;
  const st = cache || { grid: null, lobbyPlayers: [], mapId: '', mapName: '' };

  if (Array.isArray(raw.grid)) {
    st.grid = raw.grid.slice();
  } else if (Array.isArray(raw.gridDelta) && Array.isArray(st.grid)) {
    for (let i = 0; i + 1 < raw.gridDelta.length; i += 2) {
      const idx = raw.gridDelta[i];
      if (idx >= 0 && idx < st.grid.length) st.grid[idx] = raw.gridDelta[i + 1];
    }
  }
  if (Array.isArray(raw.lobbyPlayers)) {
    st.lobbyPlayers = raw.lobbyPlayers;
  }
  if (raw.mapId) st.mapId = raw.mapId;
  if (raw.mapName) st.mapName = raw.mapName;

  if (!raw._c) return raw;

  const map = MAPS[raw.mapIndex] || MAPS[0];
  return {
    code: raw.code,
    online: Boolean(raw.online),
    host: raw.host,
    mode: raw.mode,
    mapIndex: raw.mapIndex,
    bossId: raw.bossId || getDefaultBossForMap(raw.mapIndex),
    fillBots: Boolean(raw.fillBots),
    mapId: raw.mapId || st.mapId || map?.id || '',
    mapName: raw.mapName || st.mapName || map?.name || '',
    gridW: raw.gridW || GRID_W,
    gridH: raw.gridH || GRID_H,
    isMega: Boolean(raw.isMega),
    maxPlayers: raw.maxPlayers || 4,
    aliveCount: raw.aliveCount ?? 0,
    totalPlayers: raw.totalPlayers ?? (raw.players ? raw.players.length : 0),
    status: raw.status,
    phaseTimer: raw.phaseTimer || 0,
    timeLeft: raw.timeLeft ?? 0,
    suddenDeath: Boolean(raw.suddenDeath),
    winnerText: raw.winnerText || '',
    winnerTeam: raw.winnerTeam ?? null,
    grid: st.grid ? st.grid.slice() : [],
    lobbyPlayers: st.lobbyPlayers || [],
    players: (raw.players || []).map((p) => ({
      id: p.id,
      name: p.name,
      charId: p.charId,
      balloonId: p.balloonId || 'classic',
      trailId: p.trailId || 'none',
      slot: p.slot || 0,
      team: p.team || 0,
      isBot: Boolean(p.isBot),
      x: p.x ?? 0,
      y: p.y ?? 0,
      dir: p.dir || 'down',
      moving: Boolean(p.moving),
      walkPhase: p.walkPhase || 0,
      status: p.status || 'alive',
      trapTimer: p.trapTimer || 0,
      invulnTimer: p.invulnTimer || 0,
      maxBombs: p.maxBombs ?? 1,
      power: p.power ?? 1,
      speed: p.speed ?? 4,
      hasKick: Boolean(p.hasKick),
      canThrow: Boolean(p.canThrow),
      shieldCharges: p.shieldCharges || 0,
      remoteCharges: p.remoteCharges || 0,
      needles: p.needles || 0,
      darts: p.darts || 0,
      mount: p.mount || null,
      ultId: p.ultId || null,
      ultCd: p.ultCd || 0,
      ultMaxCd: p.ultMaxCd || 0,
      stunTimer: p.stunTimer || 0,
      boostTimer: p.boostTimer || 0,
      chillTimer: p.chillTimer || 0,
      kills: p.kills || 0,
      rescues: p.rescues || 0,
      bossDamage: p.bossDamage || 0,
      killStreak: p.killStreak || 0,
      elimRank: p.elimRank || null,
      emoteId: p.emoteId || null,
      emoteTimer: p.emoteTimer || 0
    })),
    bombs: raw.bombs || [],
    thrownBombs: raw.thrownBombs || [],
    splashes: raw.splashes || [],
    items: raw.items || [],
    darts: raw.darts || [],
    fallingBlocks: raw.fallingBlocks || [],
    boss: raw.boss || null,
    adventure: raw.adventure || null,
    events: raw.events || [],
    ...(raw._seq ? { _seq: raw._seq } : {}),
    ...(raw._ts ? { _ts: raw._ts } : {})
  };
}
