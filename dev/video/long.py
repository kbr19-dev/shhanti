"""The long walkthrough (about 2 to 2.5 minutes): the first version, the check-in and Settings,
a real 10-minute session (compressed), the Validate AI models page, and the close.

  python3 dev/video/long.py [out.mp4]

The narration comes from dev/video/vo/<id>.mp3 (make-vo.py). Lines not made yet are timed from an
estimate and left silent, and the file is named …-draft.mp4, to check the pictures and timing.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vidkit import *  # noqa: E402,F403
import promo as P  # noqa: E402  the Validate AI models shots

SESSION = Source('/home/kbr/2026-12-17 21-36-08.mp4')
OLD = Source("/home/kbr/Downloads/Can't Find Silence_ Meditate With It _ Shhanti, the Meditation Guide That Listens.mp4")
SHOTS = os.path.join(CACHE, 'shots')
VO_DIR = os.path.join(HERE, 'vo')
XF = 0.5

LINES = {ln['id']: ln['text'] for ln in json.load(open(os.path.join(HERE, 'vo-lines.json')))['lines']}
VO = {}
for vid in LINES:
    f = os.path.join(VO_DIR, f'{vid}.mp3')
    VO[vid] = load_audio(f) if os.path.exists(f) else None
DRAFT = any(v is None for v in VO.values())
OUT = sys.argv[1] if len(sys.argv) > 1 else f"/home/kbr/Videos/shhanti-walkthrough{'-draft' if DRAFT else ''}.mp4"


def vo_len(vid):
    return len(VO[vid]) / RATE if VO[vid] is not None else len(LINES[vid]) / 13.5


f_big = font('serif', 64)
f_big_i = font('serif-italic', 54)
f_eye = font('sans', 20, 'SemiBold')
f_cap = font('sans', 28, 'SemiBold')
f_tag = font('sans', 26, 'Regular')
ORB = orb(170)


def caption(img, text, alpha=1.0, y=640, dark=False):
    if dark:
        p, pad = pill(text, f_cap, fg=DUSK_INK, bg=(52, 46, 42, 235))
    else:
        p, pad = pill(text, f_cap)
    return paste(img, p, (W / 2 - p.width / 2, y - pad), alpha)


def tag(img, text, alpha=1.0, dark=False):
    """A small label at the top left, like an eyebrow."""
    p, pad = pill(text.upper(), f_eye, fg=CLAY_DEEP if not dark else (226, 184, 150), bg=CLAY_WASH if not dark else (52, 46, 42), pad=(16, 8), shadow=0)
    return paste(img, p, (40, 34), alpha)


def timed(t, a, b, ramp=0.35):
    return min(ease((t - a) / ramp), ease((b - t) / ramp)) if a <= t <= b else 0.0


# ---------- shots ----------

def footage(src, t0, dur, a=(0, 0, W, H), b=None, src_end=None, overlay=None):
    """A stretch of a recording, zooming from box a to box b. Stops at src_end and holds that frame."""
    b = b or a
    n = round(dur * FPS)
    take = dur if src_end is None else min(dur, src_end - t0)
    last = None
    gen = src.frames(t0, t0 + take)
    for i in range(n):
        img = next(gen, None)
        if img is None:
            img = last
        last = img
        out = zoom(img, lerp(a, b, ease(i / max(1, n - 1))))
        if overlay:
            out = overlay(out, i / FPS)
        yield out


def still(img, dur, a, b, overlay=None):
    n = round(dur * FPS)
    for i in range(n):
        out = zoom(img, lerp(a, b, ease(i / max(1, n - 1))))
        if overlay:
            out = overlay(out, i / FPS)
        yield out


def shot(name):
    return Image.open(os.path.join(SHOTS, f'{name}.png')).convert('RGB').resize((W, H), Image.LANCZOS)


ORB_BOX = (240, 85, 1040, 535)  # the session's orb, without its caption line


def opening(dur):
    def over(img, t):
        d = ImageDraw.Draw(img)
        a1, a2 = ease((t - 0.8) / 0.8), ease((t - 3.2) / 0.8)
        d.text((W / 2, 600), "Can't find silence?", font=f_big, fill=tuple(round(lerp(DUSK[k], DUSK_INK[k], a1)) for k in range(3)), anchor='mm')
        d.text((W / 2, 672), 'Meditate with it.', font=f_big_i, fill=tuple(round(lerp(DUSK[k], CLAY[k], a2)) for k in range(3)), anchor='mm')
        return img
    # the orb alone (sound check over); the box crops out the caption line
    return footage(SESSION, 40.0, dur, (200, 40, 1080, 535), (300, 120, 980, 502.5), overlay=over)


def old_version(dur):
    frames = [OLD.frame(t) for t in (24.5, 72.5, 128.5)]
    per = dur / 3
    for img in frames:
        yield from still(img, per, (0, 0, W, H), (40, 22.5, W - 40, H - 22.5), overlay=lambda o, t: tag(o, 'The first version', dark=True))


def now_design(dur):
    def over(out, t):
        return tag(out, 'Now', alpha=ease(t / 0.5))
    return still(shot('tour'), dur, (0, 0, W, H), (60, 20, 1220, 672.5), overlay=over)


def checkin(dur):
    def over(out, t):
        out = tag(out, 'The check-in')
        return caption(out, "Today's practice: goal, length, background sound", alpha=timed(t, 0.5, dur - 0.2))
    return still(shot('checkin'), dur, (0, 0, W, H), (330, 40, 1270, 568.75), overlay=over)


def settings(dur):
    def over(out, t):
        out = tag(out, 'Settings')
        return caption(out, 'Chosen once: voice, listening, workday bells', alpha=timed(t, 0.4, dur - 0.2))
    return still(shot('settings'), dur, (0, 0, W, H), (40, 0, 1280, 697.5), overlay=over)


def start_popup(dur):
    def over(out, t):
        return caption(out, 'Meditate, from the toolbar', alpha=timed(t, 0.3, dur))
    return footage(SESSION, 2.3, dur, (600, 55, 1270, 431.9), (640, 60, 1260, 408.75), overlay=over)


def start_begin(dur):
    def over(out, t):
        return caption(out, 'Pick a practice, then Begin', alpha=timed(t, 0.2, dur - 0.1))
    return footage(SESSION, 6.3, dur, (20, 56, 1170, 702.9), (60, 70, 1140, 677.5), overlay=over)


def sound_check(dur):
    def over(out, t):
        out = tag(out, 'A real session', dark=True)
        return caption(out, 'A 15-second sound check', alpha=timed(t, 7.0, dur - 0.3), dark=True, y=40 + 600)
    return footage(SESSION, 13.4, dur, overlay=over)


def dog_named(dur):
    return footage(SESSION, 28.9, dur, overlay=lambda o, t: tag(o, 'A real session', dark=True))


def practice(dur):
    return footage(SESSION, 128.0, dur, ORB_BOX, (290, 110, 990, 503.75), overlay=lambda o, t: tag(o, 'A real session', dark=True))


def snoring(dur):
    return footage(SESSION, 86.0, dur, overlay=lambda o, t: tag(o, 'A real session', dark=True))


def panel(dur):
    def over(out, t):
        return caption(out, 'Sounds heard: what it noticed, and what it did', alpha=timed(t, 0.4, dur - 0.3), dark=True, y=60)
    near, far = (0, 420, 532, 719.25), (0, 0, W, H)
    n = round(dur * FPS)
    for i, img in enumerate(SESSION.frames(449.0, 449.0 + dur)):
        t = i / FPS
        out = zoom(img, lerp(near, far, ease((t - 4.0) / 2.5)))
        yield over(out, t)


def closing_words(dur):
    return footage(SESSION, 588.8, dur, overlay=lambda o, t: tag(o, 'A real session', dark=True))


def well_done(dur):
    def over(out, t):
        return caption(out, 'Session complete: how do you feel now?', alpha=timed(t, 0.5, dur - 0.2))
    return footage(SESSION, 609.0, dur, (100, 75, 1180, 682.5), (130, 90, 1150, 663.75), src_end=617.4, overlay=over)


def validate_intro(dur):
    def gen():
        n = round(dur * FPS)
        g = P.page_top(dur)
        for i in range(n):
            img = next(g)
            yield img
    return gen()


def close_card(dur):
    bg = background('paper')
    n = round(dur * FPS)
    f_name = font('serif', 84)
    f_line = font('serif-italic', 36)
    f_small = font('sans', 26, 'Regular')
    for i in range(n):
        t = i / FPS
        img = bg.copy()
        s = 1 + 0.04 * math.sin(t * 1.6)
        o = ORB.resize((round(ORB.width * s * 0.8), round(ORB.height * s * 0.8)))
        img = paste(img, o, (W / 2 - o.width / 2, 190 - o.height / 2))
        d = ImageDraw.Draw(img)
        c = lambda col, a: tuple(round(lerp(PAPER[k], col[k], a)) for k in range(3))  # noqa: E731
        d.text((W / 2, 360), 'Meditation itself never sends anything.', font=f_small, fill=c(INK_SOFT, ease((t - 0.2) / 0.7)), anchor='mm')
        d.text((W / 2, 450), 'Shhanti', font=f_name, fill=c(INK, ease((t - 1.6) / 0.8)), anchor='mm')
        d.text((W / 2, 530), 'Meditate with the noise, not against it.', font=f_line, fill=c(CLAY_DEEP, ease((t - 2.4) / 0.8)), anchor='mm')
        d.text((W / 2, 640), 'A Chrome extension  ·  everything runs on your laptop', font=f_eye, fill=c(SAGE_DEEP, ease((t - 3.2) / 0.8)), anchor='mm')
        yield img


# ---------- the timeline ----------
# Each scene: (duration, make(duration) -> frames, sounds). Sounds: ('vo', id, at) narration;
# ('rec', source, start, at, length) the recording's own sound at its own time.

def scenes():
    v = vo_len
    old = max(9.0, v('02-then') + 1.2)
    ci = max(10.0, v('04-checkin') + 1.0)
    sc = max(14.5, 6.8 + v('05-soundcheck') + 0.8)
    val = max(10.5, v('09-validate') + 0.8)
    return [
        (max(8.5, v('01-open') + 1.6), opening, [('vo', '01-open', 0.9)]),
        (old, old_version, [('vo', '02-then', 0.4)]),
        (max(4.6, v('03-now') + 1.0), now_design, [('vo', '03-now', 0.2)]),
        (ci * 0.52, checkin, [('vo', '04-checkin', 0.3)]),
        (ci * 0.48 + XF, settings, []),
        (2.4, start_popup, []),
        (2.3, start_begin, []),
        (sc, sound_check, [('rec', SESSION, 13.4, 0.0, 6.9), ('vo', '05-soundcheck', 6.8)]),
        (3.9, dog_named, [('rec', SESSION, 28.9, 0.0, 3.4)]),
        (max(7.0, v('06-practice') + 1.0), practice, [('vo', '06-practice', 0.3)]),
        (6.4, snoring, [('rec', SESSION, 86.0, 0.0, 6.2)]),
        (max(7.5, v('07-chatter') + 1.0), panel, [('vo', '07-chatter', 0.3)]),
        (8.2, closing_words, [('rec', SESSION, 588.8, 0.0, 8.0)]),
        (max(7.0, v('08-end') + 1.0), well_done, [('vo', '08-end', 0.3)]),
        (val * 0.45, validate_intro, [('vo', '09-validate', 0.4)]),
        (val * 0.3, P.pick_models, []),
        (val * 0.25 + XF, P.press_run, []),
        (max(8.5, v('10-checks') * 0.7), lambda d: P.cards(16.0, d, 222, 601, 'CLIP 1 OF 6  ·  A DOG BARKING', [(0.6, d - 0.3, 'Every reply checked against the schema')]),
         [('vo', '10-checks', 0.3), ('rec', P.src, 15.2, 0.3, 4.5, 0.5)]),
        (max(6.0, v('10-checks') * 0.3 + 2.0), P.table, []),
        (max(7.5, v('11-close') + 2.0), close_card, [('vo', '11-close', 0.3)]),
    ]


def build():
    sc = scenes()
    starts, t = [], 0.0
    for k, (dur, _, _) in enumerate(sc):
        starts.append(t)
        t += dur - (XF if k < len(sc) - 1 else 0)
    total = t
    print(f"{'DRAFT (narration missing) · ' if DRAFT else ''}walkthrough: {total:.1f} s")

    # ---- sound: the singing-bowl bed, the recordings' own sound, then the narration ----
    mix = silence(total + 0.2)
    bowl = load_audio(os.path.join(REPO, 'sounds', 'singing-bowl.ogg'))
    bed = silence(total + 0.2)
    k = 0.0
    while k < total:
        mix_into(bed, bowl, k, gain=db_to_gain(-16), fade_in=2.0 if k == 0 else 0, dur=min(len(bowl) / RATE, total - k))
        k += len(bowl) / RATE
    gain = array.array('f', [1.0]) * len(bed)
    srt, rec_cache = [], {}
    for (dur, _, sounds), st in zip(sc, starts):
        for s in sounds:
            if s[0] == 'rec':
                src, start, at, length = s[1:5]
                g = s[5] if len(s) > 5 else 1.0
                a = rec_cache.setdefault(src.path, src.audio())
                mix_into(mix, a, st + at, gain=db_to_gain(6) * g, start=start, dur=length, fade_in=0.05, fade_out=0.3)
                duck(gain, st + at, length, 0.45)
            else:
                vid, at = s[1], s[2]
                if VO[vid] is not None:
                    mix_into(mix, VO[vid], st + at, gain=db_to_gain(-1.5))
                duck(gain, st + at, vo_len(vid), 0.45)
                srt.append((st + at, st + at + vo_len(vid), LINES[vid]))
    for i in range(len(mix)):
        mix[i] += bed[i] * gain[i]
    n0 = round((total - 2.5) * RATE)
    for i in range(n0, len(mix)):
        mix[i] *= max(0.0, 1 - (i - n0) / (2.5 * RATE))
    peak_normalise(mix, -1.0)
    wav = os.path.join(CACHE, 'long.wav')
    write_wav(wav, mix, total)

    # captions for the narration
    def ts(x):
        ms = round(x * 1000)
        return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}'
    with open(os.path.splitext(OUT)[0] + '.srt', 'w') as f:
        for i, (a, b, text) in enumerate(srt, 1):
            f.write(f'{i}\n{ts(a)} --> {ts(b)}\n{text}\n\n')

    # ---- pictures ----
    out = Writer(OUT, wav)
    gens = [None] * len(sc)
    for fno in range(round(total * FPS)):
        t = fno / FPS
        active = []
        for k, (dur, make, _) in enumerate(sc):
            if starts[k] <= t < starts[k] + dur:
                if gens[k] is None:
                    gens[k] = make(dur)
                img = next(gens[k], None)
                if img is not None:
                    active.append((k, img))
        if len(active) == 1:
            frame = active[0][1]
        else:
            (_, a), (k1, b) = active[0], active[-1]
            frame = fade(a, b, (t - starts[k1]) / XF)
        out.add(frame)
        if fno % 300 == 0:
            print(f'  {t:6.1f} s', flush=True)
    out.finish()
    print('wrote', OUT)


if __name__ == '__main__':
    build()
