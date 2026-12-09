// HOGWARTS BOOM ONLINE — Firebase Cross-Network Multiplayer Transport (RTDB WebSocket + Firestore/WebRTC Hybrid)
// Enables true multi-location, cross-network (4G/5G/Wi-Fi) Online Rooms on static hosting (GitHub Pages / hpvn-archive.net)
// using Host-Authoritative BoomEngine (60Hz simulation, 20Hz RTDB / 30Hz WebRTC DataChannel snapshots, 0 npm dependencies).

import * as BoomEngine from '../shared/boom-engine.mjs';
import { MAPS } from '../shared/maps.mjs';
import { BOSS_BY_ID, EMOTE_BY_ID, getDefaultBossForMap } from '../shared/catalog.mjs';
import {
  FIREBASE_SDK_VERSION,
  FIREBASE_ROOM_ROOT,
  resolveFirebaseConfig
} from './firebase-config.js';

const VALID_MODES = new Set(['ffa', 'team', 'boss', 'royale']);
const ROOM_STALE_MS = 45000;
const HEARTBEAT_MS = 8000;
const PING_INTERVAL_MS = 3000;
const HOST_TICK_MS = 16; // ~60Hz host simulation
const RTDB_SNAP_EVERY_TICKS = 3; // ~20Hz RTDB snapshot broadcast
const FIRESTORE_FALLBACK_SNAP_EVERY_TICKS = 9; // ~6.6Hz Firestore fallback when WebRTC blocked
const P2P_SNAP_EVERY_TICKS = 2; // ~30Hz direct WebRTC DataChannel broadcast
const STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
];

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function randomId(prefix = 'p') {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    }
  } catch (_) {}
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function randomRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

// Convert typed arrays & strip undefined so Firebase RTDB / Firestore always accept snapshots cleanly.
export function sanitizeFirebaseValue(val) {
  if (val === undefined) return null;
  if (val === null || typeof val === 'boolean' || typeof val === 'string') return val;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (ArrayBuffer.isView(val)) return Array.from(val);
  if (Array.isArray(val)) return val.map((item) => sanitizeFirebaseValue(item));
  if (val instanceof Set) return Array.from(val).map((item) => sanitizeFirebaseValue(item));
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined) continue;
      out[k] = sanitizeFirebaseValue(v);
    }
    return out;
  }
  return null;
}

function sanitizeInputPayload(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    up: Boolean(src.up),
    down: Boolean(src.down),
    left: Boolean(src.left),
    right: Boolean(src.right),
    bomb: Boolean(src.bomb),
    needle: Boolean(src.needle),
    dart: Boolean(src.dart),
    ultimate: Boolean(src.ultimate),
    remote: Boolean(src.remote),
    throwBomb: Boolean(src.throwBomb)
  };
}

// Lazy-load official Firebase Modular Web SDK v11 from Google's CDN ONLY when firebaseConfig is provided.
let cachedSdkPromise = null;
async function loadFirebaseRuntimeAdapter(resolved) {
  const { config, transportMode } = resolved;
  if (!cachedSdkPromise) {
    cachedSdkPromise = (async () => {
      const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
      const appMod = await import(/* @vite-ignore */ `${base}/firebase-app.js`);
      const existing = appMod.getApps().find((a) => a.name === 'hogwarts-boom');
      const app = existing || appMod.initializeApp(config, 'hogwarts-boom');

      if (transportMode === 'rtdb') {
        const dbMod = await import(/* @vite-ignore */ `${base}/firebase-database.js`);
        const db = dbMod.getDatabase(app);
        return createRtdbSdkAdapter(db, dbMod);
      }
      const fsMod = await import(/* @vite-ignore */ `${base}/firebase-firestore.js`);
      const fsDb = fsMod.getFirestore(app);
      return createFirestoreSdkAdapter(fsDb, fsMod);
    })();
  }
  try {
    return await cachedSdkPromise;
  } catch (err) {
    cachedSdkPromise = null;
    throw err;
  }
}

function createRtdbSdkAdapter(db, dbMod) {
  return {
    kind: 'rtdb',
    async get(path) {
      const snap = await dbMod.get(dbMod.ref(db, path));
      return snap.exists() ? snap.val() : null;
    },
    async set(path, value) {
      await dbMod.set(dbMod.ref(db, path), sanitizeFirebaseValue(value));
    },
    async update(path, patch) {
      await dbMod.update(dbMod.ref(db, path), sanitizeFirebaseValue(patch));
    },
    async remove(path) {
      await dbMod.remove(dbMod.ref(db, path));
    },
    onValue(path, cb) {
      const r = dbMod.ref(db, path);
      return dbMod.onValue(r, (snap) => cb(snap.exists() ? snap.val() : null));
    },
    async removeOnDisconnect(path) {
      try {
        await dbMod.onDisconnect(dbMod.ref(db, path)).remove();
      } catch (_) {}
    },
    async cancelOnDisconnect(path) {
      try {
        await dbMod.onDisconnect(dbMod.ref(db, path)).cancel();
      } catch (_) {}
    }
  };
}

// Adapter mapping room subpaths onto Firestore documents (`hogwarts_boom_rooms/{code}` + `peers/{pid}` + `signals/{sid}`).
function createFirestoreSdkAdapter(fsDb, fsMod) {
  const splitPath = (p) => p.split('/').filter(Boolean);
  const toDocRef = (p) => {
    const parts = splitPath(p);
    // Expected shapes:
    //   hogwarts_boom_rooms/{code}/meta          -> doc(root, code)
    //   hogwarts_boom_rooms/{code}/snap          -> doc(root, code, 'state', 'snap')
    //   hogwarts_boom_rooms/{code}/lobbyPlayers/{pid} -> doc(root, code, 'lobbyPlayers', pid)
    //   hogwarts_boom_rooms/{code}/inputs/{pid}  -> doc(root, code, 'inputs', pid)
    //   hogwarts_boom_rooms/{code}/emotes/{pid}  -> doc(root, code, 'emotes', pid)
    //   hogwarts_boom_rooms/{code}/pings/{pid}   -> doc(root, code, 'pings', pid)
    //   hogwarts_boom_rooms/{code}/signals/{sid} -> doc(root, code, 'signals', sid)
    if (parts.length === 2) return fsMod.doc(fsDb, parts[0], parts[1]);
    if (parts.length === 3 && parts[2] === 'meta') return fsMod.doc(fsDb, parts[0], parts[1]);
    if (parts.length === 3 && parts[2] === 'snap') return fsMod.doc(fsDb, parts[0], parts[1], 'state', 'snap');
    if (parts.length === 4) return fsMod.doc(fsDb, parts[0], parts[1], parts[2], parts[3]);
    return fsMod.doc(fsDb, ...parts);
  };

  return {
    kind: 'firestore',
    async get(path) {
      const parts = splitPath(path);
      if (parts.length === 1) {
        const qSnap = await fsMod.getDocs(fsMod.collection(fsDb, parts[0]));
        const out = {};
        qSnap.forEach((d) => { out[d.id] = { meta: d.data() }; });
        return out;
      }
      if (parts.length === 3 && parts[2] !== 'meta' && parts[2] !== 'snap') {
        const qSnap = await fsMod.getDocs(fsMod.collection(fsDb, parts[0], parts[1], parts[2]));
        const out = {};
        qSnap.forEach((d) => { out[d.id] = d.data(); });
        return out;
      }
      const dSnap = await fsMod.getDoc(toDocRef(path));
      return dSnap.exists() ? dSnap.data() : null;
    },
    async set(path, value) {
      const clean = sanitizeFirebaseValue(value);
      const docVal = clean && typeof clean === 'object' && !Array.isArray(clean) ? clean : { value: clean };
      await fsMod.setDoc(toDocRef(path), docVal);
    },
    async update(path, patch) {
      const clean = sanitizeFirebaseValue(patch);
      await fsMod.setDoc(toDocRef(path), clean, { merge: true });
    },
    async remove(path) {
      try {
        await fsMod.deleteDoc(toDocRef(path));
      } catch (_) {}
    },
    onValue(path, cb) {
      const parts = splitPath(path);
      if (parts.length === 3 && parts[2] !== 'meta' && parts[2] !== 'snap') {
        const colRef = fsMod.collection(fsDb, parts[0], parts[1], parts[2]);
        return fsMod.onSnapshot(colRef, (qSnap) => {
          const out = {};
          qSnap.forEach((d) => { out[d.id] = d.data(); });
          cb(Object.keys(out).length ? out : null);
        });
      }
      return fsMod.onSnapshot(toDocRef(path), (dSnap) => {
        cb(dSnap.exists() ? dSnap.data() : null);
      });
    },
    async removeOnDisconnect() {},
    async cancelOnDisconnect() {}
  };
}

export class FirebaseBoomNetClient {
  constructor({ adapter = null, configResolver = resolveFirebaseConfig, roomRoot = FIREBASE_ROOM_ROOT } = {}) {
    this._injectedAdapter = adapter;
    this._configResolver = configResolver;
    this._roomRoot = roomRoot;
    this._adapter = adapter || null;

    this.session = null;
    this.isHost = false;
    this.hostRoom = null;
    this.connected = false;
    this.reconnecting = false;
    this.transport = null; // 'fb-rtdb' | 'fb-p2p' | 'fb-fs'
    this.pingMs = null;

    this.onSnapshot = null;
    this.onError = null;
    this.onStatus = null;

    this._unsubs = [];
    this._tickTimer = null;
    this._heartbeatTimer = null;
    this._pingTimer = null;
    this._snapSeq = 0;
    this._lastSnapSeqSeen = 0;
    this._tickCounter = 0;
    this._lastInputSig = '';
    this._lastInputAt = 0;
    this._inputSeq = 0;
    this._emoteSeq = 0;
    this._seenEmoteSeq = new Map();
    this._seenPingTs = new Map();
    this._peers = new Map(); // WebRTC peer map (Firestore hybrid P2P mode)
    this._guestDc = null;
    this._guestPc = null;
    this._closing = false;
    this._guestSnapCache = { grid: null, lobbyPlayers: [], mapId: '', mapName: '' };
    this._lastP2pGrid = null;
  }

  getStatus() {
    return {
      connected: this.connected,
      reconnecting: this.reconnecting,
      transport: this.transport,
      pingMs: this.pingMs
    };
  }

  _emitStatus() {
    if (typeof this.onStatus === 'function') {
      try {
        this.onStatus(this.getStatus());
      } catch (_) {}
    }
  }

  _roomPath(code, sub = '') {
    return sub ? `${this._roomRoot}/${code}/${sub}` : `${this._roomRoot}/${code}`;
  }

  isConfigured() {
    if (this._injectedAdapter) return true;
    return Boolean(this._configResolver()?.enabled);
  }

  async _ensureAdapter() {
    if (this._adapter) return this._adapter;
    const resolved = this._configResolver();
    if (!resolved?.enabled) {
      throw new Error('Chưa cấu hình Firebase — hãy điền firebaseConfig trong boom/src/firebase-config.js.');
    }
    this._adapter = await loadFirebaseRuntimeAdapter(resolved);
    return this._adapter;
  }

  async checkServer() {
    if (!this.isConfigured()) return false;
    try {
      await this._ensureAdapter();
      return true;
    } catch (_) {
      return false;
    }
  }

  async listRooms() {
    const db = await this._ensureAdapter();
    const raw = await db.get(this._roomRoot);
    if (!raw || typeof raw !== 'object') return [];
    const now = Date.now();
    const list = [];
    for (const [code, entry] of Object.entries(raw)) {
      const meta = entry?.meta || entry;
      if (!meta || typeof meta !== 'object') continue;
      if (meta.status !== 'lobby') continue;
      if (now - (Number(meta.updatedAt) || 0) > ROOM_STALE_MS) continue;
      const pCount = Number(meta.playerCount) || 0;
      if (pCount <= 0) continue;
      const safeMapIdx = Number.isInteger(meta.mapIndex) ? Math.max(0, Math.min(MAPS.length - 1, meta.mapIndex)) : 0;
      list.push({
        code: meta.code || code,
        hostName: meta.hostName || 'Phù Thủy',
        mode: VALID_MODES.has(meta.mode) ? meta.mode : 'ffa',
        mapIndex: safeMapIdx,
        mapName: MAPS[safeMapIdx]?.name || '',
        bossId: meta.bossId || getDefaultBossForMap(safeMapIdx),
        fillBots: Boolean(meta.fillBots),
        humanCount: pCount,
        players: pCount,
        maxPlayers: Number(meta.maxPlayers) || 4,
        status: meta.status
      });
    }
    list.sort((a, b) => (b.players - a.players) || a.code.localeCompare(b.code));
    return list;
  }

  async createRoom({ name, charId, mode, mapIndex, bossId, fillBots = false, balloonId, trailId }) {
    const db = await this._ensureAdapter();
    await this.leaveRoom();
    this._closing = false;

    let code = randomRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await db.get(this._roomPath(code, 'meta'));
      if (!existing || Date.now() - (Number(existing.updatedAt) || 0) > ROOM_STALE_MS) break;
      code = randomRoomCode();
    }

    const id = randomId('host');
    const token = randomId('tok');
    const safeMode = VALID_MODES.has(mode) ? mode : 'ffa';
    const safeMapIndex = Number.isInteger(mapIndex)
      ? Math.max(0, Math.min(MAPS.length - 1, mapIndex))
      : (safeMode === 'boss' ? 3 : 0);
    const safeBossId = (typeof bossId === 'string' && Object.hasOwn(BOSS_BY_ID, bossId))
      ? bossId
      : getDefaultBossForMap(safeMapIndex);

    const room = BoomEngine.createBoomRoom({
      code,
      online: true,
      host: id,
      mode: safeMode,
      mapIndex: safeMapIndex,
      bossId: safeBossId,
      fillBots: fillBots === true
    });
    const lpHost = BoomEngine.addLobbyPlayer(room, {
      id,
      token,
      name: String(name || 'Phù Thủy').trim().slice(0, 18) || 'Phù Thủy',
      charId: charId || 'harry',
      balloonId: balloonId || 'classic',
      trailId: trailId || 'none'
    });
    if (lpHost) lpHost.connected = true;

    this.session = { code, id, token };
    this.isHost = true;
    this.hostRoom = room;
    this._snapSeq = 0;
    this._seenEmoteSeq.clear();
    this._seenPingTs.clear();

    const now = Date.now();
    const meta = this._buildRoomMeta(room, now);
    const hostLobbyRec = this._serializeLobbyPlayer(lpHost, true, now);
    const initialSnap = this._buildPublishedSnapshot(room, true);

    if (db.kind === 'rtdb') {
      await db.set(this._roomPath(code), {
        meta,
        lobbyPlayers: { [id]: hostLobbyRec },
        snap: initialSnap
      });
      await db.removeOnDisconnect(this._roomPath(code));
    } else {
      await db.set(this._roomPath(code, 'meta'), meta);
      await db.set(this._roomPath(code, `lobbyPlayers/${id}`), hostLobbyRec);
      await db.set(this._roomPath(code, 'snap'), initialSnap);
    }

    this.transport = db.kind === 'rtdb' ? 'fb-rtdb' : 'fb-fs';
    this.connected = true;
    this.reconnecting = false;
    this.pingMs = 1; // Host runs local authoritative simulation
    this._emitStatus();

    this._attachHostListeners(db, code);
    this._startHostHeartbeat(db, code);

    return {
      code,
      id,
      token,
      mode: room.mode,
      mapIndex: room.mapIndex,
      bossId: room.bossId,
      fillBots: Boolean(room.fillBots),
      maxPlayers: BoomEngine.getRoomMaxPlayers(room),
      snapshot: initialSnap
    };
  }

  async joinRoom({ code, name, charId, balloonId, trailId }) {
    const db = await this._ensureAdapter();
    await this.leaveRoom();
    this._closing = false;

    const cleanCode = String(code || '').toUpperCase().trim();
    if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
      throw new Error('Mã phòng phải gồm đúng 6 ký tự chữ/số.');
    }
    const meta = await db.get(this._roomPath(cleanCode, 'meta'));
    if (!meta || Date.now() - (Number(meta.updatedAt) || 0) > ROOM_STALE_MS) {
      throw new Error('Không tìm thấy phòng hoặc phòng đã đóng. Kiểm tra lại mã 6 ký tự nhé.');
    }
    if (meta.status !== 'lobby') {
      throw new Error('Phòng đang trong trận! Đợi về sảnh rồi vào nhé.');
    }
    const existingPlayers = (await db.get(this._roomPath(cleanCode, 'lobbyPlayers'))) || {};
    const curCount = Object.keys(existingPlayers).length;
    const maxPlayers = Number(meta.maxPlayers) || 4;
    if (curCount >= maxPlayers) {
      throw new Error(`Phòng đã đủ ${maxPlayers} người chơi.`);
    }

    const id = randomId('guest');
    const token = randomId('tok');
    const safeName = String(name || `Phù Thủy ${curCount + 1}`).trim().slice(0, 18) || `Phù Thủy ${curCount + 1}`;
    const guestRec = {
      id,
      name: safeName,
      charId: charId || 'harry',
      team: curCount % 2,
      balloonId: balloonId || 'classic',
      trailId: trailId || 'none',
      isHost: false,
      joinedAt: Date.now()
    };

    this.session = { code: cleanCode, id, token };
    this.isHost = false;
    this.hostRoom = null;
    this._lastSnapSeqSeen = 0;

    await db.set(this._roomPath(cleanCode, `lobbyPlayers/${id}`), guestRec);
    await db.removeOnDisconnect(this._roomPath(cleanCode, `lobbyPlayers/${id}`));
    await db.removeOnDisconnect(this._roomPath(cleanCode, `inputs/${id}`));

    this.transport = db.kind === 'rtdb' ? 'fb-rtdb' : 'fb-fs';
    this.connected = true;
    this.reconnecting = false;
    this._emitStatus();

    const snap = (await db.get(this._roomPath(cleanCode, 'snap'))) || {
      code: cleanCode,
      host: meta.host,
      status: 'lobby',
      mode: meta.mode,
      mapIndex: meta.mapIndex,
      bossId: meta.bossId,
      fillBots: Boolean(meta.fillBots),
      maxPlayers,
      lobbyPlayers: [...Object.values(existingPlayers), guestRec]
    };

    this._attachGuestListeners(db, cleanCode, id);
    if (db.kind === 'firestore' && typeof RTCPeerConnection === 'function') {
      this._initGuestWebRtc(db, cleanCode, id).catch(() => {});
    }

    return {
      code: cleanCode,
      id,
      token,
      mode: meta.mode,
      mapIndex: meta.mapIndex,
      bossId: meta.bossId,
      fillBots: Boolean(meta.fillBots),
      maxPlayers,
      snapshot: snap
    };
  }

  _buildRoomMeta(room, now = Date.now()) {
    const humans = room.lobbyPlayers.filter((p) => !p.isBot);
    const hostPlayer = humans.find((p) => p.id === room.host) || humans[0];
    return {
      code: room.code,
      host: room.host,
      hostName: hostPlayer?.name || 'Phù Thủy',
      mode: room.mode,
      mapIndex: room.mapIndex,
      bossId: room.bossId || getDefaultBossForMap(room.mapIndex),
      fillBots: Boolean(room.fillBots),
      status: room.status,
      playerCount: humans.length,
      maxPlayers: BoomEngine.getRoomMaxPlayers(room),
      updatedAt: now
    };
  }

  _serializeLobbyPlayer(lp, isHost = false, now = Date.now()) {
    return {
      id: lp.id,
      name: lp.name || 'Phù Thủy',
      charId: lp.charId || 'harry',
      team: lp.team === 1 ? 1 : 0,
      balloonId: lp.balloonId || 'classic',
      trailId: lp.trailId || 'none',
      isHost: Boolean(isHost),
      joinedAt: lp.joinedAt || now
    };
  }

  _buildPublishedSnapshot(room, omitEvents = false) {
    const raw = BoomEngine.getSnapshot(room, false, { omitEvents });
    const clean = sanitizeFirebaseValue(raw);
    clean._seq = ++this._snapSeq;
    clean._ts = Date.now();
    return clean;
  }

  _publishHostSnapshot(db, room, { omitEvents = false, updateMeta = false, allowP2pOnly = false } = {}) {
    if (!this.isHost || !this.session || this._closing) return;
    const snap = this._buildPublishedSnapshot(room, omitEvents);

    // Deliver immediately to Host's local UI
    if (typeof this.onSnapshot === 'function') {
      this.onSnapshot(snap);
    }

    // Push compact delta over any open WebRTC DataChannels first (ultra-low latency ~20ms & tiny payload)
    let allGuestsHaveOpenDc = this._peers.size > 0;
    if (this._peers.size > 0) {
      const p2pSnap = (snap.status === 'playing' || snap.status === 'countdown') && this._lastP2pGrid && !updateMeta
        ? BoomEngine.packCompactPlayingSnapshot(snap, this._lastP2pGrid)
        : snap;
      const wire = JSON.stringify({ type: 'snapshot', snapshot: p2pSnap });
      for (const peer of this._peers.values()) {
        if (peer.dc && peer.dc.readyState === 'open') {
          try { peer.dc.send(wire); } catch (_) { allGuestsHaveOpenDc = false; }
        } else {
          allGuestsHaveOpenDc = false;
        }
      }
      if (room.grid && (snap.status === 'playing' || snap.status === 'countdown')) {
        if (!this._lastP2pGrid || this._lastP2pGrid.length !== room.grid.length) {
          this._lastP2pGrid = new Uint8Array(room.grid);
        } else {
          this._lastP2pGrid.set(room.grid);
        }
      } else {
        this._lastP2pGrid = null;
      }
    }

    const code = this.session.code;
    // When running in Firestore hybrid mode and ALL guests have live WebRTC DataChannels, skip per-tick Firestore writes!
    if (!(allowP2pOnly && db.kind === 'firestore' && allGuestsHaveOpenDc)) {
      db.set(this._roomPath(code, 'snap'), snap).catch(() => {});
    }
    if (updateMeta) {
      db.update(this._roomPath(code, 'meta'), this._buildRoomMeta(room, Date.now())).catch(() => {});
    }
  }

  _attachHostListeners(db, code) {
    // 1. Lobby Players changes (joins, leaves, character/team/cosmetic updates)
    const uLobby = db.onValue(this._roomPath(code, 'lobbyPlayers'), (val) => {
      if (!this.isHost || !this.hostRoom || this._closing) return;
      const mapObj = val && typeof val === 'object' ? val : {};
      const room = this.hostRoom;
      const maxPlayers = BoomEngine.getRoomMaxPlayers(room);
      const sorted = Object.values(mapObj)
        .filter((p) => p && typeof p.id === 'string')
        .sort((a, b) => (a.id === room.host ? -1 : b.id === room.host ? 1 : (a.joinedAt || 0) - (b.joinedAt || 0)))
        .slice(0, maxPlayers);

      const existingById = new Map(room.lobbyPlayers.map((p) => [p.id, p]));
      const nextLobby = [];
      for (const rec of sorted) {
        const prev = existingById.get(rec.id);
        if (prev) {
          prev.name = String(rec.name || prev.name).slice(0, 18);
          prev.charId = rec.charId || prev.charId;
          prev.team = rec.team === 1 ? 1 : 0;
          prev.balloonId = rec.balloonId || prev.balloonId || 'classic';
          prev.trailId = rec.trailId || prev.trailId || 'none';
          prev.connected = true;
          nextLobby.push(prev);
        } else {
          const added = BoomEngine.addLobbyPlayer(room, {
            id: rec.id,
            token: rec.id,
            name: String(rec.name || 'Phù Thủy').slice(0, 18),
            charId: rec.charId || 'harry',
            balloonId: rec.balloonId || 'classic',
            trailId: rec.trailId || 'none'
          });
          if (added) {
            added.team = rec.team === 1 ? 1 : 0;
            added.connected = true;
            added.joinedAt = rec.joinedAt || Date.now();
            nextLobby.push(added);
          }
        }
      }
      room.lobbyPlayers = nextLobby;
      // Sync live match player connection flags if someone left mid-match
      const activeIds = new Set(nextLobby.map((p) => p.id));
      for (const mp of room.players || []) {
        if (!mp.isBot && !activeIds.has(mp.id)) {
          mp.connected = false;
        }
      }
      if (room.status === 'lobby') {
        BoomEngine.syncRoomLayout(room);
      }
      this._publishHostSnapshot(db, room, { omitEvents: true, updateMeta: true });
    });
    this._unsubs.push(uLobby);

    // 2. Guest inputs stream
    const uInputs = db.onValue(this._roomPath(code, 'inputs'), (val) => {
      if (!this.isHost || !this.hostRoom || !val || typeof val !== 'object') return;
      const room = this.hostRoom;
      if (room.status !== 'playing' && room.status !== 'countdown') return;
      for (const [pid, inp] of Object.entries(val)) {
        if (pid === this.session?.id || !inp || typeof inp !== 'object') continue;
        BoomEngine.setPlayerInput(room, pid, sanitizeInputPayload(inp));
      }
    });
    this._unsubs.push(uInputs);

    // 3. Guest quick emotes stream
    const uEmotes = db.onValue(this._roomPath(code, 'emotes'), (val) => {
      if (!this.isHost || !this.hostRoom || !val || typeof val !== 'object') return;
      const room = this.hostRoom;
      if (room.status !== 'playing' && room.status !== 'countdown') return;
      let triggeredAny = false;
      for (const [pid, em] of Object.entries(val)) {
        if (!em || typeof em.emoteId !== 'string' || !Object.hasOwn(EMOTE_BY_ID, em.emoteId)) continue;
        const seq = Number(em.seq) || 0;
        if (seq <= (this._seenEmoteSeq.get(pid) || 0)) continue;
        this._seenEmoteSeq.set(pid, seq);
        if (BoomEngine.triggerEmote(room, pid, em.emoteId)) {
          triggeredAny = true;
        }
      }
      if (triggeredAny) {
        this._publishHostSnapshot(db, room, { omitEvents: false });
      }
    });
    this._unsubs.push(uEmotes);

    // 4. Guest RTT ping echo
    const uPings = db.onValue(this._roomPath(code, 'pings'), (val) => {
      if (!this.isHost || !val || typeof val !== 'object') return;
      for (const [pid, rec] of Object.entries(val)) {
        if (!rec || typeof rec.ts !== 'number') continue;
        if (rec.pong === rec.ts || this._seenPingTs.get(pid) === rec.ts) continue;
        this._seenPingTs.set(pid, rec.ts);
        db.update(this._roomPath(code, `pings/${pid}`), { pong: rec.ts }).catch(() => {});
      }
    });
    this._unsubs.push(uPings);

    // 5. WebRTC signaling listener for Firestore-only hybrid mode
    if (db.kind === 'firestore' && typeof RTCPeerConnection === 'function') {
      const uSig = db.onValue(this._roomPath(code, 'signals'), (val) => {
        if (!this.isHost || !val || typeof val !== 'object') return;
        for (const [guestId, sig] of Object.entries(val)) {
          if (!sig || !sig.offer || this._peers.has(guestId)) continue;
          this._acceptGuestWebRtc(db, code, guestId, sig).catch(() => {});
        }
      });
      this._unsubs.push(uSig);
    }
  }

  _startHostHeartbeat(db, code) {
    this._stopHostHeartbeat();
    this._heartbeatTimer = setInterval(() => {
      if (!this.isHost || !this.hostRoom || this._closing) return;
      db.update(this._roomPath(code, 'meta'), this._buildRoomMeta(this.hostRoom, Date.now())).catch(() => {});
    }, HEARTBEAT_MS);
  }

  _stopHostHeartbeat() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
  }

  _startHostTickLoop(db) {
    this._stopHostTickLoop();
    this._tickCounter = 0;
    this._tickTimer = setInterval(() => {
      const room = this.hostRoom;
      if (!this.isHost || !room || this._closing) {
        this._stopHostTickLoop();
        return;
      }
      if (room.status !== 'playing' && room.status !== 'countdown') {
        this._stopHostTickLoop();
        return;
      }
      const prevStatus = room.status;
      BoomEngine.tick(room, BoomEngine.DT);
      this._tickCounter += 1;

      const statusChanged = room.status !== prevStatus;
      const hasImportantEvents = (room.events?.length || 0) > 0;
      const everyTicks = db.kind === 'rtdb'
        ? RTDB_SNAP_EVERY_TICKS
        : (this._peers.size > 0 ? P2P_SNAP_EVERY_TICKS : FIRESTORE_FALLBACK_SNAP_EVERY_TICKS);

      if (statusChanged || hasImportantEvents || this._tickCounter % everyTicks === 0) {
        this._publishHostSnapshot(db, room, {
          omitEvents: false,
          updateMeta: statusChanged,
          allowP2pOnly: !statusChanged && !hasImportantEvents
        });
      }
      if (room.status === 'finished') {
        this._stopHostTickLoop();
      }
    }, HOST_TICK_MS);
  }

  _stopHostTickLoop() {
    if (this._tickTimer) {
      clearInterval(this._tickTimer);
      this._tickTimer = null;
    }
  }

  _attachGuestListeners(db, code, myId) {
    const uSnap = db.onValue(this._roomPath(code, 'snap'), (snap) => {
      if (this.isHost || this._closing) return;
      if (!snap) {
        if (typeof this.onSnapshot === 'function') {
          this.onSnapshot({ code, status: 'closed' });
        }
        return;
      }
      this._deliverGuestSnapshot(snap);
    });
    this._unsubs.push(uSnap);

    const uPing = db.onValue(this._roomPath(code, `pings/${myId}`), (rec) => {
      if (!rec || typeof rec.ts !== 'number' || rec.pong !== rec.ts) return;
      this.pingMs = Math.max(1, Math.round(Date.now() - rec.ts));
      this._emitStatus();
    });
    this._unsubs.push(uPing);

    if (this._pingTimer) clearInterval(this._pingTimer);
    const sendPing = () => {
      if (this.isHost || !this.session || this._closing) return;
      const ts = Date.now();
      if (this._guestDc && this._guestDc.readyState === 'open') {
        try {
          this._guestDc.send(JSON.stringify({ type: 'ping', ts }));
          return;
        } catch (_) {}
      }
      db.set(this._roomPath(code, `pings/${myId}`), { ts, pong: 0 }).catch(() => {});
    };
    sendPing();
    this._pingTimer = setInterval(sendPing, PING_INTERVAL_MS);
  }

  _deliverGuestSnapshot(rawSnap) {
    const seq = Number(rawSnap?._seq) || 0;
    if (seq > 0 && seq < this._lastSnapSeqSeen && rawSnap.status !== 'closed') return;
    if (seq > 0) this._lastSnapSeqSeen = seq;
    const snap = BoomEngine.hydrateCompactSnapshot(rawSnap, this._guestSnapCache);
    if (typeof this.onSnapshot === 'function') {
      this.onSnapshot(snap);
    }
  }

  // Optional WebRTC DataChannel acceleration for Firestore-only deployments (cuts latency to ~20ms & saves Firestore writes!)
  async _initGuestWebRtc(db, code, myId) {
    const pc = new RTCPeerConnection({ iceServers: STUN_SERVERS });
    this._guestPc = pc;
    const dc = pc.createDataChannel('boom-game', { ordered: false, maxRetransmits: 0 });
    this._guestDc = dc;

    dc.onopen = () => {
      this.transport = 'fb-p2p';
      this._emitStatus();
    };
    dc.onclose = () => {
      if (this.transport === 'fb-p2p') {
        this.transport = 'fb-fs';
        this._emitStatus();
      }
    };
    dc.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'snapshot' && msg.snapshot) {
          this._deliverGuestSnapshot(msg.snapshot);
        } else if (msg.type === 'pong' && typeof msg.ts === 'number') {
          this.pingMs = Math.max(1, Math.round(Date.now() - msg.ts));
          this._emitStatus();
        }
      } catch (_) {}
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this._waitForIceGathering(pc, 1800);
    await db.set(this._roomPath(code, `signals/${myId}`), {
      offer: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
      ts: Date.now()
    });

    const uAns = db.onValue(this._roomPath(code, `signals/${myId}`), async (sig) => {
      if (!sig?.answer || pc.currentRemoteDescription) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sig.answer));
      } catch (_) {}
    });
    this._unsubs.push(uAns);
  }

  async _acceptGuestWebRtc(db, code, guestId, sig) {
    const pc = new RTCPeerConnection({ iceServers: STUN_SERVERS });
    const entry = { pc, dc: null };
    this._peers.set(guestId, entry);

    pc.ondatachannel = (ev) => {
      entry.dc = ev.channel;
      ev.channel.onmessage = (msgEv) => {
        try {
          const msg = JSON.parse(msgEv.data);
          if (msg.type === 'input' && this.hostRoom) {
            BoomEngine.setPlayerInput(this.hostRoom, guestId, sanitizeInputPayload(msg.input));
          } else if (msg.type === 'emote' && this.hostRoom && typeof msg.emoteId === 'string' && Object.hasOwn(EMOTE_BY_ID, msg.emoteId)) {
            if (BoomEngine.triggerEmote(this.hostRoom, guestId, msg.emoteId)) {
              this._publishHostSnapshot(db, this.hostRoom, { omitEvents: false });
            }
          } else if (msg.type === 'ping') {
            ev.channel.send(JSON.stringify({ type: 'pong', ts: msg.ts }));
          }
        } catch (_) {}
      };
      ev.channel.onclose = () => {
        if (this._peers.get(guestId) === entry) this._peers.delete(guestId);
      };
    };

    await pc.setRemoteDescription(new RTCSessionDescription(sig.offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this._waitForIceGathering(pc, 1800);
    await db.update(this._roomPath(code, `signals/${guestId}`), {
      answer: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }
    });
  }

  _waitForIceGathering(pc, timeoutMs = 1800) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(t);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      };
      const onState = () => {
        if (pc.iceGatheringState === 'complete') done();
      };
      const t = setTimeout(done, timeoutMs);
      pc.addEventListener('icegatheringstatechange', onState);
    });
  }

  async selectChar(charId, name, team, { balloonId, trailId } = {}) {
    if (!this.session) return;
    const db = await this._ensureAdapter();
    const { code, id } = this.session;
    const patch = {};
    if (typeof charId === 'string' && charId) patch.charId = charId;
    if (typeof name === 'string' && name.trim()) patch.name = name.trim().slice(0, 18);
    if (team === 0 || team === 1) patch.team = team;
    if (typeof balloonId === 'string' && balloonId) patch.balloonId = balloonId;
    if (typeof trailId === 'string' && trailId) patch.trailId = trailId;
    await db.update(this._roomPath(code, `lobbyPlayers/${id}`), patch);

    if (this.isHost && this.hostRoom) {
      const lp = this.hostRoom.lobbyPlayers.find((p) => p.id === id);
      if (lp) Object.assign(lp, patch);
      this._publishHostSnapshot(db, this.hostRoom, { omitEvents: true, updateMeta: true });
    }
    return { ok: true };
  }

  async updateSettings(settings = {}) {
    if (!this.session || !this.isHost || !this.hostRoom) {
      throw new Error('Chỉ chủ phòng mới có thể đổi cài đặt phòng.');
    }
    const db = await this._ensureAdapter();
    const room = this.hostRoom;
    if (room.status !== 'lobby') {
      throw new Error('Chỉ chỉnh cài đặt khi đang ở sảnh chờ.');
    }
    const prevMap = room.mapIndex;
    const nextMode = VALID_MODES.has(settings.mode) ? settings.mode : room.mode;
    const nextMap = Number.isInteger(settings.mapIndex)
      ? Math.max(0, Math.min(MAPS.length - 1, settings.mapIndex))
      : room.mapIndex;
    const nextMax = BoomEngine.getRoomMaxPlayers({ mode: nextMode, mapIndex: nextMap });
    const humans = room.lobbyPlayers.filter((p) => !p.isBot);
    if (humans.length > nextMax) {
      throw new Error(`Phòng đang có ${humans.length} người chơi, không thể thu nhỏ xuống ${nextMax} người.`);
    }
    room.mode = nextMode;
    room.mapIndex = nextMap;
    if (typeof settings.fillBots === 'boolean') {
      room.fillBots = settings.fillBots;
    }
    if (typeof settings.bossId === 'string' && Object.hasOwn(BOSS_BY_ID, settings.bossId)) {
      room.bossId = settings.bossId;
    } else if (nextMap !== prevMap) {
      room.bossId = getDefaultBossForMap(nextMap);
    }
    BoomEngine.syncRoomLayout(room);
    this._publishHostSnapshot(db, room, { omitEvents: true, updateMeta: true });
    return { ok: true, maxPlayers: nextMax, bossId: room.bossId, fillBots: Boolean(room.fillBots) };
  }

  async startMatch() {
    if (!this.session || !this.isHost || !this.hostRoom) {
      throw new Error('Chỉ chủ phòng mới có thể bắt đầu trận.');
    }
    const db = await this._ensureAdapter();
    const room = this.hostRoom;
    if (room.status === 'playing' || room.status === 'countdown') {
      throw new Error('Trận đấu đang diễn ra.');
    }
    room.lobbyPlayers = room.lobbyPlayers.filter((p) => !p.isBot);
    if (room.mode !== 'boss' && !room.fillBots && room.lobbyPlayers.length < 2) {
      throw new Error('Cần tối thiểu 2 người chơi để đấu đối kháng, hoặc Chủ phòng bấm "＋ Thêm Bot AI" trước khi bắt đầu.');
    }
    BoomEngine.startMatch(room, { mode: room.mode, mapIndex: room.mapIndex, bossId: room.bossId });
    this._publishHostSnapshot(db, room, { omitEvents: true, updateMeta: true });
    this._startHostTickLoop(db);
    return { ok: true, status: room.status, snapshot: this._buildPublishedSnapshot(room, true) };
  }

  async backToLobby() {
    if (!this.session || !this.isHost || !this.hostRoom) {
      throw new Error('Chỉ chủ phòng mới có thể đưa phòng về sảnh.');
    }
    const db = await this._ensureAdapter();
    const room = this.hostRoom;
    this._stopHostTickLoop();
    room.lobbyPlayers = room.lobbyPlayers.filter((p) => !p.isBot);
    room.players = [];
    room.bombs = [];
    room.splashes = [];
    room.items = [];
    room.thrownBombs = [];
    room.darts = [];
    room.fallingBlocks = [];
    room.events = [];
    room.boss = null;
    room.winnerTeam = null;
    room.winnerText = '';
    room.matchTime = 0;
    room.tickCount = 0;
    room.status = 'lobby';
    BoomEngine.syncRoomLayout(room);
    this._publishHostSnapshot(db, room, { omitEvents: true, updateMeta: true });
    return { ok: true };
  }

  async sendEmote(emoteId) {
    if (!this.session || !emoteId || !Object.hasOwn(EMOTE_BY_ID, emoteId)) return;
    const db = await this._ensureAdapter();
    if (this.isHost && this.hostRoom) {
      if (BoomEngine.triggerEmote(this.hostRoom, this.session.id, emoteId)) {
        this._publishHostSnapshot(db, this.hostRoom, { omitEvents: false });
      }
      return { ok: true, transport: this.transport };
    }
    if (this._guestDc && this._guestDc.readyState === 'open') {
      try {
        this._guestDc.send(JSON.stringify({ type: 'emote', emoteId }));
        return { ok: true, transport: 'fb-p2p' };
      } catch (_) {}
    }
    this._emoteSeq += 1;
    await db.set(this._roomPath(this.session.code, `emotes/${this.session.id}`), {
      emoteId,
      seq: this._emoteSeq,
      ts: Date.now()
    });
    return { ok: true, transport: this.transport };
  }

  sendInput(input) {
    if (!this.session || !input) return;
    const clean = sanitizeInputPayload(input);
    if (this.isHost && this.hostRoom) {
      if (this.hostRoom.status === 'playing' || this.hostRoom.status === 'countdown') {
        BoomEngine.setPlayerInput(this.hostRoom, this.session.id, clean);
      }
      return;
    }

    const sig =
      `${clean.up ? 1 : 0}${clean.down ? 1 : 0}${clean.left ? 1 : 0}${clean.right ? 1 : 0}` +
      `${clean.bomb ? 1 : 0}${clean.needle ? 1 : 0}${clean.dart ? 1 : 0}` +
      `${clean.ultimate ? 1 : 0}${clean.remote ? 1 : 0}${clean.throwBomb ? 1 : 0}`;
    const now = nowMs();
    const dcOpen = Boolean(this._guestDc && this._guestDc.readyState === 'open');
    const throttleMs = dcOpen ? 160 : 180;
    if (sig === this._lastInputSig && now - this._lastInputAt < throttleMs) return;
    this._lastInputSig = sig;
    this._lastInputAt = now;

    if (dcOpen) {
      try {
        this._guestDc.send(JSON.stringify({ type: 'input', input: clean }));
        return;
      } catch (_) {}
    }

    if (!this._adapter) return;
    this._inputSeq += 1;
    this._adapter.set(this._roomPath(this.session.code, `inputs/${this.session.id}`), {
      ...clean,
      seq: this._inputSeq,
      ts: Date.now()
    }).catch(() => {});
  }

  closeStream() {
    this._stopHostTickLoop();
    this._stopHostHeartbeat();
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
    for (const unsub of this._unsubs) {
      try { if (typeof unsub === 'function') unsub(); } catch (_) {}
    }
    this._unsubs = [];

    for (const peer of this._peers.values()) {
      try { peer.dc?.close(); } catch (_) {}
      try { peer.pc?.close(); } catch (_) {}
    }
    this._peers.clear();

    try { this._guestDc?.close(); } catch (_) {}
    try { this._guestPc?.close(); } catch (_) {}
    this._guestDc = null;
    this._guestPc = null;

    this.connected = false;
    this.reconnecting = false;
    this.transport = null;
    this.pingMs = null;
    this._lastInputSig = '';
    this._lastInputAt = 0;
    this._lastP2pGrid = null;
    this._guestSnapCache = { grid: null, lobbyPlayers: [], mapId: '', mapName: '' };
    this._emitStatus();
  }

  async leaveRoom() {
    const sess = this.session;
    const wasHost = this.isHost;
    this._closing = true;
    this.session = null;
    this.isHost = false;
    this.hostRoom = null;
    this.closeStream();

    if (!sess || !this._adapter) return;
    const db = this._adapter;
    try {
      if (wasHost) {
        await db.cancelOnDisconnect(this._roomPath(sess.code));
        await db.set(this._roomPath(sess.code, 'snap'), { code: sess.code, status: 'closed', _ts: Date.now() }).catch(() => {});
        await db.remove(this._roomPath(sess.code));
        if (db.kind === 'firestore') {
          await db.remove(this._roomPath(sess.code, 'meta'));
          await db.remove(this._roomPath(sess.code, 'snap'));
        }
      } else {
        await db.cancelOnDisconnect(this._roomPath(sess.code, `lobbyPlayers/${sess.id}`));
        await db.cancelOnDisconnect(this._roomPath(sess.code, `inputs/${sess.id}`));
        await db.remove(this._roomPath(sess.code, `lobbyPlayers/${sess.id}`));
        await db.remove(this._roomPath(sess.code, `inputs/${sess.id}`));
        await db.remove(this._roomPath(sess.code, `emotes/${sess.id}`));
        await db.remove(this._roomPath(sess.code, `pings/${sess.id}`));
      }
    } catch (_) {}
  }
}
