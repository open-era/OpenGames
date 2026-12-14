import { defineGame, getAudioStyleRecipe } from '@engine';
import { renderStarter3D, setupStarterRenderer3D } from './render/view.ts';
import { runStarterBot3D } from './sim/bot.ts';
import { createStarterWorld3D, inspectStarterWorld3D, stepStarterWorld3D } from './sim/world.ts';
import { mountStarterHud3D } from './ui/hud.ts';

export const cartridge = defineGame({
  meta: {
    id: '__SLUG__',
    title: '__TITLE__',
    genre: '__GENRE__',
    genreProfile: 'avatar-action',
    description: 'Pilot an articulated orbital interceptor, harvest harmonic flux crystals, and evade fractured basalt meteors.',
    mode: '3d',
    preset: 'orbital-hdr',
    musicMood: 'arcade-drive',
    quality: 'polished',
    target: 'demo',
    languages: ['en'],
    viewport: { width: 1280, height: 720, orientation: 'landscape' },
    howToPlay: [
      'Press Space, Enter, or click Play to launch.',
      'Steer with WASD, Arrow keys, Gamepad stick, or Touch thumbstick.',
      'Press Space or Shift to vector-boost and harvest flux crystals while evading basalt meteors.',
    ],
    controlsHint: [
      { action: 'Steer', keys: 'WASD / Arrows / Left Stick' },
      { action: 'Vector Boost', keys: 'Space / Shift / Gamepad A' },
      { action: 'Pause', keys: 'Escape / P' },
    ],
  },
  actions: {
    left: { keys: ['ArrowLeft', 'KeyA'], moveAxis: 'left' },
    right: { keys: ['ArrowRight', 'KeyD'], moveAxis: 'right' },
    up: { keys: ['ArrowUp', 'KeyW'], moveAxis: 'up' },
    down: { keys: ['ArrowDown', 'KeyS'], moveAxis: 'down' },
    boost: { keys: ['Space', 'ShiftLeft'], gamepadButtons: [0], touchButton: { label: 'BOOST', slot: 0 } },
  },
  gallery: [
    { id: 'interceptor', label: 'Aegis Interceptor Craft', category: 'hero', scene: 'gallery:hero' },
    { id: 'flux-crystal', label: 'Harmonic Flux Crystal', category: 'prop', scene: 'gallery:crystal' },
    { id: 'basalt-meteor', label: 'Fractured Basalt Meteor', category: 'enemy', scene: 'gallery:asteroid' },
  ],
  createWorld: createStarterWorld3D,
  stepWorld: stepStarterWorld3D,
  botInput: (world, out, ctx) => runStarterBot3D(world, out, ctx.skill),
  inspect: inspectStarterWorld3D,
  setupRenderer: setupStarterRenderer3D,
  render: renderStarter3D,
  disposeRenderer: (r) => r.stage.dispose(),
  mountHud: mountStarterHud3D,
  visualMetrics: (_world, r) => r.stage.getVisualMetrics(),
  onAudio: (events, audio) => {
    const sfx = getAudioStyleRecipe(cartridge.meta.audioStyle).sfxPalette;
    for (const ev of events) {
      if (ev.kind === 'pickup') audio.sfx(sfx[0] ?? 'coin');
      else if (ev.kind === 'hit') audio.sfx('explosion');
      else if (ev.kind === 'boost') audio.sfx(sfx[1] ?? 'dash');
    }
  },
});
