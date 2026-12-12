# Sluka Theme Studio

A local editor for making "visual novel" themes for Sluka's
dictionary popup: a character stands beside the definition, changes face with
what you do (a new word, a level, hovering a button) and says a line about it.
Each theme is one self-contained CSS file (pictures inside as data URIs) that
Sluka loads under Settings → Appearance → Load a CSS file….

Characters are drawn on your own computer with [ComfyUI](https://github.com/comfyanonymous/ComfyUI)
and the Anima models: a reference figure, five faces (calm, happy, surprised,
worried, thinking), a blink, a talking mouth per face, and other poses drawn
to look like the reference. Nothing is sent anywhere.

## Setup

What you need depends on what you want to do:

| To… | You need |
|---|---|
| edit themes and try them on the popup | steps 1–3 |
| get tag suggestions while describing a character | step 4 |
| draw new characters | steps 5–6 |

### 1. Node.js

Node.js 18 or later. Nothing to install with npm: the studio has no
dependencies.

```
git clone https://github.com/diesalher/sluka-theme-studio.git
cd sluka-theme-studio
```

### 2. Sluka's popup stylesheet (vendor/sluka.css)

The preview (`preview.html`) is a copy of the popup's markup. A theme only
restyles what it changes, on top of Sluka's own stylesheet, so the preview
needs that stylesheet too, or it shows the theme over an unstyled page. It is
Sluka's code, so it is not in the repository: take it from your own Sluka.

Sluka keeps it in its scripts, not as a .css file, and puts it in the popup's
shadow root. To copy it: open a page in a language Sluka reads, open a word's
popup, open the browser's developer tools (F12) and run this in the Console:

```js
copy([...document.querySelectorAll('*')]
  .map((e) => e.shadowRoot?.querySelector('style')?.textContent)
  .find((css) => css?.includes('/* PANEL_CSS */')))
```

Then paste it into a new file, `vendor/sluka.css`. Do it again after
updating Sluka if the popup's layout changed.

### 3. Run it

```
node editor.mjs              # opens http://127.0.0.1:8770
node editor.mjs --no-open    # only starts it
```

On Windows, `start.bat` does the same. `PORT` changes the port. The editor
makes `data/` (your characters, themes and trash) and `out/` (the built
themes, one CSS file each, to load in Sluka) the first time. Neither goes to
git. `STUDIO_DATA` and `STUDIO_OUT` point it at another `data/` and `out/`,
such as a copy to try changes on.

The first time, `data/` starts with a copy of `examples/`: Tomo, a character
drawn by hand as SVG, and Library, a theme with her. They let you try the
editor before ComfyUI draws anyone, and they are yours to change or remove.
A drawn character is a module exporting `name` and `faces` (one SVG document
per expression: neutral, happy, surprised, worried, thinking): copy
`examples/characters/tomo.mjs` to make another without ComfyUI.

### 4. Tag suggestions (danbooru.csv), optional

Download `tags/danbooru.csv` from
[a1111-sd-webui-tagcomplete](https://github.com/DominikDoom/a1111-sd-webui-tagcomplete)
(MIT) and put it in the repository's folder as `danbooru.csv`. The model
learnt from Danbooru's pictures and tags, so its tags are the words it knows
best; the suggestions show how many pictures each has.

### 5. ComfyUI and the Anima models, to draw characters

A recent [ComfyUI](https://github.com/comfyanonymous/ComfyUI) (it needs the
`AnimaLLLiteApply` node, which is part of ComfyUI itself), running on this
computer, with a GPU.

Models, in ComfyUI's `models` folder:

| File | Folder | For |
|---|---|---|
| `anima-turbo-v1.2.safetensors` | `diffusion_models` | drawing (the default) |
| `anima-aesthetic-v1.1.safetensors` | `diffusion_models` | optional: Model → Aesthetic |
| `anima-base-v1.0.safetensors` | `diffusion_models` | optional: Model → Base |
| `qwen_3_06b_base.safetensors` | `text_encoders` | always |
| `qwen_image_vae.safetensors` | `vae` | always |
| `anima-lllite-inpainting-v2.safetensors` | `model_patches` | faces, blink, mouths and poses |

Custom node packs (installable from ComfyUI-Manager):

| Pack | Nodes used |
|---|---|
| comfyui_controlnet_aux | `AnimeFace_SemSegPreprocessor`: finds the eyes and the face |
| comfyui-rmbg | `RMBG`: cuts the figure out of its background |
| comfyui-inpaint-cropandstitch | `InpaintCropImproved`, `InpaintStitchImproved`: redraws one part |
| comfyui-kjnodes | `GrowMaskWithBlur` |

The editor's top bar says whether it can reach ComfyUI.

### 6. data/config.json

This computer's settings, read by the generator:

```json
{
  "python": "C:/path/to/ComfyUI/python_embeded/python.exe",
  "comfy": "http://127.0.0.1:8188"
}
```

`python` is a Python with Pillow 11.2 or later (for AVIF): ComfyUI's
embedded one has it. `comfy` is ComfyUI's address. The environment
variables `PYTHON` and `COMFY_URL` win over the file.

## Characters, themes and moments

A character is a wardrobe of drawings: her poses, each with its faces,
blink and mouth. A theme is a recipe that uses them: its character, its
colours, her place in the window, and its **moments**, the face and pose
she puts on at each moment of the popup (a word opened, its level, the
pointer over a button…). Each theme has a character of its own: what you
change while editing it, her drawings included, changes only that theme.
"Duplicate" copies her drawings with it (only the version in use of each
pose), and a new theme for a character another theme has gets a copy of her.

A new theme starts with the character's `data/characters/<id>/moments.json`
if she has one, or else with each of her poses where its face is (a pose
called happy when she is happy…). A moment whose pose she doesn't have shows
her reference pose with that moment's face.

"+ New character" needs no "girl or boy" chosen: one found by name is what
Danbooru draws most (1girl or 1boy, asked with her outfits), an invented one
a girl unless her looks say boy, man or male; the choice is still there to
change. One found by name can also take "Also" words, not clothes (red
hair, short hair…), kept in her looks for all her poses. It draws four
candidates. Pressing one shows it big, beside the picture her clothes came
from if there is one, with the others a key away (← →), "Use this one as
her reference" (which chooses it), and her words, to change a detail and
draw four more from there. While choosing, her
words are above them, to change and "Draw 4
more with these words" until one convinces you (the ones before aren't
lost); and if her clothes were taken from one of Danbooru's pictures, that
picture is left of them, set apart, to compare (pressed, big); the one chosen becomes her
reference. Below them, the poses to draw with her (happy, surprised,
thinking, worried, explaining), each saying in how many moments a theme puts
it on: leave out the ones you don't want and the character is ready sooner,
and her themes lighter. Once her figure is cut out (a few seconds) she is
ready: her faces and the poses chosen are drawn in the background, shown at
the top beside ComfyUI's state, and her theme, which opens then, takes each pose
on the moments of its face that have none as it is done.

In the editor, Home shows the themes, each as it is (its own CSS file on the
popup, small; ✕ removes it), and below them the unfinished ones: a theme
left while drawing its character, with her last candidate, to go on where
it was left. A new theme is never stopped by a name: another theme of the
same character (Marin again) is drawn with a character of its own
(marin-2), and Duplicate copies one with her drawings. There is no page for a character: all of her is in her
theme. Removing a theme removes its character too, unless another theme has
her; in the trash they are one row, restored or deleted together.

Each pose can wear something else: its Clothes take the place of her usual
ones (the reference's "Usual clothes", `clothes.txt`), and it is drawn from
its words alone, since drawing it again beside her reference would put her
usual clothes back on. "Her outfits…" shows, for a character Danbooru knows,
her own outfits, her cosplays and the clothes she is often drawn in, each
with how many pictures it has (the more, the better the model knows it) and
one of them, rated general, her alone if possible and none twice. Press an
outfit to see up to 24 of its pictures, and "Wear this" writes it in Clothes
(the clothes she is often drawn in can also be worn at once). Press one of
the pictures to wear what she wears in that one: Danbooru's tags for its
clothes (black bikini, open jacket, brown hat…), each of which can be left
out, so the model draws that outfit and not just any bikini. In her theme, a
pose whose clothes are not those of the picture in use offers to draw it in
them. Danbooru rates
most swimsuits "sensitive", a step above general: a tick in the list shows
those too, after the general ones. A new
character found by name shows the same beside its first step, for her
usual clothes. It asks
Danbooru (only her tag goes there); offline, only her outfits in
`danbooru.csv` are shown.

A theme is edited on one screen, and saves itself as you change it (its name
too: renaming it renames its CSS file). The preview takes the whole right
side, with each state of the popup under it, her pose and face there: press
one to see it. Above the preview, the state shown: her pose there (in that
state only, or in every state of the same face), her face, and "Edit …",
which opens that pose. The preview shows only the popup, in the middle. On the preview, click her for that bar, click a word's level button
(1–4, Known, Ignore) to show that state, click anything else for its
colours, drag her for her side and height (in the sticker style, also
sideways), and turn the mouse wheel on her
for her size.

On the left, its name and its parts, one line each. Colours, Placement and Theme file unfold under their line, so the
preview keeps its size:

- **Colours**: hers (dark, light, the other way round) or plain, and the
  drawing on the background; under it, every colour one by one.
- **Placement**: style and side; under it, sizes and distances. In the
  sticker style she is never cut at her room's edge: what of her reaches the
  popup's content goes under it (the bubble covers her, the definition's box
  lets her show through).
  Size, height and how far across are the pose's on the preview: placing her
  in a state whose pose isn't her main one gives that pose a place of its
  own, and the others don't move ("Back where the others are" undoes it).
- **Theme file**: its size against Sluka's limit ("Make it fit" drops the
  poses used in the fewest states), where its CSS file is, Duplicate, Remove.
- **Her poses**, each with how many states show it: one opens big in place
  of the preview (its words, clothes, candidates and animation; her
  Reference also her name and looks, used for all her poses); "Preview" brings the preview back. "+ New pose" adds one; from
  the pose list above the preview, "+ New pose…" makes one that goes on that
  state once one of its candidates is kept. Poses of hers in no state (drawn
  after the theme was made, say) can be put on theirs from here.

"+ New theme" starts with drawing its character (one the model knows, or
one you describe); the theme opens, saved at once, with her colours and her
poses in their states, as soon as her figure is cut out, while her faces and
poses are drawn. To start from one of your themes instead, open it and press
Duplicate: the copy has drawings of its own.

Open, a pose shows its words, then "Draw it again" with its
candidates in a row, then its animation. Its Clothes show her usual ones
written in: change a word (brown hat → brown baseball cap) and they are its
own; left as they are, they are still her usual ones. "Restore defaults" puts
back its first words and her usual clothes. "Draw 4 candidates" draws them
beside the picture in use; "Keep" on one makes it the picture of the pose
and deletes the others, so only what is used stays on disk. Choosing her
reference in "+ New character" deletes the other candidates the same way.

## Using a theme in Sluka

Save it in the editor (or run `node build-novel.mjs`), then in Sluka:
Settings → Appearance → Load a CSS file…, and pick it from `out/`.

## The pieces

| File | Does |
|---|---|
| `editor.mjs`, `editor.html` | the editor: a small local server and its page |
| `preview.html` | a copy of Sluka's popup markup, where the theme is tried |
| `generate-character.mjs` | draws a character's pictures with ComfyUI (also usable from the command line) |
| `versions.mjs` | each pose's versions: the one in use and the layers each keeps |
| `character.mjs` | loads a character's pictures for a theme |
| `build-novel.mjs` | builds a theme's CSS: `node build-novel.mjs [<theme>]` |
| `lines.mjs` | what the character says and the face she makes in each situation |
| `novel.src.css`, `body*.src.css` | the theme's stylesheet, before the colours and pictures go in |
| `tags.mjs` | Danbooru tag suggestions |
| `outfits.mjs` | a known character's outfits, cosplays and usual clothes, asked for on Danbooru |
| `*.py` | picture steps run with the Python above (AVIF encoding, margins, eyes, mouth) |
| `paths.mjs` | where data and output live |
| `examples/` | what `data/` starts with: a drawn character and a theme |

### From the command line

```
node generate-character.mjs <id> versions [n]   n more versions of the pose (4)
node generate-character.mjs <id> use <n>         put version n in use
node generate-character.mjs <id> widen <n>       a new version of n with room where it touches the edge
node generate-character.mjs <id> faces [faces]   faces of the version in use
node generate-character.mjs <id> blink           its blink
node generate-character.mjs <id> talk [faces]    its talking mouths
node generate-character.mjs <id> encode          its AVIF again from layers/
```

`<id>` is a character, or `<character>/<pose>` for another pose. `MODEL=aesthetic`
or `MODEL=base` draws with Anima Aesthetic or Base; `SEED` picks the seed.

## A theme's size

Sluka takes themes of up to 200 KB. The pictures are most of it: a pose with
all its faces, blink and mouths is about 12–25 KB, and the editor shows what
each one adds.
