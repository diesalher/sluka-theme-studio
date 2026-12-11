// What a character Danbooru knows can wear, to give a pose its clothes
// without knowing the tags:
//   - her own outfits: tags of hers with the outfit in brackets, as
//     houshou marine (summer), from danbooru.csv and from her wiki page;
//   - her cosplays: the "<someone> (cosplay)" tags of her pictures tagged
//     cosplay (kitagawa marin → kuroe shizuku (cosplay), rizu-kyun (cosplay)…);
//   - what she is often drawn in: the clothes tags most common on her
//     pictures (swimsuit, school uniform…).
// The cosplays, the wiki and the clothes are asked for on Danbooru: only her
// tag goes there. Each outfit can show one of its pictures, rated general,
// brought through the editor (outfitPic).

import { allTags } from './tags.mjs';

const DANBOORU = 'https://danbooru.donmai.us';
// Tags that are clothes, by a word in them; alternate costume says only that it isn't her usual
const CLOTHES = /(^|_)(uniform|dress|swimsuit|bikini|kimono|yukata|suit|costume|outfit|maid|apron|leotard|armor|hoodie|sweater|pajamas|gown|bodysuit|jersey|coat|jacket|serafuku|cheerleader|nurse|witch|wedding|qipao|overalls|tracksuit|bunnysuit|playboy_bunny|hakama|miko|nun|habit|cape|cloak)($|_)/;
const NOT_CLOTHES = new Set(['alternate_costume', 'official_alternate_costume', 'costume_switch', 'adapted_costume']);
// Danbooru and its pictures turn away a request that doesn't say what it comes from
const HEADERS = { 'User-Agent': 'sluka-theme-studio' };

async function ask(path) {
  const res = await fetch(`${DANBOORU}${path}`, { headers: HEADERS, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Danbooru answered ${res.status}`);
  return res;
}
const askJson = async (path) => (await ask(path)).json();

/** A tag as Danbooru writes it: kitagawa_marin. */
const under = (t) => t.trim().toLowerCase().replace(/\\/g, '').replace(/\s+/g, '_');
/** A tag as a prompt takes it: spaces, its brackets escaped. */
const prompt = (t) => t.replace(/_/g, ' ').replace(/([()])/g, '\\$1');

/**
 * Her outfits, cosplays and usual clothes for a character tag (the first
 * words of her description, for one made by name): each { tag, label,
 * posts, clothes (what the pose's field takes), pic (the tags for its
 * picture, if it has one) }. Offline, only her own from danbooru.csv.
 */
const asked = new Map(); // tag → its outfits, once per run of the editor (Danbooru's answer changes slowly)
export function outfitsOf(query) {
  const tag = under(query.split(',')[0] ?? '');
  if (!asked.has(tag)) asked.set(tag, lookFor(tag).then((o) => { if (!o.online) asked.delete(tag); return o; }));
  return asked.get(tag);
}

async function lookFor(tag) {
  if (!tag) return { tag, own: [], cosplays: [], often: [], online: false, note: 'No tag to look for.' };
  // Her name and what tells her from others of that name: maomao_(kusuriya_no_hitorigoto)
  const [, base, qual = ''] = tag.match(/^(.*?)(_\([^()]*\))?$/);
  // houshou_marine_(summer), asuna_(bunny)_(blue_archive): hers with an outfit in brackets
  const isOutfit = (name) => name !== tag && name.startsWith(`${base}_(`) && (!qual || name.endsWith(qual)) && !/_\(cosplay\)$/.test(name);
  const label = (name) => name.slice(base.length + 2, qual ? -qual.length : undefined).replace(/\)$/, '').replace(/_/g, ' ');
  const own = new Map();
  for (const t of allTags()) if (t.kind === 'character' && isOutfit(under(t.name))) own.set(under(t.name), t.posts);

  let cosplays = [];
  let often = [];
  let online = true;
  let note = '';
  try {
    const [hers, dressed] = await Promise.all([
      askJson(`/related_tag.json?query=${encodeURIComponent(tag)}&category=0&limit=300`),
      askJson(`/related_tag.json?query=${encodeURIComponent(`${tag} cosplay`)}&category=0&limit=300`),
    ]);
    // Her wiki names her outfits, also those too new for danbooru.csv
    for (const t of hers.wiki_page_tags ?? []) if (t.category === 4 && isOutfit(t.name) && !own.has(t.name)) own.set(t.name, t.post_count ?? 0);
    const posts = (r, of) => Math.round(r.frequency * (of.post_count ?? 0));
    cosplays = (dressed.related_tags ?? [])
      .filter((r) => /_\(cosplay\)$/.test(r.tag.name) && r.tag.name !== `${tag}_(cosplay)`)
      .slice(0, 12)
      .map((r) => ({ tag: r.tag.name, label: r.tag.name.replace(/_\(cosplay\)$/, '').replace(/_/g, ' '), posts: posts(r, dressed), clothes: `${prompt(r.tag.name)}, cosplay`, pic: `${tag} ${r.tag.name}` }));
    // Each kind first (bikini, school uniform, leotard…), then the kinds of
    // each (black bikini, print bikini…), so one doesn't fill the list
    const clothes = (hers.related_tags ?? []).filter((r) => CLOTHES.test(r.tag.name) && !NOT_CLOTHES.has(r.tag.name) && r.frequency >= 0.02);
    const kinds = [];
    for (const r of clothes) if (!kinds.some((k) => `_${r.tag.name}_`.includes(`_${k.tag.name}_`))) kinds.push(r);
    often = [...kinds.slice(0, 12), ...clothes.filter((r) => !kinds.includes(r))].slice(0, 24)
      .map((r) => ({ tag: r.tag.name, label: r.tag.name.replace(/_/g, ' '), posts: posts(r, hers), clothes: prompt(r.tag.name) }));
  } catch (e) {
    online = false;
    note = `Danbooru couldn’t be asked (${e.message}): only her outfits in the tag list are shown.`;
  }
  const outfits = [...own].sort((a, b) => b[1] - a[1]).slice(0, 24)
    .map(([name, posts]) => ({ tag: name, label: label(name), posts, clothes: prompt(name), pic: name }));
  return { tag, own: outfits, cosplays, often, online, note };
}

// The pictures, once each: tags → { type, bytes } or null
const pics = new Map();

/** One of the newest pictures with these tags (two at most), rated general, as a small preview. */
export function outfitPic(tags) {
  const key = tags.trim().split(/\s+/).slice(0, 2).map(under).join(' ');
  if (!key) return Promise.resolve(null);
  if (!pics.has(key)) {
    pics.set(key, (async () => {
      const [post] = await askJson(`/posts.json?tags=${encodeURIComponent(`${key} rating:g`)}&limit=1&only=preview_file_url`);
      if (!post?.preview_file_url?.startsWith('https://cdn.donmai.us/')) return null;
      const res = await fetch(post.preview_file_url, { headers: HEADERS, signal: AbortSignal.timeout(10000) });
      if (!res.ok) return null;
      return { type: res.headers.get('content-type') ?? 'image/jpeg', bytes: Buffer.from(await res.arrayBuffer()) };
    })().catch(() => { pics.delete(key); return null; }));
  }
  return pics.get(key);
}
