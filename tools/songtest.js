// Song mode: build/clapvisualizer-live with VSTVIS_SONG plays its own transport from the song's
// tempo and first bar, serves the song at /song.json, and the director follows the song parts.
// Run after `make all`: node tools/songtest.js
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const port = 18773, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'songtest-'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// The director's rules, without a browser.
global.window = global; global.document = {};
require('../web/engine.js');
const { songPlan, at } = window.VJEngine;
const rng = () => 0.3;
let plan = songPlan({ look: true, fill: ['shock', 1], preset: true }, 'verse', 'verse', rng);
assert(plan.look && plan.fill && !plan.preset && !plan.section, 'inside a part: 8-bar looks and fills, no preset ' + JSON.stringify(plan));
plan = songPlan({}, 'chorus', 'pre', rng);
assert(plan.look && plan.preset && plan.section && plan.shot, 'a chorus starts big ' + JSON.stringify(plan));
plan = songPlan({ fill: ['glitch', 1] }, 'inter', 'chorus', rng);
assert(plan.look && plan.preset && !plan.fill && !plan.section, 'a break is calm ' + JSON.stringify(plan));
assert(!songPlan({}, 'intro', null, rng).preset, 'the first part keeps the preset');
const drums = window.VJEngine.buildLook(0, rng), synth = window.VJEngine.buildLook(2, rng);
assert(drums.fx.sat === 0 && drums.sync.bright === '1' && drums.viz.includes('◆ Grid'), 'drums alone: black and white, a flash per beat ' + JSON.stringify(drums));
assert(synth.fx.sat > 1 && synth.fx.trails > 0 && synth.sync.zoom === '1', 'synth: colour and trails ' + JSON.stringify(synth));
const list = [{ t: 0 }, { t: 10 }, { t: 20 }];
assert(at(list, -1) === -1 && at(list, 0) === 0 && at(list, 15) === 1 && at(list, 99) === 2, 'lookup');

const song = path.join(dir, 'test.song.json');
fs.writeFileSync(song, JSON.stringify({ duration: 60, bpm: 120, first: 0.5, offset: 0,
  sections: [{ t: 0, label: 'intro' }, { t: 4.5, label: 'verse' }], lyrics: [{ t: 1, text: 'hello' }] }));
const live = spawn('build/clapvisualizer-live', ['build/clapvisualizer.clap'], {
  env: { ...process.env, VSTVIS_PORT: String(port), VSTVIS_WEB_DIR: process.cwd() + '/web', VSTVIS_NO_WINDOW: '1',
    VSTVIS_AUTO: '1', VSTVIS_SONG: song, XDG_CONFIG_HOME: dir },
  stdio: ['pipe', 'ignore', 'inherit']
});
let sending = null, last = null;
const done = code => { clearInterval(sending); live.kill(); process.exit(code); };
setTimeout(() => { console.error('songtest: timeout'); done(1); }, 20000);

(async () => {
  // Real-time stereo float32 like ffmpeg -re: 10 ms of a quiet sine every 10 ms.
  let frame = 0;
  sending = setInterval(() => {
    const block = new Float32Array(2 * 480);
    for (let i = 0; i < 480; i++, frame++) block[2 * i] = block[2 * i + 1] = 0.3 * Math.sin(2 * Math.PI * 220 * frame / 48000);
    live.stdin.write(Buffer.from(block.buffer));
  }, 10);
  let socket;
  for (let i = 0; i < 50 && !socket; i++) {
    await sleep(100);
    socket = await new Promise(resolve => {
      const s = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      s.onopen = () => resolve(s); s.onerror = () => resolve(null);
    });
  }
  socket.onmessage = event => { if (typeof event.data === 'string') { const m = JSON.parse(event.data); if (m.type === 'transport') last = m; } };
  const served = await (await fetch(`http://127.0.0.1:${port}/song.json`)).json();
  assert.deepStrictEqual(served.sections[1], { t: 4.5, label: 'verse' }, 'song served');
  while (!last || last.seconds < 1.5) await sleep(50);
  const t = last;
  assert(t.playing && t.bpm === 120, 'the song plays at its tempo: ' + JSON.stringify(t));
  // Beats count from the first bar: (seconds − 0.5) · 2.
  assert(Math.abs(t.beat - (t.seconds - 0.5) * 2) < 0.05, 'beat follows the song position: ' + JSON.stringify(t));
  console.log(`songtest: ok (${t.bpm} BPM, ${t.seconds.toFixed(2)} s → beat ${t.beat.toFixed(2)}, song served, director rules)`);
  done(0);
})().catch(error => { console.error('songtest:', error.message); done(1); });
