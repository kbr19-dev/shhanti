"""Generates TaPause's bundled ambient sounds (made by us, so they're free to ship).
Every signal is built to be exactly periodic over its loop length: noise is shaped with FFTs
(circular filtering) and events wrap around the loop end, so the files loop with no seam.
Usage: python3 dev/make-ambient.py [out_dir]   (needs numpy and ffmpeg)"""
import os, subprocess, sys, wave
import numpy as np

SR = 44100
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'sounds')
WAV_DIR = os.environ.get('WAV_DIR')  # optional: also keep WAVs (for testing with the sound model)
rng = np.random.default_rng(7)


def shaped_noise(n, shape):
    """Periodic noise of n samples whose amplitude spectrum is shape(freqs)."""
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = 1e-3
    spec *= shape(f)
    spec[0] = 0
    x = np.fft.irfft(spec, n)
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-12)


def smooth_periodic(n, cycles_max, rng_amp=1.0):
    """A slow, smooth random curve in [-1, 1] that repeats exactly over n samples."""
    t = np.arange(n) / n
    y = np.zeros(n)
    for k in range(1, cycles_max + 1):
        y += rng.uniform(0.3, 1.0) / k * np.sin(2 * np.pi * k * t + rng.uniform(0, 2 * np.pi))
    return rng_amp * y / np.max(np.abs(y))


def band(lo, hi, slope=0.0, order=2):
    """Soft band-pass with an optional spectral tilt (slope in dB/octave from 1 kHz)."""
    def shape(f):
        hp = 1 / np.sqrt(1 + (lo / f) ** (2 * order))
        lp = 1 / np.sqrt(1 + (f / hi) ** (2 * order))
        tilt = (f / 1000.0) ** (slope / 6.02)
        return hp * lp * tilt
    return shape


def add_wrapped(buf, start, sig):
    n = len(buf)
    idx = (start + np.arange(len(sig))) % n
    np.add.at(buf, idx, sig)


def circ_convolve(x, ir):
    n = len(x)
    return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(ir, n), n)


def stereo(l, r):
    return np.stack([l, r], axis=1)


def normalise(x, rms_db):
    rms = np.sqrt(np.mean(x ** 2))
    y = x * (10 ** (rms_db / 20) / rms)
    peak = np.max(np.abs(y))
    if peak > 0.89:  # keep headroom for the codec
        y *= 0.89 / peak
    return y


# ---------------------------------------------------------------- sounds
def brown_noise():
    n = 40 * SR
    shape = band(25, 5000, slope=-6.0, order=1)  # 1/f amplitude = brown noise, softened at both ends
    common = shaped_noise(n, shape)
    l = common + 0.55 * shaped_noise(n, shape)
    r = common + 0.55 * shaped_noise(n, shape)
    return stereo(l, r), -23


def rain(bed=0.12, fine=160, mid=160, plinks=12):
    n = 60 * SR
    out = np.zeros((n, 2))
    # a soft bed of distant rain, gently swelling
    swell = 1 + 0.2 * smooth_periodic(n, 6)
    for ch in range(2):
        out[:, ch] += bed * shaped_noise(n, band(900, 7000, slope=-3.0)) * swell
        out[:, ch] += 0.18 * shaped_noise(n, band(40, 350, slope=-6.0, order=1))  # low rumble
    # dense patter: many short, bright drop impacts
    def drops(rate, dur_ms, level, bright):
        for _ in range(int(n / SR * rate)):
            dur = max(8, int(SR * rng.uniform(*dur_ms) / 1000))
            env = np.exp(-np.arange(dur) / (dur / 5))
            burst = rng.standard_normal(dur) * env * rng.lognormal(level, 0.7)
            for _ in range(bright):
                burst = np.diff(burst, prepend=0)
            pan = rng.uniform(0.1, 0.9)
            start = rng.integers(0, n)
            add_wrapped(out[:, 0], start, burst * (1 - pan))
            add_wrapped(out[:, 1], start, burst * pan)
    drops(fine, (1, 5), -2.2, 1)    # fine drops
    drops(mid, (6, 18), -2.6, 0)    # drops on leaves and the ground
    # closer "plinks" on water and hard surfaces
    for _ in range(int(n / SR * plinks)):
        dur = int(SR * 0.04)
        t = np.arange(dur) / SR
        f = rng.uniform(1500, 4200) * np.exp(-t * 22)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 120) * rng.uniform(0.05, 0.16)
        pan = rng.uniform(0.15, 0.85)
        start = rng.integers(0, n)
        add_wrapped(out[:, 0], start, s * (1 - pan))
        add_wrapped(out[:, 1], start, s * pan)
    return out, -24


def ocean():
    n = 72 * SR
    lengths = rng.uniform(7.5, 11.5, 8)
    lengths *= (n / SR) / lengths.sum()
    dark = [shaped_noise(n, band(60, 900, slope=-3.0)) for _ in range(2)]
    bright = [shaped_noise(n, band(300, 7000, slope=-1.5)) for _ in range(2)]
    env_dark = np.zeros(n)
    env_bright = np.zeros(n)
    pans = []
    t0 = 0.0
    for length in lengths:
        m = int(length * SR * 1.6)  # each wave's tail overlaps the next
        t = np.arange(m) / SR
        rise = rng.uniform(2.6, 3.6)
        crash = np.where(t < rise, (t / rise) ** 2.2, np.exp(-(t - rise) / rng.uniform(1.8, 2.8)))
        wash = np.where(t < rise, (t / rise) ** 3, np.exp(-(t - rise) / rng.uniform(3.0, 4.5)))
        start = int(t0 * SR)
        add_wrapped(env_bright, start, crash * rng.uniform(0.75, 1.0))
        add_wrapped(env_dark, start, 0.35 + 0.65 * wash)
        pans.append((start, m, rng.uniform(-0.35, 0.35)))
        t0 += length
    env_dark = 0.25 + env_dark / env_dark.max()
    env_bright = 0.04 + env_bright / env_bright.max()
    pan = np.zeros(n)
    for start, m, p in pans:
        w = np.sin(np.linspace(0, np.pi, m)) ** 2
        add_wrapped(pan, start, w * p)
    l = (dark[0] * env_dark * 0.7 + bright[0] * env_bright) * (1 - 0.5 * pan)
    r = (dark[1] * env_dark * 0.7 + bright[1] * env_bright) * (1 + 0.5 * pan)
    return stereo(l, r), -24


def singing_bowl():
    loop = 60
    n = loop * SR
    t = np.arange(n) / SR
    q = lambda f: round(f * loop) / loop  # whole cycles per loop, so the tone repeats exactly
    f0 = 174.0
    partials = [(1.0, 1.0), (2.71, 0.42), (5.15, 0.16), (8.43, 0.05)]
    l = np.zeros(n)
    r = np.zeros(n)
    # gentle strikes every 15 s; each decays slowly and wraps around the loop
    strike_env = np.zeros(n)
    for k in range(4):
        m = int(SR * 30)
        tt = np.arange(m) / SR
        add_wrapped(strike_env, int((k * 15 + rng.uniform(-1, 1)) * SR), np.exp(-tt / 9.0) * (1 - np.exp(-tt / 0.05)))
    for i, (ratio, amp) in enumerate(partials):
        fa = q(f0 * ratio)
        beat = q(0.6 + 0.35 * i)  # a near-unison pair gives the slow "wah" of a bowl
        decay_mix = 0.55 + 0.45 * strike_env ** (1 + i * 0.6)
        lfo = 1 + 0.08 * np.sin(2 * np.pi * q(0.05 * (i + 1)) * t + i)
        ph = rng.uniform(0, 2 * np.pi, 2)
        tone = np.sin(2 * np.pi * fa * t + ph[0]) + 0.6 * np.sin(2 * np.pi * (fa + beat) * t + ph[1])
        l += amp * tone * decay_mix * lfo
        r += amp * np.roll(tone, int(SR * 0.0007 * (i + 1))) * decay_mix * lfo
    # a breath of air under the tone
    air = 0.02
    l += air * shaped_noise(n, band(150, 2000, slope=-3.0))
    r += air * shaped_noise(n, band(150, 2000, slope=-3.0))
    return stereo(l, r), -24


def bird_call(kind):
    if kind == 'whistle':
        notes = []
        for k in range(rng.integers(2, 5)):
            d = rng.uniform(0.12, 0.2)
            tt = np.arange(int(d * SR)) / SR
            f = np.linspace(rng.uniform(2300, 2900), rng.uniform(3100, 3700), len(tt))
            s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / d) ** 2
            notes.append(np.concatenate([s, np.zeros(int(rng.uniform(0.08, 0.16) * SR))]))
        return np.concatenate(notes)
    if kind == 'warble':
        # a slow up-and-down song phrase (a fast trill sounds like a buzzer to the sound model)
        notes = []
        for k in range(rng.integers(3, 6)):
            d = rng.uniform(0.09, 0.16)
            tt = np.arange(int(d * SR)) / SR
            fc = rng.uniform(2000, 3400)
            f = fc + rng.uniform(250, 500) * np.sin(np.pi * tt / d)
            notes.append(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / d) ** 2)
            notes.append(np.zeros(int(rng.uniform(0.04, 0.09) * SR)))
        return np.concatenate(notes)
    # two soft falling notes
    out = []
    for f1 in (rng.uniform(1500, 1800), rng.uniform(1200, 1400)):
        d = 0.32
        tt = np.arange(int(d * SR)) / SR
        f = f1 * (1 - 0.06 * tt / d)
        out.append(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / d) ** 2)
        out.append(np.zeros(int(0.12 * SR)))
    return np.concatenate(out)

# (Forest was removed in 1.2.0: its birds made the tutor ignore real birds.)

SOUNDS = {'rain': rain, 'ocean': ocean, 'brown-noise': brown_noise, 'singing-bowl': singing_bowl}


def write_wav(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in SOUNDS.items():
        x, rms_db = fn()
        x = normalise(x, rms_db)
        tmp = os.path.join(WAV_DIR or OUT, f'{name}.wav')
        write_wav(tmp, x)
        ogg = os.path.join(OUT, f'{name}.ogg')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libvorbis', '-q:a', '2', ogg], check=True)
        if not WAV_DIR:
            os.remove(tmp)
        print(f'{name}: {len(x) / SR:.0f} s, {os.path.getsize(ogg) / 1e6:.2f} MB')
