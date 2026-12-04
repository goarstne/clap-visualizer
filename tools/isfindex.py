#!/usr/bin/env python3
"""Writes web/isf/index.json from the ISF generators (*.fs) in web/isf/ for web/viz.js.

Supported: several passes with render targets (persistent too), inputs of type float, long, bool, event, color,
point2D, audio and audioFFT. Anything else (image filters, image inputs) is listed and left out.
Usage: tools/isfindex.py [folder]      default: web/isf next to this script's parent
"""
import json, os, re, sys

OK = {'float', 'long', 'bool', 'event', 'color', 'point2D', 'audio', 'audioFFT'}

def header(text):
    m = re.search(r'/\*\s*(\{.*?\})\s*\*/', text, re.S)
    if not m:
        raise ValueError('no JSON header')
    return json.loads(m.group(1))

def index(folder):
    out, skipped = [], []
    for file in sorted(os.listdir(folder)):
        if not file.lower().endswith('.fs'):
            continue
        text = open(os.path.join(folder, file), encoding='utf-8', errors='replace').read()
        try:
            meta = header(text)
        except ValueError as error:
            skipped.append((file, str(error))); continue
        except json.JSONDecodeError as error:
            skipped.append((file, 'bad JSON header: %s' % error)); continue
        inputs = meta.get('INPUTS', [])
        passes = meta.get('PASSES', [])
        bad = sorted({i.get('TYPE') for i in inputs} - OK)
        if bad:
            skipped.append((file, 'input type %s' % ', '.join(map(str, bad)))); continue
        if 'Filter' in meta.get('CATEGORIES', []) or '#version' in text:
            skipped.append((file, 'filter or own #version')); continue
        keep = ('NAME', 'TYPE', 'DEFAULT')
        out.append({'name': os.path.splitext(file)[0].replace('_', ' '), 'credit': meta.get('CREDIT', ''),
                    'inputs': [{k: i[k] for k in keep if k in i} for i in inputs],
                    'passes': [{k: v for k, v in p.items() if k in ('TARGET', 'PERSISTENT', 'FLOAT', 'WIDTH', 'HEIGHT')} for p in passes], 'source': text})
    return out, skipped

if __name__ == '__main__':
    folder = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'isf')
    os.makedirs(folder, exist_ok=True)
    entries, skipped = index(folder)
    with open(os.path.join(folder, 'index.json'), 'w') as f:
        json.dump(entries, f)
    print('isf: %d shaders indexed' % len(entries))
    for file, why in skipped:
        print('isf: skipped %s (%s)' % (file, why), file=sys.stderr)
