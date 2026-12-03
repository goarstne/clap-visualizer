#!/usr/bin/env python3
"""Prepares a song for song mode: tempo, bar grid, timed lyrics and song parts.

    tools/songprep.py song.flac [--force]      writes song.song.json next to the song
    tools/songprep.py --selftest

Lyrics come from song.lrc next to the song or from LRCLIB (saved as song.lrc). The parts
(intro, verse, pre, chorus, bridge, inter, outro) are derived from the lyrics: the most repeated
line is the hook, lines that repeat around it are the chorus. The JSON may be corrected by hand;
it is only rewritten with --force. Only the standard library and ffmpeg/ffprobe are needed.
"""
import array
import json
import math
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

FPS = 100  # onset frames per second


def probe(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:format_tags=artist,title',
                          '-of', 'json', str(path)], capture_output=True, text=True, check=True).stdout
    info = json.loads(out)['format']
    tags = {k.lower(): v for k, v in info.get('tags', {}).items()}
    return float(info['duration']), tags.get('artist', ''), tags.get('title', '')


def envelope(path, filters, rate=4000):
    """Energy per 10 ms frame of the filtered mono signal."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(rate), '-af', filters,
                          '-f', 's16le', '-'], capture_output=True, check=True).stdout
    samples = array.array('h', raw)
    hop = rate // FPS
    return [sum(x * x for x in samples[i:i + hop]) / hop for i in range(0, len(samples) - hop + 1, hop)]


def band_levels(path, center):
    """Level in dB of one octave band in 0.1 s steps: [(seconds, power)]."""
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-af',
                          f'aresample=48000,bandpass=f={center}:width_type=o:w=0.66,bandpass=f={center}:width_type=o:w=0.66,'
                          'asetnsamples=n=4800,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-',
                          '-f', 'null', '-'], capture_output=True, text=True, check=True).stdout
    times = [float(x) for x in re.findall(r'pts_time:([0-9.]+)', out)]
    levels = [float(x) if x not in ('-inf', 'inf', 'nan') else -120.0 for x in re.findall(r'RMS_level=(\S+)', out)]
    return [(t, 10 ** (db / 10)) for t, db in zip(times, levels)]


# Octave bands of the instrument groups: bass, mids (keys, synths, guitars, voice), highs (synths, shakers).
GROUPS = {'bass': (63, 100), 'mid': (400, 1000), 'high': (4000, 8000)}


def group_bars(path, bar_times):
    """{group: [dB per bar]}, the mean level of the group's bands in each bar."""
    result = {}
    for group, centers in GROUPS.items():
        rows = []
        for center in centers:
            steps, row, k = band_levels(path, center), [], 0
            for a, b in zip(bar_times, bar_times[1:]):
                inside = [power for t, power in steps if a <= t < b]
                row.append(10 * math.log10(sum(inside) / len(inside) + 1e-12) if inside else -120.0)
            rows.append(row)
        result[group] = [sum(column) / len(column) for column in zip(*rows)]
    return result


def entries(levels, bar_times, parts):
    """Cues [{t, in}] where instruments come in while nobody sings (intro and breaks): "bass" when the
    bass band jumps, "synth" when mids or highs do. Drums fill the same bands, so levels alone say
    nothing; a part without such a jump has everything from its start. Singing parts need no cues.
    ponytail: band jumps of a full mix, quiet layers slip through; add those to "cues" by hand,
    or separate stems (Demucs) if that happens a lot."""
    rise = {'bass': 3.0, 'mid': 2.0, 'high': 1.0}
    cues = []
    for i, part in enumerate(parts):
        if part['label'] not in ('intro', 'inter'): continue
        end = parts[i + 1]['t'] if i + 1 < len(parts) else bar_times[-1]
        bars = [b for b, t in enumerate(bar_times[:-1]) if part['t'] - 0.01 <= t < end - 0.01]
        if not bars: continue
        seen, found = set(), []
        for b in bars[1:]:
            for g in ('bass', 'mid', 'high'):
                kind = 'bass' if g == 'bass' else 'synth'
                before = max(levels[g][max(bars[0], b - 2):b])
                if kind not in seen and levels[g][b] - before >= rise[g]:
                    seen.add(kind); found.append({'t': round(bar_times[b], 3), 'in': kind})
        # A break keeps what played before unless it comes in again; an intro without jumps has it all.
        if part['label'] == 'inter' or not found:
            found += [{'t': round(bar_times[bars[0]], 3), 'in': kind} for kind in ('bass', 'synth') if kind not in seen]
        cues += found
    return sorted(cues, key=lambda cue: cue['t'])


def onsets(energy):
    """Rise of the log energy, half-wave rectified and normalised to mean 1."""
    log = [math.log(e + 1e3) for e in energy]
    rise = [0.0] + [max(0.0, b - a) for a, b in zip(log, log[1:])]
    mean = sum(rise) / max(1, len(rise)) or 1
    return [r / mean for r in rise]


def comb(onset, period, phase):
    total, k, n = 0.0, 0, len(onset)
    while True:
        i = int(phase + k * period + 0.5)
        if i >= n: return total
        total += onset[i]; k += 1


def tempo(onset, low=70, high=140):
    """Constant tempo grid: (period in frames, phase in frames) with the strongest beat comb.
    ponytail: one tempo for the whole song, fine for drum machines and click-tracked records;
    songs that speed up or slow down need a beat tracker with a tempo curve."""
    n = len(onset); mean = sum(onset) / n
    centred = [x - mean for x in onset]
    lags = range(int(60 * FPS / high), int(60 * FPS / low) + 1)
    lag = max(lags, key=lambda L: sum(centred[i] * centred[i + L] for i in range(0, n - L, 2)))
    best = (-1, lag, 0)
    for step in range(-100, 101):
        period = lag + step / 100
        for phase in range(int(period)):
            score = comb(onset, period, phase)
            if score > best[0]: best = (score, period, phase)
    return best[1], best[2]


def downbeat(low, period, phase, per_bar=4):
    """Beat (0..3) of the grid that carries the most bass onsets is beat one.
    ponytail: kick on one and three gives a two-beat ambiguity; fix "first" in the JSON by hand."""
    return max(range(per_bar), key=lambda m: comb(low, period * per_bar, phase + m * period))


def parse_lrc(text):
    """[(seconds, text)] sorted; empty texts mark the end of a block."""
    lines = []
    for row in text.splitlines():
        stamps = re.findall(r'\[(\d+):(\d+(?:\.\d+)?)\]', row)
        words = re.sub(r'\[[^\]]*\]', '', row).strip()
        for minutes, seconds in stamps: lines.append((int(minutes) * 60 + float(seconds), words))
    return sorted(lines, key=lambda line: line[0])


def lrclib(artist, title, duration):
    """Synced lyrics of the LRCLIB entry whose length is closest to the file."""
    query = urllib.parse.urlencode({'artist_name': artist, 'track_name': title})
    request = urllib.request.Request('https://lrclib.net/api/search?' + query, headers={'User-Agent': 'clapvisualizer-songprep'})
    with urllib.request.urlopen(request, timeout=20) as response: found = json.load(response)
    found = [entry for entry in found if entry.get('syncedLyrics')]
    if not found: return None, None
    entry = min(found, key=lambda e: (abs((e.get('duration') or 0) - duration), -len(e['syncedLyrics'])))
    return entry['syncedLyrics'], entry['id']


def words(text):
    text = re.sub(r'\([^)]*\)', ' ', text.lower())
    return [w for w in re.findall(r"[a-zäöüß0-9']+", text) if w not in ('uh', 'yeah', 'oh', 'ooh', 'baby', 'babe')]


def same(a, b):
    """Lines match when most words of the shorter one are in the longer one (split lines, ad-libs)."""
    a, b = set(words(a)), set(words(b))
    return bool(a and b) and len(a & b) / min(len(a), len(b)) >= 0.8


def sections(lyrics, duration, bar_times):
    """Song parts [{t, label}] from timed lyrics, starts moved onto the nearest bar."""
    sung = [(t, text) for t, text in lyrics if words(text)]
    if not sung: return [{'t': 0, 'label': 'inter'}]
    count = [sum(same(text, other) for _, other in sung) for _, text in sung]
    hook = sung[max(range(len(sung)), key=lambda i: count[i])][1]
    hooks = [t for t, text in sung if same(text, hook)]
    # Chorus: the hook and lines that repeat (3+) from 15 s before to 25 s after a hook.
    chorus = [same(text, hook) or (count[i] >= 3 and any(-15 < t - h < 25 for h in hooks)) for i, (t, text) in enumerate(sung)]
    labels = ['chorus' if c else 'verse' for c in chorus]
    # Runs of verse lines; one that leads into a chorus starts its pre-chorus at the first line that
    # also appears in another run that leads into a chorus.
    runs, start = [], 0
    for i in range(1, len(sung) + 1):
        if i == len(sung) or labels[i] != labels[start]: runs.append((start, i, labels[start])); start = i
    leading = [(a, b) for k, (a, b, label) in enumerate(runs) if label == 'verse' and k + 1 < len(runs)]
    choruses_seen = 0
    for k, (a, b, label) in enumerate(runs):
        if label == 'chorus': choruses_seen += 1; continue
        if (a, b) in leading:
            others = [sung[j][1] for a2, b2 in leading if (a2, b2) != (a, b) for j in range(a2, b2)]
            first = next((j for j in range(a, b) if any(same(sung[j][1], o) for o in others)), None)
            if first is not None:
                for j in range(first, b): labels[j] = 'pre'
        # A verse run between two choruses after the second chorus, with nothing repeated: bridge.
        if choruses_seen >= 2 and k + 1 < len(runs) and not any(count[j] > 1 for j in range(a, b)):
            for j in range(a, b): labels[j] = 'bridge'
    # Ends of blocks: an empty LRC line, else 4 s after the last line before a long gap.
    ends = {t for t, text in lyrics if not words(text)}
    parts = [{'t': 0.0, 'label': 'intro'}]
    for i, (t, _) in enumerate(sung):
        if i and t - sung[i - 1][0] > 12:
            end = min([e for e in ends if sung[i - 1][0] < e < t] or [sung[i - 1][0] + 4])
            parts.append({'t': end, 'label': 'inter'})
        parts.append({'t': t, 'label': labels[i]})
    last = sung[-1][0]
    end = min([e for e in ends if e > last] or [last + 4])
    if duration - end > 4: parts.append({'t': end, 'label': 'outro'})
    # Onto bars, drop parts shorter than two bars, merge equal neighbours.
    bar = bar_times[1] - bar_times[0] if len(bar_times) > 1 else 2.0
    snap = lambda t: min(bar_times, key=lambda b: abs(b - t)) if t > 0 else 0.0
    changes = []
    for part in parts:
        t = round(snap(part['t']), 3)
        if changes and changes[-1]['label'] == part['label']: continue
        if changes and changes[-1]['t'] >= t: changes[-1]['label'] = part['label']; continue
        changes.append({'t': t, 'label': part['label']})
    result = []
    for i, part in enumerate(changes):
        end = changes[i + 1]['t'] if i + 1 < len(changes) else duration
        if part['t'] > 0 and end - part['t'] < 2 * bar - 0.01: continue
        if result and result[-1]['label'] == part['label']: continue
        result.append(part)
    return result


def prepare(path, force=False):
    path = Path(path)
    target = path.with_suffix('.song.json')
    if target.exists() and not force:
        print(f'{target} exists, keeping it (--force rewrites it)'); return target
    duration, artist, title = probe(path)
    lrc_path, source = path.with_suffix('.lrc'), None
    if lrc_path.exists(): text = lrc_path.read_text(encoding='utf-8')
    else:
        if not title: title = re.sub(r'^\d+\s*-\s*', '', path.stem)
        text, source = lrclib(artist, title, duration)
        if text: lrc_path.write_text(text, encoding='utf-8')
    lyrics = [(round(t, 2), words_) for t, words_ in parse_lrc(text or '') if t < duration]
    print(f'{path.name}: {duration:.1f} s, {len(lyrics)} lyric lines' + (f' (LRCLIB {source})' if source else ''))
    low = onsets(envelope(path, 'lowpass=f=150'))
    high = onsets(envelope(path, 'highpass=f=1500', rate=8000))
    both = [a + b for a, b in zip(low, high)]
    period, phase = tempo(both)
    one = downbeat(low, period, phase)
    first = (phase + one * period) / FPS
    bpm = 60 * FPS / period
    bar = 4 * period / FPS
    bar_times = [first + k * bar for k in range(-1, int((duration - first) / bar) + 2) if first + k * bar >= 0]
    parts = sections(lyrics, duration, bar_times)
    cues = entries(group_bars(path, bar_times), bar_times, parts)
    song = {'title': title, 'artist': artist, 'duration': round(duration, 3), 'bpm': round(bpm, 3), 'first': round(first, 3),
            'offset': 0, 'lrclib': source,
            'sections': parts,
            # Build-up in intro and breaks: drums alone, then "bass", then "synth"; singing parts show everything.
            'cues': cues,
            'lyrics': [{'t': t, 'text': text} for t, text in lyrics]}
    # One part per line, the lyrics in one block, so a person can correct it.
    body = json.dumps(song, ensure_ascii=False, indent=1)
    target.write_text(body + '\n', encoding='utf-8')
    print(f'{target}: {bpm:.2f} BPM, first bar at {first:.2f} s, parts:',
          ', '.join(f"{p['label']} {int(p['t'] // 60)}:{p['t'] % 60:04.1f}" for p in song['sections']))
    print('  instruments come in:', ', '.join(f"{c['in']} {int(c['t'] // 60)}:{c['t'] % 60:04.1f}" for c in cues) or 'all from the start')
    return target


def selftest():
    lrc = '[00:01.00]A\n[00:10.50] Hello there (ooh)\n[01:02.25] Line two\n[01:03.00]\n'
    assert parse_lrc(lrc) == [(1.0, 'A'), (10.5, 'Hello there (ooh)'), (62.25, 'Line two'), (63.0, '')], parse_lrc(lrc)
    assert same('Yeah, Billie Jean is not my lover, uh', 'Billie Jean is not my lover')
    assert same('People always told me', 'People always told me "be careful of what you do')
    assert not same('Who will dance on the floor in the round?', "'Cause we danced on the floor in the round")
    # A click every 50 frames (120 BPM) with a stronger one every fourth beat from frame 30.
    onset = [0.0] * 6000
    for k, i in enumerate(range(30, 6000, 50)): onset[i] = 3.0 if k % 4 == 0 else 1.0
    period, phase = tempo(onset)
    assert abs(period - 50) < 0.05 and phase == 30, (period, phase)
    low = [x if x > 2 else 0 for x in onset]
    assert downbeat(low, period, phase) == 0
    # Verse, pre, chorus twice, a break, a bridge between choruses, chorus at the end.
    verse = lambda t, n: [(t + 3 * i, f'verse {n} line {w}') for i, w in enumerate(['one', 'two', 'three', 'four'])]
    pre = lambda t: [(t, 'people always told me'), (t + 3, 'be careful what you do')]
    chorus = lambda t: [(t, 'billie jean is not my lover'), (t + 3, 'the kid is not my son'), (t + 6, 'she says I am the one'), (t + 9, 'the kid is not my son')]
    lyrics = (verse(16, 'a') + pre(30) + chorus(36) + [(48, '')] + verse(50, 'b') + pre(64) + chorus(70) + [(82, '')]
              + chorus(100) + [(112, 'you know what you did'), (115, 'breaking my heart')] + chorus(118) + [(130, '')])
    bars = [2.0 * k for k in range(80)]
    parts = sections(lyrics, 150, bars)
    labels = [p['label'] for p in parts]
    assert labels == ['intro', 'verse', 'pre', 'chorus', 'verse', 'pre', 'chorus', 'inter', 'chorus', 'bridge', 'chorus', 'outro'], labels
    assert parts[1]['t'] == 16 and parts[3]['t'] == 36 and parts[7]['t'] == 82, parts
    # Bars of 2 s: drums alone, bass from bar 2, a synth from bar 4, singing from bar 6; a break at
    # bar 10 without a jump has everything from its first bar.
    bars = [2.0 * k for k in range(15)]
    levels = {'bass': [50, 50, 58, 58, 58, 58, 60, 60, 60, 60, 58, 58, 58, 58],
              'mid': [40, 40, 40, 40, 43, 43, 50, 50, 50, 50, 48, 48, 48, 48],
              'high': [50] * 14}
    parts = [{'t': 0, 'label': 'intro'}, {'t': 12, 'label': 'verse'}, {'t': 20, 'label': 'inter'}, {'t': 26, 'label': 'chorus'}]
    cues = entries(levels, bars, parts)
    assert cues == [{'t': 4.0, 'in': 'bass'}, {'t': 8.0, 'in': 'synth'}, {'t': 20.0, 'in': 'bass'}, {'t': 20.0, 'in': 'synth'}], cues
    # In a break the bass plays on and the synth comes back at bar 12.
    levels['mid'][12] = 52
    assert entries(levels, bars, parts)[2:] == [{'t': 20.0, 'in': 'bass'}, {'t': 24.0, 'in': 'synth'}], entries(levels, bars, parts)
    print('songprep selftest: ok')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['--selftest']: selftest()
    elif args and not args[0].startswith('-'): prepare(args[0], '--force' in args)
    else: print(__doc__.strip()); sys.exit(2)
