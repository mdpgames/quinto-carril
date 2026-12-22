import test from 'node:test';
import assert from 'node:assert/strict';
import { KIND, crashes, packInputs, unpackInputs, timeOf, Sim } from '../src/sim.js';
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
