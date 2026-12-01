# Stacks the page-header strip (the title and the primary action at 100% scale) of every page's whole-page
# screenshot into a few tall images, so that the label of the primary action can be read page by page.
#   python frontend/e2e/audit/tools/header_montage.py <viewpoint> [per_image]
import os
import sys
from PIL import Image, ImageDraw, ImageFont

FRONTEND = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
ROOT = os.path.dirname(FRONTEND)
OUT = os.path.join(FRONTEND, "e2e", "screenshots", "ui-audit")
vp = sys.argv[1] if len(sys.argv) > 1 else "A"
per_image = int(sys.argv[2]) if len(sys.argv) > 2 else 20

env = open(os.path.join(ROOT, "frontend", "e2e", "audit", "lib", "env.ts"), encoding="utf8").read()
lit = env[env.index("export const PAGES"): env.index("].map((route)")]
import re
pages = [m for m in re.findall(r"'([^']+)'", lit) if re.match(r"^[a-z0-9/-]+/?[0-9]*$", m) and m != ""]
safe = lambda r: r.replace("/", "~")
# the strip: left 560 px (the primary action sits at the left end), 84 px under the top bar; wider for a phone
if vp in ("E", "F"):
    box = (0, 60, 360, 150)
    label_w = 0
else:
    box = (0, 64, 600, 136)
    label_w = 150
w, h = box[2] - box[0], box[3] - box[1]
font = ImageFont.load_default()
rows = []
for p in pages:
    path = os.path.join(OUT, "shots", "ready", f"{safe(p)}__{vp}.png")
    if not os.path.exists(path):
        continue
    im = Image.open(path).convert("RGB")
    crop = im.crop((box[0], box[1], min(box[2], im.width), min(box[3], im.height)))
    tile = Image.new("RGB", (label_w + w, h), (255, 255, 255))
    tile.paste(crop, (label_w, 0))
    d = ImageDraw.Draw(tile)
    if label_w:
        d.text((4, h // 2 - 5), f"/app/{p}"[:24], fill=(120, 0, 0), font=font)
    d.line((0, h - 1, label_w + w, h - 1), fill=(200, 200, 200))
    rows.append(tile)
os.makedirs(os.path.join(OUT, "shots", "verify"), exist_ok=True)
n = 0
for i in range(0, len(rows), per_image):
    chunk = rows[i:i + per_image]
    sheet = Image.new("RGB", (label_w + w, h * len(chunk)), (255, 255, 255))
    for j, t in enumerate(chunk):
        sheet.paste(t, (0, j * h))
    n += 1
    name = os.path.join(OUT, "shots", "verify", f"header-montage-{vp}-{n}.png")
    sheet.save(name)
    print(name, sheet.size, "pages", i + 1, "-", i + len(chunk))
print("pages with a screenshot:", len(rows), "of", len(pages))
