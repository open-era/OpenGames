import type { Element } from '../core/types.ts';

export const fire: Element = {
  id: 'fire',
  title: 'Fire',
  about: 'Hot orange to deep red; embers drift upward.',
  roles: { core: '#fff3b0', primary: '#ff9a1f', secondary: '#ff4b14', accent: '#ffd23f', dark: '#4a1c12' },
  onLight: { core: '#c2330a', primary: '#f2730a', secondary: '#d92a0a', accent: '#e0a000' },
  lift: 1.6,
  jitter: 0.1,
  sound: { pitch: 0.9 },
};

export const ice: Element = {
  id: 'ice',
  title: 'Ice',
  about: 'Pale cyan to deep blue; hard shards that sink.',
  roles: { core: '#f2fdff', primary: '#8fe6ff', secondary: '#3b9dff', accent: '#d5f7ff', dark: '#1d3a66' },
  onLight: { core: '#14509c', primary: '#2f9fe0', secondary: '#1f6fd0', accent: '#58b4ea' },
  sprites: { spark: 'diamond', shard: 'diamond' },
  lift: -0.8,
  jitter: 0,
  sound: { pitch: 1.35 },
};

export const lightning: Element = {
  id: 'lightning',
  title: 'Lightning',
  about: 'White-violet arcs with a yellow edge; everything crackles.',
  roles: { core: '#ffffff', primary: '#c9b8ff', secondary: '#7d5cff', accent: '#fff07a', dark: '#2a1f5c' },
  onLight: { core: '#3a1fb8', primary: '#7d5cff', secondary: '#4a2fd0', accent: '#c79a00' },
  sprites: { spark: 'streak' },
  lift: 0,
  jitter: 0.6,
  sound: { pitch: 1.2 },
};

export const water: Element = {
  id: 'water',
  title: 'Water',
  about: 'Bright azure to deep sea blue; round drops that fall.',
  roles: { core: '#a8f4ff', primary: '#2a8cff', secondary: '#1347c8', accent: '#3fe8d8', dark: '#061a40' },
  onLight: { core: '#04245e', primary: '#0f58cc', secondary: '#08348f', accent: '#0b97ac' },
  sprites: { spark: 'drop', mote: 'disc', shard: 'drop' },
  lift: -1.4,
  jitter: 0,
  sound: { pitch: 0.85 },
};

export const earth: Element = {
  id: 'earth',
  title: 'Earth',
  about: 'Sandstone and clay browns; heavy grit and rock chips that drop fast.',
  roles: { core: '#fff0c8', primary: '#c99a5e', secondary: '#7d5230', accent: '#a3b04e', dark: '#3a2614' },
  onLight: { core: '#4a2a10', primary: '#a8682a', secondary: '#6e3f18', accent: '#6f8a22' },
  sprites: { spark: 'triangle', mote: 'square', shard: 'triangle' },
  lift: -2.2,
  jitter: 0,
  sound: { pitch: 0.65 },
};

export const wind: Element = {
  id: 'wind',
  title: 'Wind',
  about: 'Pale mint and silver gusts; light streaks that drift and hang in the air.',
  roles: { core: '#ffffff', primary: '#a8f5cc', secondary: '#4fcca6', accent: '#e9fff7', dark: '#2c5a52' },
  onLight: { core: '#1e6e5c', primary: '#3fb592', secondary: '#24886e', accent: '#7ccfb4' },
  sprites: { spark: 'streak', mote: 'streak' },
  lift: 0.5,
  jitter: 0,
  sound: { pitch: 1.1 },
};

export const poison: Element = {
  id: 'poison',
  title: 'Poison',
  about: 'Acid green with a venom-purple edge; bubbles that rise slowly.',
  roles: { core: '#f4ffc0', primary: '#a8f02a', secondary: '#7a2fd0', accent: '#d8ff5a', dark: '#26330e' },
  onLight: { core: '#3e6e00', primary: '#6fb800', secondary: '#6a1fb8', accent: '#8fae00' },
  sprites: { spark: 'disc', mote: 'disc' },
  lift: 0.7,
  jitter: 0,
  sound: { pitch: 0.8 },
};

export const holy: Element = {
  id: 'holy',
  title: 'Holy',
  about: 'Warm white and pale gold; radiant crosses of light that rise.',
  roles: { core: '#fffbea', primary: '#ffdc78', secondary: '#f5b82e', accent: '#fffbe8', dark: '#5a4518' },
  onLight: { core: '#8a5a00', primary: '#d9a000', secondary: '#b07800', accent: '#e8c040' },
  sprites: { spark: 'cross', flare: 'cross' },
  lift: 1.1,
  jitter: 0,
  sound: { pitch: 1.5 },
};

export const shadow: Element = {
  id: 'shadow',
  title: 'Shadow',
  about: 'A deep violet core with a lilac rim; smoky wisps that sink and pool.',
  roles: { core: '#2a0f4a', primary: '#a585e0', secondary: '#55308a', accent: '#d6c6ff', dark: '#26143e' },
  onLight: { core: '#12061f', primary: '#4a2a7a', secondary: '#2a1048', accent: '#7a5aa8' },
  sprites: { mote: 'smoke', puff: 'smoke' },
  lift: -0.4,
  jitter: 0.1,
  sound: { pitch: 0.7 },
};

export const arcane: Element = {
  id: 'arcane',
  title: 'Arcane',
  about: 'Hot magenta to deep violet; crystal glints that float and shimmer.',
  roles: { core: '#fff0fc', primary: '#ff5ad8', secondary: '#b01ee0', accent: '#5ae8ff', dark: '#3a0a40' },
  onLight: { core: '#7a0a8a', primary: '#d01cb0', secondary: '#7a1ad8', accent: '#0a9fc0' },
  sprites: { mote: 'diamond', flare: 'star' },
  lift: 0.3,
  jitter: 0.2,
  sound: { pitch: 1.3 },
};

export const nature: Element = {
  id: 'nature',
  title: 'Nature',
  about: 'Fresh leaf green to deep forest; petals that flutter down.',
  roles: { core: '#f6ffd8', primary: '#6cdc4a', secondary: '#2e9a3c', accent: '#ff9ccf', dark: '#1e3a16' },
  onLight: { core: '#1f5e14', primary: '#3fa82a', secondary: '#1f7a2a', accent: '#e0559a' },
  sprites: { mote: 'petal', shard: 'petal' },
  lift: -0.5,
  jitter: 0,
  sound: { pitch: 1.05 },
};

export const blood: Element = {
  id: 'blood',
  title: 'Blood',
  about: 'Bright crimson to near-black red; heavy drops that drip and fall.',
  roles: { core: '#ff8a8a', primary: '#d8102e', secondary: '#7a0012', accent: '#ff3a50', dark: '#3a0a0e' },
  onLight: { core: '#5a0010', primary: '#b8001e', secondary: '#7a0012', accent: '#e0203a' },
  sprites: { spark: 'drop', mote: 'disc', shard: 'drop' },
  lift: -1.8,
  jitter: 0,
  sound: { pitch: 0.75 },
};

export const ELEMENTS: readonly Element[] = [fire, ice, lightning, water, earth, wind, poison, holy, shadow, arcane, nature, blood];
