// Todo lo del jugador vive en este navegador.
import { RULES, timeOf, unpackInputs } from './sim.js';
import { dayTrack, today } from './tracks.js';

const KEY = 'quinto-carril';
const fresh = () => ({
  pid: Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, '0')).join(''),
  name: `Piloto ${100 + Math.floor(Math.random() * 900)}`,
  tutorial: false, coins: 0, rival: 'sombra',
  car: { body: 0, color: 0, vinyl: 0, wing: 0, neon: 0 },
  owned: { body: [0], color: [0, 1, 2], vinyl: [0], wing: [0], neon: [0] },
  levels: {}, days: {}, recent: [], skill: 0.35, dailyPaid: '',
  opt: { music: true, sound: true, vibrate: true, drag: false, calm: matchMedia('(prefers-reduced-motion: reduce)').matches },
});
function load() {
  const base = fresh();
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (!old) return base;
    const out = { ...base, ...old, car: { ...base.car, ...old.car }, owned: { ...base.owned, ...old.owned }, opt: { ...base.opt, ...old.opt } };
    // Otra versión del motor: las sombras viejas ya no dan el mismo tiempo.
    if (old.rules !== RULES) { out.days = {}; out.recent = []; for (const l of Object.values(out.levels)) { delete l.g; delete l.ms; } }
    return out;
  } catch { return base; }
}
export const save = load();
export function persist() {
  save.rules = RULES;
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* sin espacio o modo privado: se juega igual */ }
}
export function wipe() { localStorage.removeItem(KEY); location.hash = ''; location.reload(); }

export const cleanName = (t) => String(t ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12);
const LIMITS = { body: 6, color: 12, vinyl: 8, wing: 7, neon: 8 };
export function cleanCar(c) {
  const out = {};
  for (const k in LIMITS) { const n = Number(c?.[k]); out[k] = Number.isInteger(n) && n >= 0 && n < LIMITS[k] ? n : 0; }
  return out;
}

// Habilidad: promedio que se mueve de a poco con cada carrera.
export function learn(stats, curves) {
  const dials = curves ? (stats.green + stats.yellow * 0.4) / curves : 0.5;
  const now = Math.max(0, Math.min(1, 0.62 * Math.max(0, 1 - stats.crash / 5) + 0.28 * dials + 0.1 * Math.min(1, stats.close / 4)));
  save.skill = save.skill * 0.7 + now * 0.3;
}

export const remember = (g) => {
  save.recent = [g, ...save.recent.filter((r) => r.pid !== g.pid)].slice(0, 12);
  persist();
};

/* ---------- ranking ---------- */
export const PER_DAY = 40;
export const lastDays = () => Array.from({ length: 7 }, (_, i) => today(Date.now() - i * 864e5));
export function trimDays() {
  const ok = new Set(lastDays());
  for (const d in save.days) if (!ok.has(d)) delete save.days[d];
}
// Solo entra un tiempo que se pueda rejugar y dé lo mismo.
export function addTime(date, e) {
  if (!e || !lastDays().includes(date) || typeof e.g !== 'string' || !/^[0-9a-f]{16}$/.test(e.pid)) return false;
  const day = (save.days[date] ||= {});
  const old = day[e.pid];
  if (old && old.ms <= e.ms) return false;
  const all = Object.values(day);
  if (!old && all.length >= PER_DAY && e.pid !== save.pid) {
    const worst = all.filter((x) => x.pid !== save.pid).sort((a, b) => b.ms - a.ms)[0];
    if (worst.ms <= e.ms) return false;
    delete day[worst.pid];
  }
  const inputs = unpackInputs(e.g);
  const run = inputs && timeOf(dayTrack(date), inputs);
  if (!run || run.ms !== e.ms) return false;
  day[e.pid] = { pid: e.pid, name: cleanName(e.name) || 'Piloto', car: cleanCar(e.car), ms: e.ms, g: e.g };
  return true;
}
export const dayTable = (date) => Object.values(save.days[date] || {}).sort((a, b) => a.ms - b.ms);
