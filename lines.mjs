// What the character says, and the face she makes, in each situation.
//
// `when` picks the situation; later lines win over earlier ones, so the
// word's level comes before what the pointer is over. `en` is used for every
// interface language without its own column; `es` when Sluka's interface is
// in Spanish (Settings → language). Faces: neutral, happy, surprised,
// worried, thinking; null for none, keeping whatever the lines before set.
// `id` names the situation for a theme, which can give it another face and
// a pose (see lineRules); `label` is its name in the theme editor.
export const lines = [
  // Always: a word just looked up, and the hover preview
  { id: 'open', label: 'Opening a word', when: '.panel', face: 'neutral', en: 'Look, a new word.', es: 'Mira, una palabra nueva.' },
  { id: 'preview', label: 'Hover preview', when: '.panel[data-preview]', face: 'neutral', en: 'Does this one ring a bell?', es: '¿Te suena esta?' },

  // By the word's level
  { id: 'level-1', label: 'Level 1', when: '.panel:has(.levels [data-set="1"][data-active])', face: 'neutral', en: 'Level 1. Little by little, it will stick.', es: 'Nivel 1. Poco a poco, que se queda.' },
  { id: 'level-2', label: 'Level 2', when: '.panel:has(.levels [data-set="2"][data-active])', face: 'neutral', en: 'Level 2. It’s starting to sound familiar!', es: 'Nivel 2. ¡Ya te va sonando!' },
  { id: 'level-3', label: 'Level 3', when: '.panel:has(.levels [data-set="3"][data-active])', face: 'happy', en: 'Level 3. You almost have it!', es: 'Nivel 3. ¡Ya casi la tienes!' },
  { id: 'level-4', label: 'Level 4', when: '.panel:has(.levels [data-set="4"][data-active])', face: 'happy', en: 'Level 4. You’ve got this one down.', es: 'Nivel 4. Esta la tienes dominada.' },
  { id: 'known', label: 'Known', when: '.panel:has(.levels .known[data-active])', face: 'happy', en: 'This one is yours now! ✧', es: '¡Esta ya es tuya! ✧' },
  { id: 'ignored', label: 'Ignored', when: '.panel:has(.levels .ignore[data-active])', face: 'worried', en: 'Okay, we’ll leave this one be.', es: 'Vale, esta la dejamos estar.' },

  // Reading the meanings: nothing by default (no face, no words), so a theme
  // can give it a pose and a face of its own
  // .body as well: as strong as a level's state, so reading wins over a
  // word already marked known (and comes after it)
  { id: 'reading', label: 'Reading the meanings', when: '.panel:has(.body .defs:hover)', face: null },

  // By what the pointer is over
  { id: 'hover-1', label: 'Pointing at level 1', when: '.panel:has(.levels [data-set="1"]:hover)', face: 'thinking', en: 'Level 1? We’ll go over it often.', es: '¿Nivel 1? La repasamos a menudo.' },
  { id: 'hover-2', label: 'Pointing at level 2', when: '.panel:has(.levels [data-set="2"]:hover)', face: 'thinking', en: 'Level 2? It’s taking shape.', es: '¿Nivel 2? Va cogiendo forma.' },
  { id: 'hover-3', label: 'Pointing at level 3', when: '.panel:has(.levels [data-set="3"]:hover)', face: 'neutral', en: 'Level 3? Nice!', es: '¿Nivel 3? ¡Bien!' },
  { id: 'hover-4', label: 'Pointing at level 4', when: '.panel:has(.levels [data-set="4"]:hover)', face: 'happy', en: 'Level 4? So close!', es: '¿Nivel 4? ¡Casi casi!' },
  { id: 'hover-known', label: 'Pointing at Known', when: '.panel:has(.levels .known:hover)', face: 'surprised', en: 'Sure you know it already?', es: '¿Seguro que ya te la sabes?' },
  { id: 'hover-ignore', label: 'Pointing at Ignore', when: '.panel:has(.levels .ignore:hover)', face: 'worried', en: 'Skip it? Well…', es: '¿La saltamos? Bueno…' },
  { id: 'listen', label: 'Pointing at listen', when: '.panel:has(.head .say:hover)', face: 'happy', en: 'Listen to how it sounds!', es: '¡Escucha cómo suena!' },
  { id: 'listen-line', label: 'Pointing at read the sentence', when: '.panel:has(.head .say-line-key:hover)', face: 'neutral', en: 'I’ll read you the whole sentence.', es: 'Te leo la frase entera.' },
  { id: 'translate', label: 'Pointing at the translator', when: '.panel:has(.head [data-translate]:hover)', face: 'thinking', en: 'Google Translate to the rescue…', es: 'Google Translate al rescate…' },
  { id: 'ai', label: 'Pointing at the AI', when: '.panel:has(.head .ai-key:hover)', face: 'thinking', en: 'Let me ask the AI what it thinks.', es: 'Se lo pregunto a la IA, a ver qué dice.' },
  { id: 'anki', label: 'Pointing at Anki', when: '.panel:has(.head .anki-key:hover)', face: 'happy', en: 'Into your Anki deck? Sure!', es: '¿A tu mazo de Anki? ¡Vale!' },
  { id: 'pen', label: 'Pointing at write', when: '.panel:has(.head .pen-key:hover)', face: 'neutral', en: 'Put it in your own words: it sticks better.', es: 'Escríbela con tus palabras, se recuerda mejor.' },
  { id: 'split', label: 'Pointing at split', when: '.panel:has(.split-key:hover)', face: 'thinking', en: 'Is it really two words?', es: '¿Son dos palabras en realidad?' },
  { id: 'close', label: 'Pointing at close', when: '.panel:has(.head .close:hover)', face: 'happy', en: 'See you!', es: '¡Hasta luego!' },
];

const FACES = ['neutral', 'happy', 'surprised', 'worried', 'thinking'];

// Her mouth while she says a line: three rhythms of four flaps (ms open,
// closed…; each 720 ms, ending closed), repeated for as many syllables as the
// line has. One per line in turn, so going from one line to the next starts
// the mouth again. A rhythm per line, timed to its words, would weigh about
// 25 KB in the theme; these, under 1.
const RHYTHMS = [
  [100, 70, 90, 60, 120, 80, 90, 110],
  [80, 60, 120, 90, 90, 70, 100, 110],
  [110, 80, 80, 60, 100, 70, 110, 110],
];
const FLAPS = 4;

/** Syllables, roughly: groups of vowels, in English or Spanish. */
const syllables = (text) => (text.toLowerCase().match(/[aeiouyáéíóúü]+/g) ?? []).length;

function rhythmFrames(p) {
  return RHYTHMS.map((ms, k) => {
    const total = ms.reduce((a, b) => a + b, 0);
    let t = 0;
    const steps = ms.map((d, j) => {
      const from = (t / total) * 100;
      t += d;
      const to = j === ms.length - 1 ? 100 : (t / total) * 100 - 0.05;
      return `${+from.toFixed(2)}%, ${+to.toFixed(2)}% { --${p}-mouth: ${j % 2 ? 'none' : `var(--${p}-open, none)`}; }`;
    });
    return `@keyframes ${p}-speak-${k} { ${steps.join(' ')} }`;
  });
}

/**
 * The rules for a theme: each line sets --<p>-face and --<p>-pop (its own
 * animation, so a new line pops in). Only the lines about pointing at
 * something (:hover) set --<p>-say, the words she says; the rest set it to
 * none, so she only speaks while you point and otherwise just makes a face.
 * Those also set --<p>-speak, her mouth moving while she says it (see
 * RHYTHMS); every line sets --<p>-open, her face's other mouth, and
 * --<p>-shut, her closed eyes to blink with (calm face only).
 * The Spanish set follows the English one with :lang(es) on .panel, which
 * makes it win when Sluka speaks Spanish, keeping the same order among them.
 *
 * A theme can change a situation: situations[id] = { face, pose }. Another
 * face replaces the line's; a pose (one of `poses`, the other poses her
 * pictures have) swaps her figure and her faces for that pose's, with a short
 * fade (--<p>-pose, a keyframes per pose). Pose rules are by situation only,
 * not by language, and only from the first line with a pose on: those before
 * it leave her in her main pose.
 */
export function lineRules(prefix, situations = {}, poses = [], own = [], places = null) {
  const p = prefix;
  const faceOf = (l) => (FACES.includes(situations[l.id]?.face) ? situations[l.id].face : l.face);
  const poseOf = (l) => (poses.includes(situations[l.id]?.pose) ? situations[l.id].pose : 'main');
  const rule = (when, text, face, i) => {
    const say = when.includes(':hover') && text ? JSON.stringify(text) : 'none';
    // She blinks only with her calm face: the closed eyes are that face's.
    // A pose with no faces shows its own in every moment, and blinks with it
    // (--blink-own, which the pose rules below set)
    const shut = face === 'neutral' ? `var(--${p}-blink, none)` : own.length ? `var(--${p}-blink-own, none)` : 'none';
    // While she says it, her mouth goes to that face's other one and back
    const speak = say === 'none' ? `--${p}-speak: none;`
      : `--${p}-speak: ${p}-speak-${i % RHYTHMS.length}; --${p}-speak-n: ${Math.max(1, Math.round(syllables(text) / FLAPS))};`;
    return `${when} { --${p}-say: ${say}; --${p}-face: var(--${p}-face-${face}); --${p}-shut: ${shut}; --${p}-open: var(--${p}-talk-${face}, none); ${speak} --${p}-move: ${p}-move-${face}; --${p}-pop: ${p}-pop-${i}; }`;
  };
  const shown = lines.map((l, i) => [l, i]).filter(([l]) => faceOf(l));
  const en = shown.map(([l, i]) => rule(l.when, l.en, faceOf(l), i));
  const es = shown.map(([l, i]) => rule(l.when.replace(/^\.panel/, '.panel:lang(es)'), l.es ?? l.en, faceOf(l), i));
  const pops = shown.map(([, i]) => `@keyframes ${p}-pop-${i} { from { opacity: 0; transform: translateY(-4px) scale(.96); } to { opacity: 1; transform: none; } }`);
  const out = [...pops, ...rhythmFrames(p), '', '/* English, and any interface language without its own lines */', ...en,
    '', '/* Spanish interface */', ...es];

  const first = lines.findIndex((l) => poseOf(l) !== 'main');
  if (first >= 0 || own.length) {
    const used = ['main', ...new Set(lines.map(poseOf).filter((x) => x !== 'main'))];
    const poseRule = (when, pose) => `${when} { --${p}-body: var(--${p}-body-${pose}); --${p}-blink: var(--${p}-blink-${pose}); ${own.length ? `--${p}-blink-own: ${own.includes(pose) ? `var(--${p}-blink-${pose})` : 'none'}; ` : ''}${FACES
      .map((e) => `--${p}-face-${e}: var(--${p}-face-${pose}-${e}); --${p}-talk-${e}: var(--${p}-talk-${pose}-${e});`).join(' ')} --${p}-pose: ${p}-pose-${pose};${places ? ` ${places[pose] ?? places.main}` : ''} }`;
    out.push('', '/* Her poses, by situation */',
      ...used.map((x) => `@keyframes ${p}-pose-${x} { from { opacity: .3; transform: translateY(4px) scale(.985); } to { opacity: 1; transform: none; } }`),
      poseRule(lines[0].when, 'main'),
      ...lines.slice(Math.max(first, 1)).map((l) => poseRule(l.when, poseOf(l))));
  }
  return out.join('\n');
}
