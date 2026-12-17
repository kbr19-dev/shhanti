#!/usr/bin/env python3
"""Builds the fixed benchmark set in dev/benchmark/ from ESC-50 (github.com/karolpiczak/ESC-50).

Usage:  python3 -I dev/benchmark/make-benchmark.py <download-folder>
  <download-folder> holds the downloads (ESC-50's list, license and the chosen WAVs); keep it outside
  the project. Running again reuses what's already there.

For each of Shhanti's sound labels that ESC-50 covers, it picks 2 clips (one from each ESC-50 class when
a label covers two), using only clips whose own license is CC0 or CC-BY (so they can be used for any
purpose, with credit). Each clip becomes the loudest 3 seconds, mono, 16 kHz, 16-bit: the same length,
rate and downsampling (a plain average) as the clips Shhanti cuts during a session (js/clip-capture.js).
Writes clips/<id>.wav and clips.json (the answer and the credit for every clip).
Standard library only.
"""
import array, json, math, os, re, sys, urllib.request, wave

RAW = 'https://raw.githubusercontent.com/karolpiczak/ESC-50/master'
HERE = os.path.dirname(os.path.abspath(__file__))
# The clips ship with the extension, for the Validate AI models page (validate.html).
OUT_DIR = os.path.join(HERE, '..', '..', 'benchmark')
OUT_RATE, OUT_SEC, PER_LABEL = 16000, 3.0, 2

# Shhanti label -> the ESC-50 classes it is made from (one clip from each when there are two).
LABELS = {
    'dog': ['dog'], 'rooster': ['rooster', 'hen'], 'cat': ['cat'], 'crow': ['crow'],
    'birds': ['chirping_birds'], 'insects': ['insects', 'crickets'], 'animal': ['cow', 'frog'],
    'horn': ['car_horn'], 'train': ['train'], 'plane': ['airplane'], 'helicopter': ['helicopter'],
    'siren': ['siren'], 'door': ['door_wood_creaks'], 'knock': ['door_wood_knock'],
    'water': ['water_drops', 'pouring_water'], 'typing': ['keyboard_typing'],
    'appliance': ['washing_machine', 'vacuum_cleaner'], 'clock': ['clock_tick'], 'alarm': ['clock_alarm'],
    'construction': ['chainsaw', 'hand_saw'], 'bang': ['glass_breaking'], 'bells': ['church_bells'],
    'fireworks': ['fireworks'], 'laughter': ['laughing'], 'clapping': ['clapping'], 'cough': ['coughing'],
    'sneeze': ['sneezing'], 'breathing': ['breathing'], 'snoring': ['snoring'], 'baby': ['crying_baby'],
    'footsteps': ['footsteps'], 'rain': ['rain'], 'thunder': ['thunderstorm'], 'wind': ['wind'],
}
MIN_DB = -45  # a clip whose loudest 3 s is quieter than this is skipped (mostly silence)


def fetch(url, path):
    if not os.path.exists(path):
        with urllib.request.urlopen(url, timeout=60) as r, open(path + '.part', 'wb') as f:
            f.write(r.read())
        os.replace(path + '.part', path)
    return path


def licenses(text):
    """ESC-50's LICENSE file: '- [1-100032-A.ogg]: clip derived from NAME (URL) by AUTHOR [CC0]'."""
    out = {}
    for m in re.finditer(r'^- \[([\w-]+)\.ogg\]: clip derived from (.*) \((http[^)]*)\) by (.*) \[([^\]]+)\]\s*$', text, re.M):
        out[m[1]] = {'title': m[2], 'url': m[3], 'author': m[4], 'license': m[5]}
    return out


def read_wav(path):
    with wave.open(path) as w:
        assert w.getsampwidth() == 2 and w.getnchannels() == 1, path
        rate = w.getframerate()
        a = array.array('h', w.readframes(w.getnframes()))
    if sys.byteorder == 'big':
        a.byteswap()
    return [x / 32768 for x in a], rate


def loudest(samples, rate, sec):
    """The loudest `sec` seconds, found in 0.1 s steps. Returns (samples, dB of that window)."""
    block = rate // 10
    energy = [sum(x * x for x in samples[i:i + block]) for i in range(0, len(samples) - block + 1, block)]
    n = int(sec * 10)
    if len(energy) <= n:
        start = 0
    else:
        sums = [sum(energy[:n])]
        for i in range(1, len(energy) - n + 1):
            sums.append(sums[-1] - energy[i - 1] + energy[i + n - 1])
        start = max(range(len(sums)), key=sums.__getitem__)
    win = samples[start * block:start * block + int(sec * rate)]
    db = 20 * math.log10(math.sqrt(sum(x * x for x in win) / max(1, len(win))) + 1e-9)
    return win, db, start / 10


def resample(x, src, dst):
    """The same plain average as js/clip-capture.js resample()."""
    ratio = src / dst
    out = []
    for i in range(int(len(x) / ratio)):
        a = int(i * ratio)
        b = min(len(x), max(a + 1, int((i + 1) * ratio)))
        out.append(sum(x[a:b]) / (b - a))
    return out


def write_wav(path, samples, rate):
    a = array.array('h', (int(max(-1, min(1, s)) * (32768 if s < 0 else 32767)) for s in samples))
    if sys.byteorder == 'big':
        a.byteswap()
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(a.tobytes())


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    dl = os.path.abspath(sys.argv[1])
    os.makedirs(os.path.join(dl, 'audio'), exist_ok=True)
    meta = fetch(f'{RAW}/meta/esc50.csv', os.path.join(dl, 'esc50.csv'))
    lic = licenses(open(fetch(f'{RAW}/LICENSE', os.path.join(dl, 'LICENSE')), encoding='utf-8').read())
    with open(meta, encoding='utf-8') as f:
        head = f.readline().strip().split(',')
        rows = [dict(zip(head, line.strip().split(','))) for line in f if line.strip()]
    by_class = {}
    for r in sorted(rows, key=lambda r: (int(r['fold']), r['filename'])):
        info = lic.get(r['filename'].rsplit('-', 1)[0])
        if info and info['license'] in ('CC0', 'CC-BY'):
            by_class.setdefault(r['category'], []).append((r, info))

    clips_dir = os.path.join(OUT_DIR, 'clips')
    os.makedirs(clips_dir, exist_ok=True)
    for old in os.listdir(clips_dir):
        if old.endswith('.wav'):
            os.remove(os.path.join(clips_dir, old))
    out, skipped = [], []
    for label, classes in LABELS.items():
        # Take clips in turn from each class, each from a different ESC-50 fold where possible.
        queues = {c: list(by_class.get(c, [])) for c in classes}
        got, folds = [], set()
        while len(got) < PER_LABEL and any(queues.values()):
            for c in classes:
                if len(got) >= PER_LABEL or not queues[c]:
                    continue
                pick = next((x for x in queues[c] if x[0]['fold'] not in folds), queues[c][0])
                queues[c].remove(pick)
                r, info = pick
                src = fetch(f"{RAW}/audio/{r['filename']}", os.path.join(dl, 'audio', r['filename']))
                samples, rate = read_wav(src)
                win, db, at = loudest(samples, rate, OUT_SEC)
                if db < MIN_DB:
                    skipped.append(f"{r['filename']} ({db:.0f} dB)")
                    continue
                cid = f"{label}-{len(got) + 1}"
                write_wav(os.path.join(clips_dir, f'{cid}.wav'), resample(win, rate, OUT_RATE), OUT_RATE)
                folds.add(r['fold'])
                got.append({
                    'id': cid, 'file': f'clips/{cid}.wav', 'answer': [label], 'seconds': OUT_SEC, 'db': round(db),
                    'source': {'set': 'ESC-50', 'file': r['filename'], 'class': r['category'], 'fold': int(r['fold']),
                               'fromSec': at, 'title': info['title'], 'url': info['url'], 'author': info['author'],
                               'license': info['license']},
                })
        if len(got) < PER_LABEL:
            print(f'warning: only {len(got)} clip(s) for {label}', file=sys.stderr)
        out.extend(got)
    with open(os.path.join(OUT_DIR, 'clips.json'), 'w', encoding='utf-8') as f:
        json.dump({
            'name': 'Shhanti benchmark v1',
            'note': 'Built by dev/benchmark/make-benchmark.py from ESC-50. One known answer per clip (a Shhanti sound label). '
                    'Every clip: the loudest 3 s, mono, 16 kHz. Only clips licensed CC0 or CC-BY; credits below.',
            'clips': out,
        }, f, indent=1, ensure_ascii=False)
        f.write('\n')
    with open(os.path.join(OUT_DIR, 'CREDITS.md'), 'w', encoding='utf-8') as f:
        f.write('# Benchmark clip credits\n\n'
                'Made by `make-benchmark.py` (don\'t edit by hand). Every clip is the loudest 3 seconds of an ESC-50 clip '
                '(K. J. Piczak, "ESC: Dataset for Environmental Sound Classification", ACM Multimedia 2015, '
                'https://github.com/karolpiczak/ESC-50), converted to mono 16 kHz. ESC-50 clips are themselves cut '
                'from recordings on Freesound; only recordings licensed CC0 or CC-BY are used here.\n'
                'CC-BY: https://creativecommons.org/licenses/by/3.0/ · CC0: https://creativecommons.org/publicdomain/zero/1.0/\n\n'
                '| Clip | ESC-50 file | Original recording | By | License |\n|---|---|---|---|---|\n')
        for c in out:
            s = c['source']
            title = s['title'].replace('|', '/')
            f.write(f"| {c['id']} | {s['file']} | [{title}]({s['url']}) | {s['author'].replace('|', '/')} | {s['license']} |\n")
    print(f'{len(out)} clips for {len(LABELS)} labels in {clips_dir}')
    if skipped:
        print('skipped (too quiet):', ', '.join(skipped))


if __name__ == '__main__':
    main()
