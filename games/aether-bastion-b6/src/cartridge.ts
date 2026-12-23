import { defineGame, type GameMeta } from '@engine';
import { handleBastionAudio } from './audio.ts';
import { renderBastionWorld, setupBastionRenderer } from './render/renderer.ts';
import { computeBotInput } from './sim/bot.ts';
import type { AetherAction } from './sim/types.ts';
import { createWorld, inspectWorld, stepWorld } from './sim/world.ts';
import { mountBastionHud } from './ui/hud.ts';

const META: GameMeta = {
  id: 'aether-bastion-b6',
  title: 'Aether Bastion',
  genre: 'Action Survivor',
  genreProfile: 'avatar-action',
  description:
    'Pilot the Arcane Vanguard atop a floating runestone bastion, defending the Sanctuary Core with arcane bolts, blade cleaves, phase dashes, and overdrive lightning storms.',
  mode: '2d',
  preset: 'neon-cyber',
  artStyle: 'neon-cyber',
  genreId: 'action-survivor',
  playStyle: 'twin-stick-aim',
  cameraStyle: 'top-down',
  setting: 'cyberpunk-metro',
  loopStyle: 'wave-survival',
  audioStyle: 'synthwave-retro',
  physicsModel: 'topdown-steering',
  playerMode: 'solo-campaign',
  difficultyCurve: 'arcade-steep',
  worldGen: 'arena-single',
  hudStyle: 'arcade-marquee',
  tone: 'arcade-kinetic',
  lightingMood: 'neon-night',
  metaProgression: 'meta-currency-shop',
  pacing: 'brisk-arcade',
  controlScheme: 'twin-stick-aim',
  colorPaletteMood: 'style-native',
  failStateStyle: 'checkpoint-retry',
  combatStyle: 'projectile-ranged',
  aiBehavior: 'swarm-flocking',
  vfxDensity: 'juicy-arcade',
  sessionLength: 'arcade-10min',
  economyModel: 'score-multiplier-chain',
  narrativeDelivery: 'none-pure-arcade',
  physicsFeel: 'snappy-instant',
  cameraJuice: 'punched-impact-shake',
  progressionCurve: 'exponential-power-fantasy',
  worldScale: 'compact-arena',
  soundMix: 'punchy-sfx-forward',
  uiDensity: 'balanced-arcade-bar',
  accessibilityPreset: 'standard',
  proceduralAudioFoley: 'sci-fi-laser-synth',
  animationStyle: 'smooth-60fps',
  scoringStructure: 'survival-time-waves',
  touchLayout: 'dual-stick',
  musicMood: 'synthwave-pulse',
  titleLayout: 'top-crest',
  quality: 'polished',
  target: 'demo',
  languages: ['en'],
  viewport: { width: 1280, height: 720, orientation: 'landscape' },
  howToPlay: [
    'Defend the glowing Sanctuary Core at the heart of the floating runestone bastion.',
    'Weave Arcane Bolts (Click/Space) with Blade Slash (Q) to cleave shields and Phase Dash (Shift) through telegraphed strikes.',
    'Collect gold Aether Shards and emerald Mend Orbs to fuel Overdrive Lightning Storm + Aegis Shield (E / Right-Click).',
  ],
  controlsHint: [
    { action: 'Move', keys: 'WASD / Arrows / Left Stick' },
    { action: 'Aim & Bolt', keys: 'Mouse + Click / Space' },
    { action: 'Blade Slash', keys: 'Q / F / Gamepad X' },
    { action: 'Phase Dash', keys: 'Shift / Gamepad B' },
    { action: 'Overdrive Storm', keys: 'E / Right-Click / Gamepad Y' },
  ],
};

export const cartridge = defineGame({
  meta: META,
  actions: {
    moveLeft: { keys: ['KeyA', 'ArrowLeft'], moveAxis: 'left' },
    moveRight: { keys: ['KeyD', 'ArrowRight'], moveAxis: 'right' },
    moveUp: { keys: ['KeyW', 'ArrowUp'], moveAxis: 'up' },
    moveDown: { keys: ['KeyS', 'ArrowDown'], moveAxis: 'down' },
    fire: { keys: ['Space'], mouseButtons: [0], gamepadButtons: [0, 7], touchButton: { label: 'BOLT', slot: 0 } },
    slash: { keys: ['KeyQ', 'KeyF'], gamepadButtons: [2], touchButton: { label: 'SLASH', slot: 1 } },
    dash: { keys: ['ShiftLeft', 'ShiftRight'], gamepadButtons: [1, 4], touchButton: { label: 'DASH', slot: 2 } },
    overdrive: { keys: ['KeyE'], mouseButtons: [2], gamepadButtons: [3, 5], touchButton: { label: 'STORM', slot: 3 } },
  } satisfies Record<AetherAction, {
    keys?: string[];
    mouseButtons?: number[];
    gamepadButtons?: number[];
    touchButton?: { label: string; slot?: number };
    moveAxis?: 'left' | 'right' | 'up' | 'down';
  }>,
  gallery: [
    { id: 'vanguard', label: 'Arcane Vanguard', category: 'hero', scene: 'gallery' },
    { id: 'core', label: 'Sanctuary Core', category: 'prop', scene: 'gallery' },
    { id: 'wisp', label: 'Swarm Wisp', category: 'enemy', scene: 'gallery' },
    { id: 'sentinel', label: 'Shield Sentinel', category: 'enemy', scene: 'gallery' },
    { id: 'brute', label: 'Mortar Brute', category: 'enemy', scene: 'gallery' },
    { id: 'warden', label: 'Storm Warden', category: 'boss', scene: 'gallery' },
    { id: 'pickups', label: 'Shard & Mend', category: 'prop', scene: 'gallery' },
    { id: 'vfx-muzzle', label: 'Muzzle Flash', category: 'vfx', scene: 'gallery' },
    { id: 'vfx-slash', label: 'Blade Slash', category: 'vfx', scene: 'gallery' },
    { id: 'vfx-blast', label: 'Hit & Blast', category: 'vfx', scene: 'gallery' },
    { id: 'vfx-dash', label: 'Phase Dash', category: 'vfx', scene: 'gallery' },
    { id: 'vfx-telegraph', label: 'Telegraph', category: 'vfx', scene: 'gallery' },
    { id: 'vfx-storm', label: 'Storm Bolt', category: 'vfx', scene: 'gallery' },
    { id: 'vfx-aegis', label: 'Aegis & Mend', category: 'vfx', scene: 'gallery' },
    { id: 'vfx-rift', label: 'Rift & Loot', category: 'vfx', scene: 'gallery' },
  ],
  createWorld: (ctx) => createWorld(ctx, META),
  stepWorld,
  botInput: computeBotInput,
  inspect: inspectWorld,
  setupRenderer: setupBastionRenderer,
  render: renderBastionWorld,
  disposeRenderer: (renderer) => renderer.stage.dispose(),
  mountHud: mountBastionHud,
  visualMetrics: (_world, renderer) => renderer.stage.getVisualMetrics(),
  onAudio: handleBastionAudio,
});
