"""Create a small original atmospheric loop for the Aeris landing hero."""
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1] / "public"
ROOT.mkdir(parents=True, exist_ok=True)
W, H, FPS, FRAMES = 960, 540, 24, 120

xx = np.linspace(0, 1, W, dtype=np.float32)[None, :]
yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]
base = np.zeros((H, W, 3), dtype=np.float32)
base[..., 0] = 5 + 4 * xx + 3 * yy
base[..., 1] = 24 + 16 * xx + 4 * yy
base[..., 2] = 32 + 19 * xx + 7 * yy

rng = np.random.default_rng(31)
particles = [(float(rng.uniform(.37, .99)), float(rng.uniform(.03, .97)), float(rng.uniform(.7, 2.1)), float(rng.uniform(0, 2*math.pi))) for _ in range(115)]
writer = imageio_ffmpeg.write_frames(str(ROOT / "aeris-abstract-teal-halo-loop.mp4"), (W, H), fps=FPS, codec="libx264", pix_fmt_out="yuv420p", output_params=["-crf", "24", "-movflags", "+faststart"])
writer.send(None)

for f in range(FRAMES):
    t = 2 * math.pi * f / FRAMES
    arr = base.copy()
    cx, cy = .76 + .012*math.sin(t), .46 + .018*math.cos(t)
    r = np.sqrt(((xx-cx)*1.12)**2 + ((yy-cy)*1.55)**2)
    halo = np.exp(-((r-.23)/.095)**2) * (0.82 + .18*math.sin(t))
    core = np.exp(-(r/.29)**2) * .42
    light = halo + core
    arr[..., 0] += 20*light
    arr[..., 1] += 93*light
    arr[..., 2] += 91*light
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    canvas = Image.fromarray(arr, "RGB")
    glow = Image.new("RGBA", (W,H), (0,0,0,0))
    g = ImageDraw.Draw(glow, "RGBA")
    # Layered, refractive-looking arcs suggest an abstract breathing field.
    for k in range(21):
        radius = 85 + 8.4*k + 5*math.sin(t + k*.31)
        left = int(cx*W-radius*1.38)
        top = int(cy*H-radius*.78)
        right = int(cx*W+radius*1.38)
        bottom = int(cy*H+radius*.78)
        alpha = max(3, int(18 - k*.48))
        g.arc((left,top,right,bottom), 207+k%5*2, 332+k%4*3, fill=(135,255,233,alpha), width=2)
        g.arc((left,top,right,bottom), 27+k%5*2, 149+k%4*3, fill=(77,207,193,alpha//2), width=2)
    for px,py,size,phase in particles:
        x = px*W + 11*math.sin(t+phase)
        y = py*H + 8*math.sin(t*.8+phase)
        a = int(40 + 32*(.5+.5*math.sin(t+phase)))
        g.ellipse((x-size,y-size,x+size,y+size), fill=(187,255,244,a))
    bloom = glow.filter(ImageFilter.GaussianBlur(12))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), bloom)
    canvas = Image.alpha_composite(canvas, glow)
    if f == 0:
        canvas.convert("RGB").save(ROOT / "hero-poster.jpg", quality=88)
    writer.send(canvas.convert("RGB").tobytes())
writer.close()
print(ROOT / "aeris-abstract-teal-halo-loop.mp4")
