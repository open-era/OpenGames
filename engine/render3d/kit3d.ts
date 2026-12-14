import * as THREE from 'three';
import type { RenderFrameContext } from '../core/types.ts';
import { BurstBatch } from '../effects/bursts.ts';
import { MARK_FLOATS } from '../vfx/core/glsl.ts';

export interface BurstParticles3D {
  readonly object: THREE.InstancedMesh;
  burst(x: number, y: number, z: number, colorHex?: number, count?: number, speed?: number): void;
  step(dt: number): void;
  clear(): void;
  dispose(): void;
}

export interface TrailRibbonOptions3D {
  readonly maxPoints?: number;
  readonly width?: number;
  readonly colorHex?: number;
  readonly coreHex?: number;
  readonly maxAgeSec?: number;
  readonly minSampleDist?: number;
  readonly maxJumpDist?: number;
  readonly hdrGain?: number;
}

export interface TrailRibbon3D {
  readonly object: THREE.Mesh;
  readonly activePoints: number;
  pushPoint(x: number, y: number, z: number, widthScale?: number): void;
  step(dt: number, cameraPos?: { readonly x: number; readonly y: number; readonly z: number }): void;
  setColor(colorHex: number, coreHex?: number): void;
  clear(): void;
  dispose(): void;
}

/** @deprecated Prefer stage.vfx. Keeps the InstancedMesh contract for existing cartridges. */
export function createBurstParticles3D(maxParticles = 512): BurstParticles3D & {
  beginFrame(frame: RenderFrameContext): void;
  endFrame(): void;
} {
  const batch = new BurstBatch(Math.max(16, maxParticles), false);
  const geo = new THREE.OctahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, batch.capacity);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.userData['isVfx'] = true;
  const transform = new THREE.Matrix4();
  const color = new THREE.Color();

  function sync(): void {
    const { marks, markCount } = batch.player.frame();
    mesh.count = Math.min(batch.capacity, markCount);
    for (let i = 0; i < mesh.count; i++) {
      const o = (markCount - mesh.count + i) * MARK_FLOATS;
      const size = Math.hypot(marks[o + 4]!, marks[o + 5]!);
      transform.makeScale(size, size, size).setPosition(marks[o]!, marks[o + 1]!, marks[o + 2]!);
      mesh.setMatrixAt(i, transform);
      color.setRGB(marks[o + 12]!, marks[o + 13]!, marks[o + 14]!, THREE.SRGBColorSpace);
      mesh.setColorAt(i, color.multiplyScalar(1.85 * marks[o + 15]!));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  return {
    object: mesh,
    burst(x, y, z, colorHex = 0xffaa33, count = 18, speed = 9) {
      batch.burst({ x, y, z, colors: { primary: colorHex } }, {
        sprite: 'diamond', count, life: [0.28, 0.64], size: 0.15, sizeOver: u => 1 - u,
        color: 'primary', speed: [speed * 0.35, speed * 1.2], gravity: 3.5, drag: 2.6,
        each(p) { p.z = (p.r[3] - 0.5) * 2 * Math.hypot(p.x, p.y); },
      });
      sync();
    },
    beginFrame(frame) { batch.beginFrame(frame); },
    endFrame() { batch.endFrame(); sync(); },
    step(dt) { batch.step(dt); sync(); },
    clear() { batch.clear(); mesh.count = 0; },
    dispose() {
      batch.clear();
      mesh.removeFromParent();
      mesh.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

/** @deprecated Prefer an OpenVFX trail and handle.moveTo(). This helper preserves manual mesh sampling. */
export function createTrailRibbon3D(opts?: TrailRibbonOptions3D): TrailRibbon3D {
  const maxPoints = Math.max(4, Math.min(256, Math.trunc(opts?.maxPoints ?? 28)));
  const halfWidth = Math.max(0.01, (opts?.width ?? 0.36) * 0.5);
  const maxAgeSec = Math.max(0.05, opts?.maxAgeSec ?? 0.42);
  const minSampleDist = Math.max(0.01, opts?.minSampleDist ?? 0.12);
  const maxJumpDist = Math.max(minSampleDist * 4, opts?.maxJumpDist ?? Math.max(2.4, minSampleDist * 18));
  const hdrGain = Math.max(0.25, opts?.hdrGain ?? 1.55);

  const trailColor = new THREE.Color(opts?.colorHex ?? 0x38bdf8);
  const coreColor = new THREE.Color(opts?.coreHex ?? 0xe0f2fe);
  const mixedColor = new THREE.Color();

  const STRIDE = 5; // x, y, z, age, widthScale
  const samples = new Float32Array(maxPoints * STRIDE);
  let count = 0;

  const positions = new Float32Array(maxPoints * 2 * 3);
  const colors = new Float32Array(maxPoints * 2 * 3);
  const indices = new Uint16Array((maxPoints - 1) * 6);
  for (let i = 0; i < maxPoints - 1; i++) {
    const v = i * 2;
    const idx = i * 6;
    indices[idx] = v;
    indices[idx + 1] = v + 1;
    indices[idx + 2] = v + 2;
    indices[idx + 3] = v + 1;
    indices[idx + 4] = v + 3;
    indices[idx + 5] = v + 2;
  }

  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  colAttr.setUsage(THREE.DynamicDrawUsage);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', posAttr);
  geo.setAttribute('color', colAttr);
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.setDrawRange(0, 0);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  mesh.userData['isVfx'] = true;

  return {
    object: mesh,
    get activePoints(): number {
      return count;
    },
    pushPoint(x: number, y: number, z: number, widthScale = 1): void {
      if (count > 0) {
        const jx = x - (samples[0] ?? 0);
        const jy = y - (samples[1] ?? 0);
        const jz = z - (samples[2] ?? 0);
        if (jx * jx + jy * jy + jz * jz > maxJumpDist * maxJumpDist) {
          count = 0;
          geo.setDrawRange(0, 0);
        }
      }
      if (count === 0) {
        samples[0] = x;
        samples[1] = y;
        samples[2] = z;
        samples[3] = 0;
        samples[4] = widthScale;
        count = 1;
        return;
      }
      if (count === 1) {
        const dx0 = x - (samples[0] ?? 0);
        const dy0 = y - (samples[1] ?? 0);
        const dz0 = z - (samples[2] ?? 0);
        if (dx0 * dx0 + dy0 * dy0 + dz0 * dz0 < 1e-6) return;
        samples.copyWithin(STRIDE, 0, STRIDE);
        samples[0] = x;
        samples[1] = y;
        samples[2] = z;
        samples[3] = 0;
        samples[4] = widthScale;
        count = 2;
        return;
      }

      const dx = x - (samples[STRIDE] ?? 0);
      const dy = y - (samples[STRIDE + 1] ?? 0);
      const dz = z - (samples[STRIDE + 2] ?? 0);
      if (dx * dx + dy * dy + dz * dz >= minSampleDist * minSampleDist) {
        const keep = Math.min(count, maxPoints - 1);
        samples.copyWithin(STRIDE, 0, keep * STRIDE);
        count = Math.min(maxPoints, count + 1);
      }
      samples[0] = x;
      samples[1] = y;
      samples[2] = z;
      samples[3] = 0;
      samples[4] = widthScale;
    },
    step(dt: number, cameraPos?: { readonly x: number; readonly y: number; readonly z: number }): void {
      if (count === 0) return;
      if (dt > 0) {
        for (let i = 0; i < count; i++) {
          const o = i * STRIDE;
          samples[o + 3] = (samples[o + 3] ?? 0) + dt;
        }
        while (count > 0 && (samples[(count - 1) * STRIDE + 3] ?? 0) >= maxAgeSec) {
          count--;
        }
      }
      if (count < 2) {
        geo.setDrawRange(0, 0);
        return;
      }

      for (let i = 0; i < count; i++) {
        const o = i * STRIDE;
        const px = samples[o] ?? 0;
        const py = samples[o + 1] ?? 0;
        const pz = samples[o + 2] ?? 0;
        const age = samples[o + 3] ?? 0;
        const wScale = samples[o + 4] ?? 1;

        const prevO = Math.max(0, i - 1) * STRIDE;
        const nextO = Math.min(count - 1, i + 1) * STRIDE;
        let tx = (samples[prevO] ?? 0) - (samples[nextO] ?? 0);
        let ty = (samples[prevO + 1] ?? 0) - (samples[nextO + 1] ?? 0);
        let tz = (samples[prevO + 2] ?? 0) - (samples[nextO + 2] ?? 0);
        const tLen = Math.hypot(tx, ty, tz) || 1;
        tx /= tLen;
        ty /= tLen;
        tz /= tLen;

        const vx = cameraPos ? cameraPos.x - px : 0;
        const vy = cameraPos ? cameraPos.y - py : 1;
        const vz = cameraPos ? cameraPos.z - pz : 0;

        let sx = ty * vz - tz * vy;
        let sy = tz * vx - tx * vz;
        let sz = tx * vy - ty * vx;
        let sLen = Math.hypot(sx, sy, sz);
        if (sLen < 1e-5) {
          sx = -tz;
          sy = 0;
          sz = tx;
          sLen = Math.hypot(sx, sy, sz) || 1;
        }
        sx /= sLen;
        sy /= sLen;
        sz /= sLen;

        const t = i / (count - 1);
        const ageFade = Math.max(0, Math.min(1, (1 - age / maxAgeSec) * 1.2));
        const taper = Math.pow(1 - t, 0.72) * ageFade;
        const hw = halfWidth * wScale * taper;

        const vo = i * 6;
        positions[vo] = px - sx * hw;
        positions[vo + 1] = py - sy * hw;
        positions[vo + 2] = pz - sz * hw;
        positions[vo + 3] = px + sx * hw;
        positions[vo + 4] = py + sy * hw;
        positions[vo + 5] = pz + sz * hw;

        mixedColor.copy(coreColor).lerp(trailColor, Math.min(1, t * 2.2));
        const lum = hdrGain * taper * taper;
        const cr = mixedColor.r * lum;
        const cg = mixedColor.g * lum;
        const cb = mixedColor.b * lum;
        colors[vo] = cr;
        colors[vo + 1] = cg;
        colors[vo + 2] = cb;
        colors[vo + 3] = cr;
        colors[vo + 4] = cg;
        colors[vo + 5] = cb;
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      geo.setDrawRange(0, (count - 1) * 6);
    },
    setColor(colorHex: number, coreHex?: number): void {
      trailColor.setHex(colorHex);
      if (coreHex !== undefined) coreColor.setHex(coreHex);
    },
    clear(): void {
      count = 0;
      geo.setDrawRange(0, 0);
    },
    dispose(): void {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}

export function warmupStage3D(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  try {
    renderer.compile(scene, camera);
  } catch {
    /* headless fallback */
  }
}

export function disposeObject3D(
  root: THREE.Object3D,
  opts?: { readonly includeShared?: boolean }
): void {
  const includeShared = Boolean(opts?.includeShared);
  root.removeFromParent();
  root.traverse((obj) => {
    if ('geometry' in obj && obj.geometry instanceof THREE.BufferGeometry) {
      if (includeShared || obj.geometry.userData?.['sharedAsset'] !== true) {
        obj.geometry.dispose();
      }
    }
    if ('material' in obj && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.Material) {
          for (const val of Object.values(m)) {
            if (
              val instanceof THREE.Texture &&
              val.userData?.['sharedProcedural'] !== true &&
              (includeShared || val.userData?.['sharedAsset'] !== true)
            ) {
              val.dispose();
            }
          }
          m.dispose();
        }
      }
    }
  });
}
