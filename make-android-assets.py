#!/usr/bin/env python3
"""Generates Android launcher icons (incl. adaptive foregrounds) and splash screens
from icon-512.png, using the app's obsidian background (#0B0B0C)."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android/app/src/main/res")
SRC = os.path.join(ROOT, "icon-512.png")
BG = (11, 11, 12, 255)

src = Image.open(SRC).convert("RGBA")


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)


DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
for name, mul in DENSITIES.items():
    size = int(48 * mul)
    icon = src.resize((size, size), Image.LANCZOS)
    save(icon, os.path.join(RES, f"mipmap-{name}/ic_launcher.png"))
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    round_icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    round_icon.paste(icon, (0, 0), mask)
    save(round_icon, os.path.join(RES, f"mipmap-{name}/ic_launcher_round.png"))
    fg_size = int(108 * mul)
    fg = Image.new("RGBA", (fg_size, fg_size), (0, 0, 0, 0))
    inner = int(fg_size * 0.62)
    inner_icon = src.resize((inner, inner), Image.LANCZOS)
    fg.paste(inner_icon, ((fg_size - inner) // 2, (fg_size - inner) // 2), inner_icon)
    save(fg, os.path.join(RES, f"mipmap-{name}/ic_launcher_foreground.png"))

SPLASH = {"mdpi": (320, 480), "hdpi": (480, 800), "xhdpi": (720, 1280),
          "xxhdpi": (960, 1600), "xxxhdpi": (1280, 1920)}
for name, (w, h) in SPLASH.items():
    for orient, (W, H) in {"port": (w, h), "land": (h, w)}.items():
        img = Image.new("RGB", (W, H), BG[:3])
        logo = src.resize((int(min(W, H) * 0.42),) * 2, Image.LANCZOS)
        img.paste(logo, ((W - logo.width) // 2, (H - logo.height) // 2), logo)
        save(img, os.path.join(RES, f"drawable-{orient}-{name}/splash.png"))

img = Image.new("RGB", (720, 1280), BG[:3])
logo = src.resize((300, 300), Image.LANCZOS)
img.paste(logo, (210, 490), logo)
save(img, os.path.join(RES, "drawable/splash.png"))

bg_xml = os.path.join(RES, "values/ic_launcher_background.xml")
os.makedirs(os.path.dirname(bg_xml), exist_ok=True)
with open(bg_xml, "w", encoding="utf-8") as fh:
    fh.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
             '    <color name="ic_launcher_background">#0B0B0C</color>\n</resources>\n')
print("icons and splash generated")
