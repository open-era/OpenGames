/** Compatibility for manually stepped emitters. OpenVFX owns all particle motion and lifetimes. */
import type { RenderFrameContext } from '../core/types.ts';
import { createVfx } from '../vfx/core/player.ts';
import type { EffectDef, Handle, PlayOptions, SpritesSpec } from '../vfx/core/types.ts';
import { neon } from '../vfx/themes/neon.ts';

export function densityScale(value?: number): number {
  return value !== undefined && Number.isFinite(value) ? Math.max(0.15, Math.min(2, value)) : 1;
}

/** A transient definition passed directly to play(), in the caller's world units. */
export function oneShot(duration: number, build: EffectDef['build']): EffectDef {
  return {
    id: 'impact.burst', category: 'impact', title: 'Custom burst', timing: 'once',
    use: 'Draw a one-shot burst, ring or label in world coordinates.',
    find: { en: ['particle', 'burst', 'ring'], zh: ['粒子', '光环'] }, events: [],
    extent: 1, params: {}, duration, build,
  };
}

/** Bound live OpenVFX handles as well as the number of marks sent to a legacy renderer. */
export class BurstBatch {
  readonly capacity: number;
  readonly player;
  private readonly live: { handle: Handle; cost: number }[] = [];
  private reserved = 0;
  private lastTime?: number;
  private runId?: number;
  private explicitStep = false;
  private pendingStep = 0;

  constructor(capacity: number, yDown = true) {
    this.capacity = Math.max(1, capacity | 0);
    this.player = createVfx({ theme: neon, effects: [], yDown, unit: 1 });
  }

  play(effect: EffectDef, options: PlayOptions, cost = 1): void {
    // A full-capacity burst must not leave capacity more full bursts in the player.
    // Keep the oldest partial burst until all of its marks fall outside the draw limit.
    while (this.live.length && this.reserved + cost - this.live[0]!.cost >= this.capacity) {
      const oldest = this.live.shift()!;
      oldest.handle.kill();
      this.reserved -= oldest.cost;
    }
    this.live.push({ handle: this.player.play(effect, options), cost });
    this.reserved += cost;
  }

  burst(options: PlayOptions, spec: SpritesSpec): void {
    const life = typeof spec.life === 'number' ? spec.life : Math.max(...spec.life);
    const count = Math.min(this.capacity, Math.round(spec.count ?? 1));
    if (count <= 0) return;
    this.play(oneShot(life, fx => fx.sprites({ ...spec, count, name: 'burst' })), options, count);
  }

  get activeCount(): number {
    return Math.min(this.capacity, this.player.frame().markCount);
  }

  beginFrame(frame: RenderFrameContext): void {
    if (this.lastTime !== undefined && (frame.time < this.lastTime || this.runId !== frame.runId)) this.clear();
    this.pendingStep = frame.time - (this.lastTime ?? frame.time);
    this.runId = frame.runId;
    this.lastTime = frame.time;
    this.explicitStep = false;
    this.player.setOptions({ reducedMotion: frame.reducedMotion });
  }

  endFrame(): void {
    if (!this.explicitStep) this.step(this.pendingStep);
  }

  step(dt: number): void {
    this.explicitStep = true;
    if (dt <= 0 || !Number.isFinite(dt)) return;
    this.player.update(dt);
    if (this.live.length === this.player.active) return;
    let keep = 0;
    for (const item of this.live) {
      if (item.handle.alive) this.live[keep++] = item;
      else this.reserved -= item.cost;
    }
    this.live.length = keep;
  }

  clear(): void {
    this.player.clear();
    this.live.length = 0;
    this.reserved = 0;
    this.lastTime = undefined;
    this.pendingStep = 0;
  }
}
