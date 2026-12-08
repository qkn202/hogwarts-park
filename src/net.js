// HOGWARTS BOOM ONLINE v15.0 — Dual-Transport WebSocket + SSE 30Hz Multiplayer Client

const RECONNECT_BACKOFF_MS = [1000, 2000, 4000, 6000];
const MAX_RECONNECT_ATTEMPTS = 6;
const WS_CONNECT_TIMEOUT_MS = 4000;
const WS_PING_INTERVAL_MS = 2000;
const SSE_PING_INTERVAL_MS = 4000;

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export class BoomNetClient {
  constructor() {
    this.session = null;
    this.ws = null;
    this.es = null;
    this.connected = false;
    this.reconnecting = false;
    this.transport = null;
    this.pingMs = null;
    this.onSnapshot = null;
    this.onError = null;
    this.onStatus = null;
    this.lastSig = '';
    this.lastAt = 0;
    this.reconnectAttempt = 0;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this._wsOpenTimer = null;
    this._streamGen = 0;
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

  async fetchJson(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
    return data;
  }

  async checkServer() {
    try {
      const d = await this.fetchJson('/api/health');
      return Boolean(d && d.ok);
    } catch (_) {
      return false;
    }
  }

  async listRooms() {
    return this.fetchJson('/api/boom/rooms');
  }

  async createRoom({ name, charId, mode, mapIndex, bossId, fillBots = true, balloonId, trailId, storeToken }) {
    const payload = { name, charId, mode, mapIndex, fillBots };
    if (bossId) payload.bossId = bossId;
    if (balloonId) payload.balloonId = balloonId;
    if (trailId) payload.trailId = trailId;
    if (storeToken) payload.storeToken = storeToken;
    const data = await this.fetchJson('/api/boom/create', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    this.session = { code: data.code, id: data.id, token: data.token };
    this.inputSeq = 0;
    this.openStream();
    return data;
  }

  async joinRoom({ code, name, charId, balloonId, trailId, storeToken }) {
    const payload = { code, name, charId };
    if (balloonId) payload.balloonId = balloonId;
    if (trailId) payload.trailId = trailId;
    if (storeToken) payload.storeToken = storeToken;
    const data = await this.fetchJson('/api/boom/join', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    this.session = { code: data.code, id: data.id, token: data.token };
    this.inputSeq = 0;
    this.openStream();
    return data;
  }

  openStream() {
    this._clearReconnectTimer();
    this._cleanupTransport();
    this.reconnectAttempt = 0;
    this.reconnecting = false;
    this.connected = false;
    this.pingMs = null;
    this.lastSig = '';
    this.lastAt = 0;
    if (!this.session) {
      this.transport = null;
      this._emitStatus();
      return;
    }
    this._connectStream();
  }

  _connectStream() {
    this._cleanupTransport();
    if (!this.session) return;
    const gen = ++this._streamGen;
    if (typeof WebSocket !== 'undefined' && typeof location !== 'undefined' && location.host) {
      this._openWebSocket(gen);
    } else {
      this._openSSE(gen);
    }
  }

  _openWebSocket(gen) {
    if (gen !== this._streamGen || !this.session) return;
    const q = new URLSearchParams(this.session).toString();
    const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProto}//${location.host}/api/boom/ws?${q}`;

    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch (_) {
      this._openSSE(gen);
      return;
    }

    this.ws = ws;
    let opened = false;
    let fellBack = false;

    const fallbackToSSE = () => {
      if (fellBack || gen !== this._streamGen) return;
      fellBack = true;
      this._cleanupTransport();
      this._openSSE(gen);
    };

    this._wsOpenTimer = setTimeout(() => {
      this._wsOpenTimer = null;
      if (!opened && gen === this._streamGen) {
        fallbackToSSE();
      }
    }, WS_CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
      if (gen !== this._streamGen) {
        try { ws.close(); } catch (_) {}
        return;
      }
      opened = true;
      this._clearWsOpenTimer();
      this.transport = 'ws';
      this.connected = true;
      this.reconnecting = false;
      this.reconnectAttempt = 0;
      this._emitStatus();
      this._startWsPing(gen);
    };

    ws.onmessage = (ev) => {
      if (gen !== this._streamGen) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (_) {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'pong') {
        if (typeof msg.ts === 'number') {
          this.pingMs = Math.max(1, Math.round(nowMs() - msg.ts));
          this._emitStatus();
        }
        return;
      }

      if (msg.type === 'error') {
        if (this.onError) this.onError(msg.error || msg.message || 'Lỗi máy chủ WebSocket.');
        return;
      }

      if (msg.type === 'closed') {
        this._handleSnapshot({ code: msg.code || this.session?.code, status: 'closed' });
        return;
      }

      const snap = msg.type === 'snapshot' && msg.snapshot ? msg.snapshot : msg;
      this._handleSnapshot(snap);
    };

    ws.onerror = () => {
      if (gen !== this._streamGen) return;
      if (!opened) {
        fallbackToSSE();
      }
    };

    ws.onclose = () => {
      if (gen !== this._streamGen) return;
      this._clearWsOpenTimer();
      if (!opened) {
        fallbackToSSE();
        return;
      }
      this._cleanupTransport();
      this.connected = false;
      if (this.session) {
        this._scheduleReconnect();
      } else {
        this.transport = null;
        this._emitStatus();
      }
    };
  }

  _openSSE(gen) {
    if (gen !== this._streamGen || !this.session) return;
    if (typeof EventSource === 'undefined') {
      this.connected = false;
      this.transport = null;
      this._emitStatus();
      if (this.onError) this.onError('Trình duyệt không hỗ trợ kết nối realtime.');
      return;
    }

    const q = new URLSearchParams(this.session).toString();
    const es = new EventSource(`/api/boom/events?${q}`);
    this.es = es;

    es.onopen = () => {
      if (gen !== this._streamGen) {
        try { es.close(); } catch (_) {}
        return;
      }
      this.transport = 'sse';
      this.connected = true;
      this.reconnecting = false;
      this.reconnectAttempt = 0;
      this._emitStatus();
      this._startSsePing(gen);
    };

    es.onmessage = (ev) => {
      if (gen !== this._streamGen) return;
      try {
        const snap = JSON.parse(ev.data);
        this._handleSnapshot(snap);
      } catch (_) {}
    };

    es.onerror = () => {
      if (gen !== this._streamGen) return;
      this._cleanupTransport();
      this.connected = false;
      if (this.session) {
        this._scheduleReconnect();
      } else {
        this.transport = null;
        this._emitStatus();
      }
    };
  }

  _startWsPing(gen) {
    this._clearPingTimer();
    const sendPing = () => {
      if (
        gen !== this._streamGen ||
        !this.ws ||
        typeof WebSocket === 'undefined' ||
        this.ws.readyState !== WebSocket.OPEN
      ) {
        return;
      }
      try {
        this.ws.send(JSON.stringify({ type: 'ping', ts: nowMs() }));
      } catch (_) {}
    };
    sendPing();
    this.pingTimer = setInterval(sendPing, WS_PING_INTERVAL_MS);
  }

  _startSsePing(gen) {
    this._clearPingTimer();
    const measurePing = async () => {
      if (gen !== this._streamGen || !this.connected || this.transport !== 'sse') return;
      const t0 = nowMs();
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok && gen === this._streamGen && this.transport === 'sse') {
          this.pingMs = Math.max(1, Math.round(nowMs() - t0));
          this._emitStatus();
        }
      } catch (_) {}
    };
    measurePing();
    this.pingTimer = setInterval(measurePing, SSE_PING_INTERVAL_MS);
  }

  _handleSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return;
    if (snap.status === 'closed') {
      this.closeStream();
      this.session = null;
    }
    if (this.onSnapshot) this.onSnapshot(snap);
  }

  _scheduleReconnect() {
    if (!this.session) return;
    this._clearReconnectTimer();
    if (this.reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
      this.reconnecting = false;
      this.connected = false;
      this._emitStatus();
      if (this.onError) this.onError('Mất kết nối tới phòng Boom Online...');
      return;
    }

    const delay = RECONNECT_BACKOFF_MS[Math.min(this.reconnectAttempt, RECONNECT_BACKOFF_MS.length - 1)];
    this.reconnectAttempt++;
    this.reconnecting = true;
    this.connected = false;
    this._emitStatus();
    if (this.onError) {
      this.onError(`Mất kết nối — đang thử kết nối lại (${this.reconnectAttempt}/${MAX_RECONNECT_ATTEMPTS})...`);
    }

    const gen = this._streamGen;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (gen !== this._streamGen || !this.session) return;
      this._connectStream();
    }, delay);
  }

  _clearWsOpenTimer() {
    if (this._wsOpenTimer) {
      clearTimeout(this._wsOpenTimer);
      this._wsOpenTimer = null;
    }
  }

  _clearPingTimer() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  _cleanupTransport() {
    this._clearWsOpenTimer();
    this._clearPingTimer();
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch (_) {}
    }
    if (this.es) {
      const es = this.es;
      this.es = null;
      es.onopen = null;
      es.onmessage = null;
      es.onerror = null;
      try { es.close(); } catch (_) {}
    }
  }

  closeStream() {
    this._streamGen++;
    this._clearReconnectTimer();
    this._cleanupTransport();
    this.connected = false;
    this.reconnecting = false;
    this.reconnectAttempt = 0;
    this.transport = null;
    this.pingMs = null;
    this.lastSig = '';
    this.lastAt = 0;
    this._emitStatus();
  }

  async selectChar(charId, name, team, { balloonId, trailId, storeToken } = {}) {
    if (!this.session) return;
    const payload = { ...this.session, charId, name };
    if (team === 0 || team === 1) payload.team = team;
    if (balloonId) payload.balloonId = balloonId;
    if (trailId) payload.trailId = trailId;
    if (storeToken) payload.storeToken = storeToken;
    return this.fetchJson('/api/boom/select', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async updateSettings(settings) {
    if (!this.session) return;
    return this.fetchJson('/api/boom/settings', {
      method: 'POST',
      body: JSON.stringify({ ...this.session, ...settings })
    });
  }

  async startMatch() {
    if (!this.session) return;
    return this.fetchJson('/api/boom/start', {
      method: 'POST',
      body: JSON.stringify({ ...this.session })
    });
  }

  async backToLobby() {
    if (!this.session) return;
    return this.fetchJson('/api/boom/lobby', {
      method: 'POST',
      body: JSON.stringify({ ...this.session })
    });
  }

  async leaveRoom() {
    const sess = this.session;
    this.session = null;
    this.closeStream();
    if (!sess) return;
    try {
      await this.fetchJson('/api/boom/leave', {
        method: 'POST',
        body: JSON.stringify(sess)
      });
    } catch (_) {}
  }

  async sendEmote(emoteId) {
    if (!this.session || !emoteId) return;
    if (this.ws && typeof WebSocket !== 'undefined' && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'emote', emoteId }));
        return { ok: true, transport: 'ws' };
      } catch (_) {}
    }
    return this.fetchJson('/api/boom/emote', {
      method: 'POST',
      body: JSON.stringify({ ...this.session, emoteId })
    });
  }

  sendInput(input) {
    if (!this.session || !input) return;
    const sig =
      `${input.up ? 1 : 0}${input.down ? 1 : 0}${input.left ? 1 : 0}${input.right ? 1 : 0}` +
      `${input.bomb ? 1 : 0}${input.needle ? 1 : 0}${input.dart ? 1 : 0}` +
      `${input.ultimate ? 1 : 0}${input.remote ? 1 : 0}${input.throwBomb ? 1 : 0}`;
    const wsOpen = Boolean(
      this.ws && typeof WebSocket !== 'undefined' && this.ws.readyState === WebSocket.OPEN
    );
    const now = nowMs();
    const throttleMs = wsOpen ? 180 : 250;
    if (sig === this.lastSig && now - this.lastAt < throttleMs) return;
    this.lastSig = sig;
    this.lastAt = now;

    if (wsOpen) {
      try {
        this.ws.send(JSON.stringify({ type: 'input', input }));
        return;
      } catch (_) {}
    }

    this.inputSeq = (this.inputSeq || 0) + 1;
    fetch('/api/boom/input', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...this.session, seq: this.inputSeq, input })
    }).catch(() => {});
  }
}
