// Tomo, the example character: an invented librarian, drawn as SVG faces, so
// the studio has someone to put in a theme before ComfyUI draws anyone.
//
// A drawn character is a module exporting `name` and `faces`: one complete SVG
// document per expression (neutral, happy, surprised, worried, thinking). This
// one is a head-and-shoulders bust in a 120 × 130 box; her eyes blink inside
// the picture. Copy it to start your own.

export const name = 'Tomo';

const C = {
  line: '#3b2a22',
  skin: '#ffe8d6',
  skinShade: '#f2c9b0',
  hair: '#2f6f73',
  hairShade: '#1f4f53',
  hairLight: '#7fc4c0',
  irisTop: '#7a4a12',
  irisBottom: '#e0a640',
  pupil: '#3a2108',
  blush: '#ff9a8a',
  mouth: '#a2484a',
  tongue: '#ff9b96',
  shirt: '#fbf7ef',
  cardigan: '#d99a2b',
  cardiganShade: '#b97c17',
  frame: '#6b4430',
  leaf: '#6fbf73',
};

const defs = `<defs><linearGradient id='iris' x1='0' y1='0' x2='0' y2='1'>`
  + `<stop offset='0' stop-color='${C.irisTop}'/><stop offset='1' stop-color='${C.irisBottom}'/></linearGradient></defs>`;

// A short bob: the hair behind her ends at her jaw
const backHair = `<path d='M24 56 C18 20 102 20 96 56 C98 74 100 90 95 102 L25 102 C20 90 22 74 24 56Z' fill='${C.hairShade}'/>`;
const body = `<path d='M16 130 C18 112 36 104 50 101 L70 101 C84 104 102 112 104 130Z' fill='${C.cardigan}'/>`
  + `<path d='M47 101 L60 130 L73 101 L66 100 L60 110 L54 100Z' fill='${C.shirt}'/>`
  + `<path d='M47 101 L60 130 L56 130 L44 103Z' fill='${C.cardiganShade}'/><path d='M73 101 L60 130 L64 130 L76 103Z' fill='${C.cardiganShade}'/>`
  + `<circle cx='60' cy='118' r='1.6' fill='${C.cardiganShade}'/><circle cx='60' cy='125' r='1.6' fill='${C.cardiganShade}'/>`;
const neck = `<path d='M52 88 L52 103 Q60 108 68 103 L68 88Z' fill='${C.skinShade}'/>`;
const face = `<path d='M34 54 C34 80 46 94 60 96 C74 94 86 80 86 54 C86 34 34 34 34 54Z' fill='${C.skin}'/>`;
const sideLocks = `<path d='M30 56 C26 76 28 92 33 101 L43 99 C39 87 38 72 37 58Z' fill='${C.hair}'/>`
  + `<path d='M90 56 C94 76 92 92 87 101 L77 99 C81 87 82 72 83 58Z' fill='${C.hair}'/>`;
// A blunt fringe, parted a little to her right
const bangs = `<path d='M29 64 C25 26 46 16 60 16 C76 16 95 26 91 64 C89 60 87 57 85 53 L81 59 L76 51 C68 57 56 58 45 55 L40 60 L37 53 C34 58 32 61 29 64Z' fill='${C.hair}'/>`
  + `<path d='M40 27 Q56 19 74 23 Q56 23 40 32Z' fill='${C.hairLight}' opacity='.8'/>`;
const clip = `<path d='M30 44 Q36 34 44 36 Q40 45 30 44Z' fill='${C.leaf}' stroke='${C.line}' stroke-width='.6'/>`
  + `<path d='M31 43.5 Q37 39 43 36.5' stroke='${C.line}' stroke-width='.5' fill='none'/>`;
const nose = `<path d='M60.5 80.5 l-1 1.8' stroke='#dca088' stroke-width='1.2' stroke-linecap='round'/>`;
const blush = (o) => `<ellipse cx='42' cy='85' rx='5' ry='2.2' fill='${C.blush}' opacity='${o}'/>`
  + `<ellipse cx='78' cy='85' rx='5' ry='2.2' fill='${C.blush}' opacity='${o}'/>`;
// Round glasses, over her eyes and the tips of her fringe
const glasses = `<circle cx='48' cy='73' r='10.5' fill='rgb(255 255 255 / 10%)' stroke='${C.frame}' stroke-width='1.6'/>`
  + `<circle cx='72' cy='73' r='10.5' fill='rgb(255 255 255 / 10%)' stroke='${C.frame}' stroke-width='1.6'/>`
  + `<path d='M58.5 72 Q60 70 61.5 72 M37.5 71 L33 68.5 M82.5 71 L87 68.5' stroke='${C.frame}' stroke-width='1.6' fill='none' stroke-linecap='round'/>`
  + `<path d='M42 67 Q45 65 48 65.5' stroke='#fff' stroke-width='1.2' opacity='.7' fill='none' stroke-linecap='round'/>`;

/** One open eye. dx, dy move the pupil (where she looks); ry is how wide open. */
const eye = (cx, { dx = 0, dy = 0, ry = 7.5, side = 1 } = {}) => {
  const lash = side < 0
    ? `M${cx - 7} 69 Q${cx} ${71 - ry} ${cx + 7} 68.5`
    : `M${cx - 7} 68.5 Q${cx} ${71 - ry} ${cx + 7} 69`;
  return `<ellipse cx='${cx}' cy='73.5' rx='6.2' ry='${ry}' fill='#fff'/>`
    + `<ellipse cx='${cx + dx}' cy='${74.5 + dy}' rx='5' ry='${ry - 1}' fill='url(#iris)'/>`
    + `<ellipse cx='${cx + dx}' cy='${75.5 + dy}' rx='2.4' ry='${Math.max(2.5, ry - 4.5)}' fill='${C.pupil}'/>`
    + `<circle cx='${cx + dx - 2}' cy='${71.5 + dy}' r='1.8' fill='#fff'/>`
    + `<path d='${lash}' stroke='${C.line}' stroke-width='2.2' fill='none' stroke-linecap='round'/>`;
};
const openEyes = (o = {}) => `<g class='eyes'>${eye(48, { ...o, side: -1 })}${eye(72, o)}</g>`;
const closedEyes = `<path d='M42 75 Q48 69 54 75' stroke='${C.line}' stroke-width='2.2' fill='none' stroke-linecap='round'/>`
  + `<path d='M66 75 Q72 69 78 75' stroke='${C.line}' stroke-width='2.2' fill='none' stroke-linecap='round'/>`;
const brows = (l, r) => `<path d='${l}' stroke='${C.hairShade}' stroke-width='1.6' fill='none' stroke-linecap='round'/>`
  + `<path d='${r}' stroke='${C.hairShade}' stroke-width='1.6' fill='none' stroke-linecap='round'/>`;
const mouthLine = (d) => `<path d='${d}' stroke='${C.mouth}' stroke-width='1.8' fill='none' stroke-linecap='round' stroke-linejoin='round'/>`;
// A little open book over her head when she is pleased
const book = `<g transform='translate(98 30) rotate(-12)'><path d='M-9 0 Q-4.5 -3 0 0 Q4.5 -3 9 0 L9 9 Q4.5 6 0 9 Q-4.5 6 -9 9Z' fill='#fff' stroke='${C.line}' stroke-width='.8'/>`
  + `<path d='M0 0 L0 9' stroke='${C.line}' stroke-width='.8'/></g>`;

const style = `<style>`
  + `.eyes{transform-origin:60px 73px;animation:b 6s infinite}`
  + `@keyframes b{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}`
  + `@media (prefers-reduced-motion:reduce){.eyes{animation:none}}`
  + `</style>`;

const expressions = {
  neutral: openEyes()
    + brows('M42 60 Q48 58 54 59', 'M66 59 Q72 58 78 60')
    + blush(0.35) + mouthLine('M56 88.5 Q60 91 64 88.5'),

  happy: closedEyes
    + brows('M42 58.5 Q48 56 54 57.5', 'M66 57.5 Q72 56 78 58.5')
    + blush(0.6)
    + `<path d='M54 87 Q60 88.5 66 87 Q65 94.5 60 94.5 Q55 94.5 54 87Z' fill='${C.mouth}'/>`
    + `<path d='M56.8 92 Q60 90.2 63.2 92 Q62 94.5 60 94.5 Q58 94.5 56.8 92Z' fill='${C.tongue}'/>`
    + book,

  surprised: openEyes({ ry: 9 })
    + brows('M42 56.5 Q48 53.5 54 55.5', 'M66 55.5 Q72 53.5 78 56.5')
    + blush(0.3)
    + `<ellipse cx='60' cy='89.5' rx='2.8' ry='3.5' fill='${C.mouth}'/>`,

  worried: openEyes({ dy: 1 })
    + brows('M42 59 Q48 59 54 56', 'M66 56 Q72 59 78 59')
    + blush(0.25)
    + mouthLine('M54.5 89.5 Q57.3 87.6 60 89.5 Q62.7 91.4 65.5 89.5')
    + `<path d='M92 46 Q97 55 92 59 Q87 55 92 46Z' fill='#a8e6ff' stroke='#5aa9d6' stroke-width='.8'/>`,

  thinking: openEyes({ dx: 1.8, dy: -1.8 })
    + brows('M42 60 Q48 58 54 59.5', 'M66 56.5 Q72 54 78 57')
    + blush(0.25)
    + mouthLine('M56.5 89 Q60 88 63.5 89.5')
    + `<circle cx='98' cy='44' r='2' fill='${C.hairLight}'/><circle cx='105' cy='38' r='2.6' fill='${C.hairLight}'/><circle cx='113' cy='31' r='3.2' fill='${C.hairLight}'/>`,
};

const svg = (inner) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 130'>${style}${defs}`
  + `${backHair}${body}${neck}${face}${sideLocks}${nose}${inner}${bangs}${glasses}${clip}</svg>`;

/** Each expression as a complete SVG document. */
export const faces = Object.fromEntries(Object.entries(expressions).map(([k, v]) => [k, svg(v)]));
