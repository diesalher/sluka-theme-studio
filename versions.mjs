// A pose's versions: every drawing made of it is kept, one is in use.
//
// A pose is a folder: the character's own (her main pose) or
// characters/<id>/poses/<pose>/. In it:
//   versions/<n>/drawing.png   a drawing of the pose, full size, as drawn
//   versions/<n>/model.txt   what drew it: turbo, aesthetic or base
//   versions/<n>/words.json  the words it was drawn with: pose, expression, prompt
//   versions/<n>/kept/       its layers, kept while another one is in use
//   chosen.txt                the version in use
// and, at the top, the layers of the one in use, which the themes take: her
// figure without background (body.avif), her faces, her blink and her
// mouths, with layers/ (the same, lossless) and revision/ (full size).
//
// Using another version keeps the current one's layers in its kept/ and
// brings the other's back: going back to a version costs nothing.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// The files that are a version's layers, and its folders
export const LAYER = /^(body|neutral|happy|surprised|worried|thinking|blink|talk-[a-z]+)\.(avif|webp|png)$/;
const LAYER_DIRS = ['layers', 'revision'];

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8').trim() : '');

/** The pose's versions, oldest first: n, its folder, what drew it, and whether it has layers kept. */
export function versionsOf(folder) {
  const dir = join(folder, 'versions');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => /^\d+$/.test(n) && existsSync(join(dir, n, 'drawing.png')))
    .sort((a, b) => a - b)
    .map((n) => ({ n, dir: join(dir, n), model: read(join(dir, n, 'model.txt')) || 'turbo', kept: existsSync(join(dir, n, 'kept')) }));
}

/** The version in use, or '' if none. */
export const inUse = (folder) => read(join(folder, 'chosen.txt'));

/** The number the next version takes. */
export const nextVersion = (folder) => Math.max(0, ...versionsOf(folder).map((v) => Number(v.n))) + 1;

/** The drawing of the version in use, full size, or '' if there is none. */
export function drawingInUse(folder) {
  const n = inUse(folder);
  const file = n && join(folder, 'versions', n, 'drawing.png');
  return file && existsSync(file) ? file : '';
}

/** Takes the layers off the top of the pose. */
export function clearLayers(folder) {
  for (const f of readdirSync(folder)) if (LAYER.test(f)) rmSync(join(folder, f));
  for (const d of LAYER_DIRS) rmSync(join(folder, d), { recursive: true, force: true });
}

/** Copies a set of layers from one folder to another. */
function copyLayers(from, to) {
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(from)) if (LAYER.test(f)) cpSync(join(from, f), join(to, f));
  for (const d of LAYER_DIRS) if (existsSync(join(from, d))) cpSync(join(from, d), join(to, d), { recursive: true });
}

/** Keeps the layers on top as the version in use's, replacing what it had kept. */
export function keepInVersion(folder) {
  const n = inUse(folder);
  if (!n || !existsSync(join(folder, 'versions', n))) return;
  const kept = join(folder, 'versions', n, 'kept');
  rmSync(kept, { recursive: true, force: true });
  if (readdirSync(folder).some((f) => LAYER.test(f))) copyLayers(folder, kept);
}

/** Puts version n's kept layers on top; false if it has none yet. */
export function bringVersion(folder, n) {
  clearLayers(folder);
  const kept = join(folder, 'versions', String(n), 'kept');
  if (!existsSync(kept)) return false;
  copyLayers(kept, folder);
  return true;
}
