"""Draws the TaPause icon (a glowing breathing orb on a night-blue tile) at 16-128 px."""
import sys
from PIL import Image, ImageDraw, ImageFilter

S = 1024
out_dir = sys.argv[1]

def radial(size, inner, outer, cx, cy, r):
    img = Image.new("RGBA", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            d = min(1.0, (((x - cx) ** 2 + (y - cy) ** 2) ** 0.5) / r)
            px[x, y] = tuple(int(inner[i] + (outer[i] - inner[i]) * d) for i in range(4))
    return img

# Background tile: deep night gradient with rounded corners.
bg = radial(S, (38, 46, 104, 255), (12, 15, 34, 255), S * 0.5, S * 0.42, S * 0.75)
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255)
tile = Image.new("RGBA", (S, S), (0, 0, 0, 0))
tile.paste(bg, (0, 0), mask)

# Soft glow behind the orb.
glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ImageDraw.Draw(glow).ellipse([S * 0.18, S * 0.18, S * 0.82, S * 0.82], fill=(143, 216, 203, 120))
glow = glow.filter(ImageFilter.GaussianBlur(S * 0.06))
tile = Image.alpha_composite(tile, Image.composite(glow, Image.new("RGBA", (S, S)), mask))

# The orb: teal highlight fading to periwinkle.
orb_r = S * 0.27
orb = radial(S, (226, 255, 248, 255), (92, 108, 210, 255), S * 0.43, S * 0.41, orb_r * 1.55)
orb_mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(orb_mask).ellipse([S / 2 - orb_r, S / 2 - orb_r, S / 2 + orb_r, S / 2 + orb_r], fill=255)
tile.paste(orb, (0, 0), orb_mask)

# A thin ripple ring around the orb.
ring = Image.new("RGBA", (S, S), (0, 0, 0, 0))
rr = S * 0.37
ImageDraw.Draw(ring).ellipse([S / 2 - rr, S / 2 - rr, S / 2 + rr, S / 2 + rr], outline=(190, 236, 228, 150), width=int(S * 0.022))
tile = Image.alpha_composite(tile, ring)

for size in (16, 32, 48, 128):
    tile.resize((size, size), Image.LANCZOS).save(f"{out_dir}/icon{size}.png")
tile.resize((512, 512), Image.LANCZOS).save(f"{out_dir}/../dev/icon512.png")
print("icons written")
