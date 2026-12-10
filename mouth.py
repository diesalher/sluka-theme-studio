# Where her mouth is, for generate-character.mjs:
#   python mouth.py parts.png mouth.png
# parts.png is the anime face segmenter's picture of her calm face (eyes
# red, face green). It does not find a closed anime mouth, so it is placed
# from her eyes: centred between them, about 0.45-0.65 of the distance
# between them further down (measured on four characters, 2026-12-09). An
# ellipse there with room to open, only over her face's skin, so the jaw's
# outline and hair in front stay; soft-edged. Prints the eye distance.
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

parts = Image.open(sys.argv[1]).convert('RGB')
W, H = parts.size
px = parts.load()
# Her head is at the top, in the middle (as in the face graph)
eyes = [(x, y) for y in range(int(H * 0.35)) for x in range(W // 4, 3 * W // 4) if px[x, y] == (255, 0, 0)]
if not eyes:
    sys.exit('no eyes found')
left = [p for p in eyes if p[0] < W / 2] or eyes
right = [p for p in eyes if p[0] >= W / 2] or eyes
centre = lambda ps: (sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps))
(lx, ly), (rx, ry) = centre(left), centre(right)
d = max(rx - lx, W * 0.08)
mx, my = (lx + rx) / 2, (ly + ry) / 2 + 0.52 * d

area = Image.new('L', (W, H), 0)
ImageDraw.Draw(area).ellipse((mx - 0.38 * d, my - 0.3 * d, mx + 0.38 * d, my + 0.28 * d), fill=255)
skin = Image.new('L', (W, H), 0)
skin.putdata([255 if p == (0, 255, 0) else 0 for p in parts.getdata()])
# Close the small holes the closed mouth leaves in the skin
skin = skin.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
mask = ImageChops.multiply(area, skin).filter(ImageFilter.GaussianBlur(2))
mask.convert('RGB').save(sys.argv[2])
print(round(d))
