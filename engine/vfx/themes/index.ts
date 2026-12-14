import type { Theme } from '../core/types.ts';
import { neon } from './neon.ts';
import { pixel } from './pixel.ts';
import { toon } from './toon.ts';

export { neon, pixel, toon };
export const THEMES: readonly Theme[] = [neon, toon, pixel];
