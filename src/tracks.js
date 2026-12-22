// Pistas: tramos diseñados a mano que se encadenan con una semilla fija.
// Nivel = misma semilla siempre. Carrera del día = la semilla es la fecha.
import { HZ, KIND, LANES, laneX, near, speedAt, touches, dialStart } from './sim.js';

const MOVE_TICKS = 6; // pasos dobles: 12 en total, más lento que el auto real

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// Cada fila son los 5 carriles; cada fila avanza una unidad (0,55 s).
// a auto · r rural · p pickup · > y < taxi que se cruza · B colectivo que frena · C camión que tira cajas
// W carga ancha (ocupa ese carril y el siguiente) · m y n moto · E ambulancia desde atrás · X contramano
// R rampa · # valla de obra · o aceite · ^ turbo
export const CHUNKS = {
  autos: ['a...r/..a../r...a', '.a.a./...../a.r.a', 'ar.../..ar./ar...', 'a.a../..a.r/a..a.', '.ar../....a/a.r..', '..a../.r.a./..a..'],
  autos2: ['ar.ar/...../.arr.', 'a.rra/...../ara.r', '.ara./r...a/..r..', 'arr../...../..rar', 'ra.a./.r.ar/ar..a'],
  pickups: ['p...p/.p.p./p...p', 'pp.pp/...../.pp.p', 'p.p.a/...../.p.p.'],
  taxis: ['.>.../.....', '...<./.....', '>...</.....', '.>..a/...../a..<.', '>.>../...../..<.<'],
  colectivos: ['.B.../...a.', '...B./.a...', 'B...B/..a..', '.B.B./...../a...a', 'B.a../...../..B.a'],
  camiones: ['.C.../...../...a.', '...C./...../.a...', 'C...a/...../..a..', 'C...C/...../.....'],
  anchos: ['.W.../...../.....', '..W../...../.....', 'W..a./...../...../..aW.', 'W..../...../...../...W./...../.....'],
  motos: ['.m.../...n./.....', 'm..n./.....', '..m.a/a..n./.....', 'm.m../...../..n.n'],
  ambulancias: ['..E../...../a...a', '.E.a./...../...E.', 'E...E/...../..a..', '.a.E./...../.E.a.'],
  contramano: ['.X.../...X.', '..X../X...X', 'X.a.X/...../.X.X.', 'a.X.a/...../.X..a'],
  rampas: ['..R../...../.....', '.R.../...../.....', 'aaRaa/...../.....', '#.R.#/...../.....'],
  obras: ['##.../...../...##', '###../...../.....', '..###/...../##...', '##.##/.....', '#...#/.#.#.'],
  aceites: ['.o.o./..a..', 'o.a.o/.....', '.ooo./...../a...a', 'o.o../..a.o'],
  turbos: ['..^../.....', '.^.a./.....', 'a.a^a/.....', 'r^r../.....'],
};
const LETTER = { a: 'auto', r: 'rural', p: 'pickup', B: 'colectivo', C: 'camion', W: 'ancho', E: 'ambulancia', X: 'contramano', R: 'rampa', '#': 'valla', o: 'aceite' };
const mirror = (row) => {
  const out = [...row].reverse().map((ch) => ({ '>': '<', '<': '>', m: 'n', n: 'm' }[ch] || ch));
  // la carga ancha se escribe en su carril izquierdo
  for (let i = 1; i < 5; i++) if (out[i] === 'W') { out[i] = out[i - 1]; out[i - 1] = 'W'; }
  return out.join('');
};

function place(track, row, s) {
  [...row].forEach((ch, lane) => {
    if (ch === '.') return;
    if (ch === '^') { track.pads.push({ s, lane }); return; }
    const o = { s, lane, kind: LETTER[ch] };
    if (ch === '>' || ch === '<') { o.kind = 'taxi'; o.to = lane + (ch === '>' ? 1 : -1); }
    if (ch === 'm' || ch === 'n') { o.kind = 'moto'; o.to = lane + (ch === 'm' ? 1 : -1); }
    track.obs.push(o);
    if (ch === 'C') {
      // la caja aparece cuando la cola del camión pasa por ese punto
      for (const back of [560, 860]) {
        const c = s - back;
        track.obs.push({ s: c, lane, kind: 'caja', from: s - (back - KIND.camion.l / 2 - 10) / KIND.camion.k });
      }
    }
  });
}

function draft(cfg, seed) {
  const rand = rng(seed);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const track = { id: cfg.id, biome: cfg.biome, base: cfg.base, len: Math.round(cfg.base * cfg.secs), obs: [], curves: [], coins: [], pads: [] };
  const unit = cfg.base * 0.55 * (cfg.space || 1);
  const planned = Array.from({ length: cfg.curves }, (_, i) => ((i + 0.75 + rand() * 0.3) / (cfg.curves + 0.95)) * track.len);
  const intro = [...(cfg.intro || [])];
  let s = cfg.base * 2.2;
  let last = '';
  while (s < track.len - cfg.base * 2.4) {
    if (planned.length && s > planned[0]) {
      planned.shift();
      const c = { s: s + cfg.base * 3, len: 1300 + rand() * 500, ang: (rand() < 0.5 ? -1 : 1) * (0.85 + rand() * 0.65), g: rand(), per: cfg.per };
      c.a0 = (c.g + 0.45 + rand() * 0.2) % 1;
      if (c.s + c.len > track.len - cfg.base * 2) break;
      track.curves.push(c);
      s = c.s + c.len + cfg.base * 0.9;
      continue;
    }
    let type = intro.length ? intro.shift() : pick(cfg.pool);
    if (type === last && !intro.length) type = pick(cfg.pool);
    last = type;
    const rows = pick(CHUNKS[type]).split('/');
    const flip = rand() < 0.5;
    if (type === 'camiones') s += unit * 1.2;
    for (const row of rows) { place(track, flip ? mirror(row) : row, s); s += unit; }
    s += unit * (cfg.rest ?? 0.8);
  }
  track.obs.sort((a, b) => a.s - b.s);
  return track;
}

// Recorre todas las posiciones posibles con cambios de carril lentos (13 pasos) y autos más grandes.
// Si así hay camino, para una persona también lo hay. Devuelve el camino o null.
export function solve(track, f = 1) {
  const S = [];
  let s = track.base * 0.8;
  while (s < track.len) { S.push(s); s += (speedAt(track, s) * f) / HZ * 2; }
  const n = S.length;
  const free = Array.from({ length: LANES }, () => new Uint8Array(n));
  const ramp = (o) => o.kind === 'rampa';
  const clear = (i, x, still) => !near(track, S[i]).some((o) => !(still && ramp(o)) && touches(o, S[i], x, 10));
  for (let l = 0; l < LANES; l++) for (let i = 0; i < n; i++) free[l][i] = clear(i, laneX(l), true) ? 1 : 0;
  const locked = (at) => track.curves.some((c) => at > dialStart(track, c) && at < c.s);
  const M = MOVE_TICKS;
  const from = Array.from({ length: LANES }, () => new Int32Array(n).fill(-1));
  from[2][0] = 9;
  for (let i = 0; i < n - 1; i++) {
    for (let l = 0; l < LANES; l++) {
      if (from[l][i] < 0) continue;
      if (free[l][i + 1] && from[l][i + 1] < 0) from[l][i + 1] = l;
      if (locked(S[i])) continue;
      for (const t of [l - 1, l + 1]) {
        if (t < 0 || t >= LANES || i + M >= n || from[t][i + M] >= 0) continue;
        let ok = true;
        for (let j = 1; j <= M && ok; j++) ok = clear(i + j, laneX(l) + (laneX(t) - laneX(l)) * (j / M), false);
        if (ok) from[t][i + M] = l;
      }
    }
  }
  let l = [2, 1, 3, 0, 4].find((q) => from[q][n - 1] >= 0);
  if (l == null) return null;
  const path = [];
  for (let i = n - 1; i > 0;) {
    path.push([S[i], l]);
    const p = from[l][i];
    if (p === l) i--; else { l = p; i -= M; }
  }
  return path.reverse();
}

export function build(cfg) {
  for (let k = 0; k < 60; k++) {
    const track = draft(cfg, (cfg.seed + k * 7919) >>> 0);
    if (track.curves.length !== cfg.curves) continue;
    const path = solve(track, 1);
    if (!path || !solve(track, 0.85) || !solve(track, 1.3)) continue;
    // Las monedas marcan el camino seguro.
    const rand = rng(cfg.seed ^ 0x5bd1e995);
    let next = track.base * 2;
    for (let i = 0; i < path.length; i++) {
      const [s, lane] = path[i];
      if (s < next || track.curves.some((c) => s > dialStart(track, c) - 300 && s < c.s + 100)) continue;
      const row = [];
      for (let j = i; j < path.length && row.length < 5; j++) {
        if (path[j][1] !== lane) break;
        if (path[j][0] >= s + row.length * 75) row.push({ s: path[j][0], lane });
      }
      if (row.length < 3) continue;
      track.coins.push(...row);
      next = s + track.base * (2.2 + rand() * 1.6);
    }
    track.pads.sort((a, b) => a.s - b.s);
    shape(track);
    return track;
  }
  throw new Error(`pista sin salida: ${cfg.id}`);
}

// Dibujo del camino: un punto cada 10 unidades (solo se usa para mostrar).
export const STEP = 10;
export function shape(track) {
  const n = Math.ceil((track.len + 4000) / STEP) + 1;
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  const dir = new Float64Array(n);
  let h = 0;
  for (let i = 1; i < n; i++) {
    const s = i * STEP;
    const c = track.curves.find((q) => s >= q.s && s < q.s + q.len);
    if (c) { const t = (s - c.s) / c.len; h += (c.ang * STEP * (1 - Math.cos(2 * Math.PI * t))) / c.len; }
    dir[i] = h;
    px[i] = px[i - 1] + Math.sin(h) * STEP;
    py[i] = py[i - 1] - Math.cos(h) * STEP;
  }
  track.path = { px, py, dir, n };
}

const A = ['autos', 'autos', 'turbos'];
// Semillas elegidas porque un piloto perfecto las termina sin chocar, y el tiempo de ese piloto.
const SALT = [0, 0, 0, 1, 0, 0, 0, 1, 3, 0, 0, 0];
const PAR = [34374, 38461, 41977, 44358, 45274, 45673, 47853, 50085, 50155, 52693, 53931, 56216];
export const starsFor = (ms, par) => (ms <= par * 1.035 ? 3 : ms <= par * 1.1 ? 2 : 1);
export const LEVELS = [
  { name: 'Avenida', biome: 'ciudad', base: 620, secs: 38, curves: 1, per: 100, intro: ['autos', 'turbos'], pool: A, isNew: 'auto' },
  { name: 'Taxis', biome: 'ciudad', base: 660, secs: 42, curves: 1, per: 96, intro: ['taxis', 'taxis'], pool: [...A, 'taxis', 'taxis'], isNew: 'taxi' },
  { name: 'Paradas', biome: 'ciudad', base: 690, secs: 45, curves: 2, per: 92, intro: ['colectivos', 'colectivos'], pool: [...A, 'colectivos', 'colectivos', 'taxis'], isNew: 'colectivo' },
  { name: 'Costanera', biome: 'costa', base: 720, secs: 47, curves: 2, per: 90, intro: ['motos', 'motos'], pool: [...A, 'motos', 'motos', 'pickups', 'taxis'], isNew: 'moto' },
  { name: 'Desvío', biome: 'costa', base: 740, secs: 48, curves: 2, per: 88, intro: ['obras', 'obras'], pool: ['autos', 'turbos', 'obras', 'obras', 'motos', 'colectivos'], isNew: 'valla' },
  { name: 'Salto', biome: 'costa', base: 770, secs: 50, curves: 2, per: 86, intro: ['rampas', 'rampas'], pool: ['autos', 'autos2', 'rampas', 'rampas', 'obras', 'taxis', 'turbos'], isNew: 'rampa' },
  { name: 'Carga', biome: 'sierra', base: 790, secs: 52, curves: 3, per: 84, intro: ['camiones', 'camiones'], pool: ['autos', 'pickups', 'camiones', 'camiones', 'motos', 'turbos'], isNew: 'camion' },
  { name: 'Derrame', biome: 'sierra', base: 810, secs: 54, curves: 3, per: 82, intro: ['aceites', 'aceites'], pool: ['autos2', 'aceites', 'aceites', 'rampas', 'pickups', 'colectivos', 'turbos'], isNew: 'aceite' },
  { name: 'Exceso', biome: 'sierra', base: 830, secs: 55, curves: 3, per: 80, intro: ['anchos', 'anchos'], pool: ['autos', 'anchos', 'anchos', 'camiones', 'obras', 'taxis', 'turbos'], isNew: 'ancho' },
  { name: 'Urgencia', biome: 'noche', base: 850, secs: 56, curves: 3, per: 78, intro: ['ambulancias', 'ambulancias'], pool: ['autos', 'ambulancias', 'ambulancias', 'motos', 'aceites', 'taxis', 'turbos'], isNew: 'ambulancia' },
  { name: 'Contramano', biome: 'noche', base: 870, secs: 58, curves: 3, per: 76, intro: ['contramano', 'contramano'], pool: ['autos', 'contramano', 'contramano', 'obras', 'rampas', 'colectivos', 'turbos'], isNew: 'contramano' },
  { name: 'Hora pico', biome: 'noche', base: 900, secs: 62, curves: 4, per: 72, intro: [], pool: ['autos2', 'taxis', 'colectivos', 'motos', 'obras', 'rampas', 'camiones', 'anchos', 'ambulancias', 'contramano', 'turbos', 'aceites'] },
].map((l, i) => ({ ...l, id: `n${i + 1}`, seed: hash(`quinto-carril-${i + 1}-${SALT[i]}`), par: PAR[i] }));

const cache = new Map();
export function levelTrack(i) {
  if (!cache.has(i)) cache.set(i, build(LEVELS[i]));
  return cache.get(i);
}

const BIOMES = ['ciudad', 'costa', 'sierra', 'noche'];
// La fecha es la de UTC-3 para todos, así el ranking cambia a la misma hora en cualquier lugar.
export const today = (now = Date.now()) => new Date(now - 3 * 3600e3).toISOString().slice(0, 10);
export function dayTrack(date) {
  const key = `d${date}`;
  if (!cache.has(key)) {
    const seed = hash(`dia-${date}`);
    const rand = rng(seed);
    const types = Object.keys(CHUNKS).filter((t) => t !== 'autos2' && t !== 'turbos');
    const pool = ['autos', 'autos2', 'turbos', 'turbos'];
    while (pool.length < 10) { const t = types[Math.floor(rand() * types.length)]; if (!pool.includes(t) || t === 'autos') pool.push(t); }
    cache.set(key, build({ id: key, biome: BIOMES[Math.floor(rand() * 4)], base: 800, secs: 55, curves: 3, per: 82, pool, seed }));
  }
  return cache.get(key);
}

export function tutorialTrack() {
  const t = { id: 'tutorial', biome: 'ciudad', base: 560, len: 14200, obs: [], curves: [], coins: [], pads: [] };
  const put = (row, s) => place(t, row, s);
  put('..a..', 2300);
  put('..rra', 3500);
  put('aaa..', 4900);
  t.curves.push({ s: 7600, len: 1500, ang: 1.2, g: 0.75, per: 130, a0: 0.2 });
  put('a...a', 10000);
  put('..R..', 11700);
  t.obs.sort((a, b) => a.s - b.s);
  for (let i = 0; i < 5; i++) { t.coins.push({ s: 5400 + i * 75, lane: 3 }); }
  for (let i = 0; i < 5; i++) { t.coins.push({ s: 10700 + i * 75, lane: 2 }); }
  shape(t);
  return t;
}
export function trackOf(id) {
  if (id === 'tutorial') return tutorialTrack();
  if (/^n([1-9]|1[0-2])$/.test(id)) return levelTrack(+id.slice(1) - 1);
  if (/^d20\d\d-\d\d-\d\d$/.test(id)) return dayTrack(id.slice(1));
  return null;
}
