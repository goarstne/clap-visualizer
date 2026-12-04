/**
 * Graffiti tags for CLAP Visualizer.
 * API: window.VJTags.create() -> {canvas, add, trigger, render, count}
 *      window.VJTags.textToStrokes(text, opts) -> [{c, w, cap, p:[x0,y0,...]}, ...]
 * Spec: docs/CONTROL.md, section "Graffiti tags".
 *
 * Tags are drawn on a transparent 2D canvas that PostFX mixes into the picture
 * before mirror, kaleidoscope, colour and trails, so they run through the effects.
 */
(function (root) {
  'use strict';

  const WIDTH = 1280, HEIGHT = 720, MAX_TAGS = 6, MAX_POINTS = 4000;
  const WRITE_MS = 1400, BURST_MS = 900, WIPE_MS = 600;
  // zoom, spin, drift and wave move the tags; trail leaves fading copies behind.
  // add, diff and melt only choose how PostFX blends the layer with the picture.
  const MODES = ['pulse', 'drip', 'neon', 'glitch', 'rainbow', 'zoom', 'spin', 'drift', 'wave', 'trail', 'add', 'diff', 'melt'];
  const SHOTS = ['write', 'burst', 'wipe'];
  const CAPS = ['skinny', 'fat', 'chisel'];
  const FLAIRS = ['underline', 'crown', 'halo', 'quotes', 'none'];

  // Deterministic per-point noise, so a burst or splatter pattern stays stable across frames.
  const noise = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  // Single-stroke street handstyle glyphs in a 0..9 x 0..8 box (9 = descender/kick).
  const HANDSTYLE = {
    A: '08 16 40 88 97,15 84', B: '10 18,01 60 82 64 14 75 87 68 08', C: '82 60 21 04 18 68 86',
    D: '10 18,01 60 84 68 08', E: '80 10 04 18 88 97,14 63', F: '80 10 18,14 63',
    G: '82 60 11 05 18 78 85 45', H: '10 18,70 78 87,05 84', I: '21 70,40 48,28 78',
    J: '21 80,60 67 48 17 15', K: '10 18,80 14 88 97', L: '10 18 88 96',
    M: '08 10 45 80 88 97', N: '08 10 78 80 91', O: '50 11 05 28 68 85 71 40',
    P: '10 18,01 70 82 74 14', Q: '50 11 05 28 68 85 71 40,56 99', R: '10 18,01 70 82 64 14 88 97',
    S: '82 60 21 13 75 87 58 17 06', T: '01 90,40 48 67', U: '10 17 38 78 70 78 97',
    V: '00 48 80 91', W: '00 28 43 78 90 92', X: '00 88 97,80 08',
    Y: '00 44 80,80 38 19', Z: '01 80 18 88 97,24 73',
    0: '50 11 05 28 68 85 71 40,26 62', 1: '22 50 58,28 88', 2: '12 40 71 83 18 88',
    3: '11 60 82 54 86 68 17', 4: '68 60 05 85', 5: '80 10 14 63 85 68 17',
    6: '70 21 05 28 78 85 54 15', 7: '00 80 38,24 74', 8: '54 22 40 71 83 54 16 38 78 86 54',
    9: '74 35 13 30 71 84 68 28', '!': '50 46,48 58', '?': '12 40 71 83 45 46,48 58',
    '&': '88 12 30 61 53 16 38 68 95', '#': '20 18,60 58,03 82,06 85', $: '72 50 11 13 75 77 38 17,40 49',
    '+': '41 47,14 74', '-': '14 74', '/': '80 18', "'": '50 42', '"': '30 22,60 52',
    '.': '48 58', ',': '57 49', ':': '42 52,47 57', '*': '41 47,14 74,22 66,62 26',
    '~': '05 33 66 94', '>': '11 74 17', '<': '71 14 77'
  };
  const UMLAUT = { 'Ä': 'A', 'Ö': 'O', 'Ü': 'U' };

  // Converts a lyric phrase into handstyle spray strokes in 0..1000 wall coordinates.
  function textToStrokes(text, opts) {
    if (typeof text !== 'string') return [];
    const cleaned = text.replace(/\r/g, '').trim();
    if (!cleaned) return [];
    opts = opts || {};
    const color = typeof opts.c === 'string' && /^#[0-9a-f]{6}$/i.test(opts.c) ? opts.c
      : typeof opts.color === 'string' && /^#[0-9a-f]{6}$/i.test(opts.color) ? opts.color : '#ffe600';
    const width = Number.isFinite(opts.w) ? Math.max(0.003, Math.min(0.08, opts.w))
      : Number.isFinite(opts.width) ? Math.max(0.003, Math.min(0.08, opts.width)) : 0.018;
    const cap = CAPS.includes(opts.cap) ? opts.cap : 'fat';
    const flair = FLAIRS.includes(opts.flair) ? opts.flair : 'underline';
    const slant = Number.isFinite(opts.slant) ? opts.slant : 0.22;
    const seed = Number.isFinite(opts.seed) ? opts.seed : cleaned.split('').reduce((a, c, i) => a + c.charCodeAt(0) * (i + 1), 0);

    // Split into up to 3 lines; wrap long single lines at spaces around 16 chars.
    const rawLines = cleaned.toUpperCase().replace(/ß/g, 'SS').split(/\n+|\s+\/\s+/).map(l => l.trim()).filter(Boolean);
    const lines = [];
    for (const line of rawLines) {
      if (line.length <= 16 || !line.includes(' ')) { lines.push(line); continue; }
      const words = line.split(/\s+/); let cur = '';
      for (const w of words) {
        if (cur && (cur.length + 1 + w.length) > 16 && lines.length < 2) { lines.push(cur); cur = w; }
        else cur = cur ? cur + ' ' + w : w;
      }
      if (cur) lines.push(cur);
    }
    const capped = lines.slice(0, 3);
    if (!capped.length) return [];

    // Layout metrics in 0..1000 wall space.
    const maxChars = Math.max(3, ...capped.map(l => l.length));
    const cellW = Math.min(92, Math.max(24, 780 / (maxChars * 0.82 + 0.8)));
    const cellH = Math.min(220, cellW * 1.95);
    const lineGap = cellH * 1.32;
    const totalH = (capped.length - 1) * lineGap + cellH;
    // Consecutive lyric slots land at slightly varied heights and angles like street bombing.
    const slot = Number.isInteger(opts.slot) ? ((opts.slot % 6) + 6) % 6 : null;
    const centers = [[500, 470, -0.06], [480, 290, 0.05], [520, 650, -0.04], [460, 390, 0.07], [540, 560, -0.05], [500, 480, 0.03]];
    const def = slot !== null ? centers[slot] : [500, 475, -0.04];
    const cx = Number.isFinite(opts.cx) ? opts.cx : def[0];
    const cy = Number.isFinite(opts.cy) ? opts.cy : def[1];
    const tilt = Number.isFinite(opts.tilt) ? opts.tilt : def[2];
    const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    const mapPt = (x, y) => {
      const dx = x - cx, dy = y - cy;
      return [
        Math.round(Math.max(8, Math.min(992, cx + dx * cosT - dy * sinT))),
        Math.round(Math.max(8, Math.min(992, cy + dx * sinT + dy * cosT)))
      ];
    };

    // Subdivides control points with 1 pass of Chaikin corner-rounding and dense spray sampling.
    const buildPoly = (pts, strokeSeed, gap) => {
      let poly = pts;
      if (pts.length > 2) {
        poly = [pts[0]];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          poly.push([a[0] * 0.76 + b[0] * 0.24, a[1] * 0.76 + b[1] * 0.24], [a[0] * 0.24 + b[0] * 0.76, a[1] * 0.24 + b[1] * 0.76]);
        }
        poly.push(pts[pts.length - 1]);
      }
      const p = [];
      for (let i = 0; i < poly.length; i++) {
        const [x0, y0] = poly[i];
        if (i === 0) {
          const [mx, my] = mapPt(x0, y0);
          p.push(mx, my);
          continue;
        }
        const [px, py] = poly[i - 1];
        const dist = Math.hypot(x0 - px, y0 - py);
        const steps = Math.max(1, Math.min(12, Math.ceil(dist / 14)));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const jx = (noise(strokeSeed * 19 + i * 7 + s) - 0.5) * 1.8;
          const jy = (noise(strokeSeed * 31 + i * 11 + s) - 0.5) * 1.8;
          const [mx, my] = mapPt(px + (x0 - px) * t + jx, py + (y0 - py) * t + jy);
          p.push(mx, my);
        }
      }
      // Slight nozzle dwell at the end of a stroke encourages realistic drips on downward endings.
      if (p.length >= 2) p.push(p[p.length - 2], Math.min(992, p[p.length - 1] + 2));
      const st = { c: color, w: width, cap, p };
      if (gap > 0) st.gap = gap;
      return st;
    };

    const out = [];
    let boxL = Infinity, boxR = -Infinity, boxT = Infinity, boxB = -Infinity;
    let charIdx = 0, newWord = false;

    capped.forEach((line, row) => {
      const lineW = line.length * cellW * 0.82;
      let cursorX = cx - lineW / 2;
      const baseY = cy - totalH / 2 + row * lineGap;
      newWord = row > 0;

      for (let i = 0; i < line.length; i++) {
        const rawCh = line[i];
        if (rawCh === ' ') { cursorX += cellW * 0.68; newWord = true; continue; }
        const baseCh = UMLAUT[rawCh] || rawCh;
        const spec = HANDSTYLE[baseCh] || HANDSTYLE['*'];
        charIdx++;
        // First and last letters of a line get a slight street-tag bookend boost.
        const bookend = (i === 0 || i === line.length - 1) ? 1.12 : 1;
        const scaleH = bookend * (0.94 + 0.14 * noise(seed + charIdx * 13));
        const bounceY = (noise(seed + charIdx * 29) - 0.5) * cellH * 0.09;
        const localSlant = slant + (noise(seed + charIdx * 41) - 0.5) * 0.08;
        const wCh = cellW * (0.95 + 0.1 * noise(seed + charIdx * 7));
        const hCh = cellH * scaleH;
        const yTop = baseY + (cellH - hCh) * 0.6 + bounceY;

        const rawStrokes = spec.split(',');
        if (UMLAUT[rawCh]) rawStrokes.push('20 30', '60 70');

        rawStrokes.forEach((sStr, sIdx) => {
          const isDots = UMLAUT[rawCh] && sIdx >= rawStrokes.length - 2;
          const pairs = sStr.trim().split(/\s+/).map(pair => {
            const gx = Number(pair[0]) / 8, gy = (Number(pair[1]) - (isDots ? 2.2 : 0)) / 8;
            const x = cursorX + gx * wCh + (1 - gy) * hCh * localSlant;
            const y = yTop + gy * hCh;
            boxL = Math.min(boxL, x); boxR = Math.max(boxR, x);
            boxT = Math.min(boxT, y); boxB = Math.max(boxB, y);
            return [x, y];
          });
          out.push(buildPoly(pairs, seed + charIdx * 23 + sIdx, newWord && sIdx === 0 ? 90 : 0));
        });
        newWord = false;
        cursorX += wCh * 0.80;
      }
    });

    if (!out.length) return [];

    // Add optional street-graffiti flair around the bounding box.
    const bw = Math.max(120, boxR - boxL), bh = Math.max(60, boxB - boxT), midX = (boxL + boxR) / 2;
    if (flair === 'underline') {
      const uy = boxB + cellH * 0.18;
      out.push(buildPoly([
        [boxL - bw * 0.04, uy + 10],
        [boxR + bw * 0.06, uy - 8],
        [boxL + bw * 0.22, uy + 24],
        [boxR + bw * 0.08, uy + 12],
        [boxR + bw * 0.02, uy - 2]
      ], seed + 901, 60));
    } else if (flair === 'crown') {
      const cw = Math.min(130, Math.max(55, bw * 0.24)), ch = Math.min(75, Math.max(36, cellH * 0.48));
      const cyTop = boxT - ch * 0.35;
      out.push(buildPoly([
        [midX - cw, cyTop], [midX - cw * 1.15, cyTop - ch * 0.85], [midX - cw * 0.38, cyTop - ch * 0.35],
        [midX, cyTop - ch], [midX + cw * 0.38, cyTop - ch * 0.35], [midX + cw * 1.15, cyTop - ch * 0.85],
        [midX + cw, cyTop], [midX - cw, cyTop]
      ], seed + 902, 60));
      out.push(buildPoly([[midX - cw * 0.95, cyTop + ch * 0.16], [midX + cw * 0.95, cyTop + ch * 0.12]], seed + 903, 0));
    } else if (flair === 'halo') {
      const hw = Math.min(160, Math.max(65, bw * 0.32)), hh = Math.min(34, Math.max(16, cellH * 0.22));
      const hy = boxT - hh * 1.6, ring = [];
      for (let k = 0; k <= 14; k++) {
        const a = (k / 14) * Math.PI * 2.15 - 0.3;
        ring.push([midX + Math.cos(a) * hw, hy + Math.sin(a) * hh - Math.cos(a) * hh * 0.25]);
      }
      out.push(buildPoly(ring, seed + 904, 60));
    } else if (flair === 'quotes') {
      const qh = cellH * 0.42, pad = cellW * 0.45;
      out.push(buildPoly([[boxL - pad, boxT - 6], [boxL - pad - 14, boxT + qh]], seed + 905, 50));
      out.push(buildPoly([[boxL - pad + 18, boxT - 6], [boxL - pad + 4, boxT + qh]], seed + 906, 0));
      out.push(buildPoly([[boxR + pad, boxT - 6], [boxR + pad - 14, boxT + qh]], seed + 907, 40));
      out.push(buildPoly([[boxR + pad + 18, boxT - 6], [boxR + pad + 4, boxT + qh]], seed + 908, 0));
    }

    return out;
  }

  // High-contrast street palettes [artistColor, titleColor] for live DJ track tags.
  const TRACK_PALETTES = [
    ['#ffe600', '#ffffff'],
    ['#ff3b9a', '#38f2ff'],
    ['#3dff6e', '#ffe600'],
    ['#ff6a00', '#f8fafc'],
    ['#38bdf8', '#ff4fd8']
  ];

  // Builds a two-tier Artist + Track graffiti tag: bold fat-cap Artist above, crisp chisel Track below.
  function trackToStrokes(artist, title, opts) {
    const a = typeof artist === 'string' ? artist.trim() : '';
    const t = typeof title === 'string' ? title.trim() : '';
    if (!a && !t) return [];
    opts = opts || {};
    const hash = (a + '\n' + t).split('').reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 3), 0);
    const [cArtist, cTitle] = TRACK_PALETTES[hash % TRACK_PALETTES.length];
    const out = [];
    if (a) {
      out.push(...textToStrokes(a, {
        c: opts.artistColor || cArtist, w: 0.024, cap: 'fat',
        flair: hash % 2 ? 'crown' : 'halo', cx: 500, cy: t ? 330 : 475, tilt: -0.05, seed: hash + 11
      }));
    }
    if (t) {
      const titleStrokes = textToStrokes(t, {
        c: opts.titleColor || cTitle, w: 0.017, cap: 'chisel',
        flair: 'underline', cx: 500, cy: a ? 625 : 475, tilt: -0.025, seed: hash + 73
      });
      if (out.length && titleStrokes.length) titleStrokes[0].gap = 140;
      out.push(...titleStrokes);
    }
    return out;
  }

  // Accepts the wire format {c, w, cap, p:[x0,y0,x1,y1,...]} with p in 0..1000; returns null if nothing usable.
  function parse(strokes) {
    if (!Array.isArray(strokes)) return null;
    const out = []; let total = 0;
    for (const stroke of strokes.slice(0, 64)) {
      if (!stroke || !Array.isArray(stroke.p) || stroke.p.length < 2) continue;
      const count = Math.min(stroke.p.length >> 1, MAX_POINTS - total);
      if (count < 1) break;
      const points = new Float32Array(count * 2);
      for (let i = 0; i < count * 2; i++) {
        const value = Number(stroke.p[i]);
        points[i] = Number.isFinite(value) ? Math.max(0, Math.min(1000, value)) / 1000 : 0;
      }
      // Cumulative length drives the write animation.
      const length = new Float32Array(count);
      for (let i = 1; i < count; i++) {
        length[i] = length[i - 1] + Math.hypot((points[i * 2] - points[i * 2 - 2]) * WIDTH, (points[i * 2 + 1] - points[i * 2 - 1]) * HEIGHT);
      }
      const width = Number.isFinite(stroke.w) ? Math.max(0.003, Math.min(0.08, stroke.w)) : 0.016;
      const color = typeof stroke.c === 'string' && /^#[0-9a-f]{6}$/i.test(stroke.c) ? stroke.c : '#ffffff';
      const cap = CAPS.includes(stroke.cap) ? stroke.cap : 'skinny';
      const gap = Number.isFinite(stroke.gap) && stroke.gap > 0 ? Math.min(400, stroke.gap) : 0;
      out.push({ points, length, count, width: width * HEIGHT, color, cap, gap });
      total += count;
    }
    if (!out.length) return null;
    let sumX = 0, sumY = 0, n = 0, path = 0;
    const drips = [];
    out.forEach((stroke, s) => {
      for (let i = 0; i < stroke.count; i++) { sumX += stroke.points[i * 2]; sumY += stroke.points[i * 2 + 1]; n++; }
      path += stroke.gap;
      stroke.offset = path; path += stroke.length[stroke.count - 1] + 1;
      // Paint runs from a few points per stroke; longer strokes prefer slow/bottom turn points.
      const runs = Math.min(4, Math.max(1, Math.round(stroke.length[stroke.count - 1] / 220)));
      for (let k = 0; k < runs; k++) {
        let i = Math.floor(noise(s * 17 + k * 5 + stroke.count) * stroke.count);
        if (stroke.count > 4) {
          const a = Math.max(1, Math.floor(k * stroke.count / runs)), b = Math.min(stroke.count - 1, Math.floor((k + 1) * stroke.count / runs));
          let best = Infinity;
          for (let j = a; j <= b; j++) {
            const speed = (stroke.length[j] - stroke.length[j - 1]) - (stroke.points[j * 2 + 1] - stroke.points[j * 2 - 1]) * 18 + noise(s * 13 + j + k) * 6;
            if (speed < best) { best = speed; i = j; }
          }
        }
        const fat = stroke.cap === 'fat' ? 1.25 : 1;
        drips.push({ x: stroke.points[i * 2] * WIDTH, y: stroke.points[i * 2 + 1] * HEIGHT, length: (0.08 + 0.22 * noise(i + k)) * HEIGHT * fat, width: stroke.width * 0.45 * fat, stroke: s });
      }
    });
    return { strokes: out, drips, path, cx: sumX / n * WIDTH, cy: sumY / n * HEIGHT };
  }

  // Renders raw wire strokes onto a 1280x720 2D context (used by the controller wall preview).
  function drawPreview(ctx, strokes) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.lineCap = ctx.lineJoin = 'round';
    if (!Array.isArray(strokes)) return;
    for (const st of strokes) {
      if (!st || !Array.isArray(st.p) || st.p.length < 2) continue;
      const cap = CAPS.includes(st.cap) ? st.cap : 'skinny';
      const w = (Number.isFinite(st.w) ? st.w : 0.018) * HEIGHT;
      const c = typeof st.c === 'string' ? st.c : '#ffffff';
      const passes = cap === 'fat'
        ? [['#000000', w * 2.0, 0.55, 0, 0], [c, w * 2.1, 0.22, 0, 0], [c, w * 1.4, 0.45, 0, 0], [c, w * 0.9, 1, 0, 0]]
        : cap === 'chisel'
          ? [['#000000', w * 0.9, 0.85, 0, 0], [c, w * 0.48, 0.95, -w * 0.42, w * 0.32], [c, w * 0.52, 1, 0, 0], [c, w * 0.48, 0.95, w * 0.42, -w * 0.32]]
          : [['#000000', w * 1.7, 0.9, 0, 0], [c, w, 1, 0, 0]];
      for (const [style, lw, alpha, ox, oy] of passes) {
        ctx.beginPath();
        for (let i = 0; i < st.p.length; i += 2) {
          const x = st.p[i] * 1.28 + ox, y = st.p[i + 1] * 0.72 + oy;
          if (i) ctx.lineTo(x, y); else { ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y); }
        }
        ctx.globalAlpha = alpha; ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.stroke();
      }
      if (cap === 'fat') {
        ctx.fillStyle = c; ctx.globalAlpha = 0.55;
        for (let i = 0; i < st.p.length; i += 4) {
          const k = i >> 1;
          if (noise(k * 19 + st.p[i]) < 0.35) continue;
          const a = noise(k * 31) * Math.PI * 2, r = (0.55 + noise(k * 47) * 0.95) * w;
          const d = (1.5 + noise(k * 13) * 2.5) * (w / 14);
          ctx.fillRect(st.p[i] * 1.28 + Math.cos(a) * r - d / 2, st.p[i + 1] * 0.72 + Math.sin(a) * r - d / 2, d, d);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function create() {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH; canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    let tags = [], dripAt = null, blank = true;

    function add(strokes, now, opts) {
      const liveId = opts && opts.live ? opts.live : null;
      if (liveId !== null && Array.isArray(strokes) && !strokes.length) {
        const before = tags.length;
        tags = tags.filter(t => t.live !== liveId);
        return tags.length !== before;
      }
      const tag = parse(strokes);
      if (!tag) return false;
      tag.writeMs = opts && Number.isFinite(opts.writeMs) ? Math.max(200, Math.min(6000, opts.writeMs)) : WRITE_MS;
      if (liveId !== null) {
        tag.live = liveId; tag.liveAt = now; tag.writeAt = -Infinity; tag.burstAt = tag.wipeAt = null;
        const idx = tags.findIndex(t => t.live === liveId);
        if (idx >= 0) {
          tag.burstAt = tags[idx].burstAt; tag.wipeAt = tags[idx].wipeAt;
          tags[idx] = tag;
          return true;
        }
      } else {
        tag.writeAt = now; tag.burstAt = tag.wipeAt = null;
      }
      tags.push(tag);
      if (tags.length > MAX_TAGS) tags.shift();
      return true;
    }

    function trigger(shot, now) {
      if (!SHOTS.includes(shot)) return false;
      for (const tag of tags) tag[shot + 'At'] = now;
      return true;
    }

    // Traces the first `shown` pixels of the tag's path; `spread` > 0 scatters the points, `wave` >= 0 bends them.
    function trace(tag, stroke, s, shown, spread, shiftX, wave, shiftY) {
      const p = stroke.points, visible = shown - stroke.offset;
      if (visible <= 0) return null;
      shiftY = shiftY || 0;
      ctx.beginPath();
      let lx = 0, ly = 0;
      for (let i = 0; i < stroke.count; i++) {
        if (stroke.length[i] > visible) {
          if (i > 0 && spread <= 0) {
            const prev = stroke.length[i - 1], seg = stroke.length[i] - prev;
            const t = seg > 0 ? (visible - prev) / seg : 0;
            let x = (p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * t) * WIDTH + shiftX;
            let y = (p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * t) * HEIGHT + shiftY;
            if (wave >= 0) {
              x += Math.sin(y * 0.018 + wave * 5) * 14;
              y += Math.cos(x * 0.014 + wave * 4) * 18;
            }
            ctx.lineTo(x, y);
            lx = x; ly = y;
          }
          break;
        }
        let x = p[i * 2] * WIDTH + shiftX, y = p[i * 2 + 1] * HEIGHT + shiftY;
        if (wave >= 0) {
          const bendX = Math.sin(y * 0.018 + wave * 5) * 14, bendY = Math.cos(x * 0.014 + wave * 4) * 18;
          x += bendX; y += bendY;
        }
        if (spread > 0) {
          const angle = Math.atan2(y - tag.cy, x - tag.cx) + (noise(s * 31 + i) - 0.5) * 2.4;
          const distance = spread * (0.35 + noise(i * 7 + s)) * HEIGHT;
          x += Math.cos(angle) * distance; y += Math.sin(angle) * distance;
        }
        // A burst draws separate dabs instead of one connected line.
        if (i === 0 || spread > 0) { ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y); } else ctx.lineTo(x, y);
        lx = x; ly = y;
      }
      return { x: lx, y: ly, spraying: visible < stroke.length[stroke.count - 1] };
    }

    function paint(tag, index, now, modes, shown, spread, alpha, wave) {
      const glitch = modes.glitch && noise(Math.floor(now / 70) + index) > 0.45;
      const liveSpray = tag.liveAt && (now - tag.liveAt < 180);
      // Pass 1: unified 3D drop-shadow and black outline across all strokes so letters never cut into each other.
      if (!modes.neon) {
        tag.strokes.forEach((stroke, s) => {
          const w = stroke.width, cap = stroke.cap;
          const outW = cap === 'fat' ? w * 2.05 : cap === 'chisel' ? w * 1.15 : w * 1.75;
          const shadow = trace(tag, stroke, s, shown, spread, w * 0.45, wave, w * 0.55);
          if (shadow) { ctx.globalAlpha = alpha * 0.55; ctx.strokeStyle = '#05050a'; ctx.lineWidth = outW * 1.05; ctx.stroke(); }
          const outline = trace(tag, stroke, s, shown, spread, 0, wave, 0);
          if (outline) { ctx.globalAlpha = alpha * 0.92; ctx.strokeStyle = '#000000'; ctx.lineWidth = outW; ctx.stroke(); }
        });
      }
      // Pass 2: color fills, highlights, aerosol overspray, and active nozzle tip.
      tag.strokes.forEach((stroke, s) => {
        const color = modes.rainbow ? 'hsl(' + ((now * 0.12 + s * 47 + index * 80) % 360) + ',100%,60%)' : stroke.color;
        const w = stroke.width, cap = stroke.cap;
        const passes = modes.neon
          ? [[color, w * 3.2, 0.22, 0, 0], [color, w * 1.9, 0.5, 0, 0], ['#ffffff', w * 0.55, 1, 0, 0]]
          : cap === 'fat'
            ? [[color, w * 1.85, 0.24, 0, 0], [color, w * 1.32, 0.52, 0, 0], [color, w * 0.92, 1, 0, 0], ['#ffffff', w * 0.22, 0.45, -w * 0.18, -w * 0.18]]
            : cap === 'chisel'
              ? [[color, w * 0.48, 0.95, -w * 0.42, w * 0.32], [color, w * 0.54, 1, 0, 0], [color, w * 0.48, 0.95, w * 0.42, -w * 0.32], ['#ffffff', w * 0.18, 0.4, -w * 0.15, -w * 0.15]]
              : [[color, w, 1, 0, 0], ['#ffffff', w * 0.22, 0.38, -w * 0.14, -w * 0.14]];
        if (glitch) {
          const jump = (noise(Math.floor(now / 70) * 3 + s) - 0.5) * 0.08 * WIDTH;
          passes.unshift(['#00ffff', w, 0.8, jump, 0], ['#ff00ff', w, 0.8, -jump, 0]);
        }
        let tip = null;
        for (const [style, width, opacity, shiftX, shiftY] of passes) {
          const res = trace(tag, stroke, s, shown, spread, shiftX || 0, wave, shiftY || 0);
          if (!res) continue;
          if (!shiftX && !shiftY) tip = res;
          ctx.globalAlpha = alpha * opacity; ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
        }
        // Fat-cap aerosol overspray specks along the visible stroke.
        if (cap === 'fat' && tip && spread <= 0) {
          const vis = shown - stroke.offset, p = stroke.points;
          ctx.fillStyle = color; ctx.globalAlpha = alpha * 0.55;
          for (let i = 0; i < stroke.count; i += 2) {
            if (stroke.length[i] > vis) break;
            if (noise(s * 37 + i) < 0.35) continue;
            const a = noise(s * 19 + i * 3) * Math.PI * 2, r = (0.55 + noise(s * 53 + i * 7) * 0.95) * w;
            const d = (1.5 + noise(i * 13 + s) * 2.5) * (w / 14);
            ctx.fillRect(p[i * 2] * WIDTH + Math.cos(a) * r - d / 2, p[i * 2 + 1] * HEIGHT + Math.sin(a) * r - d / 2, d, d);
          }
        }
        // Live spray-can nozzle burst at the active stroke tip while spraying.
        if (tip && spread <= 0 && (tip.spraying || (liveSpray && s === tag.strokes.length - 1))) {
          ctx.fillStyle = color;
          ctx.beginPath(); ctx.arc(tip.x, tip.y, w * 1.45, 0, Math.PI * 2);
          ctx.globalAlpha = alpha * 0.26; ctx.fill();
          ctx.globalAlpha = alpha * 0.82;
          const seed = Math.floor(now / 28);
          for (let k = 0; k < 10; k++) {
            const a = k * 0.628 + noise(seed + k * 7) * 0.9;
            const r = (0.4 + noise(seed * 3 + k * 13) * 1.65) * w;
            const sz = Math.max(1.5, w * 0.16);
            ctx.fillRect(tip.x + Math.cos(a) * r - sz / 2, tip.y + Math.sin(a) * r - sz / 2, sz, sz);
          }
        }
      });
    }

    // Draws all tags for this frame. Returns true while the canvas shows anything.
    // `clock` drives the movement: host beats while playing, so motion follows the tempo.
    function render(now, modes, pulse, clock) {
      modes = modes || {};
      if (!Number.isFinite(clock)) clock = now / 500;
      tags = tags.filter(tag => tag.wipeAt === null || now - tag.wipeAt < WIPE_MS);
      if (!tags.length) {
        if (!blank) { ctx.clearRect(0, 0, WIDTH, HEIGHT); blank = true; }
        dripAt = null;
        return false;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (modes.trail) {
        // Fading instead of clearing leaves a tail behind everything that moves.
        ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.globalCompositeOperation = 'source-over';
      } else ctx.clearRect(0, 0, WIDTH, HEIGHT);
      blank = false;
      if (modes.drip) { if (dripAt === null) dripAt = now; } else dripAt = null;
      tags.forEach((tag, index) => {
        const written = Math.min(1, (now - tag.writeAt) / (tag.writeMs || WRITE_MS));
        const burst = tag.burstAt === null ? 1 : Math.min(1, (now - tag.burstAt) / BURST_MS);
        if (burst >= 1) tag.burstAt = null;
        const alpha = tag.wipeAt === null ? 1 : 1 - (now - tag.wipeAt) / WIPE_MS;
        // One zoom breath per four beats, one turn per eight; tags alternate direction and phase.
        let scale = modes.pulse ? 1 + 0.14 * Math.max(0, Math.min(1, pulse || 0)) : 1;
        if (modes.zoom) scale *= 1 + 0.38 * Math.sin(clock * Math.PI / 2 + index * 1.3);
        const angle = modes.spin ? clock * Math.PI / 4 * (index % 2 ? -1 : 1) : 0;
        const moveX = modes.drift ? Math.sin(clock * 0.55 + index * 2.1) * 0.11 * WIDTH : 0;
        const moveY = modes.drift ? Math.cos(clock * 0.37 + index * 1.7) * 0.13 * HEIGHT : 0;
        const cos = Math.cos(angle) * scale, sin = Math.sin(angle) * scale;
        // Scale and rotate around the tag's own centre, then move it.
        ctx.setTransform(cos, sin, -sin, cos, tag.cx - cos * tag.cx + sin * tag.cy + moveX, tag.cy - sin * tag.cx - cos * tag.cy + moveY);
        if (dripAt !== null && written >= 1) {
          const grown = Math.min(1, (now - dripAt) / 3500);
          for (const drip of tag.drips) {
            const stroke = tag.strokes[drip.stroke];
            ctx.globalAlpha = alpha; ctx.lineWidth = drip.width;
            ctx.strokeStyle = modes.rainbow ? 'hsl(' + ((now * 0.12 + drip.stroke * 47 + index * 80) % 360) + ',100%,60%)' : stroke.color;
            ctx.beginPath(); ctx.moveTo(drip.x, drip.y); ctx.lineTo(drip.x, drip.y + drip.length * grown); ctx.stroke();
          }
        }
        paint(tag, index, now, modes, written * tag.path, burst < 1 ? 0.4 * Math.sin(Math.PI * burst) : 0, alpha, modes.wave ? clock + index : -1);
      });
      ctx.globalAlpha = 1;
      return true;
    }

    return { canvas, add, trigger, render, count: () => tags.length };
  }

  root.VJTags = { create, parse, textToStrokes, trackToStrokes, drawPreview, MODES, SHOTS, CAPS, FLAIRS, WIDTH, HEIGHT };
})(typeof window !== 'undefined' ? window : globalThis);
