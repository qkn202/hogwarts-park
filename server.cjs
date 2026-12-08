const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const BoomEngine = require('./boom/shared/boom-engine.mjs');
const { BOSS_BY_ID, getDefaultBossForMap, EMOTE_BY_ID } = require('./boom/shared/catalog.mjs');
const { MAPS } = require('./boom/shared/maps.mjs');

const boomRooms = new Map();
const boomStreams = new Map();
const boomSockets = new Map();
const PORT = Number(process.env.PORT || 3017);
const VALID_MODES = new Set(['ffa', 'team', 'boss', 'royale']);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_PAYLOAD = 8192;

const json = (res, status, value) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(value));
};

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
  try {
    socket.write(wsEncodeFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
    return true;
  } catch (_) {
    return false;
  }
}

function wsCloseSocket(socket, code = 1000) {
  if (!socket || socket.destroyed) return;
  try {
    if (socket.writable) {
      const payload = Buffer.allocUnsafe(2);
      payload.writeUInt16BE(code, 0);
      socket.end(wsEncodeFrame(0x8, payload));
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
  player.connected = false;
  player.lastSeen = Date.now();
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

function pushBoom(room, flushEvents = true) {
  const snap = BoomEngine.getSnapshot(room, flushEvents);
  const jsonStr = JSON.stringify(snap);
  const payload = `data: ${jsonStr}\n\n`;
  let wsFrame = null;
  for (const p of room.lobbyPlayers) {
    if (p.isBot) continue;
    const s = boomStreams.get(p.id);
    if (s && !s.destroyed && !s.writableEnded) {
      try {
        s.write(payload);
      } catch (_) {
        boomStreams.delete(p.id);
      }
    }
    const ws = boomSockets.get(p.id);
    if (ws && !ws.destroyed && ws.writable) {
      if (!wsFrame) wsFrame = wsEncodeFrame(0x1, Buffer.from(jsonStr, 'utf8'));
      try {
        ws.write(wsFrame);
      } catch (_) {
        boomSockets.delete(p.id);
      }
    }
  }
}

function authBoom(body) {
  const code = String(body.code || '').toUpperCase().trim();
  const room = boomRooms.get(code);
  if (!room) return { room: null, player: null };
  const player = room.lobbyPlayers.find((p) => !p.isBot && p.id === body.id && p.token === body.token);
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

const ORPHAN_ROOM_TTL_MS = 30000;
const IDLE_ROOM_TTL_MS = 600000;

function reapStaleRooms(now = Date.now()) {
  let reaped = 0;
  for (const room of Array.from(boomRooms.values())) {
    const humans = room.lobbyPlayers.filter((p) => !p.isBot);
    if (!humans.length) {
      closeBoomRoom(room);
      reaped++;
      continue;
    }
    const hasStream = humans.some((p) => hasActiveConn(p.id));
    const lastActivity = Math.max(room.created || 0, ...humans.map((p) => p.lastSeen || 0));
    const allDisconnected = humans.every((p) => !p.connected);
    if (!hasStream && allDisconnected) {
      const ttl = (room.status === 'lobby' || room.status === 'finished') ? ORPHAN_ROOM_TTL_MS : IDLE_ROOM_TTL_MS;
      if (now - lastActivity > ttl) {
        closeBoomRoom(room);
        reaped++;
      }
    }
  }
  return reaped;
}

function serveSafeFile(res, rootDir, relPath, cacheControl = 'no-store, must-revalidate', extraHeaders = null) {
  let decoded;
  try {
    decoded = decodeURIComponent(relPath);
  } catch (_) {
    return false;
  }
  if (decoded.includes('\0')) return false;
  const cleanRel = decoded.replace(/^\/+/, '');
  const fullPath = path.resolve(rootDir, cleanRel);
  if (!fullPath.startsWith(rootDir + path.sep) || !fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return false;
  }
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
  res.writeHead(200, {
    'Content-Type': mimeMap[ext] || 'application/octet-stream',
    'Cache-Control': cacheControl,
    'Pragma': 'no-cache',
    'Expires': '0',
    ...(extraHeaders || {})
  });
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,OPTIONS');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    if (u.pathname === '/api/health') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return json(res, 405, { error: 'Method not allowed' });
      }
      const payload = JSON.stringify({ ok: true, game: 'hogwarts-boom-online', version: '16.8.0', rooms: boomRooms.size });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      return res.end(req.method === 'HEAD' ? undefined : payload);
    }

    if (u.pathname === '/api/boom/maps' && req.method === 'GET') {
      return json(res, 200, MAPS.map((m) => ({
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
          humanCount: activeHumans.length,
          maxPlayers: BoomEngine.getRoomMaxPlayers(r)
        });
      }
      return json(res, 200, list.slice(0, 20));
    }

  if (u.pathname === '/api/boom/events' && req.method === 'GET') {
    const { room, player } = authBoom(Object.fromEntries(u.searchParams));
    if (!player) return json(res, 403, { error: 'Phiên chơi không hợp lệ.' });
    const prevStream = boomStreams.get(player.id);
    if (prevStream && !prevStream.destroyed && !prevStream.writableEnded) prevStream.end();
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(': connected\n\n');
    boomStreams.set(player.id, res);
    player.connected = true;
    player.lastSeen = Date.now();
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
    const chunks = [];
    let rawBytes = 0;
    try {
      for await (const chunk of req) {
        const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        rawBytes += bufChunk.length;
        if (rawBytes > 8192) {
          res.setHeader('Connection', 'close');
          json(res, 413, { error: 'Dữ liệu quá lớn.' });
          res.once('finish', () => {
            try { req.destroy(); } catch (_) {}
          });
          return;
        }
        chunks.push(bufChunk);
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      const body = JSON.parse(raw || '{}');
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return json(res, 400, { error: 'Yêu cầu JSON phải là đối tượng hợp lệ.' });
      }

      if (u.pathname === '/api/boom/create') {
        if (boomRooms.size >= 200) reapStaleRooms(Date.now());
        if (boomRooms.size >= 200) return json(res, 503, { error: 'Máy chủ đang đầy phòng.' });
        let code;
        do {
          code = crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
        } while (boomRooms.has(code));

        const id = crypto.randomUUID();
        const token = crypto.randomBytes(24).toString('hex');
        const mode = VALID_MODES.has(body.mode) ? body.mode : 'ffa';
        const room = BoomEngine.createBoomRoom({
          code,
          online: true,
          host: id,
          mode,
          mapIndex: Number.isInteger(body.mapIndex) ? body.mapIndex : (mode === 'boss' ? 3 : 0),
          bossId: body.bossId,
          fillBots: body.fillBots !== false
        });
        BoomEngine.addLobbyPlayer(room, {
          id,
          token,
          name: body.name || 'Phù Thủy',
          charId: body.charId || 'harry'
        });
        boomRooms.set(code, room);
        return json(res, 200, {
          code,
          id,
          token,
          mode: room.mode,
          mapIndex: room.mapIndex,
          bossId: room.bossId,
          maxPlayers: BoomEngine.getRoomMaxPlayers(room),
          snapshot: BoomEngine.getSnapshot(room, false)
        });
      }

      if (u.pathname === '/api/boom/join') {
        const code = String(body.code || '').toUpperCase().trim();
        const room = boomRooms.get(code);
        if (!room) return json(res, 404, { error: 'Không tìm thấy phòng. Kiểm tra lại mã 6 ký tự nhé.' });
        if (room.status !== 'lobby') return json(res, 409, { error: 'Phòng đang trong trận! Đợi về sảnh nhé.' });
        const humans = room.lobbyPlayers.filter((p) => !p.isBot);
        const maxPlayers = BoomEngine.getRoomMaxPlayers(room);
        if (humans.length >= maxPlayers) return json(res, 409, { error: `Phòng đã đủ ${maxPlayers} người chơi.` });

        const id = crypto.randomUUID();
        const token = crypto.randomBytes(24).toString('hex');
        BoomEngine.addLobbyPlayer(room, {
          id,
          token,
          name: body.name || `Phù Thủy ${humans.length + 1}`,
          charId: body.charId
        });
        pushBoom(room, false);
        return json(res, 200, {
          code: room.code,
          id,
          token,
          mode: room.mode,
          mapIndex: room.mapIndex,
          bossId: room.bossId,
          maxPlayers,
          snapshot: BoomEngine.getSnapshot(room, false)
        });
      }

      const { room, player } = authBoom(body);
      if (!player) return json(res, 403, { error: 'Phiên chơi đã hết hạn.' });
      player.lastSeen = Date.now();

      if (u.pathname === '/api/boom/input') {
        BoomEngine.setPlayerInput(room, player.id, body.input || body);
        return json(res, 200, { ok: true });
      }

      if (u.pathname === '/api/boom/emote') {
        if (typeof body.emoteId !== 'string' || !Object.hasOwn(EMOTE_BY_ID, body.emoteId)) {
          return json(res, 400, { error: 'Biểu cảm không hợp lệ.' });
        }
        const triggered = BoomEngine.triggerEmote(room, player.id, body.emoteId);
        if (triggered) pushBoom(room, true);
        return json(res, 200, { ok: triggered });
      }

      if (u.pathname === '/api/boom/select') {
        if (room.status !== 'lobby') return json(res, 409, { error: 'Chỉ đổi nhân vật ở sảnh chờ.' });
        BoomEngine.setLobbyPlayerChoice(room, player.id, body.charId, body.name, body.team);
        pushBoom(room, false);
        return json(res, 200, { ok: true });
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
        return json(res, 200, { ok: true });
      }

      if (player.id !== room.host) {
        return json(res, 403, { error: 'Chỉ chủ phòng mới có thể thực hiện.' });
      }

      if (u.pathname === '/api/boom/settings') {
        if (room.status !== 'lobby') return json(res, 409, { error: 'Chỉ chỉnh cài đặt ở sảnh.' });
        const prevMapIndex = room.mapIndex;
        const nextMode = VALID_MODES.has(body.mode) ? body.mode : room.mode;
        const nextMapIndex = Number.isInteger(body.mapIndex)
          ? Math.max(0, Math.min(MAPS.length - 1, body.mapIndex))
          : room.mapIndex;
        const nextMaxPlayers = BoomEngine.getRoomMaxPlayers({ mode: nextMode, mapIndex: nextMapIndex });
        const humans = room.lobbyPlayers.filter((p) => !p.isBot);
        if (humans.length > nextMaxPlayers) {
          return json(res, 409, {
            error: `Phòng đang có ${humans.length} người chơi, không thể thu nhỏ sức chứa xuống ${nextMaxPlayers} người.`
          });
        }
        room.mode = nextMode;
        room.mapIndex = nextMapIndex;
        if (typeof body.bossId === 'string' && Object.hasOwn(BOSS_BY_ID, body.bossId)) {
          room.bossId = body.bossId;
        } else if (nextMapIndex !== prevMapIndex) {
          room.bossId = getDefaultBossForMap(nextMapIndex);
        }
        BoomEngine.syncRoomLayout(room);
        pushBoom(room, false);
        return json(res, 200, { ok: true, maxPlayers: BoomEngine.getRoomMaxPlayers(room), bossId: room.bossId });
      }

      if (u.pathname === '/api/boom/start') {
        if (room.status === 'playing' || room.status === 'countdown') {
          return json(res, 409, { error: 'Trận đấu đang diễn ra, không thể khởi chạy lại giữa chừng.' });
        }
        room.lobbyPlayers = room.lobbyPlayers.filter((p) => !p.isBot);
        BoomEngine.startMatch(room, { mode: room.mode, mapIndex: room.mapIndex, bossId: room.bossId });
        pushBoom(room, true);
        return json(res, 200, { ok: true, status: room.status, snapshot: BoomEngine.getSnapshot(room, false) });
      }

      if (u.pathname === '/api/boom/lobby') {
        room.lobbyPlayers = room.lobbyPlayers.filter((p) => !p.isBot);
        room.players = [];
        room.status = 'lobby';
        BoomEngine.syncRoomLayout(room);
        pushBoom(room, false);
        return json(res, 200, { ok: true });
      }

      return json(res, 404, { error: 'API không tồn tại.' });
    } catch (_) {
      return json(res, 400, { error: 'Yêu cầu JSON không hợp lệ.' });
    }
  }

  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

  // Primary App: HOGWARTS BOOM ONLINE (served live from boom/)
  if (u.pathname === '/' || u.pathname === '/index.html') {
    if (serveSafeFile(res, path.resolve(__dirname, 'boom'), 'index.html')) return;
  }
  if (u.pathname === '/store' || u.pathname === '/store/' || u.pathname === '/store.html') {
    if (serveSafeFile(res, path.resolve(__dirname, 'boom'), 'store.html')) return;
  }
  if (u.pathname === '/style.css') {
    if (serveSafeFile(res, path.resolve(__dirname, 'boom'), 'style.css')) return;
  }
  if (u.pathname.startsWith('/src/')) {
    if (serveSafeFile(res, path.resolve(__dirname, 'boom', 'src'), u.pathname.slice('/src/'.length))) return;
    return json(res, 404, { error: 'Source module not found' });
  }
  if (u.pathname.startsWith('/shared/')) {
    if (serveSafeFile(res, path.resolve(__dirname, 'boom', 'shared'), u.pathname.slice('/shared/'.length))) return;
    return json(res, 404, { error: 'Shared module not found' });
  }
  if (u.pathname.startsWith('/assets/')) {
    if (serveSafeFile(res, path.resolve(__dirname, 'boom', 'assets'), u.pathname.slice('/assets/'.length))) return;
    return json(res, 404, { error: 'Asset not found' });
  }
  if (u.pathname === '/manifest.webmanifest') {
    if (serveSafeFile(res, path.resolve(__dirname, 'boom'), 'manifest.webmanifest', 'no-store, must-revalidate')) return;
    if (serveSafeFile(res, path.resolve(__dirname, 'dist'), 'manifest.webmanifest', 'no-store, must-revalidate')) return;
    return json(res, 404, { error: 'Manifest not found' });
  }
  if (u.pathname === '/sw.js') {
    const swHeaders = { 'Service-Worker-Allowed': '/' };
    if (serveSafeFile(res, path.resolve(__dirname, 'boom'), 'sw.js', 'no-store, must-revalidate', swHeaders)) return;
    if (serveSafeFile(res, path.resolve(__dirname, 'dist'), 'sw.js', 'no-store, must-revalidate', swHeaders)) return;
    return json(res, 404, { error: 'Service worker not found' });
  }
  if (u.pathname === '/favicon.svg') {
    if (serveSafeFile(res, path.resolve(__dirname, 'boom'), 'favicon.svg', 'public, max-age=3600')) return;
    if (serveSafeFile(res, path.resolve(__dirname, 'dist'), 'favicon.svg', 'public, max-age=3600')) return;
  }

    return json(res, 404, { error: 'Not found' });
  } catch (_) {
    if (!res.headersSent) return json(res, 400, { error: 'Yêu cầu không hợp lệ.' });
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
    const upgradeHeader = String(req.headers.upgrade || '').toLowerCase();
    const secKey = req.headers['sec-websocket-key'];
    if (upgradeHeader !== 'websocket' || typeof secKey !== 'string' || !secKey.trim()) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }
    const { room, player } = authBoom(Object.fromEntries(u.searchParams));
    if (!player) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(secKey.trim() + WS_GUID)
      .digest('base64');

    socket.setNoDelay(true);
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${acceptKey}\r\n` +
      '\r\n'
    );

    const prevWs = boomSockets.get(player.id);
    if (prevWs && prevWs !== socket && !prevWs.destroyed) {
      wsCloseSocket(prevWs, 1000);
    }
    boomSockets.set(player.id, socket);
    player.connected = true;
    player.lastSeen = Date.now();
    const activeP = room.players.find((q) => q.id === player.id);
    if (activeP) activeP.connected = true;
    pushBoom(room, false);

    let buf = Buffer.alloc(0);
    let fragChunks = [];
    let fragTotal = 0;
    let inFrag = false;
    let cleaned = false;

    const handleTextMessage = (text) => {
      player.lastSeen = Date.now();
      let msg;
      try {
        msg = JSON.parse(text);
      } catch (_) {
        return;
      }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;
      if (msg.type === 'ping') {
        wsSendJson(socket, { type: 'pong', ts: msg.ts, serverTime: Date.now() });
      } else if (msg.type === 'input') {
        BoomEngine.setPlayerInput(room, player.id, msg.input || {});
      } else if (msg.type === 'emote') {
        if (typeof msg.emoteId === 'string' && Object.hasOwn(EMOTE_BY_ID, msg.emoteId)) {
          if (BoomEngine.triggerEmote(room, player.id, msg.emoteId)) {
            pushBoom(room, true);
          }
        }
      }
    };

    const processChunk = (chunk) => {
      if (!chunk || !chunk.length) return;
      buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk);
      // Guard unframed buffer growth against slow-loris / garbage floods
      if (buf.length > MAX_WS_PAYLOAD * 2 + 32) {
        wsCloseSocket(socket, 1009);
        return;
      }

      while (buf.length >= 2) {
        const b0 = buf[0];
        const b1 = buf[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        if (!masked) {
          wsCloseSocket(socket, 1002);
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
            wsCloseSocket(socket, 1009);
            return;
          }
          payloadLen = lo;
          offset = 10;
        }

        if (payloadLen > MAX_WS_PAYLOAD) {
          wsCloseSocket(socket, 1009);
          return;
        }

        const maskLen = masked ? 4 : 0;
        const frameLen = offset + maskLen + payloadLen;
        if (buf.length < frameLen) break;

        const maskKey = buf.subarray(offset, offset + 4);
        const raw = buf.subarray(offset + 4, frameLen);
        const payload = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          payload[i] = raw[i] ^ maskKey[i & 3];
        }

        buf = buf.subarray(frameLen);

        if (opcode === 0x8) {
          // Close frame
          try {
            if (socket.writable) socket.end(wsEncodeFrame(0x8, payload.subarray(0, 2)));
          } catch (_) {}
          return;
        }
        if (opcode === 0x9) {
          // Ping -> Pong
          player.lastSeen = Date.now();
          try {
            if (socket.writable) socket.write(wsEncodeFrame(0xA, payload));
          } catch (_) {}
          continue;
        }
        if (opcode === 0xA) {
          // Pong
          player.lastSeen = Date.now();
          continue;
        }
        if (opcode === 0x1) {
          if (inFrag) {
            wsCloseSocket(socket, 1002);
            return;
          }
          if (fin) {
            handleTextMessage(payload.toString('utf8'));
          } else {
            inFrag = true;
            fragChunks = [payload];
            fragTotal = payload.length;
          }
          continue;
        }
        if (opcode === 0x0) {
          if (!inFrag) {
            wsCloseSocket(socket, 1002);
            return;
          }
          fragTotal += payload.length;
          if (fragTotal > MAX_WS_PAYLOAD) {
            wsCloseSocket(socket, 1009);
            return;
          }
          fragChunks.push(payload);
          if (fin) {
            const full = Buffer.concat(fragChunks);
            fragChunks = [];
            fragTotal = 0;
            inFrag = false;
            handleTextMessage(full.toString('utf8'));
          }
        }
      }
    };

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (boomSockets.get(player.id) === socket) {
        boomSockets.delete(player.id);
        if (!hasActiveConn(player.id)) {
          markPlayerDisconnected(room, player);
        }
      }
    };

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
          if (room.status !== prev || frame % 2 === 0) {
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
    console.log(`HOGWARTS BOOM ONLINE (Glossy 2D Boom 2007 · Full 15x13): http://localhost:${PORT}`);
  });
}

module.exports = { server, boomRooms, boomSockets, reapStaleRooms };
