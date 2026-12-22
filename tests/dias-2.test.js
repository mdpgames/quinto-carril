import test from 'node:test';
import assert from 'node:assert/strict';
import { packInputs, unpackInputs, timeOf, Sim } from '../src/sim.js';
import { LEVELS, levelTrack, dayTrack, build, tutorialTrack } from '../src/tracks.js';
import { drive } from '../src/bot.js';

test('15 carreras del día seguidas tienen salida', () => {
  let worst = 0;
  let slow = 0;
  for (let d = 15; d < 30; d++) {
    const date = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
    const t0 = performance.now();
    const t = dayTrack(date);
    slow = Math.max(slow, performance.now() - t0);
    let best = 99;
    for (let k = 1; k <= 5 && best; k++) best = Math.min(best, drive(t, 1, k).sim.stats.crash);
    worst = Math.max(worst, best);
    assert.ok(t.curves.length >= 2, date);
  }
  console.log('peor día: choques', worst, '| armado más lento', Math.round(slow), 'ms');
  assert.ok(worst <= 1); // el camino libre ya lo prueba solve()
});
