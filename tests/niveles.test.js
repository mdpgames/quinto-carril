import test from 'node:test';
import assert from 'node:assert/strict';
import { packInputs, unpackInputs, timeOf, Sim } from '../src/sim.js';
import { LEVELS, levelTrack, dayTrack, build, tutorialTrack } from '../src/tracks.js';
import { drive } from '../src/bot.js';

test('los 12 niveles tienen salida, son siempre iguales y se pueden correr sin chocar', () => {
  LEVELS.forEach((cfg, i) => {
    const t = levelTrack(i);
    const strip = (x) => JSON.stringify([x.obs, x.curves, x.coins, x.pads]);
    assert.equal(strip(t), strip(build(cfg)));
    let best = 99;
    for (let k = 1; k <= 6; k++) { const b = drive(t, 1, k); best = Math.min(best, b.sim.stats.crash); }
    const low = drive(t, 0.2, 9).sim;
    const top = drive(t, 1, 1).sim;
    console.log(cfg.id, cfg.name, 'obs', t.obs.length, 'curvas', t.curves.length, 'monedas', t.coins.length, 'turbos', t.pads.length, '| mejor', top.ms, 'choques', best, '| flojo', low.ms, low.stats.crash);
    assert.equal(t.curves.length, cfg.curves, cfg.id + ' curvas');
    assert.equal(best, 0, cfg.id);
  });
});
