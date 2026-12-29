// WebRTC Peer-to-Peer multiplayer over local Wi-Fi / internet via PeerJS

import { RELAY } from './relay-settings.js';

const ROOM_PREFIX = 'hangglide-c64-';
const CONNECT_SECONDS = 25; // How long to keep trying before giving up

// Accepts the address on its own, or as copied with turn: in front or a port behind
export function getIceServers({ address, username, password } = RELAY) {
  const servers = [{ urls: 'stun:stun.l.google.com:19302' }];
  const host = address.trim().replace(/^(turns?|stun|https?):(\/\/)?/i, '').replace(/[:/?].*$/, '');
  if (host && username.trim() && password.trim()) {
    servers.push({
      // Several ways in, because some networks block all but web traffic
      urls: [
        `turn:${host}:80`,
        `turn:${host}:80?transport=tcp`,
        `turn:${host}:443`,
        `turns:${host}:443?transport=tcp`,
      ],
      username: username.trim(),
      credential: password.trim(),
    });
  }
  return servers;
}

const peerOptions = () => ({ debug: 0, config: { iceServers: getIceServers(), sdpSemantics: 'unified-plan' } });

export class NetManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest'
    this.roomCode = '';
    this.connectTimer = null;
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
    clearTimeout(this.connectTimer);
    const { conn } = this;
    if (conn) {
      if (!conn.open) this.conn = null; // Abandoning an attempt is not a disconnection
      try {
        conn.close();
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

    this.peer = new window.Peer(`${ROOM_PREFIX}${this.roomCode}`, peerOptions());

    this.peer.on('open', () => {
      this.onStatus(`ROOM CODE: ${this.roomCode} — WAITING FOR P2...`);
    });

    this.peer.on('connection', (conn) => {
      if (this.isConnected()) {
        conn.close();
        return;
      }
      // An earlier attempt that never got through must not block a new one
      const stuck = this.conn;
      this.conn = null;
      stuck?.close();
      this.onStatus(`ROOM ${this.roomCode}: PLAYER 2 FOUND, CONNECTING...`);
      this.setupConnection(conn);
    });

    this.peer.on('error', (err) => {
      // Player 2 gave up before the link was made
      if (err.type === 'peer-unavailable') {
        this.onStatus(`PLAYER 2 LEFT. ROOM ${this.roomCode} IS STILL OPEN.`);
        return;
      }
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
    this.connectTimer = setTimeout(() => {
      this.cleanup();
      this.onStatus('CANNOT REACH THE MEETING SERVER. CHECK YOUR INTERNET CONNECTION.', true);
    }, CONNECT_SECONDS * 1000);

    const peer = new window.Peer(peerOptions());
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer || this.conn) return;
      this.setupConnection(peer.connect(`${ROOM_PREFIX}${code}`, { reliable: true }));
    });

    peer.on('error', (err) => {
      if (this.peer !== peer || this.isConnected()) return;
      this.cleanup();
      this.onStatus(
        err.type === 'peer-unavailable'
          ? `ROOM ${code} NOT FOUND. CHECK THE CODE, OR ASK FOR A NEW ONE.`
          : `NET ERROR: ${err.type || 'FAILED'}`,
        true
      );
    });
  }

  // The two computers found each other but no link could be made
  giveUp(conn) {
    if (this.conn !== conn) return;
    clearTimeout(this.connectTimer);
    const reason = getIceServers().length > 1 ? 'EVEN THROUGH THE RELAY' : 'AND NO RELAY IS SET UP';
    if (this.role === 'host') {
      this.conn = null;
      conn.close();
      this.onStatus(`PLAYER 2 COULD NOT GET THROUGH, ${reason}. ROOM ${this.roomCode} IS STILL OPEN.`, true);
    } else {
      this.cleanup();
      this.onStatus(`FOUND THE ROOM BUT COULD NOT GET THROUGH, ${reason}.`, true);
    }
  }

  setupConnection(conn) {
    let opened = false;
    this.conn = conn;
    clearTimeout(this.connectTimer);
    this.connectTimer = setTimeout(() => this.giveUp(conn), CONNECT_SECONDS * 1000);
    conn.on('open', () => {
      if (this.conn !== conn) return;
      clearTimeout(this.connectTimer);
      opened = true;
      this.onStatus(`CONNECTED TO ROOM ${this.roomCode}!`);
      this.onConnected(this.role);
    });

    conn.on('data', (data) => {
      this.onMessage(data);
    });

    const lost = () => {
      if (this.conn !== conn) return;
      if (!opened) {
        this.giveUp(conn);
        return;
      }
      this.conn = null;
      this.onDisconnected();
    };
    conn.on('close', lost);
    conn.on('error', lost);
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
