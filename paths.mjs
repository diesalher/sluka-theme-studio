// Where things live. The code is the repository; what you make with it is
// not, and stays out of git (see .gitignore):
//   data/characters/   your characters: a folder each, or a drawn one (<id>.mjs);
//                      a folder's moments.json is her face and pose at each moment
//   data/themes/       your themes: <id>.json (saved by the editor) or <id>.mjs (by hand)
//   data/trash/        what you took away, to bring back or delete for good
//   out/               the themes built for Sluka, one CSS file each
//   examples/          what data/ starts with (in git)
// STUDIO_DATA and STUDIO_OUT put them elsewhere: a copy to try changes on.
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const DATA = process.env.STUDIO_DATA ? resolve(process.env.STUDIO_DATA) : join(HERE, 'data');
export const CHARACTERS = join(DATA, 'characters');
export const THEMES = join(DATA, 'themes');
export const TRASH = join(DATA, 'trash');
export const OUT = process.env.STUDIO_OUT ? resolve(process.env.STUDIO_OUT) : join(HERE, 'out');

// The first time, data/ starts with the examples (examples/): a character
// drawn by hand and a theme with her, so there is something to try before
// ComfyUI draws anyone. They are yours from then on, to change or remove.
if (!existsSync(DATA)) cpSync(join(HERE, 'examples'), DATA, { recursive: true });
for (const dir of [CHARACTERS, THEMES, OUT]) mkdirSync(dir, { recursive: true });

// This computer's own settings, with your data (data/config.json):
//   { "python": "<a Python with Pillow 11.2+, e.g. ComfyUI's python_embeded/python.exe>",
//     "comfy": "http://127.0.0.1:8188" }
// PYTHON and COMFY_URL, if set, win over it.
const configFile = join(DATA, 'config.json');
const config = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : {};
export const PYTHON = process.env.PYTHON || config.python || 'python';
export const COMFY = process.env.COMFY_URL || config.comfy || 'http://127.0.0.1:8188';
