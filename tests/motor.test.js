import test from 'node:test';
import assert from 'node:assert/strict';
import { HOT, KIND, chasing, crashes, packInputs, unpackInputs, timeOf, Sim } from '../src/sim.js';
import { LEVELS, levelTrack, dayTrack, build, tutorialTrack } from '../src/tracks.js';
import { drive } from '../src/bot.js';

test('una sombra se guarda, se lee y da el mismo tiempo', () => {
  const t = levelTrack(4);
  const { inputs, sim } = drive(t, 0.6, 3);
  const text = packInputs(inputs);
  assert.deepEqual(unpackInputs(text), inputs);
  assert.equal(timeOf(t, unpackInputs(text)).ms, sim.ms);
  assert.ok(text.length < 600, String(text.length));
  assert.equal(unpackInputs('***'), null);
});
test('en el dial cualquier toque frena la aguja y no cambia de carril', () => {
  const t = tutorialTrack();
  const s = new Sim(t);
  while (!s.dial) s.step(s.s > 1000 && s.lane < 3 ? [1] : null);
  const lane = s.lane;
  for (let i = 0; i < 20; i++) s.step();
  s.step([0]);
  assert.equal(s.dial.zone, null, 'en los primeros 0,7 s el toque no cuenta');
  for (let i = 0; i < 30; i++) s.step();
  s.step([0]);
  assert.equal(s.lane, lane);
  assert.ok(s.dial.zone);
});

test('se puede rozar un auto sin chocar, pero de frente se choca', () => {
  const auto = { s: 1000, lane: 2, kind: 'auto' };
  const at = (gap, x) => crashes(auto, 1000 - gap / (1 - KIND.auto.k), x);
  assert.equal(at(76, 0), true, 'de frente');
  assert.equal(at(70, 30), false, 'esquina delantera');
  assert.equal(at(0, 38), false, 'costado');
  assert.equal(at(-60, 0), false, 'cola de un auto ya pasado');
  assert.equal(at(0, 20), true, 'encima');
});

test('el rebufo se enciende justo cuando esquivar da el impulso', () => {
  let yes = 0;
  let no = 0;
  for (const n of [0, 5, 11]) {
    const t = levelTrack(n);
    const s = new Sim(t);
    const plan = drive(t, 1, 1).inputs.slice();
    while (!s.done && s.tick < 6000) {
      if (s.tick % 3 === 0 && !s.dial && !s.close) {
        // copia para probar un toque ahora, sin tocar la carrera
        const probe = Object.assign(Object.create(Sim.prototype), s, { ev: [], close: 0 });
        const c = chasing(s);
        probe.act(s.lane ? 0 : 1);
        const lit = !!c && c.ticks < HOT;
        assert.equal(!!probe.close, lit, `nivel ${n + 1}, paso ${s.tick}`);
        lit ? yes++ : no++;
      }
      const acts = [];
      while (plan.length && plan[0][0] <= s.tick) acts.push(plan.shift()[1]);
      s.step(acts);
      s.ev.length = 0;
    }
  }
  assert.ok(yes > 20 && no > 20, `${yes} ${no}`);
});
