// Fractal autopilot (web/flight.js): endless, finite, never through a surface. Run: node tools/flighttest.js
const assert = require('assert');
const { create, DE } = require('../web/flight.js');
let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

for (const kind of ['Mandelbulb', 'Mandelbox', 'Menger']) {
  const f = create(kind, rng); let steps = 0, maxStep = 0;
  for (let i = 0; i < 60 * 240; i++) {                       // four minutes at 60 fps, with a restless audio signal
    const before = f.pos, time = i / 60, bass = 0.5 + 0.5 * Math.sin(time), kick = i % 30 < 3 ? 1 : 0;
    const d = Math.max(DE[kind](before, { time, bass, iter: f.extra }), 1e-7);
    f.step(1 / 60, { time, bass, kick, pitch: 0.5 + 0.4 * Math.sin(time * 0.3), speed: 1, epoch: f.epoch });
    assert(f.pos.every(Number.isFinite) && f.fw.every(Number.isFinite) && f.up.every(Number.isFinite), kind + ' stays finite');
    if (f.fade === 1 && f.pos !== before) {
      const moved = Math.hypot(...f.pos.map((x, k) => x - before[k]));
      // After a rescale the position jumps by design (Menger); everything else stays below 0.6 of the distance.
      if (!(kind === 'Menger' && moved > 0.5 * d + 1e-9 && f.rescales)) assert(moved <= 0.6 * d * 1.001 + 1e-9, `${kind}: step ${moved} over 0.6 * ${d}`);
      maxStep = Math.max(maxStep, moved / d);
    }
    assert(Math.abs(f.fw[0] ** 2 + f.fw[1] ** 2 + f.fw[2] ** 2 - 1) < 1e-6 && Math.abs(f.fw[0] * f.up[0] + f.fw[1] * f.up[1] + f.fw[2] * f.up[2]) < 1e-6, kind + ': fw unit, up perpendicular');
    steps++;
  }
  if (kind === 'Menger') assert(f.rescales > 5 && Math.hypot(...f.pos) < 10, `Menger goes on for ever: ${f.rescales} rescales at ${f.pos}`);
  else assert(f.resets >= 1, `${kind} dives until it starts again (${f.resets} resets, depth ${f.depth.toFixed(1)})`);
  console.log(`${kind}: ${steps} steps, ${f.resets} resets, ${f.rescales} rescales, max step ${maxStep.toFixed(2)} of the distance`);
}
// A new epoch starts a new flight through a fade.
const f = create('Mandelbulb', rng), first = f.pos;
f.step(0.016, { epoch: 1 }); assert(f.fade < 1);
for (let i = 0; i < 120; i++) f.step(0.016, { epoch: 1 });
assert(f.pos !== first && f.fade === 1, 'new epoch: new start');
console.log('flighttest: ok');
