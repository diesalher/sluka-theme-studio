# How much room a drawing leaves around her: the rows and columns of plain
# background at each edge, written as margins.txt next to it ("top bottom
# left right", in pixels). Her hair or her feet touching the top or the
# bottom usually means they were cut there.
#
#   python margins.py versions/1/drawing.png [more.png …]
import os
import sys

from PIL import Image

for path in sys.argv[1:]:
    im = Image.open(path).convert('L')
    # Anything darker than the white background is her
    box = im.point(lambda v: 255 if v < 235 else 0).getbbox() or (0, 0, im.width, im.height)
    left, top, right, bottom = box
    margins = (top, im.height - bottom, left, im.width - right)
    with open(os.path.join(os.path.dirname(path), 'margins.txt'), 'w') as f:
        f.write(' '.join(map(str, margins)))
    print(path, *margins)
