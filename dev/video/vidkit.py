"""A small video toolkit for Shhanti's promo videos: GStreamer decodes and encodes, PIL draws.

No ffmpeg needed. Frames are 1280x720 RGB PIL images at 30 fps; audio is 48 kHz mono, kept as
Python float arrays and mixed in place.

  src = Source(path)                    a recording
  for img in src.frames(start, end): …  its frames, decoded from a seek
  audio = src.audio()                   its sound as floats (cached as a 48 kHz WAV)
  out = Writer(path)                    out.add(img) per frame, then out.finish(mix)
"""
import array
import math
import os
import subprocess
import wave

import gi

gi.require_version('Gst', '1.0')
from gi.repository import Gst  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter, ImageFont  # noqa: E402

Gst.init(None)

W, H, FPS, RATE = 1280, 720, 30, 48000
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, '.cache')
os.makedirs(CACHE, exist_ok=True)

# Dawn Courtyard (css/base.css)
PAPER, SURFACE, SUNKEN = (247, 244, 238), (255, 253, 249), (239, 234, 225)
INK, INK_SOFT, MUTED = (46, 50, 48), (79, 85, 81), (101, 106, 102)
SAGE, SAGE_WASH, SAGE_DEEP = (169, 191, 168), (228, 236, 226), (79, 109, 92)
CLAY, CLAY_WASH, CLAY_DEEP = (226, 184, 150), (246, 232, 220), (138, 82, 48)
DUSK, DUSK_INK = (33, 29, 27), (237, 230, 220)


def font(kind='sans', size=32, weight='Regular'):
    path = {'serif': 'Fraunces-wght.woff2', 'serif-italic': 'Fraunces-wght-italic.woff2', 'sans': 'PlusJakartaSans-wght.woff2'}[kind]
    f = ImageFont.truetype(os.path.join(REPO, 'fonts', path), size)
    if kind == 'sans':
        f.set_variation_by_name(weight)
    else:
        axes = f.get_variation_axes()
        if axes:
            f.set_variation_by_axes([{'Light': 300, 'Regular': 400, 'Medium': 500, 'SemiBold': 600}.get(weight, 400)] + [a['default'] for a in axes[1:]])
    return f


def _wait_preroll(pipe):
    pipe.set_state(Gst.State.PAUSED)
    ret, _, _ = pipe.get_state(20 * Gst.SECOND)
    if ret == Gst.StateChangeReturn.FAILURE:
        raise RuntimeError('pipeline failed to preroll')


class Source:
    def __init__(self, path):
        self.path = path

    def frames(self, start, end):
        """Frames from start to end (seconds), at 30 fps, 1280x720 RGB."""
        desc = (f'filesrc location="{self.path}" ! decodebin ! videoconvert ! videoscale ! videorate ! '
                f'video/x-raw,format=RGB,width={W},height={H},framerate={FPS}/1,pixel-aspect-ratio=1/1 ! appsink name=s sync=false max-buffers=4')
        pipe = Gst.parse_launch(desc)
        sink = pipe.get_by_name('s')
        _wait_preroll(pipe)
        pipe.seek_simple(Gst.Format.TIME, Gst.SeekFlags.FLUSH | Gst.SeekFlags.ACCURATE, int(start * Gst.SECOND))
        pipe.get_state(20 * Gst.SECOND)
        pipe.set_state(Gst.State.PLAYING)
        n = round((end - start) * FPS)
        got, last = 0, None
        try:
            while got < n:
                sample = sink.emit('try-pull-sample', 5 * Gst.SECOND)
                if sample is None:
                    break  # end of the file: repeat the last frame below
                buf = sample.get_buffer()
                if buf.pts != Gst.CLOCK_TIME_NONE and buf.pts / Gst.SECOND < start - 0.5 / FPS:
                    continue
                ok, info = buf.map(Gst.MapFlags.READ)
                last = Image.frombytes('RGB', (W, H), bytes(info.data))
                buf.unmap(info)
                got += 1
                yield last
            while got < n and last is not None:
                got += 1
                yield last
        finally:
            pipe.set_state(Gst.State.NULL)

    def frame(self, t):
        return next(self.frames(t, t + 1 / FPS))

    def audio(self):
        """The whole sound track, 48 kHz mono floats (-1..1)."""
        return load_audio(self.path)


def load_audio(path):
    key = os.path.basename(path).replace(' ', '_') + f'.{os.path.getsize(path)}.wav'
    wav = os.path.join(CACHE, key)
    if not os.path.exists(wav):
        subprocess.run(['gst-launch-1.0', '-q', 'filesrc', f'location={path}', '!', 'decodebin', '!', 'audioconvert', '!', 'audioresample', '!',
                        f'audio/x-raw,format=S16LE,rate={RATE},channels=1', '!', 'wavenc', '!', 'filesink', f'location={wav}'], check=True)
    with wave.open(wav) as w:
        a = array.array('h', w.readframes(w.getnframes()))
    return array.array('f', (x / 32768 for x in a))


def silence(sec):
    return array.array('f', bytes(4 * round(sec * RATE)))


def mix_into(dst, src, at, gain=1.0, fade_in=0.0, fade_out=0.0, start=0.0, dur=None):
    """Adds src[start : start+dur] (seconds) into dst at `at` seconds, with gain and fades."""
    i0 = round(start * RATE)
    n = len(src) - i0 if dur is None else min(round(dur * RATE), len(src) - i0)
    o = round(at * RATE)
    n = min(n, len(dst) - o)
    fi, fo = max(1, round(fade_in * RATE)), max(1, round(fade_out * RATE))
    for k in range(max(0, n)):
        g = gain
        if k < fi and fade_in:
            g *= k / fi
        if n - k < fo and fade_out:
            g *= (n - k) / fo
        dst[o + k] += src[i0 + k] * g


def duck(dst_gain, at, dur, level, ramp=0.3):
    """Lowers a gain envelope (array of floats per sample) to `level` between at and at+dur."""
    a, b, r = round(at * RATE), round((at + dur) * RATE), round(ramp * RATE)
    for k in range(max(0, a - r), min(len(dst_gain), b + r)):
        if k < a:
            g = 1 - (1 - level) * (k - (a - r)) / r
        elif k > b:
            g = level + (1 - level) * (k - b) / r
        else:
            g = level
        dst_gain[k] = min(dst_gain[k], g)


def db_to_gain(db):
    return 10 ** (db / 20)


def peak_normalise(a, peak_db=-1.0):
    p = max((abs(x) for x in a), default=0) or 1
    g = db_to_gain(peak_db) / p
    for k in range(len(a)):
        a[k] *= g


def write_wav(path, mix, seconds=None):
    n = len(mix) if seconds is None else round(seconds * RATE)
    out = array.array('h', bytes(4 * n))
    for k in range(min(n, len(mix))):
        v = max(-1.0, min(1.0, mix[k]))
        out[2 * k] = out[2 * k + 1] = int(v * 32767)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(out.tobytes())


class Writer:
    """Frames in, an H.264 + AAC MP4 out. The sound (a stereo WAV) is written in the same pass,
    so make the mix first."""

    def __init__(self, path, wav=None, size=(W, H)):
        self.path, self.size = path, size
        w, h = size
        desc = (f'appsrc name=src is-live=false block=true format=time caps=video/x-raw,format=RGB,width={w},height={h},framerate={FPS}/1 ! '
                f'videoconvert ! video/x-raw,format=I420 ! x264enc speed-preset=slow pass=qual quantizer=19 key-int-max=60 ! '
                f'video/x-h264,profile=high ! queue ! mp4mux name=m faststart=true ! filesink location="{path}"')
        if wav:
            desc += f' filesrc location="{wav}" ! wavparse ! audioconvert ! avenc_aac bitrate=192000 ! queue max-size-time=0 max-size-buffers=0 max-size-bytes=0 ! m.'
        self.pipe = Gst.parse_launch(desc)
        self.src = self.pipe.get_by_name('src')
        self.pipe.set_state(Gst.State.PLAYING)
        self.n = 0

    def add(self, img):
        if img.size != self.size:
            img = img.resize(self.size, Image.BICUBIC)
        data = img.convert('RGB').tobytes()
        buf = Gst.Buffer.new_wrapped(data)
        buf.pts = self.n * Gst.SECOND // FPS
        buf.duration = Gst.SECOND // FPS
        self.src.emit('push-buffer', buf)
        self.n += 1

    @property
    def seconds(self):
        return self.n / FPS

    def finish(self):
        self.src.emit('end-of-stream')
        msg = self.pipe.get_bus().timed_pop_filtered(Gst.CLOCK_TIME_NONE, Gst.MessageType.EOS | Gst.MessageType.ERROR)
        self.pipe.set_state(Gst.State.NULL)
        if msg.type == Gst.MessageType.ERROR:
            raise RuntimeError(msg.parse_error())


# ---------- drawing ----------

def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b)) if isinstance(a, tuple) else a + (b - a) * t


def zoom(img, box, size=(W, H)):
    """Crops box (x0, y0, x1, y1, floats) out of img and scales it to size."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    x0 = min(max(0, x0), img.width - w)
    y0 = min(max(0, y0), img.height - h)  # slide the box back inside the picture
    return img.resize(size, Image.BICUBIC, box=(x0, y0, x0 + w, y0 + h))


def rounded(size, radius, fill, shadow=0):
    w, h = size
    pad = shadow * 2
    im = Image.new('RGBA', (w + 2 * pad, h + 2 * pad), (0, 0, 0, 0))
    if shadow:
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle((pad, pad + shadow // 2, pad + w, pad + h + shadow // 2), radius, fill=(40, 30, 20, 60))
        im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(shadow)))
    ImageDraw.Draw(im).rounded_rectangle((pad, pad, pad + w, pad + h), radius, fill=fill)
    return im, pad


def text_size(f, text):
    x0, y0, x1, y1 = f.getbbox(text)
    return x1 - x0, y1 - y0, x0, y0


def wrap(f, text, width):
    words, lines, line = text.split(), [], ''
    for w in words:
        t = f'{line} {w}'.strip()
        if text_size(f, t)[0] <= width or not line:
            line = t
        else:
            lines.append(line)
            line = w
    if line:
        lines.append(line)
    return lines


def draw_lines(d, lines, f, xy, fill, gap=1.25, anchor='la'):
    x, y = xy
    asc, desc = f.getmetrics()
    for i, ln in enumerate(lines):
        d.text((x, y + i * (asc + desc) * gap), ln, font=f, fill=fill, anchor=anchor)
    return y + len(lines) * (asc + desc) * gap


def background(kind='paper', size=(W, H)):
    """A soft vertical glow, like the app's page (paper) or session (dusk)."""
    w, h = size
    top, bottom = ((255, 253, 249), (240, 233, 222)) if kind == 'paper' else ((44, 38, 35), (26, 23, 21))
    grad = Image.new('RGB', (1, h))
    for y in range(h):
        grad.putpixel((0, y), tuple(round(v) for v in lerp(top, bottom, y / (h - 1))))
    img = grad.resize((w, h))
    glow = Image.new('L', (w, h), 0)
    ImageDraw.Draw(glow).ellipse((w * 0.2, -h * 0.5, w * 0.8, h * 0.6), fill=90 if kind == 'paper' else 60)
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    tint = Image.new('RGB', (w, h), (246, 232, 220) if kind == 'paper' else (90, 70, 58))
    return Image.composite(tint, img, glow)


def orb(diameter, phase=0.0):
    """The app's orb: clay at the top left fading to sage, with a soft halo."""
    s = diameter * 2
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    halo = Image.new('L', (s, s), 0)
    ImageDraw.Draw(halo).ellipse((s * 0.2, s * 0.2, s * 0.8, s * 0.8), fill=round(70 + 30 * math.sin(phase)))
    halo = halo.filter(ImageFilter.GaussianBlur(diameter * 0.18))
    im.paste((226, 184, 150, 255), (0, 0), halo)
    body = Image.new('RGB', (diameter, diameter))
    px = body.load()
    for y in range(diameter):
        for x in range(diameter):
            t = min(1, max(0, (x * 0.35 + y * 0.9) / (diameter * 1.1)))
            c = lerp((236, 214, 196), (178, 202, 188), t)
            hl = max(0, 1 - math.hypot(x - diameter * 0.38, y - diameter * 0.3) / (diameter * 0.45))
            px[x, y] = tuple(round(v + (255 - v) * hl * 0.45) for v in c)
    mask = Image.new('L', (diameter, diameter), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, diameter - 1, diameter - 1), fill=255)
    off = (s - diameter) // 2
    im.paste(body, (off, off), mask)
    return im


def pill(text, f, fg=INK, bg=SURFACE, pad=(22, 12), radius=None, shadow=10):
    tw, th, x0, y0 = text_size(f, text)
    asc, desc = f.getmetrics()
    w, h = tw + 2 * pad[0], asc + desc + 2 * pad[1]
    im, p = rounded((w, h), radius if radius is not None else h // 2, bg + (255,) if len(bg) == 3 else bg, shadow)
    ImageDraw.Draw(im).text((p + pad[0] - x0, p + pad[1]), text, font=f, fill=fg)
    return im, p


def paste(base, overlay, xy, alpha=1.0):
    """Alpha-composites an RGBA overlay onto an RGB image at xy, with an extra opacity."""
    if alpha <= 0:
        return base
    if alpha < 1:
        a = overlay.getchannel('A').point(lambda v: round(v * alpha))
        overlay = overlay.copy()
        overlay.putalpha(a)
    out = base.convert('RGBA')
    out.alpha_composite(overlay, (round(xy[0]), round(xy[1])))
    return out.convert('RGB')


def fade(a, b, t):
    return Image.blend(a, b, ease(t)) if 0 < t < 1 else (b if t >= 1 else a)
