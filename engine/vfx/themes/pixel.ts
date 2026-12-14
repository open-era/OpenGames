import type { Theme } from '../core/types.ts';

/** Pixel art: chunky snapped pixels, dithered fades, low frame rate. */
export const pixel: Theme = {
  id: 'pixel',
  title: 'Pixel',
  about: 'Chunky pixels, dithered fades, square sparks and a low frame rate. Suits retro and pixel-art games.',
  roles: {
    core: '#fff1c1', primary: '#ffcc33', secondary: '#f0642e', accent: '#41a6f6', dark: '#3b2f4f', light: '#f4f4f4',
    good: '#38b764', bad: '#e43b44', gold: '#fee761', ink: '#1a1c2c',
  },
  onLight: { core: '#f0a020', light: '#5d8fc2', gold: '#e8a800' },
  sprites: { spark: 'square', mote: 'square', puff: 'disc', shard: 'square', flare: 'cross' },
  edge: 0,
  outline: 0,
  glow: 0.15,
  fps: 12,
  pixel: 3,
  chunk: 1.5,
  solid: 0.85,
  motion: { speed: 1, snap: 0.6 },
  sound: { pitch: 1.3, bright: 1.2 },
  font: { family: '"Courier New", "Microsoft YaHei", monospace', weight: 900, outline: 0.2 },
  styles: ['pixel-art', 'retro', '8-bit', '16-bit', 'lo-fi', 'gameboy'],
};
