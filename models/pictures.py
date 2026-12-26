"""Turns the pictures from build_models.py into the small ones on the Build buttons.

Run: python models/pictures.py <folder with button-*.png> src/plan/pictures [names]
"""
import sys
from pathlib import Path

from PIL import Image, ImageEnhance

src, out, names = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]
for p in sorted(src.glob("button-*.png")):
    name = p.stem.removeprefix("button-")
    if names and name not in names:
        continue
    a = Image.open(p).convert("RGBA")
    box = a.getchannel("A").point(lambda v: 255 if v > 235 else 0).getbbox()
    a = a.crop(box)
    w, h = 288, 210                     # three times the size on the button
    k = min((w - 8) / a.width, (h - 8) / a.height)
    a = a.resize((max(1, round(a.width * k)), max(1, round(a.height * k))), Image.LANCZOS)
    a = ImageEnhance.Brightness(a).enhance(1.12)
    b = Image.new("RGBA", (w, h))
    b.paste(a, ((w - a.width) // 2, (h - a.height) // 2))
    b.save(out / f"{name}.webp", quality=84, method=6)
    print(name, (out / f"{name}.webp").stat().st_size)
