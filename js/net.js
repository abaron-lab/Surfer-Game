// Mehrspieler: Raum-Code + direkte Verbindung (WebRTC über PeerJS).
const PREFIX = 'streetrush-v1-';
const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function makeCode() {
  let s = '';
  for (let i = 0; i < 5; i++) s += ALPH[Math.floor(Math.random() * ALPH.length)];
  return s;
}

export class Net {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.isHost = false;
    this.handlers = {};
    this.open = false;
  }

  on(type, fn) { this.handlers[type] = fn; }
  emit(type, data) { if (this.handlers[type]) this.handlers[type](data); }

  available() { return typeof window.Peer === 'function'; }

  host() {
    return new Promise((resolve, reject) => {
      if (!this.available()) return reject(new Error('Mehrspieler-Bibliothek nicht geladen'));
      this.isHost = true;
      const tryOpen = (attempt) => {
        const code = makeCode();
        const peer = new window.Peer(PREFIX + code, { debug: 0 });
        this.peer = peer;
        let settled = false;
        peer.on('open', () => { settled = true; resolve(code); });
        peer.on('error', (err) => {
          if (err.type === 'unavailable-id' && attempt < 4) { peer.destroy(); tryOpen(attempt + 1); return; }
          if (!settled) { settled = true; reject(err); } else this.emit('error', err);
        });
        peer.on('connection', (conn) => {
          if (this.conn && this.open) { conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); }); return; }
          this.attach(conn);
        });
        peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* egal */ } });
      };
      tryOpen(0);
    });
  }

  join(code) {
    return new Promise((resolve, reject) => {
      if (!this.available()) return reject(new Error('Mehrspieler-Bibliothek nicht geladen'));
      this.isHost = false;
      const peer = new window.Peer(undefined, { debug: 0 });
      this.peer = peer;
      let settled = false;
      const timer = setTimeout(() => { if (!settled) { settled = true; reject(new Error('Zeitüberschreitung – Raum nicht gefunden')); } }, 15000);
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code.toUpperCase().trim(), { reliable: true });
        this.attach(conn, () => { if (!settled) { settled = true; clearTimeout(timer); resolve(); } });
      });
      peer.on('error', (err) => {
        if (!settled) {
          settled = true; clearTimeout(timer);
          reject(err.type === 'peer-unavailable' ? new Error('Raum nicht gefunden') : err);
        } else this.emit('error', err);
      });
    });
  }

  attach(conn, onOpen) {
    this.conn = conn;
    conn.on('open', () => {
      this.open = true;
      if (onOpen) onOpen();
      this.emit('connected');
    });
    conn.on('data', (d) => { if (d && typeof d === 'object' && typeof d.t === 'string') this.emit('msg', d); });
    conn.on('close', () => { this.open = false; this.emit('closed'); });
    conn.on('error', () => { this.open = false; this.emit('closed'); });
  }

  send(obj) {
    if (this.conn && this.open) {
      try { this.conn.send(obj); } catch (e) { /* ignorieren */ }
    }
  }

  close() {
    try { if (this.conn) this.conn.close(); } catch (e) { /* */ }
    try { if (this.peer) this.peer.destroy(); } catch (e) { /* */ }
    this.conn = null; this.peer = null; this.open = false;
  }
}

// Computer-Gegner für Übungsrennen
export class Bot {
  constructor(seed, speedFn, skill = 0.97) {
    this.s = 0;
    this.lane = 1;
    this.x = 0;
    this.y = 0;
    this.skill = skill;
    this.speedFn = speedFn;
    this.r = seed >>> 0;
    this.pause = 0;
    this.nextCrash = 18 + this.rand() * 20;
    this.nextLane = 2;
    this.t = 0;
    this.jumpT = 0;
  }
  rand() { this.r = (this.r * 1664525 + 1013904223) >>> 0; return this.r / 4294967296; }
  update(dt) {
    this.t += dt;
    if (this.pause > 0) { this.pause -= dt; return; }
    this.s += this.speedFn(this.s) * this.skill * dt;
    if (this.t > this.nextCrash) { this.pause = 1.8; this.nextCrash = this.t + 15 + this.rand() * 25; }
    this.nextLane -= dt;
    if (this.nextLane <= 0) { this.lane = Math.max(0, Math.min(2, this.lane + (this.rand() < 0.5 ? -1 : 1))); this.nextLane = 0.8 + this.rand() * 2; }
    this.x += ((this.lane - 1) * 2.6 - this.x) * Math.min(1, dt * 10);
    if (this.jumpT <= 0 && this.rand() < dt * 0.5) this.jumpT = 0.55;
    if (this.jumpT > 0) { this.jumpT -= dt; this.y = Math.sin((1 - this.jumpT / 0.55) * Math.PI) * 1.4; } else this.y = 0;
  }
}
