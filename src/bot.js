// Piloto automático: arma una sombra con los mismos toques que haría una persona.
// skill 0..1 sale de cómo juega el jugador (choques, curvas y esquives).
import { DIAL, HZ, LANES, Sim, dialZone, laneX, near, touches } from './sim.js';
import { rng } from './tracks.js';

const HOP = 8; // pasos por salto de la búsqueda

export function drive(track, skill, seed = 1) {
  const rand = rng(seed);
  const sim = new Sim(track);
  const inputs = [];
  const blind = new Map(); // obstáculos que "no vio"
  let next = 0;
  let aim = null;
  const sees = (o) => {
    if (!blind.has(o)) blind.set(o, rand() < (1 - skill) * 0.16);
    return !blind.get(o);
  };
  const act = (a) => { inputs.push([sim.tick, a]); return [a]; };

  while (!sim.done && sim.tick < HZ * 400) {
    let now = null;
    if (sim.dial) {
      if (!sim.dial.zone) {
        const t = sim.tick + 1 - sim.dial.from;
        aim ||= rand() < 0.25 + skill * 0.65 ? 'verde' : rand() < 0.75 ? 'amarillo' : 'rojo';
        if (t > DIAL.grace + 10 && dialZone(sim.dial.c, t) === aim && (aim !== 'verde' || rand() < 0.4)) now = act(1);
      }
    } else {
      aim = null;
      if (sim.tick >= next && sim.x === laneX(sim.lane)) {
        const go = choose(track, sim, sees);
        if (go) { now = act(go > 0 ? 1 : 0); next = sim.tick + 10; }
        else next = sim.tick + 3 + Math.floor((1 - skill) * 8 * rand());
      }
    }
    sim.step(now);
    sim.ev.length = 0;
  }
  return { inputs, sim };
}

function choose(track, sim, sees) {
  const ds = (Math.max(sim.v, track.base * 0.5) / HZ) * HOP;
  const N = Math.ceil((track.base * 1.35) / ds);
  const free = (s, x, still) => !near(track, s).some((o) => !sim.hits.has(o) && !(still && o.kind === 'rampa') && touches(o, s, x, 14) && sees(o));
  // valor de cada carril mirando hacia adelante, de atrás para adelante
  const memo = new Map();
  const value = (i, l) => {
    if (i >= N) return 0;
    const key = i * 8 + l;
    if (memo.has(key)) return memo.get(key);
    let best = -1000 + i * 10; // cuanto más tarde el choque, mejor
    const s = sim.s + i * ds;
    for (const go of [0, -1, 1]) {
      const t = l + go;
      if (t < 0 || t >= LANES) continue;
      let ok = s < sim.air;
      if (!ok) {
        ok = true;
        for (let j = 1; j <= 4 && ok; j++) ok = free(s + (ds * j) / 4, laneX(l) + go * 88 * (j / 4), !go);
      }
      if (!ok) continue;
      let v = value(i + 1, t) - (go ? 0.6 : 0) - (t === 0 || t === 4 ? 0.02 : 0);
      if (track.pads.some((p) => p.lane === t && !go && p.s > s && p.s <= s + ds)) v += 4;
      if (track.coins.some((p) => p.lane === t && !go && p.s > s && p.s <= s + ds)) v += 0.5;
      if (v > best) best = v;
    }
    memo.set(key, best);
    return best;
  };
  let pick = 0;
  let top = -1e9;
  for (const go of [0, -1, 1]) {
    const t = sim.lane + go;
    if (t < 0 || t >= LANES) continue;
    let ok = sim.s < sim.air;
    if (!ok) {
      ok = true;
      for (let j = 1; j <= 4 && ok; j++) ok = free(sim.s + (ds * j) / 4, laneX(sim.lane) + go * 88 * (j / 4), !go);
    }
    const v = (ok ? value(1, t) : -2000) - (go ? 0.6 : 0);
    if (v > top) { top = v; pick = go; }
  }
  return pick;
}
