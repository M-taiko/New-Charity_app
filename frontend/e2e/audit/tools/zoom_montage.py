# Stacks enlarged crops of one region of every listed page's whole-page screenshot into a few tall images
# (used to read the label of the primary action page by page).
#   python frontend/e2e/audit/tools/zoom_montage.py <viewpoint> <pages-file> <x> <y> <w> <h> <scale> <out-prefix> [per_image]
import os
import re
import sys
from PIL import Image, ImageDraw, ImageFont

FRONTEND = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT = os.path.join(FRONTEND, "e2e", "screenshots", "ui-audit")
vp, pages_file, x, y, w, h, scale, prefix = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:7]), float(sys.argv[7]), sys.argv[8]
per_image = int(sys.argv[9]) if len(sys.argv) > 9 else 12
pages = [p.strip() for p in open(pages_file, encoding="utf8").read().split("\n") if p.strip()]
font = ImageFont.load_default()
tiles = []
label_w = 130
for p in pages:
    path = os.path.join(OUT, "shots", "ready", f"{p.replace('/', '~')}__{vp}.png")
    if not os.path.exists(path):
        continue
    im = Image.open(path).convert("RGB")
    crop = im.crop((x, y, min(x + w, im.width), min(y + h, im.height)))
    crop = crop.resize((int(crop.width * scale), int(crop.height * scale)), Image.LANCZOS)
    tile = Image.new("RGB", (label_w + crop.width, crop.height), (255, 255, 255))
    tile.paste(crop, (label_w, 0))
    ImageDraw.Draw(tile).text((4, tile.height // 2 - 5), f"/app/{p}"[:22], fill=(120, 0, 0), font=font)
    ImageDraw.Draw(tile).line((0, tile.height - 1, tile.width, tile.height - 1), fill=(190, 190, 190))
    tiles.append(tile)
os.makedirs(os.path.join(OUT, "shots", "verify"), exist_ok=True)
n = 0
for i in range(0, len(tiles), per_image):
    chunk = tiles[i:i + per_image]
    sheet = Image.new("RGB", (max(t.width for t in chunk), sum(t.height for t in chunk)), (255, 255, 255))
    yy = 0
    for t in chunk:
        sheet.paste(t, (0, yy))
        yy += t.height
    n += 1
    name = os.path.join(OUT, "shots", "verify", f"{prefix}-{n}.png")
    sheet.save(name)
    print(name, sheet.size, "pages", i + 1, "-", i + len(chunk))
print("pages:", len(tiles))
