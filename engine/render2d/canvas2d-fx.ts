/** Context-only compatibility API. New StageCanvas2D games can use stage.vfx directly. */
import { BurstBatch, densityScale, oneShot } from '../effects/bursts.ts';
import { paintCanvasFrame } from '../effects/canvas.ts';
import { ring } from '../vfx/shapes/basic.ts';

export interface Canvas2DBurstOptions {
  readonly count?: number;
  readonly color?: string;
  readonly speedMin?: number;
  readonly speedMax?: number;
  readonly sizeMin?: number;
  readonly sizeMax?: number;
  readonly lifeSec?: number;
  readonly gravity?: number;
  readonly shape?: 'circle' | 'square' | 'spark';
  readonly seed?: number;
  readonly densityScale?: number;
}

export interface Canvas2DFxOptions {
  readonly maxParticles?: number;
  readonly maxPopups?: number;
  readonly maxRings?: number;
  readonly densityScale?: number;
}

export interface Canvas2DRingOptions {
  readonly color?: string;
  readonly startRadius?: number;
  readonly endRadius?: number;
  readonly lineWidth?: number;
  readonly lifeSec?: number;
}

export interface Canvas2DPopupOptions {
  readonly color?: string;
  readonly strokeColor?: string;
  readonly fontSize?: number;
  readonly riseSpeed?: number;
  readonly lifeSec?: number;
}

export interface Canvas2DFx {
  burst(x: number, y: number, opts?: Canvas2DBurstOptions): void;
  ring(x: number, y: number, opts?: Canvas2DRingOptions): void;
  popup(text: string, x: number, y: number, opts?: Canvas2DPopupOptions): void;
  step(dtSec: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  clear(): void;
  setDensityScale(scale: number): void;
  readonly densityScale: number;
  readonly activeParticles: number;
  readonly activeRings: number;
  readonly activePopups: number;
}

/** @deprecated Use StageCanvas2D.vfx for named effects, GPU rendering and automatic timing. */
export function createCanvas2DFx(opts?: Canvas2DFxOptions): Canvas2DFx;
export function createCanvas2DFx(
  maxParticles?: number,
  maxPopups?: number,
  maxRings?: number,
  opts?: { readonly densityScale?: number },
): Canvas2DFx;
export function createCanvas2DFx(
  maxParticlesOrOpts: number | Canvas2DFxOptions = 256,
  maxPopupsArg = 48,
  maxRingsArg = 32,
  optsArg?: { readonly densityScale?: number },
): Canvas2DFx {
  const opts = typeof maxParticlesOrOpts === 'number'
    ? { maxParticles: maxParticlesOrOpts, maxPopups: maxPopupsArg, maxRings: maxRingsArg, ...optsArg }
    : maxParticlesOrOpts;
  const particles = new BurstBatch(opts.maxParticles ?? 256);
  const rings = new BurstBatch(opts.maxRings ?? 32);
  const labels = new BurstBatch(opts.maxPopups ?? 48);
  let density = densityScale(opts.densityScale);

  return {
    burst(x, y, o = {}) {
      const count = Math.max(1, Math.round((o.count ?? 12) * densityScale(o.densityScale ?? density)));
      const life = Math.max(0.05, o.lifeSec ?? 0.45);
      particles.burst({ x, y, seed: o.seed, colors: { primary: o.color ?? '#fbbf24' } }, {
        sprite: o.shape === 'square' ? 'square' : o.shape === 'spark' ? 'streak' : 'disc',
        count, life: [life * 0.75, life * 1.25], speed: [o.speedMin ?? 60, o.speedMax ?? 190],
        gravity: o.gravity ?? 120, aspect: o.shape === 'spark' ? 2.5 : 1,
        size: [(o.sizeMin ?? 3) / 2, (o.sizeMax ?? 7) / 2], sizeOver: u => 1 - u * 0.55,
        color: 'primary', alphaOver: u => 1 - u,
      });
    },
    ring(x, y, o = {}) {
      const start = o.startRadius ?? 8, end = o.endRadius ?? 54;
      const radius = Math.max(1, start, end);
      rings.play(oneShot(Math.max(0.05, o.lifeSec ?? 0.32), fx => fx.shape(ring, {
        name: 'ring', color: 'primary', size: radius, alpha: u => 1 - u,
        p: {
          radius: u => (end + (start - end) * (1 - u) ** 2) / radius,
          width: u => Math.max(1, (o.lineWidth ?? 3) * (1 - u * 0.6)) / radius,
        },
      })), { x, y, colors: { primary: o.color ?? '#38bdf8' } });
    },
    popup(text, x, y, o = {}) {
      if (!text) return;
      const life = Math.max(0.1, o.lifeSec ?? 0.78);
      const size = Math.max(14, o.fontSize ?? 18);
      labels.play(oneShot(life, fx => fx.text({
        name: 'label', text, size, color: 'primary',
        pos: u => [0, (o.riseSpeed ?? 44) * life * u], alpha: u => Math.min(1, (1 - u) / 0.3),
      })), {
        x, y, font: { outline: 1.75 / size },
        colors: { primary: o.color ?? '#fef08a', ink: o.strokeColor ?? '#0f172a' },
      });
    },
    step(dt) { particles.step(dt); rings.step(dt); labels.step(dt); },
    render(ctx) {
      paintCanvasFrame(ctx, rings.player.frame());
      paintCanvasFrame(ctx, particles.player.frame(), particles.capacity);
      paintCanvasFrame(ctx, labels.player.frame());
    },
    clear() { particles.clear(); rings.clear(); labels.clear(); },
    setDensityScale(value) { density = densityScale(value); },
    get densityScale() { return density; },
    get activeParticles() { return particles.activeCount; },
    get activeRings() { return rings.player.frame().items.length; },
    get activePopups() { return labels.player.frame().items.length; },
  };
}
