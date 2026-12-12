// The theme editor: a page on this computer to make novel themes without
// touching files. Its home shows the characters and the themes there are; a
// new character is made step by step (described in words or found by name,
// drawn by ComfyUI with generate-character.mjs); each character has her sheet,
// where her faces and poses are made again; a theme is her colours, where she
// stands and her face in each moment, seen on the popup as you go and saved
// as a CSS file for Sluka.
//
//   node editor.mjs              opens http://127.0.0.1:8770 in your browser
//   node editor.mjs --no-open    only starts it
//
// Everything stays here: the page talks to this script, and this script to
// ComfyUI on this computer.
import { spawn, execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LAYOUT, LIMIT_KB, buildCss, listThemes, loadTheme } from './build-novel.mjs';
import { momentsOf } from './character.mjs';
import { suggest } from './tags.mjs';
import { outfitCover, outfitImage, outfitPosts, outfitsOf } from './outfits.mjs';
import { lines } from './lines.mjs';
import { CHARACTERS, COMFY, DATA, OUT, THEMES, TRASH } from './paths.mjs';
import { LAYER, inUse, keepInVersion, versionsOf } from './versions.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8770);
const people = CHARACTERS;
// What is taken away from the editor goes here, not to nothing
const bin = TRASH;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
};

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8').trim() : '');

/** A name as a folder or file name: lowercase, no accents, dashes. */
const slug = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---- What there is

const FACES = ['neutral', 'happy', 'surprised', 'worried', 'thinking'];

/**
 * A pose's folder: its words, its versions, the one in use and the layers it
 * has (see versions.mjs), with what each weighs in a theme.
 */
/** The pose, expression and clothes a version was drawn with, or null if it didn't keep them. */
function wordsOf(dir) {
  try {
    const { pose, expression, clothes } = JSON.parse(readFileSync(join(dir, 'words.json'), 'utf8'));
    return { pose: pose ?? '', expression: expression ?? '', clothes: clothes ?? '' };
  } catch {
    return null;
  }
}

function describe(path) {
  const files = readdirSync(path);
  const named = (e) => files.find((x) => x.startsWith(`${e}.`) && !x.endsWith('.png'));
  const bytes = (f) => (f ? statSync(join(path, f)).size : 0);
  const talkFiles = Object.fromEntries(FACES.map((e) => [e, named(`talk-${e}`)]).filter(([, v]) => v));
  const faceFiles = Object.fromEntries(FACES.map((e) => [e, named(e)]).filter(([, v]) => v));
  const body = files.find((x) => x.startsWith('body.') && !x.endsWith('.png'));
  const n = inUse(path);
  return {
    faceFiles,
    talkFiles,
    blinkFile: named('blink') ?? '',
    blink: !!named('blink'),
    talk: Object.keys(talkFiles).length,
    pose: read(join(path, 'pose.txt')),
    expression: read(join(path, 'expression.txt')),
    // What she wears: her usual clothes, or a pose's own, which take their place
    clothes: read(join(path, 'clothes.txt')),
    inUse: n,
    // Each with the room it leaves around her (margins.py): none at the top or the bottom, she was cut
    versions: versionsOf(path).map((v) => {
      const [top, bottom] = read(join(v.dir, 'margins.txt')).split(' ').map(Number);
      // Kept with more than her figure: faces, blink or mouth
      const animated = v.kept && readdirSync(join(v.dir, 'kept')).some((f) => LAYER.test(f) && !f.startsWith('body.'));
      return {
        n: v.n, model: v.model, kept: v.kept, animated, raw: existsSync(join(v.dir, 'unrefined.png')),
        edge: top <= 2 || bottom <= 2, widened: existsSync(join(v.dir, 'unwidened.png')),
        // The words it was drawn with (words.json), to go back to them
        words: wordsOf(v.dir),
      };
    }),
    // What the version in use was drawn with: its faces are made with the same
    model: versionsOf(path).find((v) => v.n === n)?.model ?? 'turbo',
    standing: !!body,
    body,
    faces: Object.keys(faceFiles),
    // What its layers weigh, as files: a theme takes them as text, a third more
    sizes: {
      body: bytes(body),
      faces: Object.values(faceFiles).reduce((a, f) => a + bytes(f), 0),
      blink: bytes(named('blink')),
      talk: Object.values(talkFiles).reduce((a, f) => a + bytes(f), 0),
    },
  };
}

/** A value written in a hand-written .mjs (export const name = '…'), read without running it. */
const constIn = (file, key) => read(file).match(new RegExp(`export const ${key} = '([^']*)'`))?.[1] ?? '';

/** A drawn character's face as SVG (characters/<id>.mjs), read again if the file changed. */
async function drawnFace(id, face) {
  if (!/^[a-z0-9-]+$/.test(id ?? '')) throw new Error('bad id');
  const file = join(people, `${id}.mjs`);
  if (!existsSync(file)) throw new Error('That character is gone.');
  const m = await import(`${pathToFileURL(file).href}?t=${statSync(file).mtimeMs}`);
  return m.faces?.[face] ?? m.faces?.neutral ?? '';
}

function characters() {
  return readdirSync(people).map((f) => {
    const path = join(people, f);
    if (f.endsWith('.mjs')) return { id: f.slice(0, -4), name: constIn(path, 'name') || f.slice(0, -4), drawn: true };
    if (!statSync(path).isDirectory()) return null;
    const posesDir = join(path, 'poses');
    return {
      id: f,
      name: read(join(path, 'name.txt')) || f,
      description: read(join(path, 'description.txt')),
      look: read(join(path, 'expression.txt')),
      gender: read(join(path, 'gender.txt')) === 'boy' ? 'boy' : 'girl',
      // Her face and pose at each moment: how a new theme with her starts
      moments: momentsOf(f),
      ...describe(path),
      // Her other poses, each with its own pictures
      poses: existsSync(posesDir)
        ? readdirSync(posesDir).filter((p) => statSync(join(posesDir, p)).isDirectory()).map((p) => ({ id: p, ...describe(join(posesDir, p)) }))
        : [],
    };
  }).filter(Boolean);
}

/** The situations a theme can give a face and a pose, from lines.mjs. */
// What the editor shows of each: its name, its face, and the words she says when it is the pointer over something
const situations = () => lines.map((l) => ({ id: l.id, label: l.label, face: l.face, say: l.when.includes(':hover') ? l.en ?? '' : '' }));

/** A theme, or what can be said of one that doesn't load (a hand-written one with an error, say). */
async function loadOrBroken(id) {
  try {
    return await loadTheme(id);
  } catch (e) {
    const file = join(THEMES, `${id}.mjs`);
    return { id, saved: false, broken: e.message, name: constIn(file, 'name') || id, file: constIn(file, 'file'), character: constIn(file, 'character') };
  }
}

async function themes() {
  return Promise.all(listThemes().map(async ({ id }) => {
    const t = await loadOrBroken(id);
    // How much its CSS weighs, as it was last saved
    const css = t.file ? join(OUT, t.file) : '';
    const kb = css && existsSync(css) ? statSync(css).size / 1024 : null;
    return { ...t, kb, layout: { ...LAYOUT, ...t.layout } };
  }));
}

/**
 * Builds again the themes that use a character, so they show her as she is
 * now; returns what each weighs.
 */
async function rebuildFor(character) {
  const out = [];
  for (const { id } of listThemes()) {
    const t = await loadOrBroken(id);
    if (t.character !== character || !t.file || t.broken) continue;
    const { css } = await buildCss(t);
    writeFileSync(join(OUT, t.file), css);
    out.push({ name: t.name, kb: Buffer.byteLength(css) / 1024 });
  }
  return out;
}

/** The themes that show a pose of a character's at some moment. */
async function usersOf(character, pose) {
  const uses = (situations) => Object.values(situations ?? {}).some((s) => s.pose === pose);
  return (await themes()).filter((t) => t.character === character && uses(t.situations)).map((t) => `“${t.name}”`);
}

/** Situations as the page sends them, made safe: only lines.mjs's, a face of the five, a pose by its id. */
function cleanSituations(raw) {
  const known = new Set(lines.map((x) => x.id));
  const out = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    if (!known.has(k)) continue;
    const s = {};
    if (FACES.includes(v?.face)) s.face = v.face;
    if (/^[a-z0-9-]+$/.test(v?.pose ?? '') && v.pose !== 'main') s.pose = v.pose;
    if (Object.keys(s).length) out[k] = s;
  }
  return out;
}

/** A pose's folder from "character" or "character/pose", or an error. */
function poseFolder(id) {
  if (!/^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(id ?? '')) throw new Error('bad id');
  const [who, pose] = id.split('/');
  const folder = pose ? join(people, who, 'poses', pose) : join(people, who);
  if (!existsSync(folder)) throw new Error('That pose is gone.');
  return { who, pose, folder };
}

// The files of each layer, on top and lossless in layers/; a face takes its mouth
const layerFiles = (what) => {
  const names = what === 'blink' ? ['blink'] : what === 'talk' ? FACES.map((f) => `talk-${f}`)
    : FACES.includes(what) ? [what, `talk-${what}`, ...(what === 'neutral' ? ['blink'] : [])]
    : what === 'faces' ? [...FACES, ...FACES.map((f) => `talk-${f}`), 'blink'] : [];
  return names;
};
// Her full-size faces, which blink and mouth start from (revision/<expression>.png)
const REVISION = { neutral: 'calm', happy: 'happy', surprised: 'surprised', worried: 'worried', thinking: 'thinking' };

/**
 * Takes a layer off a pose's version in use: all its faces (with the blink
 * and mouths made over them: the drawing's own face shows again), one face
 * (with its mouth; the calm one, with the blink too), its blink or its
 * mouths. Its version keeps it gone; the themes are built again.
 */
async function removeLayer({ id, what }) {
  const { who, folder } = poseFolder(id);
  const names = layerFiles(what);
  if (!names.length) throw new Error('bad layer');
  for (const f of readdirSync(folder)) if (LAYER.test(f) && names.includes(f.replace(/\.[a-z]+$/, ''))) rmSync(join(folder, f));
  for (const n of names) rmSync(join(folder, 'layers', `${n}.png`), { force: true });
  const faces = what === 'faces' ? FACES : FACES.includes(what) ? [what] : [];
  for (const f of faces) rmSync(join(folder, 'revision', `${REVISION[f]}.png`), { force: true });
  keepInVersion(folder);
  return rebuildFor(who);
}

/** Deletes for good one version of a pose, or all those not in use. Never the one in use. */
function removeVersions({ id, n, all }) {
  const { folder } = poseFolder(id);
  const now = inUse(folder);
  const gone = versionsOf(folder).filter((v) => v.n !== now && (all || v.n === String(n)));
  if (!gone.length) throw new Error(all ? 'There are no spare versions.' : 'That version can’t be deleted.');
  for (const v of gone) rmSync(v.dir, { recursive: true, force: true });
  return gone.length;
}

/**
 * Takes a character or a theme away from the editor: into trash/, with
 * the time, to bring it back by hand. Not one written by hand, nor a
 * character a theme still uses.
 */
async function remove({ kind, id, withThemes = false }, stampGiven = '') {
  if (!/^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(id ?? '') || (kind !== 'pose' && id.includes('/'))) throw new Error('bad id');
  const stamp = stampGiven || new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  const away = (from, name) => {
    mkdirSync(join(bin, kind === 'theme' ? 'themes' : 'characters'), { recursive: true });
    renameSync(from, join(bin, kind === 'theme' ? 'themes' : 'characters', `${stamp}-${name}`));
  };
  if (kind === 'theme') {
    // Saved by the editor (JSON) or written by hand (.mjs): both go, with their CSS
    const ext = existsSync(join(THEMES, `${id}.json`)) ? 'json' : 'mjs';
    const file = join(THEMES, `${id}.${ext}`);
    if (!existsSync(file)) throw new Error('That theme is gone.');
    const t = await loadOrBroken(id);
    away(file, `${id}.${ext}`);
    const css = t.file ? join(OUT, t.file) : '';
    if (css && existsSync(css)) away(css, t.file);
    return;
  }
  if (kind === 'pose') {
    const { who, pose, folder } = poseFolder(id);
    if (!pose) throw new Error('Her reference can’t be removed: it is her.');
    const users = await usersOf(who, pose);
    if (users.length) throw new Error(`Used in ${users.join(', ')}: take it out of those moments first.`);
    mkdirSync(join(bin, 'poses'), { recursive: true });
    renameSync(folder, join(bin, 'poses', `${stamp}-${who}~${pose}`));
    return;
  }
  // A folder of pictures, or a drawing written by hand (<id>.mjs)
  const folder = existsSync(join(people, id)) ? join(people, id) : join(people, `${id}.mjs`);
  if (!existsSync(folder)) throw new Error('That character is gone.');
  const used = (await themes()).filter((t) => t.character === id);
  if (used.length && !withThemes) throw new Error(`Used by ${used.map((t) => `“${t.name}”`).join(', ')}: remove those themes first, or give them another character.`);
  // Her themes go with her, at the same moment: restoring her brings them back too
  for (const t of used) await remove({ kind: 'theme', id: t.id }, stamp);
  away(folder, folder.endsWith('.mjs') ? `${id}.mjs` : id);
}

// ---- The bin: what was taken away, to bring back or delete for good

// Each thing in the bin starts with when it went: 2026-12-10-14-03-22-
const STAMP = /^(\d{4}-\d{2}-\d{2})-(\d{2})-(\d{2})-(\d{2})-(.+)$/;

/** The bytes a file or folder takes. */
function sizeOf(path) {
  const st = statSync(path);
  if (!st.isDirectory()) return st.size;
  return readdirSync(path).reduce((sum, f) => sum + sizeOf(join(path, f)), 0);
}

/**
 * What is in the bin: each character (her folder) and each theme (its JSON
 * and the CSS that went with it), with its name, when it was taken away and
 * what it takes on disk.
 */
function trash() {
  const out = [];
  const folder = (kind) => join(bin, kind === 'theme' ? 'themes' : 'characters');
  const gone = folder('character');
  if (existsSync(gone)) {
    for (const entry of readdirSync(gone)) {
      const m = entry.match(STAMP);
      const path = join(gone, entry);
      if (!m) continue;
      if (m[5].endsWith('.mjs')) {
        // Drawn by hand: one file
        out.push({
          kind: 'character', entry, id: m[5].slice(0, -4), name: constIn(path, 'name') || m[5].slice(0, -4), drawn: true,
          when: `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`, bytes: sizeOf(path), paths: [path], body: '',
        });
        continue;
      }
      if (!statSync(path).isDirectory()) continue;
      const files = readdirSync(path);
      out.push({
        kind: 'character', entry, id: m[5], name: read(join(path, 'name.txt')) || m[5],
        when: `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`, bytes: sizeOf(path), paths: [path],
        body: files.find((f) => f.startsWith('body.') && !f.endsWith('.png')) ?? '',
      });
    }
  }
  const posesDir = join(bin, 'poses');
  if (existsSync(posesDir)) {
    for (const entry of readdirSync(posesDir)) {
      const m = entry.match(STAMP);
      const path = join(posesDir, entry);
      if (!m || !m[5].includes('~') || !statSync(path).isDirectory()) continue;
      const [who, pose] = m[5].split('~');
      const files = readdirSync(path);
      out.push({
        kind: 'pose', entry, id: `${who}/${pose}`, name: `${read(join(people, who, 'name.txt')) || who} · ${pose}`,
        when: `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`, bytes: sizeOf(path), paths: [path], character: who,
        body: files.find((f) => f.startsWith('body.') && !f.endsWith('.png')) ?? '',
      });
    }
  }
  const themesDir = folder('theme');
  if (existsSync(themesDir)) {
    const all = readdirSync(themesDir);
    for (const entry of all.filter((f) => /\.(json|mjs)$/.test(f))) {
      const m = entry.match(STAMP);
      if (!m) continue;
      const path = join(themesDir, entry);
      let t = {};
      try {
        // A hand-written one isn't run from the bin: its name and file are read off it
        const text = readFileSync(path, 'utf8');
        if (entry.endsWith('.json')) t = JSON.parse(text);
        else for (const k of ['name', 'file', 'character']) t[k] = text.match(new RegExp(`export const ${k} = '([^']*)'`))?.[1];
      } catch { /* shown by its file name */ }
      const stamp = entry.slice(0, 20);
      const css = t.file && all.includes(stamp + t.file) ? join(themesDir, stamp + t.file) : '';
      const paths = css ? [path, css] : [path];
      out.push({
        kind: 'theme', entry, id: m[5].replace(/\.(json|mjs)$/, ''), ext: m[5].split('.').pop(), name: t.name || m[5], file: t.file ?? '', character: t.character ?? '',
        when: `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`, bytes: paths.reduce((sum, p) => sum + sizeOf(p), 0), paths,
      });
    }
  }
  return out.sort((a, b) => b.when.localeCompare(a.when));
}

/** Brings something back from the bin, or deletes it (or everything) for good. */
function binAction({ action, kind, entry }) {
  const all = trash();
  if (action === 'empty') {
    for (const t of all) for (const p of t.paths) rmSync(p, { recursive: true, force: true });
    return;
  }
  // Only what the bin has: its paths come from the listing, never from the request
  const t = all.find((x) => x.kind === kind && x.entry === entry);
  if (!t) throw new Error('That is no longer in the trash.');
  if (action === 'delete') {
    for (const p of t.paths) rmSync(p, { recursive: true, force: true });
    return;
  }
  if (action !== 'restore') throw new Error('bad action');
  if (kind === 'pose') {
    const [who, pose] = t.id.split('/');
    if (!existsSync(join(people, who))) throw new Error('Its character is gone: restore the character first.');
    const to = join(people, who, 'poses', pose);
    if (existsSync(to)) throw new Error(`She already has a pose “${pose}”: remove it first.`);
    mkdirSync(join(people, who, 'poses'), { recursive: true });
    renameSync(t.paths[0], to);
    return;
  }
  if (kind === 'character') {
    const to = join(people, t.id);
    if (existsSync(to) || existsSync(`${to}.mjs`)) throw new Error(`There is already a character “${t.id}”: remove it first, or restore it by hand under another name.`);
    renameSync(t.paths[0], t.drawn ? `${to}.mjs` : to);
    // The themes that went with her (at the same moment) come back with her, those that can
    for (const x of all.filter((y) => y.kind === 'theme' && y.character === t.id && y.entry.slice(0, 20) === t.entry.slice(0, 20))) {
      try { binAction({ action: 'restore', kind: 'theme', entry: x.entry }); } catch { /* one in the way stays in the bin */ }
    }
    return;
  }
  const to = join(THEMES, `${t.id}.${t.ext}`);
  if (existsSync(join(THEMES, `${t.id}.json`)) || existsSync(join(THEMES, `${t.id}.mjs`))) throw new Error(`There is already a theme “${t.id}”: remove it first, or restore it by hand under another name.`);
  const css = t.file && join(OUT, t.file);
  if (t.paths[1] && existsSync(css)) throw new Error(`There is already an out/${t.file}: remove it first.`);
  renameSync(t.paths[0], to);
  if (t.paths[1]) renameSync(t.paths[1], css);
}

/** Whether ComfyUI is open, how much of the card's memory is free, and whether the big model is loaded. */
async function status() {
  const out = { comfy: false };
  try {
    const stats = await (await fetch(`${COMFY}/system_stats`, { signal: AbortSignal.timeout(1500) })).json();
    const gpu = stats.devices?.[0];
    out.comfy = true;
    if (gpu) out.vramFree = gpu.vram_free / 2 ** 30;
  } catch { /* closed */ }
  out.llama = await new Promise((res) => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq llama-server.exe', '/NH'], (err, stdout) => res(!err && /llama-server/i.test(stdout)));
  });
  return out;
}

// ---- Requests

async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

const json = (res, data, code = 200) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
};

/** Saves what a character looks like; a new one gets her folder. */
function saveCharacter({ id: given, name, description, look, pose, clothes, gender, fresh }) {
  let id = slug(given || name || '');
  if (!id) throw new Error('Give her a name.');
  // A new one never takes the folder of another with the same name
  if (fresh) {
    const base = id;
    for (let n = 2; existsSync(join(people, id)) || existsSync(join(people, `${id}.mjs`)); n++) id = `${base}-${n}`;
  }
  const folder = join(people, id);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'name.txt'), name.trim());
  writeFileSync(join(folder, 'description.txt'), description.trim());
  writeFileSync(join(folder, 'expression.txt'), (look ?? '').trim());
  writeFileSync(join(folder, 'pose.txt'), (pose ?? '').trim());
  if (clothes != null) writeFileSync(join(folder, 'clothes.txt'), String(clothes).trim());
  if (gender) writeFileSync(join(folder, 'gender.txt'), gender === 'boy' ? 'boy' : 'girl');
  return id;
}

/**
 * A copy of a character, for a theme duplicated: each theme has drawings of
 * its own. Only the version in use of each pose goes (the others stay with
 * her); returns the copy's id.
 */
function copyCharacter({ id }) {
  if (!/^[a-z0-9-]+$/.test(id ?? '') || !existsSync(join(people, id))) throw new Error('bad id');
  let n = 2;
  while (existsSync(join(people, `${id}-${n}`)) || existsSync(join(people, `${id}-${n}.mjs`))) n++;
  const to = `${id}-${n}`;
  cpSync(join(people, id), join(people, to), {
    recursive: true,
    filter: (src) => {
      const m = /^(.*)[\\/]versions[\\/]([^\\/]+)$/.exec(src);
      return !m || inUse(m[1]) === m[2];
    },
  });
  return to;
}

/** Saves another pose of a character's (made if new); returns its id. */
function savePose({ character, id: given, name, pose, expression, clothes }) {
  if (!/^[a-z0-9-]+$/.test(character ?? '') || !existsSync(join(people, character))) throw new Error('Save the character first.');
  const id = slug(given || name || '');
  if (!id || id === 'main') throw new Error('Give the pose another name.');
  const folder = join(people, character, 'poses', id);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'pose.txt'), String(pose ?? '').trim());
  if (expression != null) writeFileSync(join(folder, 'expression.txt'), String(expression).trim());
  if (clothes != null) writeFileSync(join(folder, 'clothes.txt'), String(clothes).trim());
  return id;
}

/**
 * Runs generate-character.mjs and sends what it prints as it goes, a line at
 * a time, ending with "ok" or "error".
 */
const STEPS = { versions: 'versions', widen: 'widen', use: 'use', faces: 'faces', blink: 'blink', talk: 'talk' };
function generate(res, { id, step, n, count, seed, faces, like, model }) {
  if (!STEPS[step]) return json(res, { error: 'bad step' }, 400);
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
  const args = ['generate-character.mjs', id, STEPS[step]];
  if (step === 'versions') args.push(String(Math.max(1, Math.min(8, Number(count) || 4))));
  if (step === 'use' || step === 'widen') args.push(String(Number(n) || 1));
  if (step === 'faces' || step === 'talk') {
    const list = Array.isArray(faces) ? faces.filter((f) => FACES.includes(f)) : [];
    if (list.length) args.push(list.join(','));
  }
  const env = { ...process.env, COMFY_URL: COMFY };
  if (seed) env.SEED = String(seed);
  // A pose drawn from the words alone, not again beside her main figure
  if (like === false) env.LIKENESS = '0';
  // Her candidates with Anima Aesthetic (slower, more faithful to the words)
  // or Anima Base (softer finish; her faces then take Base too)
  if (['aesthetic', 'base'].includes(model)) env.MODEL = model;
  const child = spawn(process.execPath, args, { cwd: here, env });
  child.stdout.on('data', (d) => res.write(d));
  child.stderr.on('data', (d) => res.write(d));
  child.on('close', async (code) => {
    // New pictures on a version in use: the themes that show her, again
    if (code === 0 && !['versions', 'widen'].includes(step)) {
      try {
        for (const t of await rebuildFor(id.split('/')[0])) res.write(`Theme “${t.name}” up to date: ${t.kb.toFixed(1)} KB${t.kb > LIMIT_KB ? ` (over ${LIMIT_KB} KB)` : ''}\n`);
      } catch (e) { res.write(`The themes could not be rebuilt: ${e.message}\n`); }
    }
    res.end(code === 0 ? '\nok\n' : '\nerror\n');
  });
}

/** A theme as the page sends it, made safe to build. */
function themeFrom(t) {
  const palette = Object.fromEntries(Object.entries(t.palette ?? {})
    .filter(([k]) => /^[a-z0-9-]+$/.test(k))
    .map(([k, v]) => [k, String(v).replace(/[;{}]/g, '')]));
  const n = (v, d, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+v) ? +v : d));
  const l = t.layout ?? {};
  const layout = {
    side: l.side === 'right' ? 'right' : 'left',
    col: n(l.col, LAYOUT.col, 60, 260),
    body: n(l.body, LAYOUT.body, 80, 560),
    // Below 0 her head comes out above the window (the sticker style)
    top: n(l.top, LAYOUT.top, -100, 120),
    motion: l.motion !== false,
  };
  if (['sticker', 'header'].includes(l.style)) layout.style = l.style;
  // How much of her shows: whole, or a bust (none: as far as the window goes)
  if (['whole', 'bust'].includes(l.frame)) layout.frame = l.frame;
  // The header: how far she is from her side
  if (layout.style === 'header') layout.x = n(l.x, 18, -80, 260);
  // The sticker: how far sideways she is moved from her place (dragging her)
  if (layout.style === 'sticker' && Number.isFinite(+l.shift) && +l.shift) layout.shift = n(l.shift, 0, -220, 220);
  // A pose's own place: its size, height and how far across, apart from the others
  const own = Object.entries(l.poses && typeof l.poses === 'object' ? l.poses : {})
    .filter(([name, o]) => /^[a-z0-9-]+$/i.test(name) && name !== 'main' && o && typeof o === 'object')
    .map(([name, o]) => [name, {
      top: n(o.top, layout.top, -100, 120), body: n(o.body, layout.body, 80, 560),
      ...(layout.style === 'header' ? { x: n(o.x, layout.x, -80, 260) } : layout.style === 'sticker' ? { shift: n(o.shift, 0, -220, 220) } : {}),
    }]);
  if (own.length) layout.poses = Object.fromEntries(own);
  const character = String(t.character ?? '');
  if (!/^[a-z0-9-]+$/i.test(character)) throw new Error('Choose a character.');
  // Its moments: another face or pose by situation, only what differs from lines.mjs. A page
  // opened before themes kept their own may still send "use hers": hers are copied in
  const situations = cleanSituations(t.moments === 'character' ? momentsOf(character) : t.situations);
  return { name: String(t.name ?? '').trim(), character, palette, layout, situations };
}

async function api(req, res, path) {
  if (path === '/api/state' && req.method === 'GET') {
    const inBin = trash().map(({ paths, ...t }) => t);
    return json(res, { characters: characters(), themes: await themes(), situations: situations(), status: await status(), bin: inBin, limit: LIMIT_KB });
  }
  if (path === '/api/status') return json(res, await status());
  // A drawn character's face, as a picture
  if (path === '/api/drawn' && req.method === 'GET') {
    const q = new URL(req.url, 'http://localhost').searchParams;
    res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
    return res.end(await drawnFace(q.get('id'), q.get('face') ?? 'neutral'));
  }
  // Danbooru's tags for what is being typed (tags.mjs)
  if (path === '/api/tags') {
    const q = new URL(req.url, 'http://localhost').searchParams;
    return json(res, suggest(q.get('q') ?? '', 12, q.get('kind') ?? ''));
  }
  // What a character Danbooru knows can wear, and a picture of each (outfits.mjs)
  if (path === '/api/outfits') {
    return json(res, await outfitsOf(new URL(req.url, 'http://localhost').searchParams.get('tag') ?? ''));
  }
  // An outfit's card picture, more of its pictures, and each picture, brought from Danbooru
  if (path === '/api/outfit-cover' || path === '/api/outfit-img') {
    const q = new URL(req.url, 'http://localhost').searchParams;
    const url = path === '/api/outfit-img' ? q.get('u') : await outfitCover(q.get('tags') ?? '', q.get('of') ?? '', q.get('r') ?? 'g').catch(() => '');
    const pic = await outfitImage(url);
    if (!pic) { res.writeHead(404); return res.end(); }
    // A picture is always the same; which one covers an outfit depends on the others shown
    res.writeHead(200, { 'Content-Type': pic.type, 'Cache-Control': path === '/api/outfit-img' ? 'max-age=86400' : 'no-store' });
    return res.end(pic.bytes);
  }
  if (path === '/api/outfit-pics') {
    const q = new URL(req.url, 'http://localhost').searchParams;
    const img = (u) => `/api/outfit-img?u=${encodeURIComponent(u)}`;
    try {
      return json(res, (await outfitPosts(q.get('tags') ?? '', q.get('r') ?? 'g')).slice(0, 24).map((p) => ({ id: p.id, solo: p.solo, small: img(p.small), big: img(p.big), wears: p.wears })));
    } catch (e) { return json(res, { error: `Danbooru couldn’t be asked (${e.message}).` }); }
  }
  if (path === '/api/css' && req.method === 'POST') {
    const b = await body(req);
    const t = themeFrom(b);
    // The pose being made in the editor, to see it before any situation uses it
    const { css } = await buildCss(t, undefined, /^[a-z0-9-]+$/.test(b.preview ?? '') ? [b.preview] : []);
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    return res.end(css);
  }
  if (path === '/api/theme' && req.method === 'POST') {
    const b = await body(req);
    const t = themeFrom(b);
    const id = slug(t.name);
    if (!id) return json(res, { error: 'Give the theme a name.' }, 400);
    // The theme this was opened as, if the editor saved it: under another
    // name it is renamed, not copied
    const was = /^[a-z0-9-]+$/.test(b.id ?? '') && existsSync(join(THEMES, `${b.id}.json`)) ? b.id : '';
    if (existsSync(join(THEMES, `${id}.mjs`))) {
      return json(res, { error: `“${t.name}” is a hand-written theme: save it under another name.` }, 400);
    }
    // Never over another theme
    if (id !== was && existsSync(join(THEMES, `${id}.json`))) {
      return json(res, { error: `There is already a theme called “${t.name}”: choose another name.` }, 400);
    }
    const saved = {
      name: t.name, file: `novel-${id}.css`, character: t.character, palette: t.palette, layout: t.layout, situations: t.situations,
    };
    writeFileSync(join(THEMES, `${id}.json`), `${JSON.stringify(saved, null, 2)}\n`);
    const { css } = await buildCss(saved);
    const out = join(OUT, saved.file);
    writeFileSync(out, css);
    // Renamed: its old file and CSS go, the new ones have all of it
    let renamed = false;
    if (was && was !== id) {
      const old = JSON.parse(readFileSync(join(THEMES, `${was}.json`), 'utf8'));
      rmSync(join(THEMES, `${was}.json`));
      if (/^[\w.-]+\.css$/.test(old.file ?? '') && old.file !== saved.file) rmSync(join(OUT, old.file), { force: true });
      renamed = true;
    }
    return json(res, { id, file: out, kb: Buffer.byteLength(css) / 1024, renamed });
  }
  if (path === '/api/character-copy' && req.method === 'POST') {
    return json(res, { id: copyCharacter(await body(req)) });
  }
  if (path === '/api/character' && req.method === 'POST') {
    return json(res, { id: saveCharacter(await body(req)) });
  }
  if (path === '/api/remove' && req.method === 'POST') {
    await remove(await body(req));
    return json(res, { ok: true });
  }
  if (path === '/api/bin' && req.method === 'POST') {
    binAction(await body(req));
    return json(res, { ok: true });
  }
  if (path === '/api/layer' && req.method === 'POST') {
    return json(res, { themes: await removeLayer(await body(req)) });
  }
  if (path === '/api/version' && req.method === 'POST') {
    return json(res, { removed: removeVersions(await body(req)) });
  }
  if (path === '/api/pose' && req.method === 'POST') {
    return json(res, { id: savePose(await body(req)) });
  }
  if (path === '/api/generate' && req.method === 'POST') {
    const b = await body(req);
    // A character, or character/pose
    if (!/^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(b.id ?? '')) return json(res, { error: 'bad id' }, 400);
    if (!existsSync(join(people, b.id.split('/')[0], 'description.txt'))) return json(res, { error: 'Save her description first.' }, 400);
    return generate(res, b);
  }
  return json(res, { error: 'no such thing' }, 404);
}

// What the page may ask for: itself, the popup mock and Sluka's stylesheet,
// the pictures of the characters (also those in the trash), and the themes'
// CSS files (/out/…), shown small on Home
const SERVED = [...['editor.html', 'preview.html', 'vendor'].map((p) => join(here, p)), CHARACTERS, TRASH, OUT];

/** The page, and the mock and pictures it shows: /data/… is data/, wherever it is (paths.mjs). */
function file(res, path) {
  const asked = decodeURIComponent(path);
  const target = path === '/' ? join(here, 'editor.html')
    : asked.startsWith('/data/') ? normalize(join(DATA, asked.slice(6)))
    : asked.startsWith('/out/') ? normalize(join(OUT, asked.slice(5))) : normalize(join(here, asked));
  if (!SERVED.some((p) => target === p || target.startsWith(p + sep))) return json(res, { error: 'no' }, 403);
  if (!existsSync(target) || !statSync(target).isFile()) return json(res, { error: 'not found' }, 404);
  res.writeHead(200, { 'Content-Type': TYPES[extname(target).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(readFileSync(target));
}

// Only this editor's own page may talk to it. A page from anywhere else, open
// in the same browser, can still send requests to 127.0.0.1 (a form or a
// fetch it never reads the answer of): without this it could remove things,
// empty the trash or start drawing. Its address has to be this one (a site
// that points its own name at 127.0.0.1 sends that name), and the browser
// says where a request comes from: Origin, and Sec-Fetch-Site in browsers
// that send it. A program on this computer sends neither, and may.
const OWN = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
function fromHere(req) {
  if (!OWN.has(req.headers.host ?? '')) return false;
  const origin = req.headers.origin;
  if (origin && !OWN.has(origin.replace(/^http:\/\//, ''))) return false;
  const site = req.headers['sec-fetch-site'];
  return !site || site === 'same-origin' || site === 'none';
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (!fromHere(req)) return json(res, { error: 'Only the editor’s own page can use it.' }, 403);
  try {
    if (pathname.startsWith('/api/')) await api(req, res, pathname);
    else file(res, pathname);
  } catch (e) {
    if (!res.headersSent) json(res, { error: e.message }, 500);
    else res.end(`\n${e.message}\nerror\n`);
  }
}).listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`Theme editor: ${url}  (Ctrl+C to stop)`);
  if (!process.argv.includes('--no-open')) spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
});
