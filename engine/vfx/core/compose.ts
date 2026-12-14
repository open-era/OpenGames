// Chains and groups of effects under one shared style. `sequence` plays one effect after another (a charge, then the
// blast, then the burning it leaves); `compose` plays several at once. Both are built on play and cue alone, so they
// work with a player from createVfx and with any host's.
import { restyled, sharedChain } from './resolve.ts';
import type { Combo, EffectDef, Handle, PlayOptions, Step, Styling } from './types.ts';

/** Anything that plays effects: a player from createVfx, or a host's. */
export interface Plays {
  play(effect: string | EffectDef, options?: PlayOptions): Handle;
  cue(event: string, options?: PlayOptions): Handle;
}

/** What a step takes from the shared options unless it gives its own: where it is, what it follows, what it draws from. */
const PLACING = ['x', 'y', 'z', 'rotation', 'direction', 'target', 'element', 'seed', 'text', 'follow'] as const;
const DEAD: Handle = { id: 0, alive: false, stop() {}, kill() {}, moveTo() {}, aim() {}, set() {}, style() {} };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** One handle for every effect of a chain or a group: what it is told goes to those playing and to those still to come. */
class Group implements Handle {
  private readonly members: Handle[] = [];
  /** Steps of a sequence that have not started yet. */
  waiting = 0;
  /** stop() or kill() was called: nothing more starts. */
  off = false;
  private changes: Styling | null = null;
  private place: [number, number, number] | null = null;
  private aimed: [number, number, number] | null = null;
  private readonly inputs = new Map<string, number>();

  /** The id of its first effect, 0 before any has started. */
  get id(): number { return this.members[0]?.id ?? 0; }
  get alive(): boolean { return (!this.off && this.waiting > 0) || this.members.some((m) => m.alive); }

  stop(): void {
    this.off = true;
    for (const m of this.members) m.stop();
  }

  kill(): void {
    this.off = true;
    for (const m of this.members) m.kill();
  }

  moveTo(x: number, y: number, z = 0): void {
    if (!num(x) || !num(y)) return;
    this.place = [x, y, num(z) ? z : 0];
    for (const m of this.members) m.moveTo(x, y, z);
  }

  aim(x: number, y: number, z = 0): void {
    if (!num(x) || !num(y)) return;
    this.aimed = [x, y, num(z) ? z : 0];
    for (const m of this.members) m.aim(x, y, z);
  }

  set(name: string, value: number): void {
    if (!num(value)) return;
    this.inputs.set(name, value);
    for (const m of this.members) m.set(name, value);
  }

  style(changes: Styling): void {
    if (typeof changes !== 'object' || changes === null) return;
    this.changes = restyled(this.changes ?? {}, changes);
    for (const m of this.members) m.style(changes);
  }

  /**
   * Play one step: the shared options under its own, with whatever the group was told since it began. `lead`: seconds
   * to wait before it starts, added to its own delay (null leaves its delay as the styles give it).
   */
  start(vfx: Plays, step: Step, shared: Styling & PlayOptions, lead: number | null, on: { end(): void; signal?(name: string): void }): Handle {
    const { effect, event, after: _after, ...own } = step;
    let o: PlayOptions = { ...own, shared };
    for (const key of PLACING) {
      if (o[key] === undefined && shared[key] !== undefined) (o as Record<string, unknown>)[key] = shared[key];
    }
    if (lead !== null) o.delay = lead + (num(own.delay) ? own.delay : 0);
    if (this.changes) o = restyled(o, this.changes);
    if (this.place) { o.x = this.place[0]; o.y = this.place[1]; o.z = this.place[2]; }
    if (this.aimed) o.target = this.aimed;
    o.onEnd = () => {
      try {
        own.onEnd?.();
      } finally {
        on.end();
      }
    };
    o.onSignal = (name) => {
      try {
        own.onSignal?.(name);
        shared.onSignal?.(name);
      } finally {
        on.signal?.(name);
      }
    };
    const h = effect !== undefined ? vfx.play(effect, o) : typeof event === 'string' ? vfx.cue(event, o) : DEAD;
    if (h.alive) {
      this.members.push(h);
      for (const [name, value] of this.inputs) h.set(name, value);
    }
    return h;
  }
}

/**
 * Play several effects at once as one: each step is an effect (or a game event) with its own options, laid over
 * `shared`, which every step takes its style and its place from. The handle that comes back restyles, moves, stops
 * and kills them all. `shared.onEnd` is called when the last of them has finished by itself.
 */
export function compose(vfx: Plays, steps: readonly Step[], shared: Styling & PlayOptions = {}): Handle {
  const group = new Group();
  let left = 0;
  const end = (): void => {
    left -= 1;
    if (left === 0) shared.onEnd?.();
  };
  // Counted before any is played, so one that ends inside its own play() cannot end the group early.
  const handles = steps.map((step) => {
    left += 1;
    return group.start(vfx, step, shared, null, { end });
  });
  // A step that could not be played (an unknown effect has already warned) is not waited for.
  for (const h of handles) if (!h.alive) left -= 1;
  return group;
}

/**
 * Play effects one after another as one chain: charge, then blast, then the burning it leaves. Each step is an
 * effect (or a game event) with its own options, laid over `shared`. A step starts when the one before it has
 * finished, or when `after` says: a signal that one sends, or a number of seconds after that one started. A looping
 * step needs a `hold`, or the chain waits for it until the handle is stopped. The handle that comes back restyles and
 * moves the step playing and those to come; stop() and kill() also call off the steps that have not started.
 * `shared.onEnd` is called when the last step in the list has finished by itself (with a timed `after`, an earlier
 * step may still be playing then).
 */
export function sequence(vfx: Plays, steps: readonly Step[], shared: Styling & PlayOptions = {}): Handle {
  const group = new Group();
  group.waiting = steps.length;
  const run = (i: number, lead: number): void => {
    const step = steps[i];
    if (!step || group.off) {
      group.waiting = 0;
      return;
    }
    group.waiting = steps.length - i - 1;
    const next = steps[i + 1];
    const wait = next ? (next.after ?? 'end') : 'end';
    let gone = false;
    const go = (): void => {
      if (gone) return;
      gone = true;
      if (next) run(i + 1, 0);
      else shared.onEnd?.();
    };
    const timed = next !== undefined && num(wait);
    const h = group.start(vfx, step, shared, lead, {
      // A step that ends before the signal the next one waits for still hands on, so a chain is never left hanging.
      end: go,
      signal: typeof wait === 'string' && wait !== 'end' ? (name) => { if (name === wait) go(); } : undefined,
    });
    if (timed) {
      // Counted from when this step starts, which is after its own delay.
      gone = true;
      run(i + 1, lead + (num(step.delay) ? step.delay : 0) + Math.max(0, wait as number));
    } else if (!h.alive && next) go();
  };
  run(0, num(shared.delay) ? shared.delay : 0);
  return group;
}

/** Marks a shared style as that of a combo, by name, so a combo can tell it is being played inside itself. */
const COMBO = Symbol('combo');
type Named = Styling & { [COMBO]?: string };

/** The chains, groups and combos one player has started, so its clear() can end those still waiting for a step. */
export class Groups {
  private live: Handle[] = [];

  keep(h: Handle): Handle {
    if (this.live.length >= 64) this.live = this.live.filter((g) => g.alive);
    this.live.push(h);
    return h;
  }

  end(): void {
    for (const g of this.live.splice(0)) g.kill();
  }

  /**
   * Play a combo as one (VfxOptions.combos): its steps together or in turn, under its style, then the game's style
   * for its name, the event binding's, a group's shared style and the play's own options, each laid over the one
   * before as the styles of a single effect are (numbers multiply). Null, with a warning, when the combo is inside itself.
   */
  play(vfx: Plays, name: string, combo: Combo, game: Styling | undefined, o: PlayOptions, bound: (Styling & { hold?: number }) | undefined, warn: (message: string) => void): Handle | null {
    const { hold: _hold, ...binding } = bound ?? {};
    const { shared: outer, ...own } = o;
    // The styles this play sits under carry the names of the combos it is inside: one that is inside itself, at once
    // or as a later step of its own chain, would never end.
    const over: Named[] = sharedChain(outer);
    if (over.some((s) => s[COMBO] === name)) {
      warn(`OpenVFX: combo "${name}" plays itself. Not played.`);
      return null;
    }
    let shared: Named & PlayOptions = {};
    for (const s of [combo.style, game, binding, ...over, own]) {
      if (typeof s === 'object' && s !== null) shared = { ...s, shared };
    }
    shared[COMBO] = name;
    return this.keep((combo.chain === true ? sequence : compose)(vfx, Array.isArray(combo.steps) ? combo.steps : [], shared));
  }
}
