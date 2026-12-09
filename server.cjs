const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const BoomEngine = require('./boom/shared/boom-engine.mjs');
const { BOSS_BY_ID, getDefaultBossForMap, EMOTE_BY_ID } = require('./boom/shared/catalog.mjs');
const { MAPS } = require('./boom/shared/maps.mjs');
const StoreCatalog = require('./boom/shared/store-catalog.mjs');

const boomRooms = new Map();
const boomStreams = new Map();
const boomSockets = new Map();
const ipRateBuckets = new Map();
const PORT = Number(process.env.PORT || 3017);
const SERVER_VERSION = '17.4.0';
const VALID_MODES = new Set(['ffa', 'team', 'boss', 'royale']);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_PAYLOAD = 8192;
const MAX_WS_FRAG_CHUNKS = 64;
const MAX_WS_CONTROL_PAYLOAD = 125;
const MAX_WS_BACKPRESSURE_SKIP = 256 * 1024;
const MAX_WS_BACKPRESSURE_KILL = 1024 * 1024;
const MAX_ROOMS_GLOBAL = 200;
const MAX_ROOMS_PER_IP = Number(process.env.MAX_ROOMS_PER_IP || 8);
const MAX_RATE_BUCKETS = 4096;
const MAX_STORE_SESSIONS = 4096;
const CREATE_RATE_WINDOW_MS = 60000;
const CREATE_RATE_LIMIT = Number(process.env.CREATE_RATE_LIMIT || 40);
const JOIN_RATE_LIMIT = Number(process.env.JOIN_RATE_LIMIT || 40);
const SELECT_RATE_LIMIT = Number(process.env.SELECT_RATE_LIMIT || 40);
const SETTINGS_RATE_LIMIT = Number(process.env.SETTINGS_RATE_LIMIT || 30);
const START_RATE_LIMIT = Number(process.env.START_RATE_LIMIT || 20);
const LOBBY_RATE_LIMIT = Number(process.env.LOBBY_RATE_LIMIT || 15);
const INPUT_RATE_LIMIT = Number(process.env.INPUT_RATE_LIMIT || 1800);
const EMOTE_RATE_LIMIT = Number(process.env.EMOTE_RATE_LIMIT || 30);
const CLAIM_MATCH_RATE_LIMIT = Number(process.env.CLAIM_MATCH_RATE_LIMIT || 12);
const SESSION_RATE_LIMIT = Number(process.env.SESSION_RATE_LIMIT || 30);
const BUY_RATE_LIMIT = Number(process.env.BUY_RATE_LIMIT || 30);
const TOPUP_RATE_LIMIT = Number(process.env.TOPUP_RATE_LIMIT || 12);
const REWARD_RATE_LIMIT = Number(process.env.REWARD_RATE_LIMIT || 8);
const MAX_CLAIMED_REWARD_KEYS = 4096;
const claimedRewardKeys = new Map();
const sessionLedgers = new Map();
const REWARD_CAPS_BY_KIND = Object.freeze({
  match: 600,
  checkin: 900,
  quest: 200,
  quest_bonus: 250
});
const DAILY_OFFLINE_MATCH_CAP = 1200;
const OFFLINE_MATCH_COOLDOWN_MS = 15000;
const ONLINE_MATCH_CLAIM_COOLDOWN_MS = 8000;
const MIN_REWARD_MATCH_SEC = Number(process.env.MIN_REWARD_MATCH_SEC || 10);
const WS_MSG_RATE_LIMIT_PER_SEC = 90;
const WS_PING_INTERVAL_MS = 20000;
const WS_STALE_TIMEOUT_MS = 45000;
const GHOST_PLAYER_TTL_MS = Number(process.env.GHOST_PLAYER_TTL_MS || 15000);
const ORPHAN_ROOM_TTL_MS = 30000;
const IDLE_ROOM_TTL_MS = 600000;

function isDemoTopupAllowed() {
  return process.env.ALLOW_DEMO_TOPUP !== '0' && process.env.ALLOW_DEMO_TOPUP !== 'false';
}

function utcDateKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

function getOrCreateSessionLedger(sid, now = Date.now()) {
  const existing = sessionLedgers.get(sid);
  const today = utcDateKey(now);
  if (existing) {
    sessionLedgers.delete(sid); // Refresh O(1) LRU order
    if (existing.dailyDate !== today) {
      existing.dailyDate = today;
      existing.checkinClaimed = false;
      existing.questsClaimed = 0;
      existing.bonusClaimed = false;
      existing.offlineMatchGalleons = 0;
    }
    sessionLedgers.set(sid, existing);
    return existing;
  }
  if (sessionLedgers.size >= MAX_STORE_SESSIONS) {
    const oldest = sessionLedgers.keys().next().value;
    if (oldest !== undefined) sessionLedgers.delete(oldest);
  }
  const fresh = {
    rev: 0,
    latestState: null,
    dailyDate: today,
    checkinClaimed: false,
    questsClaimed: 0,
    bonusClaimed: false,
    offlineMatchGalleons: 0,
    lastOfflineMatchAt: 0,
    lastOnlineMatchAt: 0
  };
  sessionLedgers.set(sid, fresh);
  return fresh;
}

const ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

// Server-side HMAC-SHA256 signing key for Store Entitlement Proofs (enforces 4-starter lock online!)
const STORE_SIGNING_SECRET = process.env.STORE_SECRET || crypto.randomBytes(32).toString('hex');

function signStoreState(storeState, sid = null, rev = null) {
  const norm = StoreCatalog.normalizeStoreState(storeState);
  const sessionId = (typeof sid === 'string' && /^[a-f0-9]{16,32}$/.test(sid))
    ? sid
    : crypto.randomBytes(8).toString('hex');
  const ledger = getOrCreateSessionLedger(sessionId);
  const nextRev = Number.isInteger(rev) && rev >= 0 ? Math.max(rev, ledger.rev) : ledger.rev;
  ledger.rev = nextRev;
  ledger.latestState = norm;
  const payloadObj = { ...norm, sid: sessionId, rev: nextRev };
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', STORE_SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyStoreTokenDetails(token, { enforceLatestRev = true } = {}) {
  if (typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot >= token.length - 1) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (payload.length > 4096 || sig.length > 128) return null;
  const expected = crypto.createHmac('sha256', STORE_SIGNING_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const sid = (typeof parsed?.sid === 'string' && /^[a-f0-9]{16,32}$/.test(parsed.sid))
      ? parsed.sid
      : crypto.randomBytes(8).toString('hex');
    const rev = Number.isInteger(parsed?.rev) && parsed.rev >= 0 ? parsed.rev : 0;
    const ledger = sessionLedgers.get(sid);
    // Fail CLOSED on evicted/post-restart rev > 0 tokens so evicted rev=N tokens can NEVER be replayed N+1 times!
    const evicted = Boolean(enforceLatestRev && rev > 0 && !ledger);
    const stale = Boolean(enforceLatestRev && (evicted || (ledger && rev < ledger.rev)));
    return {
      state: StoreCatalog.normalizeStoreState(parsed),
      sid,
      rev,
      stale,
      evicted,
      latestState: ledger?.latestState || null,
      latestRev: ledger ? ledger.rev : 0
    };
  } catch (_) {
    return null;
  }
}

function verifyStoreToken(token) {
  const details = verifyStoreTokenDetails(token, { enforceLatestRev: true });
  return details && !details.stale ? details.state : null;
}

function normalizeIpKey(rawAddr) {
  const ip = String(rawAddr || '127.0.0.1').replace(/^::ffff:/i, '').split('%')[0];
  if (!ip.includes(':')) return ip;
  // Normalize IPv6 to /64 prefix so a single IPv6 /64 allocation cannot spray-churn LRU rate/session buckets
  const halves = ip.split('::');
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length > 1 && halves[1] ? halves[1].split(':') : [];
  const missing = Math.max(0, 8 - left.length - right.length);
  const full = [...left, ...Array(missing).fill('0'), ...right].slice(0, 8);
  return `${full.slice(0, 4).map((g) => g.padStart(4, '0').toLowerCase()).join(':')}::/64`;
}

function getClientIp(req) {
  return normalizeIpKey(req?.socket?.remoteAddress || '127.0.0.1');
}

function isValidWsCloseCode(code) {
  if (!Number.isInteger(code)) return false;
  if (code >= 1000 && code <= 1011) {
    return code !== 1004 && code !== 1005 && code !== 1006;
  }
  return code >= 3000 && code <= 4999;
}

function isOriginAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients / same-origin direct requests without Origin
  if (ALLOWED_ORIGINS.has(origin)) return true;
  const host = req.headers.host;
  if (!host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch (_) {
    return false;
  }
}

function applySecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(req)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Store-Token');
  res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,OPTIONS');
}

const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.mjs', '.json', '.webmanifest', '.svg']);
const MAX_STATIC_CACHE_ENTRIES = 160;
const staticCompressedCache = new Map();

function pickContentEncoding(req) {
  const raw = String(req?.headers?.['accept-encoding'] || '').toLowerCase();
  if (!raw) return 'identity';
  if (
    typeof zlib.brotliCompressSync === 'function' &&
    /\bbr\b/.test(raw) &&
    !/\bbr\s*;\s*q\s*=\s*0(?:\.0+)?\b/.test(raw)
  ) {
    return 'br';
  }
  if (/\bgzip\b/.test(raw) && !/\bgzip\s*;\s*q\s*=\s*0(?:\.0+)?\b/.test(raw)) {
    return 'gzip';
  }
  return 'identity';
}

function mergeVaryHeader(res, token) {
  const cur = res.getHeader('Vary');
  if (!cur) {
    res.setHeader('Vary', token);
    return;
  }
  const list = String(cur).split(',').map((s) => s.trim()).filter(Boolean);
  if (!list.some((v) => v.toLowerCase() === token.toLowerCase())) {
    list.push(token);
    res.setHeader('Vary', list.join(', '));
  }
}

function getCompressedStaticBuffer(fullPath, stat, encoding) {
  const key = `${fullPath}|${Math.floor(stat.mtimeMs)}|${stat.size}|${encoding}`;
  const cached = staticCompressedCache.get(key);
  if (cached) {
    staticCompressedCache.delete(key);
    staticCompressedCache.set(key, cached);
    return cached;
  }
  const rawBuf = fs.readFileSync(fullPath);
  let outBuf = rawBuf;
  let outEnc = 'identity';
  if (encoding === 'br' && rawBuf.length >= 256) {
    const brBuf = zlib.brotliCompressSync(rawBuf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 }
    });
    if (brBuf.length < rawBuf.length) {
      outBuf = brBuf;
      outEnc = 'br';
    }
  } else if (encoding === 'gzip' && rawBuf.length >= 256) {
    const gzBuf = zlib.gzipSync(rawBuf, { level: 6 });
    if (gzBuf.length < rawBuf.length) {
      outBuf = gzBuf;
      outEnc = 'gzip';
    }
  }
  const entry = { buf: outBuf, encoding: outEnc };
  if (staticCompressedCache.size >= MAX_STATIC_CACHE_ENTRIES) {
    const oldest = staticCompressedCache.keys().next().value;
    if (oldest !== undefined) staticCompressedCache.delete(oldest);
  }
  staticCompressedCache.set(key, entry);
  return entry;
}

const json = (req, res, status, value) => {
  applySecurityHeaders(req, res);
  const rawBuf = Buffer.from(JSON.stringify(value), 'utf8');
  let outBuf = rawBuf;
  let outEnc = 'identity';
  if (rawBuf.length >= 512) {
    const enc = pickContentEncoding(req);
    if (enc === 'br') {
      const brBuf = zlib.brotliCompressSync(rawBuf, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
      });
      if (brBuf.length < rawBuf.length) {
        outBuf = brBuf;
        outEnc = 'br';
      }
    } else if (enc === 'gzip') {
      const gzBuf = zlib.gzipSync(rawBuf, { level: 4 });
      if (gzBuf.length < rawBuf.length) {
        outBuf = gzBuf;
        outEnc = 'gzip';
      }
    }
  }
  mergeVaryHeader(res, 'Accept-Encoding');
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(outBuf.length)
  };
  if (outEnc !== 'identity') headers['Content-Encoding'] = outEnc;
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? undefined : outBuf);
};

function checkRateLimitKey(key, limit, now = Date.now()) {
  let bucket = ipRateBuckets.get(key);
  if (bucket) {
    ipRateBuckets.delete(key); // O(1) LRU recency refresh
    if (now - bucket.windowStart >= CREATE_RATE_WINDOW_MS) {
      bucket = { windowStart: now, count: 0 };
    }
  } else {
    // Hard-capped O(1) LRU eviction — eliminates unbounded RAM & O(N^2) IPv6 spray DoS
    if (ipRateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = ipRateBuckets.keys().next().value;
      if (oldestKey !== undefined) ipRateBuckets.delete(oldestKey);
    }
    bucket = { windowStart: now, count: 0 };
  }
  bucket.count += 1;
  ipRateBuckets.set(key, bucket);
  return bucket.count <= limit;
}

function checkCreateRateLimit(ip, now = Date.now()) {
  return checkRateLimitKey(`create:${ip}`, CREATE_RATE_LIMIT, now);
}

function hasRewardKey(rewardKey, now = Date.now()) {
  const existing = claimedRewardKeys.get(rewardKey);
  if (existing === undefined) return false;
  if (now - existing < 86400000) return true;
  claimedRewardKeys.delete(rewardKey);
  return false;
}

function recordRewardKeyOnce(rewardKey, now = Date.now()) {
  if (hasRewardKey(rewardKey, now)) return false;
  // Strict O(1) bounded LRU eviction (never scans full map & never grows unbounded!)
  if (claimedRewardKeys.size >= MAX_CLAIMED_REWARD_KEYS) {
    const oldestKey = claimedRewardKeys.keys().next().value;
    if (oldestKey !== undefined) claimedRewardKeys.delete(oldestKey);
  }
  claimedRewardKeys.set(rewardKey, now);
  return true;
}

function countRoomsForIp(ip) {
  let count = 0;
  for (const r of boomRooms.values()) {
    if (r._creatorIp === ip) count += 1;
  }
  return count;
}

function extractRawStoreToken(req, body) {
  return (body && typeof body.storeToken === 'string' && body.storeToken)
    || (typeof req.headers['x-store-token'] === 'string' ? req.headers['x-store-token'] : '');
}

function resolveAuthorizedEntitlements(req, body) {
  const verified = verifyStoreToken(extractRawStoreToken(req, body));
  return verified || StoreCatalog.createDefaultStoreState();
}

function resolveAuthorizedCharId(storeState, requestedCharId) {
  if (typeof requestedCharId === 'string' && StoreCatalog.isCharacterUnlocked(storeState, requestedCharId)) {
    return requestedCharId;
  }
  return StoreCatalog.STARTER_CHAR_IDS[0];
}

function resolveAuthorizedCosmetics(storeState, body, fallback = null) {
  const reqBalloon = typeof body?.balloonId === 'string'
    ? body.balloonId
    : (fallback?.balloonId || StoreCatalog.DEFAULT_BALLOON_ID);
  const reqTrail = typeof body?.trailId === 'string'
    ? body.trailId
    : (fallback?.trailId || StoreCatalog.DEFAULT_TRAIL_ID);
  // ALWAYS re-validate BOTH slots against the single submitted storeToken (prevents forked-token double-spend!)
  const balloonId = StoreCatalog.resolveEquippedBalloonId(storeState, reqBalloon);
  const trailId = StoreCatalog.resolveEquippedTrailId(storeState, reqTrail);
  return { balloonId, trailId };
}

function extractBearerToken(req, fallback) {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  return fallback;
}

function wsEncodeFrame(opcode, payloadBuf = Buffer.alloc(0)) {
  const buf = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf);
  const len = buf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return len ? Buffer.concat([header, buf]) : header;
}

function wsSendJson(socket, obj) {
  if (!socket || socket.destroyed || !socket.writable) return false;
  if (socket.writableLength > MAX_WS_BACKPRESSURE_SKIP) return false;
  try {
    socket.write(wsEncodeFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
    return true;
  } catch (_) {
    return false;
  }
}

function wsCloseSocket(socket, code = 1000, onClose = null) {
  if (typeof onClose === 'function') {
    try { onClose(); } catch (_) {}
  }
  if (!socket || socket.destroyed) return;
  try {
    if (socket.writable) {
      const payload = Buffer.allocUnsafe(2);
      payload.writeUInt16BE(code, 0);
      socket.end(wsEncodeFrame(0x8, payload));
      const forceTimer = setTimeout(() => {
        try { if (!socket.destroyed) socket.destroy(); } catch (_) {}
      }, 200);
      forceTimer.unref();
    } else {
      socket.destroy();
    }
  } catch (_) {
    try { socket.destroy(); } catch (__) {}
  }
}

function hasActiveConn(playerId) {
  const s = boomStreams.get(playerId);
  if (s && !s.destroyed && !s.writableEnded) return true;
  const ws = boomSockets.get(playerId);
  if (ws && !ws.destroyed && ws.writable) return true;
  return false;
}

function markPlayerDisconnected(room, player) {
  const now = Date.now();
  player.connected = false;
  player._syncedFull = false;
  player.lastSeen = now;
  player.disconnectedAt = now;
  const mp = room.players.find((q) => q.id === player.id);
  if (mp) {
    mp.connected = false;
    mp.input = BoomEngine.sanitizeBoomInput({});
  }
  if (room.host === player.id) {
    const nextHost = room.lobbyPlayers.find(
      (q) => !q.isBot && q.id !== player.id && q.connected
    );
    if (nextHost) room.host = nextHost.id;
  }
  pushBoom(room, false);
}

/**
 * Broadcasts room snapshot to connected humans.
 * When flushEvents=false (lobby/connect/disconnect updates), omits unflushed room.events so events are NEVER duplicated!
 */
function pushBoom(room, flushEvents = true, { forceFull = false } = {}) {
  const snap = BoomEngine.getSnapshot(room, flushEvents, { omitEvents: !flushEvents });
  const canUseCompact = !forceFull && (room.status === 'playing' || room.status === 'countdown') && room._lastPushedGrid && room._lastPushedGrid.length === room.grid.length;
  let fullJsonStr = null;
  let fullSsePayload = null;
  let fullWsFrame = null;
  let compactJsonStr = null;
  let compactSsePayload = null;
  let compactWsFrame = null;

  const getFullJson = () => {
    if (fullJsonStr === null) fullJsonStr = JSON.stringify(snap);
    return fullJsonStr;
  };
  const getCompactJson = () => {
    if (compactJsonStr === null) {
      compactJsonStr = JSON.stringify(BoomEngine.packCompactPlayingSnapshot(snap, room._lastPushedGrid));
    }
    return compactJsonStr;
  };

  const droppedPlayers = [];
  for (const p of room.lobbyPlayers) {
    if (p.isBot) continue;
    const useCompact = canUseCompact && p._syncedFull === true;
    const ws = boomSockets.get(p.id);
    if (ws && !ws.destroyed && ws.writable) {
      if (ws.writableLength > MAX_WS_BACKPRESSURE_KILL) {
        boomSockets.delete(p.id);
        try { ws.destroy(); } catch (_) {}
        if (!hasActiveConn(p.id)) droppedPlayers.push(p);
        continue;
      }
      if (ws.writableLength > MAX_WS_BACKPRESSURE_SKIP) {
        // Backpressure drop: skip this non-critical snapshot frame for slow reader (and force next frame full if grid changed!)
        p._syncedFull = false;
        continue;
      }
      let frameBuf;
      if (useCompact) {
        if (!compactWsFrame) compactWsFrame = wsEncodeFrame(0x1, Buffer.from(getCompactJson(), 'utf8'));
        frameBuf = compactWsFrame;
      } else {
        if (!fullWsFrame) fullWsFrame = wsEncodeFrame(0x1, Buffer.from(getFullJson(), 'utf8'));
        frameBuf = fullWsFrame;
      }
      try {
        ws.write(frameBuf);
        p._syncedFull = true;
      } catch (_) {
        boomSockets.delete(p.id);
        try { ws.destroy(); } catch (__) {}
        if (!hasActiveConn(p.id)) droppedPlayers.push(p);
      }
      continue; // Never double-deliver to SSE if WS is active!
    }
    const s = boomStreams.get(p.id);
    if (s && !s.destroyed && !s.writableEnded) {
      if (s.socket?.destroyed || s.writableLength > MAX_WS_BACKPRESSURE_KILL) {
        boomStreams.delete(p.id);
        try { s.destroy(); } catch (_) {}
        if (!hasActiveConn(p.id)) droppedPlayers.push(p);
        continue;
      }
      if (s.writableLength > MAX_WS_BACKPRESSURE_SKIP) {
        p._syncedFull = false;
        continue;
      }
      let sseChunk;
      if (useCompact) {
        if (!compactSsePayload) compactSsePayload = `data: ${getCompactJson()}\n\n`;
        sseChunk = compactSsePayload;
      } else {
        if (!fullSsePayload) fullSsePayload = `data: ${getFullJson()}\n\n`;
        sseChunk = fullSsePayload;
      }
      try {
        s.write(sseChunk);
        s._sseLastWriteAt = Date.now();
        p._syncedFull = true;
      } catch (_) {
        boomStreams.delete(p.id);
        try { s.destroy(); } catch (__) {}
        if (!hasActiveConn(p.id)) droppedPlayers.push(p);
      }
    }
  }
  // Cache latest pushed grid so the next incremental tick can emit compact tile deltas!
  if (room.grid && (room.status === 'playing' || room.status === 'countdown')) {
    if (!room._lastPushedGrid || room._lastPushedGrid.length !== room.grid.length) {
      room._lastPushedGrid = new Uint8Array(room.grid);
    } else {
      room._lastPushedGrid.set(room.grid);
    }
  } else {
    room._lastPushedGrid = null;
  }
  for (const dp of droppedPlayers) {
    markPlayerDisconnected(room, dp);
  }
}

function authBoom(body, req = null) {
  const code = String(body.code || '').toUpperCase().trim();
  const room = boomRooms.get(code);
  if (!room) return { room: null, player: null };
  const tok = req ? extractBearerToken(req, body.token) : body.token;
  const player = room.lobbyPlayers.find((p) => !p.isBot && p.id === body.id && p.token === tok);
  return { room, player: player || null };
}

function closeBoomRoom(room) {
  const closedObj = { code: room.code, status: 'closed' };
  const payload = `data: ${JSON.stringify(closedObj)}\n\n`;
  const wsClosedFrame = wsEncodeFrame(0x1, Buffer.from(JSON.stringify(closedObj), 'utf8'));
  for (const p of room.lobbyPlayers) {
    if (p.isBot) continue;
    const s = boomStreams.get(p.id);
    if (s && !s.destroyed && !s.writableEnded) {
      try {
        s.write(payload);
        s.end();
      } catch (_) {}
    }
    boomStreams.delete(p.id);

    const ws = boomSockets.get(p.id);
    if (ws && !ws.destroyed) {
      try {
        if (ws.writable) ws.write(wsClosedFrame);
      } catch (_) {}
      wsCloseSocket(ws, 1000);
    }
    boomSockets.delete(p.id);
  }
  boomRooms.delete(room.code);
}

function issueOnlineMatchRewards(room) {
  if (!room || !Array.isArray(room.players)) return;
  room._matchSeq = (room._matchSeq || 0) + 1;
  room._matchRewards = new Map();
  room._claimedRewardSids = new Set();
  const players = room.players;
  const aliveCount = players.filter((p) => (p.status || p.state) !== 'dead').length;
  // Use BoomEngine's per-match elapsed playing time (reset to 0 on every startMatch & excludes countdown!)
  const matchSec = Number(room.matchTime) || 0;
  const lobbyById = new Map((room.lobbyPlayers || []).map((lp) => [lp.id, lp]));
  const botCount = players.filter((p) => p.isBot).length;
  const liveHumans = players.filter((p) => !p.isBot && (lobbyById.get(p.id)?.everConnected || p.connected));
  const distinctLiveHumanIps = new Set(liveHumans.map((p) => lobbyById.get(p.id)?._clientIp || p.id));
  const realCompetitors = botCount + liveHumans.length;
  // Full 20P Royale payouts require >= 10 REAL competitors (bots + live humans, never HTTP ghosts) AND (>= 5 bots OR >= 4 distinct human IPs)!
  const isFullRoyaleBracket = room.mode === 'royale' && realCompetitors >= 10 && (botCount >= 5 || distinctLiveHumanIps.size >= 4);
  const rewardMode = (room.mode === 'royale' && !isFullRoyaleBracket) ? 'ffa' : room.mode;
  for (const p of players) {
    if (p.isBot) continue;
    const lp = lobbyById.get(p.id);
    const myIp = lp?._clientIp || p.id;
    // Per-player opposing-team anti-collusion check (closes Team ally-bot/puppet-enemy farm SYS-004, asymmetric 9-puppet+1-bot farm SYS-P2-015, AND allows 4P same-NAT Boss Raid SYS-P2-007!):
    // - Boss Raid: the Boss itself IS a genuine AI opponent.
    // - FFA / Team (2v2, 10v10) / Royale: require genuine opposing-team competitors (enemy AI bots + distinct-IP live enemy humans) to cover at least half of all opposing team seats!
    const enemies = players.filter((o) => o.team !== p.team);
    const enemyBots = enemies.filter((o) => o.isBot).length;
    const enemyDistinctIpHumans = enemies.filter(
      (o) => !o.isBot && (lobbyById.get(o.id)?.everConnected || o.connected) && (lobbyById.get(o.id)?._clientIp || o.id) !== myIp
    ).length;
    const genuineEnemies = enemyBots + enemyDistinctIpHumans;
    const hasGenuineCompetition = room.mode === 'boss'
      ? Boolean(room.boss)
      : (genuineEnemies >= 1 && genuineEnemies >= Math.ceil(enemies.length / 2));
    const didWin = room.winnerTeam !== null && room.winnerTeam === p.team;
    // Use TRUE elimination rank tracked by BoomEngine.recordPlayerKO (eliminates false rank=2 inflation!)
    const rank = rewardMode === 'royale'
      ? (didWin ? 1 : (Number.isInteger(p.elimRank) && p.elimRank >= 2 ? p.elimRank : Math.max(2, aliveCount + 1)))
      : null;
    const computed = StoreCatalog.computeMatchGalleonReward({
      mode: rewardMode,
      didWin,
      rank,
      kills: p.kills || 0,
      rescues: p.rescues || 0,
      bossDamage: p.bossDamage || 0
    });
    room._matchRewards.set(p.id, {
      amount: computed.amount,
      label: computed.label,
      rank,
      rewardKey: `online:${room.code}:${room._matchSeq}:${p.id}`,
      boundSid: lp?._storeSid || null,
      hadLiveConn: Boolean(lp?.everConnected || p.connected),
      hasGenuineCompetition,
      matchSec,
      claimed: false
    });
  }
}

function evictGhostLobbyPlayers(room, now = Date.now(), { allowEmptyForJoin = false, evictNeverConnectedGuests = false } = {}) {
  if (!room || (room.status !== 'lobby' && room.status !== 'finished')) return 0;
  const humans = room.lobbyPlayers.filter((p) => !p.isBot);
  if (!humans.length || (!allowEmptyForJoin && humans.length <= 1)) return 0;
  let evicted = 0;
  const kept = [];
  for (const p of room.lobbyPlayers) {
    if (p.isBot) {
      kept.push(p);
      continue;
    }
    const active = hasActiveConn(p.id);
    // Never-connected HTTP ghosts expire strictly from joinedAt (cannot be kept alive by HTTP polling!);
    // previously-connected players expire from disconnectedAt.
    // On rematch from 'finished', immediately evict any guest seat that NEVER connected via WS/SSE during the prior match!
    const refTs = p.everConnected ? (p.disconnectedAt || p.lastSeen || 0) : (p.joinedAt || 0);
    const neverConnGuest = evictNeverConnectedGuests && p.id !== room.host && !active && !p.connected && !p.everConnected;
    const isGhost = neverConnGuest || (!active && !p.connected && (now - refTs > GHOST_PLAYER_TTL_MS));
    if (isGhost) {
      evicted++;
      continue;
    }
    kept.push(p);
  }
  if (evicted > 0) {
    const remHumans = kept.filter((p) => !p.isBot);
    if (remHumans.length > 0 || allowEmptyForJoin) {
      room.lobbyPlayers = kept;
      if (remHumans.length > 0 && !remHumans.some((h) => h.id === room.host)) {
        const nextHost = remHumans.find((h) => h.connected) || remHumans[0];
        room.host = nextHost.id;
      }
      if (remHumans.length > 0) pushBoom(room, false);
    }
  }
  return evicted;
}

function reapStaleRooms(now = Date.now()) {
  let reaped = 0;
  for (const room of Array.from(boomRooms.values())) {
    const humans = room.lobbyPlayers.filter((p) => !p.isBot);
    if (!humans.length) {
      closeBoomRoom(room);
      reaped++;
      continue;
    }
    // Check half-open / timed-out WS and SSE connections
    for (const h of humans) {
      const ws = boomSockets.get(h.id);
      if (ws && !ws.destroyed && now - (h.lastSeen || 0) > WS_STALE_TIMEOUT_MS) {
        boomSockets.delete(h.id);
        try { ws.destroy(); } catch (_) {}
        if (!hasActiveConn(h.id)) {
          markPlayerDisconnected(room, h);
        }
      }
      const sse = boomStreams.get(h.id);
      if (sse) {
        const sseStale =
          sse.destroyed ||
          sse.writableEnded ||
          sse.socket?.destroyed ||
          sse.writableLength > MAX_WS_BACKPRESSURE_KILL ||
          (now - (sse._sseLastWriteAt || h.lastSeen || 0) > WS_STALE_TIMEOUT_MS);
        if (sseStale) {
          boomStreams.delete(h.id);
          try { sse.destroy(); } catch (_) {}
          if (!hasActiveConn(h.id)) {
            markPlayerDisconnected(room, h);
          }
        } else if (now - (sse._sseLastPingAt || sse._sseLastWriteAt || 0) >= WS_PING_INTERVAL_MS) {
          sse._sseLastPingAt = now;
          if (sse.writableLength <= MAX_WS_BACKPRESSURE_SKIP) {
            try {
              sse.write(': hb\n\n');
              sse._sseLastWriteAt = now;
              h.lastSeen = now;
            } catch (_) {
              boomStreams.delete(h.id);
              try { sse.destroy(); } catch (__) {}
              if (!hasActiveConn(h.id)) {
                markPlayerDisconnected(room, h);
              }
            }
          }
        }
      }
    }
    // Evict individual ghost humans who joined HTTP lobby without connecting WS/SSE!
    evictGhostLobbyPlayers(room, now);

    const activeHumans = room.lobbyPlayers.filter((p) => !p.isBot);
    const hasStream = activeHumans.some((p) => hasActiveConn(p.id));
    const lastConnSeen = Math.max(room.created || 0, ...activeHumans.map((p) => p.lastSeen || 0));
    const lastOfflineRef = Math.max(
      room.created || 0,
      ...activeHumans.map((p) => (p.everConnected ? (p.disconnectedAt || 0) : (p.joinedAt || 0)))
    );
    const lastUserActivity = Math.max(room.created || 0, room.lastActivityAt || 0);
    const allDisconnected = activeHumans.every((p) => !p.connected);
    // P0 DoS Hardening: ANY room with ZERO connected humans (even countdown/playing!) is reaped strictly from joinedAt/disconnectedAt after ORPHAN_ROOM_TTL_MS (30s) — rejected HTTP probes NEVER extend it!
    if (!hasStream && allDisconnected) {
      if (now - lastOfflineRef > ORPHAN_ROOM_TTL_MS) {
        closeBoomRoom(room);
        reaped++;
      }
    } else if ((room.status === 'lobby' || room.status === 'finished') && now - lastUserActivity > IDLE_ROOM_TTL_MS) {
      closeBoomRoom(room);
      reaped++;
    } else if (now - lastConnSeen > IDLE_ROOM_TTL_MS) {
      closeBoomRoom(room);
      reaped++;
    }
  }
  return reaped;
}

function serveSafeFile(req, res, rootDir, relPath, cacheControl = 'public, max-age=0, must-revalidate', extraHeaders = null) {
  let decoded;
  try {
    decoded = decodeURIComponent(relPath);
  } catch (_) {
    return false;
  }
  if (decoded.includes('\0')) return false;
  const cleanRel = decoded.replace(/^\/+/, '');
  const fullPath = path.resolve(rootDir, cleanRel);
  if (!fullPath.startsWith(rootDir + path.sep) || !fs.existsSync(fullPath)) {
    return false;
  }
  let stat;
  try {
    stat = fs.statSync(fullPath);
  } catch (_) {
    return false;
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(fullPath).toLowerCase();
  const mimeMap = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp'
  };
  applySecurityHeaders(req, res);
  const compressible = COMPRESSIBLE_EXTS.has(ext);
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': mimeMap[ext] || 'application/octet-stream',
    'Cache-Control': cacheControl,
    ETag: etag,
    ...(extraHeaders || {})
  };
  if (compressible) {
    mergeVaryHeader(res, 'Accept-Encoding');
  }
  if (cacheControl.includes('no-store')) {
    headers.Pragma = 'no-cache';
    headers.Expires = '0';
  }

  const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
  if (ifNoneMatch && !cacheControl.includes('no-store') && (ifNoneMatch === etag || ifNoneMatch === '*')) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }

  if (compressible) {
    const reqEnc = pickContentEncoding(req);
    const { buf, encoding } = getCompressedStaticBuffer(fullPath, stat, reqEnc);
    if (encoding !== 'identity') headers['Content-Encoding'] = encoding;
    headers['Content-Length'] = String(buf.length);
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : buf);
    return true;
  }

  headers['Content-Length'] = String(stat.size);
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
  } else {
    fs.createReadStream(fullPath).pipe(res);
  }
  return true;
}

async function readJsonBody(req, res) {
  const chunks = [];
  let rawBytes = 0;
  for await (const chunk of req) {
    const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    rawBytes += bufChunk.length;
    if (rawBytes > 8192) {
      res.setHeader('Connection', 'close');
      json(req, res, 413, { error: 'Dữ liệu quá lớn.' });
      res.once('finish', () => {
        try { req.destroy(); } catch (_) {}
      });
      return { aborted: true };
    }
    chunks.push(bufChunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  const body = JSON.parse(raw || '{}');
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    json(req, res, 400, { error: 'Yêu cầu JSON phải là đối tượng hợp lệ.' });
    return { aborted: true };
  }
  return { aborted: false, body };
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    applySecurityHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    if (u.pathname === '/api/health') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return json(req, res, 405, { error: 'Method not allowed' });
      }
      const payload = JSON.stringify({ ok: true, game: 'hogwarts-boom-online', version: SERVER_VERSION, rooms: boomRooms.size });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8'
      });
      return res.end(req.method === 'HEAD' ? undefined : payload);
    }

    // Server-Authoritative Store Entitlement API (HMAC-SHA256 signed proofs for online 4-starter lock!)
    if (req.method === 'POST' && u.pathname.startsWith('/api/store/')) {
      try {
        const parsed = await readJsonBody(req, res);
        if (parsed.aborted) return;
        const { body } = parsed;

        if (u.pathname === '/api/store/session') {
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`session:${clientIp}`, SESSION_RATE_LIMIT)) {
            return json(req, res, 429, { error: 'Tạo phiên Cửa Hàng quá nhanh — vui lòng đợi.' });
          }
          const verified = verifyStoreTokenDetails(extractRawStoreToken(req, body), { enforceLatestRev: true });
          // If a client returns with a slightly stale rev from a fast page transition, recover authoritative ledger.latestState instead of wiping wallet to 500G!
          if (verified && !verified.evicted) {
            const curState = verified.latestState || verified.state;
            const rev = Math.max(verified.rev, verified.latestRev || 0);
            return json(req, res, 200, { ok: true, state: curState, storeToken: signStoreState(curState, verified.sid, rev) });
          }
          const freshState = StoreCatalog.createDefaultStoreState();
          return json(req, res, 200, { ok: true, state: freshState, storeToken: signStoreState(freshState, null, 0) });
        }
        if (u.pathname === '/api/store/claim-reward') {
          const verified = verifyStoreTokenDetails(extractRawStoreToken(req, body), { enforceLatestRev: true });
          // Strict production mode (ALLOW_DEMO_TOPUP=0): reject unverified self-reported rewards!
          // Online matches MUST use server-authoritative /api/boom/claim-match-reward.
          if (!isDemoTopupAllowed()) {
            const authState = verified?.latestState || (verified && !verified.stale ? verified.state : null);
            return json(req, res, 403, {
              ok: false,
              error: 'Chế độ máy chủ nghiêm ngặt: chỉ nhận thưởng trận Online xác thực từ máy chủ.',
              state: authState || undefined
            });
          }
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`reward:${clientIp}`, REWARD_RATE_LIMIT)) {
            return json(req, res, 429, { ok: false, error: 'Nhận thưởng quá nhanh — vui lòng đợi ít giây.', state: verified?.latestState || undefined });
          }
          if (!verified) {
            return json(req, res, 401, { error: 'Phiên Cửa Hàng đã hết hạn — đang tự làm mới phiên.' });
          }
          if (verified.stale) {
            const authState = verified.latestState || undefined;
            const latestTok = verified.latestState ? signStoreState(verified.latestState, verified.sid, verified.latestRev) : undefined;
            return json(req, res, 409, { ok: false, reason: 'stale_store_token', error: 'Token Cửa Hàng đã cũ — vui lòng đồng bộ lại.', state: authState, storeToken: latestTok });
          }
          const kind = typeof body.kind === 'string' ? body.kind : '';
          const cap = Object.hasOwn(REWARD_CAPS_BY_KIND, kind) ? REWARD_CAPS_BY_KIND[kind] : 0;
          const rawAmt = Math.trunc(Number(body.amount) || 0);
          if (!cap || rawAmt <= 0 || rawAmt > cap) {
            return json(req, res, 400, { ok: false, error: 'Mức thưởng không hợp lệ.', state: verified.state });
          }
          const rewardKey = typeof body.rewardKey === 'string' ? body.rewardKey.trim().slice(0, 96) : '';
          if (!rewardKey) {
            return json(req, res, 400, { ok: false, error: 'Thiếu mã xác thực phần thưởng.', state: verified.state });
          }
          const now = Date.now();
          const ledger = getOrCreateSessionLedger(verified.sid, now);
          const fullRewardKey = `${verified.sid}:${kind}:${rewardKey}`;
          // Read-only duplicate check FIRST, then quota checks, and recordRewardKeyOnce ONLY after all quotas pass (so a premature 429 never burns a valid daily key!)
          if (hasRewardKey(fullRewardKey, now)) {
            return json(req, res, 409, { ok: false, reason: 'already_claimed', state: verified.state, storeToken: signStoreState(verified.state, verified.sid, ledger.rev) });
          }
          // Per-session UTC-day & cooldown quotas prevent rapid Galleon minting even in demo/local mode!
          if (kind === 'checkin') {
            if (ledger.checkinClaimed) {
              return json(req, res, 429, { ok: false, reason: 'daily_checkin_limit', error: 'Bạn đã nhận thưởng Điểm Danh hôm nay rồi.', state: verified.state });
            }
          } else if (kind === 'quest') {
            if (ledger.questsClaimed >= 3) {
              return json(req, res, 429, { ok: false, reason: 'daily_quest_limit', error: 'Đã đạt giới hạn 3 Nhiệm Vụ Ngày hôm nay.', state: verified.state });
            }
          } else if (kind === 'quest_bonus') {
            if (ledger.bonusClaimed || ledger.questsClaimed < 3) {
              return json(req, res, 429, { ok: false, reason: 'daily_bonus_limit', error: 'Cần hoàn thành đủ 3 Nhiệm Vụ Ngày để mở Rương thưởng.', state: verified.state });
            }
          } else if (kind === 'match') {
            if (ledger.lastOfflineMatchAt > 0 && now - ledger.lastOfflineMatchAt < OFFLINE_MATCH_COOLDOWN_MS) {
              return json(req, res, 429, { ok: false, reason: 'match_cooldown', error: 'Đợi hoàn thành trận đấu tiếp theo trước khi nhận thưởng.', state: verified.state });
            }
            if (ledger.offlineMatchGalleons + rawAmt > DAILY_OFFLINE_MATCH_CAP) {
              return json(req, res, 429, { ok: false, reason: 'daily_match_cap', error: 'Đã đạt hạn mức thưởng Offline trong ngày — chơi Online để nhận thưởng máy chủ không giới hạn!', state: verified.state });
            }
          }
          if (!recordRewardKeyOnce(fullRewardKey, now)) {
            return json(req, res, 409, { ok: false, reason: 'already_claimed', state: verified.state, storeToken: signStoreState(verified.state, verified.sid, ledger.rev) });
          }
          if (kind === 'checkin') ledger.checkinClaimed = true;
          else if (kind === 'quest') ledger.questsClaimed += 1;
          else if (kind === 'quest_bonus') ledger.bonusClaimed = true;
          else if (kind === 'match') {
            ledger.lastOfflineMatchAt = now;
            ledger.offlineMatchGalleons += rawAmt;
          }
          const next = StoreCatalog.addGalleons(verified.state, rawAmt);
          ledger.rev = Math.max(ledger.rev, verified.rev) + 1;
          return json(req, res, 200, { ok: true, added: next.added, state: next.state, storeToken: signStoreState(next.state, verified.sid, ledger.rev) });
        }
        if (u.pathname === '/api/store/topup') {
          const verified = verifyStoreTokenDetails(extractRawStoreToken(req, body), { enforceLatestRev: true });
          if (!isDemoTopupAllowed()) {
            const authState = verified?.latestState || (verified && !verified.stale ? verified.state : null);
            return json(req, res, 403, { ok: false, error: 'Tính năng nạp Demo đã tắt trên máy chủ này.', state: authState || undefined });
          }
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`topup:${clientIp}`, TOPUP_RATE_LIMIT)) {
            return json(req, res, 429, { ok: false, error: 'Nạp quá nhiều lần trong 1 phút — vui lòng đợi.', state: verified?.latestState || undefined });
          }
          if (!verified) {
            return json(req, res, 401, { error: 'Cần phiên Cửa Hàng hợp lệ (/api/store/session) trước khi nạp.' });
          }
          if (verified.stale) {
            const latestTok = verified.latestState ? signStoreState(verified.latestState, verified.sid, verified.latestRev) : undefined;
            return json(req, res, 409, { ok: false, reason: 'stale_store_token', error: 'Token Cửa Hàng đã cũ — vui lòng làm mới.', state: verified.latestState || undefined, storeToken: latestTok });
          }
          const pack = StoreCatalog.GALLEON_PACK_BY_ID[body.packId];
          if (!pack) return json(req, res, 400, { ok: false, error: 'Gói nạp không hợp lệ.', state: verified.state });
          const ledger = getOrCreateSessionLedger(verified.sid);
          const next = StoreCatalog.addGalleons(verified.state, pack.galleons);
          ledger.rev = Math.max(ledger.rev, verified.rev) + 1;
          return json(req, res, 200, { ok: true, added: next.added, state: next.state, storeToken: signStoreState(next.state, verified.sid, ledger.rev) });
        }
        if (u.pathname === '/api/store/buy') {
          const clientIp = getClientIp(req);
          const verified = verifyStoreTokenDetails(extractRawStoreToken(req, body), { enforceLatestRev: true });
          if (!checkRateLimitKey(`buy:${clientIp}`, BUY_RATE_LIMIT)) {
            return json(req, res, 429, { ok: false, error: 'Mua hàng quá nhanh — vui lòng đợi ít giây.', state: verified?.latestState || undefined });
          }
          if (!verified) {
            return json(req, res, 401, { error: 'Phiên Cửa Hàng đã hết hạn — vui lòng làm mới.' });
          }
          if (verified.stale) {
            const latestTok = verified.latestState ? signStoreState(verified.latestState, verified.sid, verified.latestRev) : undefined;
            return json(req, res, 409, { ok: false, reason: 'stale_store_token', error: 'Token Cửa Hàng đã cũ (phát hiện sử dụng lại token) — giao dịch bị từ chối.', state: verified.latestState || undefined, storeToken: latestTok });
          }
          const rawItemId = body.itemId ?? body.id ?? (body.kind === 'balloon' ? body.skinId : body.kind === 'trail' ? body.trailId : body.charId);
          if (typeof rawItemId !== 'string' || !rawItemId.trim()) {
            return json(req, res, 400, { ok: false, reason: 'invalid_item_id', state: verified.state });
          }
          let buyRes;
          if (body.kind === 'balloon') buyRes = StoreCatalog.purchaseBalloonSkin(verified.state, rawItemId);
          else if (body.kind === 'trail') buyRes = StoreCatalog.purchaseTrailSkin(verified.state, rawItemId);
          else buyRes = StoreCatalog.purchaseCharacter(verified.state, rawItemId);
          if (!buyRes.ok) {
            return json(req, res, 400, { ok: false, reason: buyRes.reason, missing: buyRes.missing || 0, state: verified.state });
          }
          const ledger = getOrCreateSessionLedger(verified.sid);
          ledger.rev = Math.max(ledger.rev, verified.rev) + 1;
          return json(req, res, 200, { ok: true, spent: buyRes.spent, state: buyRes.state, storeToken: signStoreState(buyRes.state, verified.sid, ledger.rev) });
        }
        return json(req, res, 404, { error: 'Store API không tồn tại.' });
      } catch (_) {
        return json(req, res, 400, { error: 'Yêu cầu JSON không hợp lệ.' });
      }
    }

    if (u.pathname === '/api/boom/maps' && req.method === 'GET') {
      return json(req, res, 200, MAPS.map((m) => ({
        id: m.id,
        order: m.order,
        name: m.name,
        subtitle: m.subtitle,
        theme: m.theme,
        gimmick: m.gimmick,
        width: m.width,
        height: m.height,
        isMega: Boolean(m.isMega),
        maxPlayers: m.isMega ? 20 : 4
      })));
    }

    if (u.pathname === '/api/boom/rooms' && req.method === 'GET') {
      const now = Date.now();
      const list = [];
      for (const r of boomRooms.values()) {
        const humans = r.lobbyPlayers.filter((p) => !p.isBot);
        const activeHumans = humans.filter((p) => p.connected || now - (p.lastSeen || 0) < 15000);
        if (!activeHumans.length) continue;
        const hostPlayer = humans.find((p) => p.id === r.host) || activeHumans[0];
        list.push({
          code: r.code,
          hostName: hostPlayer.name,
          status: r.status,
          mode: r.mode,
          mapIndex: r.mapIndex,
          bossId: r.bossId || getDefaultBossForMap(r.mapIndex),
          mapName: MAPS[r.mapIndex]?.name || '',
          fillBots: Boolean(r.fillBots),
          humanCount: activeHumans.length,
          maxPlayers: BoomEngine.getRoomMaxPlayers(r)
        });
      }
      return json(req, res, 200, list.slice(0, 20));
    }

    if (u.pathname === '/api/boom/events' && req.method === 'GET') {
      const { room, player } = authBoom(Object.fromEntries(u.searchParams), req);
      if (!player) return json(req, res, 403, { error: 'Phiên chơi không hợp lệ.' });
      // Close any existing WS socket so SSE and WS never double-deliver snapshots!
      const prevWs = boomSockets.get(player.id);
      if (prevWs && !prevWs.destroyed) {
        boomSockets.delete(player.id);
        wsCloseSocket(prevWs, 1000);
      }
      const prevStream = boomStreams.get(player.id);
      if (prevStream && !prevStream.destroyed && !prevStream.writableEnded) prevStream.end();
      try { req.socket?.setNoDelay?.(true); } catch (_) {}
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.write(': connected\n\n');
      const now = Date.now();
      res._sseLastWriteAt = now;
      res._sseLastPingAt = now;
      boomStreams.set(player.id, res);
      player.connected = true;
      player.everConnected = true;
      player._syncedFull = false;
      player.lastSeen = now;
      const activeP = room.players.find((q) => q.id === player.id);
      if (activeP) activeP.connected = true;
      pushBoom(room, false);

      req.on('close', () => {
        if (boomStreams.get(player.id) === res) {
          boomStreams.delete(player.id);
          if (!hasActiveConn(player.id)) {
            markPlayerDisconnected(room, player);
          }
        }
      });
      return;
    }

    if (req.method === 'POST' && u.pathname.startsWith('/api/boom/')) {
      try {
        const parsed = await readJsonBody(req, res);
        if (parsed.aborted) return;
        const { body } = parsed;

        if (u.pathname === '/api/boom/create') {
          const clientIp = getClientIp(req);
          if (!checkCreateRateLimit(clientIp)) {
            return json(req, res, 429, { error: 'Bạn tạo phòng quá nhanh, vui lòng đợi vài giây.' });
          }
          if (boomRooms.size >= MAX_ROOMS_GLOBAL || countRoomsForIp(clientIp) >= MAX_ROOMS_PER_IP) {
            reapStaleRooms(Date.now());
          }
          if (countRoomsForIp(clientIp) >= MAX_ROOMS_PER_IP) {
            return json(req, res, 429, { error: 'Địa chỉ của bạn đang mở quá nhiều phòng cùng lúc.' });
          }
          if (boomRooms.size >= MAX_ROOMS_GLOBAL) {
            return json(req, res, 503, { error: 'Máy chủ đang đầy phòng.' });
          }

          let code;
          do {
            code = crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
          } while (boomRooms.has(code));

          const id = crypto.randomUUID();
          const token = crypto.randomBytes(24).toString('hex');
          const mode = VALID_MODES.has(body.mode) ? body.mode : 'ffa';
          const tokDetails = verifyStoreTokenDetails(extractRawStoreToken(req, body), { enforceLatestRev: true });
          const storeState = (tokDetails && !tokDetails.stale) ? tokDetails.state : StoreCatalog.createDefaultStoreState();
          const safeCharId = resolveAuthorizedCharId(storeState, body.charId);
          const cosmetics = resolveAuthorizedCosmetics(storeState, body);

          const room = BoomEngine.createBoomRoom({
            code,
            online: true,
            host: id,
            mode,
            mapIndex: Number.isInteger(body.mapIndex) ? body.mapIndex : (mode === 'boss' ? 3 : 0),
            bossId: body.bossId,
            // Online rooms NEVER auto-fill AI bots by default; bots are only filled when the Host explicitly enables them.
            // (Economy anti-collusion is enforced independently in issueOnlineMatchRewards via hasGenuineCompetition.)
            fillBots: body.fillBots === true
          });
          room._creatorIp = clientIp;
          room.lastActivityAt = Date.now();
          const lpHost = BoomEngine.addLobbyPlayer(room, {
            id,
            token,
            name: body.name || 'Phù Thủy',
            charId: safeCharId,
            balloonId: cosmetics.balloonId,
            trailId: cosmetics.trailId
          });
          if (lpHost) {
            lpHost.joinedAt = Date.now();
            lpHost.everConnected = false;
            lpHost._clientIp = clientIp;
            lpHost._storeSid = (tokDetails && !tokDetails.stale) ? tokDetails.sid : null;
          }
          boomRooms.set(code, room);
          return json(req, res, 200, {
            code,
            id,
            token,
            mode: room.mode,
            mapIndex: room.mapIndex,
            bossId: room.bossId,
            fillBots: Boolean(room.fillBots),
            maxPlayers: BoomEngine.getRoomMaxPlayers(room),
            snapshot: BoomEngine.getSnapshot(room, false, { omitEvents: true })
          });
        }

        if (u.pathname === '/api/boom/join') {
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`join:${clientIp}`, JOIN_RATE_LIMIT)) {
            return json(req, res, 429, { error: 'Vào phòng quá nhanh — vui lòng đợi vài giây.' });
          }
          const code = String(body.code || '').toUpperCase().trim();
          const room = boomRooms.get(code);
          if (!room) return json(req, res, 404, { error: 'Không tìm thấy phòng. Kiểm tra lại mã 6 ký tự nhé.' });
          if (room.status !== 'lobby') return json(req, res, 409, { error: 'Phòng đang trong trận! Đợi về sảnh nhé.' });
          const now = Date.now();
          // Proactively evict any never-connected ghost players (including all-ghost rooms) before checking capacity!
          evictGhostLobbyPlayers(room, now, { allowEmptyForJoin: true });
          const humans = room.lobbyPlayers.filter((p) => !p.isBot);
          const maxPlayers = BoomEngine.getRoomMaxPlayers(room);
          if (humans.length >= maxPlayers) return json(req, res, 409, { error: `Phòng đã đủ ${maxPlayers} người chơi.` });

          const id = crypto.randomUUID();
          const token = crypto.randomBytes(24).toString('hex');
          const tokDetails = verifyStoreTokenDetails(extractRawStoreToken(req, body), { enforceLatestRev: true });
          const storeState = (tokDetails && !tokDetails.stale) ? tokDetails.state : StoreCatalog.createDefaultStoreState();
          const safeCharId = resolveAuthorizedCharId(storeState, body.charId);
          const cosmetics = resolveAuthorizedCosmetics(storeState, body);
          const lpGuest = BoomEngine.addLobbyPlayer(room, {
            id,
            token,
            name: body.name || `Phù Thủy ${humans.length + 1}`,
            charId: safeCharId,
            balloonId: cosmetics.balloonId,
            trailId: cosmetics.trailId
          });
          if (lpGuest) {
            lpGuest.joinedAt = now;
            lpGuest.everConnected = false;
            lpGuest._clientIp = clientIp;
            lpGuest._storeSid = (tokDetails && !tokDetails.stale) ? tokDetails.sid : null;
          }
          if (humans.length === 0) room.host = id;
          room.lastActivityAt = now;
          pushBoom(room, false);
          return json(req, res, 200, {
            code: room.code,
            id,
            token,
            mode: room.mode,
            mapIndex: room.mapIndex,
            bossId: room.bossId,
            fillBots: Boolean(room.fillBots),
            maxPlayers,
            snapshot: BoomEngine.getSnapshot(room, false, { omitEvents: true })
          });
        }

        const { room, player } = authBoom(body, req);
        if (!player) return json(req, res, 403, { error: 'Phiên chơi đã hết hạn.' });

        if (u.pathname === '/api/boom/input') {
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`input:${clientIp}`, INPUT_RATE_LIMIT)) {
            return json(req, res, 429, { error: 'Gửi tín hiệu điều khiển quá nhanh.' });
          }
          if (room.status !== 'playing' && room.status !== 'countdown') {
            return json(req, res, 409, { error: 'Chỉ gửi điều khiển khi trận đấu đang diễn ra.' });
          }
          const now = Date.now();
          player.lastSeen = now;
          room.lastActivityAt = now;
          if (Number.isInteger(body.seq)) {
            if (typeof player._lastInputSeq === 'number' && body.seq < player._lastInputSeq) {
              return json(req, res, 200, { ok: true, stale: true });
            }
            player._lastInputSeq = body.seq;
          }
          BoomEngine.setPlayerInput(room, player.id, body.input || body);
          return json(req, res, 200, { ok: true });
        }

        if (u.pathname === '/api/boom/emote') {
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`emote:${clientIp}`, EMOTE_RATE_LIMIT)) {
            return json(req, res, 429, { error: 'Gửi biểu cảm quá nhanh — vui lòng đợi.' });
          }
          if (room.status !== 'playing' && room.status !== 'countdown') {
            return json(req, res, 409, { error: 'Chỉ gửi biểu cảm khi trận đấu đang diễn ra.' });
          }
          if (typeof body.emoteId !== 'string' || !Object.hasOwn(EMOTE_BY_ID, body.emoteId)) {
            return json(req, res, 400, { error: 'Biểu cảm không hợp lệ.' });
          }
          const triggered = BoomEngine.triggerEmote(room, player.id, body.emoteId);
          if (triggered) {
            const now = Date.now();
            player.lastSeen = now;
            room.lastActivityAt = now;
            pushBoom(room, true);
          }
          return json(req, res, 200, { ok: triggered });
        }

        if (u.pathname === '/api/boom/claim-match-reward') {
          // 100% Server-Authoritative Online Match Reward Claim (zero client amount trust; single-sid anti-harvest; works even when ALLOW_DEMO_TOPUP=0!)
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`claim_match:${clientIp}`, CLAIM_MATCH_RATE_LIMIT)) {
            return json(req, res, 429, { ok: false, error: 'Nhận thưởng trận Online quá nhanh — vui lòng đợi.' });
          }
          if (room.status !== 'finished' || !room._matchRewards) {
            return json(req, res, 409, { ok: false, error: 'Trận đấu chưa kết thúc để nhận thưởng.' });
          }
          const pending = room._matchRewards.get(player.id);
          if (!pending) {
            return json(req, res, 404, { ok: false, error: 'Không tìm thấy phần thưởng trận đấu của bạn.' });
          }
          const verified = verifyStoreTokenDetails(extractRawStoreToken(req, body), { enforceLatestRev: true });
          if (!verified) {
            return json(req, res, 401, { error: 'Cần phiên Cửa Hàng hợp lệ (/api/store/session).' });
          }
          if (verified.stale) {
            const latestTok = verified.latestState ? signStoreState(verified.latestState, verified.sid, verified.latestRev) : undefined;
            return json(req, res, 409, { ok: false, reason: 'stale_store_token', error: 'Token Cửa Hàng đã cũ.', state: verified.latestState || undefined, storeToken: latestTok });
          }
          if (pending.boundSid && pending.boundSid !== verified.sid) {
            return json(req, res, 403, { ok: false, reason: 'sid_mismatch', error: 'Phiên Cửa Hàng không khớp với tài khoản đã tham gia trận này.', state: verified.state });
          }
          if (pending.claimed || (room._claimedRewardSids && room._claimedRewardSids.has(verified.sid))) {
            const ledger = getOrCreateSessionLedger(verified.sid);
            return json(req, res, 409, { ok: false, reason: 'already_claimed', state: verified.state, storeToken: signStoreState(verified.state, verified.sid, ledger.rev) });
          }
          // Under strict mode (ALLOW_DEMO_TOPUP=0), require real WS/SSE connection, genuine competition (bots or distinct-IP humans), AND match duration (>= 10s)!
          if (!isDemoTopupAllowed()) {
            if (!pending.hadLiveConn) {
              return json(req, res, 403, { ok: false, reason: 'no_live_connection', error: 'Cần kết nối WebSocket/SSE trực tiếp trong trận để nhận thưởng.', state: verified.state });
            }
            if (!pending.hasGenuineCompetition) {
              return json(req, res, 403, { ok: false, reason: 'no_genuine_competition', error: 'Cần đối thủ thực sự (Bot AI hoặc người chơi khác IP) để nhận thưởng.', state: verified.state });
            }
            if (pending.matchSec < MIN_REWARD_MATCH_SEC) {
              return json(req, res, 403, { ok: false, reason: 'match_too_short', error: 'Trận đấu quá ngắn để ghi nhận phần thưởng.', state: verified.state });
            }
          }
          const now = Date.now();
          const ledger = getOrCreateSessionLedger(verified.sid, now);
          if (ledger.lastOnlineMatchAt > 0 && now - ledger.lastOnlineMatchAt < ONLINE_MATCH_CLAIM_COOLDOWN_MS) {
            return json(req, res, 429, { ok: false, reason: 'online_match_cooldown', error: 'Vui lòng hoàn thành trận mới trước khi nhận thưởng tiếp.', state: verified.state });
          }
          pending.claimed = true;
          if (!room._claimedRewardSids) room._claimedRewardSids = new Set();
          room._claimedRewardSids.add(verified.sid);
          ledger.lastOnlineMatchAt = now;
          const next = StoreCatalog.addGalleons(verified.state, pending.amount);
          ledger.rev = Math.max(ledger.rev, verified.rev) + 1;
          return json(req, res, 200, {
            ok: true,
            added: next.added,
            label: pending.label,
            rank: pending.rank,
            state: next.state,
            storeToken: signStoreState(next.state, verified.sid, ledger.rev)
          });
        }

        if (u.pathname === '/api/boom/select') {
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`select:${clientIp}`, SELECT_RATE_LIMIT)) {
            return json(req, res, 429, { error: 'Thao tác chọn nhân vật quá nhanh.' });
          }
          if (room.status !== 'lobby') return json(req, res, 409, { error: 'Chỉ đổi nhân vật ở sảnh chờ.' });
          const tokDetails = verifyStoreTokenDetails(extractRawStoreToken(req, body), { enforceLatestRev: true });
          const storeState = (tokDetails && !tokDetails.stale) ? tokDetails.state : StoreCatalog.createDefaultStoreState();
          // Re-verify ALL 3 slots (charId + balloonId + trailId) ATOMICALLY before mutating player._storeSid!
          let nextCharId;
          if (body.charId !== undefined) {
            if (typeof body.charId !== 'string' || !Object.hasOwn(StoreCatalog.STORE_OFFER_BY_ID, body.charId)) {
              return json(req, res, 400, { error: 'Nhân vật không hợp lệ.' });
            }
            if (!StoreCatalog.isCharacterUnlocked(storeState, body.charId)) {
              return json(req, res, 403, { error: 'Phù thủy này chưa được mở khóa tại Cửa Hàng Hẻm Xéo.' });
            }
            nextCharId = body.charId;
          }
          if (!nextCharId && player.charId && !StoreCatalog.isCharacterUnlocked(storeState, player.charId)) {
            // Unconditionally strip any previously equipped locked wizard if current storeToken no longer owns it!
            nextCharId = StoreCatalog.STARTER_CHAR_IDS[0];
          }
          const cosmetics = resolveAuthorizedCosmetics(storeState, body, player);
          const now = Date.now();
          player.lastSeen = now;
          room.lastActivityAt = now;
          player._storeSid = (tokDetails && !tokDetails.stale) ? tokDetails.sid : null;
          BoomEngine.setLobbyPlayerChoice(room, player.id, nextCharId, body.name, body.team, cosmetics);
          pushBoom(room, false);
          return json(req, res, 200, { ok: true });
        }

        if (u.pathname === '/api/boom/leave') {
          const prevStream = boomStreams.get(player.id);
          if (prevStream && !prevStream.destroyed && !prevStream.writableEnded) prevStream.end();
          boomStreams.delete(player.id);
          const prevWs = boomSockets.get(player.id);
          if (prevWs && !prevWs.destroyed) wsCloseSocket(prevWs, 1000);
          boomSockets.delete(player.id);
          const mp = room.players.find((q) => q.id === player.id);
          if (mp) {
            mp.connected = false;
            mp.input = BoomEngine.sanitizeBoomInput({});
          }
          room.lobbyPlayers = room.lobbyPlayers.filter((q) => q.id !== player.id);
          const humansLeft = room.lobbyPlayers.filter((q) => !q.isBot);
          if (!humansLeft.length) {
            closeBoomRoom(room);
          } else {
            if (room.host === player.id) {
              const connectedHuman = humansLeft.find((h) => h.connected);
              room.host = (connectedHuman || humansLeft[0]).id;
            }
            pushBoom(room, false);
          }
          return json(req, res, 200, { ok: true });
        }

        if (player.id !== room.host) {
          return json(req, res, 403, { error: 'Chỉ chủ phòng mới có thể thực hiện.' });
        }

        if (u.pathname === '/api/boom/settings') {
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`settings:${clientIp}`, SETTINGS_RATE_LIMIT)) {
            return json(req, res, 429, { error: 'Chỉnh cài đặt phòng quá nhanh.' });
          }
          if (room.status !== 'lobby') return json(req, res, 409, { error: 'Chỉ chỉnh cài đặt ở sảnh.' });
          const prevMapIndex = room.mapIndex;
          const nextMode = VALID_MODES.has(body.mode) ? body.mode : room.mode;
          const nextMapIndex = Number.isInteger(body.mapIndex)
            ? Math.max(0, Math.min(MAPS.length - 1, body.mapIndex))
            : room.mapIndex;
          const nextMaxPlayers = BoomEngine.getRoomMaxPlayers({ mode: nextMode, mapIndex: nextMapIndex });
          const humans = room.lobbyPlayers.filter((p) => !p.isBot);
          if (humans.length > nextMaxPlayers) {
            return json(req, res, 409, {
              error: `Phòng đang có ${humans.length} người chơi, không thể thu nhỏ sức chứa xuống ${nextMaxPlayers} người.`
            });
          }
          const now = Date.now();
          player.lastSeen = now;
          room.lastActivityAt = now;
          room.mode = nextMode;
          room.mapIndex = nextMapIndex;
          if (typeof body.fillBots === 'boolean') {
            room.fillBots = body.fillBots;
          }
          if (typeof body.bossId === 'string' && Object.hasOwn(BOSS_BY_ID, body.bossId)) {
            room.bossId = body.bossId;
          } else if (nextMapIndex !== prevMapIndex) {
            room.bossId = getDefaultBossForMap(nextMapIndex);
          }
          BoomEngine.syncRoomLayout(room);
          pushBoom(room, false);
          return json(req, res, 200, {
            ok: true,
            maxPlayers: BoomEngine.getRoomMaxPlayers(room),
            bossId: room.bossId,
            fillBots: Boolean(room.fillBots)
          });
        }

        if (u.pathname === '/api/boom/start') {
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`start:${clientIp}`, START_RATE_LIMIT)) {
            return json(req, res, 429, { error: 'Bắt đầu trận quá nhanh — vui lòng đợi.' });
          }
          if (room.status === 'playing' || room.status === 'countdown') {
            return json(req, res, 409, { error: 'Trận đấu đang diễn ra, không thể khởi chạy lại giữa chừng.' });
          }
          const now = Date.now();
          // Evict aged ghosts in lobby/finished AND purge any never-connected HTTP ghost guests on rematch from 'finished'!
          evictGhostLobbyPlayers(room, now, { evictNeverConnectedGuests: room.status === 'finished' });
          // Verify caller survived eviction and is still room host (prevents aged ghost host self-evicting & launching match!)
          if (!room.lobbyPlayers.some((p) => p.id === player.id) || player.id !== room.host) {
            return json(req, res, 403, { error: 'Phiên chủ phòng đã hết hạn do không kết nối trực tiếp.' });
          }
          const activeHumans = room.lobbyPlayers.filter((p) => !p.isBot);
          if (room.mode !== 'boss' && !room.fillBots && activeHumans.length < 2) {
            return json(req, res, 409, {
              error: 'Cần tối thiểu 2 người chơi để đấu đối kháng, hoặc Chủ phòng bấm "＋ Thêm Bot AI" trước khi bắt đầu.'
            });
          }
          player.lastSeen = now;
          room.lastActivityAt = now;
          room._matchRewards = null;
          room._claimedRewardSids = null;
          room.lobbyPlayers = room.lobbyPlayers.filter((p) => !p.isBot);
          BoomEngine.startMatch(room, { mode: room.mode, mapIndex: room.mapIndex, bossId: room.bossId });
          room._lastPushedGrid = null;
          for (const lp of room.lobbyPlayers) lp._syncedFull = false;
          pushBoom(room, true, { forceFull: true });
          return json(req, res, 200, { ok: true, status: room.status, snapshot: BoomEngine.getSnapshot(room, false, { omitEvents: true }) });
        }

        if (u.pathname === '/api/boom/lobby') {
          const clientIp = getClientIp(req);
          if (!checkRateLimitKey(`lobby:${clientIp}`, LOBBY_RATE_LIMIT)) {
            return json(req, res, 429, { error: 'Thao tác quay về sảnh quá nhanh.' });
          }
          if (room.status === 'lobby') {
            return json(req, res, 200, { ok: true, alreadyLobby: true });
          }
          const now = Date.now();
          player.lastSeen = now;
          room.lastActivityAt = now;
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
          pushBoom(room, false);
          return json(req, res, 200, { ok: true });
        }

        return json(req, res, 404, { error: 'API không tồn tại.' });
      } catch (_) {
        return json(req, res, 400, { error: 'Yêu cầu JSON không hợp lệ.' });
      }
    }

    if (req.method !== 'GET') return json(req, res, 405, { error: 'Method not allowed' });

    // Primary App: HOGWARTS BOOM ONLINE (served live from boom/)
    if (u.pathname === '/' || u.pathname === '/index.html') {
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom'), 'index.html')) return;
    }
    if (u.pathname === '/store' || u.pathname === '/store/' || u.pathname === '/store.html') {
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom'), 'store.html')) return;
    }
    if (u.pathname === '/style.css') {
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom'), 'style.css')) return;
    }
    if (u.pathname.startsWith('/src/')) {
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom', 'src'), u.pathname.slice('/src/'.length))) return;
      return json(req, res, 404, { error: 'Source module not found' });
    }
    if (u.pathname.startsWith('/shared/')) {
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom', 'shared'), u.pathname.slice('/shared/'.length))) return;
      return json(req, res, 404, { error: 'Shared module not found' });
    }
    if (u.pathname.startsWith('/assets/')) {
      const relAsset = u.pathname.slice('/assets/'.length);
      const isManifest = relAsset === 'manifest.json';
      const assetCache = isManifest ? 'no-cache, must-revalidate' : 'public, max-age=86400';
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom', 'assets'), relAsset, assetCache)) return;
      return json(req, res, 404, { error: 'Asset not found' });
    }
    if (u.pathname === '/manifest.webmanifest') {
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom'), 'manifest.webmanifest', 'no-store, must-revalidate')) return;
      if (serveSafeFile(req, res, path.resolve(__dirname, 'dist'), 'manifest.webmanifest', 'no-store, must-revalidate')) return;
      return json(req, res, 404, { error: 'Manifest not found' });
    }
    if (u.pathname === '/sw.js') {
      const swHeaders = { 'Service-Worker-Allowed': '/' };
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom'), 'sw.js', 'no-store, must-revalidate', swHeaders)) return;
      if (serveSafeFile(req, res, path.resolve(__dirname, 'dist'), 'sw.js', 'no-store, must-revalidate', swHeaders)) return;
      return json(req, res, 404, { error: 'Service worker not found' });
    }
    if (u.pathname === '/favicon.svg') {
      if (serveSafeFile(req, res, path.resolve(__dirname, 'boom'), 'favicon.svg', 'public, max-age=3600')) return;
      if (serveSafeFile(req, res, path.resolve(__dirname, 'dist'), 'favicon.svg', 'public, max-age=3600')) return;
    }

    return json(req, res, 404, { error: 'Not found' });
  } catch (_) {
    if (!res.headersSent) return json(req, res, 400, { error: 'Yêu cầu không hợp lệ.' });
    if (!res.writableEnded) res.end();
  }
});

// RFC 6455 Zero-Dependency WebSocket Server for Low-Latency Multiplayer (/api/boom/ws)
server.on('upgrade', (req, socket, head) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname !== '/api/boom/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }
    if (!isOriginAllowed(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }
    const upgradeHeader = String(req.headers.upgrade || '').toLowerCase();
    const secKey = req.headers['sec-websocket-key'];
    if (upgradeHeader !== 'websocket' || typeof secKey !== 'string' || !secKey.trim()) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }
    const { room, player } = authBoom(Object.fromEntries(u.searchParams), req);
    if (!player) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(secKey.trim() + WS_GUID)
      .digest('base64');

    socket.setNoDelay(true);
    socket.setTimeout(WS_STALE_TIMEOUT_MS);
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${acceptKey}\r\n` +
      '\r\n'
    );

    // Close any prior SSE stream or WS socket for this player to prevent dual-transport duplication!
    const prevStream = boomStreams.get(player.id);
    if (prevStream && !prevStream.destroyed && !prevStream.writableEnded) {
      boomStreams.delete(player.id);
      try { prevStream.end(); } catch (_) {}
    }
    const prevWs = boomSockets.get(player.id);
    if (prevWs && prevWs !== socket && !prevWs.destroyed) {
      wsCloseSocket(prevWs, 1000);
    }
    const wsClientIp = getClientIp(req);
    boomSockets.set(player.id, socket);
    player.connected = true;
    player.everConnected = true;
    player._syncedFull = false;
    player._clientIp = wsClientIp;
    player.lastSeen = Date.now();
    const activeP = room.players.find((q) => q.id === player.id);
    if (activeP) activeP.connected = true;
    pushBoom(room, false);

    let buf = Buffer.alloc(0);
    let fragChunks = [];
    let fragTotal = 0;
    let inFrag = false;
    let cleaned = false;
    let msgWindowStart = Date.now();
    let msgWindowCount = 0;
    let pingTimer = null;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (pingTimer) clearInterval(pingTimer);
      if (boomSockets.get(player.id) === socket) {
        boomSockets.delete(player.id);
        if (!hasActiveConn(player.id)) {
          markPlayerDisconnected(room, player);
        }
      }
    };

    pingTimer = setInterval(() => {
      if (socket.destroyed || !socket.writable) return;
      if (Date.now() - (player.lastSeen || 0) > WS_STALE_TIMEOUT_MS) {
        wsCloseSocket(socket, 1001, cleanup);
        return;
      }
      try {
        socket.write(wsEncodeFrame(0x9, Buffer.from('hb')));
      } catch (_) {}
    }, WS_PING_INTERVAL_MS);
    pingTimer.unref();

    const consumeWsRateQuota = () => {
      const now = Date.now();
      player.lastSeen = now;
      if (now - msgWindowStart >= 1000) {
        msgWindowStart = now;
        msgWindowCount = 0;
      }
      msgWindowCount += 1;
      if (msgWindowCount > WS_MSG_RATE_LIMIT_PER_SEC) {
        wsCloseSocket(socket, 1008, cleanup);
        return false;
      }
      return true;
    };

    const handleTextMessage = (text) => {
      if (!consumeWsRateQuota()) return false;
      const now = Date.now();

      let msg;
      try {
        msg = JSON.parse(text);
      } catch (_) {
        return true;
      }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return true;
      if (msg.type === 'ping') {
        wsSendJson(socket, { type: 'pong', ts: msg.ts, serverTime: now });
      } else if (msg.type === 'input') {
        if (room.status === 'playing' || room.status === 'countdown') {
          room.lastActivityAt = now;
          BoomEngine.setPlayerInput(room, player.id, msg.input || {});
        }
      } else if (msg.type === 'emote') {
        if (
          (room.status === 'playing' || room.status === 'countdown') &&
          typeof msg.emoteId === 'string' &&
          Object.hasOwn(EMOTE_BY_ID, msg.emoteId) &&
          checkRateLimitKey(`emote:${wsClientIp}`, EMOTE_RATE_LIMIT)
        ) {
          if (BoomEngine.triggerEmote(room, player.id, msg.emoteId)) {
            room.lastActivityAt = now;
            pushBoom(room, true);
          }
        }
      }
      return true;
    };

    const processChunk = (chunk) => {
      if (!chunk || !chunk.length || socket.destroyed || socket.writableEnded) return;
      buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk);
      if (buf.length > MAX_WS_PAYLOAD * 2 + 32) {
        wsCloseSocket(socket, 1009, cleanup);
        return;
      }

      while (buf.length >= 2) {
        if (socket.destroyed || socket.writableEnded) return;
        const b0 = buf[0];
        const b1 = buf[1];
        const fin = (b0 & 0x80) !== 0;
        const rsv = b0 & 0x70;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        // RFC 6455 §5.2: RSV1-3 MUST be 0 when no extensions negotiated; client frames MUST be masked
        if (rsv !== 0 || !masked) {
          wsCloseSocket(socket, 1002, cleanup);
          return;
        }
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (buf.length < 4) break;
          payloadLen = buf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buf.length < 10) break;
          const hi = buf.readUInt32BE(2);
          const lo = buf.readUInt32BE(6);
          if (hi > 0 || lo > MAX_WS_PAYLOAD) {
            wsCloseSocket(socket, 1009, cleanup);
            return;
          }
          payloadLen = lo;
          offset = 10;
        }

        // RFC 6455 §5.5: Control frames (0x8..0xF) MUST NOT be fragmented and MUST have payload <= 125 bytes
        if (opcode >= 0x8 && (!fin || payloadLen > MAX_WS_CONTROL_PAYLOAD)) {
          wsCloseSocket(socket, 1002, cleanup);
          return;
        }

        if (payloadLen > MAX_WS_PAYLOAD) {
          wsCloseSocket(socket, 1009, cleanup);
          return;
        }

        const frameLen = offset + 4 + payloadLen;
        if (buf.length < frameLen) break;

        const maskKey = buf.subarray(offset, offset + 4);
        const raw = buf.subarray(offset + 4, frameLen);
        const payload = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          payload[i] = raw[i] ^ maskKey[i & 3];
        }

        buf = buf.subarray(frameLen);

        if (opcode === 0x8) {
          // RFC 6455 §5.5.1 & §7.4.1: validate close payload length != 1 and valid wire status code (else 1002); invoke cleanup immediately!
          let replyCode = 1000;
          if (payload.length === 1) {
            replyCode = 1002;
          } else if (payload.length >= 2) {
            const clientCode = payload.readUInt16BE(0);
            replyCode = isValidWsCloseCode(clientCode) ? clientCode : 1002;
          }
          wsCloseSocket(socket, replyCode, cleanup);
          return;
        }
        if (opcode === 0x9) {
          if (!consumeWsRateQuota()) return;
          try {
            if (socket.writable && socket.writableLength <= MAX_WS_BACKPRESSURE_SKIP) {
              socket.write(wsEncodeFrame(0xA, payload));
            }
          } catch (_) {}
          continue;
        }
        if (opcode === 0xA) {
          if (!consumeWsRateQuota()) return;
          continue;
        }
        if (opcode === 0x1) {
          if (inFrag) {
            wsCloseSocket(socket, 1002, cleanup);
            return;
          }
          if (fin) {
            if (!handleTextMessage(payload.toString('utf8'))) return;
          } else {
            // Rate-limit EVERY incoming WS frame (prevents fragmented-frame storm multiplier!)
            if (!consumeWsRateQuota()) return;
            inFrag = true;
            fragChunks = [payload];
            fragTotal = payload.length;
          }
          continue;
        }
        if (opcode === 0x0) {
          if (!inFrag) {
            wsCloseSocket(socket, 1002, cleanup);
            return;
          }
          fragTotal += payload.length;
          if (fragTotal > MAX_WS_PAYLOAD || fragChunks.length >= MAX_WS_FRAG_CHUNKS) {
            wsCloseSocket(socket, 1009, cleanup);
            return;
          }
          fragChunks.push(payload);
          if (fin) {
            const full = Buffer.concat(fragChunks);
            fragChunks = [];
            fragTotal = 0;
            inFrag = false;
            if (!handleTextMessage(full.toString('utf8'))) return;
          } else {
            if (!consumeWsRateQuota()) return;
          }
          continue;
        }
        // RFC 6455 §5.2: Binary opcode (0x2) unsupported (1003); reserved opcodes (0x3..0x7, 0xB..0xF) are protocol errors (1002)
        wsCloseSocket(socket, opcode === 0x2 ? 1003 : 1002, cleanup);
        return;
      }
    };

    socket.on('timeout', () => {
      wsCloseSocket(socket, 1001, cleanup);
    });
    socket.on('data', processChunk);
    socket.on('close', cleanup);
    socket.on('error', () => {
      cleanup();
      try { socket.destroy(); } catch (_) {}
    });

    if (head && head.length > 0) {
      processChunk(head);
    }
  } catch (_) {
    try { socket.destroy(); } catch (__) {}
  }
});

let frame = 0;
setInterval(() => {
  try {
    if (frame % 60 === 0) reapStaleRooms(Date.now());
    for (const room of Array.from(boomRooms.values())) {
      if (room.status === 'countdown' || room.status === 'playing') {
        try {
          const prev = room.status;
          BoomEngine.tick(room, BoomEngine.DT);
          if (room.status === 'finished' && prev !== 'finished') {
            issueOnlineMatchRewards(room);
          }
          // 60Hz authoritative sim; push immediately on phase/event changes, otherwise compact delta at 20Hz (~80% less bandwidth!)
          if (room.status !== prev) {
            pushBoom(room, true, { forceFull: true });
          } else if (room.events.length > 0 || frame % 3 === 0) {
            pushBoom(room, true);
          }
        } catch (err) {
          console.error(`[boom-tick] room=${room.code}`, err);
        }
      }
    }
  } catch (err) {
    console.error('[boom-loop]', err);
  }
  frame++;
}, 1000 / 60).unref();

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`HOGWARTS BOOM ONLINE v${SERVER_VERSION} (Glossy 2D Boom 2007 · Full 15x13): http://localhost:${PORT}`);
  });
}

function resetServerRateLimits() {
  ipRateBuckets.clear();
  claimedRewardKeys.clear();
  sessionLedgers.clear();
}

module.exports = {
  server,
  boomRooms,
  boomSockets,
  boomStreams,
  ipRateBuckets,
  sessionLedgers,
  MAX_RATE_BUCKETS,
  normalizeIpKey,
  checkRateLimitKey,
  reapStaleRooms,
  evictGhostLobbyPlayers,
  issueOnlineMatchRewards,
  resetServerRateLimits,
  signStoreState,
  verifyStoreToken
};
