"""Check actual 320x240 RGBA pixels, not screenshot existence alone."""
import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert('RGBA')
assert im.size == (320, 240), im.size
# PNGs from both engines use straight alpha. Check clear areas and solid badges.
for xy in [(0, 0), (319, 239), (15, 50), (290, 88), (290, 160)]:
    assert im.getpixel(xy)[3] == 0, (xy, im.getpixel(xy))
removed = len(sys.argv) > 2 and sys.argv[2] == "removed"
if removed:
    assert not im.crop((20,164,300,228)).getchannel("A").getbbox(), "removed row left stale pixels"
for y in ((52,124) if removed else (52,124,196)):
    badge = im.getpixel((40, y))
    assert all(abs(a-b) <= 4 for a,b in zip(badge, (240,128,32,255))), badge
    panel = im.getpixel((280, y))
    assert all(abs(a-b) <= 4 for a,b in zip(panel, (40,80,120,128))), panel
    # Text must be painted, with high-alpha light glyphs in each row.
    count = sum(a > 200 and g > 150 for r,g,b,a in im.crop((64,y-22,275,y+22)).getdata())
    assert count > 30, (y, count)
print('PASS: transparent gaps, grid rows, flex badges, half-alpha panel, visible text')
