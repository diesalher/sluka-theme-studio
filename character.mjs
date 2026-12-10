// Loads a character for the themes: its name and one picture per expression,
// each as a CSS url() with the picture inside (a data URI), so the theme
// fetches nothing.
//
// A character is either drawn (data/characters/<id>.mjs, exporting name and
// faces) or a folder of pictures (data/characters/<id>/), one per expression:
//   neutral, happy, surprised, worried, thinking   (.png, .webp, .avif, .jpg or .svg)
// and optionally name.txt with the name to show. Only neutral is required:
// a missing expression uses neutral.
//
// Or, standing (as generate-character.mjs makes them): body.avif, her whole
// figure, and for each expression a layer of the same size with only her
// face, laid over the figure. Then body is the figure; without neutral.avif
// she shows her figure's own face when calm. blink.avif, if there is one, is
// her calm face's eyes closed, for a moment now and then. A pose with no
// faces at all shows its own in every moment, and blinks and talks with it.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CHARACTERS } from './paths.mjs';

export const EXPRESSIONS = ['neutral', 'happy', 'surprised', 'worried', 'thinking'];
const TYPES = { '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' };

/** An SVG as a data URI: # and the angle brackets escaped, the rest left readable. */
export const svgUri = (text) => `url("data:image/svg+xml,${text
  .replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')
  .replace(/"/g, "'").replace(/\s*\n\s*/g, ' ')}")`;

const fileUri = (path) => {
  const type = TYPES[extname(path).toLowerCase()];
  if (type === 'image/svg+xml') return svgUri(readFileSync(path, 'utf8'));
  return `url("data:${type};base64,${readFileSync(path).toString('base64')}")`;
};

/** A standing figure and her face layers, from a folder; null if it has no figure. */
function standing(folder) {
  if (!existsSync(folder)) return null;
  const files = readdirSync(folder);
  const pick = (expr) => files.find((f) => f.toLowerCase().startsWith(`${expr}.`) && TYPES[extname(f).toLowerCase()]);
  if (!pick('body')) return null;
  // Each face she has; none for one she hasn't, which leaves her figure's own
  const faces = {};
  for (const expr of EXPRESSIONS) faces[expr] = pick(expr) ? fileUri(join(folder, pick(expr))) : 'none';
  // Her calm face with her eyes closed, to blink
  const blink = pick('blink') ? fileUri(join(folder, pick('blink'))) : 'none';
  // Each face talking: its mouth the other way (talk-happy.avif…)
  const talk = {};
  for (const expr of EXPRESSIONS) talk[expr] = pick(`talk-${expr}`) ? fileUri(join(folder, pick(`talk-${expr}`))) : 'none';
  // No faces: the drawing's own face is the one shown in every moment, so its
  // blink and its mouth (talk-neutral) go with any of them
  const own = EXPRESSIONS.every((e) => faces[e] === 'none');
  if (own) for (const expr of EXPRESSIONS) talk[expr] = talk.neutral;
  return { faces, body: fileUri(join(folder, pick('body'))), blink, talk, own };
}

/**
 * Her moments: another face or pose for a situation of lines.mjs, as
 * { <situation>: { face?, pose? } } (pose "main" is her reference). They are
 * hers, in data/characters/<id>/moments.json: a new theme with her starts
 * with a copy, and keeps its own from then on. A drawn character has none.
 */
export function momentsOf(id) {
  const file = join(CHARACTERS, id, 'moments.json');
  if (!/^[a-z0-9-]+$/i.test(id ?? '') || !existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

/** The other poses a standing character has (characters/<id>/poses/<pose>/ with a figure). */
export function listPoses(id) {
  const dir = join(CHARACTERS, id, 'poses');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((p) => readdirSync(join(dir, p)).some((f) => f.startsWith('body.')));
}

/**
 * { name, faces: { neutral: 'url(...)', … }, body?, poses? } for the
 * character `id`; poses has, for each of `poses` she has, its own body and
 * faces. Only the ones asked for: each weighs in the theme.
 */
export async function loadCharacter(id, poses = []) {
  const folder = join(CHARACTERS, id);
  if (existsSync(folder)) {
    const files = readdirSync(folder);
    const pick = (expr) => files.find((f) => f.toLowerCase().startsWith(`${expr}.`) && TYPES[extname(f).toLowerCase()]);
    const nameFile = join(folder, 'name.txt');
    const name = existsSync(nameFile) ? readFileSync(nameFile, 'utf8').trim() : id;
    const main = standing(folder);
    if (main) {
      const others = {};
      for (const p of poses) {
        const pose = standing(join(folder, 'poses', p));
        if (pose) others[p] = pose;
      }
      return { name, ...main, poses: others };
    }
    if (!pick('neutral')) throw new Error(`${folder} needs a neutral picture (neutral.png, .webp, .avif, .jpg or .svg)`);
    const faces = {};
    for (const expr of EXPRESSIONS) faces[expr] = fileUri(join(folder, pick(expr) || pick('neutral')));
    return { name, faces };
  }
  const module = join(CHARACTERS, `${id}.mjs`);
  if (!existsSync(module)) throw new Error(`no character "${id}": make data/characters/${id}/ or data/characters/${id}.mjs`);
  const drawn = await import(pathToFileURL(module).href);
  const faces = {};
  for (const expr of EXPRESSIONS) faces[expr] = svgUri(drawn.faces[expr] || drawn.faces.neutral);
  return { name: drawn.name, faces };
}
