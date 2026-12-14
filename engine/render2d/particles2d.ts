import type { RenderFrameContext } from '../core/types.ts';
import { BurstBatch, densityScale } from '../effects/bursts.ts';
import { MARK_FLOATS } from '../vfx/core/glsl.ts';
import { MARK_SHAPES } from '../vfx/core/types.ts';
import type { Stage2D } from './renderer2d.ts';

export type ParticleBurstKind = 'sparks' | 'explosion' | 'pickup' | 'thruster' | 'dust' | 'ring';

export interface ParticleBurstOptions {
  readonly count?: number;
  readonly color?: number;
  readonly speed?: number;
  readonly size?: number;
  readonly spread?: number;
  readonly angle?: number;
  readonly densityScale?: number;
}

export interface ParticleSystem2DOptions {
  readonly densityScale?: number;
}

const defaults = {
  sparks:    { count: 14, color: 0xffcc44, speed: 260, size: 3,   life: 0.48, sprite: 'streak' },
  explosion: { count: 26, color: 0xff5424, speed: 240, size: 7.5, life: 0.62, sprite: 'streak' },
  pickup:    { count: 12, color: 0xffd166, speed: 135, size: 5.5, life: 0.65, sprite: 'diamond' },
  thruster:  { count: 4,  color: 0x38f8ff, speed: 175, size: 4.5, life: 0.28, sprite: 'glow' },
  dust:      { count: 8,  color: 0x94a3b8, speed: 75,  size: 5,   life: 0.52, sprite: 'smoke' },
  ring:      { count: 1,  color: 0x00f0ff, speed: 0,   size: 54,  life: 0.36, sprite: 'ring' },
} as const;

/** @deprecated Play named OpenVFX effects with stage.vfx for new games. */
export class ParticleSystem2D {
  readonly capacity: number;
  private readonly batch: BurstBatch;
  private scale: number;
  private drawn = false;
  private stepped = false;

  constructor(capacity = 2048, opts?: ParticleSystem2DOptions) {
    this.capacity = Math.max(64, capacity | 0);
    this.batch = new BurstBatch(this.capacity);
    this.scale = densityScale(opts?.densityScale);
  }

  getDensityScale(): number { return this.scale; }
  setDensityScale(scale: number): void { this.scale = densityScale(scale); }
  get activeCount(): number { return this.batch.activeCount; }
  clear(): void { this.batch.clear(); }

  /** @internal */
  beginFrame(frame?: RenderFrameContext): void {
    this.stepped = this.drawn = false;
    if (frame) this.batch.beginFrame(frame);
  }
  /** @internal */
  endFrame(): void { this.batch.endFrame(); }
  /** @internal */
  wasDrawn(): boolean { return this.drawn; }
  /** @internal */
  wasStepped(): boolean { return this.stepped; }

  burst(kind: ParticleBurstKind, x: number, y: number, opts: ParticleBurstOptions = {}): void {
    const d = defaults[kind];
    const n = opts.count ?? d.count;
    if (n <= 0) return;
    const count = Math.max(1, Math.round(n * densityScale(opts.densityScale ?? this.scale)));
    const color = opts.color ?? d.color;
    const speed = opts.speed ?? d.speed;
    const size = opts.size ?? d.size;
    const ring = kind === 'ring';
    const dust = kind === 'dust';
    const rotation = opts.angle ?? (kind === 'thruster' ? Math.PI : dust ? -Math.PI / 2 : 0);
    this.batch.burst({ x, y, colors: { primary: color } }, {
      sprite: d.sprite, count, life: ring ? d.life : [d.life * 0.52, d.life],
      dir: -rotation, spread: opts.spread ?? (kind === 'thruster' ? 0.46 : dust ? Math.PI : Math.PI * 2),
      speed: [speed * 0.45, speed * 1.2], drag: 3.6,
      gravity: kind === 'pickup' ? -75 : dust ? -18 : ring || kind === 'thruster' ? 0 : 120,
      size: ring ? size : [size * 0.75, size * 1.25],
      sizeOver: ring ? u => 1 - 0.82 * (1 - u) ** 3 : dust ? u => 1 + u * 0.45 : u => 1 - u * 0.9,
      alphaOver: u => 1 - u, aspect: d.sprite === 'streak' ? 2.8 : 1,
      spin: kind === 'pickup' ? [-7, 7] : 0, glow: dust ? 0 : 1, color: 'primary',
    });
  }

  step(dt: number): void {
    this.stepped = true;
    this.batch.step(dt);
  }

  draw(stage: Stage2D): void {
    this.drawn = true;
    const { marks, markCount } = this.batch.player.frame();
    for (let i = Math.max(0, markCount - this.capacity); i < markCount; i++) {
      const o = i * MARK_FLOATS;
      const x = marks[o]!, y = marks[o + 1]!;
      const size = Math.hypot(marks[o + 8]!, marks[o + 9]!);
      const rot = Math.atan2(marks[o + 5]!, marks[o + 4]!);
      const color = (Math.round(marks[o + 12]! * 255) << 16) |
        (Math.round(marks[o + 13]! * 255) << 8) | Math.round(marks[o + 14]! * 255);
      const glow = marks[o + 16]!;
      const opts = { mat: glow ? 'emissive' : 'flat', glow, alpha: marks[o + 15]! } as const;
      switch (MARK_SHAPES[marks[o + 3]!]) {
        case 'streak': stage.drawCapsule(x, y, size * 5.6, size, rot, color, opts); break;
        case 'ring': stage.drawRing(x, y, size, 2.5, color, opts); break;
        case 'diamond': stage.drawPoly(x, y, size, 4, rot, color, opts); break;
        default: stage.drawCircle(x, y, size, color, opts);
      }
    }
  }
}
