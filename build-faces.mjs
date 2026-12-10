// Writes out/faces.html: every character's faces side by side, large, on
// a dark and a light ground, to check a drawing before building a theme. A
// standing character shows her figure with each face over it.
//
//   node build-faces.mjs
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXPRESSIONS, loadCharacter } from './character.mjs';
import { CHARACTERS, OUT } from './paths.mjs';

const ids = readdirSync(CHARACTERS, { withFileTypes: true })
  .map((e) => (e.isDirectory() ? e.name : e.name.replace(/\.mjs$/, '')))
  .filter((id, i, all) => all.indexOf(id) === i);

const rows = [];
for (const id of ids) {
  const c = await loadCharacter(id);
  rows.push(`<h2>${c.name} <small>(${id})</small></h2><div class="row">${EXPRESSIONS
    .map((e) => `<figure><div class="face" style="background-image:${[c.faces[e], c.body].filter((u) => u && u !== 'none').join(', ').replace(/"/g, '&quot;')}"></div><figcaption>${e}</figcaption></figure>`)
    .join('')}</div>`);
}

writeFileSync(join(OUT, 'faces.html'), `<!doctype html>
<meta charset="utf-8"><title>Every character's faces</title>
<style>
  body { margin: 24px; font: 14px system-ui, sans-serif; background: #1d1b3d; color: #eee; }
  body.light { background: #f3efe6; color: #222; }
  .row { display: flex; flex-wrap: wrap; gap: 16px; }
  figure { margin: 0; text-align: center; }
  .face { width: 180px; height: 195px; background: center / contain no-repeat; border-radius: 12px; background-color: rgb(127 127 127 / 15%); }
  small { opacity: .6; font-weight: 400; }
</style>
<label><input type="checkbox" onchange="document.body.classList.toggle('light', this.checked)"> Light background</label>
${rows.join('\n')}
`);
console.log(`out/faces.html: ${ids.join(', ')}`);
