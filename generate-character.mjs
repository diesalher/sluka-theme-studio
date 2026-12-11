// Makes a character's pictures with ComfyUI and Anima, on this computer:
// versions of each pose of hers, and over the one in use the layers the
// themes take (see versions.mjs).
//
//   node generate-character.mjs <id> versions [n]   n more versions of the pose
//                                       (4): drawings to choose from; none is replaced
//   node generate-character.mjs <id> use <n>         version n in use: her figure
//                                       without background, or the layers it had
//   node generate-character.mjs <id> widen <n>       a new version: n with room where
//                                       it touches the edge (new ones get it already)
//   node generate-character.mjs <id> faces [faces]   faces over the version in use:
//                                       all, or those listed (neutral,happy…); the others stay
//   node generate-character.mjs <id> blink           its blink (blink.avif)
//   node generate-character.mjs <id> talk [faces]    its mouths talking (talk-*.avif)
//   node generate-character.mjs <id> encode          its AVIF again from layers/ (no ComfyUI)
//
// Without faces, the blink and the mouth go over the drawing's own face: a
// pose whose expression is drawn in it can blink and talk without losing it.
//
// <id> can be <character>/<pose>: another pose of hers. Its versions are
// drawn from the words, then each is drawn again beside her main figure's
// version in use, so it takes her details (see likenessGraph). LIKENESS=0
// skips that; another value, how much is redrawn (0.75 by default).
//
// The character is described in data/characters/<id>/description.txt (English: what
// she looks like, as tags or sentences, no expression), and her usual clothes in
// clothes.txt (or in her description, for one made before); each pose has its own
// pose.txt (standing if there is none), expression.txt (her look in it) and,
// if she wears something else in it, clothes.txt: those take her usual ones'
// place, and the pose isn't drawn again beside her main figure, which would
// give it her usual clothes back. Each version keeps the words it was drawn
// with in words.json.
// Her head has to stay at the top, in the middle: that is where her face is
// looked for. Using a version cuts her out of the background (body.avif);
// for each face hers is redrawn (cut out, enlarged so the model has room, and
// put back) and neutral.avif, happy.avif … keep only that face, transparent
// everywhere else, the size of body.avif: laid over her, they change her
// expression. Small files, for a theme that has to stay under Sluka's
// 200 KB: ComfyUI gives them as lossless PNG, kept in layers/, and
// encode.py makes the AVIF (with the Python of data/config.json or PYTHON,
// such as ComfyUI's own, which has the encoder).
//
// MODEL=aesthetic or MODEL=base draws the versions with Anima Aesthetic or
// Anima Base instead of Turbo (see CANDIDATES); with Base, her faces are
// drawn with Base too.
//
// ComfyUI has to be open (http://127.0.0.1:8188, or data/config.json's comfy), with Anima
// Turbo (and Base, if used), its text encoder, its VAE and its inpainting
// patch in its models folders. It keeps a copy of what it makes in its output\sluka folder.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, COMFY, PYTHON } from './paths.mjs';
import { bringVersion, drawingInUse, inUse, keepInVersion, nextVersion } from './versions.mjs';

const here = dirname(fileURLToPath(import.meta.url));

const TURBO_MODEL = 'anima-turbo-v1.2.safetensors';
const BASE_MODEL = 'anima-base-v1.0.safetensors';
const TEXT = 'qwen_3_06b_base.safetensors';
const VAE = 'qwen_image_vae.safetensors';
const INPAINT = 'anima-lllite-inpainting-v2.safetensors';

// About a megapixel, tall: a standing figure
const W = 640;
const H = 1536;
// What the theme gets: twice the column's 120 px, sharp on most screens
const OUT_W = 240;
const OUT_H = 576;
// AVIF quality: the lowest that looks as good as the WebP at 88 they replace
// (measured as the difference from the lossless picture, over the theme's ground)
const QUALITY = { body: 60, face: 70 };
// How much of a pose's candidate is drawn again beside her figure: at 0.45
// her face and hairpin still came out different; at 0.75 they were hers and
// the pose stayed (measured on an invented character, 2026-12-09). Drawing the
// new pose beside her from nothing copied her pose too, and redrawing her own
// figure barely moved her.
const LIKENESS = Number(process.env.LIKENESS ?? 0.75);
// The face is redrawn at this size, then put back
const FACE = 1024;
// Where her head can be in the figure: the middle half, the top third
const HEAD = { x: W / 4, y: 0, w: W / 2, h: Math.round(H * 0.35) };

// Turbo: one pass of guidance and few steps
const TURBO = { steps: 10, cfg: 1, sampler_name: 'euler', scheduler: 'simple' };
// Anima Base, the one the others come from, as its author advises: 30-50
// steps, guidance 4-5, er_sde (flat colours, sharp lines; MUESTREADOR for
// another) and score tags, without which its style is "very plain and
// neutral" (the others need none). STEPS changes the steps.
const BASE_SAMPLING = { ...TURBO, steps: Number(process.env.STEPS ?? 50), cfg: 4.5, sampler_name: process.env.SAMPLER ?? 'er_sde' };

// What her candidates are drawn with (MODEL):
// - turbo: Turbo, 8 s for four.
// - aesthetic: Anima Aesthetic, 30 steps, guidance 4.5, as its author advises.
//   Measured on 2026-12-09, same words and seed: for known characters
//   (Danbooru has thousands of pictures of them) the same as Turbo; for an
//   invented one, the four agreed more on her details (hairpin, shoes). 42 s.
// - base: Anima Base, 50 steps. Measured on 2026-12-10, same words and seed:
//   softer shading and finer lines than Turbo's shiny finish, eyes open in
//   16 of 16; the pose varies more (hands on hips, waving). 67 s.
const CANDIDATES = {
  turbo: { unet: TURBO_MODEL, sampling: TURBO },
  aesthetic: { unet: 'anima-aesthetic-v1.1.safetensors', sampling: { ...TURBO, steps: 30, cfg: 4.5 } },
  base: { unet: BASE_MODEL, sampling: BASE_SAMPLING, score: true },
};
const DRAWN_WITH = CANDIDATES[process.env.MODEL] ? process.env.MODEL : 'turbo';
let BASE = CANDIDATES[DRAWN_WITH];

// Her faces, blink and mouths (and a pose's likeness pass) are redrawn over
// her figure: with Base if her figure is Base's (candidates/model.txt, or
// FACES_MODEL=base), with Turbo otherwise. Measured on 2026-12-10, a known
// character, the same Base figure: Turbo's faces turned the silver plate on
// his forehead shiny blue and changed the shape of his eyes from one
// expression to the next; Base's kept the figure's colours and the same eyes.
// 253 s for all her faces instead of 73.
let FACES_BASE = false;
let MODEL = TURBO_MODEL;
let SAMPLING = TURBO;
function facesWith(base) {
  FACES_BASE = base;
  MODEL = base ? BASE_MODEL : TURBO_MODEL;
  SAMPLING = base ? BASE_SAMPLING : TURBO;
  NEGATIVE = negative(base);
}

// Her pose goes after "full body": standing, unless pose.txt says otherwise
// Who she is, as Danbooru counts people: 1girl, or 1boy for a boy (gender.txt
// says boy); without it, a well-known boy came out as a girl
let SUBJECT = '1girl';
// Base wants score tags (score_7 in, the lowest ones out); the others none
const score = (on) => (on ? 'score_7, ' : '');
const frame = (pose, on = FACES_BASE) => `masterpiece, best quality, ${score(on)}safe, ${SUBJECT}, solo, full body, ${pose}, `
  + 'looking at viewer, facing viewer, simple background, white background';
// What the model sees when it redraws the face: a close-up of her head
const faceFrame = () => `masterpiece, best quality, ${score(FACES_BASE)}safe, ${SUBJECT}, solo, portrait, close-up, looking at viewer`;
const negative = (on) => 'worst quality, low quality, blurry, jpeg artifacts, text, watermark, '
  + 'signature, multiple views, cropped, out of frame' + (on ? ', score_1, score_2, score_3' : '');
let NEGATIVE = negative(false);

// How she looks in each one. Neutral is the chosen candidate as it is: her
// figure (body.webp). Calm is the face she shows when nothing is going on,
// friendly, laid over the figure like the others (neutral.webp).
const EXPRESSIONS = {
  neutral: 'closed mouth, calm',
  calm: 'light smile, closed mouth, gentle eyes',
  happy: 'happy, smile, open mouth, closed eyes, blush',
  surprised: 'surprised, wide-eyed, open mouth, raised eyebrows',
  worried: 'worried, frown, furrowed brow, wavy mouth, nervous',
  thinking: 'thinking, looking to the side, pout, closed mouth, raised eyebrow',
};

/** The file each one is saved as: the figure, and the calm face as neutral. */
const fileName = (expression) => ({ neutral: 'body', calm: 'neutral', own: 'neutral' })[expression] ?? expression;

// ---- ComfyUI's API

async function call(path, init) {
  let res;
  try {
    res = await fetch(COMFY + path, init);
  } catch {
    throw new Error(`ComfyUI is not answering at ${COMFY}. Open it and try again.`);
  }
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res;
}

/** Queues a graph, waits for it and returns its outputs by node id. */
async function run(graph) {
  const { prompt_id: id } = await (await call('/prompt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: graph }),
  })).json();
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    const entry = (await (await call(`/history/${id}`)).json())[id];
    if (!entry) continue;
    if (entry.status?.status_str === 'error') {
      const msg = entry.status.messages?.find(([k]) => k === 'execution_error')?.[1];
      throw new Error(`ComfyUI: ${msg?.exception_message ?? 'the graph failed'}`);
    }
    if (entry.status?.completed) return entry.outputs;
  }
}

async function download(file) {
  const q = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder, type: file.type });
  return Buffer.from(await (await call(`/view?${q}`)).arrayBuffer());
}

async function upload(path, name) {
  const form = new FormData();
  form.append('image', new Blob([readFileSync(path)]), name);
  form.append('subfolder', 'sluka');
  form.append('overwrite', 'true');
  const { name: saved, subfolder } = await (await call('/upload/image', { method: 'POST', body: form })).json();
  return `${subfolder}/${saved}`;
}

// ---- Graphs (ComfyUI's API format: node id -> class and inputs; [id, n]
// is output n of another node)

function loaders() {
  return {
    model: { class_type: 'UNETLoader', inputs: { unet_name: MODEL, weight_dtype: 'default' } },
    text: { class_type: 'CLIPLoader', inputs: { clip_name: TEXT, type: 'stable_diffusion', device: 'default' } },
    vae: { class_type: 'VAELoader', inputs: { vae_name: VAE } },
    neg: { class_type: 'CLIPTextEncode', inputs: { clip: ['text', 0], text: NEGATIVE } },
  };
}

/** What a drawing of her in this pose is asked for: the words in words.json. */
const drawingText = (description) => `${frame(pose, BASE.score)}, ${EXPRESSIONS.neutral}, ${description}`;

function baseGraph(description, seed, id, count = 4) {
  return {
    ...loaders(),
    model: { class_type: 'UNETLoader', inputs: { unet_name: BASE.unet, weight_dtype: 'default' } },
    pos: { class_type: 'CLIPTextEncode', inputs: { clip: ['text', 0], text: drawingText(description) } },
    neg: { class_type: 'CLIPTextEncode', inputs: { clip: ['text', 0], text: negative(BASE.score) } },
    latent: { class_type: 'EmptyLatentImage', inputs: { width: W, height: H, batch_size: count } },
    sample: {
      class_type: 'KSampler',
      inputs: { ...BASE.sampling, seed, denoise: 1, model: ['model', 0], positive: ['pos', 0], negative: ['neg', 0], latent_image: ['latent', 0] },
    },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['vae', 0] } },
    save: { class_type: 'SaveImage', inputs: { images: ['decode', 0], filename_prefix: `sluka/${id}/candidato` } },
  };
}

/**
 * A drawing that touches the top or the bottom, with room: the canvas grows
 * on those sides (and a little on both others, to keep its shape), only the
 * new strips are drawn (the inpainting patch, as for her faces), and it is
 * made the usual size again. Anima fills its canvas with her, and often cuts
 * her hair or her feet; with Turbo, at cfg 1, "cropped, out of frame" in the
 * negative does nothing (cfg 1 doesn't read the negative): 9 of 24 drawings
 * touched an edge with it and without "head out of frame, feet out of
 * frame" added (2026-12-10, the same seeds).
 */
function widenGraph(image, top, bottom, description, seed, id) {
  // The sides grow with the height, so she keeps her proportions
  const side = Math.round(((top + bottom) * W) / H / 2 / 8) * 8;
  const w = W + 2 * side;
  const h = H + top + bottom;
  return {
    ...loaders(),
    model: { class_type: 'UNETLoader', inputs: { unet_name: BASE.unet, weight_dtype: 'default' } },
    neg: { class_type: 'CLIPTextEncode', inputs: { clip: ['text', 0], text: negative(BASE.score) } },
    load: { class_type: 'LoadImage', inputs: { image } },
    pad: { class_type: 'ImagePadForOutpaint', inputs: { image: ['load', 0], left: side, top, right: side, bottom, feathering: 24 } },
    patch: { class_type: 'ModelPatchLoader', inputs: { name: INPAINT } },
    inpaint: {
      class_type: 'AnimaLLLiteApply',
      inputs: { model: ['model', 0], model_patch: ['patch', 0], image: ['pad', 0], mask: ['pad', 1], strength: 1, start_percent: 0, end_percent: 1 },
    },
    pos: { class_type: 'CLIPTextEncode', inputs: { clip: ['text', 0], text: drawingText(description) } },
    latent: { class_type: 'EmptyLatentImage', inputs: { width: w, height: h, batch_size: 1 } },
    sample: {
      class_type: 'KSampler',
      inputs: { ...BASE.sampling, seed, denoise: 1, model: ['inpaint', 0], positive: ['pos', 0], negative: ['neg', 0], latent_image: ['latent', 0] },
    },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['vae', 0] } },
    // Her as she was, the new strips round her
    paste: { class_type: 'ImageCompositeMasked', inputs: { destination: ['pad', 0], source: ['decode', 0], x: 0, y: 0, resize_source: false, mask: ['pad', 1] } },
    small: { class_type: 'ImageScale', inputs: { image: ['paste', 0], upscale_method: 'lanczos', width: W, height: H, crop: 'center' } },
    save: { class_type: 'SaveImage', inputs: { images: ['small', 0], filename_prefix: `sluka/${id}/widened` } },
  };
}

/** The room a drawing leaves (margins.py), as written in its margins.txt: top, bottom. */
function margins(dir) {
  execFileSync(PYTHON, ['-I', '-B', join(here, 'margins.py'), join(dir, 'drawing.png')]);
  return readFileSync(join(dir, 'margins.txt'), 'utf8').trim().split(' ').map(Number);
}
// Touching it means cut there; how much each side grows when it is (of 1536)
const EDGE = 2;
const ROOM = { top: 96, bottom: 64 };

/** Gives a version's drawing room where it touches; the drawing before stays as unwidened.png. */
async function widen(dir, n, s) {
  const [top, bottom] = margins(dir);
  if (top > EDGE && bottom > EDGE) return false;
  const t = Date.now();
  writeFileSync(join(dir, 'unwidened.png'), readFileSync(join(dir, 'drawing.png')));
  const image = await upload(join(dir, 'unwidened.png'), `${tag}-${n}-unwidened.png`);
  const out = await run(keep(widenGraph(image, top > EDGE ? 0 : ROOM.top, bottom > EDGE ? 0 : ROOM.bottom, description, s, id), 'widened'));
  writeFileSync(join(dir, 'drawing.png'), await download(out.save.images[0]));
  const [top2, bottom2] = margins(dir);
  console.log(`version ${n}: room ${top}/${bottom} -> ${top2}/${bottom2} px, ${((Date.now() - t) / 1000).toFixed(1)} s`);
  return true;
}

/**
 * A pose's candidate, drawn again beside her main figure: a canvas twice as
 * wide, her figure on the left and the candidate on the right, of which only
 * the right half is redrawn, part of the way (LIKENESS). The model draws the
 * whole canvas at once and, told it is the same character twice (a reference
 * sheet, as Danbooru tags them), gives the right one the details of the left:
 * hair, ornaments, clothes, shoes. The pose stays the candidate's.
 */
function likenessGraph(reference, candidate, description, seed, id, n) {
  return {
    ...loaders(),
    ref: { class_type: 'LoadImage', inputs: { image: reference } },
    cand: { class_type: 'LoadImage', inputs: { image: candidate } },
    white: { class_type: 'EmptyImage', inputs: { width: 2 * W, height: H, batch_size: 1, color: 0xffffff } },
    left: { class_type: 'ImageCompositeMasked', inputs: { destination: ['white', 0], source: ['ref', 0], x: 0, y: 0, resize_source: false } },
    canvas: { class_type: 'ImageCompositeMasked', inputs: { destination: ['left', 0], source: ['cand', 0], x: W, y: 0, resize_source: false } },
    none: { class_type: 'SolidMask', inputs: { value: 0, width: 2 * W, height: H } },
    half: { class_type: 'SolidMask', inputs: { value: 1, width: W, height: H } },
    mask: { class_type: 'MaskComposite', inputs: { destination: ['none', 0], source: ['half', 0], x: W, y: 0, operation: 'add' } },
    patch: { class_type: 'ModelPatchLoader', inputs: { name: INPAINT } },
    inpaint: {
      class_type: 'AnimaLLLiteApply',
      inputs: { model: ['model', 0], model_patch: ['patch', 0], image: ['left', 0], mask: ['mask', 0], strength: 1, start_percent: 0, end_percent: 1 },
    },
    // Her twice: "solo" and "multiple views" (in the negative) would pull against it
    pos: {
      class_type: 'CLIPTextEncode',
      inputs: { clip: ['text', 0], text: `${frame(pose).replace(`${SUBJECT}, solo,`, `multiple views, reference sheet, same character, ${SUBJECT},`)}, ${EXPRESSIONS.neutral}, ${description}` },
    },
    neg: { class_type: 'CLIPTextEncode', inputs: { clip: ['text', 0], text: NEGATIVE.replace(', multiple views', '') } },
    encode: { class_type: 'VAEEncode', inputs: { pixels: ['canvas', 0], vae: ['vae', 0] } },
    sample: {
      class_type: 'KSampler',
      inputs: { ...SAMPLING, seed, denoise: LIKENESS, model: ['inpaint', 0], positive: ['pos', 0], negative: ['neg', 0], latent_image: ['encode', 0] },
    },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['vae', 0] } },
    right: { class_type: 'ImageCrop', inputs: { image: ['decode', 0], width: W, height: H, x: W, y: 0 } },
    save: { class_type: 'SaveImage', inputs: { images: ['right', 0], filename_prefix: `sluka/${id}/likeness-${n}` } },
  };
}

/**
 * One expression: the face's eyes, brows and mouth are found and redrawn
 * with the patch that only paints inside a mask; the new face is pasted over
 * the original through that mask, softened, so nothing else changes. Then the
 * background goes and the picture is made small.
 */
function faceGraph(image, description, expression, seed, id) {
  const g = {
    load: { class_type: 'LoadImage', inputs: { image } },
  };
  let picture = ['load', 0];
  if (expression !== 'neutral') {
    Object.assign(g, loaders(), {
      // The anime face segmenter paints each part in a colour: the face's
      // skin green, the eyes red. (A segmenter for real faces finds the eyes
      // but not an anime mouth.)
      parts: { class_type: 'AnimeFace_SemSegPreprocessor', inputs: { image: ['load', 0], remove_background_using_abg: false, resolution: 512 } },
      partsBig: { class_type: 'ImageScale', inputs: { image: ['parts', 0], upscale_method: 'nearest-exact', width: W, height: H, crop: 'disabled' } },
      skin: { class_type: 'ColorToMask', inputs: { images: ['partsBig', 0], invert: false, red: 0, green: 255, blue: 0, threshold: 40, per_batch: 16 } },
      eyes: { class_type: 'ColorToMask', inputs: { images: ['partsBig', 0], invert: false, red: 255, green: 0, blue: 0, threshold: 40, per_batch: 16 } },
      face: { class_type: 'MaskComposite', inputs: { destination: ['skin', 0], source: ['eyes', 0], x: 0, y: 0, operation: 'or' } },
      // Only where her head is: she stands centred, head at the top. The
      // segmenter also takes bits of clothes and outline for skin.
      headArea: { class_type: 'CropMask', inputs: { mask: ['face', 0], x: HEAD.x, y: HEAD.y, width: HEAD.w, height: HEAD.h } },
      none: { class_type: 'SolidMask', inputs: { value: 0, width: W, height: H } },
      head: { class_type: 'MaskComposite', inputs: { destination: ['none', 0], source: ['headArea', 0], x: HEAD.x, y: HEAD.y, operation: 'add' } },
      // And only skin near her eyes, which the segmenter always finds: clothes
      // it takes for skin are further down. A square round them: a rounded
      // one cut her chin in a V
      eyesHere: { class_type: 'MaskComposite', inputs: { destination: ['eyes', 0], source: ['head', 0], x: 0, y: 0, operation: 'and' } },
      nearEyes: {
        class_type: 'GrowMaskWithBlur',
        inputs: {
          mask: ['eyesHere', 0], expand: Math.round(W * 0.14), incremental_expandrate: 0, tapered_corners: false,
          flip_input: false, blur_radius: 0, lerp_alpha: 1, decay_factor: 1, fill_holes: false,
        },
      },
      faceOnly: { class_type: 'MaskComposite', inputs: { destination: ['head', 0], source: ['nearEyes', 0], x: 0, y: 0, operation: 'and' } },
      // Bits of hair taken for skin are small: shrinking the mask drops them,
      // and growing it back restores the face
      shrunk: {
        class_type: 'GrowMaskWithBlur',
        inputs: {
          mask: ['faceOnly', 0], expand: -10, incremental_expandrate: 0, tapered_corners: false,
          flip_input: false, blur_radius: 0, lerp_alpha: 1, decay_factor: 1, fill_holes: true,
        },
      },
      // The whole face, a little in from its edge so the jaw and the hair's
      // outline stay as they are, with a soft edge to paste it back
      grow: {
        class_type: 'GrowMaskWithBlur',
        inputs: {
          mask: ['shrunk', 0], expand: 7, incremental_expandrate: 0, tapered_corners: true,
          flip_input: false, blur_radius: 4, lerp_alpha: 1, decay_factor: 1, fill_holes: true,
        },
      },
      // The face and some of her head round it, cut out and enlarged: in the
      // whole figure it is too small to redraw well
      crop: {
        class_type: 'InpaintCropImproved',
        inputs: {
          image: ['load', 0], mask: ['grow', 0],
          downscale_algorithm: 'bilinear', upscale_algorithm: 'lanczos',
          preresize: false, preresize_mode: 'ensure minimum resolution',
          preresize_min_width: 1024, preresize_min_height: 1024, preresize_max_width: 16384, preresize_max_height: 16384,
          mask_fill_holes: true, mask_expand_pixels: 0, mask_invert: false, mask_blend_pixels: 8, mask_hipass_filter: 0.1,
          extend_for_outpainting: false, extend_up_factor: 1, extend_down_factor: 1, extend_left_factor: 1, extend_right_factor: 1,
          context_from_mask_extend_factor: 2.2,
          output_resize_to_target_size: true, output_target_width: FACE, output_target_height: FACE, output_padding: '32',
          device_mode: 'gpu (much faster)',
        },
      },
      patch: { class_type: 'ModelPatchLoader', inputs: { name: INPAINT } },
      inpaint: {
        class_type: 'AnimaLLLiteApply',
        inputs: { model: ['model', 0], model_patch: ['patch', 0], image: ['crop', 1], mask: ['crop', 2], strength: 1, start_percent: 0, end_percent: 1 },
      },
      pos: { class_type: 'CLIPTextEncode', inputs: { clip: ['text', 0], text: `${faceFrame()}, ${EXPRESSIONS[expression]}, ${description}` } },
      latent: { class_type: 'EmptyLatentImage', inputs: { width: FACE, height: FACE, batch_size: 1 } },
      sample: {
        class_type: 'KSampler',
        inputs: { ...SAMPLING, seed, denoise: 1, model: ['inpaint', 0], positive: ['pos', 0], negative: ['neg', 0], latent_image: ['latent', 0] },
      },
      decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['vae', 0] } },
      stitch: { class_type: 'InpaintStitchImproved', inputs: { stitcher: ['crop', 0], inpainted_image: ['decode', 0] } },
      // Only inside the face's mask, so the layer and the figure meet exactly
      paste: {
        class_type: 'ImageCompositeMasked',
        inputs: { destination: ['load', 0], source: ['stitch', 0], x: 0, y: 0, resize_source: false, mask: ['grow', 0] },
      },
      // The full-size picture, to check the redrawn face
      check: { class_type: 'SaveImage', inputs: { images: ['paste', 0], filename_prefix: `sluka/${id}/${expression}` } },
    });
    // The layer: the new face, transparent everywhere else. Black under the
    // transparent part away from the face, which then costs next to nothing
    // in the file. (The
    // alpha node takes the mask of what to hide.)
    Object.assign(g, {
      blank: { class_type: 'EmptyImage', inputs: { width: W, height: H, batch_size: 1, color: 0 } },
      // The picture's own colours a little beyond the face, so its soft edge
      // blends with her and not with black
      edge: {
        class_type: 'GrowMaskWithBlur',
        inputs: {
          mask: ['shrunk', 0], expand: 24, incremental_expandrate: 0, tapered_corners: false,
          flip_input: false, blur_radius: 0, lerp_alpha: 1, decay_factor: 1, fill_holes: true,
        },
      },
      bare: {
        class_type: 'ImageCompositeMasked',
        inputs: { destination: ['blank', 0], source: ['paste', 0], x: 0, y: 0, resize_source: false, mask: ['edge', 0] },
      },
      layer: { class_type: 'JoinImageWithAlpha', inputs: { image: ['bare', 0], alpha: ['grow', 1] } },
    });
    picture = ['layer', 0];
  } else {
    Object.assign(g, {
      cutout: {
        class_type: 'RMBG',
        inputs: {
          image: picture, model: 'RMBG-2.0', sensitivity: 1, process_res: 1024, mask_blur: 0, mask_offset: 0,
          invert_output: false, refine_foreground: true, background: 'Alpha', background_color: '#222222',
        },
      },
    });
    picture = ['cutout', 0];
  }
  const name = fileName(expression);
  Object.assign(g, {
    small: { class_type: 'ImageScale', inputs: { image: picture, upscale_method: 'lanczos', width: OUT_W, height: OUT_H, crop: 'center' } },
    // Lossless: the AVIF is made here, from this
    saved: { class_type: 'SaveImage', inputs: { images: ['small', 0], filename_prefix: `sluka/${id}/${name}` } },
  });
  return g;
}

/**
 * Her calm face blinking: from the full-size picture with her calm face
 * (revision/calm.png), only her eyes are redrawn, closed. The layer has only
 * them, a little round them: laid over her calm face for a moment, her eyes
 * close and nothing else moves.
 */
function blinkGraph(image, description, seed, id) {
  return {
    ...loaders(),
    load: { class_type: 'LoadImage', inputs: { image } },
    parts: { class_type: 'AnimeFace_SemSegPreprocessor', inputs: { image: ['load', 0], remove_background_using_abg: false, resolution: 512 } },
    partsBig: { class_type: 'ImageScale', inputs: { image: ['parts', 0], upscale_method: 'nearest-exact', width: W, height: H, crop: 'disabled' } },
    eyes: { class_type: 'ColorToMask', inputs: { images: ['partsBig', 0], invert: false, red: 255, green: 0, blue: 0, threshold: 40, per_batch: 16 } },
    headArea: { class_type: 'CropMask', inputs: { mask: ['eyes', 0], x: HEAD.x, y: HEAD.y, width: HEAD.w, height: HEAD.h } },
    none: { class_type: 'SolidMask', inputs: { value: 0, width: W, height: H } },
    eyesHere: { class_type: 'MaskComposite', inputs: { destination: ['none', 0], source: ['headArea', 0], x: HEAD.x, y: HEAD.y, operation: 'add' } },
    // Her eyes and their lashes, not her brows nor her mouth
    lids: {
      class_type: 'GrowMaskWithBlur',
      inputs: {
        mask: ['eyesHere', 0], expand: 6, incremental_expandrate: 0, tapered_corners: true,
        flip_input: false, blur_radius: 3, lerp_alpha: 1, decay_factor: 1, fill_holes: true,
      },
    },
    crop: {
      class_type: 'InpaintCropImproved',
      inputs: {
        image: ['load', 0], mask: ['lids', 0],
        downscale_algorithm: 'bilinear', upscale_algorithm: 'lanczos',
        preresize: false, preresize_mode: 'ensure minimum resolution',
        preresize_min_width: 1024, preresize_min_height: 1024, preresize_max_width: 16384, preresize_max_height: 16384,
        mask_fill_holes: true, mask_expand_pixels: 0, mask_invert: false, mask_blend_pixels: 4, mask_hipass_filter: 0.1,
        extend_for_outpainting: false, extend_up_factor: 1, extend_down_factor: 1, extend_left_factor: 1, extend_right_factor: 1,
        // Her whole face round the eyes, so the model sees whose they are
        context_from_mask_extend_factor: 3,
        output_resize_to_target_size: true, output_target_width: FACE, output_target_height: FACE, output_padding: '32',
        device_mode: 'gpu (much faster)',
      },
    },
    patch: { class_type: 'ModelPatchLoader', inputs: { name: INPAINT } },
    inpaint: {
      class_type: 'AnimaLLLiteApply',
      inputs: { model: ['model', 0], model_patch: ['patch', 0], image: ['crop', 1], mask: ['crop', 2], strength: 1, start_percent: 0, end_percent: 1 },
    },
    // Without her eye colour: "red eyes" kept them open (2026-12-09, two of five)
    pos: {
      class_type: 'CLIPTextEncode',
      inputs: { clip: ['text', 0], text: `${faceFrame()}, (closed eyes:1.5), calm, closed mouth, ${description.split(/\s*,\s*/).filter((t) => !/\beyes\b/.test(t)).join(', ')}` },
    },
    latent: { class_type: 'EmptyLatentImage', inputs: { width: FACE, height: FACE, batch_size: 1 } },
    sample: {
      class_type: 'KSampler',
      inputs: { ...SAMPLING, seed, denoise: 1, model: ['inpaint', 0], positive: ['pos', 0], negative: ['neg', 0], latent_image: ['latent', 0] },
    },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['vae', 0] } },
    stitch: { class_type: 'InpaintStitchImproved', inputs: { stitcher: ['crop', 0], inpainted_image: ['decode', 0] } },
    paste: {
      class_type: 'ImageCompositeMasked',
      inputs: { destination: ['load', 0], source: ['stitch', 0], x: 0, y: 0, resize_source: false, mask: ['lids', 0] },
    },
    check: { class_type: 'SaveImage', inputs: { images: ['paste', 0], filename_prefix: `sluka/${id}/blink` } },
    blank: { class_type: 'EmptyImage', inputs: { width: W, height: H, batch_size: 1, color: 0 } },
    edge: {
      class_type: 'GrowMaskWithBlur',
      inputs: {
        mask: ['eyesHere', 0], expand: 24, incremental_expandrate: 0, tapered_corners: false,
        flip_input: false, blur_radius: 0, lerp_alpha: 1, decay_factor: 1, fill_holes: true,
      },
    },
    bare: {
      class_type: 'ImageCompositeMasked',
      inputs: { destination: ['blank', 0], source: ['paste', 0], x: 0, y: 0, resize_source: false, mask: ['edge', 0] },
    },
    layer: { class_type: 'JoinImageWithAlpha', inputs: { image: ['bare', 0], alpha: ['lids', 1] } },
    small: { class_type: 'ImageScale', inputs: { image: ['layer', 0], upscale_method: 'lanczos', width: OUT_W, height: OUT_H, crop: 'center' } },
    saved: { class_type: 'SaveImage', inputs: { images: ['small', 0], filename_prefix: `sluka/${id}/blink` } },
  };
}

// A blink whose eyes are this open or more (eyes.py: her eyes' dark pixels
// against her calm face's) is drawn again. Closed ones measured 0.32-0.74,
// eyes left open 1.14-1.23 (2026-12-09, six characters and poses): with her
// fringe over her eyes, one seed in three closed them.
const STILL_OPEN = 0.9;
const BLINK_TRIES = 4;

/**
 * Her blinking layer (blink.avif), if she has a calm face to start from.
 * Another seed while her eyes stay open; the most closed one if none.
 */
async function makeBlink() {
  // Over her calm face if she has one; else over the drawing's own face
  const calm = existsSync(join(folder, 'revision', 'calm.png')) ? join(folder, 'revision', 'calm.png') : drawingInUse(folder);
  if (!calm) return console.log('blink: no version in use to start from');
  const t = Date.now();
  const image = await upload(calm, `${tag}-calm.png`);
  mkdirSync(join(folder, 'layers'), { recursive: true });
  const layer = join(folder, 'layers', 'blink.png');
  let best;
  for (let i = 0; i < BLINK_TRIES; i++) {
    const out = await run(keep(blinkGraph(image, description, seed + 2 + i, id), 'blink'));
    const png = await download(out.saved.images[0]);
    writeFileSync(layer, png);
    const open = Number(execFileSync(PYTHON, ['-I', '-B', '-W', 'ignore', join(here, 'eyes.py'), layer, calm]).toString());
    if (!best || open < best.open) best = { open, png, check: await download(out.check.images[0]) };
    if (open < STILL_OPEN) break;
    console.log(`blink: her eyes stayed open (${open.toFixed(2)}), again`);
  }
  writeFileSync(layer, best.png);
  encode('blink');
  writeFileSync(join(folder, 'revision', 'blink.png'), best.check);
  const note = best.open < STILL_OPEN ? '' : ', still a little open: try SEED=<another number>';
  console.log(`blink: ${((Date.now() - t) / 1000).toFixed(1)} s (eyes ${best.open.toFixed(2)} open${note})`);
}

/** The anime face segmenter's picture of a face, the figure's size. */
function partsGraph(image, id) {
  return {
    load: { class_type: 'LoadImage', inputs: { image } },
    parts: { class_type: 'AnimeFace_SemSegPreprocessor', inputs: { image: ['load', 0], remove_background_using_abg: false, resolution: 512 } },
    partsBig: { class_type: 'ImageScale', inputs: { image: ['parts', 0], upscale_method: 'nearest-exact', width: W, height: H, crop: 'disabled' } },
    saved: { class_type: 'SaveImage', inputs: { images: ['partsBig', 0], filename_prefix: `sluka/${id}/parts` } },
  };
}

// Each face talking: its mouth the other way, open if it is closed and
// closed if it is open. Swapped back and forth while she says something.
const TALK = {
  calm: 'talking, open mouth, light smile',
  happy: 'smile, closed mouth',
  surprised: 'closed mouth, small mouth',
  worried: 'talking, open mouth, worried',
  thinking: 'talking, open mouth',
};

/**
 * One face talking: from the full-size picture with that face, only its
 * mouth is redrawn (mouth, a mask mouth.py made), and the layer has only it.
 */
function talkGraph(image, mouth, description, expression, seed, id) {
  return {
    ...loaders(),
    load: { class_type: 'LoadImage', inputs: { image } },
    maskPicture: { class_type: 'LoadImage', inputs: { image: mouth } },
    mouth: { class_type: 'ImageToMask', inputs: { image: ['maskPicture', 0], channel: 'red' } },
    crop: {
      class_type: 'InpaintCropImproved',
      inputs: {
        image: ['load', 0], mask: ['mouth', 0],
        downscale_algorithm: 'bilinear', upscale_algorithm: 'lanczos',
        preresize: false, preresize_mode: 'ensure minimum resolution',
        preresize_min_width: 1024, preresize_min_height: 1024, preresize_max_width: 16384, preresize_max_height: 16384,
        mask_fill_holes: true, mask_expand_pixels: 0, mask_invert: false, mask_blend_pixels: 4, mask_hipass_filter: 0.1,
        extend_for_outpainting: false, extend_up_factor: 1, extend_down_factor: 1, extend_left_factor: 1, extend_right_factor: 1,
        // Her whole face round the mouth, so the model sees whose it is
        context_from_mask_extend_factor: 3.5,
        output_resize_to_target_size: true, output_target_width: FACE, output_target_height: FACE, output_padding: '32',
        device_mode: 'gpu (much faster)',
      },
    },
    patch: { class_type: 'ModelPatchLoader', inputs: { name: INPAINT } },
    inpaint: {
      class_type: 'AnimaLLLiteApply',
      inputs: { model: ['model', 0], model_patch: ['patch', 0], image: ['crop', 1], mask: ['crop', 2], strength: 1, start_percent: 0, end_percent: 1 },
    },
    pos: { class_type: 'CLIPTextEncode', inputs: { clip: ['text', 0], text: `${faceFrame()}, ${TALK[expression]}, ${description}` } },
    latent: { class_type: 'EmptyLatentImage', inputs: { width: FACE, height: FACE, batch_size: 1 } },
    sample: {
      class_type: 'KSampler',
      inputs: { ...SAMPLING, seed, denoise: 1, model: ['inpaint', 0], positive: ['pos', 0], negative: ['neg', 0], latent_image: ['latent', 0] },
    },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['vae', 0] } },
    stitch: { class_type: 'InpaintStitchImproved', inputs: { stitcher: ['crop', 0], inpainted_image: ['decode', 0] } },
    paste: {
      class_type: 'ImageCompositeMasked',
      inputs: { destination: ['load', 0], source: ['stitch', 0], x: 0, y: 0, resize_source: false, mask: ['mouth', 0] },
    },
    check: { class_type: 'SaveImage', inputs: { images: ['paste', 0], filename_prefix: `sluka/${id}/talk-${expression}` } },
    blank: { class_type: 'EmptyImage', inputs: { width: W, height: H, batch_size: 1, color: 0 } },
    edge: {
      class_type: 'GrowMaskWithBlur',
      inputs: {
        mask: ['mouth', 0], expand: 24, incremental_expandrate: 0, tapered_corners: false,
        flip_input: false, blur_radius: 0, lerp_alpha: 1, decay_factor: 1, fill_holes: true,
      },
    },
    bare: {
      class_type: 'ImageCompositeMasked',
      inputs: { destination: ['blank', 0], source: ['paste', 0], x: 0, y: 0, resize_source: false, mask: ['edge', 0] },
    },
    hide: { class_type: 'InvertMask', inputs: { mask: ['mouth', 0] } },
    layer: { class_type: 'JoinImageWithAlpha', inputs: { image: ['bare', 0], alpha: ['hide', 0] } },
    small: { class_type: 'ImageScale', inputs: { image: ['layer', 0], upscale_method: 'lanczos', width: OUT_W, height: OUT_H, crop: 'center' } },
    saved: { class_type: 'SaveImage', inputs: { images: ['small', 0], filename_prefix: `sluka/${id}/talk-${expression}` } },
  };
}

/**
 * Her faces talking (talk-neutral.avif, talk-happy.avif…), one for each face
 * she has, or only those in `only` (file names: neutral, happy…): where her
 * mouth is comes from her calm face's eyes (mouth.py), the same place in every
 * face, since they are all on the same figure. Without a calm face, the
 * drawing's own face talks (talk-neutral.avif): its mouth the other way.
 */
async function makeTalk(only = null) {
  const own = !existsSync(join(folder, 'revision', 'calm.png'));
  const calm = own ? drawingInUse(folder) : join(folder, 'revision', 'calm.png');
  if (!calm) return console.log('talk: no version in use to find her mouth in');
  if (own) {
    // The drawing as it is: open-mouthed ones close it, the rest open it
    TALK.own = /\bopen mouth\b/.test(EXPRESSIONS.neutral) ? 'closed mouth' : 'talking, open mouth';
    mkdirSync(join(folder, 'revision'), { recursive: true });
    writeFileSync(join(folder, 'revision', 'own.png'), readFileSync(calm));
  }
  const t = Date.now();
  const out = await run(keep(partsGraph(await upload(calm, `${tag}-calm.png`), id), 'parts'));
  const partsFile = join(folder, 'revision', 'parts.png');
  writeFileSync(partsFile, await download(out.saved.images[0]));
  const maskFile = join(folder, 'revision', 'mouth.png');
  try {
    execFileSync(PYTHON, ['-I', '-B', '-W', 'ignore', join(here, 'mouth.py'), partsFile, maskFile]);
  } catch (e) {
    return console.log(`talk: could not find her mouth (${e.stderr || e.message})`);
  }
  const mouth = await upload(maskFile, `${tag}-mouth.png`);
  mkdirSync(join(folder, 'layers'), { recursive: true });
  for (const expression of Object.keys(TALK)) {
    const face = join(folder, 'revision', `${expression}.png`);
    if (!existsSync(face) || (expression === 'own' && !own)) continue;
    const name = `talk-${fileName(expression)}`;
    if (only && !only.includes(fileName(expression))) continue;
    const res = await run(keep(talkGraph(await upload(face, `${tag}-${expression}.png`), mouth, description, expression, seed + 3, id), name));
    writeFileSync(join(folder, 'layers', `${name}.png`), await download(res.saved.images[0]));
    // Only what changed: skin redrawn a shade off showed as a patch
    execFileSync(PYTHON, ['-I', '-B', '-W', 'ignore', join(here, 'crop.py'), join(folder, 'layers', `${name}.png`), face]);
    encode(name);
    writeFileSync(join(folder, 'revision', `${name}.png`), await download(res.check.images[0]));
  }
  console.log(`talk: ${((Date.now() - t) / 1000).toFixed(1)} s`);
}

// ---- Commands

const [id, command, arg] = process.argv.slice(2);
const COMMANDS = ['versions', 'base', 'use', 'widen', 'faces', 'encode', 'blink', 'talk'];
if (!id || !COMMANDS.includes(command) || (['use', 'widen'].includes(command) && !arg)) {
  console.log([
    'node generate-character.mjs <id> versions [n]   n more versions of the pose (4)',
    'node generate-character.mjs <id> use <n>         version n in use',
    'node generate-character.mjs <id> widen <n>       a new version: n with room where it touches the edge',
    'node generate-character.mjs <id> faces [faces]   faces of the version in use (all, or neutral,happy…)',
    'node generate-character.mjs <id> blink           its blink',
    'node generate-character.mjs <id> talk [faces]    its mouths talking',
    'node generate-character.mjs <id> encode          its AVIF again from layers/',
  ].join('\n'));
  process.exit(1);
}

// <id> is a character, or <character>/<pose> for another pose of hers: its
// own folder in data/characters/<character>/poses/<pose>/, with its pose.txt and
// its pictures, and her description from the character's folder
const [who, poseId] = id.split('/');
const home = join(CHARACTERS, who);
const folder = poseId ? join(home, 'poses', poseId) : home;
const descFile = join(home, 'description.txt');
if (!existsSync(descFile)) {
  console.error(`Write what she looks like in ${descFile} first.`);
  process.exit(1);
}
mkdirSync(folder, { recursive: true });
const lines = (file) => readFileSync(file, 'utf8').trim().replace(/\s*\n\s*/g, ', ');
const said = (file) => (existsSync(file) ? lines(file) : '');
// What she wears here: the pose's own clothes, or her usual ones
const ownClothes = poseId ? said(join(folder, 'clothes.txt')) : '';
const clothes = ownClothes || said(join(home, 'clothes.txt'));
const description = [lines(descFile), clothes].filter(Boolean).join(', ');
const genderFile = join(home, 'gender.txt');
if (existsSync(genderFile) && lines(genderFile) === 'boy') SUBJECT = '1boy';
// Her pose, if not just standing (pointing at a blackboard, holding a book…)
const poseFile = join(folder, 'pose.txt');
let pose = existsSync(poseFile) && lines(poseFile) ? lines(poseFile) : 'standing';
// Her usual look, if she has one (sleepy, cheerful…): only in the calm
// picture, so it doesn't pull against the other expressions. A pose can have
// its own.
const lookFile = [join(folder, 'expression.txt'), join(home, 'expression.txt')].find((f) => existsSync(f) && lines(f));
if (lookFile) EXPRESSIONS.neutral = lines(lookFile);
// The style of the figure her faces go over: the version in use's. New
// versions of a pose are drawn again beside her main figure, so theirs is
// the main one's.
const styleOf = (f) => {
  const file = join(f, 'versions', inUse(f) || '-', 'model.txt');
  return existsSync(file) ? lines(file) : '';
};
const styleHome = command === 'versions' || command === 'base' ? home : folder;
facesWith(process.env.FACES_MODEL ? process.env.FACES_MODEL === 'base' : styleOf(styleHome) === 'base');
// Which faces (file names: neutral is her calm face); all unless listed
const FACES = ['neutral', 'happy', 'surprised', 'worried', 'thinking'];
const listed = (text) => (text ? text.split(',').filter((f) => FACES.includes(f)) : FACES);
// A name for files and uploads, without the slash
const tag = id.replace('/', '-');
// The same seed for the same pose and version, unless SEED is given: more
// versions come out different, the same command again the same
const seed = Number(process.env.SEED ?? [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) + nextVersion(folder) * 101);

/**
 * Saves a graph as characters/<id>/comfy/<name>.json: dropped on ComfyUI's
 * page, it opens there as nodes to look at, change and run by hand.
 */
function keep(graph, name) {
  mkdirSync(join(folder, 'comfy'), { recursive: true });
  writeFileSync(join(folder, 'comfy', `${name}.json`), JSON.stringify(graph, null, 2));
  return graph;
}

/**
 * layers/<name>.png as <name>.avif, the picture the theme takes; an older
 * picture of hers with that name and another format goes, so the theme
 * doesn't pick it.
 */
function encode(name) {
  const quality = name === 'body' ? QUALITY.body : QUALITY.face;
  const args = ['-I', '-B', join(here, 'encode.py'), join(folder, 'layers', `${name}.png`), join(folder, `${name}.avif`), String(quality)];
  // A face shows only where her figure does (see encode.py)
  const figure = join(folder, 'layers', 'body.png');
  if (name !== 'body' && existsSync(figure)) args.push(figure);
  try {
    execFileSync(PYTHON, args);
  } catch (e) {
    throw new Error(`Could not make ${name}.avif with ${PYTHON} (set PYTHON to a Python with Pillow 11.2+): ${e.stderr || e.message}`);
  }
  for (const ext of ['webp', 'png', 'jpg']) rmSync(join(folder, `${name}.${ext}`), { force: true });
}

/** The drawing of the version in use, or a way out. */
function inUseDrawing() {
  const file = drawingInUse(folder);
  if (!file) {
    console.error('This pose has no version in use: draw some (versions) and use one (use <n>).');
    process.exit(1);
  }
  return file;
}

if (command === 'encode') {
  const layers = existsSync(join(folder, 'layers')) ? readdirSync(join(folder, 'layers')).filter((f) => f.endsWith('.png')) : [];
  for (const f of layers) encode(f.slice(0, -4));
  keepInVersion(folder);
  console.log(layers.length ? layers.length + ' pictures encoded.' : 'No layers/ in ' + folder + ': use a version first.');
} else if (command === 'versions' || command === 'base') {
  // More versions, after the ones there are: none is replaced
  const count = Math.max(1, Math.min(8, Number(arg) || 4));
  const first = nextVersion(folder);
  const out = await run(keep(baseGraph(description, seed, id, count), 'base'));
  const files = out.save.images;
  const made = [];
  for (const [i, f] of files.entries()) {
    const dir = join(folder, 'versions', String(first + i));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'drawing.png'), await download(f));
    // What drew it: her faces will match it
    writeFileSync(join(dir, 'model.txt'), DRAWN_WITH);
    // And the words: to see them, or go back to them, after they change
    writeFileSync(join(dir, 'words.json'), JSON.stringify({ pose, expression: EXPRESSIONS.neutral, clothes: ownClothes, prompt: drawingText(description) }, null, 1));
    made.push(dir);
  }
  // A pose: each one again beside her main figure, to look like her. The
  // one from the words alone stays as unrefined.png, to compare. Not in
  // clothes of its own: her figure would put her usual ones back on her
  const main = poseId && drawingInUse(home);
  if (ownClothes) console.log('In clothes of its own: drawn from the words alone, not again beside her main figure.');
  if (poseId && LIKENESS > 0 && main && !ownClothes) {
    const reference = await upload(main, `${who}-main.png`);
    for (const [i, dir] of made.entries()) {
      const t = Date.now();
      writeFileSync(join(dir, 'unrefined.png'), readFileSync(join(dir, 'drawing.png')));
      const candidate = await upload(join(dir, 'unrefined.png'), `${tag}-unrefined-${i + 1}.png`);
      const res = await run(keep(likenessGraph(reference, candidate, description, seed + i + 1, id, i + 1), 'likeness'));
      writeFileSync(join(dir, 'drawing.png'), await download(res.save.images[0]));
      console.log(`version ${first + i}, like her main figure: ${((Date.now() - t) / 1000).toFixed(1)} s`);
    }
  }
  // How much room each leaves around her: touching the top or the bottom,
  // she was cut, and gets room (WIDEN=0 leaves it)
  for (const [i, dir] of made.entries()) {
    try {
      if (process.env.WIDEN !== '0') await widen(dir, first + i, seed + 50 + i);
      else margins(dir);
    } catch (e) { console.log(`version ${first + i}: ${e.message}`); }
  }
  console.log(`Versions ${first}-${first + made.length - 1} in ${join(folder, 'versions')} (seed ${seed}). Use one: node generate-character.mjs ${id} use <n>`);
} else if (command === 'widen') {
  // A copy with room: the one there was stays as it was, with its layers
  const from = join(folder, 'versions', String(Number(arg)));
  if (!existsSync(join(from, 'drawing.png'))) {
    console.error(`There is no version ${arg} of ${id}.`);
    process.exit(1);
  }
  const n = nextVersion(folder);
  const dir = join(folder, 'versions', String(n));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'drawing.png'), readFileSync(join(from, 'drawing.png')));
  writeFileSync(join(dir, 'model.txt'), existsSync(join(from, 'model.txt')) ? readFileSync(join(from, 'model.txt')) : DRAWN_WITH);
  // Drawn with the model and the words that drew it
  const words = join(from, 'words.json');
  if (existsSync(words)) {
    cpSync(words, join(dir, 'words.json'));
    ({ pose, expression: EXPRESSIONS.neutral } = JSON.parse(readFileSync(words, 'utf8')));
  }
  const drawnWith = readFileSync(join(dir, 'model.txt'), 'utf8').trim();
  if (CANDIDATES[drawnWith]) BASE = CANDIDATES[drawnWith];
  if (await widen(dir, n, seed + 50)) console.log(`Version ${n}: version ${arg} with room. Use it: node generate-character.mjs ${id} use ${n}`);
  else {
    rmSync(dir, { recursive: true, force: true });
    console.log(`Version ${arg} doesn't touch the edge: nothing to do.`);
  }
} else if (command === 'use') {
  const n = String(Number(arg));
  const drawing = join(folder, 'versions', n, 'drawing.png');
  if (!existsSync(drawing)) {
    console.error(`There is no version ${arg} of ${id}.`);
    process.exit(1);
  }
  // The one in use keeps its layers, to come back to it as it is
  keepInVersion(folder);
  writeFileSync(join(folder, 'chosen.txt'), n);
  if (bringVersion(folder, n)) {
    console.log(`Version ${n} in use, with the layers it had.`);
  } else {
    // A new one: her figure without background, and nothing over it yet
    const t = Date.now();
    const out = await run(keep(faceGraph(await upload(drawing, `${tag}-${n}.png`), description, 'neutral', seed, id), 'figure'));
    mkdirSync(join(folder, 'layers'), { recursive: true });
    mkdirSync(join(folder, 'revision'), { recursive: true });
    writeFileSync(join(folder, 'layers', 'body.png'), await download(out.saved.images[0]));
    encode('body');
    keepInVersion(folder);
    console.log(`Version ${n} in use: her figure, ${((Date.now() - t) / 1000).toFixed(1)} s. Faces, blink and mouth can go over it.`);
  }
} else if (command === 'blink') {
  inUseDrawing();
  await makeBlink();
  keepInVersion(folder);
} else if (command === 'talk') {
  inUseDrawing();
  await makeTalk(arg ? listed(arg) : null);
  keepInVersion(folder);
} else {
  // Faces over the version in use: only those listed; the others stay
  const image = await upload(inUseDrawing(), `${tag}-${inUse(folder)}.png`);
  mkdirSync(join(folder, 'revision'), { recursive: true });
  const wanted = listed(arg);
  const make = Object.keys(EXPRESSIONS).filter((e) => e !== 'neutral' && wanted.includes(fileName(e)));
  for (const expression of make) {
    const t = Date.now();
    const out = await run(keep(faceGraph(image, description, expression, seed + 1, id), expression));
    const name = fileName(expression);
    mkdirSync(join(folder, 'layers'), { recursive: true });
    writeFileSync(join(folder, 'layers', `${name}.png`), await download(out.saved.images[0]));
    encode(name);
    if (out.check) writeFileSync(join(folder, 'revision', `${expression}.png`), await download(out.check.images[0]));
    console.log(`${expression}: ${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
  // A new calm face: her blink and every mouth go with it. Other faces: their mouths
  if (make.includes('calm')) {
    rmSync(join(folder, 'revision', 'own.png'), { force: true });
    await makeBlink();
    await makeTalk();
  } else {
    await makeTalk(make.map(fileName));
  }
  keepInVersion(folder);
  console.log('Done.');
}
