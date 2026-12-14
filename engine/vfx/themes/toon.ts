import type { Theme } from '../core/types.ts';

/** Cartoon: flat colour, hard edges, ink outline, stepped timing. */
export const toon: Theme = {
  id: 'toon',
  title: 'Toon',
  about: 'Flat colour with hard edges, an ink outline and hand-drawn stepped timing. Suits cartoon, comic and casual games.',
  roles: {
    core: '#fffbe6', primary: '#ffb21e', secondary: '#ff6a2b', accent: '#35c8ff', dark: '#5b4a6b', light: '#ffffff',
    good: '#56d364', bad: '#f0483e', gold: '#ffd23f', ink: '#2a1b3d',
  },
  // Over a light background the two near-white roles would vanish where no ink outline is drawn.
  onLight: { core: '#ffcf3a', light: '#6fb8ea' },
  sprites: { spark: 'triangle', mote: 'disc', puff: 'smoke', shard: 'triangle', flare: 'star' },
  edge: 0.02,
  outline: 0.16,
  glow: 0.1,
  fps: 15,
  pixel: 0,
  chunk: 1.7,
  solid: 0.7,
  motion: { speed: 1, snap: 0.8 },
  sound: { pitch: 1.15, bright: 1 },
  font: { family: '"Arial Rounded MT Bold", "Trebuchet MS", "Microsoft YaHei", sans-serif', weight: 900, outline: 0.22 },
  styles: ['cartoon', 'comic', 'cel-shaded', 'kawaii', 'storybook', 'flat', 'casual'],
};
