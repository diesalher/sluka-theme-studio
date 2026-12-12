// What a character Danbooru knows can wear, to give a pose its clothes
// without knowing the tags:
//   - her own outfits: tags of hers with the outfit in brackets, as
//     houshou marine (summer), from danbooru.csv and from her wiki page;
//   - her cosplays: the "<someone> (cosplay)" tags of her pictures tagged
//     cosplay (kitagawa marin → kuroe shizuku (cosplay), rizu-kyun (cosplay)…);
//   - what she is often drawn in: the clothes tags most common on her
//     pictures (swimsuit, school uniform…).
// The cosplays, the wiki and the clothes are asked for on Danbooru: only her
// tag goes there. Each outfit shows its pictures, brought through the
// editor (outfitCover, outfitPosts, outfitImage).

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
  if (!tag) return { tag, own: [], cosplays: [], often: [], gender: '', online: false, note: 'No tag to look for.' };
  // Her name and what tells her from others of that name: maomao_(kusuriya_no_hitorigoto)
  const [, base, qual = ''] = tag.match(/^(.*?)(_\([^()]*\))?$/);
  // houshou_marine_(summer), asuna_(bunny)_(blue_archive): hers with an outfit in brackets
  const isOutfit = (name) => name !== tag && name.startsWith(`${base}_(`) && (!qual || name.endsWith(qual)) && !/_\(cosplay\)$/.test(name);
  const label = (name) => name.slice(base.length + 2, qual ? -qual.length : undefined).replace(/\)$/, '').replace(/_/g, ' ');
  const own = new Map();
  for (const t of allTags()) if (t.kind === 'character' && isOutfit(under(t.name))) own.set(under(t.name), t.posts);

  let cosplays = [];
  let often = [];
  let gender = ''; // girl or boy, as Danbooru draws her most: 1girl or 1boy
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
    const share = (name) => (hers.related_tags ?? []).find((r) => r.tag.name === name)?.frequency ?? 0;
    if (share('1girl') || share('1boy')) gender = share('1boy') > share('1girl') ? 'boy' : 'girl';
    cosplays = (dressed.related_tags ?? [])
      .filter((r) => /_\(cosplay\)$/.test(r.tag.name) && r.tag.name !== `${tag}_(cosplay)`)
      .slice(0, 12)
      .map((r) => ({ tag: r.tag.name, label: r.tag.name.replace(/_\(cosplay\)$/, '').replace(/_/g, ' '), posts: posts(r, dressed), clothes: `${prompt(r.tag.name)}, cosplay`, pic: `${tag} ${r.tag.name}` }));
    // Each kind first (bikini, school uniform, leotard…), then the kinds of
    // each (black bikini, print bikini…), so one doesn't fill the list
    const clothes = (hers.related_tags ?? []).filter((r) => CLOTHES.test(r.tag.name) && !NOT_CLOTHES.has(r.tag.name) && r.frequency >= 0.02);
    const kinds = [];
    for (const r of clothes) if (!kinds.some((k) => `_${r.tag.name}_`.includes(`_${k.tag.name}_`))) kinds.push(r);
    // The kinds with a picture of her in them; their kinds, words only
    const top = kinds.slice(0, 12);
    often = [...top, ...clothes.filter((r) => !kinds.includes(r))].slice(0, 24)
      .map((r) => ({ tag: r.tag.name, label: r.tag.name.replace(/_/g, ' '), posts: posts(r, hers), clothes: prompt(r.tag.name), ...(top.includes(r) ? { pic: `${tag} ${r.tag.name}` } : {}) }));
  } catch (e) {
    online = false;
    note = `Danbooru couldn’t be asked (${e.message}): only her outfits in the tag list are shown.`;
  }
  const outfits = [...own].sort((a, b) => b[1] - a[1]).slice(0, 24)
    .map(([name, posts]) => ({ tag: name, label: label(name), posts, clothes: prompt(name), pic: name }));
  return { tag, own: outfits, cosplays, often, gender, online, note };
}

// ---- Their pictures, rated general (or also sensitive, as Danbooru rates
// most swimsuits: rating 'gs'): her alone first, then the most liked.
// They come through the editor (outfitImage): Danbooru's pictures turn away
// a request that doesn't say what it comes from, and nothing else is sent.

const CDN = 'https://cdn.donmai.us/';

// What she wears in a picture, from its tags: those with a word for clothes or
// what goes with them (black_bikini, open_jacket, brown_hat, black_choker…),
// and the cosplay ones. Not her hair, nor what is being done with the clothes
// (skirt_lift, jacket_partially_removed): only what she has on.
const WEAR = new Set(('bikini swimsuit shirt t-shirt blouse jacket coat hoodie sweater cardigan vest skirt miniskirt shorts pants jeans trousers '
  + 'dress gown leotard bodysuit uniform serafuku kimono yukata hakama apron maid overalls jumpsuit tracksuit leggings thighhighs pantyhose '
  + 'kneehighs socks stockings garter boots shoes sneakers sandals heels loafers slippers hat cap beret headwear hood helmet crown tiara '
  + 'headband hairband headdress veil choker necklace collar scarf necktie tie bowtie ribbon bow gloves mittens sleeves sleeveless belt '
  + 'suspenders cape cloak armor earrings bracelet wristband glasses sunglasses eyewear goggles mask top halterneck strap off-shoulder '
  + 'frills lace costume outfit clothes jersey camisole corset petticoat denim plaid print pajamas robe habit nun bunny playboy sailor '
  + 'cheerleader nurse witch wedding qipao china jewelry pendant brooch sash obi tabi zouri geta legwear thigh_strap neckerchief bra').split(' '));
const NOT_WORN = /(^|_)(hair|lift|pull|pulled|removed|aside|undressing|adjusting|holding|tugging|grab|no|naked|nude|wet|see-through|panties|underwear|lifted|biting|tying|unworn)($|_)|^(cosplay_photo|alternate_costume|official_alternate_costume|costume_switch|adapted_costume)$/;
// A tag that only says what a more exact one says too: bikini beside
// black_bikini, swimsuit beside a bikini, jewelry beside earrings
const UNDER = { swimsuit: /bikini|swimsuit|leotard/, jewelry: /earrings|necklace|bracelet|pendant|brooch|ring|choker/, clothes: /./ };
/** The tags of what she wears in a picture, as Danbooru writes them. */
function wornIn(tags) {
  const worn = tags.split(' ').filter((t) => t && !NOT_WORN.test(t) && (/_\(cosplay\)$/.test(t) || t === 'cosplay' || t.split(/_|-(?=shoulder)/).some((w) => WEAR.has(w)) || WEAR.has(t)));
  const said = (t, o) => o.endsWith(`_${t}`) || o.startsWith(`${t}_`) || UNDER[t]?.test(o)
    || (t.endsWith('_clothes') && o.startsWith(t.replace(/clothes$/, ''))); // plaid_clothes beside plaid_skirt
  return worn.filter((t) => !worn.some((o) => o !== t && said(t, o)));
}
/** Up to two tags as Danbooru takes them (more need an account). */
const tagsKey = (tags) => tags.trim().split(/\s+/).slice(0, 2).map(under).filter(Boolean).join(' ');

const ratingOf = (rating) => (rating === 'gs' ? 'g,s' : 'g');
const lists = new Map(); // tags and rating → its pictures, once each
/** Pictures with these tags: [{ id, solo, small (360 px), big (720 px) }], best first. */
export function outfitPosts(tags, rating = 'g') {
  const key = `${tagsKey(tags)} rating:${ratingOf(rating)}`;
  if (!tagsKey(tags)) return Promise.resolve([]);
  if (!lists.has(key)) {
    lists.set(key, askJson(`/posts.json?tags=${encodeURIComponent(key)}&limit=60&only=id,parent_id,rating,score,tag_string_general,media_asset`)
      // One of each picture: another version of one (its child, or a sibling) goes
      .then((posts) => posts.filter((p, i) => !posts.slice(0, i).some((q) => q.id === p.parent_id || p.id === q.parent_id || (p.parent_id && q.parent_id === p.parent_id))))
      .then((posts) => posts.map((p, i) => {
        const size = Object.fromEntries((p.media_asset?.variants ?? []).map((v) => [v.type, v.url]));
        const tags = p.tag_string_general ?? '';
        return {
          id: p.id, general: p.rating === 'g', solo: / solo /.test(` ${tags} `), score: p.score ?? 0, newest: i,
          small: size['360x360'] ?? size['180x180'], big: size['720x720'] ?? size.sample ?? size['360x360'],
          // What she wears in it, to wear the same: [{ label, clothes }]
          wears: wornIn(tags).map((t) => ({ label: t.replace(/_/g, ' '), clothes: prompt(t) })),
        };
      }).filter((p) => p.small?.startsWith(CDN) && p.big?.startsWith(CDN))
        // The general ones first, the most liked first; then the sensitive ones, the newest first
        // (the most liked of those are the most daring, not the ones that show the clothes best). Her alone first in each
        .sort((a, b) => b.general - a.general || b.solo - a.solo || (a.general ? b.score - a.score : a.newest - b.newest)))
      .catch((e) => { lists.delete(key); throw e; }));
  }
  return lists.get(key);
}

// Each outfit's cover, and the pictures already covering one of hers, so two don't show the same
const covers = new Map();
const used = new Map();
/** The picture on an outfit's card: its best one not on another card of hers (`of`, her tag); none if all are. */
export async function outfitCover(tags, of = '', rating = 'g') {
  const key = `${tagsKey(tags)} ${ratingOf(rating)}`;
  if (!covers.has(key)) {
    const list = await outfitPosts(tags, rating);
    if (!covers.has(key)) {
      const mine = `${of} ${ratingOf(rating)}`;
      const taken = used.get(mine) ?? used.set(mine, new Set()).get(mine);
      const p = list.find((x) => !taken.has(x.id));
      if (p) taken.add(p.id);
      covers.set(key, p?.small ?? '');
    }
  }
  return covers.get(key);
}

// The pictures brought, the latest few hundred: url → { type, bytes }
const images = new Map();
/** A picture of Danbooru's, brought through the editor; null if it isn't one of theirs or can't be had. */
export function outfitImage(url) {
  if (!url?.startsWith(CDN)) return Promise.resolve(null);
  if (!images.has(url)) {
    images.set(url, (async () => {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(String(res.status));
      return { type: res.headers.get('content-type') ?? 'image/jpeg', bytes: Buffer.from(await res.arrayBuffer()) };
    })().catch(() => { images.delete(url); return null; }));
    if (images.size > 400) images.delete(images.keys().next().value);
  }
  return images.get(url);
}
