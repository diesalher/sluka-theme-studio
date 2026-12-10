# Keeps only what really changed in a layer, for generate-character.mjs:
#   python crop.py layers/talk-happy.png revision/happy.png [--nose-only]
# The layer is redrawn over the picture it came from (the full-size one, made
# small to the layer's size). Skin redrawn a shade lighter or darker showed as
# a patch round her mouth; a pixel that differs little from the picture
# becomes transparent, one that differs a lot (the mouth, its outline) stays,
# with a soft step between them. Then nothing above her mouth: the mouth's
# mask reaches her nose, which came out redrawn a little moved and seemed to
# move as she talked. --nose-only does only that, on a layer already
# trimmed. Rewrites the layer.
import sys
import numpy as np
from PIL import Image, ImageChops, ImageFilter
from scipy import ndimage

layer = Image.open(sys.argv[1]).convert('RGBA')
picture = Image.open(sys.argv[2]).convert('RGB').resize(layer.size, Image.LANCZOS)


def above_mouth(layer):
    """Fades out what is above her mouth: the largest blob that changed a lot
    (measured on six characters, 2026-12-10: the nose is a smaller one above
    it, or joined to it by a faint edge that this threshold leaves out)."""
    a = np.asarray(layer).astype(int)
    alpha = a[..., 3]
    changed = np.abs(a[..., :3] - np.asarray(picture).astype(int)).max(-1) * (alpha > 128)
    blobs, n = ndimage.label(changed > 50)
    if n == 0:
        return layer
    mouth = 1 + int(np.argmax(ndimage.sum(np.ones_like(blobs), blobs, range(1, n + 1))))
    top = np.nonzero(blobs == mouth)[0].min()
    # From nothing 3 px above its top to all of it 1 px above, at this size
    keep = np.clip((np.arange(alpha.shape[0]) - (top - 3)) / 2, 0, 1)[:, None]
    out = a.copy()
    out[..., 3] = (alpha * keep).round()
    return Image.fromarray(out.astype('uint8'), 'RGBA')


if '--nose-only' in sys.argv:
    above_mouth(layer).save(sys.argv[1])
    sys.exit()

# First its tone: where it is still skin (little changed), how much lighter or
# darker it came out, by channel; taken off everywhere. Without it, a mouth
# closed over tanned skin left a lighter oval where it was open.
pairs = [(n, o) for n, o in zip(layer.getdata(), picture.getdata())
         if n[3] > 200 and max(abs(n[i] - o[i]) for i in range(3)) < 40]
if len(pairs) > 20:
    shift = [sorted(n[i] - o[i] for n, o in pairs)[len(pairs) // 2] for i in range(3)]
    channels = [c.point(lambda v, s=s: max(0, min(255, v - s))) for c, s in zip(layer.split()[:3], shift)]
    layer = Image.merge('RGBA', (*channels, layer.split()[3]))

r, g, b, alpha = layer.split()
diff = ImageChops.difference(Image.merge('RGB', (r, g, b)), picture).split()
most = ImageChops.lighter(ImageChops.lighter(diff[0], diff[1]), diff[2])
# Under 14 the same; over 34 changed
changed = most.point(lambda v: max(0, min(255, (v - 14) * 255 // 20)))
changed = changed.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
layer.putalpha(ImageChops.multiply(alpha, changed))
above_mouth(layer).save(sys.argv[1])
