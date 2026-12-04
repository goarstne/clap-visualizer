#!/usr/bin/env node
// Mac host without the CLAP plugin: serves web/ and the /ws relay of docs/PROTOCOL.md on port
// 8765 and listens for djay Pro's OSC (UDP 10000, docs/DJAY_OSC.md). The deck that is on air
// becomes the transport and a {"type":"djay"} message; lyrics come from LRCLIB.
//   node tools/djay-bridge.js          VSTVIS_PORT, VSTVIS_OSC_PORT, VSTVIS_WEB_DIR override the defaults
const http = require('http'), dgram = require('dgram'), crypto = require('crypto'), fs = require('fs'), path = require('path');

const PORT = +process.env.VSTVIS_PORT || 8765, OSC_PORT = +process.env.VSTVIS_OSC_PORT || 10000;
const WEB = path.resolve(process.env.VSTVIS_WEB_DIR || path.join(__dirname, '..', 'web'));
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', ico: 'image/x-icon', wasm: 'application/wasm', mjs: 'text/javascript', onnx: 'application/octet-stream' };

// ---- OSC ----------------------------------------------------------------------------------
const pad = n => (n + 4) & ~3;
// shortcut: "\123" escapes are read as decimal bytes (the manual does not say); check against real djay output.
const unescape_ = s => {
  const latin = s.replace(/\\(\d{3})/g, (_, n) => String.fromCharCode(+n)), utf8 = Buffer.from(latin, 'latin1').toString('utf8');
  return utf8.includes('�') ? latin : utf8; // bytes of a UTF-8 text, else character codes
};
function parseOsc(buf) {
  if (buf.length < 8 || buf[0] !== 0x2f) return null;
  const end = buf.indexOf(0), address = buf.toString('latin1', 0, end);
  let at = pad(end), tags = '';
  if (buf[at] === 0x2c) { const e = buf.indexOf(0, at); tags = buf.toString('latin1', at + 1, e); at = pad(e); }
  const args = [];
  for (const tag of tags) {
    if (tag === 'f') { args.push(buf.readFloatBE(at)); at += 4; }
    else if (tag === 'i') { args.push(buf.readInt32BE(at)); at += 4; }
    else if (tag === 'd') { args.push(buf.readDoubleBE(at)); at += 8; }
    else if (tag === 'h') { args.push(Number(buf.readBigInt64BE(at))); at += 8; }
    else if (tag === 's') { const e = buf.indexOf(0, at); args.push(unescape_(buf.toString('latin1', at, e))); at = pad(e); }
    else if (tag === 'T' || tag === 'F') args.push(tag === 'T' ? 1 : 0);
    else break;
  }
  return { address, value: args[0] };
}
function walkOsc(buf, fn) {
  if (buf.length >= 16 && buf.subarray(0, 8).toString('latin1') === '#bundle\0') {
    for (let at = 16; at + 4 <= buf.length;) {
      const size = buf.readInt32BE(at); at += 4;
      if (size <= 0 || at + size > buf.length) break;
      walkOsc(buf.subarray(at, at + size), fn);
      at += size;
    }
    return;
  }
  const m = parseOsc(buf);
  if (m) fn(m);
}

const decks = [1, 2, 3, 4].map(() => ({ playing: 0, bpm: 0, bar: 1, barPhase: 0, time: 0, prevTime: -1, lastCueAt: 0, line: 1, meter: -300, loaded: 0, title: '', artist: '', duration: 0, key: -1,
  segment: '', upcoming: '', stems: { drums: 1, bass: 1, harmonic: 1, vocals: 1 } }));
const mixer = { crossfader: 0.5 };
function emitCue(deckIdx) {
  const now = Date.now(), d = decks[deckIdx];
  if (now - d.lastCueAt < 350) return;
  d.lastCueAt = now;
  if (deckIdx === onAir()) broadcast(JSON.stringify({ type: 'djay_cue', deck: deckIdx + 1 }));
}
function onOsc({ address, value }) {
  const p = address.split('/').slice(2); // after /djay
  if (p[0] === 'mixer') {
    if (p[1] === 'crossfader') mixer.crossfader = value;
    else if (/^turntable[1-4]$/.test(p[1])) {
      const d = decks[+p[1][9] - 1];
      if (p[2] === 'lineFader') d.line = value; else if (p[2] === 'meter') d.meter = value;
    }
    return;
  }
  if (!/^turntable[1-4]$/.test(p[0])) return;
  const idx = +p[0][9] - 1, d = decks[idx], [group, name, sub] = p.slice(1);
  if (group === 'song') {
    if (['loaded', 'title', 'artist', 'duration', 'key'].includes(name)) {
      if (name === 'title' && d.title !== value) d.prevTime = -1;
      d[name] = value;
    }
  } else if (group === 'playback') {
    if (name === 'segment') d[sub === 'type' ? 'segment' : 'upcoming'] = String(value || '');
    else if (['playing', 'bpm', 'bar', 'barPhase', 'time'].includes(name)) {
      if (name === 'time' && typeof value === 'number') {
        if (d.playing && d.prevTime > 0.2 && Math.abs(value - d.prevTime) > 0.45) emitCue(idx);
        d.prevTime = value;
      }
      d[name] = value;
    }
  } else if ((group === 'cue' || group === 'hotcue' || group === 'cuepoints') && value) {
    emitCue(idx);
  } else if (group === 'neuralmix' && name in d.stems && sub === 'audibleVolume') d.stems[name] = value;
}

// The deck that is heard: playing, crossfader on its side (decks 1 and 3 left, 2 and 4 right), line fader
// up, loudest meter. shortcut: a 4-deck mix where the crossfader is assigned differently is not read.
function onAir() {
  const score = decks.map((d, i) => {
    const side = i % 2 === 0 ? 1 - mixer.crossfader : mixer.crossfader;
    return (d.playing ? 1 : 0) * 10 + Math.min(1, side * 2) * d.line * 5 + (d.meter > -60 ? 1 : 0) + d.meter / 1000;
  });
  return score.indexOf(Math.max(...score));
}

// ---- Lyrics: local .lrc/.txt -> cache -> LRCLIB (synced + plain) -> lyrics.ovh ----------------------
const CONFIG_DIR = path.join(process.env.HOME || '.', '.config', 'clapvisualizer');
const CACHE = path.join(CONFIG_DIR, 'lrc-cache.json');
const LYRICS_DIR = path.join(CONFIG_DIR, 'lyrics');
let cache = {}; try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch (e) {}
const parseLrc = text => String(text || '').split('\n').flatMap(row => {
  const words = row.replace(/\[[^\]]*\]/g, '').trim();
  return [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)].map(m => ({ t: +m[1] * 60 + +m[2], text: words }));
}).sort((a, b) => a.t - b.t);
const plainToLines = (text, duration) => {
  const rows = String(text || '').split('\n').map(r => r.trim()).filter(r => r && !/^\[.*\]$/.test(r));
  if (!rows.length) return [];
  const dur = duration > 10 ? duration : rows.length * 3.5;
  const start = Math.min(12, dur * 0.06), span = Math.max(10, dur * 0.86);
  return rows.map((line, i) => ({ t: +(start + (i / Math.max(1, rows.length - 1)) * span).toFixed(2), text: line }));
};
const cleanMeta = s => String(s || '')
  .replace(/[\[(][^\])]*(feat|ft\.|remix|edit|mix|dirty|clean|explicit|instrumental|acapella|intro|outro|remaster|version)[^\])]*[\])]/gi, '')
  .replace(/\b(feat\.?|ft\.?)\s+.*/i, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const safeFile = s => String(s || '').replace(/[\/\\:*?"<>|]/g, '_').trim();
function localLyrics(artist, title, duration) {
  for (const ext of ['.lrc', '.txt']) {
    const p = path.join(LYRICS_DIR, `${safeFile(artist)} - ${safeFile(title)}${ext}`);
    try {
      const raw = fs.readFileSync(p, 'utf8');
      const lrc = parseLrc(raw);
      return { lines: lrc.length ? lrc : plainToLines(raw, duration), synced: !!lrc.length, source: 'local' };
    } catch (e) {}
  }
  return null;
}
async function fetchJson(url, timeout = 10000) {
  const res = await fetch(url, { headers: { 'User-Agent': 'clapvisualizer-djay-bridge' }, signal: AbortSignal.timeout(timeout) });
  return res.ok ? res.json() : null;
}
async function lyricsFor(artist, title, duration, force = false) {
  const local = localLyrics(artist, title, duration);
  if (local && local.lines.length) return local;
  const key = `${artist}\n${title}`.toLowerCase();
  const hit = !force ? cache[key] : null;
  if (typeof hit === 'string' && hit) return { lines: parseLrc(hit), synced: true, source: 'cache' };
  if (hit && typeof hit === 'object' && hit.text) {
    return { lines: hit.synced ? parseLrc(hit.text) : plainToLines(hit.text, duration), synced: !!hit.synced, source: 'cache' };
  }
  const byDur = list => list.sort((a, b) => Math.abs((a.duration || 0) - duration) - Math.abs((b.duration || 0) - duration));
  const candidates = [];
  try {
    const exact = await fetchJson('https://lrclib.net/api/search?' + new URLSearchParams({ artist_name: artist, track_name: title }));
    if (Array.isArray(exact)) candidates.push(...exact);
  } catch (e) {}
  const ca = cleanMeta(artist), ct = cleanMeta(title);
  if (!candidates.some(e => e && e.syncedLyrics) && (ca || ct)) {
    try {
      const broad = await fetchJson('https://lrclib.net/api/search?' + new URLSearchParams({ q: `${ca} ${ct}`.trim() }));
      if (Array.isArray(broad)) candidates.push(...broad);
    } catch (e) {}
  }
  const synced = byDur(candidates.filter(e => e && e.syncedLyrics));
  const plain = byDur(candidates.filter(e => e && e.plainLyrics));
  let result = null;
  if (synced.length) result = { text: synced[0].syncedLyrics, synced: true, source: 'lrclib' };
  else if (plain.length) result = { text: plain[0].plainLyrics, synced: false, source: 'lrclib-plain' };
  else if (ca && ct) {
    try {
      const ovh = await fetchJson(`https://api.lyrics.ovh/v1/${encodeURIComponent(ca)}/${encodeURIComponent(ct)}`, 6000);
      if (ovh && ovh.lyrics) result = { text: ovh.lyrics, synced: false, source: 'lyrics.ovh' };
    } catch (e) {}
  }
  if (result && result.text) {
    cache[key] = result.synced ? result.text : { text: result.text, synced: false };
    try { fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(cache)); } catch (e) {}
    return { lines: result.synced ? parseLrc(result.text) : plainToLines(result.text, duration), synced: result.synced, source: result.source };
  }
  return { lines: [], synced: false, source: 'none' };
}

// ---- WebSocket relay ------------------------------------------------------------------------------
const clients = new Set(); let stored = null, lastDjay = '', lastLyrics = '';
function frame(text) {
  const body = Buffer.from(text), n = body.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : null;
  return head ? Buffer.concat([head, body]) : null; // shortcut: frames over 64 KiB are dropped (state is capped at 64 KiB anyway)
}
const broadcast = (text, except) => { const f = frame(text); if (f) for (const c of clients) if (c !== except && !c.destroyed) c.write(f); };

const server = http.createServer((req, res) => {
  if (req.method !== 'GET') { res.writeHead(405).end(); return; }
  let rel; try { rel = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400).end(); return; } // a bad %-escape must not crash the server
  if (rel === '/') rel = '/index.html';
  const file = path.join(WEB, rel);
  if (rel.includes('..') || rel.includes('\0') || !file.startsWith(WEB + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    }).end(data);
  });
});
server.on('upgrade', (req, socket) => {
  // Only pages served from here may connect, as in docs/PROTOCOL.md.
  let sameOrigin = true; // an Origin of "null" (sandboxed page) is not a URL: refuse it
  try { sameOrigin = !req.headers.origin || new URL(req.headers.origin).host === req.headers.host; } catch (e) { sameOrigin = false; }
  if (req.url.split('?')[0] !== '/ws' || !sameOrigin || !req.headers['sec-websocket-key']) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  clients.add(socket);
  for (const text of [stored, lastDjay, lastLyrics]) if (text) { const f = frame(text); if (f) socket.write(f); }
  let buf = Buffer.alloc(0);
  socket.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      let len = buf[1] & 127, at = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; } else if (len === 127) { socket.destroy(); return; }
      const masked = buf[1] & 128, end = at + (masked ? 4 : 0) + len;
      if (buf.length < end || len > 65536) { if (len > 65536) socket.destroy(); return; }
      const body = Buffer.from(buf.subarray(at + (masked ? 4 : 0), end));
      if (masked) for (let i = 0; i < len; i++) body[i] ^= buf[at + (i & 3)];
      const op = buf[0] & 15; buf = buf.subarray(end);
      if (op === 8) { socket.end(); return; }
      if (op === 9) { socket.write(Buffer.concat([Buffer.from([0x8a, len]), body])); continue; }
      if (op !== 1) continue;
      const text = body.toString('utf8');
      if (text.startsWith('hello ')) continue; // audio frames do not exist here; the display analyses sound in the browser
      if (text.startsWith('{"type":"lyrics_reload"')) {
        try {
          const req = JSON.parse(text), d = decks[onAir()];
          const artist = req.artist || d.artist, title = req.title || d.title, dur = d.duration || 210;
          if (title) fetchTrackLyrics(artist, title, dur, true);
        } catch (e) {}
        continue;
      }
      if (text.startsWith('{"type":"state"')) stored = text;
      broadcast(text, socket);
    }
  });
  const drop = () => clients.delete(socket);
  socket.on('close', drop); socket.on('error', drop);
});

// ---- OSC in, 20 Hz out ------------------------------------------------------------------------------
let shownTrack = '';
const udp = dgram.createSocket('udp4');
let seen = false; // nothing is sent while no djay Pro is talking, so a display keeps its own transport
udp.on('message', msg => { try { walkOsc(msg, m => { seen = true; onOsc(m); }); } catch (e) {} });
udp.on('error', e => { console.error('OSC: ' + e.message); });

function fetchTrackLyrics(artist, title, duration, force = false) {
  const track = artist + '\n' + title;
  shownTrack = track;
  const msg = { type: 'lyrics', artist, title, lines: [], synced: false, source: 'loading' };
  lastLyrics = JSON.stringify(msg); broadcast(lastLyrics);
  lyricsFor(artist, title, duration, force).then(res => {
    if (shownTrack !== track) return;
    lastLyrics = JSON.stringify({ type: 'lyrics', artist, title, lines: res.lines, synced: res.synced, source: res.source });
    broadcast(lastLyrics);
  }).catch(e => console.error('LYRICS: ' + e.message));
}

const tick = () => {
  if (!seen) return;
  const i = onAir(), d = decks[i], bpm = d.bpm || 0;
  const transport = { type: 'transport', bpm, playing: !!d.playing && bpm > 0, beat: (d.bar - 1) * 4 + d.barPhase, seconds: d.time,
    tsNum: 4, tsDen: 4, rms: 0, peak: 0, sampleRate: 48000, link: -1 };
  broadcast(JSON.stringify(transport));
  const djay = { type: 'djay', deck: i + 1, playing: !!d.playing, bpm, bar: d.bar, time: d.time, xfade: mixer.crossfader,
    segment: d.segment, upcoming: d.upcoming, stems: d.stems, song: { title: d.title, artist: d.artist, duration: d.duration, key: d.key } };
  const text = JSON.stringify({ ...djay, bar: undefined, time: undefined }); // changes at 60 Hz are not worth a message
  if (text !== lastDjay) { lastDjay = text; broadcast(JSON.stringify(djay)); }
  const track = d.artist + '\n' + d.title;
  if (track !== shownTrack && d.title && d.duration > 0) fetchTrackLyrics(d.artist, d.title, d.duration, false);
};

if (require.main === module) {
  setInterval(tick, 50);
  udp.bind(OSC_PORT, () => console.log(`djay OSC on udp ${OSC_PORT}`));
  server.listen(PORT, () => console.log(`display http://localhost:${PORT}/  remote http://localhost:${PORT}/remote.html  overlay http://localhost:${PORT}/overlay.html`));
}
module.exports = { parseOsc, walkOsc, parseLrc, onOsc, onAir, decks, mixer };
