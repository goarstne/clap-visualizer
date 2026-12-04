(function (root) {
  'use strict';

  const ranges = {
    speed: [0, 3, 1], zoom: [-1, 1, 0], rot: [-1, 1, 0], warp: [-1, 1, 0],
    dx: [-1, 1, 0], dy: [-1, 1, 0], hue: [0, 360, 0], sat: [0, 2, 1],
    bright: [0, 2, 1], contrast: [0, 2, 1], kaleido: [0, 12, 0], mirror: [0, 3, 0],
    trails: [0, 0.97, 0], rgb: [0, 1, 0], gain: [0.2, 3, 1],
    bass: [0, 3, 1], mid: [0, 3, 1], treb: [0, 3, 1]
  };
  const MIN_SCALE = 0.2;
  // ISF shaders measured above 16 ms at 1280x720 on an M2 Pro: playable by hand (the render scale copes), never picked by Random or Auto.
  const HEAVY = /YONANZOOM|resourceheavy/;
  const periods = { '1/2': 0.5, '1': 1, '2': 2, '4': 4, '8': 8 };
  const moments = ['glitch', 'stutter', 'tunnel', 'edges', 'pixel', 'vortex', 'thermal', 'shock', 'flash', 'black', 'invert', 'freeze', 'kick', 'mirror', 'kaleido', 'strobe',
    'zoom', 'spin', 'rgb', 'trails', 'hue', 'mono', 'shake', 'turbo', 'cmosh'];
  const imgRanges = {
    x: [-1.5, 1.5, 0], y: [-1.5, 1.5, 0], s: [0.05, 4, 0.6], r: [-31.4, 31.4, 0],
    o: [0, 1, 1], pulse: [0, 1, 0], spin: [-2, 2, 0], tile: [1, 6, 1], hue: [0, 360, 0], wob: [0, 1, 0], depth: [0, 1, 0],
    sx: [0.3, 3, 1], sy: [0.3, 3, 1], alphaReact: [0, 1, 0], stretchReact: [0, 1, 0], mirror: [0, 3, 0], par: [0, 1, 0], parMode: [0, 3, 0],
    // Camera picture: datamosh, VHS tape, glitch (camfx.js)
    mosh: [0, 1, 0], vhs: [0, 1, 0], glitch: [0, 1, 0]
  };
  const tagModes = ['pulse', 'drip', 'neon', 'glitch', 'rainbow', 'zoom', 'spin', 'drift', 'wave', 'trail', 'add', 'diff', 'melt'];
  const imgDefault = () => ({
    src: '', on: false, x: 0, y: 0, s: 0.6, r: 0, o: 1, m: 0, pulse: 0, spin: 0, top: false, tile: 1, hue: 0, wob: 0, depth: 0,
    sx: 1, sy: 1, alphaReact: 0, stretchReact: 0, mirror: 0, flipX: false, flipY: false, invert: false, pin: false, oscReact: false,
    mosh: 0, vhs: 0, glitch: 0, par: 0, parMode: 0
  });
  const autoCfgDefault = () => ({
    presets: true, looks: true, fills: true, images: true, tags: true,
    trackTag: true, lookBars: 8, presetBars: 16, intensity: 1,
    camTile: true, camSpin: true, camInvert: true
  });
  const picAutoDefault = () => ({ on: false, bars: 4, count: 3, layouts: [], moods: [], pool: [], looks: true, flourish: true, parallax: true, shuffle: true });
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const CAM = '@cam';
  const clamp = (value, min, max, fallback) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  const defaults = () => Object.fromEntries(Object.entries(ranges).map(([key, range]) => [key, range[2]]));

  function normalize(incoming, previous = {}, names = []) {
    const raw = object(incoming);
    const fx = { ...defaults(), ...object(previous.fx), ...object(raw.fx) };
    if (!raw.v) {
      if (Number.isFinite(raw.gain)) fx.gain = raw.gain;
      if (Number.isFinite(raw.brightness)) fx.bright = raw.brightness;
    }
    for (const [key, range] of Object.entries(ranges)) fx[key] = clamp(fx[key], range[0], range[1], range[2]);
    const state = {
      type: 'state', v: 2, deckA: names[0] || '', deckB: names[1] || names[0] || '',
      xfade: 0, xfadeLink: false, cuePreset: true, blend: 2, quant: 'bar', autoBars: 8, random: true, locked: false,
      ...previous, ...raw, fx, sync: { ...object(previous.sync), ...object(raw.sync) }
    };
    // A complete incoming sync map can also remove a previously enabled coupling.
    if (raw.sync && typeof raw.sync === 'object') state.sync = { ...object(raw.sync) };
    state.type = 'state'; state.v = 2;
    // Shader types were renamed when the interface was translated.
    const rename = root.ShaderViz && root.ShaderViz.rename ? root.ShaderViz.rename : name => name;
    state.deckA = rename(state.deckA); state.deckB = rename(state.deckB);
    const stems = object(raw.stems);
    state.stems = ['drums', 'bass', 'melody'].every(key => typeof stems[key] === 'boolean')
      ? { drums: stems.drums, bass: stems.bass, melody: stems.melody, ...(typeof stems.hats === 'boolean' ? { hats: stems.hats } : {}) }
      : { drums: true, bass: true, melody: true, ...(typeof stems.hats === 'boolean' ? { hats: stems.hats } : {}) };
    if (!raw.v && typeof raw.preset === 'string') state.deckA = raw.preset;
    state.xfade = clamp(state.xfade, 0, 1, 0);
    state.xfadeLink = state.xfadeLink === true;
    state.cuePreset = state.cuePreset !== false;
    state.blend = clamp(state.blend, 0, 10, 2);
    if (!['off', 'beat', 'bar', '4bar'].includes(state.quant)) state.quant = 'bar';
    if (![0, 4, 8, 16, 32].includes(state.autoBars)) state.autoBars = 8;
    state.random = !!state.random; state.locked = !!state.locked; state.auto = !!state.auto;
    const ac = { ...autoCfgDefault(), ...object(previous.autoCfg), ...object(raw.autoCfg) };
    for (const k of ['presets', 'looks', 'fills', 'images', 'tags', 'trackTag', 'camTile', 'camSpin', 'camInvert']) ac[k] = ac[k] !== false;
    ac.lookBars = [4, 8, 16, 32].includes(+ac.lookBars) ? +ac.lookBars : 8;
    ac.presetBars = [4, 8, 16, 32].includes(+ac.presetBars) ? +ac.presetBars : 16;
    ac.intensity = clamp(+ac.intensity, 0.2, 1.5, 1);
    state.autoCfg = ac;
    // Picture auto (own beat clock, see Engine.picAutoTick): which layouts and looks it may use, how many pictures, every how many bars.
    const pa = { ...picAutoDefault(), ...object(previous.picAuto), ...object(raw.picAuto) };
    for (const k of ['on', 'looks', 'flourish', 'parallax', 'shuffle']) pa[k] = k === 'on' ? !!pa.on : pa[k] !== false;
    pa.bars = [1, 2, 4, 8, 16].includes(+pa.bars) ? +pa.bars : 4;
    pa.count = Math.round(clamp(+pa.count, 1, 5, 3));
    const list = (value, allowed) => Array.isArray(value) ? [...new Set(value.filter(item => allowed.includes(item)))] : [];
    pa.layouts = list(pa.layouts, PIC_LAYOUTS); pa.moods = list(pa.moods, PIC_LOOKS);
    pa.pool = Array.isArray(pa.pool) ? [...new Set(pa.pool.filter(item => typeof item === 'string').slice(0, 500))] : [];
    state.picAuto = pa;
    // Song mode: lyrics on the display, and how many seconds earlier (+) or later (−) they come.
    state.lyrics = state.lyrics !== false; state.lyricOffset = clamp(+state.lyricOffset, -3, 3, 0);
    // Song mode with auto: the sung lines are sprayed onto the graffiti wall.
    state.lyricTags = state.lyricTags !== false;
    // Autopilot for the raymarched fractals (flight.js) and its pace.
    state.flight = state.flight === true; state.flightSpeed = [0.25, 0.5, 1, 1.5, 2, 3].includes(+state.flightSpeed) ? +state.flightSpeed : 1;
    const scenes = Array.isArray(raw.scenes) ? raw.scenes : previous.scenes || [];
    state.scenes = Array.from({ length: 8 }, (_, i) => scenes[i] && typeof scenes[i] === 'object'
      ? { ...scenes[i], deckA: rename(scenes[i].deckA), deckB: rename(scenes[i].deckB) } : null);
    if (!['all', 'milk', 'viz', 'favs'].includes(state.pool)) state.pool = 'all';
    state.favs = Array.isArray(state.favs) ? state.favs.filter(name => typeof name === 'string').map(rename).slice(0, 200) : [];
    const tag = { ...object(previous.tag), ...object(raw.tag) };
    // Enabled modes this version does not know stay in the state for pages that do.
    state.tag = Object.fromEntries([...tagModes, ...Object.keys(tag).filter(key => tag[key] === true)].map(key => [key, tag[key] === true]));
    const img = Array.isArray(raw.img) ? raw.img : [], oldImg = Array.isArray(previous.img) ? previous.img : [];
    state.img = Array.from({ length: 5 }, (_, i) => {
      const layer = { ...imgDefault(), ...object(oldImg[i]), ...object(img[i]) };
      for (const [key, range] of Object.entries(imgRanges)) layer[key] = clamp(layer[key], range[0], range[1], range[2]);
      layer.src = typeof layer.src === 'string' ? layer.src : '';
      layer.on = !!layer.on; layer.top = !!layer.top;
      layer.flipX = !!layer.flipX; layer.flipY = !!layer.flipY;
      layer.invert = !!layer.invert;
      layer.pin = !!layer.pin; layer.oscReact = !!layer.oscReact;
      layer.mirror = [0, 1, 2, 3].includes(Math.round(layer.mirror)) ? Math.round(layer.mirror) : 0;
      layer.parMode = Math.round(layer.parMode);
      layer.m = [0, 1, 2, 3, 4, 5].includes(layer.m) ? layer.m : 0;
      return layer;
    });
    return state;
  }

  function nextBoundary(beat, quant, numerator, denominator) {
    const bar = Math.max(1, numerator || 4) * 4 / Math.max(1, denominator || 4);
    const step = quant === 'beat' ? 1 : quant === 'bar' ? bar : quant === '4bar' ? 4 * bar : 0;
    return step ? (Math.floor(beat / step) + 1) * step : beat;
  }

  // Auto mode: a director for hip-hop sets that thinks in bars and phrases. New look every 8 bars,
  // new preset every 16, a fill at the end of every 4 bars, bigger moments when the drums hit
  // harder than usual, nothing busy in breaks. Strobe, blackout, freeze and the camera stay manual.
  const pick = (list, rng) => list[Math.floor(rng() * list.length)];
  const between = (min, max, rng) => +(min + (max - min) * rng()).toFixed(2);
  // [effect, beats]: fills end on the next downbeat, sections last one bar.
  const fills = [['shock', 1], ['glitch', 1], ['rgb', 1], ['zoom', 1], ['kick', 0.5], ['shake', 0.5], ['stutter', 2], ['pixel', 1], ['invert', 0.5], ['spin', 2], ['mono', 2]];
  const sections = [['tunnel', 4], ['vortex', 4], ['edges', 4], ['thermal', 4], ['kaleido', 4], ['mirror', 4], ['trails', 4]];
  const tagMotion = ['pulse', 'drip', 'neon', 'glitch', 'rainbow', 'zoom', 'spin', 'drift', 'wave', 'trail'];

  // energy: drums and bass now against the last 20 s; below 0.7 is a break, above 1.15 a drop.
  // Picture director. A layout puts the first `count` image slots on the stage, a look sets how they move and blend.
  // x, y: -1..1 across the screen; s: picture height in screen heights; the width follows from the aspect (16:9 screen).
  const SCREEN = 16 / 9;
  const PIC_LAYOUTS = ['solo', 'duo', 'triptych', 'quad', 'cascade', 'pile', 'tunnel', 'burst'];
  const PIC_LOOKS = ['clean', 'pulse', 'kaleido', 'dream', 'depth', 'ghost', 'glitch', 'neon'];
  const PIC_COUNT = { solo: () => 1, duo: () => 2, triptych: () => 3, quad: () => 4 };
  // How many slots a layout shows when `asked` are wanted (the fixed grids decide for themselves).
  const picCount = (id, asked) => (PIC_COUNT[id] ? PIC_COUNT[id]() : Math.max(id === 'burst' ? 3 : 2, Math.min(5, asked)));
  // Layouts a count of pictures can use in Auto: the grids only for their own count.
  const picFits = n => PIC_LAYOUTS.filter(id => PIC_COUNT[id] ? PIC_COUNT[id]() === n : id === 'burst' ? n >= 3 : n >= 2 || id === 'pile');
  function picLayout(id, asked, aspects = [], rng = Math.random) {
    const n = picCount(id, asked), aspect = i => Math.max(0.2, aspects[i] || 1.5);
    const fit = (i, x, y, fw, fh) => ({ x, y, r: 0, s: Math.min(fh, fw * SCREEN / aspect(i)) * 0.94 });
    const out = [];
    for (let i = 0; i < n; i++) {
      if (id === 'solo') out.push({ x: 0, y: 0, r: 0, s: Math.max(1, SCREEN / aspect(i)) });
      else if (id === 'duo') out.push(fit(i, i ? 0.5 : -0.5, 0, 0.5, 1));
      else if (id === 'triptych') out.push(fit(i, (i - 1) * 0.667, 0, 1 / 3, 1));
      else if (id === 'quad') out.push(fit(i, i % 2 ? 0.5 : -0.5, i < 2 ? 0.5 : -0.5, 0.5, 0.5));
      else if (id === 'cascade') out.push({ x: n > 1 ? -0.62 + 1.24 * i / (n - 1) : 0, y: n > 1 ? 0.5 - i / (n - 1) : 0, r: (i % 2 ? 1 : -1) * 0.05, s: 0.62 });
      else if (id === 'pile') out.push({ x: between(-0.28, 0.28, rng), y: between(-0.22, 0.22, rng), r: between(-0.3, 0.3, rng), s: between(0.5, 0.72, rng) });
      else if (id === 'tunnel') out.push({ x: 0, y: 0, r: (i % 2 ? 1 : -1) * 0.04 * i, s: 1.7 * 0.68 ** i });
      else if (id === 'burst') out.push(i === 0 ? { x: 0, y: 0, r: 0, s: 0.82 } : { x: i % 2 ? 0.62 : -0.62, y: i < 3 ? 0.52 : -0.52, r: (i % 2 ? 1 : -1) * 0.08, s: 0.4 });
    }
    return out;
  }
  // Look = every look-related field of a layer; fields it does not name go back to neutral.
  const PIC_NEUTRAL = { m: 0, o: 1, pulse: 0, spin: 0, tile: 1, hue: 0, wob: 0, alphaReact: 0, stretchReact: 0, mirror: 0, invert: false, flipX: false, flipY: false, par: 0, parMode: 0 };
  function picLook(id, k = 0, rng = Math.random) {
    const look = { ...PIC_NEUTRAL };
    if (id === 'pulse') Object.assign(look, { pulse: 0.55, alphaReact: 0.25 });
    else if (id === 'kaleido') Object.assign(look, { tile: 3, mirror: 3, spin: 0.15 });
    else if (id === 'dream') Object.assign(look, { m: 2, o: 0.85, wob: 0.35, hue: 40 * k, spin: 0.05 });
    else if (id === 'depth') Object.assign(look, { par: 0.85, parMode: Math.floor(rng() * 4), pulse: 0.2 });
    else if (id === 'ghost') Object.assign(look, { m: 1, o: 0.7, spin: k % 2 ? 0.1 : -0.1, stretchReact: 0.4 });
    else if (id === 'glitch') Object.assign(look, { mirror: 1, invert: k % 2 === 1, stretchReact: 0.6, pulse: 0.3 });
    else if (id === 'neon') Object.assign(look, { m: 4, hue: 120 + 60 * k, wob: 0.15, pulse: 0.4 });
    return look;
  }

  function autoPlan(bar, energy, rng = Math.random, cfg = autoCfgDefault()) {
    const calm = energy < 0.7, hot = energy > 1.15, plan = {};
    const pBars = cfg.presetBars || 16, lBars = cfg.lookBars || 8, intense = cfg.intensity ?? 1;
    if (bar % pBars === 0 || (bar % Math.max(4, pBars / 2) === 0 && hot && rng() < 0.4 * intense)) plan.preset = true;
    if (bar % lBars === 0) plan.look = true;
    if (bar % 16 === 0 && rng() < 0.35 * intense) plan.image = true;
    if (bar % 16 === 8 && rng() < 0.4 * intense) plan.tag = true;
    if (calm) return plan;
    if (bar % 4 === 3 && rng() < (hot ? 0.8 : 0.5) * intense) plan.fill = pick(fills, rng);
    if (bar % 8 === 0 && hot && rng() < 0.5 * intense) plan.section = pick(sections, rng);
    if (bar % 8 === 0 && hot && rng() < 0.4 * intense) plan.shot = pick(['zoom', 'spin', 'flash'], rng);
    return plan;
  }

  // Song mode (tools/songprep.py): the song parts lead. A part change brings a new look and a new
  // preset, the chorus a strong effect and a shot; intro, breaks and outro stay calm, without fills.
  // Inside a part the 8-bar looks and the fills of autoPlan go on.
  const partEnergy = { intro: 0.6, inter: 0.6, outro: 0.6, verse: 1, pre: 1.1, bridge: 0.9, chorus: 1.3 };
  function songPlan(plan, part, previous, rng = Math.random) {
    const out = { ...plan, preset: false, section: null, shot: null };
    if ((partEnergy[part] || 1) < 0.7) out.fill = null;
    if (part === previous) return out;
    out.look = true; out.preset = previous !== null;
    if (part === 'chorus') { out.section = pick(sections, rng); out.shot = pick(['zoom', 'spin', 'flash'], rng); }
    if (part === 'bridge') out.section = pick(sections, rng);
    return out;
  }

  // Build-up while nobody sings (cues from tools/songprep.py): drums alone are dark, black and white,
  // with a flash on every beat; the bass brings colour and a zoom pump, the synth trails and motion.
  // Stage 3, the singing, is the normal song director with MilkDrop presets.
  const buildViz = [['◆ Grid', '◆ Oscilloscope', '◆ Circle'], ['◆ Tunnel', '◆ Circle', '◆ Spectrum'], ['◆ Plasma', '◆ Stars', '◆ Mandelbulb', '◆ Mandelbox']];
  const stageNames = ['drums', '+ bass', '+ synth'];
  function buildLook(stage, rng = Math.random) {
    const { fx } = autoLook(1, rng), sync = {};
    Object.assign(fx, { kaleido: 0, mirror: 0, trails: 0, rgb: 0, warp: 0, dx: 0, dy: 0, rot: 0, zoom: 0 });
    if (stage === 0) { Object.assign(fx, { sat: 0, hue: 0, contrast: 1.5, bright: 1.6, speed: 0.8 }); sync.bright = '1'; }
    if (stage === 1) { Object.assign(fx, { sat: 0.6, contrast: 1.25, bright: 1, speed: 0.9, zoom: 0.4 }); sync.zoom = '1'; }
    if (stage === 2) {
      Object.assign(fx, { sat: 1.2, contrast: 1.1, bright: 1, speed: 1, zoom: 0.3, trails: between(0.4, 0.6, rng), rot: between(0.1, 0.2, rng) * (rng() < 0.5 ? -1 : 1) });
      sync.zoom = '1';
    }
    return { fx, sync, viz: buildViz[stage] };
  }

  // djay Pro segment names (tools/djay-bridge.js) as song parts. shortcut: only "Verse" and "Chorus" are named
  // in the manual; the rest are guesses and unknown names count as a verse.
  const djayParts = { intro: 'intro', outro: 'outro', verse: 'verse', chorus: 'chorus', drop: 'chorus', hook: 'chorus', bridge: 'bridge',
    breakdown: 'inter', break: 'inter', buildup: 'pre', prechorus: 'pre' };

  // Sprayed lyrics: colour, nozzle and flair per song part (tags.js); the chorus gets the crown.
  const sprayStyles = {
    verse: { c: '#f8fafc', w: 0.014, cap: 'skinny', flair: 'none' },
    pre: { c: '#ff4fd8', w: 0.016, cap: 'chisel', flair: 'underline' },
    chorus: { c: '#ffe600', w: 0.024, cap: 'fat', flair: 'crown' },
    bridge: { c: '#3dff6e', w: 0.018, cap: 'chisel', flair: 'halo' }
  };
  sprayStyles.outro = sprayStyles.chorus;

  // Index of the last entry of a list sorted by t that has started at time t, or -1.
  function at(list, t) {
    let low = 0, high = list.length - 1, found = -1;
    while (low <= high) { const mid = (low + high) >> 1; if (list[mid].t <= t) { found = mid; low = mid + 1; } else high = mid - 1; }
    return found;
  }

  // Effect targets and beat sync for one phrase. Gain and the band levels stay as the DJ set them.
  function autoLook(energy, rng = Math.random) {
    const fx = { speed: energy > 1.15 ? between(1, 1.3, rng) : energy < 0.7 ? between(0.6, 0.85, rng) : between(0.8, 1.1, rng),
      sat: between(1, 1.4, rng), contrast: between(1, 1.25, rng), bright: 1, hue: rng() < 0.4 ? Math.round(between(0, 359, rng)) : 0,
      kaleido: 0, mirror: 0, trails: 0, rgb: 0, warp: 0, zoom: 0, rot: 0, dx: 0, dy: 0 }, sync = {};
    // At most one strong effect, so the preset stays recognisable.
    const main = pick(['none', 'none', 'kaleido', 'mirror', 'trails', 'rgb', 'warp'], rng);
    if (main === 'kaleido') fx.kaleido = pick([4, 6, 8], rng);
    if (main === 'mirror') fx.mirror = pick([1, 2, 3], rng);
    if (main === 'trails') fx.trails = between(0.4, 0.75, rng);
    if (main === 'rgb') fx.rgb = between(0.15, 0.35, rng);
    if (main === 'warp') fx.warp = between(0.3, 0.6, rng);
    if (rng() < 0.5) fx.zoom = between(0.1, 0.35, rng);
    if (rng() < 0.4) fx.rot = between(0.1, 0.3, rng) * (rng() < 0.5 ? -1 : 1);
    // Bounce: the zoom pumps on every beat, or an RGB split on every second beat.
    if (energy >= 0.7 && rng() < 0.6) {
      if (rng() < 0.6) { fx.zoom = Math.max(fx.zoom, 0.4); sync.zoom = '1'; } else { fx.rgb = Math.max(fx.rgb, 0.3); sync.rgb = '2'; }
    }
    return { fx, sync };
  }

  class Engine {
    constructor(canvas, statusBadge, errorOverlay) {
      this.canvas = canvas; this.statusBadge = statusBadge; this.errorOverlay = errorOverlay;
      this.presets = {};
      for (const library of [root.butterchurnPresets, root.butterchurnPresetsExtra]) {
        const source = library && (library.default || library);
        if (source && source.getPresets) Object.assign(this.presets, source.getPresets());
      }
      this.fx = root.PostFX && root.PostFX.create ? root.PostFX.create(canvas) : null;
      // Shader types need the PostFX canvas as their only visible output.
      this.vizNames = this.fx && root.ShaderViz ? root.ShaderViz.names : [];
      this.names = [...Object.keys(this.presets), ...this.vizNames];
      this.state = normalize({}, {}, this.names);
      this.target = { ...this.state.fx }; this.current = { ...this.target };
      this.mix = this.targetMix = this.state.xfade;
      this.transport = { bpm: 0, beat: 0, playing: false, tsNum: 4, tsDen: 4, sampleRate: 48000 };
      this.transportAt = performance.now(); this.lastAudio = -Infinity;
      this.rawL = new Float32Array(1024); this.rawR = new Float32Array(1024); this.mono = new Float32Array(1024);
      this.levels = {
        timeByteArray: new Uint8Array(1024), timeByteArrayL: new Uint8Array(1024),
        timeByteArrayR: new Uint8Array(1024)
      };
      this.pending = new Map(); this.thumbs = new Set(); this.held = {};
      this.pictures = []; this.stills = []; this.depthDone = []; this.images = ['', '', '', '', '']; this.imgHeld = [];
      this.layerNow = this.state.img.map(layer => ({ ...layer, gain: 0, angle: 0, shot: null }));
      this.touch = [0, 1, 2].map(() => ({ x: 0, y: 0, on: false, a: 0 }));
      // Live camera for image slots set to '@cam': a phone's stream (cam.js), else a webcam on this computer.
      this.camVideo = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true });
      // Safari only decodes a video that is part of the page.
      this.camVideo.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
      canvas.parentNode.appendChild(this.camVideo);
      this.camRemote = this.camLocal = null; this.camAsked = -Infinity; this.camTried = 0;
      this.cam = root.VJCam && root.VJCam.supported
        ? root.VJCam.receiver(message => this.socket.send(message), stream => { this.camRemote = stream; this.camSource(); }) : null;
      // Depth map of the camera picture for the layers' depth cut (depth.js).
      // Datamosh, VHS and glitch of the camera picture, made on first use.
      this.camfx = null; this.camfxFailed = false;
      this.depth = root.VJDepth ? root.VJDepth.create((map, size) => { if (this.fx) this.fx.setDepth(map, size); }) : null;
      // Graffiti tags are mixed in by PostFX, so they need its canvas.
      this.tags = this.fx && root.VJTags ? root.VJTags.create() : null;
      this.spectrum = null; this.bands = { drums: 0, bass: 0, melody: 0 }; this.hit = { kick: 0, hats: 0 };
      this.stemState = [{}, {}];
      this.lastBands = -Infinity; this.audioFrameAt = performance.now();
      this.flashes = []; this.flashAt = this.kickAt = -Infinity; this.strobeStep = null;
      this.transition = null; this.lastFrame = performance.now(); this.lastPending = 0;
      this.lastAutoBar = null; this.lastSwitch = this.lastFrame; this.hasState = false;
      this.auto = null; this.song = null; this.lyricShown = null; this.flightEpoch = 0;
      this.lyricsBox = document.getElementById('lyrics'); this.partBox = document.getElementById('part');
      root.fetch('song.json').then(response => response.ok ? response.json() : null).then(song => {
        if (!song || !Array.isArray(song.sections)) return;
        const timed = list => (Array.isArray(list) ? list : []).filter(item => item && Number.isFinite(item.t)).sort((a, b) => a.t - b.t);
        this.song = { sections: timed(song.sections), lyrics: timed(song.lyrics), cues: timed(song.cues), offset: Number.isFinite(song.offset) ? song.offset : 0 };
      }).catch(() => {});
      const scale = Number(new URLSearchParams(root.location.search).get('scale'));
      // ?scale=… pins the resolution; otherwise it adapts to the frame time (adapt()) and starts where the last run ended.
      this.fixedScale = Number.isFinite(scale) && scale > 0;
      const saved = Number(root.localStorage && root.localStorage.getItem('vjScale'));
      this.scale = this.fixedScale ? Math.min(scale, 1) : saved >= MIN_SCALE && saved <= 1 ? saved : 1;
      if (new URLSearchParams(root.location.search).get('stats')) {
        this.statsBox = Object.assign(root.document.createElement('div'), { style: 'position:fixed;left:8px;top:8px;z-index:9;padding:3px 8px;border-radius:6px;background:#000a;color:#7f7;font:12px monospace;pointer-events:none' });
        root.document.body.appendChild(this.statsBox);
      }
      this.frameMs = []; this.scaleChanged = -Infinity; this.probeWait = 8000;
      this.ratio = Math.min(root.devicePixelRatio || 1, 2);
      const butterchurn = root.butterchurn && (root.butterchurn.default || root.butterchurn);
      if (!butterchurn || !this.names.length) throw new Error('Butterchurn or presets are missing.');
      this.decks = ['A', 'B'].map(letter => {
        const source = document.createElement('canvas');
        source.className = 'deck-canvas'; source.hidden = true; canvas.parentNode.insertBefore(source, canvas);
        const visualizer = butterchurn.createVisualizer(null, source, {
          // Butterchurn draws into width × height canvas pixels, so the pixel ratio is applied here, not passed on.
          width: Math.max(1, Math.round(root.innerWidth * this.scale * this.ratio)),
          height: Math.max(1, Math.round(root.innerHeight * this.scale * this.ratio)), pixelRatio: 1
        });
        return { letter, canvas: source, visualizer, name: '', visibleSince: null, viz: null, type: null };
      });
      this.frameFX = { ...this.current };
      this.load(0, this.state.deckA, 0); this.load(1, this.state.deckB, 0);
      this.useFallback(); this.resize();
      root.fetch('pictures/index.json').then(response => response.ok ? response.json() : [])
        .then(list => { this.pictures = Array.isArray(list) ? list.filter(name => typeof name === 'string') : []; this.syncImages(); })
        .catch(() => {});
      this.onResize = () => this.resize(); root.addEventListener('resize', this.onResize);
      this.socket = new root.VisualizerSocket({
        role: 'display', onState: state => { this.hasState = true; this.applyState(state); },
        onMessage: message => this.message(message), onTransport: data => this.setTransport(data),
        onAudio: data => this.audio(data), onStatus: status => this.status(status)
      });
      this.frame = now => {
        try { this.tick(now); this.animation = root.requestAnimationFrame(this.frame); }
        catch (error) { this.showError(error); }
      };
      this.animation = root.requestAnimationFrame(this.frame);
    }

    useFallback() {
      this.canvas.hidden = !this.fx;
      this.decks[0].canvas.hidden = !!this.fx;
    }

    showError(error) {
      this.errorOverlay.style.display = 'flex';
      this.errorOverlay.querySelector('p').textContent = error.message || String(error);
    }

    // Frame times of the last 20 frames decide the render scale (all canvases, the page stretches them): below
    // about 48 fps it drops by a step, and after a quiet spell it probes one step up again. A failed probe doubles the wait.
    adapt(ms, now) {
      if (this.fixedScale || (root.document && root.document.hidden)) { this.frameMs.length = 0; return; }
      this.frameMs.push(ms);
      if (this.frameMs.length < 20) return;
      const median = this.frameMs.sort((x, y) => x - y)[10]; this.frameMs.length = 0;
      let next = this.scale;
      if (median > 21) {
        next = Math.max(MIN_SCALE, this.scale * (median > 36 ? 0.6 : 0.8));
        if (now - this.scaleChanged < 6000 && this.scaleUp) this.probeWait = Math.min(60000, this.probeWait * 2);
        this.scaleUp = false;
      } else if (this.scale < 1 && now - this.scaleChanged > this.probeWait) { next = Math.min(1, this.scale / 0.8); this.scaleUp = true; }
      if (Math.abs(next - this.scale) < 0.01) return;
      this.scale = next; this.scaleChanged = now; this.resize();
      try { root.localStorage.setItem('vjScale', next.toFixed(2)); } catch (_) { /* private mode */ }
    }

    // ?stats=1: frames per second and render scale in the corner, refreshed twice a second.
    stats(dt, now) {
      this.statsFrames = (this.statsFrames || 0) + 1; this.statsAt = this.statsAt || now;
      if (now - this.statsAt < 500) return;
      this.statsBox.textContent = `${Math.round(this.statsFrames * 1000 / (now - this.statsAt))} fps · scale ${this.scale.toFixed(2)}${this.fixedScale ? ' (pinned)' : ''} · ${this.decks[0].canvas.width}×${this.decks[0].canvas.height}`;
      this.statsFrames = 0; this.statsAt = now;
    }

    resize() {
      const width = Math.max(1, Math.round(root.innerWidth * this.scale));
      const height = Math.max(1, Math.round(root.innerHeight * this.scale));
      const pixelsW = Math.max(1, Math.round(width * this.ratio));
      const pixelsH = Math.max(1, Math.round(height * this.ratio));
      for (const deck of this.decks) {
        deck.canvas.width = pixelsW; deck.canvas.height = pixelsH;
        deck.visualizer.setRendererSize(pixelsW, pixelsH, { pixelRatio: 1 });
        if (deck.viz) deck.viz.resize(pixelsW, pixelsH);
      }
      if (this.fx) this.fx.resize(pixelsW, pixelsH);
    }

    hook(deck) {
      const runner = deck.visualizer.renderer.presetEquationRunner;
      const original = runner.runFrameEquations;
      const engine = this;
      runner.runFrameEquations = function (...args) {
        const result = original.apply(this, args), value = this.mdVSFrame, fx = engine.frameFX;
        value.zoom *= 1 + 0.25 * fx.zoom;
        value.rot += 0.5 * fx.rot; value.warp *= 1 + fx.warp;
        value.dx += 0.05 * fx.dx; value.dy += 0.05 * fx.dy;
        return result;
      };
    }

    load(index, name, blend = this.state.blend) {
      const deck = this.decks[index];
      const selected = this.names.includes(name) ? name : this.names[0];
      if (!selected) return false;
      try {
        if (this.vizNames.includes(selected)) {
          if (!deck.viz) {
            deck.viz = root.ShaderViz.create();
            if (!deck.viz) throw new Error('Shader engine not available.');
            deck.viz.resize(deck.canvas.width, deck.canvas.height);
          }
          deck.type = selected;
        } else {
          deck.visualizer.loadPreset(this.presets[selected], blend);
          this.hook(deck); deck.type = null;
        }
        deck.name = selected; deck.visibleSince = null;
        this.state['deck' + deck.letter] = selected;
        return true;
      } catch (error) { this.showError(error); return false; }
    }

    applyState(incoming) {
      const wasAuto = this.state.auto;
      this.state = normalize(incoming, this.state, this.names);
      for (let i = 0; i < 2; i++) {
        const name = this.state['deck' + this.decks[i].letter];
        if (name !== this.decks[i].name) this.load(i, name);
      }
      this.target = { ...this.state.fx }; this.targetMix = this.state.xfade;
      this.syncImages();
      this.transition = null; this.lastSwitch = performance.now();
      this.lastAutoBar = Math.floor(this.beatNow() / this.beatsPerBar());
      if (this.state.auto && !wasAuto) this.autoStart();
      if (!this.state.auto && wasAuto) this.autoStop();
    }

    // Keeps what auto mode will change, so switching it off brings the set back.
    autoStart(now = performance.now()) {
      const { fx, sync, blend, img, tag } = JSON.parse(JSON.stringify(this.state));
      this.auto = { saved: { fx, sync, blend, img, tag }, since: now, bar: null, queue: [], image: null, short: 0, long: 0 };
    }

    autoStop() {
      if (!this.auto) return;
      for (const item of this.auto.queue) if (item.on) this.held[item.key] = false;
      const saved = this.auto.saved; this.auto = null;
      // The DJ's gain and band levels may have changed meanwhile and stay.
      for (const key of ['gain', 'bass', 'mid', 'treb']) saved.fx[key] = this.state.fx[key];
      Object.assign(this.state, saved);
      this.target = { ...this.state.fx }; this.syncImages(); this.sendState();
    }

    autoplay(now, beat, dt) {
      const auto = this.auto;
      if (!auto) return;
      const level = (this.bands.drums || 0) + (this.bands.bass || 0);
      auto.short += (level - auto.short) * (1 - Math.exp(-dt / 1.5));
      // For the first 10 s the long average follows directly and the set counts as normal.
      const warm = now - auto.since < 10000;
      auto.long = warm ? auto.short : auto.long + (level - auto.long) * (1 - Math.exp(-dt / 20));
      const energy = warm ? 1 : auto.short / Math.max(0.02, auto.long);
      // Without a host transport or Link the director counts bars at 90 BPM.
      const playing = this.transport.playing && this.transport.bpm > 0, perBar = this.beatsPerBar();
      const beats = playing ? beat : (now - auto.since) / 1000 * 1.5, bar = Math.floor(beats / perBar);
      for (const item of auto.queue) {
        if (!item.on && beats >= item.start && beats < item.end && !this.held[item.key]) { item.on = true; this.moment(item.key, true, now); }
        if (beats >= item.end || beats < item.start - 2 * perBar) { if (item.on) this.moment(item.key, false, now); item.done = true; }
      }
      auto.queue = auto.queue.filter(item => !item.done);
      if (bar === auto.bar) return;
      const first = auto.bar === null; auto.bar = bar;
      if (this.song) {
        const t = this.songTime(now), part = this.songPart(t), stage = this.songStage(t), previous = first ? null : auto.part;
        let plan = first ? {} : autoPlan(bar, energy, Math.random);
        if (stage < 3) {
          // Building up: fills only once the bass is in, the look changes with the stage.
          plan = stage ? { fill: plan.fill } : {};
          if (first || stage !== auto.stage) this.build(stage, now);
        } else plan = songPlan(plan, part, previous);
        // The singing comes in: from the shader build-up over to a MilkDrop preset.
        if (!first && auto.stage < 3 && stage === 3) {
          plan.preset = false;
          const milk = this.names.filter(name => !this.vizNames.includes(name));
          if (milk.length && !this.state.locked) { this.state.blend = 1; this.show(pick(milk, Math.random), now); }
        }
        auto.part = part; auto.stage = stage;
        // The stage change is also a part change, so autoBar's new look sends the state.
        this.autoBar(plan, bar * perBar, perBar, partEnergy[part] || energy, now);
        return;
      }
      this.autoBar(first ? { look: true } : autoPlan(bar, energy, Math.random, this.state.autoCfg), bar * perBar, perBar, energy, now);
    }

    autoBar(plan, start, perBar, energy, now, rng = Math.random) {
      const auto = this.auto, state = this.state, cfg = state.autoCfg || autoCfgDefault();
      if (cfg.fills && plan.fill) auto.queue.push({ key: plan.fill[0], start: start + perBar - plan.fill[1], end: start + perBar });
      if (cfg.fills && plan.section) auto.queue.push({ key: plan.section[0], start, end: start + plan.section[1] });
      const pictures = this.images.map((src, i) => src && src !== CAM ? i : -1).filter(i => i >= 0);
      const directed = state.picAuto && state.picAuto.on;
      if (cfg.images && !directed && plan.shot && pictures.length) this.shot(pick(pictures, rng), plan.shot, now);
      let changed = false;
      // A new look is also a fresh frame for a moshed camera.
      if (cfg.looks && plan.look && this.camfx) this.camfx.refresh();
      if (cfg.looks && plan.look) {
        const look = autoLook(energy * (cfg.intensity || 1), rng);
        Object.assign(state.fx, look.fx); state.sync = look.sync; this.target = { ...state.fx }; changed = true;
      }
      // An image layer comes in for 8 bars.
      if (auto.image && auto.bar >= auto.image.until) { state.img[auto.image.slot].on = false; auto.image = null; changed = true; }
      if (cfg.images && !directed && plan.image && !auto.image) {
        const free = pictures.filter(i => !state.img[i].on);
        if (free.length) {
          const slot = pick(free, rng);
          Object.assign(state.img[slot], { on: true, m: pick([0, 1, 2, 5], rng), s: between(0.4, 0.9, rng), x: between(-0.3, 0.3, rng), y: between(-0.3, 0.3, rng),
            r: 0, o: between(0.8, 1, rng), pulse: between(0.3, 0.6, rng), spin: pick([0, 0, 0.2, -0.2], rng), tile: pick([1, 1, 1, 2, 3], rng), hue: 0, wob: between(0, 0.3, rng), top: false });
          auto.image = { slot, until: auto.bar + 8 }; changed = true;
        }
      }
      // Graffiti looks only matter once something is on the wall.
      if (cfg.tags && plan.tag && this.tags && this.tags.count() > 0) {
        const tag = Object.fromEntries(tagModes.map(key => [key, false]));
        tag[pick(tagMotion, rng)] = true; if (rng() < 0.5) tag[pick(tagMotion, rng)] = true;
        const blend = pick(['', '', 'add', 'diff', 'melt'], rng); if (blend) tag[blend] = true;
        state.tag = tag; changed = true;
      }
      if (cfg.presets && plan.preset && !state.locked) { state.blend = pick([1, 2, 2, 4], rng); this.execute({ k: 'random' }, now); }
      else if (changed) this.sendState();
    }

    // Slot i shows its stored file, or by default the i-th file of pictures/index.json.
    syncImages() {
      this.state.img.forEach((layer, i) => {
        const src = layer.src || this.pictures[i] || '';
        if (src === this.images[i] || !this.fx) return;
        this.images[i] = src;
        // The camera picture is uploaded every frame by camera().
        if (!src || src === CAM) { this.fx.setImage(i, null); return; }
        // ponytail: full-size upload, images beyond the GPU texture limit (4096+) stay blank; downscale via canvas if needed.
        const image = new Image();
        image.onload = () => { if (this.images[i] === src) { this.stills[i] = image; this.depthDone[i] = ''; this.fx.setImage(i, image); } };
        image.src = 'pictures/' + encodeURIComponent(src);
      });
    }

    camSource() {
      const stream = this.camRemote || this.camLocal;
      if (this.camVideo.srcObject === stream) return;
      this.camVideo.srcObject = stream;
      if (stream) this.camVideo.play().catch(() => {});
      else this.images.forEach((src, i) => { if (src === CAM && this.fx) this.fx.setImage(i, null); });
    }

    camera(now) {
      if (!this.fx) return;
      const used = this.images.includes(CAM);
      if (!used || this.camRemote) {
        // No slot shows the camera, or a phone has taken over: switch the webcam off.
        if (this.camLocal) { for (const track of this.camLocal.getTracks()) track.stop(); this.camLocal = null; this.camSource(); }
        this.camTried = 0;
        if (!used) return;
      }
      const video = this.camVideo, live = video.srcObject && video.readyState >= 2 && video.videoWidth > 0;
      if (now - this.camAsked >= 3000) {
        this.camAsked = now;
        // Remotes draw the camera box in the shape of the picture.
        if (live || (this.cam && !this.camRemote)) this.socket.send({
          type: 'cam', ...(this.cam && !this.camRemote ? { want: this.cam.id } : {}), ...(live ? { aspect: video.videoWidth / video.videoHeight } : {})
        });
        // A phone gets one round to answer before this computer asks for its own webcam.
        if (!this.camRemote && !this.camLocal && navigator.mediaDevices && ++this.camTried === 2) {
          navigator.mediaDevices.getUserMedia({ video: true }).then(stream => { this.camLocal = stream; this.camSource(); }).catch(() => {});
        }
      }
      if (!live) return;
      // Mosh, VHS and glitch come from the camera slots' faders (the strongest wins) and the pad that is held.
      const looks = this.state.img.filter((layer, i) => this.images[i] === CAM), amount = key => Math.max(0, ...looks.map(layer => layer[key] || 0));
      const params = { mosh: amount('mosh'), vhs: amount('vhs'), glitch: amount('glitch'), hold: !!this.held.cmosh };
      let source = video;
      if (params.mosh || params.vhs || params.glitch || params.hold) {
        if (!this.camfx && !this.camfxFailed && root.VJCamFX) {
          try { this.camfx = root.VJCamFX.create(); } catch (error) { console.warn('camfx:', error.message); }
          this.camfxFailed = !this.camfx;
        }
        const bands = this.spectrum && this.spectrum.bands;
        if (this.camfx) source = this.camfx.process(video, params, { kick: bands ? bands.kick[2] : 0, bass: bands ? bands.bass[1] : 0, time: now / 1000 % 3600 }) || video;
      }
      this.images.forEach((src, i) => { if (src === CAM) this.fx.setImage(i, source); });
      // The depth model only runs while a camera slot uses it.
      if (this.depth && this.state.img.some(layer => layer.src === CAM && (layer.depth > 0 || layer.par > 0))) this.depth.feed(video);
    }

    sendState() { this.socket.send({ type: 'state', ...this.state }); }

    status(status) {
      this.statusBadge.style.display = status === 'connected' ? 'none' : 'flex';
      clearTimeout(this.initialStateTimer);
      if (status === 'connected') {
        this.hasState = false;
        this.initialStateTimer = setTimeout(() => { if (!this.hasState) this.sendState(); }, 600);
      } else {
        this.held = {}; this.flashAt = this.kickAt = -Infinity; this.strobeStep = null;
        this.imgHeld = []; for (const layer of this.layerNow) layer.shot = null;
        for (const point of this.touch) point.on = false;
        this.pending.clear(); this.transport.playing = false; this.lastAudio = -Infinity;
        if (this.auto) this.auto.queue = [];
        if (this.cam) this.cam.drop();
      }
    }

    setTransport(data) {
      for (const key of ['bpm', 'beat', 'tsNum', 'tsDen', 'sampleRate']) {
        if (Number.isFinite(data[key])) this.transport[key] = data[key];
      }
      if (typeof data.playing === 'boolean') this.transport.playing = data.playing;
      if (Number.isFinite(data.seconds)) this.transport.seconds = data.seconds;
      this.transportAt = performance.now();
    }

    songTime(now = performance.now()) {
      return (this.transport.seconds || 0) + (this.transport.playing ? Math.min(0.25, Math.max(0, now - this.transportAt) / 1000) : 0);
    }

    songPart(t) { const i = this.song ? at(this.song.sections, t) : -1; return i < 0 ? 'intro' : String(this.song.sections[i].label); }

    // 0 drums, 1 bass, 2 synth while nobody sings (intro, breaks), else 3.
    songStage(t) {
      if (!this.song || !['intro', 'inter'].includes(this.songPart(t))) return 3;
      const i = at(this.song.sections, t), start = i < 0 ? 0 : this.song.sections[i].t;
      let stage = 0;
      for (const cue of this.song.cues) if (cue.t >= start - 0.01 && cue.t <= t) stage = Math.max(stage, cue.in === 'synth' ? 2 : cue.in === 'bass' ? 1 : 0);
      return stage;
    }

    // Song mode with auto: every sung line goes onto the wall while it is sung, written over the
    // time until the next line. A new part wipes the wall first; the wall keeps six tags.
    sprayLyrics(now) {
      const song = this.song;
      if (!song || !this.auto || !this.tags || !root.VJTags || !this.state.lyricTags) return;
      const t = this.songTime(now) + song.offset + this.state.lyricOffset, i = at(song.lyrics, t);
      if (i === this.sprayed) return;
      this.sprayed = i;
      const line = song.lyrics[i], next = song.lyrics[i + 1];
      // Only lines that start now (not when joining mid-song), with words, at most one per 1.5 s.
      if (!line || t - line.t > 1 || !/[a-z0-9]/i.test(String(line.text)) || now - (this.sprayAt || -Infinity) < 1500) return;
      const part = this.songPart(line.t);
      if (part !== this.sprayPart) { if (this.sprayPart) this.tags.trigger('wipe', now); this.sprayPart = part; this.spraySlot = 0; }
      const strokes = root.VJTags.textToStrokes(String(line.text), { ...(sprayStyles[part] || sprayStyles.verse), slot: this.spraySlot++ });
      const writeMs = next ? Math.min(3000, Math.max(600, (next.t - line.t) * 600)) : 2000;
      if (this.tags.add(strokes, now, { writeMs })) { this.sprayAt = now; this.socket.send({ type: 'tags', n: this.tags.count() }); }
    }

    build(stage, now, rng = Math.random) {
      const state = this.state, look = buildLook(stage, rng);
      Object.assign(state.fx, look.fx); state.sync = look.sync; this.target = { ...state.fx };
      const viz = look.viz.filter(name => this.vizNames.includes(name) && !HEAVY.test(name));
      if (viz.length && !state.locked) { state.blend = stage ? 2 : 1; this.show(pick(viz, rng), now); }
      this.sendState();
    }

    // Current line large, the next one small; a line goes after 8 s or at an empty LRC line.
    showLyrics(now) {
      const box = this.lyricsBox, song = this.song;
      if (!box || !song) return;
      const on = this.state.lyrics, t = this.songTime(now) + song.offset + this.state.lyricOffset;
      const i = at(song.lyrics, t), line = song.lyrics[i], next = song.lyrics[i + 1];
      const now_ = line && t - line.t < 8 ? String(line.text || '') : '';
      const soon = next && next.t - t < 4 ? String(next.text || '') : '';
      const songNow = this.songTime(now), stage = this.songStage(songNow);
      const part = this.songPart(songNow) + (stage < 3 ? ' · ' + stageNames[stage] : '');
      const key = on ? now_ + '\n' + soon + '\n' + part : '';
      if (key === this.lyricShown) return;
      this.lyricShown = key;
      box.hidden = !on || !(now_ || soon);
      box.firstElementChild.textContent = now_; box.lastElementChild.textContent = soon;
      if (this.partBox) { this.partBox.hidden = !on; this.partBox.textContent = part; }
    }

    // djay Pro drives song mode live: one part that follows the segment, with the drums out it is a calm
    // break (synth stage); the lyrics come from LRCLIB through the bridge.
    liveSong() {
      if (!this.song || !this.song.live) this.song = { live: true, sections: [{ t: 0, label: 'verse' }], lyrics: [], cues: [], offset: 0 };
      return this.song;
    }

    tagTrack(artist, title, now = performance.now()) {
      if (!this.tags || !root.VJTags || !root.VJTags.trackToStrokes) return false;
      const strokes = root.VJTags.trackToStrokes(artist, title);
      if (!strokes.length) return false;
      if (this.tags.count() > 0) this.tags.trigger('wipe', now);
      if (this.tags.add(strokes, now, { writeMs: 2200 })) {
        this.trackWipeAt = now + 12000;
        if (this.socket) this.socket.send({ type: 'tags', n: this.tags.count() });
        return true;
      }
      return false;
    }

    djay(message) {
      this.djayState = message;
      if (this.state && this.state.xfadeLink && Number.isFinite(message.xfade)) {
        this.state.xfade = this.targetMix = clamp(message.xfade, 0, 1, this.targetMix);
        this.transition = null;
      }
      // An empty deck (djay running with nothing loaded) leaves song mode alone.
      if (!message.song || !message.song.title) return;
      const artist = String(message.song.artist || ''), title = String(message.song.title || '');
      this.currentTrack = { artist, title };
      const trackKey = (artist + '\n' + title).toLowerCase();
      if (!this.taggedTracks) this.taggedTracks = new Set();
      const allowAutoTag = !this.state || !this.state.autoCfg || this.state.autoCfg.trackTag !== false;
      if (!this.taggedTracks.has(trackKey)) {
        this.taggedTracks.add(trackKey);
        if (this.taggedTracks.size > 200) this.taggedTracks.delete(this.taggedTracks.values().next().value);
        if (allowAutoTag && this.tagTrack) this.tagTrack(artist, title, performance.now());
      }
      const song = this.liveSong(), drums = message.stems && message.stems.drums;
      const part = djayParts[String(message.segment || '').toLowerCase().replace(/[^a-z]/g, '')] || 'verse';
      const out = message.playing && Number.isFinite(drums) && drums < 0.05;
      song.sections[0].label = out ? 'inter' : part;
      song.cues = out ? [{ t: 0, in: 'synth' }] : [];
    }

    beatNow(now = performance.now()) {
      return this.transport.beat + (this.transport.playing && this.transport.bpm > 0
        ? Math.min(0.25, Math.max(0, now - this.transportAt) / 1000) * this.transport.bpm / 60 : 0);
    }

    beatsPerBar() { return Math.max(1, this.transport.tsNum) * 4 / Math.max(1, this.transport.tsDen); }

    audio(data) {
      this.lastAudio = performance.now(); this.setTransport(data);
      this.rawL.fill(0); this.rawR.fill(0);
      this.rawL.set(data.left.subarray(0, 1024)); this.rawR.set(data.right.subarray(0, 1024));
    }

    flash(now) {
      this.flashes = this.flashes.filter(time => now - time < 1000);
      if (this.flashes.length >= 3) return;
      this.flashes.push(now); this.flashAt = now;
    }

    message(message) {
      if (!message || typeof message !== 'object') return;
      const now = performance.now();
      if (message.type === 'ctl') {
        if (message.k === 'xfade') {
          this.targetMix = clamp(message.v, 0, 1, this.targetMix); this.transition = null;
        } else if (typeof message.k === 'string' && message.k.startsWith('fx.')) {
          const key = message.k.slice(3), range = ranges[key];
          if (range) this.target[key] = clamp(message.v, range[0], range[1], this.target[key]);
        } else if (typeof message.k === 'string' && message.k.startsWith('m.')) {
          const key = message.k.slice(2);
          if (moments.includes(key)) this.moment(key, message.v === 1, now);
        } else if (typeof message.k === 'string' && message.k.startsWith('img.')) {
          const [, slot, key] = message.k.split('.'), layer = this.state.img[Number(slot)];
          if (!layer) return;
          if (key === 'on') this.imgHeld[Number(slot)] = message.v === 1;
          else if (key === 'shot') {
            if (message.v === 1) this.shot(Number(slot), message.r, now);
            this.imgHeld[Number(slot)] = message.v === 1;
          }
          else if (imgRanges[key]) layer[key] = clamp(message.v, imgRanges[key][0], imgRanges[key][1], layer[key]);
        } else if (typeof message.k === 'string' && message.k.startsWith('tp.')) {
          const point = this.touch[Number(message.k.slice(3))];
          if (!point) return;
          point.on = Array.isArray(message.v);
          if (point.on) { point.x = clamp(message.v[0], -1, 1, 0); point.y = clamp(message.v[1], -1, 1, 0); }
        }
      } else if (message.type === 'pic') {
        // The pictures page: a layout, a look, a fresh composition or all pictures off.
        if (message.op === 'layout' && this.picLayout(message.id)) { this.syncImages(); this.sendState(); }
        else if (message.op === 'look' && this.picLook(message.id, false)) this.sendState();
        else if (message.op === 'next' && this.picCompose(now)) this.picBar = this.picBarAt(now);
        else if (message.op === 'clear') { this.state.img.forEach(layer => { layer.on = false; }); this.sendState(); }
      } else if (message.type === 'djay') {
        this.djay(message);
      } else if (message.type === 'djay_cue') {
        if (this.camAuto) { this.camAuto.force = true; this.camAuto.invPulse = 1; }
        if (this.state.cuePreset && !this.state.locked) this.execute({ k: this.state.random ? 'random' : 'next' }, now);
      } else if (message.type === 'overlay') {
        if (message.show === true && this.currentTrack && this.currentTrack.title) this.tagTrack(this.currentTrack.artist, this.currentTrack.title, now);
        else if (message.show === false && this.tags) { this.trackWipeAt = 0; this.tags.trigger('wipe', now); this.socket.send({ type: 'tags', n: 0 }); }
      } else if (message.type === 'reset_track_tags') {
        if (this.taggedTracks) this.taggedTracks.clear();
      } else if (message.type === 'lyrics' && Array.isArray(message.lines)) {
        this.liveSong().lyrics = message.lines.filter(line => line && Number.isFinite(line.t)); this.sprayed = null; this.lyricShown = null;
      } else if (message.type === 'cam') {
        // A camera that has just started is asked for its picture right away.
        if (message.on === true) this.camAsked = -Infinity;
        if (this.cam) this.cam.message(message).catch(() => {});
      } else if (message.type === 'tag') {
        this.trackWipeAt = 0;
        const writeMs = !message.live && this.transport.playing && this.transport.bpm > 0 ? Math.round(120000 / this.transport.bpm) : undefined;
        if (this.tags && this.tags.add(message.strokes, now, { ...message, writeMs: message.writeMs || writeMs })) this.socket.send({ type: 'tags', n: this.tags.count() });
      } else if (message.type === 'trig' && ['swap', 'load', 'scene', 'next', 'prev', 'random', 'title', 'show', 'img', 'tag', 'respawn', 'iframe'].includes(message.k)) {
        const quant = message.q || this.state.quant;
        const key = message.k === 'img' ? 'img' + message.i : message.k === 'tag' ? 'tag' + (message.fx || 'send') : message.k;
        if (quant === 'off' || !this.transport.playing || this.transport.bpm <= 0) {
          this.pending.delete(key); this.execute(message, now);
        } else {
          this.pending.set(key, {
            message, beat: nextBoundary(this.beatNow(now), quant, this.transport.tsNum, this.transport.tsDen)
          });
        }
      }
    }

    moment(key, pressed, now) {
      if (pressed && !this.held[key]) {
        if (key === 'flash') this.flash(now);
        if (key === 'kick') this.kickAt = now;
        if (key === 'strobe') this.strobeStep = Math.floor(this.beatNow(now) * 2);
      }
      this.held[key] = pressed;
    }

    // ---- Picture director ----
    // Slots the director may use: everything except the camera slot.
    picSlots() { return this.state.img.map((layer, i) => i).filter(i => this.images[i] !== CAM); }
    picAspect(i) { const image = this.stills[i]; return image && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1.5; }

    // Puts the first slots on the stage in a layout; slots beyond it go off. Camera slots stay as they are.
    picLayout(id, asked = 5, rng = Math.random) {
      if (!PIC_LAYOUTS.includes(id)) return false;
      const slots = this.picSlots(), cells = picLayout(id, asked, slots.map(i => this.picAspect(i)), rng);
      slots.forEach((slot, k) => {
        const layer = this.state.img[slot];
        if (k < cells.length) Object.assign(layer, cells[k], { on: true }); else layer.on = false;
      });
      return slots.slice(0, cells.length);
    }

    // Gives the slots that are on one look; `parallax` adds depth movement on top of looks that have none.
    picLook(id, parallax = false, rng = Math.random) {
      if (!PIC_LOOKS.includes(id)) return false;
      this.picSlots().filter(i => this.state.img[i].on).forEach((slot, k) => {
        const look = picLook(id, k, rng);
        if (parallax && !look.par) Object.assign(look, { par: 0.7, parMode: Math.floor(rng() * 4) });
        Object.assign(this.state.img[slot], look);
      });
      return true;
    }

    // One new composition: pictures from the pool, a layout that fits their number, a look, a flourish on the bar.
    picCompose(now, rng = Math.random) {
      const pa = this.state.picAuto, slots = this.picSlots();
      const pool = this.pictures.filter(name => !pa.pool.length || pa.pool.includes(name));
      if (!pool.length || !slots.length) return false;
      const n = Math.min(pa.count, pool.length, slots.length);
      let layouts = picFits(n).filter(id => !pa.layouts.length || pa.layouts.includes(id));
      if (!layouts.length) layouts = picFits(n);
      const others = layouts.filter(id => id !== this.picLast); if (others.length) layouts = others;
      // Shuffle deals a card deck so every picture comes up once before any repeats; otherwise the list runs in order.
      const chosen = [];
      if (pa.shuffle) {
        for (let guard = 0; chosen.length < n && guard < 4 * pool.length + 8; guard++) {
          if (!this.picDeck || !this.picDeck.length) this.picDeck = pool.map(name => [rng(), name]).sort((x, y) => x[0] - y[0]).map(item => item[1]);
          const name = this.picDeck.pop();
          if (pool.includes(name) && !chosen.includes(name)) chosen.push(name);
        }
      } else {
        const start = this.picIndex || 0;
        for (let k = 0; k < n; k++) chosen.push(pool[(start + k) % pool.length]);
        this.picIndex = (start + n) % pool.length;
      }
      const id = pick(layouts, rng); this.picLast = id;
      const used = this.picLayout(id, n, rng) || [];
      used.forEach((slot, k) => { if (chosen[k]) this.state.img[slot].src = chosen[k]; });
      if (pa.looks) {
        const moods = PIC_LOOKS.filter(look => !pa.moods.length || pa.moods.includes(look));
        this.picLook(pick(moods.length ? moods : PIC_LOOKS, rng), pa.parallax, rng);
      } else this.picLook('clean', pa.parallax, rng);
      this.syncImages();
      if (pa.flourish && used.length) this.shot(pick(used, rng), pick(['zoom', 'zoom', 'spin', 'flash'], rng), now);
      this.sendState();
      return true;
    }

    picBarAt(now, beat = this.beatNow(now)) {
      const playing = this.transport.playing && this.transport.bpm > 0;
      return Math.floor((playing ? beat : now / 1000 * 1.5) / this.beatsPerBar());
    }

    // Own bar clock (host beat, else 90 BPM like Auto): a composition on the first bar and every `bars` bars after.
    picAutoTick(now, beat) {
      const pa = this.state.picAuto;
      if (!pa || !pa.on) { this.picBar = null; return; }
      const bar = this.picBarAt(now, beat);
      if (bar === this.picBar) return;
      const first = this.picBar === null || this.picBar === undefined; this.picBar = bar;
      if (first || bar % pa.bars === 0) this.picCompose(now);
    }

    // Shows an image layer for one short routine, whether it is switched on or not.
    shot(slot, routine, now) {
      const current = this.layerNow[slot];
      if (!current || current.shot) return;
      routine = ['zoom', 'spin', 'flash'].includes(routine) ? routine : 'zoom';
      current.shot = { routine, start: now, duration: { zoom: 350, spin: 600, flash: 500 }[routine] };
      current.gain = 1;
      if (routine === 'flash') this.flash(now);
    }

    swap(now, destination = this.mix < 0.5 ? 1 : 0) {
      this.state.xfade = this.targetMix = destination;
      this.transition = this.state.blend > 0 ? {
        from: this.mix, to: destination, start: now, duration: this.state.blend * 1000
      } : null;
      if (!this.transition) this.mix = destination;
    }

    // Presets the automatic and next/prev/random changes may pick from.
    pool() {
      const kind = this.state.pool;
      const list = kind === 'viz' ? this.vizNames
        : kind === 'milk' ? this.names.filter(name => !this.vizNames.includes(name))
        : kind === 'favs' ? this.state.favs.filter(name => this.names.includes(name)) : this.names;
      return list.length ? list : this.names;
    }

    choose(kind) {
      const names = this.pool(), visible = this.decks[this.mix < 0.5 ? 0 : 1].name;
      const index = names.indexOf(visible);
      if (kind === 'random' && names.length > 1) {
        const light = names.filter(name => name !== visible && !(HEAVY.test(name) && this.state.pool !== 'favs'));
        const others = light.length ? light : names.filter(name => name !== visible);
        return others[Math.floor(Math.random() * others.length)];
      }
      return names[(index + (kind === 'prev' ? names.length - 1 : 1) + names.length) % names.length];
    }

    // Loads the preset on the hidden deck and blends over to it.
    show(name, now) {
      if (!this.fx) {
        this.load(0, name);
        this.state.xfade = this.targetMix = this.mix = 0; this.transition = null;
        return;
      }
      const hidden = this.mix < 0.5 ? 1 : 0;
      if (this.load(hidden, name, 0)) this.swap(now, hidden);
    }

    execute(message, now) {
      switch (message.k) {
        case 'swap': this.swap(now); break;
        case 'load':
          if (!['A', 'B'].includes(message.deck) || !this.names.includes(message.preset)) return;
          this.load(message.deck === 'B' ? 1 : 0, message.preset); break;
        case 'scene': {
          const scene = Number.isInteger(message.i) && this.state.scenes[message.i];
          if (!scene) return;
          const previousMix = this.mix;
          const pinned = this.state.img.map(l => l.pin ? { ...l } : null);
          const next = { ...this.state, ...scene, type: 'state', v: 2 };
          if (Array.isArray(next.img)) next.img = next.img.map((l, idx) => pinned[idx] || l);
          this.applyState(next);
          this.mix = previousMix; this.swap(now, this.state.xfade); break;
        }
        case 'next': case 'prev': case 'random': this.show(this.choose(message.k), now); break;
        case 'show':
          if (!this.names.includes(message.preset)) return;
          this.show(message.preset, now); break;
        case 'img': {
          const layer = this.state.img[message.i];
          if (!Number.isInteger(message.i) || !layer) return;
          layer.on = typeof message.on === 'boolean' ? message.on : !layer.on;
          this.sendState(); this.socket.send({ type: 'pending', k: 'img' + message.i, beats: 0 });
          return;
        }
        case 'tag':
          if (!this.tags) return;
          if (Array.isArray(message.strokes)) {
            const writeMs = this.transport.playing && this.transport.bpm > 0 ? Math.round(120000 / this.transport.bpm) : undefined;
            if (this.tags.add(message.strokes, now, { ...message, writeMs: message.writeMs || writeMs })) this.socket.send({ type: 'tags', n: this.tags.count() });
            this.socket.send({ type: 'pending', k: 'tag' + (message.fx || 'send'), beats: 0 });
            return;
          }
          if (!this.tags.trigger(message.fx, now)) return;
          this.socket.send({ type: 'pending', k: 'tag' + message.fx, beats: 0 });
          // A wipe empties the wall once its fade has run.
          if (message.fx === 'wipe') this.socket.send({ type: 'tags', n: 0 });
          return;
        case 'iframe':
          // The camera picture jumps back to the live frame, all at once.
          if (this.camfx) this.camfx.refresh();
          this.socket.send({ type: 'pending', k: 'iframe', beats: 0 }); return;
        case 'respawn':
          this.flightEpoch++; this.socket.send({ type: 'pending', k: 'respawn', beats: 0 }); return;
        case 'title':
          if (typeof message.text !== 'string') return;
          for (const deck of this.decks) deck.visualizer.launchSongTitleAnim(message.text); break;
      }
      this.lastSwitch = now; this.lastAutoBar = Math.floor(this.beatNow(now) / this.beatsPerBar());
      this.sendState(); this.socket.send({ type: 'pending', k: message.k, beats: 0 });
    }

    actions(now, beat) {
      for (const [key, action] of this.pending) {
        if (!this.transport.playing || this.transport.bpm <= 0 || beat >= action.beat) {
          this.pending.delete(key); this.execute(action.message, now);
        } else if (now - this.lastPending >= 200) {
          this.socket.send({ type: 'pending', k: key, beats: Math.max(0, action.beat - beat) });
        }
      }
      if (now - this.lastPending >= 200) this.lastPending = now;
      // Auto mode changes presets itself.
      if (!this.state.autoBars || this.state.locked || this.transition || this.auto) return;
      const bar = Math.floor(beat / this.beatsPerBar());
      if (this.transport.playing && this.transport.bpm > 0) {
        if (this.lastAutoBar !== null && bar !== this.lastAutoBar && bar % this.state.autoBars === 0) {
          this.execute({ k: this.state.random ? 'random' : 'next' }, now);
        }
        this.lastAutoBar = bar;
      } else if (now - this.lastSwitch >= this.state.autoBars * this.beatsPerBar() * 60000 / (this.transport.bpm || 120)) {
        this.execute({ k: this.state.random ? 'random' : 'next' }, now);
      }
    }

    effects(dt, beat) {
      const amount = 1 - Math.exp(-dt / 0.06);
      for (const key of Object.keys(ranges)) {
        this.current[key] += (this.target[key] - this.current[key]) * amount;
        const period = periods[this.state.sync[key]];
        const envelope = period && this.transport.playing && this.transport.bpm > 0
          ? 1 - ((beat % period + period) % period) / period : 1;
        this.frameFX[key] = ranges[key][2] + (this.current[key] - ranges[key][2]) * envelope;
      }
      // Momentary overrides while held.
      const fx = this.frameFX, held = this.held;
      if (held.zoom) fx.zoom = 1;
      if (held.spin) fx.rot = 1;
      if (held.rgb) fx.rgb = 1;
      if (held.trails) fx.trails = 0.9;
      if (held.hue) fx.hue = (fx.hue + performance.now() * 0.36) % 360;
      if (held.mono) fx.sat = 0;
      if (held.shake) { fx.dx = Math.random() * 2 - 1; fx.dy = Math.random() * 2 - 1; }
      if (held.turbo) fx.speed = 3;
      if (held.glitch) fx.rgb = Math.max(fx.rgb, 0.5);
    }

    // View offset for a layer's depth parallax: the virtual camera circles, sways, nods or swings with the bar.
    parallax(layer, i, time, beat, beatHit) {
      if (!(layer.par > 0)) return { par: 0 };
      const t = time / 1000, a = 1 + 0.5 * beatHit;
      const [x, y] = [[Math.cos(t * 0.6), 0.6 * Math.sin(t * 0.6)], [Math.sin(t * 0.5), 0.2 * Math.sin(t * 0.9)],
        [0.25 * Math.sin(t * 0.4), Math.sin(t * 0.7)], [Math.sin(beat * Math.PI / 2), 0.5 * beatHit]][layer.parMode] || [0, 0];
      return { par: layer.par, parX: x * a, parY: y * a, cam: layer.src === CAM };
    }

    // A still picture with parallax gets its depth once from the camera's depth model, packed into the
    // alpha channel of its texture (the layer shader reads it from there). No model: it stays flat.
    pictureDepth() {
      if (!this.depth || this.depthBusy || !this.fx) return;
      const i = this.images.findIndex((src, k) => src && src !== CAM && this.stills[k] && this.state.img[k].par > 0 && this.depthDone[k] !== src);
      if (i < 0) return;
      const src = this.images[i], image = this.stills[i];
      this.depthBusy = true;
      this.depth.once(image).then(map => {
        if (this.images[i] !== src) return;
        const size = root.VJDepth.SIZE, w = Math.min(1280, image.naturalWidth), h = Math.max(1, Math.round(w * image.naturalHeight / image.naturalWidth));
        const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0, w, h);
        const data = context.getImageData(0, 0, w, h), px = data.data;
        for (let y = 0; y < h; y++) {
          const fy = Math.min(size - 1.001, Math.max(0, (y + 0.5) / h * size - 0.5)), y0 = Math.floor(fy), ty = fy - y0;
          for (let x = 0; x < w; x++) {
            const fx = Math.min(size - 1.001, Math.max(0, (x + 0.5) / w * size - 0.5)), x0 = Math.floor(fx), tx = fx - x0, k = y0 * size + x0;
            px[(y * w + x) * 4 + 3] = (map[k] * (1 - tx) + map[k + 1] * tx) * (1 - ty) + (map[k + size] * (1 - tx) + map[k + size + 1] * tx) * ty;
          }
        }
        this.fx.setImage(i, data);
      }).catch(() => {}).finally(() => { this.depthDone[i] = src; this.depthBusy = false; });
    }

    // Smoothed image layers for this frame, in the units PostFX expects.
    layers(dt, time = performance.now(), beatPulse = 0, beat = 0) {
      if (this.stills) this.pictureDepth();
      const amount = 1 - Math.exp(-dt / 0.06), fade = 1 - Math.exp(-dt / 0.12);
      const bass = this.spectrum ? this.spectrum.bass : 0;
      const kick = this.spectrum && this.spectrum.bands ? this.spectrum.bands.kick[2] : 0;
      const beatHit = Math.max(bass, kick * 0.9, beatPulse * 0.75);
      const dj = this.djayState;
      const djPart = dj ? djayParts[String(dj.segment || '').toLowerCase().replace(/[^a-z]/g, '')] || 'verse' : '';
      const djDrums = dj && dj.stems && Number.isFinite(dj.stems.drums) ? dj.stems.drums : 1;
      const djVocals = dj && dj.stems && Number.isFinite(dj.stems.vocals) ? dj.stems.vocals : 1;
      const djCalm = !!(dj && dj.playing && djDrums < 0.1);
      // Automatic beat & OSC camera director: cycles fullscreen tiles, rotation, mirror, flips and invert on bars/cues/segments.
      if (!this.camAuto) this.camAuto = { phrase: -1, part: '', tile: 2, mirror: 0, spin: 0.22, flipX: false, flipY: false, hue: 0, invPulse: 0, wob: 0, force: false };
      const ca = this.camAuto;
      const phrase = this.transport.playing && this.transport.bpm > 0 ? Math.floor(beat / 8) : Math.floor(time / 4000);
      if (ca.force || phrase !== ca.phrase || (djPart && djPart !== ca.part)) {
        ca.force = false; ca.phrase = phrase; ca.part = djPart;
        const hot = djPart === 'chorus';
        const r = Math.random;
        ca.tile = djCalm ? 2 : pick(hot ? [2, 3, 4] : [2, 2, 3], r);
        ca.mirror = djCalm ? pick([0, 1], r) : pick(hot ? [1, 2, 3, 3] : [0, 1, 2, 3], r);
        ca.spin = djCalm ? pick([-0.08, 0, 0.08], r) : pick(hot ? [-0.45, -0.28, 0.28, 0.45] : [-0.2, -0.12, 0.12, 0.2], r);
        ca.flipX = r() < 0.45;
        ca.flipY = hot && r() < 0.35;
        ca.hue = r() < 0.5 ? pick([0, 45, 120, 190, 270, 320], r) : 0;
        ca.wob = hot ? between(0.1, 0.35, r) : between(0, 0.15, r);
        if (hot) ca.invPulse = 1;
      }
      if (kick > 0.72 && !djCalm) ca.invPulse = Math.max(ca.invPulse, djPart === 'chorus' ? 1 : 0.65);
      ca.invPulse *= Math.exp(-dt / 0.14);
      return this.state.img.map((layer, i) => {
        const now = this.layerNow[i], shot = now.shot;
        const progress = shot ? Math.max(0, Math.min(1, (time - shot.start) / shot.duration)) : 1;
        const active = shot && progress < 1;
        const shown = layer.on || layer.pin || this.imgHeld[i] || active ? 1 : 0;
        let scale = 1, rotation = 0, opacity = 1;
        if (active) {
          if (shot.routine === 'zoom') scale = 1 + 0.9 * (1 - progress) ** 3;
          if (shot.routine === 'spin') { scale = progress; rotation = 4 * Math.PI * progress; }
          if (shot.routine === 'flash') opacity = 0.25 + 0.75 * (0.5 + 0.5 * Math.cos(progress * 6 * Math.PI));
        } else now.shot = null;
        for (const key of ['x', 'y', 's', 'r', 'o', 'hue', 'wob', 'sx', 'sy']) now[key] += (layer[key] - now[key]) * amount;
        now.gain += (shown - now.gain) * fade;
        if (!shown && now.gain < 0.004) now.gain = 0;
        const cfg = this.state.autoCfg || autoCfgDefault();
        const autoCam = layer.oscReact && layer.src === CAM;
        const effSpin = layer.spin || (autoCam && cfg.camSpin ? ca.spin : 0);
        // spin 1 = half a turn per second; without spin the extra angle unwinds.
        now.angle = effSpin ? now.angle + effSpin * dt * Math.PI : now.angle % (2 * Math.PI) * (1 - amount);
        let oscScale = 1, oscAlpha = 1, oscWob = 0;
        if (autoCam) {
          if (djPart === 'chorus') { oscScale = 1.15; oscWob = ca.wob * beatHit; }
          else oscWob = ca.wob * 0.5 * beatHit;
          if (djCalm) oscAlpha = Math.min(1, 0.4 + 0.4 * djVocals);
        }
        const effPulse = layer.pulse > 0 ? layer.pulse : (autoCam ? 0.45 : 0);
        const effStretch = layer.stretchReact > 0 ? layer.stretchReact : (autoCam ? 0.35 : 0);
        const reactAlpha = layer.alphaReact > 0 ? (1 - layer.alphaReact * 0.85) + layer.alphaReact * 0.85 * Math.min(1, beatHit * 1.5) : 1;
        const dynSx = now.sx * (1 + effStretch * 0.65 * (kick - bass * 0.35));
        const dynSy = now.sy * (1 + effStretch * 0.65 * (bass * 0.5 - kick * 0.35));
        const effTile = layer.tile > 1 ? layer.tile : (autoCam && cfg.camTile ? ca.tile : 1);
        const effMirror = layer.mirror > 0 ? layer.mirror : (autoCam ? ca.mirror : 0);
        const effFlipX = layer.flipX || (autoCam && ca.flipX);
        const effFlipY = layer.flipY || (autoCam && ca.flipY);
        const effInvert = layer.invert ? 1 : (autoCam && cfg.camInvert ? ca.invPulse : 0);
        const effHue = (now.hue + (autoCam ? ca.hue : 0)) % 360;
        return {
          x: now.x, y: now.y, s: now.s * (1 + effPulse * 1.15 * beatHit) * oscScale * scale, r: now.r + now.angle + rotation,
          sx: dynSx, sy: dynSy, flipX: effFlipX, flipY: effFlipY, mirror: effMirror, invert: effInvert,
          o: now.o * now.gain * opacity * reactAlpha * oscAlpha, m: layer.m, top: layer.top, tile: effTile,
          hue: effHue, wob: Math.min(1, now.wob + oscWob),
          depth: layer.src === CAM ? layer.depth : 0,
          ...this.parallax(layer, i, time, beat, beatHit)
        };
      });
    }

    processAudio(now) {
      const fx = this.frameFX, rate = Math.max(1, this.transport.sampleRate);
      const bassAlpha = 1 - Math.exp(-2 * Math.PI * 200 / rate);
      const midAlpha = 1 - Math.exp(-2 * Math.PI * 2500 / rate);
      const kickTime = (now - this.kickAt) / 1000;
      const kick = kickTime >= 0 && kickTime < 0.18 ? 0.85 * Math.exp(-kickTime * 25) : 0;
      const fresh = now - this.lastAudio < 250;
      const dt = Math.max(0, (now - this.audioFrameAt) / 1000); this.audioFrameAt = now;
      const bands = { drums: 0, bass: 0, melody: 0 };
      if (this.bands.hats !== undefined || (this.state.stems && typeof this.state.stems.hats === 'boolean')) bands.hats = 0;
      this.mono.fill(0);
      for (const [raw, processed, state] of [[this.rawL, this.levels.timeByteArrayL, this.stemState[0]], [this.rawR, this.levels.timeByteArrayR, this.stemState[1]]]) {
        const split = fresh && root.ShaderViz ? root.ShaderViz.splitStems(raw, this.state.stems, rate, state) : null;
        for (const key of Object.keys(bands)) bands[key] = Math.max(bands[key], split ? (split[key] || 0) : 0);
        const selected = split ? split.wave : raw;
        let bass = 0, lowMid = 0;
        for (let i = 0; i < 1024; i++) {
          const sample = fresh ? selected[i] : 0;
          bass += bassAlpha * (sample - bass); lowMid += midAlpha * (sample - lowMid);
          const impulse = kick ? kick * Math.sin(2 * Math.PI * 65 * (kickTime + i / rate)) : 0;
          const value = fx.gain * (bass * fx.bass + (lowMid - bass) * fx.mid + (sample - lowMid) * fx.treb + impulse * fx.bass);
          processed[i] = Math.round(Math.max(0, Math.min(255, 128 + value * 127)));
          this.mono[i] += Math.max(-1, Math.min(1, value)) / 2;
        }
      }
      for (let i = 0; i < 1024; i++) this.levels.timeByteArray[i] = (this.levels.timeByteArrayL[i] + this.levels.timeByteArrayR[i]) >> 1;
      for (const key of Object.keys(bands)) {
        if (this.bands[key] === undefined) this.bands[key] = 0;
        const amount = 1 - Math.exp(-dt / (bands[key] > this.bands[key] ? 0.02 : 0.3));
        this.bands[key] += (bands[key] - this.bands[key]) * amount;
      }
      if (now - this.lastBands >= 100) {
        const spec = this.spectrum;
        const msg = { type: 'bands', ...this.bands };
        // Hits last a few frames only, so they are kept until the next message.
        if (this.hit) { msg.kickHit = this.hit.kick; msg.hatsHit = this.hit.hats; this.hit.kick = this.hit.hats = 0; }
        if (spec && spec.notes) {
          msg.bassNote = spec.notes.bass || '';
          msg.leadNote = spec.notes.lead || '';
        }
        this.socket.send(msg);
        this.lastBands = now;
      }
      return this.levels;
    }

    thumbnail(deck, visible, now) {
      if (!visible) { deck.visibleSince = null; return; }
      if (deck.visibleSince === null) deck.visibleSince = now;
      if (this.thumbs.has(deck.name) || now - deck.visibleSince < 3000) return;
      if (!this.thumbCanvas) { this.thumbCanvas = document.createElement('canvas'); this.thumbCanvas.width = 96; this.thumbCanvas.height = 54; }
      try {
        this.thumbCanvas.getContext('2d').drawImage(deck.type ? deck.viz.canvas : deck.canvas, 0, 0, 96, 54);
        let data = this.thumbCanvas.toDataURL('image/jpeg', 0.5);
        if (data.length >= 6144) data = this.thumbCanvas.toDataURL('image/jpeg', 0.3);
        if (data.length < 6144 && this.socket.send({ type: 'thumb', preset: deck.name, data })) this.thumbs.add(deck.name);
        else deck.visibleSince = now;
      } catch (_) { deck.visibleSince = now; }
    }

    tick(now) {
      const dt = Math.max(0.001, Math.min(0.1, (now - this.lastFrame) / 1000)); this.lastFrame = now;
      this.adapt(dt * 1000, now);
      if (this.statsBox) this.stats(dt, now);
      const beat = this.beatNow(now); this.actions(now, beat); this.autoplay(now, beat, dt); this.picAutoTick(now, beat); this.effects(dt, beat); this.showLyrics(now); this.sprayLyrics(now);
      if (this.transition) {
        const progress = Math.max(0, Math.min(1, (now - this.transition.start) / this.transition.duration));
        this.mix = this.transition.from + (this.transition.to - this.transition.from) * progress;
        if (progress === 1) this.transition = null;
      } else this.mix += (this.targetMix - this.mix) * (1 - Math.exp(-dt / 0.06));
      if (Math.abs(this.mix - this.targetMix) < 0.0001) this.mix = this.targetMix;
      if (this.held.strobe && this.transport.playing && this.transport.bpm > 0) {
        const step = Math.floor(beat * 2);
        if (step !== this.strobeStep) { this.flash(now); this.strobeStep = step; }
      }
      const options = { audioLevels: this.processAudio(now), elapsedTime: Math.max(0.000001, dt * (this.held.freeze ? 0 : this.frameFX.speed)) };
      if (root.ShaderViz) {
        // The analysis gets the full resolution; butterchurn keeps its bytes.
        this.spectrum = root.ShaderViz.analyze(this.mono, dt, this.transport.sampleRate);
        if (this.spectrum.hits.kick) this.hit.kick = 1;
        if (this.spectrum.hits.hats) this.hit.hats = 1;
      }
      const draw = deck => {
        if (!deck.type) { deck.visualizer.render(options); return deck.canvas; }
        deck.viz.render(deck.type, this.spectrum, this.frameFX, options.elapsedTime, this.state.stems, {
          flight: this.state.flight, epoch: this.flightEpoch,
          // With Auto the song part sets the pace: calm in breaks, faster in the chorus.
          flightSpeed: this.state.flightSpeed * (this.auto && this.song ? partEnergy[this.songPart(this.songTime())] || 1 : 1)
        });
        return deck.viz.canvas;
      };
      const sourceA = draw(this.decks[0]);
      const renderB = !!this.fx && (this.mix > 0 || !!this.transition);
      const sourceB = renderB ? draw(this.decks[1]) : null;
      for (const point of this.touch) point.a += ((point.on ? 1 : 0) - point.a) * (1 - Math.exp(-dt / (point.on ? 0.05 : 0.4)));
      // Pulse follows the beat while the host plays, otherwise the bass level.
      const pulse = this.transport.playing && this.transport.bpm > 0 ? (1 - (beat % 1 + 1) % 1) ** 2 : this.spectrum ? this.spectrum.bass : 0;
      // Tag movement runs on host beats while playing and at 120 BPM otherwise.
      const clock = this.transport.playing && this.transport.bpm > 0 ? beat : now / 500;
      if (this.trackWipeAt && now >= this.trackWipeAt) {
        this.trackWipeAt = 0;
        if (this.tags) { this.tags.trigger('wipe', now); this.socket.send({ type: 'tags', n: 0 }); }
      }
      const tagCanvas = this.tags && this.tags.render(now, this.state.tag, pulse, clock) ? this.tags.canvas : null;
      const tagBlend = this.state.tag.melt ? 3 : this.state.tag.diff ? 2 : this.state.tag.add ? 1 : 0;
      this.camera(now);
      // Stutter shows the last frame again and lets a new one through on every sixteenth.
      const sixteenth = Math.floor(clock * 4), hold = !!this.held.stutter && sixteenth === this.stutterStep;
      this.stutterStep = this.held.stutter ? sixteenth : null;
      if (this.fx) {
        this.fx.render(sourceA, sourceB, {
          ...this.frameFX, mix: this.mix, tag: tagCanvas, tagBlend, layers: this.layers(dt, now, pulse, beat), touch: this.touch, time: now / 1000 % 3600, kaleido: this.held.kaleido ? 6 : Math.round(this.frameFX.kaleido),
          mirror: this.held.mirror ? 3 : Math.round(this.frameFX.mirror),
          invert: this.held.invert ? 1 : 0, black: this.held.black ? 1 : 0,
          // The tear pattern changes on every half beat.
          glitch: this.held.glitch ? 1 + (Math.floor(clock * 2) % 64 + 64) % 64 : 0,
          edges: this.held.edges ? 1 : 0, tunnel: this.held.tunnel ? 1 : 0, hold: hold ? 1 : 0,
          // Coarse blocks on the beat that get finer until the next one; a twist that breathes;
          // one ring per beat running from the centre to the edge.
          pixel: this.held.pixel ? 12 + 44 * (1 - pulse) : 0, vortex: this.held.vortex ? 2.6 + 1.6 * Math.sin(now / 650) : 0,
          shock: this.held.shock ? Math.max(0.001, (clock % 1 + 1) % 1) : 0, thermal: this.held.thermal ? 1 : 0,
          flash: Math.max(0, 1 - (now - this.flashAt) / 150)
        });
      }
      this.thumbnail(this.decks[0], !this.fx || this.mix < 0.99, now);
      this.thumbnail(this.decks[1], renderB && this.mix > 0.01, now);
    }

    destroy() {
      root.cancelAnimationFrame(this.animation); clearTimeout(this.initialStateTimer);
      root.removeEventListener('resize', this.onResize); this.socket.destroy();
      if (this.cam) this.cam.drop();
      if (this.camLocal) for (const track of this.camLocal.getTracks()) track.stop();
      this.camVideo.remove();
      if (this.fx) this.fx.destroy();
      for (const deck of this.decks) if (deck.viz) deck.viz.destroy();
    }
  }

  function start() {
    const canvas = document.getElementById('visualizer-canvas');
    const status = document.getElementById('status-badge'), error = document.getElementById('error-overlay');
    let engine;
    try { engine = new Engine(canvas, status, error); }
    catch (failure) { error.style.display = 'flex'; error.querySelector('p').textContent = failure.message; return null; }
    function fullscreen() {
      const doc = document;
      const promise = doc.fullscreenElement || doc.webkitFullscreenElement
        ? (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen && doc.webkitExitFullscreen())
        : (doc.documentElement.requestFullscreen ? doc.documentElement.requestFullscreen()
          : doc.documentElement.webkitRequestFullscreen && doc.documentElement.webkitRequestFullscreen());
      if (promise && promise.catch) promise.catch(() => {});
    }
    canvas.parentNode.addEventListener('click', fullscreen);
    root.addEventListener('keydown', event => { if (event.key.toLowerCase() === 'f') { event.preventDefault(); fullscreen(); } });
    let cursorTimer;
    function pointer() {
      document.body.style.cursor = 'default'; clearTimeout(cursorTimer);
      cursorTimer = setTimeout(() => { document.body.style.cursor = 'none'; }, 2500);
    }
    root.addEventListener('pointermove', pointer); root.addEventListener('pointerdown', pointer); pointer();
    return engine;
  }
  root.VJEngine = { start, Engine, normalize, nextBoundary, autoPlan, autoLook, songPlan, at, buildLook, picLayout, picLook, picFits, PIC_LAYOUTS, PIC_LOOKS };
})(window);
