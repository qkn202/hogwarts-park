const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const HogwartsEngine = require('./hogwarts-engine.cjs');
const ClassicEngine = require('./engine.cjs');
const RemakeEngine = require('./remake-engine.cjs');
const PicoEngine = require('./pico-engine.cjs');
const THREE_BUILD_DIR = path.dirname(require.resolve('three'));

const rooms = new Map();
const streams = new Map();
const PORT = Number(process.env.PORT || 3017);

function engineFor(room) {
  if (room && room.edition === 'hogwarts') return HogwartsEngine;
  if (room && room.edition === 'pico') return PicoEngine;
  if (room && room.edition === 'remake') return RemakeEngine;
  return ClassicEngine;
}

const json = (res, status, value) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(value));
};

function push(r) {
  const E = engineFor(r);
  if (r.edition === 'hogwarts') {
    // Per-player Anti-Cheat Fog-of-War & Secret Role filtering!
    for (const p of r.players) {
      if (p.isBot) continue;
      const s = streams.get(p.id);
      if (s && !s.destroyed) {
        s.write(`data: ${JSON.stringify(E.snapshot(r, p.id))}\n\n`);
      }
    }
    const specSnap = `data: ${JSON.stringify(E.snapshot(r, null))}\n\n`;
    for (const sp of r.spectators || []) {
      const s = streams.get(sp.id);
      if (s && !s.destroyed) s.write(specSnap);
    }
    return;
  }

  const data = `data: ${JSON.stringify(E.snapshot(r))}\n\n`;
  for (const p of [...r.players, ...(r.spectators || [])]) {
    const s = streams.get(p.id);
    if (s && !s.destroyed) s.write(data);
  }
}

function auth(body) {
  const r = rooms.get(String(body.code || '').toUpperCase());
  const p = r && [...r.players, ...(r.spectators || [])].find(q => !q.isBot && q.id === body.id && q.token === body.token);
  return { r, p };
}

function closeRoom(r) {
  const E = engineFor(r);
  const baseSnap = r.edition === 'hogwarts' ? E.snapshot(r, null) : E.snapshot(r);
  const data = `data: ${JSON.stringify({ ...baseSnap, players: [], status: 'ended' })}\n\n`;
  for (const p of [...r.players, ...(r.spectators || [])]) {
    const stream = streams.get(p.id);
    if (stream) {
      stream.write(data);
      stream.end();
      streams.delete(p.id);
    }
  }
  rooms.delete(r.code);
}

function createPlayer(body, index, edition) {
  const name = String(body.name || 'Phù thủy').trim().slice(0, 18) || 'Phù thủy';
  const house = Number.isInteger(body.house) ? ((body.house % 4) + 4) % 4 : index % 4;
  const palette = HogwartsEngine.ROBE_PALETTE;
  const robeColor = typeof body.robeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.robeColor)
    ? body.robeColor
    : palette[index % palette.length].hex;

  return {
    id: crypto.randomUUID(),
    token: crypto.randomBytes(24).toString('hex'),
    name,
    house,
    robeColor,
    hat: typeof body.hat === 'string' ? body.hat.slice(0, 16) : 'wizard',
    cape: typeof body.cape === 'string' ? body.cape.slice(0, 16) : 'scarf',
    role: 'player',
    connected: true,
    x: edition === 'hogwarts' ? 1200 : edition === 'remake' ? 110 : (90 + index * 43),
    y: edition === 'hogwarts' ? 840 : edition === 'remake' ? ((index % 2 === 0 ? -1 : 1) * 28) : 526,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    dead: 0,
    keys: {},
    lastSeen: Date.now()
  };
}

function sanitizeInput(body) {
  const out = {
    left: body.left === true,
    right: body.right === true,
    up: body.up === true,
    down: body.down === true,
    jump: body.jump === true,
    spell: body.spell === true,
    toss: body.toss === true,
    dash: body.dash === true,
    anchor: body.anchor === true
  };
  if (Number.isFinite(body.moveX)) out.moveX = Math.max(-1, Math.min(1, Number(body.moveX)));
  if (Number.isFinite(body.moveY)) out.moveY = Math.max(-1, Math.min(1, Number(body.moveY)));
  return out;
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (u.pathname === '/api/health') return json(res, 200, { ok: true, game: 'hogwarts-social-deduction', version: '4.0.0' });

  if (u.pathname === '/api/rooms' && req.method === 'GET') {
    const open = [];
    for (const r of rooms.values()) {
      if (r.edition === 'hogwarts') {
        const humans = r.players.filter(p => !p.isBot);
        open.push({
          code: r.code,
          status: r.status,
          hostName: humans[0] ? humans[0].name : 'Chủ phòng',
          humanCount: humans.length,
          maxPlayers: 12,
          fillBots: Boolean(r.fillBots)
        });
      }
    }
    return json(res, 200, open.slice(0, 20));
  }

  if (u.pathname === '/api/levels') {
    const edition = u.searchParams.get('edition');
    if (edition === 'classic') return json(res, 200, ClassicEngine.levels);
    if (edition === 'remake') return json(res, 200, RemakeEngine.levels);
    if (edition === 'pico') return json(res, 200, PicoEngine.levels);
    return json(res, 200, HogwartsEngine.levels);
  }

  if (u.pathname === '/api/events') {
    const { r, p } = auth(Object.fromEntries(u.searchParams));
    if (!p) return json(res, 403, { error: 'Phiên chơi không hợp lệ.' });
    streams.get(p.id)?.end();
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(': connected\n\n');
    streams.set(p.id, res);
    p.connected = true;
    p.lastSeen = Date.now();
    push(r);
    req.on('close', () => {
      if (streams.get(p.id) === res) {
        streams.delete(p.id);
        p.keys = {};
        p.connected = false;
        p.lastSeen = Date.now();
        push(r);
      }
    });
    return;
  }

  if (req.method === 'POST' && u.pathname.startsWith('/api/')) {
    let raw = '';
    try {
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 8192) return json(res, 413, { error: 'Dữ liệu quá lớn.' });
      }
      const body = JSON.parse(raw || '{}');

      if (u.pathname === '/api/create') {
        if (rooms.size >= 300) return json(res, 503, { error: 'Máy chủ đang đầy. Thử lại sau nhé.' });
        let code;
        do {
          code = crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
        } while (rooms.has(code));

        const edition = body.edition === 'hogwarts'
          ? 'hogwarts'
          : body.edition === 'pico'
            ? 'pico'
            : body.edition === 'remake'
              ? 'remake'
              : 'classic';

        const p = createPlayer(body, 0, edition);
        const r = {
          code,
          edition,
          difficulty: body.difficulty === 'hardcore' ? 'hardcore' : 'standard',
          host: p.id,
          players: [p],
          spectators: [],
          status: 'lobby',
          level: 0,
          targetCount: Math.max(4, Math.min(12, Number(body.targetCount || 8))),
          fillBots: body.fillBots !== false,
          created: Date.now()
        };
        rooms.set(code, r);
        return json(res, 200, { code, id: p.id, token: p.token, role: p.role, edition });
      }

      if (u.pathname === '/api/join') {
        const r = rooms.get(String(body.code || '').toUpperCase());
        if (!r) return json(res, 404, { error: 'Không tìm thấy phòng. Kiểm tra lại mã nhé.' });
        if (r.status !== 'lobby') return json(res, 409, { error: 'Phòng đang trong ván đấu. Hãy đợi về sảnh hoặc vào Xem.' });
        const maxCap = r.edition === 'hogwarts' ? 12 : 8;
        const humanPlayers = r.players.filter(q => !q.isBot);
        if (humanPlayers.length >= maxCap) return json(res, 409, { error: `Phòng đã đủ ${maxCap} người.` });
        const p = createPlayer(body, humanPlayers.length, r.edition);
        r.players.push(p);
        push(r);
        return json(res, 200, { code: r.code, id: p.id, token: p.token, role: p.role, edition: r.edition });
      }

      if (u.pathname === '/api/spectate') {
        const r = rooms.get(String(body.code || '').toUpperCase());
        if (!r) return json(res, 404, { error: 'Không tìm thấy phòng để xem. Kiểm tra mã phòng nhé.' });
        r.spectators ??= [];
        if (r.spectators.length >= 100) return json(res, 409, { error: 'Khán đài đang đầy. Thử lại sau nhé.' });
        const p = { id: crypto.randomUUID(), token: crypto.randomBytes(24).toString('hex'), role: 'spectator', connected: false, lastSeen: Date.now() };
        r.spectators.push(p);
        return json(res, 200, { code: r.code, id: p.id, token: p.token, role: p.role, edition: r.edition });
      }

      const { r, p } = auth(body);
      if (!p) return json(res, 403, { error: 'Phiên chơi đã hết hạn. Vào lại phòng nhé.' });
      p.lastSeen = Date.now();

      if (p.role === 'spectator') {
        if (u.pathname === '/api/leave') {
          streams.get(p.id)?.end();
          streams.delete(p.id);
          r.spectators = r.spectators.filter(q => q !== p);
          push(r);
          return json(res, 200, { ok: true });
        }
        return json(res, 403, { error: 'Khán giả chỉ xem, không điều khiển trận đấu.' });
      }

      if (u.pathname === '/api/input') {
        p.keys = sanitizeInput(body);
        return json(res, 200, { ok: true });
      }

      if (u.pathname === '/api/action' && r.edition === 'hogwarts') {
        const resAct = HogwartsEngine.performAction(r, p.id, body.action || body);
        push(r);
        return json(res, 200, resAct);
      }

      if (u.pathname === '/api/leave') {
        streams.get(p.id)?.end();
        streams.delete(p.id);
        r.players = r.players.filter(q => q !== p);
        const humansLeft = r.players.filter(q => !q.isBot);
        if (!humansLeft.length) closeRoom(r);
        else {
          r.host = humansLeft[0].id;
          if (r.edition !== 'hogwarts' && r.status === 'playing') r.status = 'lobby';
          push(r);
        }
        return json(res, 200, { ok: true });
      }

      if (p.id !== r.host) return json(res, 403, { error: 'Chỉ chủ phòng có thể thực hiện.' });
      const E = engineFor(r);

      if (u.pathname === '/api/settings' && r.edition === 'hogwarts') {
        if (Number.isFinite(body.targetCount)) r.targetCount = Math.max(4, Math.min(12, Number(body.targetCount)));
        if (typeof body.fillBots === 'boolean') r.fillBots = body.fillBots;
        push(r);
        return json(res, 200, { ok: true });
      }

      if (u.pathname === '/api/start') {
        r.players = r.players.filter(q => !q.isBot && q.connected);
        if (r.edition === 'hogwarts') {
          if (Number.isFinite(body.targetCount)) r.targetCount = Math.max(4, Math.min(12, Number(body.targetCount)));
          if (typeof body.fillBots === 'boolean') r.fillBots = body.fillBots;
          if (!r.fillBots && r.players.length < 4) {
            return json(res, 409, { error: 'Cần ít nhất 4 người thật (hoặc bật Tự thêm AI Bot phù thủy).' });
          }
          HogwartsEngine.init(r, { fillBots: r.fillBots });
        } else {
          if (r.players.length < 2) return json(res, 409, { error: 'Cần ít nhất 2 người đã kết nối.' });
          if (r.status !== 'lobby' && r.status !== 'won') return json(res, 409, { error: 'Phòng đã bắt đầu.' });
          const selected = Number(body.level ?? r.level);
          if (!Number.isInteger(selected) || selected < 0 || selected >= E.levels.length) {
            return json(res, 400, { error: 'Map không hợp lệ.' });
          }
          r.level = selected;
          if (r.status === 'lobby') r.deaths = 0;
          E.init(r);
        }
      } else if (u.pathname === '/api/retry') {
        if (r.status === 'lobby') return json(res, 409, { error: 'Phòng chưa bắt đầu.' });
        if (r.edition === 'hogwarts') {
          r.players = r.players.filter(q => !q.isBot && q.connected);
          HogwartsEngine.init(r, { fillBots: r.fillBots });
        } else {
          E.init(r);
        }
      } else if (u.pathname === '/api/next') {
        if (r.edition !== 'hogwarts' && r.status !== 'won') return json(res, 409, { error: 'Hãy hoàn thành màn hiện tại.' });
        r.players = r.players.filter(q => !q.isBot && q.connected);
        r.status = 'lobby';
      } else if (u.pathname === '/api/lobby') {
        r.players = r.players.filter(q => !q.isBot && q.connected);
        r.status = 'lobby';
      } else {
        return json(res, 404, { error: 'Không tìm thấy thao tác.' });
      }
      push(r);
      return json(res, 200, { ok: true });
    } catch (_) {
      return json(res, 400, { error: 'Yêu cầu không hợp lệ.' });
    }
  }

  if (u.pathname === '/hogwarts-engine.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    return fs.createReadStream(path.join(__dirname, 'hogwarts-engine.cjs')).pipe(res);
  }
  if (u.pathname === '/engine.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    return fs.createReadStream(path.join(__dirname, 'engine.cjs')).pipe(res);
  }
  if (u.pathname === '/remake-engine.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    return fs.createReadStream(path.join(__dirname, 'remake-engine.cjs')).pipe(res);
  }
  if (u.pathname === '/pico-engine.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    return fs.createReadStream(path.join(__dirname, 'pico-engine.cjs')).pipe(res);
  }
  if (u.pathname === '/vendor/three/three.module.js' || u.pathname === '/vendor/three/three.core.js') {
    const fname = path.basename(u.pathname);
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    return fs.createReadStream(path.join(THREE_BUILD_DIR, fname)).pipe(res);
  }

  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

  if (u.pathname.startsWith('/assets/')) {
    const assetName = path.basename(u.pathname);
    const assetPath = path.join(__dirname, 'dist', 'assets', assetName);
    if (fs.existsSync(assetPath)) {
      const ext = path.extname(assetName).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'public, max-age=3600' });
      return fs.createReadStream(assetPath).pipe(res);
    }
    return json(res, 404, { error: 'Asset not found' });
  }

  const staticFiles = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/style.css': 'style.css',
    '/game.js': 'game.js',
    '/hogwarts-audio.js': 'hogwarts-audio.js',
    '/hogwarts-renderer-3d.js': 'hogwarts-renderer-3d.js',
    '/pico-audio.js': 'pico-audio.js',
    '/pico-renderer-3d.js': 'pico-renderer-3d.js',
    '/remake-audio.js': 'remake-audio.js',
    '/remake-renderer.js': 'remake-renderer.js',
    '/map-scenes.js': 'map-scenes.js',
    '/supabase.js': 'supabase.js',
    '/favicon.svg': 'favicon.svg'
  };
  const file = staticFiles[u.pathname];
  if (!file) return json(res, 404, { error: 'Not found' });
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] + '; charset=utf-8' });
  fs.createReadStream(path.join(__dirname, 'dist', file)).pipe(res);
});

function pruneDisconnected(r) {
  const humans = r.players.filter(p => !p.isBot);
  if (r.status !== 'playing' || !humans.some(p => p.connected)) return;
  const gone = humans.filter(p => !p.connected && Date.now() - p.lastSeen > 15000);
  if (!gone.length) return;
  r.players = r.players.filter(p => !gone.includes(p));
  const remHumans = r.players.filter(p => !p.isBot);
  if (!remHumans.length) {
    closeRoom(r);
    return;
  }
  if (!remHumans.some(p => p.id === r.host)) r.host = remHumans[0].id;
  if (r.edition !== 'hogwarts' && r.players.length < 2) r.status = 'lobby';
  push(r);
}

let frame = 0;
setInterval(() => {
  for (const r of rooms.values()) {
    for (const p of r.players) {
      if (!p.isBot && Date.now() - p.lastSeen > 2000) p.keys = {};
    }
    pruneDisconnected(r);
    if (!rooms.has(r.code)) continue;
    engineFor(r).tick(r);
    if (frame % 2 === 0) push(r);
    const humans = r.players.filter(p => !p.isBot);
    if (humans.length && humans.every(p => !p.connected) && Date.now() - Math.max(...humans.map(p => p.lastSeen)) > 600000) {
      closeRoom(r);
    }
    r.spectators = (r.spectators || []).filter(p => p.connected || Date.now() - p.lastSeen < 600000);
  }
  frame++;
}, 1000 / 60).unref();

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => console.log(`Hogwarts — Kẻ Phản Bội Áo Chùng 3D: http://localhost:${PORT}`));
}

module.exports = { server, rooms };
