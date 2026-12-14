// Host for an OpenGames 3D game (Stage3D, three.js): effects are meshes in the stage's own scene, so they
// depth-test against the game's objects, light its lit materials and go through its post chain (bloom and tone
// mapping when the stage renders through its composer; pass `toneMapped: true` to have effects tone mapped too when
// it draws straight to the screen, as it does with bloom off). Clock, feel, sound, density and reduced motion are the
// shared OpenGames bridge in hosts/opengames2d.ts.
//
//   import { THREE, createStage3D } from '@engine/3d';
//   import { getRuntimeVfxDensity } from '@engine';
//   import { mountOpenGames3D } from '../../vfx/hosts/opengames3d.ts';
//   const fx = mountOpenGames3D(THREE, stage, { theme: neon, effects: EFFECTS, events: BINDINGS,
//                                               density: getRuntimeVfxDensity(meta.vfxDensity) });
//   // in render(world, frame, r, events):
//   stage.setCameraLookAt(...);
//   stage.beginFrame(frame);
//   fx.update(frame);                                  // the game's clock
//   for (const ev of events) if (ev.kind === 'hit') fx.cue('hit.heavy', { x: ev.x, y: 1, z: ev.z });
//   fx.draw();                                         // sync the meshes to this frame and camera
//   stage.endFrame(frame);
//   // in onAudio(events, audio): fx.useAudio(audio);
//
// What `follow()` returns is a world point, [x, y, z]. A `clip` box or circle is in world x and y and the whole depth
// (z is never clipped). A `floor` lies along the effect's own up: for layers that face the camera that is the
// camera's up, so under a tilted camera { y: -1 } is one unit below the effect on screen, not one unit lower in the
// world. `fx.sequence`, `fx.compose` and `fx.preload` are the shared bridge's (hosts/opengames2d.ts).
import type * as T from 'three';
import type { ThreeLib, ThreeRenderer } from '../render/three/renderer.ts';
import { createOpenGamesBridge } from './opengames2d.ts';
import type { OpenGamesBridge, OpenGamesOptions } from './opengames2d.ts';
import { mountThree } from './three.ts';
import type { ThreeHost, ThreeHostOptions } from './three.ts';

/** The part of an OpenGames Stage3D this host uses. */
export interface Stage3DLike {
  readonly scene: T.Scene;
  readonly camera: T.Camera;
}

export interface OpenGames3DOptions extends OpenGamesOptions, Pick<ThreeHostOptions, 'renderOrder' | 'depthTest' | 'maxLights' | 'lightScale' | 'ground' | 'toneMapped'> {
  /** Drive point lights in the scene from effects' lights. Default true: Stage3D scenes use lit materials. */
  lights?: boolean;
}

export interface OpenGames3DHost extends OpenGamesBridge {
  /** Sync the effect meshes to the current time and camera. Call after cueing, before stage.endFrame. */
  draw(): void;
  /** The three.js renderer of the current player (replaced with it when reduced motion changes). */
  readonly renderer: ThreeRenderer;
}

/** Effects in a Stage3D scene, in world units (1 effect unit = 1 world unit unless `unit` says otherwise), y up. */
export function mountOpenGames3D(THREE: ThreeLib, stage: Stage3DLike, options: OpenGames3DOptions): OpenGames3DHost {
  const { renderOrder, depthTest, maxLights, lightScale, ground, toneMapped, lights = true, ...shared } = options;
  let host: ThreeHost | null = null;
  const point = new THREE.Vector3();
  const pan = (x: number, y: number, z: number): number =>
    Math.max(-1, Math.min(1, point.set(x, y, z).project(stage.camera).x)) * 0.7;
  const bridge = createOpenGamesBridge({ unit: 1, ...shared }, (o) => {
    host?.dispose();
    const { yDown: _yDown, sceneImage: _sceneImage, ...vfxOptions } = o;
    host = mountThree(THREE, {
      ...vfxOptions, lights, scene: stage.scene, camera: stage.camera, renderOrder, depthTest, maxLights, lightScale, ground, toneMapped,
    });
    return host.vfx;
  }, pan);
  const current = (): ThreeHost => {
    if (!host) throw new Error('OpenVFX: the OpenGames 3D host has been disposed.');
    return host;
  };
  return {
    get vfx() { return bridge.vfx; },
    play: bridge.play,
    cue: bridge.cue,
    sequence: bridge.sequence,
    compose: bridge.compose,
    preload: bridge.preload,
    update: bridge.update,
    useAudio: bridge.useAudio,
    get zoom() { return bridge.zoom; },
    stats: bridge.stats,
    get renderer() { return current().renderer; },
    draw() {
      current().sync();
    },
    dispose() {
      bridge.dispose();
      host?.dispose();
      host = null;
    },
  };
}
