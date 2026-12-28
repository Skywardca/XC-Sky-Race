// WebRTC Peer-to-Peer multiplayer over local Wi-Fi / internet via PeerJS

const ROOM_PREFIX = 'hangglide-c64-';

export class NetManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest'
    this.roomCode = '';
    this.onStatus = () => {};
    this.onConnected = () => {};
    this.onMessage = () => {};
    this.onDisconnected = () => {};
  }

  isConnected() {
    return Boolean(this.conn && this.conn.open);
  }

  generateCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  cleanup() {
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // Ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    this.role = null;
    this.roomCode = '';
  }

  hostGame() {
    this.cleanup();
    if (typeof window.Peer === 'undefined') {
      this.onStatus('PEERJS UNAVAILABLE (OFFLINE?)', true);
      return;
    }

    this.role = 'host';
    this.roomCode = this.generateCode();
    this.onStatus(`CREATING ROOM ${this.roomCode}...`);

    this.peer = new window.Peer(`${ROOM_PREFIX}${this.roomCode}`, { debug: 0 });

    this.peer.on('open', () => {
      this.onStatus(`ROOM CODE: ${this.roomCode} — WAITING FOR P2...`);
    });

    this.peer.on('connection', (conn) => {
      if (this.conn) {
        conn.close();
        return;
      }
      this.setupConnection(conn);
    });

    this.peer.on('error', (err) => {
      this.onStatus(`NET ERROR: ${err.type || 'FAILED'}`, true);
    });
  }

  joinGame(rawCode) {
    this.cleanup();
    if (typeof window.Peer === 'undefined') {
      this.onStatus('PEERJS UNAVAILABLE (OFFLINE?)', true);
      return;
    }

    const code = String(rawCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

    if (code.length !== 4) {
      this.onStatus('ENTER A 4-CHAR ROOM CODE', true);
      return;
    }

    this.role = 'guest';
    this.roomCode = code;
    this.onStatus(`CONNECTING TO ${code}...`);

    this.peer = new window.Peer({ debug: 0 });

    this.peer.on('open', () => {
      const conn = this.peer.connect(`${ROOM_PREFIX}${code}`, { reliable: true });
      this.setupConnection(conn);
    });

    this.peer.on('error', (err) => {
      this.onStatus(`NET ERROR: ${err.type || 'ROOM NOT FOUND'}`, true);
    });
  }

  setupConnection(conn) {
    this.conn = conn;
    conn.on('open', () => {
      this.onStatus(`CONNECTED TO ROOM ${this.roomCode}!`);
      this.onConnected(this.role);
    });

    conn.on('data', (data) => {
      this.onMessage(data);
    });

    conn.on('close', () => {
      this.conn = null;
      this.onDisconnected();
    });

    conn.on('error', () => {
      this.conn = null;
      this.onDisconnected();
    });
  }

  send(payload) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(payload);
      } catch {
        // Ignore transient send errors
      }
    }
  }
}

export const netManager = new NetManager();
