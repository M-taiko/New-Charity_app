# Crops regions out of existing screenshots and enlarges them, so that small text can be read in the report.
#   python frontend/e2e/audit/tools/crop_zoom.py <image> <x> <y> <w> <h> <scale> <out> [<image> <x> ...]
# Read-only on the source images.
import sys
from PIL import Image

args = sys.argv[1:]
if not args or len(args) % 7:
    print("usage: crop_zoom.py <image> <x> <y> <w> <h> <scale> <out>  (repeat groups)")
    sys.exit(2)
for i in range(0, len(args), 7):
    src, x, y, w, h, scale, out = args[i], int(args[i + 1]), int(args[i + 2]), int(args[i + 3]), int(args[i + 4]), float(args[i + 5]), args[i + 6]
    im = Image.open(src).convert("RGB")
    box = (max(0, x), max(0, y), min(im.width, x + w), min(im.height, y + h))
    crop = im.crop(box)
    crop = crop.resize((int(crop.width * scale), int(crop.height * scale)), Image.LANCZOS)
    crop.save(out)
    print(f"{out}: {crop.width}x{crop.height} from {src} {box}")
