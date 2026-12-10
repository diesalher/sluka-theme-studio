# How open her eyes still are in a blinking layer, for generate-character.mjs:
#   python eyes.py layers/blink.png revision/calm.png
# prints the share of dark pixels (iris, pupil) inside the layer, against the
# same pixels of her calm face with her eyes open. Closed eyes are skin and a
# line: well under 1. Open ones redrawn: about 1.
import sys
from PIL import Image

layer = Image.open(sys.argv[1]).convert('RGBA')
calm = Image.open(sys.argv[2]).convert('RGB').resize(layer.size, Image.LANCZOS)


def dark(rgb):
    r, g, b = rgb
    return 0.299 * r + 0.587 * g + 0.114 * b < 110


inside = [i for i, p in enumerate(layer.getdata()) if p[3] > 200]
lids = list(layer.convert('RGB').getdata())
eyes = list(calm.getdata())
closed = sum(dark(lids[i]) for i in inside)
opened = sum(dark(eyes[i]) for i in inside)
print(f'{closed / max(opened, 1):.2f}')
