// Checks the browser-side logic that needs no browser: spectrum analysis and state clamping.
const assert = require('assert');
const path = require('path');
const web = path.join(__dirname, '..', 'web');

const viz = require(path.join(web, 'viz.js'));
// 3 kHz sine at 48 kHz: the peak must land at 3 kHz on the 30 Hz..16 kHz log axis.
const wave = Uint8Array.from({ length: 1024 }, (_, i) => 128 + 100 * Math.sin(2 * Math.PI * 3000 * i / 48000));
const levels = viz.analyze(wave, 0.016, 48000);
const peak = levels.tex.subarray(0, 512).indexOf(Math.max(...levels.tex.subarray(0, 512)));
const expected = 511 * Math.log(3000 / 30) / Math.log(16000 / 30);
assert(Math.abs(peak - expected) < 8, `peak at ${peak}, expected ${expected}`);
assert(levels.mid + levels.treb > levels.bass * 5 && levels.tex[512] === wave[0]);
assert(viz.names.length === 10 && viz.names.every(name => name.startsWith('◆ ')));

// Clubber-style 4D vectors (energy, envelope, trigger, pitch) & musical note detection
const resA2 = viz.analyze(Uint8Array.from({ length: 1024 }, (_, i) => Math.round(128 + 100 * Math.sin(2 * Math.PI * 110 * i / 48000))), 0.016, 48000);
assert(resA2.bands && resA2.bands.bass && resA2.bands.bass.length === 4);
assert.strictEqual(resA2.notes.bass, 'A2');
for (const k of ['kick', 'bass', 'lead', 'hats']) {
  assert(resA2.bands[k].every(v => v >= 0 && v <= 1));
}
const resA4 = viz.analyze(Uint8Array.from({ length: 1024 }, (_, i) => Math.round(128 + 100 * Math.sin(2 * Math.PI * 440 * i / 48000))), 0.016, 48000);
assert.strictEqual(resA4.notes.lead, 'A4');
// Three seconds at 120 BPM over a noise floor: kicks on the beat, hats in between. Each band fires only
// for its own instrument, and the hats energy reaches its auto-gain range. At -24 dB (on a fresh
// module, as after loading the page) the hits stay the same: hit detection does not depend on volume.
for (const [gain, analyze] of [[1, viz.analyze], [0.063, (delete require.cache[require.resolve(path.join(web, 'viz.js'))], require(path.join(web, 'viz.js'))).analyze]]) {
  let seed = 1; const noise = () => ((seed = seed * 1664525 + 1013904223 >>> 0) / 2 ** 32) * 2 - 1;
  const song = Float32Array.from({ length: 144000 }, (_, i) => {
    const t = i / 48000, beat = t % 0.5, off = (t + 0.25) % 0.5;
    return 0.6 * Math.sin(2 * Math.PI * 55 * beat) * Math.exp(-beat * 18) + 0.25 * noise() * Math.exp(-off * 60) + 0.05 * noise();
  });
  const onsets = { kick: [], hats: [] }, was = {}; let top = 0;
  for (let frame = 2; frame < 180; frame++) {
    const end = frame * 800, res = analyze(Float32Array.from({ length: 1024 }, (_, i) => gain * song[end - 1024 + i]), 1 / 60, 48000);
    // The first 0.6 s only settle the flux means (a page warms up the same way).
    for (const key of ['kick', 'hats']) { if (frame > 36 && res.hits[key] && !was[key]) onsets[key].push(Math.round(frame / 15) / 4); was[key] = res.hits[key]; }
    top = Math.max(top, res.bands.hats[0]);
  }
  assert.deepStrictEqual(onsets, { kick: [1, 1.5, 2, 2.5], hats: [0.75, 1.25, 1.75, 2.25, 2.75] }, `gain ${gain}`);
  assert(top > 0.15 && top <= 1, `hats energy ${top}`);
}
// At 96 kHz the kick band still holds a bin.
assert(viz.analyze(Uint8Array.from({ length: 1024 }, (_, i) => Math.round(128 + 100 * Math.sin(2 * Math.PI * 90 * i / 96000))), 0.016, 96000).bands.kick[0] > 0.3);

global.window = { location: { search: '' } };
require(path.join(web, 'engine.js'));
const { normalize, Engine } = global.window.VJEngine;
const state = normalize({ v: 2, pool: 'nope', favs: ['a', 3], img: [{ on: 1, s: 99, x: 'left', m: 9, src: 5 }, null] }, {}, ['a', 'b']);
assert.strictEqual(state.img.length, 5);
assert.deepStrictEqual(state.img[0], { ...state.img[0], src: '', on: true, x: 0, y: 0, s: 4, r: 0, o: 1, m: 0, pulse: 0, spin: 0, top: false, tile: 1, hue: 0, wob: 0, depth: 0 });
assert(state.pool === 'all' && state.favs.length === 1 && state.deckA === 'a' && state.scenes.length === 8);
// A later partial state keeps what was set before.
assert.strictEqual(normalize({ v: 2, img: [{ r: 1 }] }, state, ['a', 'b']).img[0].s, 4);
const all = { drums: true, bass: true, melody: true }, none = { drums: false, bass: false, melody: false };
assert.deepStrictEqual(state.stems, all);
for (const stems of [null, [], { drums: true }, { ...all, bass: 1 }]) {
  assert.deepStrictEqual(normalize({ v: 2, stems }).stems, all);
}
assert.deepStrictEqual(normalize({ v: 2, stems: none }).stems, none);
assert.deepStrictEqual(normalize({ v: 2, stems: { ...all, hats: false } }).stems, { ...all, hats: false });
assert.deepStrictEqual(normalize({ v: 2, stems: { ...none, hats: true } }).stems, { ...none, hats: true });
const sine = hz => Array.from({ length: 1024 }, (_, i) => 128 + 100 * Math.sin(2 * Math.PI * hz * i / 48000));
const low = viz.splitStems(sine(60), all, 48000), high = viz.splitStems(sine(1000), all, 48000);
assert(low.bass > 0.4 && low.bass > low.melody * 5 && low.drums < 0.01);
assert(high.melody > 0.4 && high.melody > high.bass * 10 && high.melody > high.drums * 5);
const clicks = Array.from({ length: 1024 }, (_, i) => i % 240 === 0 ? 255 : 128);
const hit = viz.splitStems(clicks, all, 48000);
assert(hit.drums > 10 * (hit.bass + hit.melody));
for (const selected of [all, none, { ...none, bass: true }, { ...none, melody: true }, { ...none, drums: true }]) {
  const quiet = viz.splitStems(Array(1024).fill(128), selected, 48000);
  assert(quiet.wave.every(value => value === 128) && quiet.drums + quiet.bass + quiet.melody === 0);
}
assert.strictEqual(viz.splitStems(wave, all, 48000).wave, wave);
assert(viz.splitStems(wave, none, 48000).wave.every(value => value === 128));
assert.deepStrictEqual(viz.splitStems(clicks, none, 48000).drums, hit.drums);
const selectedBass = viz.splitStems(sine(60), { ...none, bass: true }, 48000);
assert(selectedBass.wave.some(value => value !== 128));

// Repeated decaying kicks keep their body in drums; a sustained low tone stays bass.
const lowEnergy = burst => {
  const history = {}, energy = { drums: 0, bass: 0, melody: 0 };
  for (let pos = 0; pos < 48000 * 3; pos += 1024) {
    const block = Uint8Array.from({ length: 1024 }, (_, i) => {
      const t = (pos + i) / 48000, envelope = burst ? Math.exp(-(t % 0.5) / 0.035) : 1;
      return Math.round(128 + 100 * envelope * Math.sin(2 * Math.PI * 60 * t));
    });
    const split = viz.splitStems(block, all, 48000, history);
    assert.strictEqual(split.wave, block);
    for (const key of Object.keys(energy)) energy[key] += split[key] ** 2;
  }
  const quiet = viz.splitStems(Array(1024).fill(128), all, 48000, history);
  assert.strictEqual(quiet.drums + quiet.bass + quiet.melody, 0);
  return energy;
};
const kicks = lowEnergy(true), sustained = lowEnergy(false);
assert(kicks.drums > 2 * (kicks.bass + kicks.melody), JSON.stringify(kicks));
assert(sustained.bass > 10 * (sustained.drums + sustained.melody), JSON.stringify(sustained));
const history = {};
viz.splitStems(clicks, all, 48000, history);
const gate = history.midGate;
viz.splitStems(Array(1024).fill(128), all, 48000, history);
assert(gate > 0 && history.midGate > 0 && history.midGate < gate);
assert.deepStrictEqual(viz.splitStems(clicks, all, 48000), viz.splitStems(clicks, all, 48000, {}));
// The complementary low/high crossover preserves energy, with a phase shift.
const parts = ['drums', 'bass', 'melody'].map(key => viz.splitStems(wave, { ...none, [key]: true }, 48000).wave);
const inputEnergy = wave.reduce((sum, value) => sum + (value - 128) ** 2, 0);
const sumEnergy = wave.reduce((sum, _, i) => sum + parts.reduce((value, part) => value + part[i] - 128, 0) ** 2, 0);
assert(Math.abs(sumEnergy / inputEnergy - 1) < 0.05);

// Exercise the shared display path without constructing canvases or a WebSocket.
global.window.ShaderViz = viz;
const engine = Object.create(Engine.prototype), sent = [];
Object.assign(engine, {
  state: normalize({ v: 2, stems: all }), frameFX: { gain: 1.4, bass: 0.7, mid: 1.8, treb: 0.5 },
  transport: { sampleRate: 48000 }, rawL: Float32Array.from(wave, byte => (byte - 128) / 127), rawR: Float32Array.from(sine(60), byte => (byte - 128) / 127), mono: new Float32Array(1024),
  levels: { timeByteArray: new Uint8Array(1024), timeByteArrayL: new Uint8Array(1024), timeByteArrayR: new Uint8Array(1024) },
  kickAt: -Infinity, lastAudio: 0, audioFrameAt: 0, lastBands: -Infinity,
  stemState: [{}, {}], bands: { drums: 0, bass: 0, melody: 0 }, socket: { send: message => sent.push(message) }
});
const legacy = raw => {
  let bass = 0, mid = 0;
  return Uint8Array.from(raw, sample => {
    const fx = engine.frameFX;
    bass += (1 - Math.exp(-2 * Math.PI * 200 / 48000)) * (sample - bass);
    mid += (1 - Math.exp(-2 * Math.PI * 2500 / 48000)) * (sample - mid);
    return Math.round(Math.max(0, Math.min(255, 128 + 127 * fx.gain * (bass * fx.bass + (mid - bass) * fx.mid + (sample - mid) * fx.treb))));
  });
};
engine.processAudio(16);
assert.notStrictEqual(engine.stemState[0], engine.stemState[1]);
assert.notStrictEqual(engine.stemState[0].lowSlow, engine.stemState[1].lowSlow);
assert.deepStrictEqual(engine.levels.timeByteArrayL, legacy(engine.rawL));
assert.deepStrictEqual(engine.levels.timeByteArrayR, legacy(engine.rawR));
engine.state.stems = none;
for (let time = 32; time <= 224; time += 16) engine.processAudio(time);
assert(engine.levels.timeByteArray.every(value => value === 128));
assert.strictEqual(sent.length, 2);
assert(sent.every(message => message.type === 'bands' && message.bass > 0 && Object.values(message).slice(1).every(value => value >= 0 && value <= 1)));
const beforeDecay = engine.bands.bass;
engine.processAudio(524);
assert(Math.abs(engine.bands.bass - beforeDecay * Math.exp(-1)) < 1e-10);
// A hit seen between two messages is reported once, with the next one.
engine.hit = { kick: 1, hats: 0 }; engine.processAudio(700); engine.processAudio(900);
assert.deepStrictEqual(sent.slice(-2).map(message => [message.kickHit, message.hatsHit]), [[1, 0], [0, 0]]);
// With a hats switch, each level meter measures what its switch selects.
{
  const four = { ...all, hats: true }, hit = viz.splitStems(clicks, four, 48000), old = viz.splitStems(clicks, all, 48000);
  assert(hit.hats > 5 * hit.drums && Math.abs(old.drums - hit.hats) < 0.05, JSON.stringify([hit.drums, hit.hats, old.drums]));
  const kickOnly = viz.splitStems(clicks, { ...none, drums: true, hats: false }, 48000).wave;
  assert(kickOnly.every(value => Math.abs(value - 128) < 127 * 0.2));
}

for (const routine of ['zoom', 'spin', 'flash', 'unknown']) {
  const test = Object.create(Engine.prototype);
  Object.assign(test, { state: normalize({ v: 2 }), imgHeld: [], spectrum: null, transport: { playing: false, bpm: 0 },
    flashes: [], flashAt: -Infinity, layerNow: normalize({ v: 2 }).img.map(layer => ({ ...layer, gain: 0, angle: 0, shot: null })) });
  const stored = JSON.stringify(test.state);
  test.message({ type: 'ctl', k: 'img.0.shot', v: 1, r: routine });
  const shot = test.layerNow[0].shot, start = shot.start;
  assert.strictEqual(shot.routine, routine === 'unknown' ? 'zoom' : routine);
  const first = test.layers(0, start)[0];
  if (shot.routine === 'zoom') assert.strictEqual(first.s, 0.6 * 1.9);
  if (shot.routine === 'spin') {
    assert.strictEqual(first.s, 0);
    const half = test.layers(0, start + 300)[0];
    assert(Math.abs(half.s - 0.3) < 1e-10); assert(Math.abs(half.r - 2 * Math.PI) < 1e-10);
  }
  if (shot.routine === 'flash') {
    assert.strictEqual(test.flashAt, start);
    for (const phase of [1 / 6, 3 / 6, 5 / 6]) assert(Math.abs(test.layers(0, start + phase * 500)[0].o - 0.25) < 1e-10);
  }
  assert.strictEqual(test.layers(0.016, start + shot.duration)[0].o, 1); // held after routine
  test.message({ type: 'ctl', k: 'img.0.shot', v: 0 });
  assert(test.layers(0.1, start + shot.duration + 100)[0].o < 0.5);
  test.message({ type: 'ctl', k: 'img.0.shot', v: 1, r: routine });
  const tap = test.layerNow[0].shot;
  test.message({ type: 'ctl', k: 'img.0.shot', v: 0 });
  assert(test.layers(0.1, tap.start + tap.duration / 2)[0].o > 0);
  assert.strictEqual(test.layerNow[0].gain, 1); // release did not start the fade early
  test.layers(0.1, tap.start + tap.duration + 100);
  assert(test.layerNow[0].gain < 0.5 && !test.layerNow[0].shot);
  assert.strictEqual(JSON.stringify(test.state), stored);
}
console.log('Web: spectrum peak, shader type list, state clamping, stems, audio bypass/bands, shot routines OK');

// Graffiti tags: effect modes are plain booleans, and tag strokes from the wire are clamped.
const tagModes = ['pulse', 'drip', 'neon', 'glitch', 'rainbow', 'zoom', 'spin', 'drift', 'wave', 'trail', 'add', 'diff', 'melt'];
const tagState = on => Object.fromEntries(tagModes.map(key => [key, on.includes(key)]));
assert.deepStrictEqual(normalize({ v: 2 }).tag, tagState([]));
assert.deepStrictEqual(normalize({ v: 2, tag: { neon: true, spin: true, drip: 1, off: false } }).tag, tagState(['neon', 'spin']));
// A mode from a newer page survives a round trip through this one.
assert.deepStrictEqual(normalize({ v: 2, tag: { neon: true, future: true } }).tag, { ...tagState(['neon']), future: true });
assert.strictEqual(normalize({ v: 2 }, normalize({ v: 2, tag: { pulse: true } })).tag.pulse, true);
require(path.join(web, 'tags.js'));
const { parse, textToStrokes, CAPS, FLAIRS } = global.window.VJTags;
assert.deepStrictEqual(global.window.VJTags.MODES, tagModes);
assert.deepStrictEqual(CAPS, ['skinny', 'fat', 'chisel']);
assert.deepStrictEqual(FLAIRS, ['underline', 'crown', 'halo', 'quotes', 'none']);
assert.strictEqual(parse(null), null);
assert.strictEqual(parse([{ p: [1] }, { c: '#fff' }]), null);
const tag = parse([{ c: '#ffe600', w: 0.02, cap: 'fat', p: [0, 0, 500, 0, 500, 1000] }, { c: 'url(x)', w: 99, cap: 'invalid', p: [-50, 2000, 'x', 400] }]);
assert.strictEqual(tag.strokes.length, 2);
assert.strictEqual(tag.strokes[0].cap, 'fat');
assert.strictEqual(tag.strokes[1].cap, 'skinny');
assert.deepStrictEqual(Array.from(tag.strokes[0].points), [0, 0, 0.5, 0, 0.5, 1]);
// 0.5 of the 1280 px width, then the full 720 px height.
assert.deepStrictEqual(Array.from(tag.strokes[0].length), [0, 640, 1360]);
assert.deepStrictEqual(Array.from(tag.strokes[1].points), [0, 1, 0, 0.4000000059604645]);
assert(tag.strokes[1].color === '#ffffff' && Math.abs(tag.strokes[1].width - 0.08 * 720) < 1e-9);
assert(tag.drips.length >= 2 && tag.path > 1360);
// A flood of points is cut off instead of stalling the display.
assert.strictEqual(parse([{ p: Array(20000).fill(5) }]).strokes[0].count, 4000);
// Single-stroke lyric generator produces valid, clamped spray strokes with flairs and word gaps.
assert.deepStrictEqual(textToStrokes('   '), []);
for (const flair of FLAIRS) {
  const lyricStrokes = textToStrokes('DROP THE BASS! ÄÖÜß 2026', { c: '#3dff6e', w: 0.022, cap: 'chisel', flair, slot: 2 });
  assert(lyricStrokes.length >= 18 && lyricStrokes.every(s => s.c === '#3dff6e' && s.cap === 'chisel' && s.p.length >= 4));
  const parsedLyric = parse(lyricStrokes);
  assert(parsedLyric && parsedLyric.strokes.length === lyricStrokes.length && parsedLyric.path > 1500 && parsedLyric.drips.length >= lyricStrokes.length);
  assert(lyricStrokes.some(s => s.gap > 0), 'word/flair gaps included for spray pacing');
}
console.log('Graffiti tags: state modes, cap styles, lyric handstyle generator and stroke parsing OK');

// Shader types saved under their former German names still load.
assert.strictEqual(viz.rename('◆ Sterne'), '◆ Stars');
assert.strictEqual(viz.rename('Sterne'), 'Sterne');
const renamed = normalize({ v: 2, deckA: '◆ Gitter', favs: ['◆ Kreis', 'x'], scenes: [{ deckA: '◆ Spektrum', deckB: 'b' }] }, {}, viz.names);
assert(renamed.deckA === '◆ Grid' && renamed.favs[0] === '◆ Circle' && renamed.scenes[0].deckA === '◆ Spectrum' && renamed.scenes[0].deckB === 'b');
console.log('Legacy shader names: mapped to the English ones OK');

// Auto mode: phrase rules over 64 bars with a fixed random sequence, then the director in a stub engine.
{
  const { autoPlan, autoLook } = global.window.VJEngine;
  let seed = 7; const rng = () => (seed = seed * 1664525 + 1013904223 >>> 0) / 2 ** 32;
  const manual = ['strobe', 'black', 'freeze', 'flash'], fills = { 1.4: 0, 1: 0, 0.4: 0 };
  for (const energy of [1, 1.4, 0.4]) for (let bar = 0; bar < 64; bar++) {
    const plan = autoPlan(bar, energy, rng);
    if (bar % 16 === 0) assert(plan.preset, 'new preset every 16 bars');
    if (plan.preset) assert(bar % 16 === 0 || (bar % 8 === 0 && energy > 1.15));
    assert.strictEqual(!!plan.look, bar % 8 === 0);
    if (energy < 0.7) assert(!plan.fill && !plan.section && !plan.shot, 'breaks stay calm');
    if (plan.fill) { fills[energy]++; assert(bar % 4 === 3 && plan.fill[1] <= 2); }
    for (const item of [plan.fill, plan.section]) if (item) assert(!manual.includes(item[0]));
  }
  assert(fills[1.4] > fills[1] && fills[0.4] === 0, JSON.stringify(fills));
  for (let i = 0; i < 300; i++) {
    const { fx, sync } = autoLook(i % 3 ? 1 : 0.5, rng), ranges = normalize({ v: 2, fx }).fx;
    assert.deepStrictEqual(Object.fromEntries(Object.keys(fx).map(key => [key, ranges[key]])), fx, 'look within ranges');
    assert(!('gain' in fx) && !('bass' in fx));
    assert(['kaleido', 'mirror', 'trails', 'warp'].filter(key => fx[key]).length <= 1, 'one strong effect at most');
    assert(Object.values(sync).every(period => ['1', '2'].includes(period)));
    if (i % 3 === 0) assert(!Object.keys(sync).length && fx.speed <= 0.85, 'a calm look in breaks');
  }

  const test = Object.create(Engine.prototype), executed = [], pressed = new Set();
  let sent = 0;
  Object.assign(test, { state: normalize({ v: 2, fx: { gain: 1.5, kaleido: 3 }, sync: { hue: '4' } }), held: {}, images: ['a.jpg', '', '', '', ''], tags: null,
    transport: { playing: true, bpm: 90, beat: 0, tsNum: 4, tsDen: 4 }, transportAt: 0, bands: { drums: 0.5, bass: 0.5 }, flashes: [], flashAt: -Infinity,
    layerNow: normalize({ v: 2 }).img.map(layer => ({ ...layer, gain: 0, angle: 0, shot: null })),
    execute: message => executed.push(message.k), sendState: () => sent++, syncImages: () => {} });
  const before = JSON.parse(JSON.stringify(test.state));
  test.state.auto = true; test.autoStart(0);
  for (let now = 0; now < 64 * 4 / 1.5 * 1000; now += 1000 / 60) {
    test.autoplay(now, now / 1000 * 1.5, 1 / 60);
    for (const [key, on] of Object.entries(test.held)) if (on) pressed.add(key);
  }
  assert.deepStrictEqual(executed, ['random', 'random', 'random'], 'presets at bars 16, 32 and 48');
  assert(sent >= 4 && test.state.fx.gain === 1.5, 'looks are sent, the gain stays');
  assert(pressed.size > 0 && [...pressed].every(key => !manual.includes(key)), [...pressed].join());
  test.state.fx.gain = 2; test.state.auto = false; test.autoStop();
  assert(Object.values(test.held).every(on => !on), 'nothing stays held');
  assert.deepStrictEqual({ ...test.state.fx, gain: 1.5 }, before.fx, 'auto off brings the effects back');
  assert(test.state.fx.gain === 2 && test.state.sync.hue === '4' && !test.state.img[0].on);
  console.log('Auto mode: phrase rules, calm breaks, looks in range, held effects released, settings restored OK');

  // Render scale: slow frames step it down, a quiet spell probes up, a failed probe waits twice as long, ?scale pins it.
  const speed = Object.assign(Object.create(Engine.prototype), { scale: 1, fixedScale: false, frameMs: [], scaleChanged: -Infinity, probeWait: 8000, resize() { resizes++; } });
  let resizes = 0, clock = 100000;
  const run = (ms, frames = 20) => { for (let i = 0; i < frames; i++) speed.adapt(ms, clock += 16); };
  run(30); assert(Math.abs(speed.scale - 0.8) < 0.001 && resizes === 1, 'slow frames: one step down');
  run(60); assert(speed.scale < 0.5 && resizes === 2, 'very slow frames: a bigger step');
  run(16); assert(resizes === 2, 'no probe before the wait is over');
  clock += 9000; run(16, 20); assert(speed.scale > 0.55 && resizes === 3 && speed.scaleUp, 'quiet spell: one step up');
  run(30); assert(speed.probeWait === 16000, 'a failed probe doubles the wait');
  Object.assign(speed, { fixedScale: true, scale: 1 }); run(80, 90); assert(speed.scale === 1, 'pinned scale stays');
  const picker = Object.assign(Object.create(Engine.prototype), { state: { pool: 'viz' }, mix: 0, decks: [{ name: 'a' }, { name: 'b' }], pool: () => ['a', 'b', 'c', '◆ ISF · IM-Zozuar-YONANZOOM', '◆ ISF · IM-FractalMountain-resourceheavy'] });
  for (let i = 0; i < 200; i++) assert(['b', 'c'].includes(picker.choose('random')), 'Random skips the heavy shaders');
  picker.state.pool = 'favs'; assert(new Set(Array.from({ length: 300 }, () => picker.choose('random'))).has('◆ ISF · IM-Zozuar-YONANZOOM'), 'favourites stay as they are');
  // Picture director: layouts stay on the stage, looks only touch look fields, the auto mode deals every picture before it repeats.
  const { picLayout, picLook, picFits, PIC_LAYOUTS, PIC_LOOKS } = global.window.VJEngine;
  for (const id of PIC_LAYOUTS) for (let n = 1; n <= 5; n++) {
    const cells = picLayout(id, n, [1.5, 0.7, 1, 2, 1.2], () => 0.5);
    assert(cells.length >= 1 && cells.length <= 5, id + ' count');
    for (const cell of cells) assert([cell.x, cell.y, cell.r, cell.s].every(Number.isFinite) && cell.s > 0.05 && Math.abs(cell.x) <= 1 && Math.abs(cell.y) <= 1, id + ' ' + JSON.stringify(cell));
  }
  assert(picLayout('solo', 5, [1]).length === 1 && picLayout('quad', 1).length === 4 && picLayout('burst', 5).length === 5);
  assert(picFits(1).includes('solo') && !picFits(1).includes('duo') && picFits(2).join() === 'duo,cascade,pile,tunnel' && picFits(4).includes('quad') && picFits(5).includes('burst') && !picFits(5).includes('quad'));
  for (const id of PIC_LOOKS) assert(Object.keys(picLook(id, 1, () => 0.5)).every(key => key in normalize({ v: 2 }).img[0]), 'look fields exist: ' + id);
  assert(picLook('clean').par === 0 && picLook('depth').par > 0 && picLook('kaleido').tile === 3);
  const pn = normalize({ v: 2, picAuto: { on: 1, bars: 3, count: 9, layouts: ['duo', 'x', 'duo'], moods: 'no', pool: ['a.jpg', 5], shuffle: false } }).picAuto;
  assert(pn.on === true && pn.bars === 4 && pn.count === 5 && pn.layouts.join() === 'duo' && pn.moods.length === 0 && pn.pool.join() === 'a.jpg' && pn.shuffle === false && pn.looks === true, JSON.stringify(pn));
  const director = Object.assign(Object.create(Engine.prototype), { state: normalize({ v: 2 }), pictures: ['a', 'b', 'c', 'd', 'e', 'f'], images: ['', '', '', '', ''], stills: [],
    transport: { playing: false, bpm: 0, tsNum: 4, tsDen: 4 }, syncImages() {}, sendState() { sends++; }, shot() { shots++; } });
  let sends = 0, shots = 0, lcg = 7;
  const deal = () => (lcg = (lcg * 16807) % 2147483647) / 2147483647;
  director.state.picAuto = { ...director.state.picAuto, on: true, count: 3, bars: 2 };
  const seen = new Set(), picked = () => director.state.img.filter(layer => layer.on).map(layer => layer.src);
  director.picCompose(0, deal); const first = picked(); director.picCompose(0, deal); const second = picked();
  assert(first.length === 3 && new Set(first).size === 3 && second.length === 3 && new Set([...first, ...second]).size === 6, 'a deck of six pictures: ' + first + ' | ' + second);
  director.state.picAuto.pool = ['a', 'b']; director.picCompose(0, deal);
  assert(picked().length === 2 && picked().every(name => ['a', 'b'].includes(name)), 'pool limits the pictures and their number');
  director.state.picAuto.pool = []; director.state.img[2].src = '@cam'; director.images[2] = '@cam'; director.state.img[2].on = true;
  director.picCompose(0, deal); assert(director.state.img[2].src === '@cam' && director.state.img[2].on, 'the camera slot is left alone');
  assert(shots >= 1 && sends >= 4, 'flourish and state go out');
  sends = 0; director.picBar = null;
  for (let t = 0; t < 12000; t += 100) director.picAutoTick(t, 0);
  assert(sends === 3, 'first bar, then every 2 bars (2.67 s each): ' + sends);
  director.state.picAuto.on = false; sends = 0; for (let t = 0; t < 6000; t += 100) director.picAutoTick(t, 0); assert(sends === 0, 'off means off');
  console.log('Picture director: layouts on stage, looks, picture auto deals every picture, pool, camera slot untouched, own bar clock OK');
  console.log('Render scale: steps down on slow frames, probes up after a wait, backs off after a failed probe, pinned by ?scale OK');
}

// ISF generators: header inputs become uniforms, ES 1 names are translated, a clash with an ES 3 built-in is renamed.
{
  const isf = require(path.join(web, 'viz.js'));
  const source = '/*{"INPUTS":[{"NAME":"gain","TYPE":"float","DEFAULT":0.5},{"NAME":"tint","TYPE":"color"}],"PASSES":[{"TARGET":"t","WIDTH":1,"HEIGHT":1},{"TARGET":"out"}]}*/\n' +
    'float round(float x) { return floor(x + 0.5); }\nvoid main() { gl_FragColor = texture2D(t, isf_FragNormCoord) * gain * tint; }';
  const entry = { name: 'T', inputs: [{ NAME: 'gain', TYPE: 'float' }, { NAME: 'tint', TYPE: 'color' }], passes: [{ TARGET: 't' }, { TARGET: 'out' }], source };
  const before = isf.names.length;
  isf.addISF([entry, { ...entry, name: 'U', inputs: [{ NAME: 'x', TYPE: 'image' }] }, { ...entry }]);
  assert.strictEqual(isf.names.length, before + 1); // image input and duplicate names are refused
  const text = isf.isfSource(entry);
  assert(text.includes('uniform float gain;') && text.includes('uniform vec4 tint;') && text.includes('uniform sampler2D t;') && !text.includes('sampler2D out;'));
  assert(text.includes('outColor') && !text.includes('gl_FragColor') && text.includes('#define round isf_round'));
  console.log('ISF: header inputs, targets, ES 1 names and built-in clashes OK');
}
