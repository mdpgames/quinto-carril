// Red sin servidor propio. PeerJS solo presenta a los navegadores entre sí; los datos van directo.
import { RULES } from './sim.js';
import { addTime, lastDays, persist, save } from './store.js';

// Las pruebas locales usan otra red, para no mezclar tiempos con el ranking público.
const PREFIX = `quinto-carril-${location.hostname.endsWith('github.io') ? '' : 'prueba-'}r${RULES}-`;
const ABC = 'ABCDEFGHJKLMNPQRTUVWXYZ'; // sin letras que se confundan con números
const SILENCE = 12000;
export const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => ABC[n % ABC.length]).join('');
export const cleanCode = (t) => String(t || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

let library;
function loadPeer() {
  library ||= new Promise((ok, no) => {
    if (window.Peer) return ok(window.Peer);
    const s = document.createElement('script');
    s.src = new URL('./peerjs.min.js', import.meta.url).href;
    s.onload = () => ok(window.Peer);
    s.onerror = () => { library = null; no(new Error('sin conexión')); };
    document.head.append(s);
  });
  return library;
}

// on: { open(), message(data), close(), error(tipo) } — tipos: 'no-existe', 'sin-conexion', 'codigo-usado'
export class Link {
  constructor(code, isHost, on, quick = false) {
    Object.assign(this, { code, isHost, on, quick, ended: false, opened: false, send_: null });
    this.lastSeen = Date.now();
    this.local();
    this.remote();
    this.beat = setInterval(() => {
      if (!this.opened) return;
      this.raw({ t: 'latido' });
      if (Date.now() - this.lastSeen > SILENCE) this.finish('close');
    }, 3000);
  }
  begin(send) {
    if (this.opened || this.ended) return false;
    this.opened = true;
    this.send_ = send;
    this.lastSeen = Date.now();
    clearTimeout(this.retry);
    // Suelta el código para que lo pueda usar la próxima pareja; la conexión directa sigue.
    setTimeout(() => { if (this.peer && !this.peer.destroyed) this.peer.disconnect(); }, 1500);
    this.on.open();
    return true;
  }
  receive(data) {
    if (this.ended || !data || typeof data !== 'object') return;
    this.lastSeen = Date.now();
    if (data.t === 'chau') this.finish('close');
    else if (data.t !== 'latido') this.on.message(data);
  }
  raw(data) { try { this.send_?.(data); } catch { /* el latido detecta el corte */ } }
  send(data) { if (this.opened && !this.ended) this.raw(data); }

  // Dos pestañas del mismo navegador se hablan sin internet.
  local() {
    if (!window.BroadcastChannel || location.search.includes('solo-red')) return;
    const ch = (this.channel = new BroadcastChannel(PREFIX + this.code));
    const mine = Math.random();
    let other = null;
    const talk = (to) => (data) => ch.postMessage({ from: mine, to, data });
    ch.onmessage = ({ data: m }) => {
      if (this.isHost && m.hola && !this.opened) { other = m.from; ch.postMessage({ from: mine, to: other, si: 1 }); this.begin(talk(other)); }
      else if (!this.isHost && m.si && m.to === mine) { other = m.from; this.begin(talk(other)); }
      else if (m.to === mine && m.from === other && m.data) this.receive(m.data);
    };
    if (!this.isHost) ch.postMessage({ from: mine, hola: 1 });
  }
  async remote() {
    let Peer;
    try { Peer = await loadPeer(); } catch { this.offline(); return; }
    if (this.ended || this.opened) return;
    const peer = (this.peer = this.isHost ? new Peer(PREFIX + this.code) : new Peer());
    const wire = (conn) => {
      conn.on('data', (d) => { if (this.conn === conn) this.receive(d); });
      conn.on('close', () => { if (this.conn === conn) this.finish('close'); });
    };
    const accept = (conn) => { conn.on('open', () => { if (this.begin((d) => conn.send(d))) this.conn = conn; else conn.close(); }); wire(conn); };
    const started = Date.now();
    const call = () => {
      if (this.ended || this.opened || peer.destroyed) return;
      accept(peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' }));
      clearTimeout(this.retry);
      this.retry = setTimeout(call, 9000);
      if (Date.now() - started > (this.quick ? 15000 : 45000)) this.finish('error', 'no-existe');
    };
    peer.on('open', () => { this.online = true; this.on.online?.(); if (!this.isHost) call(); });
    peer.on('connection', (conn) => {
      if (!this.isHost || this.opened) { conn.on('open', () => conn.close()); return; }
      accept(conn);
    });
    // El celular corta el aviso de sala cuando la app queda atrás (por ejemplo, al mandar el link).
    peer.on('disconnected', () => { if (!this.ended && !this.opened) this.wake(); });
    peer.on('error', (e) => {
      if (this.ended || this.opened) return;
      if (e.type === 'peer-unavailable') {
        if (this.quick || Date.now() - started > 12000) this.finish('error', 'no-existe');
        else { clearTimeout(this.retry); this.retry = setTimeout(call, 2000); }
      } else if (e.type === 'unavailable-id') this.finish('error', 'codigo-usado');
      else if (peer.destroyed || ['network', 'server-error', 'socket-error', 'browser-incompatible'].includes(e.type)) {
        if (!this.online) this.offline();
      }
    });
    this.onShow = () => { if (!document.hidden) this.wake(); };
    document.addEventListener('visibilitychange', this.onShow);
  }
  offline() {
    if (this.ended || this.opened) return;
    if (this.isHost && !this.quick) this.on.offline?.();
    else this.retry = setTimeout(() => { if (!this.opened) this.finish('error', 'sin-conexion'); }, 1500);
  }
  wake() {
    setTimeout(() => { if (this.peer && !this.ended && !this.opened && this.peer.disconnected && !this.peer.destroyed) this.peer.reconnect(); }, 600);
  }
  finish(kind, detail) {
    if (this.ended) return;
    this.shut();
    this.on[kind]?.(detail);
  }
  shut() {
    if (this.ended) return;
    this.raw({ t: 'chau' });
    this.ended = true;
    clearInterval(this.beat);
    clearTimeout(this.retry);
    document.removeEventListener('visibilitychange', this.onShow);
    const { channel, peer } = this;
    setTimeout(() => { channel?.close(); peer?.destroy(); }, 300);
  }
}

// Rival al azar: entra a la sala fija si hay alguien; si no, la abre y espera.
export function quickMatch(on) {
  const state = { link: null, ended: false };
  const enter = () => {
    if (state.ended) return;
    state.link = new Link('RAPIDA', false, {
      ...on,
      open: () => on.open(false),
      error: (e) => (e === 'no-existe' ? wait() : on.error(e)),
    }, true);
  };
  const wait = () => {
    if (state.ended) return;
    state.link = new Link('RAPIDA', true, {
      ...on,
      open: () => on.open(true),
      error: (e) => (e === 'codigo-usado' ? setTimeout(enter, 400 + Math.random() * 1500) : on.error(e)),
    }, true);
  };
  enter();
  return { get link() { return state.link; }, stop() { state.ended = true; state.link?.shut(); } };
}

// Ranking entre jugadores: quien está conectado comparte los tiempos que conoce de los últimos 7 días.
// Uno hace de punto de encuentro; si se va, otro toma su lugar. Cada tiempo se rejuega antes de aceptarlo.
class Ranking {
  constructor() { this.conns = new Set(); this.state = 'apagado'; this.watch = null; this.queue = []; this.busy = () => false; }
  // Abrir una conexión puede trabar la pantalla un par de segundos: durante una carrera se espera.
  calm(fn) { if (this.busy()) setTimeout(() => this.calm(fn), 1500); else fn(); }
  set(state) { this.state = state; this.watch?.(); }
  get people() { return this.hub ? this.conns.size : this.conns.size ? Math.max(1, this.others || 1) : 0; }
  async start() {
    if (this.on) return;
    this.on = true;
    // Pulso: quien cierra el navegador de golpe no avisa; a los 45 s sin señal se lo da de baja.
    setInterval(() => {
      for (const c of this.conns) {
        if (Date.now() - c.seen > 45000) { c.close(); this.drop(c); } else this.tell(c, { t: 'pulso' });
      }
    }, 12000);
    this.set('buscando');
    this.join(0);
  }
  join(slot) { this.calm(() => this.connect(slot)); }
  async connect(slot) {
    let Peer;
    try { Peer = await loadPeer(); } catch { this.fail(); return; }
    const id = `${PREFIX}ranking-${slot}`;
    const peer = (this.peer = new Peer());
    let settled = false;
    const leave = (next, wait) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      peer.destroy();
      setTimeout(next, wait);
    };
    // Si no contesta (celular dormido), se prueba el punto de encuentro siguiente.
    const timer = setTimeout(() => leave(() => (slot < 2 ? this.join(slot + 1) : this.fail()), 200), 9000);
    peer.on('open', () => {
      const conn = peer.connect(id, { reliable: true, serialization: 'json' });
      conn.on('open', () => { clearTimeout(timer); this.hub = false; this.attach(conn); this.set('conectado'); });
      conn.on('close', () => leave(() => this.join(0), 800 + Math.random() * 3000));
    });
    peer.on('error', (e) => {
      if (e.type === 'peer-unavailable') leave(() => this.calm(() => this.host(slot, Peer)), Math.random() * 500);
      else if (!this.conns.size) leave(() => this.fail(), 0);
    });
  }
  host(slot, Peer) {
    const peer = (this.peer = new Peer(`${PREFIX}ranking-${slot}`));
    peer.on('open', () => { this.hub = true; this.set('conectado'); });
    peer.on('connection', (conn) => {
      if (this.conns.size >= 30) { conn.on('open', () => conn.close()); return; }
      conn.on('open', () => this.attach(conn));
    });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 3000); });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') { peer.destroy(); setTimeout(() => this.join(slot), 500 + Math.random() * 1500); }
      else if (!this.hub) { peer.destroy(); this.fail(); }
    });
  }
  fail() {
    this.set('sin conexión');
    setTimeout(() => { this.set('buscando'); this.join(0); }, 45000);
  }
  attach(conn) {
    conn.seen = Date.now();
    this.conns.add(conn);
    conn.on('close', () => this.drop(conn));
    conn.on('data', (m) => this.receive(conn, m));
    const have = {};
    for (const d of lastDays()) have[d] = Object.values(save.days[d] || {}).map((e) => [e.pid, e.ms]);
    conn.send({ t: 'tengo', have });
    this.count();
  }
  drop(conn) { if (this.conns.delete(conn)) this.count(); }
  count() {
    if (this.hub) for (const c of this.conns) this.tell(c, { t: 'gente', n: this.conns.size });
    this.watch?.();
  }
  tell(conn, m) { try { conn.send(m); } catch { /* se va solo con close */ } }
  receive(conn, m) {
    conn.seen = Date.now();
    if (!m || typeof m !== 'object') return;
    if (m.t === 'gente') { this.others = Number(m.n) || 1; this.watch?.(); }
    if (m.t === 'tengo' && m.have && typeof m.have === 'object') {
      for (const d of lastDays()) {
        const theirs = new Map(Array.isArray(m.have[d]) ? m.have[d].filter(Array.isArray).slice(0, 100) : []);
        for (const e of Object.values(save.days[d] || {})) if (!(theirs.get(e.pid) <= e.ms)) this.tell(conn, { t: 'tiempo', d, e });
      }
    }
    if (m.t === 'tiempo' && this.queue.length < 400) {
      this.queue.push([conn, m]);
      if (this.queue.length === 1) setTimeout(() => this.work(), 30);
    }
  }
  // Rejugar cuesta unos milisegundos: de a uno por vez para no trabar la carrera.
  work() {
    if (this.busy()) { setTimeout(() => this.work(), 1500); return; }
    const [conn, m] = this.queue[0];
    if (typeof m.d === 'string' && addTime(m.d, m.e)) {
      persist();
      this.watch?.();
      if (this.hub) for (const c of this.conns) if (c !== conn) this.tell(c, { t: 'tiempo', d: m.d, e: save.days[m.d][m.e.pid] });
    }
    this.queue.shift();
    if (this.queue.length) setTimeout(() => this.work(), 30);
  }
  share(d, e) { for (const c of this.conns) this.tell(c, { t: 'tiempo', d, e }); }
}
export const ranking = new Ranking();
