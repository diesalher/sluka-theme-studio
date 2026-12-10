"""Encodes a character's picture as AVIF for a theme.

    python encode.py <picture.png> <picture.avif> <quality> [<figure.png>]

The PNG is the lossless master the generator keeps (data/characters/<id>/layers/).
AVIF weighs about half as much as the WebP ComfyUI saved, for the same look
(measured on two characters: the figure 57 % less, a face layer about 10 %),
and Sluka takes at most 200 KB of CSS. Colour at full resolution (4:4:4): the
outlines are thin and coloured. No metadata: ComfyUI's pictures carried their
whole graph, more than a face layer itself weighs.

With a figure, the picture is a face layer for it, and shows only where the
figure does: a gap of background by her face (between her hair and a braid)
can be taken for skin, and would show as a white patch.

Needs Pillow 11.2 or later, with AVIF: the Python that comes with ComfyUI
has it (python_embeded\\python.exe).
"""
import sys

from PIL import Image, ImageChops

src, out, quality = sys.argv[1], sys.argv[2], int(sys.argv[3])
picture = Image.open(src).convert('RGBA')
if len(sys.argv) > 4:
    figure = Image.open(sys.argv[4]).convert('RGBA').getchannel('A')
    picture.putalpha(ImageChops.multiply(picture.getchannel('A'), figure))
picture.save(out, 'AVIF', quality=quality, speed=2, subsampling='4:4:4')
