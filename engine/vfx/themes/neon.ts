import type { Theme } from '../core/types.ts';

/** Arcade glow: soft light on dark, streak sparks, smooth motion. */
export const neon: Theme = {
  id: 'neon',
  title: 'Neon',
  about: 'Soft additive light, streak sparks and smooth motion. Suits dark, glowing, arcade and sci-fi games.',
  roles: {
    core: '#fff6e0', primary: '#3fd8ff', secondary: '#7a5cff', accent: '#ff4fd8', dark: '#182446', light: '#e8fbff',
    good: '#58f59a', bad: '#ff4d5e', gold: '#ffd54a', ink: '#0a0f24',
  },
  // Over a light background the light is drawn as colour, so the palette turns deep and saturated; the hot centre
  // becomes the darkest part, as ink on paper.
  onLight: {
    core: '#123a8a', primary: '#0a9fd6', secondary: '#5a3df0', accent: '#d4189a', light: '#3f7fb0',
    good: '#0e9a4c', bad: '#dc2238', gold: '#d18f00',
  },
  sprites: { spark: 'streak', mote: 'glow', puff: 'smoke', shard: 'diamond', flare: 'star' },
  edge: 0.9,
  outline: 0,
  glow: 0.8,
  fps: 0,
  pixel: 0,
  chunk: 1,
  motion: { speed: 1, snap: 0.2 },
  sound: { pitch: 1.05, bright: 0.8 },
  font: { family: '"Segoe UI", "Microsoft YaHei", system-ui, sans-serif', weight: 800, outline: 0.1 },
  styles: ['neon', 'synthwave', 'cyberpunk', 'vector', 'sci-fi', 'arcade', 'minimal-glow'],
};
