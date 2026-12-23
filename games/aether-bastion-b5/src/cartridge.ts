import { defineGame, type GameMeta } from '@engine';
import gameMeta from '../game.json';
import { onAudio } from './audio';
import { GALLERY_ENTRIES } from './content/catalog';
import { getVisualMetrics, renderWorld, setupRenderer, type GameRenderer } from './render/renderer';
import { botInput } from './sim/bot';
import type { ActionId, SimEvent, WorldState } from './sim/types';
import { createWorld, inspectWorld, stepWorld } from './sim/world';
import { mountHud } from './ui/hud';

export const cartridge = defineGame<WorldState, ActionId, SimEvent, GameRenderer>({
  meta: gameMeta as unknown as GameMeta,
  actions: {
    left: { keys: ['KeyA', 'ArrowLeft'], moveAxis: 'left' },
    right: { keys: ['KeyD', 'ArrowRight'], moveAxis: 'right' },
    up: { keys: ['KeyW', 'ArrowUp'], moveAxis: 'up' },
    down: { keys: ['KeyS', 'ArrowDown'], moveAxis: 'down' },
    fire: { keys: ['Space'], mouseButtons: [0], gamepadButtons: [0], touchButton: { label: 'FIRE', slot: 0 } },
    slash: { keys: ['KeyQ', 'KeyJ'], gamepadButtons: [2], touchButton: { label: 'SLASH', slot: 1 } },
    dash: { keys: ['ShiftLeft', 'ShiftRight'], gamepadButtons: [1], touchButton: { label: 'DASH', slot: 2 } },
    overdrive: { keys: ['KeyE'], mouseButtons: [2], gamepadButtons: [3], touchButton: { label: 'STORM', slot: 3 } },
  },
  gallery: GALLERY_ENTRIES,
  createWorld,
  stepWorld,
  inspect: inspectWorld,
  botInput,
  setupRenderer,
  render: renderWorld,
  visualMetrics: (_world, renderer) => getVisualMetrics(renderer),
  mountHud,
  onAudio,
});
