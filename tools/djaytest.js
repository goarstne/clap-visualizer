// djay Pro OSC: the bridge turns OSC into transport and djay messages, lyrics come from the cache,
// and the engine's song mode follows segment and stems. Run: node tools/djaytest.js
const { spawn } = require('child_process'), dgram = require('dgram'), assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const port = 18781, osc = 18782, home = fs.mkdtempSync(path.join(os.tmpdir(), 'djaytest-'));
fs.mkdirSync(path.join(home, '.config', 'clapvisualizer'), { recursive: true });
fs.writeFileSync(path.join(home, '.config', 'clapvisualizer', 'lrc-cache.json'), JSON.stringify({ 'artist\ncafé x': '[00:01.50] hello\n[00:05.00] world' }));

// The engine's live song, without a browser.
global.window = global; global.document = {};
require('../web/engine.js');
const live = { liveSong: window.VJEngine.Engine.prototype.liveSong, djay: window.VJEngine.Engine.prototype.djay, song: null };
live.djay({ segment: 'Verse', playing: false, stems: { drums: 1 }, song: { title: '' } });
assert.strictEqual(live.song, null, 'an empty deck leaves song mode alone');
const song = { title: 'x' };
live.djay({ segment: 'Chorus', playing: true, stems: { drums: 1 }, song });
assert.strictEqual(live.song.sections[0].label, 'chorus');
live.djay({ segment: 'Chorus', playing: true, stems: { drums: 0 }, song });
assert(live.song.sections[0].label === 'inter' && live.song.cues[0].in === 'synth', 'drums out is a calm break');
live.djay({ segment: 'Whatever', playing: true, stems: { drums: 1 }, song });
assert(live.song.sections[0].label === 'verse' && !live.song.cues.length, 'unknown segment is a verse');

const pad = s => Buffer.concat([Buffer.from(s), Buffer.alloc(4 - s.length % 4)]);
const pack = (address, tag, value) => {
  let body; if (tag === 's') body = pad(value); else if (tag === 'f') { body = Buffer.alloc(4); body.writeFloatBE(value); } else if (tag === 'i') { body = Buffer.alloc(4); body.writeInt32BE(value); }
  return Buffer.concat([pad(address), pad(',' + tag), body]);
};
const send = (udp, address, tag, value) => udp.send(pack(address, tag, value), osc, '127.0.0.1');
const sendBundle = (udp, items) => {
  const parts = [Buffer.from('#bundle\0'), Buffer.alloc(8)];
  for (const [a, t, v] of items) { const m = pack(a, t, v), len = Buffer.alloc(4); len.writeInt32BE(m.length); parts.push(len, m); }
  udp.send(Buffer.concat(parts), osc, '127.0.0.1');
};
const bridge = spawn('node', ['tools/djay-bridge.js'], { env: { ...process.env, HOME: home, VSTVIS_PORT: String(port), VSTVIS_OSC_PORT: String(osc) }, stdio: 'ignore' });
const done = code => { bridge.kill(); process.exit(code); };
setTimeout(() => { console.error('djaytest: timeout'); done(1); }, 15000);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  let socket;
  for (let i = 0; i < 50 && !socket; i++) {
    await sleep(100);
    socket = await new Promise(resolve => { const s = new WebSocket(`ws://127.0.0.1:${port}/ws`); s.onopen = () => resolve(s); s.onerror = () => resolve(null); });
  }
  const got = { transport: null, djay: null, lyrics: null };
  socket.onmessage = event => { const m = JSON.parse(event.data); if (m.type in got) got[m.type] = m; };
  socket.send('hello display');
  const udp = dgram.createSocket('udp4'), d = '/djay/turntable1/', mix = '/djay/mixer/';
  send(udp, mix + 'crossfader', 'f', 0); send(udp, mix + 'turntable1/lineFader', 'f', 1);
  send(udp, d + 'song/title', 's', 'Caf\\195\\169 X'); // UTF-8 bytes as \ddd escapes
  send(udp, d + 'song/artist', 's', 'Artist'); send(udp, d + 'song/duration', 'f', 200);
  send(udp, d + 'playback/playing', 'i', 1); send(udp, d + 'playback/bpm', 'f', 90);
  sendBundle(udp, [[d + 'playback/bar', 'i', 3], [d + 'playback/barPhase', 'f', 1.5], [d + 'playback/time', 'f', 12.25]]);
  send(udp, d + 'playback/segment/type', 's', 'Verse');
  for (let i = 0; i < 100 && !(got.lyrics && got.lyrics.lines.length && got.djay); i++) await sleep(50);
  assert(got.transport.playing && got.transport.bpm === 90 && got.transport.beat === 9.5 && got.transport.seconds === 12.25, 'transport ' + JSON.stringify(got.transport));
  assert(got.djay.song.title === 'Caf\u00e9 X' && got.djay.deck === 1 && got.djay.segment === 'Verse' && got.djay.song.artist === 'Artist', 'djay ' + JSON.stringify(got.djay));
  assert.deepStrictEqual(got.lyrics.lines, [{ t: 1.5, text: 'hello' }, { t: 5, text: 'world' }], 'lyrics ' + JSON.stringify(got.lyrics));
  console.log('djaytest: ok');
  done(0);
})().catch(error => { console.error('djaytest:', error.message); done(1); });
