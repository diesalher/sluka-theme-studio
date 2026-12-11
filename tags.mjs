// Danbooru's tags, to suggest them while describing a character: the list of
// the tag-autocomplete extension for Stable Diffusion (danbooru.csv, MIT,
// github.com/DominikDoom/a1111-sd-webui-tagcomplete), one line per tag:
//   name,category,posts,"alias,alias"
// Anima learnt from Danbooru's pictures and their tags: the more pictures a
// tag has, the better it knows it. Only what describes a character is kept:
// general tags, characters and series (not artists nor meta tags such as
// highres). The list is read the first time it is asked for.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = join(dirname(fileURLToPath(import.meta.url)), 'danbooru.csv');
const KINDS = { 0: 'general', 3: 'series', 4: 'character' };

let tags = null;

/** The tags, most used first: { name, kind, posts, aliases }. */
function load() {
  if (tags) return tags;
  tags = [];
  if (!existsSync(file)) return tags;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([^,]+),(\d+),(\d+),"?([^"]*)"?/);
    if (!m || !KINDS[m[2]]) continue;
    tags.push({
      name: m[1].replace(/_/g, ' '),
      kind: KINDS[m[2]],
      posts: Number(m[3]),
      aliases: m[4] ? m[4].split(',').map((a) => a.replace(/_/g, ' ')) : [],
    });
  }
  tags.sort((a, b) => b.posts - a.posts);
  return tags;
}

/**
 * Up to `max` tags for what is being typed, most used first: those with a
 * word that starts with it (mika → aoyama mika), then by an alias
 * (longhair → long hair).
 */
export function suggest(query, max = 12, kind = '') {
  const q = query.trim().toLowerCase().replace(/_/g, ' ').replace(/\\/g, '');
  if (q.length < 2) return [];
  // Only one kind (characters, to pick one by name), or all
  const all = kind ? load().filter((t) => t.kind === kind) : load();
  const out = [];
  const seen = new Set();
  const add = (t, alias) => {
    if (out.length >= max || seen.has(t.name)) return;
    seen.add(t.name);
    out.push({ tag: t.name, kind: t.kind, posts: t.posts, ...(alias ? { alias } : {}) });
  };
  for (const t of all) {
    if (out.length >= max) break;
    if (t.name.startsWith(q) || t.name.includes(` ${q}`) || t.name.includes(`(${q}`)) add(t);
  }
  for (const t of all) {
    if (out.length >= max) break;
    const alias = t.aliases.find((a) => a.startsWith(q));
    if (alias) add(t, alias);
  }
  return out;
}

export const haveTags = () => existsSync(file);

/** All of them, most used first: { name (with spaces), kind, posts, aliases }. */
export const allTags = () => load();
