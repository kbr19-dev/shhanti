"""The 45-second promo: the Validate AI models page, from the recording of a run.

  python3 dev/video/promo.py [out.mp4]

Model A (gemini-3.8-flash) never answered in this recording, so its column is cut out: the promo
shows YAMNet (on the laptop) against Model B (gemini-3.5-flash-lite).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vidkit import *  # noqa: E402,F403

SRC = '/home/kbr/2026-12-17 19-19-03.mp4'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/kbr/Videos/shhanti-promo-validate-ai.mp4'
PAGE = (245, 240, 237)  # the recording's page colour
XF = 0.5  # crossfade between scenes, seconds

src = Source(SRC)
BOWL = os.path.join(REPO, 'sounds', 'singing-bowl.ogg')

f_title = font('serif', 66, 'Regular')
f_sub = font('sans', 24, 'Medium')
f_cap = font('sans', 28, 'SemiBold')
f_eye = font('sans', 20, 'SemiBold')
f_end = font('serif', 52, 'Regular')
f_end2 = font('sans', 24, 'Regular')

ORB = orb(150)


def caption(img, text, y=640, alpha=1.0):
    p, pad = pill(text, f_cap)
    return paste(img, p, (W / 2 - p.width / 2, y - pad), alpha)


def eyebrow(img, text, y=46, alpha=1.0):
    d = ImageDraw.Draw(img)
    d.text((W / 2, y), text.upper(), font=f_eye, fill=CLAY_DEEP, anchor='mm')
    return img


# ---------- scenes: each is (duration, function(i, n) -> generator of frames) ----------

def title_card(dur):
    n = round(dur * FPS)
    bg = background('paper')
    for i in range(n):
        t = i / FPS
        img = bg.copy()
        s = 1 + 0.04 * math.sin(t * 1.6)
        o = ORB.resize((round(ORB.width * s), round(ORB.height * s)))
        img = paste(img, o, (W / 2 - o.width / 2, 215 - o.height / 2), ease(t / 0.8))
        d = ImageDraw.Draw(img)
        a = ease((t - 0.4) / 0.8)
        col = tuple(round(lerp(PAPER[k], INK[k], a)) for k in range(3))
        d.text((W / 2, 410), 'Which AI hears a sound best?', font=f_title, fill=col, anchor='mm')
        a2 = ease((t - 1.0) / 0.8)
        col2 = tuple(round(lerp(PAPER[k], MUTED[k], a2)) for k in range(3))
        d.text((W / 2, 480), 'Shhanti  ·  Validate AI models', font=f_sub, fill=col2, anchor='mm')
        yield img


def page_top(dur):
    """The top of the page: the R&D note and the four assignment tasks."""
    a, b = (100, 70, 1180, 677.5), (190, 230, 1070, 725)
    n = round(dur * FPS)
    for i, img in enumerate(src.frames(0.2, 0.2 + dur)):
        img = zoom(img, lerp(a, b, ease(i / n)))
        yield caption(img, 'Four assignment tasks, one page', alpha=ease((i / FPS - 0.3) / 0.4))


def pick_models(dur):
    """Choose the two models, and the run settings (the page holds still from 6 to 8.8 s)."""
    a, b = (150, 170, 1130, 721), (190, 200, 1090, 706)
    n = round(dur * FPS)
    for i, img in enumerate(src.frames(6.0, 6.0 + dur)):
        img = zoom(img, lerp(a, b, ease(i / n)))
        yield caption(img, 'Pick two Gemini models', alpha=ease((i / FPS - 0.25) / 0.35))


def press_run(dur):
    for i, img in enumerate(src.frames(12.6, 12.6 + dur)):
        img = zoom(img, (190, 75, 1090, 581))
        yield caption(img, 'Press Run: each clip goes to all three', alpha=ease((i / FPS - 0.2) / 0.35))


def cards(t0, dur, top, bottom, label, captions):
    """All three cards as they are on the page: YAMNet, Model A, Model B."""
    box = (200, top, 1068, bottom)
    h = min(520, round((bottom - top) * 1180 / (box[2] - box[0])))
    scale = h / (bottom - top)
    w = round((box[2] - box[0]) * scale)
    x0, y0 = (W - w) // 2, 92
    sx = lambda x: x0 + (x - box[0]) * scale  # noqa: E731  page x -> frame x
    for i, img in enumerate(src.frames(t0, t0 + dur)):
        t = i / FPS
        out = Image.new('RGB', (W, H), PAGE)
        out.paste(img.resize((w, h), Image.BICUBIC, box=box), (x0, y0))
        d = ImageDraw.Draw(out)
        d.text(((sx(200) + sx(488)) / 2, 60), 'ON THE LAPTOP', font=f_eye, fill=SAGE_DEEP, anchor='mm')
        d.text(((sx(494) + sx(1068)) / 2, 60), 'TWO GEMINI MODELS, THROUGH YOUR KEY', font=f_eye, fill=CLAY_DEEP, anchor='mm')
        d.text((W / 2, 24), label, font=f_eye, fill=MUTED, anchor='mm')
        for (a, b, text) in captions:
            if a <= t < b:
                al = min(ease((t - a) / 0.35), ease((b - t) / 0.35))
                out = caption(out, text, y=640, alpha=al)
        yield out


def table(dur):
    """The clip-by-clip table, all three columns."""
    comp = src.frame(141.5).crop((204, 155, 1064, 493))
    n = round(dur * FPS)
    for i in range(n):
        t = i / FPS
        s = 1.38 + 0.05 * ease(i / n)
        cw, ch = round(comp.width * s), round(comp.height * s)
        out = Image.new('RGB', (W, H), PAGE)
        out.paste(comp.resize((cw, ch), Image.BICUBIC), ((W - cw) // 2, 330 - ch // 2))
        out = eyebrow(out, 'Clip by clip  ·  6 clips with known answers', y=40)
        out = caption(out, 'YAMNet 6 of 6  ·  Flash-Lite 4 of 6  ·  3.8 Flash no answer in 20 s', y=640, alpha=ease((t - 0.4) / 0.4))
        yield out


def end_card(dur):
    n = round(dur * FPS)
    bg = background('paper')
    for i in range(n):
        t = i / FPS
        img = bg.copy()
        s = 1 + 0.04 * math.sin(t * 1.6)
        o = ORB.resize((round(ORB.width * s * 0.8), round(ORB.height * s * 0.8)))
        img = paste(img, o, (W / 2 - o.width / 2, 200 - o.height / 2))
        d = ImageDraw.Draw(img)
        a = ease((t - 0.2) / 0.7)
        d.text((W / 2, 380), 'Meditation stays on your laptop.', font=f_end, fill=tuple(round(lerp(PAPER[k], INK[k], a)) for k in range(3)), anchor='mm')
        a2 = ease((t - 0.8) / 0.7)
        d.text((W / 2, 448), 'AI models are tested on their own page, for research.', font=f_end2, fill=tuple(round(lerp(PAPER[k], INK_SOFT[k], a2)) for k in range(3)), anchor='mm')
        a3 = ease((t - 1.4) / 0.7)
        d.text((W / 2, 540), 'SHHANTI  ·  NOISE-AWARE MEDITATION', font=f_eye, fill=tuple(round(lerp(PAPER[k], SAGE_DEEP[k], a3)) for k in range(3)), anchor='mm')
        yield img


SCENES = [
    # (duration, generator, source audio: (src start, gain) or None)
    (3.5, lambda d: title_card(d), None),
    (3.5, lambda d: page_top(d), None),
    (3.0, lambda d: pick_models(d), None),
    (2.6, lambda d: press_run(d), None),
    (12.5, lambda d: cards(16.0, d, 222, 601, 'CLIP 1 OF 6  ·  A DOG BARKING', [
        (0.6, 4.6, 'YAMNet answers on the laptop in 34 ms'),
        (4.6, 8.4, "Flash-Lite's reply streams in as JSON"),
        (8.4, 12.2, '3.8 Flash: still waiting for its first word'),
    ]), ('dog', 15.2)),
    (9.0, lambda d: cards(42.0, d, 178, 585, 'CLIP 2 OF 6  ·  A ROOSTER', [
        (0.5, 4.6, 'Every reply is checked against the schema'),
        (4.6, 8.8, 'Valid JSON, but it heard a siren'),
    ]), ('rooster', 34.6)),
    (8.5, lambda d: table(d), None),
    (5.0, lambda d: end_card(d), None),
]


def build():
    starts, t = [], 0.0
    for k, (dur, _, _) in enumerate(SCENES):
        starts.append(t)
        t += dur - (XF if k < len(SCENES) - 1 else 0)
    total = t
    print(f'promo: {total:.1f} s')

    # ---- sound ----
    mix = silence(total + 0.1)
    bowl = load_audio(BOWL)
    bed_gain = db_to_gain(-12)
    k = 0.0
    while k < total:
        mix_into(mix, bowl, k, gain=bed_gain, fade_in=1.5 if k == 0 else 0, dur=min(len(bowl) / RATE, total - k))
        k += len(bowl) / RATE
    # fade the bed out over the last 2 s
    n0 = round((total - 2) * RATE)
    for i in range(n0, len(mix)):
        mix[i] *= max(0.0, 1 - (i - n0) / (2 * RATE))
    rec = src.audio()
    for (dur, _, sound), st in zip(SCENES, starts):
        if sound:
            name, at = sound
            # the clip as it played aloud (lead in a moment before the scene's visuals)
            mix_into(mix, rec, st + 0.3, gain=1.0, start=at, dur=min(5.5, dur - 0.6), fade_in=0.15, fade_out=0.6)
    peak_normalise(mix, -1.5)
    wav = os.path.join(CACHE, 'promo.wav')
    write_wav(wav, mix, total)

    # ---- pictures ----
    out = Writer(OUT, wav)
    gens = [None] * len(SCENES)
    frames_total = round(total * FPS)
    for f in range(frames_total):
        t = f / FPS
        active = []
        for k, (dur, make, _) in enumerate(SCENES):
            if starts[k] <= t < starts[k] + dur:
                if gens[k] is None:
                    gens[k] = make(dur)
                img = next(gens[k], None)
                if img is not None:
                    active.append((k, img))
        if len(active) == 1:
            frame = active[0][1]
        else:
            (k0, a), (k1, b) = active[0], active[-1]
            frame = fade(a, b, (t - starts[k1]) / XF)
        out.add(frame)
        if f % 150 == 0:
            print(f'  {t:5.1f} s', flush=True)
    out.finish()
    print('wrote', OUT)


if __name__ == '__main__':
    build()
