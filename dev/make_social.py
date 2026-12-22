"""Makes docs/social-preview.png (1280×640), the picture GitHub shows when the repo's link is shared.
Upload it in the repo's Settings → General → Social preview.  Run: python dev/make_social.py [screenshot]"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H = 1280, 640
BG, ORANGE, TEXT, SUB = (24, 18, 20), (217, 71, 28), (243, 234, 212), (186, 174, 156)


def font(size, bold=False):
    for name in (["segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"] if bold else ["segoeui.ttf", "arial.ttf", "DejaVuSans.ttf"]):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


img = Image.new("RGB", (W, H), BG)
# The app's plum and orange, as a soft glow behind the screenshot
glow = Image.new("RGB", (W, H), BG)
g = ImageDraw.Draw(glow)
g.ellipse((480, 120, 1000, 760), fill=(75, 31, 58))
g.ellipse((820, -60, 1420, 560), fill=(170, 62, 28))
img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(130)), 0.85)

shot = Image.open(sys.argv[1] if len(sys.argv) > 1 else ROOT / "docs/screenshots/case.webp").convert("RGB")
sw = 740
shot = shot.resize((sw, round(shot.height * sw / shot.width)), Image.LANCZOS)
x, y = W - sw - 40, (H - shot.height) // 2
shadow = Image.new("L", (W, H), 0)
ImageDraw.Draw(shadow).rectangle((x + 8, y + 16, x + sw + 8, y + shot.height + 16), fill=180)
img.paste((0, 0, 0), (0, 0), shadow.filter(ImageFilter.GaussianBlur(18)))
img.paste(shot, (x, y))

icon = Image.open(ROOT / "docs/logo.png").convert("RGBA").resize((112, 112), Image.LANCZOS)
img.paste(icon, (64, 122), icon)
d = ImageDraw.Draw(img)
d.text((60, 244), "Inlay", font=font(96, True), fill=TEXT)
for i, line in enumerate(["Your scans, back in", "their case. In 3D."]):
    d.text((66, 372 + i * 42), line, font=font(32), fill=SUB)
d.text((66, 470), "CD · DVD · Blu-ray · Vinyl · Cassette", font=font(20), fill=TEXT)
d.rounded_rectangle((64, 516, 64 + 330, 516 + 46), 6, fill=ORANGE)
d.text((64 + 165, 539), "Windows · macOS · Linux", font=font(22, True), fill=(255, 255, 255), anchor="mm")

out = ROOT / "docs/social-preview.png"
img.save(out, optimize=True)
print(out, out.stat().st_size // 1024, "KB")
