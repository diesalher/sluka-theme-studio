// Builds a novel theme: novel.src.css with a theme's colours, its layout
// and its character's pictures put inside (data URIs), so the result is one
// file that fetches nothing.
//
//   node build-novel.mjs <theme>          a theme from data/themes/ -> out/<its file>
//   node build-novel.mjs <theme> <who>    that theme with another character
//   node build-novel.mjs --all            every theme (also with nothing)
//
// A theme is data/themes/<id>.mjs (written by hand) or <id>.json (saved by the
// theme editor, editor.mjs): name, file, character, palette and, for a
// standing character, layout (see layoutCss), and situations: her face and
// pose at each moment (a situation of lines.mjs, see lineRules), the
// theme's own. A theme saved while themes could use their character's
// moments says moments: 'character', and takes hers (character.mjs's
// momentsOf) until it is saved again.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EXPRESSIONS, loadCharacter, momentsOf } from './character.mjs';
import { lineRules } from './lines.mjs';
import { OUT, THEMES } from './paths.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const themesDir = THEMES;

/** Where a standing character goes unless the theme says otherwise. */
export const LAYOUT = { side: 'left', col: 124, body: 176, top: 12, motion: true };

// What Sluka takes in a theme, in KB: the only place it is written. More
// room, more poses in a theme
export const LIMIT_KB = 200;

/** Every theme's id, and whether the editor saved it (json) or it is by hand. */
export function listThemes() {
  return readdirSync(themesDir)
    .filter((f) => /\.(mjs|json)$/.test(f))
    .map((f) => ({ id: f.replace(/\.(mjs|json)$/, ''), saved: f.endsWith('.json') }));
}

/** A theme's moments: its own, or (saved when themes could use hers) its character's. */
const situationsIn = (t) => (t.moments === 'character' ? momentsOf(t.character) : t.situations ?? {});

export async function loadTheme(id) {
  const json = join(themesDir, `${id}.json`);
  if (existsSync(json)) {
    const t = JSON.parse(readFileSync(json, 'utf8'));
    const { moments, ...rest } = t;
    return { id, saved: true, ...rest, situations: situationsIn(t) };
  }
  const m = await import(pathToFileURL(join(themesDir, `${id}.mjs`)).href);
  return {
    id, saved: false, name: m.name, file: m.file, character: m.character, palette: m.palette, portrait: m.portrait, layout: m.layout,
    situations: situationsIn(m),
  };
}


/**
 * Where she stands, as CSS after body.src.css: her room's width, her size,
 * how far down she starts, which side she is on and whether she moves. The
 * hover preview is smaller, by the same ratio as before.
 */
function layoutCss(layout, name = '') {
  const l = { ...LAYOUT, ...layout };
  const small = (n) => Math.round(n * 0.77);
  // Header: col is the header's height, and she has no room beside the text
  if (l.style === 'header') {
    const right = l.side === 'right';
    let css = `\n/* ---- This theme's layout: a header */\n.panel {\n  --n-col: 0px;\n  --n-banner: ${l.col}px;\n  --n-body-w: ${l.body}px;\n  --n-body-y: ${l.top}px;\n`
      + `  --n-side: ${right ? 'right' : 'left'};\n  --n-x: ${l.x ?? 18}px;\n  --n-cut: ${right ? '110deg' : '290deg'};\n  --n-name: ${JSON.stringify(name)};\n`
      + (right ? '' : '  --n-tag-left: auto;\n  --n-tag-right: 14px;\n  --n-say-left: 14px;\n  --n-say-right: auto;\n')
      + `}\n\n.panel[data-preview] {\n  --n-k: 0.77;\n  --n-banner: ${small(l.col)}px;\n  --n-body-w: ${small(l.body)}px;\n  --n-body-y: ${small(l.top)}px;\n  --n-x: ${small(l.x ?? 18)}px;\n}\n`;
    if (right) css += readFileSync(join(here, 'body-right.src.css'), 'utf8');
    css += readFileSync(join(here, 'body-header.src.css'), 'utf8');
    if (!l.motion) {
      css += `\n/* Still: she only comes in, and blinks */\n.panel[data-show]:not([data-small])::before {\n  animation: ${right ? 'n-stand-right' : 'n-stand'} 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.1) both;\n}\n`
        + `.panel[data-show]:not([data-small])::after {\n  animation: ${right ? 'n-stand-right' : 'n-stand'} 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.1) both, n-blink 7s linear 1s infinite, var(--n-speak, none) 0.72s linear 0.1s var(--n-speak-n, 1);\n}\n`;
    }
    return css;
  }
  let css = `\n/* ---- This theme's layout */\n.panel {\n  --n-col: ${l.col}px;\n  --n-body-w: ${l.body}px;\n  --n-body-y: ${l.top}px;\n  --n-shift: ${l.shift ?? 0}px;\n}\n\n`
    + `.panel[data-preview] {\n  --n-k: 0.77;\n  --n-col: ${small(l.col)}px;\n  --n-body-w: ${small(l.body)}px;\n  --n-shift: ${small(l.shift ?? 0)}px;\n}\n`;
  if (l.side === 'right') css += readFileSync(join(here, 'body-right.src.css'), 'utf8');
  // Sticker: out of the window, outlined (body-sticker.src.css)
  if (l.style === 'sticker') {
    css += readFileSync(join(here, 'body-sticker.src.css'), 'utf8');
    if (l.side === 'right') {
      css += '\n.panel:not([data-small])::before,\n.panel:not([data-small])::after {\n  left: auto;\n  right: calc(-1 * var(--n-out) - var(--n-spread) - var(--n-shift, 0px));\n}\n';
    }
  }
  // Whole: as tall as the window lets her, head to feet, whatever its height
  // (her size follows it; the sliders' size doesn't count). Half and bust
  // are the sliders' own size and height, as before.
  if (l.frame === 'whole') {
    const y = l.style === 'sticker' ? 'calc(var(--n-body-y) + var(--n-rise))' : 'var(--n-body-y)';
    const size = `auto calc(100% - ${y} - 8px)`;
    css += `\n/* Whole: head to feet, as tall as the window */\n.panel:not([data-small])::before,\n.panel:not([data-small])::after {\n`
      + `  background-size: ${size};\n  transform-origin: 50% 100%;\n  -webkit-mask-image: none;\n  mask-image: none;\n}\n`;
    // The classic one has a light and sparks behind her, which keep their size
    if (l.style !== 'sticker') css += `.panel:not([data-small])::before {\n  background-size: ${size}, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%;\n}\n`;
  }
  // A bust: she fades out under her chest, however tall the window
  if (l.frame === 'bust') {
    const y = l.style === 'sticker' ? 'calc(var(--n-body-y) + var(--n-rise))' : 'var(--n-body-y)';
    const fade = `linear-gradient(to bottom, #000 calc(${y} + var(--n-body-w) * 0.72), transparent calc(${y} + var(--n-body-w) * 0.9))`;
    css += `\n/* A bust: her head and shoulders */\n.panel:not([data-small])::before,\n.panel:not([data-small])::after {\n  -webkit-mask-image: ${fade};\n  mask-image: ${fade};\n}\n`;
  }
  if (!l.motion) {
    css += `\n/* Still: she only comes in */\n.panel[data-show]:not([data-small])::before,\n.panel[data-show]:not([data-small])::after {\n`
      + `  animation: ${l.side === 'right' ? 'n-stand-right' : 'n-stand'} 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.1) both;\n}\n`
      // Still, she blinks: it is her face, not her moving
      + `.panel[data-show]:not([data-small])::after {\n  animation: ${l.side === 'right' ? 'n-stand-right' : 'n-stand'} 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.1) both, n-blink 7s linear 1s infinite, var(--n-speak, none) 0.72s linear 0.1s var(--n-speak-n, 1);\n}\n`;
  }
  return css;
}

/**
 * The pictures as custom properties. A character with other poses in use has
 * each pose's under its name (--n-body-<pose>, --n-face-<pose>-<face>), her
 * main pose's as "main", and the main pose as the current one; lineRules
 * swaps them by situation. --n-blink is the pose's closed eyes, or none;
 * --n-talk-<face> each face's other mouth, to talk with.
 */
function pictureVars(character) {
  const poses = Object.entries(character.poses ?? {});
  if (!poses.length && !(character.own && character.blink !== 'none')) {
    return Object.entries(character.faces).map(([e, url]) => `--n-face-${e}: ${url};`)
      .concat(character.body ? [`--n-body: ${character.body};`, `--n-blink: ${character.blink ?? 'none'};`,
        ...EXPRESSIONS.map((e) => `--n-talk-${e}: ${character.talk?.[e] ?? 'none'};`)] : []);
  }
  const of = (name, pose) => [`--n-body-${name}: ${pose.body};`, `--n-blink-${name}: ${pose.blink ?? 'none'};`, ...EXPRESSIONS.map((e) => `--n-face-${name}-${e}: ${pose.faces[e]};`),
    ...EXPRESSIONS.map((e) => `--n-talk-${name}-${e}: ${pose.talk?.[e] ?? 'none'};`)];
  return [...of('main', character), ...poses.flatMap(([name, pose]) => of(name, pose)),
    '--n-body: var(--n-body-main);', '--n-blink: var(--n-blink-main);', ...EXPRESSIONS.map((e) => `--n-face-${e}: var(--n-face-main-${e});`),
    ...EXPRESSIONS.map((e) => `--n-talk-${e}: var(--n-talk-main-${e});`)];
}

/**
 * Where she is in a pose with a place of its own (layout.poses), as the
 * declarations its situations set; the theme's own place for the others.
 * The hover preview scales them by --n-k, as the layout above does.
 */
function placeOf(l, own = {}) {
  const k = (v) => `calc(${v}px * var(--n-k, 1))`;
  const p = { ...l, ...own };
  const header = l.style === 'header';
  return [`--n-body-w: ${k(p.body)};`, `--n-body-y: ${header ? k(p.top) : `${p.top}px`};`,
    header ? `--n-x: ${k(p.x ?? 18)};` : `--n-shift: ${k(p.shift ?? 0)};`].join(' ');
}
function placesOf(layout, character) {
  const l = { ...LAYOUT, ...layout };
  const own = Object.entries(l.poses ?? {}).filter(([name]) => character.poses?.[name]);
  return own.length ? Object.fromEntries([['main', placeOf(l)], ...own.map(([name, o]) => [name, placeOf(l, o)])]) : null;
}

/** The poses with no faces that blink with their own face: main if she is one. */
const blinks = (p) => p.own && p.blink !== 'none';
const ownPoses = (character) => [...(blinks(character) ? ['main'] : []),
  ...Object.entries(character.poses ?? {}).filter(([, p]) => blinks(p)).map(([name]) => name)];

/**
 * The theme's CSS, with the character `who` or its own. `alsoPoses` adds
 * poses no situation uses yet, for the editor's preview.
 */
export async function buildCss(theme, who, alsoPoses = []) {
  const situations = theme.situations ?? {};
  // Only the poses some situation uses: each one weighs
  const wanted = [...new Set([...Object.values(situations).map((s) => s.pose), ...alsoPoses].filter((p) => p && p !== 'main'))];
  const character = await loadCharacter(who || theme.character, wanted);
  const palette = `.theme[data-theme],\n.panel {\n${Object.entries(theme.palette)
    .map(([k, v]) => `  --n-${k}: ${v};`).join('\n')}\n  /* Portrait size: change these two to make her bigger or smaller */\n`
    + `  --n-portrait-w: ${theme.portrait?.w ?? 72}px;\n  --n-portrait-h: ${theme.portrait?.h ?? 84}px;\n}\n`;
  const faceVars = pictureVars(character).join('\n  ');
  // A standing character gets the column layout
  const layout = character.body ? readFileSync(join(here, 'body.src.css'), 'utf8') + layoutCss(theme.layout, character.name) : '';

  const css = readFileSync(join(here, 'novel.src.css'), 'utf8')
    .replace('{{palette}}', palette)
    .replace('{{facevars}}', faceVars)
    .replace('{{layout}}', layout)
    .replace('{{lines}}', lineRules('n', situations, Object.keys(character.poses ?? {}), ownPoses(character), character.body ? placesOf(theme.layout, character) : null));
  return { css, character };
}

/** Builds a theme into out/; returns its size in KB. */
export async function build(themeId, who) {
  const theme = await loadTheme(themeId);
  const { css, character } = await buildCss(theme, who);
  writeFileSync(join(OUT, theme.file), css);
  const kb = Buffer.byteLength(css) / 1024;
  console.log(`${theme.file} (${theme.name}, ${character.name}): ${kb.toFixed(1)} KB`);
  if (kb > LIMIT_KB * 0.95) console.warn(`Near or over Sluka's ${LIMIT_KB} KB: fewer poses, or smaller pictures.`);
  return kb;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [arg, who] = process.argv.slice(2);
  const all = !arg || arg === '--all';
  const themes = all ? listThemes().map((t) => t.id) : [arg];
  for (const t of themes) await build(t, all ? undefined : who);
}
