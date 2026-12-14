// Host for a three.js game: effects become meshes in the game's own scene, so its objects hide them, they sort with
// its transparent objects and go through its post-processing. Positions are three's world space: y is height.
//
//   import * as THREE from 'three';
//   import { mountThree } from './vfx/hosts/three.ts';
//   import { neon } from './vfx/themes/neon.ts';
//   import { BINDINGS } from './vfx/events/bindings.ts';
//   import { EFFECTS } from './vfx/effects/index.ts';
//
//   const host = mountThree(THREE, { scene, camera, theme: neon, effects: EFFECTS, events: BINDINGS });
//   const fx = host.vfx;                                // the player: fx.cue, fx.play
//   fx.cue('hit.heavy', { x: 0, y: 1.2, z: 0 });        // at the point of contact
//   fx.cue('explode.large', { x: 4, y: 0, z: -2 });     // an effect with ground rings goes at floor height
//   const shield = fx.cue('shield.on', { x: 0, y: 0.9, z: 0 });   // round a character: at its middle
//   shield.moveTo(hero.position.x, hero.position.y + 0.9, hero.position.z);   // each frame, to follow it
//   // each frame, after moving the camera and before renderer.render(scene, camera):
//   host.update(dt);
//
// Effects face the camera as it stands when update runs, so move the camera first; if it moves again before the
// render, call host.sync(). One effect unit is one world unit unless you pass `unit`. `direction` (a world vector)
// aims an effect; `rotation` turns it about the view direction. Pass `lights: true` to let effects light the scene
// with a small fixed pool of point lights. `fx.sequence(steps, shared)` and `fx.compose(steps, shared)` play chains
// and groups of effects under one shared style.
//
// What `follow()` returns is a world point, [x, y, z]. A `clip` box or circle is in world x and y and the whole depth
// (z is never clipped). A `floor` lies along the effect's own up: for layers that face the camera that is the
// camera's up, so under a tilted camera { y: -1 } is one unit below the effect on screen, not one unit lower in the
// world.
//
// Depth: effects never write depth and are hidden by whatever stands in front of them. Two corrections are on by
// default (option `depthBias`): a camera-facing layer is tested a little nearer than its flat plane, so a shield
// shows in front of the character it surrounds; and an effect that has ground layers is not cut in half by the
// floor it stands on. So place a ground effect exactly at floor height: no lifting it to avoid flicker.
//
// Tone mapping: through a post-processing composer, the composer's output pass tone-maps effects with the scene. A
// game that draws straight to the screen with renderer.toneMapping set tone-maps its own materials there, but not the
// effects, unless you pass `toneMapped: true`: then effects are tone mapped once on either path. Overlapping light
// still adds up differently on the two paths, as three's own additive materials do: on screen each layer is tone
// mapped and then added, in a composer the layers are added and the sum is tone mapped.
import type * as T from 'three';
import { createVfx } from '../core/player.ts';
import type { Vec3, VfxOptions, View } from '../core/types.ts';
import { createThreeRenderer } from '../render/three/renderer.ts';
import type { RenderSize, ThreeLib, ThreeRenderer, ThreeRendererOptions } from '../render/three/renderer.ts';

/**
 * VfxOptions without yDown (three is y up) and sceneImage (this renderer has no warps, so their fallbacks are drawn),
 * plus the renderer's options: renderOrder, depthTest, depthBias, maxLights, lightScale, toneMapped (render/three/renderer.ts).
 */
export interface ThreeHostOptions extends Omit<VfxOptions, 'yDown' | 'sceneImage'>, Omit<ThreeRendererOptions, 'lights'> {
  /** Where the effects group is added: usually the scene itself. */
  scene: T.Object3D;
  /** The camera the scene is drawn with. Effects face it. Change it later with `host.camera = other`. */
  camera: T.Camera;
  /** The drawing target in device pixels. Default: read at draw time from the WebGLRenderer drawing the effects. */
  size?: () => RenderSize;
  /**
   * Where layers in ground space lie. 'floor' (default) is three's floor, the XZ plane: right for a 3D game.
   * 'screen' is the plane the camera looks at: use it for a 2D game drawn with three.js, where the camera looks
   * straight at the XY plane and the floor would be seen edge-on, so every ground ring would vanish. With
   * 'screen', `groundSquash` (1 = top-down, about 0.45 = side view) flattens ground layers as in the 2D hosts.
   */
  ground?: 'floor' | 'screen';
}

export interface ThreeHost {
  /** The player: play, cue, sequence, compose and the rest, in world units. */
  vfx: ReturnType<typeof createVfx>;
  renderer: ThreeRenderer;
  camera: T.Camera;
  /** Advance the clock by `dt` seconds (sounds, feel and signals fire here) and sync the meshes to the camera. */
  update(dt: number): void;
  /** Jump to time `t` without firing sounds or feel, and sync. For tools and previews. */
  seek(t: number): void;
  /** Sync the meshes to the current time and camera without advancing, for example after the camera moved. */
  sync(): void;
  dispose(): void;
}

type Vec3Mut = [number, number, number];
/** A View whose vectors can be rewritten in place, so a host can rebuild it every frame without allocating. */
export interface ViewBuffer { right: Vec3Mut; up: Vec3Mut; normal: Vec3Mut; groundX: Vec3Mut; groundY: Vec3Mut; groundN: Vec3Mut }

const unit = (out: Vec3Mut, x: number, y: number, z: number): void => {
  const len = Math.hypot(x, y, z) || 1;
  out[0] = x / len; out[1] = y / len; out[2] = z / len;
};

/**
 * The camera frame of a three.js camera: right and up from its world matrix, normal toward the viewer (three
 * cameras look down their local -Z). The ground is three's floor (x = +X, y = -Z, normal = +Y), or with
 * `ground` 'screen' the plane the camera looks at, flattened by `squash`.
 */
export function viewFromCamera(camera: T.Camera, out?: ViewBuffer, ground: 'floor' | 'screen' = 'floor', squash = 1): View {
  camera.updateWorldMatrix(true, false);
  const e = camera.matrixWorld.elements;
  const v: ViewBuffer = out
    ?? { right: [1, 0, 0], up: [0, 1, 0], normal: [0, 0, 1], groundX: [1, 0, 0], groundY: [0, 0, -1], groundN: [0, 1, 0] };
  unit(v.right, e[0], e[1], e[2]);
  unit(v.up, e[4], e[5], e[6]);
  unit(v.normal, e[8], e[9], e[10]);
  const set = (a: Vec3Mut, b: Vec3): void => {
    a[0] = b[0]; a[1] = b[1]; a[2] = b[2];
  };
  if (ground === 'screen') {
    set(v.groundX, v.right);
    v.groundY[0] = v.up[0] * squash; v.groundY[1] = v.up[1] * squash; v.groundY[2] = v.up[2] * squash;
    set(v.groundN, v.normal);
  } else {
    set(v.groundX, [1, 0, 0]);
    set(v.groundY, [0, 0, -1]);
    set(v.groundN, [0, 1, 0]);
  }
  return v;
}

export function mountThree(THREE: ThreeLib, options: ThreeHostOptions): ThreeHost {
  const { scene, camera, size, ground, renderOrder, depthTest, depthBias, maxLights, lightScale, toneMapped, ...vfxOptions } = options;
  const squash = options.groundSquash ?? 1;
  const vfx = createVfx({ unit: 1, ...vfxOptions, yDown: false, sceneImage: false });
  const renderer = createThreeRenderer(THREE, { renderOrder, depthTest, depthBias, maxLights, lightScale, toneMapped, lights: options.lights === true });
  scene.add(renderer.object);
  const view: ViewBuffer = { right: [1, 0, 0], up: [0, 1, 0], normal: [0, 0, 1], groundX: [1, 0, 0], groundY: [0, 0, -1], groundN: [0, 1, 0] };
  const host: ThreeHost = {
    vfx, renderer, camera,
    update(dt) {
      vfx.update(dt);
      host.sync();
    },
    seek(t) {
      vfx.setTime(t);
      host.sync();
    },
    sync() {
      viewFromCamera(host.camera, view, ground, squash);
      renderer.update(vfx.frame(view), host.camera, size?.());
    },
    dispose() {
      vfx.clear();
      renderer.dispose();
    },
  };
  return host;
}
