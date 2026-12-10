// Library: warm paper and teal ink, with Tomo (examples/characters/tomo.mjs).
// The example theme, written by hand: a theme is a module (or a JSON file the
// editor saves) with its name, the CSS file it builds into out/, its
// character and its palette. Build it with `node build-novel.mjs library`, or
// open it in the editor and save a copy to change it there.
export const name = 'Library';
export const file = 'novel-library.css';
export const character = 'tomo';

const mix = (v, pc) => `color-mix(in srgb, var(--n-${v}) ${pc}%, transparent)`;

export const palette = {
  // The window, and the ruled lines of a notebook drawn on it
  ground: '#f6efe1',
  'ground-2': '#ebdfc7',
  decor: `repeating-linear-gradient(to bottom, transparent 0 23px, ${mix('ink', 7)} 23px 24px)`,
  ink: '#2b2118',
  'ink-2': '#5a4a3a',
  'ink-3': '#8a7a66',
  card: 'rgb(60 40 20 / 5%)',
  line: 'rgb(60 40 20 / 14%)',
  // Her colour (frame, numbers, chosen level) and text set on it
  accent: '#2f6f73',
  'accent-ink': '#f6efe1',
  // The second colour: readings, tags, links
  second: '#a8620f',
  // Known
  good: '#4f8f4a',
  'good-ink': '#f3f8ee',
  // The speech bubble with the word: its paper and its inks
  bubble: '#fffdf8',
  'bubble-ink': '#2b2118',
  'bubble-ink-2': '#5a4a3a',
  'bubble-ink-3': '#8a7a66',
  'bubble-reading': '#2f6f73',
  'bubble-mark': '#b5452c',
  font: '"Yu Gothic UI", "Meiryo", system-ui, sans-serif',
};
