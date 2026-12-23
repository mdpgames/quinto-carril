// Motor de la carrera. Determinista: misma pista + mismos toques = misma carrera en cualquier aparato.
// Por eso acá solo se usan + - * / y comparaciones (Math.sin y compañía pueden variar entre navegadores).
// Si cambia algo que afecte el resultado, subir RULES: invalida sombras y tiempos viejos.
export const RULES = 3;
export const HZ = 60;
export const LW = 88; // ancho de carril
export const LANES = 5;
export const CAR = { w: 42, l: 88 };
export const laneX = (i) => (i - 2) * LW;
const MOVE = LW / 8; // un cambio de carril tarda 8 pasos (0,13 s)

// k: velocidad relativa al jugador (0 quieto, 1 igual, negativo de frente, más de 1 lo pasa).
export const KIND = {
  auto: { w: 46, l: 92, k: 0.45 },
  rural: { w: 46, l: 96, k: 0.42 },
  pickup: { w: 50, l: 104, k: 0.4 },
  taxi: { w: 46, l: 92, k: 0.5 },
  colectivo: { w: 58, l: 210, k: 0.55 },
  camion: { w: 60, l: 300, k: 0.5 },
  ancho: { w: 140, l: 250, k: 0.45 },
  moto: { w: 24, l: 62, k: 0.4 },
  ambulancia: { w: 50, l: 120, k: 1.45 },
  contramano: { w: 46, l: 92, k: -0.7 },
  rampa: { w: 60, l: 290, k: 0.4 },
  valla: { w: 78, l: 26, k: 0 },
  caja: { w: 46, l: 46, k: 0 },
  aceite: { w: 56, l: 60, k: 0 },
};
const BUS_STOP = 430;
const TAXI_FROM = 760;
const TAXI_TO = 420;
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// d = distancia que le falta al jugador para llegar al punto de encuentro.
export function gapOf(o, d) {
  if (o.kind === 'colectivo') return d < BUS_STOP ? d : BUS_STOP + (d - BUS_STOP) * (1 - KIND.colectivo.k);
  return d * (1 - KIND[o.kind].k);
}
export function xOf(o, d) {
  const a = laneX(o.lane);
  if (o.kind === 'ancho') return a + LW / 2;
  if (o.to == null) return a;
  if (o.kind === 'taxi') return a + (laneX(o.to) - a) * smooth((TAXI_FROM - d) / (TAXI_FROM - TAXI_TO));
  // moto: serpentea entre dos carriles y se queda en el suyo al final
  if (d < 280) return a;
  const p = ((d - 280) / 420) % 2;
  return a + (laneX(o.to) - a) * smooth(p < 1 ? p : 2 - p);
}
export const taxiBlinks = (d) => d < TAXI_FROM + 420 && d > TAXI_TO;
export const busBrakes = (d) => d < BUS_STOP + 330;
export const exists = (o, s) => o.from == null || s >= o.from;

export function near(track, s) {
  track.buckets ||= new Map();
  const b = Math.floor(s / 400);
  let list = track.buckets.get(b);
  if (!list) {
    list = track.obs.filter((o) => o.s > b * 400 - 700 && o.s < b * 400 + 1100);
    track.buckets.set(b, list);
  }
  return list;
}
export function touches(o, s, x, pad = 0) {
  if (!exists(o, s)) return false;
  const d = o.s - s;
  const K = KIND[o.kind];
  const g = gapOf(o, d);
  if (g > (K.l + CAR.l) / 2 + pad || -g > (K.l + CAR.l) / 2 + pad) return false;
  const dx = x - xOf(o, d);
  const w = (K.w + CAR.w) / 2 + pad / 3;
  return dx < w && dx > -w;
}

// Choque real: más chico que el dibujo, para poder rozar. De frente casi no perdona;
// de costado perdona más, y lo que ya quedó atrás del centro del auto, más todavía.
// Las pistas y el piloto automático siguen usando touches(), que es más estricta.
export const GRAZE = { side: 10, front: 10, corner: 26, back: 40 };
export function crashes(o, s, x) {
  if (!touches(o, s, x)) return false;
  const d = o.s - s;
  const K = KIND[o.kind];
  let dx = x - xOf(o, d);
  if (dx < 0) dx = -dx;
  const w = (K.w + CAR.w) / 2 - GRAZE.side;
  if (dx >= w) return false;
  const g = gapOf(o, d);
  const l = (K.l + CAR.l) / 2;
  return g >= 0 ? g < l - GRAZE.front - GRAZE.corner * (dx / w) : -g < l - GRAZE.back;
}

// Dónde dibujar al rival. El tránsito se ubica según la distancia de cada jugador, así que el rival
// tiene los mismos autos corridos de lugar. Se lo dibuja donde queda igual respecto de los que lo rodean.
// Devuelve la proporción de la ventaja real que hay que mostrar (1 = tal cual). Solo afecta al dibujo.
export function rivalScale(track, s, rs, rx) {
  const lead = rs - s;
  if (lead < 1 && lead > -1) return 0.55;
  let sum = 0.55 * 0.02;
  let all = 0.02;
  const add = (f, far, side) => { const a = 1 + (far / 160) * (far / 160); const w = side / (a * a); sum += f * w; all += w; };
  for (const o of near(track, rs)) {
    if (KIND[o.kind].k > 1 || !exists(o, rs)) continue;
    const there = gapOf(o, o.s - rs);
    const dx = (rx - xOf(o, o.s - rs)) / LW;
    add((gapOf(o, o.s - s) - there) / lead, there, 1 / (1 + dx * dx * 3));
  }
  add(1, track.len - rs, 4); // la meta está quieta: tiene que cruzarla en su momento
  return sum / all;
}

// Vehículo que el jugador tiene adelante y cuántos pasos faltan para tocarlo. Solo para mostrarlo:
// salir de su carril con HOT pasos o menos da el impulso (la misma cuenta que hace act()).
export const HOT = 18;
export function chasing(sim) {
  if (sim.close || sim.dial || sim.done || sim.air > sim.s || sim.safe > sim.tick || sim.v < 60) return null;
  const x = laneX(sim.lane);
  let best = null;
  for (const o of near(sim.track, sim.s)) {
    const K = KIND[o.kind];
    if (o.kind === 'aceite' || o.kind === 'rampa' || K.k >= 1 || sim.hits.has(o) || !exists(o, sim.s)) continue;
    const d = o.s - sim.s;
    const edge = gapOf(o, d) - (K.l + CAR.l) / 2;
    const dx = x - xOf(o, d);
    const w = (K.w + CAR.w) / 2;
    if (edge <= -GRAZE.front || dx >= w || dx <= -w) continue;
    const ticks = edge / ((sim.v / HZ) * (1 - K.k));
    if (!best || ticks < best.ticks) best = { o, ticks, edge };
  }
  return best;
}

export const speedAt = (track, s) => track.base * (0.94 + 0.14 * (s / track.len));
export const dialStart = (track, c) => c.s - track.base * 2.7;
// grace: 0,7 s con la aguja quieta y sin aceptar toques, por si el dedo venía de cambiar de carril.
export const DIAL = { green: 0.06, yellow: 0.17, grace: 42 };
export const needle = (c, ticks) => (c.a0 + Math.max(0, ticks - DIAL.grace) / c.per) % 1;
export function dialZone(c, ticks) {
  let e = needle(c, ticks) - c.g;
  if (e < 0) e = -e;
  if (e > 0.5) e = 1 - e;
  return e <= DIAL.green ? 'verde' : e <= DIAL.yellow ? 'amarillo' : 'rojo';
}

export class Sim {
  constructor(track) {
    Object.assign(this, {
      track, tick: 0, s: 0, v: 0, lane: 2, x: 0, air: 0, airFrom: 0, safe: 0, mult: 1, multEnd: 0, hold: 0,
      close: 0, curve: 0, dial: null, done: false, ms: 0, ev: [], hits: new Map(), coins: new Set(), pads: new Set(),
      stats: { crash: 0, green: 0, yellow: 0, red: 0, close: 0, jump: 0 },
    });
  }
  emit(t, data) { this.ev.push({ t, ...data }); }
  push(mult, ticks) { if (this.hold <= this.tick) { this.mult = mult; this.multEnd = this.tick + ticks; } }

  // a: 0 izquierda, 1 derecha. Durante el dial, cualquier toque frena la aguja.
  act(a) {
    const { dial } = this;
    if (dial) {
      if (!dial.zone && this.tick - dial.from >= DIAL.grace) this.stopDial(dialZone(dial.c, this.tick - dial.from));
      return;
    }
    const to = this.lane + (a ? 1 : -1);
    if (to < 0 || to >= LANES) { this.emit('borde', { a }); return; }
    if (!this.close && this.air <= this.s && this.safe <= this.tick) {
      // Esquive justo: salir de atrás de algo a menos de 0,3 s del choque.
      const x = laneX(this.lane);
      for (const o of near(this.track, this.s)) {
        if (o.kind === 'aceite' || o.kind === 'rampa' || this.hits.has(o) || !exists(o, this.s)) continue;
        const d = o.s - this.s;
        const K = KIND[o.kind];
        const edge = gapOf(o, d) - (K.l + CAR.l) / 2;
        const dx = x - xOf(o, d);
        const w = (K.w + CAR.w) / 2;
        if (edge > -GRAZE.front && edge < (this.v / HZ) * 18 * (1 - K.k) && dx < w && dx > -w && K.k < 1) { this.close = this.tick + 22; break; }
      }
    }
    this.lane = to;
    this.emit('carril', { a });
  }
  stopDial(zone) {
    this.dial.zone = zone;
    this.dial.end = this.tick;
    this.stats[zone === 'verde' ? 'green' : zone === 'amarillo' ? 'yellow' : 'red']++;
    if (zone === 'verde') this.push(1.38, 110);
    else if (zone === 'amarillo') this.push(0.82, 55);
    else this.push(0.42, 75);
    this.emit('dial', { zone });
  }
  crash(o) {
    this.hits.set(o, { tick: this.tick, x: this.x });
    this.stats.crash++;
    this.v *= 0.18;
    this.mult = 1;
    this.multEnd = 0;
    this.hold = this.tick + 18;
    this.safe = this.tick + 85;
    this.close = 0;
    this.emit('choque', { o });
  }

  step(actions) {
    if (this.done) return;
    const T = this.track;
    this.tick++;
    if (actions) for (const a of actions) this.act(a);
    if (this.multEnd <= this.tick) this.mult = 1;
    const want = this.hold > this.tick ? this.v : speedAt(T, this.s) * this.mult;
    const up = T.base * 0.0125;
    if (this.v < want) this.v = this.v + up * this.mult > want ? want : this.v + up * this.mult;
    else this.v = this.v - up * 2.4 < want ? want : this.v - up * 2.4;
    const before = this.s;
    this.s += this.v / HZ;
    const tx = laneX(this.lane);
    this.x = this.x < tx ? Math.min(tx, this.x + MOVE) : Math.max(tx, this.x - MOVE);

    const c = T.curves[this.curve];
    if (c) {
      if (!this.dial && this.s >= dialStart(T, c)) { this.dial = { c, from: this.tick, zone: null, end: 0 }; this.emit('dial-abre'); }
      if (this.dial && !this.dial.zone && this.s >= c.s) this.stopDial('rojo');
      if (this.dial?.zone && this.tick - this.dial.end > 26) { this.dial = null; this.curve++; }
    }
    if (this.air && this.air <= this.s) { this.air = 0; this.emit('aterriza'); }

    if (!this.air) {
      for (const o of near(T, this.s)) {
        if (this.hits.has(o) || !(o.kind === 'rampa' ? touches : crashes)(o, this.s, this.x)) continue;
        if (o.kind === 'rampa') {
          const dx = this.x - laneX(o.lane);
          if (o.s > this.s && dx < 30 && dx > -30) {
            this.airFrom = this.s;
            this.air = this.s + 720;
            this.safe = 0;
            this.stats.jump++;
            this.push(1.25, 70);
            this.emit('salto');
            break;
          }
        }
        if (this.safe > this.tick || !crashes(o, this.s, this.x)) continue;
        if (o.kind === 'aceite') {
          this.hits.set(o, { tick: this.tick, x: this.x });
          this.push(0.6, 45);
          this.emit('aceite');
          continue;
        }
        this.crash(o);
        break;
      }
      this.take(T.pads, this.pads, 44, 'turbo');
    }
    this.take(T.coins, this.coins, 40, 'moneda');
    if (this.close && this.close <= this.tick) {
      this.close = 0;
      this.stats.close++;
      if (this.mult <= 1.2) this.push(1.2, 48);
      this.emit('justo');
    }
    if (this.s >= T.len) {
      this.done = true;
      this.ms = Math.round(((this.tick - 1 + (T.len - before) / (this.s - before)) * 1000) / HZ);
      this.emit('meta');
    }
  }
  // pads y monedas van ordenados por s
  take(list, got, w, ev) {
    let i = list.lo ?? 0;
    if (i && list[i - 1]?.s > this.s - 60) i = 0;
    while (i < list.length && list[i].s < this.s - 40) i++;
    list.lo = i;
    for (; i < list.length && list[i].s <= this.s + 40; i++) {
      if (got.has(i)) continue;
      const dx = this.x - laneX(list[i].lane);
      if (dx > w || dx < -w) continue;
      got.add(i);
      if (ev === 'turbo') this.push(1.32, 65);
      this.emit(ev, { i });
    }
  }
}

// Sombra: toques como [paso, acción]. Rejugarla da su tiempo real, así un tiempo inventado no pasa.
export class Replay {
  constructor(track, inputs) { this.sim = new Sim(track); this.inputs = inputs; this.i = 0; }
  step() {
    const { sim, inputs } = this;
    const now = [];
    while (this.i < inputs.length && inputs[this.i][0] <= sim.tick) now.push(inputs[this.i++][1]);
    sim.step(now);
    sim.ev.length = 0;
  }
}
export function timeOf(track, inputs) {
  const r = new Replay(track, inputs);
  while (!r.sim.done && r.sim.tick < 60 * 400) r.step();
  return r.sim.done ? r.sim : null;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function packInputs(inputs) {
  let out = '';
  let last = 0;
  for (const [t, a] of inputs) {
    let n = (t - last) * 2 + a;
    last = t;
    do { const low = n % 32; n = (n - low) / 32; out += B64[low + (n ? 32 : 0)]; } while (n);
  }
  return out;
}
export function unpackInputs(text) {
  const out = [];
  let t = 0;
  let n = 0;
  let mul = 1;
  for (const ch of String(text)) {
    const v = B64.indexOf(ch);
    if (v < 0 || mul > 32 ** 4) return null;
    n += (v % 32) * mul;
    if (v >= 32) { mul *= 32; continue; }
    t += Math.floor(n / 2);
    out.push([t, n % 2]);
    n = 0;
    mul = 1;
    if (out.length > 3000) return null;
  }
  return out;
}
