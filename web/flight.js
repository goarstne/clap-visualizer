/**
 * Autopilot for the raymarched fractals of viz.js: an endless flight into the structure.
 * The distance estimators below are JS copies of the GLSL ones in viz.js and must stay in step.
 *
 * Speed is proportional to the distance to the surface (and a step never exceeds 0.6 of it), so the
 * camera slows down in front of walls, cannot fly through one and keeps diving deeper. It steers at a
 * point on the surface with a slow sway on top. The two escape-time fractals dive until the picture
 * runs out of float32 precision, fade out and start again; the Menger sponge is self-similar, so
 * when the camera is close enough to a corner the whole scene is scaled by 3 about that corner,
 * which looks exactly the same and goes on for ever.
 *   VJFlight.create(kind) -> { step(dt, audio), pos, fw, up, extra, fade, depth, resets, rescales }
 *   audio: { time, bass, kick, pitch, speed, epoch } (viz.js uniforms; a new epoch starts a new flight)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VJFlight = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = rng => { const v = [rng() - 0.5, rng() - 0.5, rng() - 0.5]; return len(v) < 1e-3 ? [0, 0, 1] : norm(v); };
  const mod = (x, y) => x - y * Math.floor(x / y);
  // World up made perpendicular to the heading.
  const upFor = fw => {
    let up = sub([0, 1, 0], fw.map(x => x * fw[1]));
    if (len(up) < 1e-3) up = sub([1, 0, 0], fw.map(x => x * fw[0]));
    return norm(up);
  };

  // c = { time, bass, iter }: the same time and bass level the shader gets, iter extra iterations.
  const DE = {
    Mandelbulb(p, c) {
      const power = 7 + 2 * c.bass + Math.sin(c.time * 0.13), n = 7 + c.iter;
      let dr = 1, r = Math.max(len(p), 1e-9), z = p;
      for (let i = 0; i < n && r < 2; i++) {
        const th = Math.acos(clamp(z[2] / r, -1, 1)) * power, ph = Math.atan2(z[1], z[0]) * power, rp = Math.pow(r, power);
        dr = Math.pow(r, power - 1) * power * dr + 1;
        z = [rp * Math.sin(th) * Math.cos(ph) + p[0], rp * Math.sin(th) * Math.sin(ph) + p[1], rp * Math.cos(th) + p[2]];
        r = Math.max(len(z), 1e-9);
      }
      return 0.5 * Math.log(r) * r / dr;
    },
    Mandelbox(p, c) {
      const scale = -1.55 - 0.35 * c.bass - 0.1 * Math.sin(c.time * 0.11), n = 8 + c.iter;
      let z = [p[0], p[1], p[2], 1];
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) z[k] = clamp(z[k], -1, 1) * 2 - z[k];
        const f = clamp(1 / (z[0] * z[0] + z[1] * z[1] + z[2] * z[2]), 1, 4);
        z = [z[0] * f * scale + p[0], z[1] * f * scale + p[1], z[2] * f * scale + p[2], z[3] * f * scale + 1];
      }
      return Math.hypot(z[0], z[1], z[2]) / Math.abs(z[3]);
    },
    Menger(p) {
      const q = p.map(x => Math.abs(x) - 1);
      let d = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0), s = 1;
      for (let m = 0; m < 8; m++) {
        const a = p.map(x => mod(x * s, 2) - 1);
        s *= 3;
        const r = a.map(x => Math.abs(1 - 3 * Math.abs(x)));
        d = Math.max(d, (Math.min(Math.max(r[0], r[1]), Math.max(r[1], r[2]), Math.max(r[2], r[0])) - 1) / s);
      }
      return d;
    }
  };

  // start: distance of the first camera from the centre; k: zoom speed (1/s at speed 1); minDe: smallest distance
  // before float32 gives out; extra iterations come with depth. shortcut: minDe and k are tuned by eye, not measured.
  const KINDS = {
    Mandelbulb: { start: 2.6, k: 0.4, minDe: 6e-4, maxExtra: 5 },
    Mandelbox: { start: 4.2, k: 0.4, minDe: 1.5e-3, maxExtra: 5 },
    Menger: { start: 2.4, k: 0.35, minDe: 0, maxExtra: 0 }
  };
  const FADE = 0.8;

  function create(kind, rng = Math.random) {
    const cfg = KINDS[kind];
    if (!cfg) return null;
    const f = { kind, pos: [0, 0, 0], fw: [0, 0, -1], up: [0, 1, 0], depth: 0, extra: 0, fade: 1, resets: 0, rescales: 0, epoch: 0 };
    let target = [0, 0, 0], corner = [1, 1, 1], deSmooth = 1, roll = 0, phase = 'run', clock = 0;
    const seed = rng() * 100;
    const de = (p, a) => Math.max(DE[kind](p, { time: a.time || 0, bass: a.bass || 0, iter: f.extra }), 1e-7);

    // First surface point along a ray, or null.
    function hit(p, dir, a) {
      let t = 0;
      for (let i = 0; i < 128 && t < 12; i++) {
        const h = de(add(p, dir, t), a);
        if (h < 1e-3 * Math.max(t, 0.05)) return { point: add(p, dir, t), t };
        t += h;
      }
      return null;
    }

    function spawn(a) {
      f.depth = 0; f.extra = 0; roll = 0;
      if (kind === 'Menger') {
        corner = [rng() < 0.5 ? -1 : 1, rng() < 0.5 ? -1 : 1, rng() < 0.5 ? -1 : 1];
        // Outside the cube, in front of one of its corners.
        f.pos = add(corner, norm(corner.map(s => s * (0.4 + rng()))), cfg.start);
        target = corner;
      } else {
        f.pos = unit(rng).map(x => x * cfg.start);
        const found = hit(f.pos, norm(add(norm(f.pos.map(x => -x)), unit(rng), 0.25)), a);
        target = found ? found.point : [0, 0, 0];
      }
      f.fw = norm(sub(target, f.pos)); f.up = upFor(f.fw);
      deSmooth = de(f.pos, a);
    }

    // A new point to steer at: the nearest surface seen in a cone ahead, which leads further in.
    function retarget(d, a) {
      let best = null;
      for (let i = 0; i < 6; i++) {
        const found = hit(f.pos, norm(add(f.fw, unit(rng), 0.7)), a);
        if (found && found.t > 1.2 * d && (!best || found.t < best.t)) best = found;
      }
      if (best) target = best.point;
    }

    f.step = (dt, a = {}) => {
      dt = clamp(dt, 0, 0.1); clock += dt;
      if (a.epoch !== undefined && a.epoch !== f.epoch) { f.epoch = a.epoch; if (phase === 'run') phase = 'out'; }
      if (phase === 'out') {
        f.fade = Math.max(0, f.fade - dt / FADE);
        if (f.fade === 0) { spawn(a); phase = 'in'; }
        return f;
      }
      if (phase === 'in') { f.fade = Math.min(1, f.fade + dt / FADE); if (f.fade === 1) phase = 'run'; }

      const d = de(f.pos, a);
      deSmooth += (d - deSmooth) * (1 - Math.exp(-dt * 2));
      if (kind !== 'Menger') {
        f.depth = Math.max(0, -Math.log(deSmooth));
        f.extra = Math.min(cfg.maxExtra, Math.floor(f.depth * 0.6));
        if (deSmooth < cfg.minDe) { f.resets++; phase = 'out'; return f; }
        if (len(sub(target, f.pos)) < 1.6 * d) retarget(d, a);
      }

      // Heading: at the target, swaying slowly to both sides.
      const rt = norm(cross(f.up, f.fw));
      const wx = Math.sin(clock * 0.37 + seed) + 0.5 * Math.sin(clock * 0.83 + 2.1 * seed);
      const wy = Math.sin(clock * 0.29 + 1.7 * seed) + 0.5 * Math.sin(clock * 0.71 + 0.4 * seed);
      const desired = norm(add(add(norm(sub(target, f.pos)), rt, 0.28 * wx), f.up, 0.28 * wy));
      f.fw = norm(add(f.fw, sub(desired, f.fw), 1 - Math.exp(-dt * 1.8)));
      // Up follows the world's up and rolls with the pitch of the lead.
      const up0 = upFor(f.fw);
      roll += ((((a.pitch === undefined ? 0.5 : a.pitch) - 0.5) * 0.9 + 0.35 * Math.sin(clock * 0.2)) - roll) * (1 - Math.exp(-dt * 1.5));
      f.up = add(up0.map(x => x * Math.cos(roll)), cross(f.fw, up0), Math.sin(roll));

      // The kick pushes the camera forward. A step never reaches the surface.
      const boost = clamp(a.speed === undefined ? 1 : a.speed, 0, 4) * (1 + 1.5 * (a.kick || 0));
      f.pos = add(f.pos, f.fw, Math.min(cfg.k * boost * d * dt, 0.6 * d));

      if (kind === 'Menger' && Math.max(...f.pos.map((x, i) => Math.abs(x - corner[i]))) < 0.55) {
        f.pos = add(corner, sub(f.pos, corner), 3); deSmooth *= 3; f.rescales++; f.depth += Math.log(3);
      }
      return f;
    };

    spawn({ time: 0, bass: 0 });
    return f;
  }

  return { create, DE, KINDS };
});
