import { defineGame, type GameMeta } from '@engine';
import metaJson from '../game.json';
import { handleBastionAudio } from './audio.ts';
import { BastionRenderer } from './render/renderer.ts';
import { computeBotInput } from './sim/bot.ts';
import type { ActionId, BastionWorld, SimEvent } from './sim/types.ts';
import { createWorld, inspectWorld, stepWorld } from './sim/world.ts';
import { mountBastionHud } from './ui/hud.ts';

const meta = metaJson as unknown as GameMeta;

export const cartridge = defineGame<BastionWorld, ActionId, SimEvent, BastionRenderer>({
  meta,
  actions: {
    moveUp: { keys: ['KeyW', 'ArrowUp'], moveAxis: 'up' },
    moveDown: { keys: ['KeyS', 'ArrowDown'], moveAxis: 'down' },
    moveLeft: { keys: ['KeyA', 'ArrowLeft'], moveAxis: 'left' },
    moveRight: { keys: ['KeyD', 'ArrowRight'], moveAxis: 'right' },
    fire: { keys: ['Space'], mouseButtons: [0], touchButton: { label: 'FIRE', slot: 0 } },
    slash: { keys: ['KeyQ'], touchButton: { label: 'SLASH', slot: 1 } },
    dash: { keys: ['ShiftLeft', 'ShiftRight'], gamepadButtons: [0], touchButton: { label: 'DASH', slot: 2 } },
    overdrive: { keys: ['KeyE'], mouseButtons: [2], gamepadButtons: [1], touchButton: { label: 'STORM', slot: 3 } },
  },
  gallery: [
    { id: 'hero', label: 'Arcane Vanguard', category: 'hero' },
    { id: 'core', label: 'Sanctuary Core', category: 'prop' },
    { id: 'wisp', label: 'Swarm Wisp', category: 'enemy' },
    { id: 'sentinel', label: 'Shielded Sentinel', category: 'enemy' },
    { id: 'brute', label: 'Mortar Brute', category: 'enemy' },
    { id: 'warden', label: 'Storm Warden', category: 'boss' },
    { id: 'pickups', label: 'Shard & Mend', category: 'prop' },
    { id: 'vfx', label: 'OpenVFX Showcase', category: 'vfx' },
  ],
  createWorld,
  stepWorld,
  inspect: inspectWorld,
  botInput: computeBotInput,
  mountHud: mountBastionHud,
  onAudio: handleBastionAudio,
  setupRenderer(canvas, overlayCanvas, gameMeta) {
    return new BastionRenderer(canvas, overlayCanvas, gameMeta);
  },
  render(world, frame, renderer, events) {
    renderer.render(world, frame, events);
  },
  visualMetrics(_world, renderer) {
    return renderer.getVisualMetrics();
  },
  disposeRenderer(renderer) {
    renderer.dispose();
  },
});
