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

## Running it

Requires Node.js 18 or later.

```
node editor.mjs              # opens http://127.0.0.1:8770
node editor.mjs --no-open    # only starts it
```

On Windows, `start.bat` does the same. `PORT` changes the port.

The editor works without ComfyUI for everything except drawing: themes,
colours, placement and situations.

### What is not in the repository

| Path | What | Where it comes from |
|---|---|---|
| `data/` | your characters, themes, trash and `config.json` | made by the editor |
| `out/` | the built themes, one CSS file each | made by the editor or `build-novel.mjs` |
| `vendor/sluka.css` | Sluka's own popup stylesheet, used by `preview.html` | copy it from your Sluka installation |
| `danbooru.csv` | Danbooru's tags, for suggestions while describing a character | [a1111-sd-webui-tagcomplete](https://github.com/DominikDoom/a1111-sd-webui-tagcomplete) (MIT), `tags/danbooru.csv` |

Without `vendor/sluka.css` the preview has no popup styling under the theme;
without `danbooru.csv` there are no tag suggestions.

### data/config.json

This computer's settings:

```json
{
  "python": "C:/path/to/ComfyUI/python_embeded/python.exe",
  "comfy": "http://127.0.0.1:8188"
}
```

`python` is a Python with Pillow 11.2+ (for AVIF); ComfyUI's embedded one
has it. The environment variables `PYTHON` and `COMFY_URL` win over the file.

### ComfyUI

Models, in ComfyUI's models folders:

- `anima-turbo-v1.2.safetensors` and, to use Base, `anima-base-v1.0.safetensors` (diffusion models)
- `qwen_3_06b_base.safetensors` (text encoder)
- `qwen_image_vae.safetensors` (VAE)
- `anima-lllite-inpainting-v2.safetensors` (model patch, for faces and poses)

Besides ComfyUI's own nodes, the graphs use these node types, from custom
node packs: `AnimeFace_SemSegPreprocessor` (comfyui_controlnet_aux), `RMBG`,
`InpaintCropImproved` / `InpaintStitchImproved`, `GrowMaskWithBlur` and
`AnimaLLLiteApply`.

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
| `*.py` | picture steps run with the Python above (AVIF encoding, margins, eyes, mouth) |
| `paths.mjs` | where data and output live |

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
