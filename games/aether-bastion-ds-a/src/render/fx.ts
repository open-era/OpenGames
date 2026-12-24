import type { RenderFrameContext } from '@engine';
import { lerpColorHex, type Palette2D, type Stage2D } from '@engine/2d';
import { COLORS } from '../content/waves.ts';
import type { BastionEvent, BastionWorld, Bolt, LightningFx, Zone } from '../sim/types.ts';

/**
 * Hand-built VFX field for Aether Bastion (NO OpenVFX).
 * Implements all 8 required visual categories from Stage2D SDF primitives,
 * overlay text popups, and overlay-canvas screen overlays:
 *  1. Arcane projectile bolt + muzzle flash
 *  2. Melee blade slash arc
 *  3. Light / heavy / critical hit sparks + floating score/damage popups
 *  4. Enemy death explosion blast + shockwave
 *  5. Dash speed trail / afterimage
 *  6. Enemy attack warning telegraph ring (>= 0.55s countdown)
 *  7. Crystal shard / coin pickup burst + heal aura
 *  8. Overdrive lightning strike + shield bubble pulse
 */

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; total: number; size: number; color: number;
  drag: number; kind: 0 | 1 | 2; // 0 spark streak, 1 ember dot, 2 smoke puff
  glow: number;
  active: boolean;
}

interface Ring {
  x: number; y: number; r0: number; r1: number;
  life: number; total: number; thickness: number; color: number; glow: number;
  active: boolean;
}

interface Beacon {
  x: number; y: number; life: number; total: number; color: number;
  radius: number; kind: 'muzzle' | 'heal' | 'flash';
  active: boolean;
}

const MAX_PARTICLES = 360;
const MAX_RINGS = 48;
const MAX_BEACONS = 24;

// Deterministic hash for lightning jagged paths (visual only; not sim state).
function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function writeHex(c: number): string {
  return `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;
}

export class BastionFx {
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private beacons: Beacon[] = [];
  private pCursor = 0;
  private rCursor = 0;
  private bCursor = 0;
  private flashText = '';
  private flashSub = '';
  private flashLife = 0;
  private flashTotal = 1;
  private screenWarn = 0;
  private healAura = 0;
  private comboPop = 0;
  private comboPopN = 0;
  private lastCombo = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      this.particles.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, total: 1, size: 2, color: 0xffffff, drag: 2, kind: 1, glow: 0.5, active: false });
    }
    for (let i = 0; i < MAX_RINGS; i += 1) {
      this.rings.push({ x: 0, y: 0, r0: 4, r1: 30, life: 0, total: 0.4, thickness: 3, color: 0xffffff, glow: 0.6, active: false });
    }
    for (let i = 0; i < MAX_BEACONS; i += 1) {
      this.beacons.push({ x: 0, y: 0, life: 0, total: 0.2, color: 0xffffff, radius: 20, kind: 'flash', active: false });
    }
  }

  reset(): void {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const b of this.beacons) b.active = false;
    this.flashLife = 0;
    this.screenWarn = 0;
    this.healAura = 0;
    this.comboPop = 0;
    this.lastCombo = 0;
  }

  private spawnP(x: number, y: number, vx: number, vy: number, life: number, size: number, color: number, kind: 0 | 1 | 2, drag = 2.4, glow = 0.55): void {
    const p = this.particles[this.pCursor % MAX_PARTICLES];
    this.pCursor += 1;
    if (!p) return;
    p.active = true;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.total = life; p.size = size; p.color = color; p.kind = kind; p.drag = drag; p.glow = glow;
  }

  private spawnRing(x: number, y: number, r0: number, r1: number, life: number, thickness: number, color: number, glow = 0.6): void {
    const r = this.rings[this.rCursor % MAX_RINGS];
    this.rCursor += 1;
    if (!r) return;
    r.active = true;
    r.x = x; r.y = y; r.r0 = r0; r.r1 = r1; r.life = life; r.total = life; r.thickness = thickness; r.color = color; r.glow = glow;
  }

  private spawnBeacon(x: number, y: number, life: number, radius: number, color: number, kind: Beacon['kind']): void {
    const b = this.beacons[this.bCursor % MAX_BEACONS];
    this.bCursor += 1;
    if (!b) return;
    b.active = true;
    b.x = x; b.y = y; b.life = life; b.total = life; b.radius = radius; b.color = color; b.kind = kind;
  }

  private burst(x: number, y: number, count: number, speedMin: number, speedMax: number, life: number, size: number, color: number, kind: 0 | 1 | 2, seed: number, spreadAng = 0, spreadArc = Math.PI * 2): void {
    for (let i = 0; i < count; i += 1) {
      const a = spreadAng + (hash01(seed + i * 3.71) - 0.5) * spreadArc;
      const sp = speedMin + hash01(seed + i * 7.13 + 5) * (speedMax - speedMin);
      const lf = life * (0.65 + hash01(seed + i * 1.91) * 0.5);
      this.spawnP(x, y, Math.cos(a) * sp, Math.sin(a) * sp, lf, size * (0.7 + hash01(seed + i) * 0.7), color, kind, 2.8, 0.6);
    }
  }

  private showFlash(title: string, sub: string, life: number): void {
    this.flashText = title;
    this.flashSub = sub;
    this.flashLife = life;
    this.flashTotal = life;
  }

  /** Processes sim events into particles, rings, popups, and juice (deterministic by event content + time). */
  onEvents(events: readonly BastionEvent[], world: BastionWorld, frame: RenderFrameContext, pal: Palette2D): void {
    const juice = frame.juice;
    for (let idx = 0; idx < events.length; idx += 1) {
      const ev = events[idx];
      if (!ev) continue;
      const seed = world.frameId * 13 + idx * 11;
      switch (ev.kind) {
        case 'bolt': {
          // 1. Arcane projectile bolt + muzzle flash
          const col = ev.overdrive ? 0xfff2b0 : pal.playerGlow;
          this.spawnBeacon(ev.x + Math.cos(ev.angle) * 18, ev.y + Math.sin(ev.angle) * 18, 0.11, ev.overdrive ? 24 : 17, col, 'muzzle');
          this.burst(ev.x + Math.cos(ev.angle) * 18, ev.y + Math.sin(ev.angle) * 18, ev.overdrive ? 6 : 4, 60, 190, 0.18, 2.4, col, 0, seed, ev.angle, 0.9);
          this.burst(ev.x + Math.cos(ev.angle) * 18, ev.y + Math.sin(ev.angle) * 18, 2, 30, 80, 0.22, 3.0, pal.pickupCyan, 1, seed + 9, ev.angle, 1.2);
          break;
        }
        case 'slash': {
          // 2. Melee blade slash arc
          this.spawnRing(ev.x, ev.y, 16, 58, 0.26, 3.2, 0xdffbff, 0.85);
          this.burst(ev.x + Math.cos(ev.angle) * 34, ev.y + Math.sin(ev.angle) * 34, 8, 90, 260, 0.26, 2.2, 0xffffff, 0, seed, ev.angle, 2.0);
          this.spawnBeacon(ev.x + Math.cos(ev.angle) * 30, ev.y + Math.sin(ev.angle) * 30, 0.12, 34, 0xbff6ff, 'flash');
          juice.shake(0.08);
          break;
        }
        case 'hit': {
          // 3. Light / heavy / critical hit sparks + floating popups
          const col = ev.weight === 'crit' ? 0xfff0a8 : ev.weight === 'heavy' ? 0xffffff : pal.playerGlow;
          const cnt = ev.weight === 'crit' ? 14 : ev.weight === 'heavy' ? 10 : 6;
          const spd = ev.weight === 'crit' ? 300 : ev.weight === 'heavy' ? 230 : 160;
          this.burst(ev.x, ev.y, cnt, 70, spd, ev.weight === 'crit' ? 0.36 : 0.26, ev.weight === 'light' ? 2.2 : 2.9, col, 0, seed);
          if (ev.weight !== 'light') this.spawnRing(ev.x, ev.y, 6, ev.weight === 'crit' ? 30 : 22, 0.2, 2.4, col, 0.75);
          if (ev.weight === 'crit') this.spawnBeacon(ev.x, ev.y, 0.14, 26, 0xfff2b0, 'flash');
          const label = ev.weight === 'crit' ? `CRIT ${ev.amount}` : `${ev.amount}`;
          const textCol = ev.weight === 'crit' ? '#fff0a8' : ev.weight === 'heavy' ? '#e6fbff' : '#bdf3ff';
          stageTextPush(frame, ev.x, ev.y - 16, label, textCol, ev.weight === 'crit' ? 20 : ev.weight === 'heavy' ? 16 : 14);
          juice.flash(`enemy`, col, ev.weight === 'crit' ? 140 : 90);
          if (ev.weight === 'crit') { juice.hitstop(34); juice.shake(0.14); }
          else if (ev.weight === 'heavy') { juice.hitstop(20); juice.shake(0.09); }
          else juice.shake(0.03);
          break;
        }
        case 'shieldHit': {
          this.burst(ev.x, ev.y, 5, 60, 180, 0.22, 2.2, pal.enemyGlow, 0, seed);
          this.spawnRing(ev.x, ev.y, 4, 18, 0.18, 1.8, pal.enemyGlow, 0.55);
          break;
        }
        case 'shieldBreak': {
          this.burst(ev.x, ev.y, 14, 90, 290, 0.42, 3.0, COLORS.hazardAmber, 0, seed);
          this.spawnRing(ev.x, ev.y, 8, 48, 0.36, 3.6, COLORS.hazard, 0.7);
          this.spawnBeacon(ev.x, ev.y, 0.2, 42, COLORS.hazardAmber, 'flash');
          stageTextPush(frame, ev.x, ev.y - 28, 'AEGIS BROKEN', '#ffd166', 17);
          juice.hitstop(40);
          juice.shake(0.22);
          break;
        }
        case 'kill': {
          // 4. Enemy death explosion blast + shockwave
          const big = ev.boss;
          const col = ev.enemy === 'sentinel' ? pal.enemyGlow : ev.enemy === 'brute' ? COLORS.hazardAmber : ev.enemy === 'warden' || ev.enemy === 'warden-prime' ? COLORS.violet : pal.enemy;
          const n = big ? 44 : 16;
          this.burst(ev.x, ev.y, n, 80, big ? 420 : 260, big ? 0.66 : 0.44, big ? 4.2 : 3.0, col, 1, seed);
          this.burst(ev.x, ev.y, big ? 18 : 7, 50, big ? 240 : 160, big ? 0.7 : 0.5, big ? 5.0 : 3.6, 0xfff2d8, 0, seed + 3);
          this.burst(ev.x, ev.y, big ? 10 : 4, 20, 90, big ? 0.9 : 0.6, big ? 10 : 6, 0x3a2f5c, 2, seed + 7);
          this.spawnRing(ev.x, ev.y, 10, big ? 132 : 58, big ? 0.56 : 0.4, big ? 5.2 : 3.4, 0xfff2d0, 0.85);
          this.spawnRing(ev.x, ev.y, 6, big ? 96 : 40, big ? 0.44 : 0.3, big ? 3.6 : 2.6, col, 0.7);
          this.spawnBeacon(ev.x, ev.y, big ? 0.34 : 0.2, big ? 76 : 38, 0xfff4dc, 'flash');
          stageTextPush(frame, ev.x, ev.y - 30, big ? `+${Math.round(520 * (1 + world.combo * 0.15))}` : `+${Math.round(25 * (1 + world.combo * 0.15))}`, '#ffe08a', big ? 24 : 15);
          juice.shake(big ? 0.55 : 0.18);
          juice.hitstop(big ? 110 : 26);
          if (big) {
            juice.flash('player', 0xffffff, 120);
            juice.screenFlash(0x8b5cf6, 0.16, 260);
            this.showFlash(ev.enemy === 'warden-prime' ? 'STORM WARDEN PRIME FELLED' : 'STORM WARDEN FELLED', 'THE SANCTUARY HOLDS', 1.8);
          }
          break;
        }
        case 'pickupShard': {
          // 7. Crystal shard pickup burst
          this.burst(ev.x, ev.y, 6, 40, 150, 0.32, 2.2, pal.pickupCyan, 0, seed);
          this.spawnRing(ev.x, ev.y, 3, 20, 0.22, 1.8, pal.pickupCyan, 0.55);
          stageTextPush(frame, ev.x, ev.y - 12, `+${ev.amount}`, '#7df6ff', 13);
          juice.squash('player', 1.1, 0.92, 90);
          break;
        }
        case 'pickupHeart': {
          // 7. Heal aura
          this.healAura = Math.max(this.healAura, 0.75);
          this.burst(ev.x, ev.y, 10, 30, 120, 0.55, 2.6, COLORS.emeraldSoft, 1, seed);
          this.spawnRing(ev.x, ev.y, 8, 46, 0.5, 2.8, COLORS.emerald, 0.7);
          this.spawnBeacon(ev.x, ev.y, 0.35, 40, COLORS.emeraldSoft, 'heal');
          stageTextPush(frame, ev.x, ev.y - 20, '+HEAL', '#9af5b6', 15);
          break;
        }
        case 'dash': {
          // 5. Dash speed trail burst
          this.burst(ev.x, ev.y, 12, 60, 240, 0.3, 2.6, pal.playerGlow, 0, seed, ev.angle + Math.PI, 1.0);
          this.spawnRing(ev.x, ev.y, 8, 30, 0.24, 2.2, pal.playerGlow, 0.55);
          juice.shake(0.05);
          break;
        }
        case 'telegraph': {
          // 6. Telegraph cue pulse (the countdown ring itself is drawn from world.zones)
          this.spawnRing(ev.x, ev.y, ev.radius * 1.12, ev.radius * 0.6, 0.26, 2.0, 0xffd166, 0.45);
          break;
        }
        case 'strike': {
          // Strike impact: shock ring + dust/embers
          const col = ev.zone === 'lightning' ? COLORS.electric : ev.zone === 'mortar' ? COLORS.hazardAmber : ev.zone === 'pulse' ? COLORS.violet : COLORS.hazard;
          this.burst(ev.x, ev.y, 14, 80, 320, 0.4, 3.0, col, 0, seed);
          this.burst(ev.x, ev.y, 5, 25, 90, 0.55, 7, 0x30264a, 2, seed + 5);
          this.spawnRing(ev.x, ev.y, 8, ev.radius * 1.05, 0.36, 3.8, 0xfff0d0, 0.8);
          this.spawnBeacon(ev.x, ev.y, 0.18, ev.radius * 0.8, 0xfff4dc, 'flash');
          juice.shake(ev.zone === 'pulse' ? 0.3 : 0.22);
          break;
        }
        case 'overdrive': {
          // 8. Overdrive shield bubble pulse
          this.burst(ev.x, ev.y, 26, 100, 360, 0.52, 3.2, 0xfff2b0, 0, seed);
          this.burst(ev.x, ev.y, 12, 40, 180, 0.6, 2.6, COLORS.electric, 1, seed + 2);
          this.spawnRing(ev.x, ev.y, 12, 136, 0.52, 5.5, 0xfff6c8, 0.9);
          this.spawnRing(ev.x, ev.y, 8, 96, 0.42, 3.0, COLORS.electric, 0.8);
          this.spawnBeacon(ev.x, ev.y, 0.3, 92, 0xfff6d8, 'flash');
          this.showFlash('OVERDRIVE', 'STORM SURGE', 1.0);
          juice.screenFlash(0x9fe8ff, 0.14, 220);
          juice.shake(0.5);
          juice.hitstop(70);
          break;
        }
        case 'pulse': {
          this.spawnRing(ev.x, ev.y, 10, ev.radius, 0.34, 3.2, 0xbff6ff, 0.7);
          break;
        }
        case 'lightning': {
          // 8. Overdrive lightning strike arcs + impact sparks
          this.burst(ev.x, ev.y, 10, 70, 280, 0.3, 2.6, 0xcfe4ff, 0, seed);
          this.spawnRing(ev.x, ev.y, 4, 28, 0.2, 2.2, COLORS.electric, 0.8);
          this.spawnBeacon(ev.x, ev.y, 0.1, 24, 0xdbe9ff, 'flash');
          break;
        }
        case 'hurt': {
          this.burst(ev.x, ev.y, 12, 80, 240, 0.32, 2.8, COLORS.danger, 0, seed);
          this.spawnRing(ev.x, ev.y, 8, 40, 0.26, 3.0, COLORS.danger, 0.75);
          juice.shake(0.36);
          juice.screenFlash(0xff4d6d, 0.14, 200);
          juice.flash('player', 0xff8a9a, 150);
          this.screenWarn = 0.35;
          break;
        }
        case 'shieldAbsorb': {
          this.burst(ev.x, ev.y, 8, 60, 200, 0.26, 2.2, 0xfff2b0, 0, seed);
          this.spawnRing(ev.x, ev.y, 10, 34, 0.22, 2.2, 0xfff2b0, 0.7);
          break;
        }
        case 'coreHit': {
          this.burst(ev.x, ev.y, 12, 60, 220, 0.36, 2.8, 0xff6a8a, 0, seed);
          this.spawnRing(ev.x, ev.y, 14, 50, 0.32, 3.2, 0xff6a8a, 0.75);
          juice.shake(0.24);
          break;
        }
        case 'spawn': {
          this.spawnRing(ev.x, ev.y, 4, 26, 0.42, 2.0, pal.enemyGlow, 0.55);
          this.burst(ev.x, ev.y, 5, 15, 70, 0.36, 2.4, pal.enemyGlow, 1, seed);
          break;
        }
        case 'wave': {
          this.showFlash(world.waveTitle || `WAVE ${ev.wave}`, world.waveSubtitle || '', 2.4);
          break;
        }
        case 'victory': {
          this.showFlash('BASTION SECURED', 'SANCTUARY CORE ONLINE', 3.0);
          juice.screenFlash(0x7df6ff, 0.2, 500);
          juice.shake(0.5);
          break;
        }
        case 'gameover': {
          juice.screenFlash(0xff4d6d, 0.22, 500);
          juice.shake(0.6);
          break;
        }
        default:
          break;
      }
    }
    if (world.combo > this.lastCombo && world.combo >= 2 && world.combo % 5 === 0) {
      this.comboPop = 0.6;
      this.comboPopN = world.combo;
      stageTextPush(frame, world.px, world.py - 34, `COMBO x${world.combo}`, '#ffd166', 18);
    }
    this.lastCombo = world.combo;
  }

  update(dt: number, world: BastionWorld): void {
    const step = Math.min(0.05, Math.max(0, dt));
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= step;
      if (p.life <= 0) { p.active = false; continue; }
      const damp = Math.exp(-p.drag * step);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * step;
      p.y += p.vy * step;
      if (p.kind === 2) { p.size += 14 * step; p.vy -= 12 * step; }
    }
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= step;
      if (r.life <= 0) r.active = false;
    }
    for (const b of this.beacons) {
      if (!b.active) continue;
      b.life -= step;
      if (b.life <= 0) b.active = false;
    }
    if (this.flashLife > 0) this.flashLife = Math.max(0, this.flashLife - step);
    if (this.screenWarn > 0) this.screenWarn = Math.max(0, this.screenWarn - step);
    if (this.healAura > 0) this.healAura = Math.max(0, this.healAura - step);
    if (this.comboPop > 0) this.comboPop = Math.max(0, this.comboPop - step);
    void world;
  }

  /** Draws floor-level telegraph warning rings (category 6) beneath actors. */
  drawTelegraphs(stage: Stage2D, world: BastionWorld, time: number): void {
    for (const z of world.zones) {
      if (!z.active) continue;
      this.drawZone(stage, z, time);
    }
  }

  private drawZone(stage: Stage2D, z: Zone, time: number): void {
    const warn = z.phase === 'warn';
    const progress = warn ? 1 - Math.max(0, z.timer) / Math.max(0.01, z.total) : 1;
    const strikeA = z.phase === 'strike' ? Math.max(0, z.strikeT / 0.34) : 1;
    const baseCol = z.kind === 'lightning' ? 0x6aa8ff : z.kind === 'pulse' ? 0xc084fc : z.kind === 'bash' ? 0xffd166 : z.kind === 'bite' ? 0xff5a8a : 0xff8a3d;
    const hotCol = z.kind === 'lightning' ? 0xdbe9ff : 0xfff3d0;
    const pulse = 0.5 + 0.5 * Math.sin(time * 22 + z.id);
    const rad = z.radius;
    // Filled danger pool (grows as the strike nears)
    if (warn) {
      stage.drawCircle(z.x, z.y, rad * (0.25 + 0.75 * progress), baseCol, { mat: 'flat', alpha: 0.1 + 0.14 * progress });
      stage.drawCircle(z.x, z.y, rad * 0.42 * progress, hotCol, { mat: 'flat', alpha: 0.08 + 0.1 * pulse * progress });
      // Outer static boundary ring
      stage.drawRing(z.x, z.y, rad, 2.4, baseCol, { mat: 'gloss', glow: 0.5, alpha: 0.72 });
      // Sweeping countdown ring (shrinks to the center at impact)
      const sweepR = rad * (0.12 + 0.88 * progress);
      stage.drawRing(z.x, z.y, sweepR, 3.4, hotCol, { mat: 'emissive', glow: 0.85, alpha: 0.9 });
      // Tick pips around the perimeter
      const pips = 8;
      for (let i = 0; i < pips; i += 1) {
        const a = (i / pips) * Math.PI * 2 + time * 1.5;
        stage.drawCircle(z.x + Math.cos(a) * (rad + 3), z.y + Math.sin(a) * (rad + 3), 1.8, hotCol, { mat: 'gloss', glow: 0.5, alpha: 0.8 });
      }
      // Kind-specific inner glyph
      if (z.kind === 'lightning') {
        const r2 = rad * 0.5;
        stage.drawCapsule(z.x, z.y, r2 * 1.5, 2.0, 0.7 + time * 2, hotCol, { mat: 'emissive', glow: 0.7, alpha: 0.55 + 0.3 * pulse });
        stage.drawCapsule(z.x, z.y, r2 * 1.5, 2.0, -0.7 - time * 2, hotCol, { mat: 'emissive', glow: 0.7, alpha: 0.55 + 0.3 * pulse });
      } else if (z.kind === 'mortar') {
        stage.drawPoly(z.x, z.y, rad * 0.42, 4, Math.PI * 0.25 + time * 0.8, hotCol, { mat: 'gloss', glow: 0.45, alpha: 0.5 + 0.25 * pulse });
      } else if (z.kind === 'pulse') {
        stage.drawRing(z.x, z.y, rad * 0.55, 2.2, hotCol, { mat: 'gloss', glow: 0.5, alpha: 0.5 + 0.3 * pulse });
      }
      // Final flash at the very end of the wind-up
      if (z.timer < 0.14) {
        stage.drawRing(z.x, z.y, rad * 0.95, 4.5, 0xffffff, { mat: 'emissive', glow: 0.9, alpha: 0.55 + 0.4 * pulse });
      }
    } else {
      // Active strike flash
      stage.drawCircle(z.x, z.y, rad * (0.9 + 0.12 * (1 - strikeA)), 0xffffff, { mat: 'flat', alpha: 0.32 * strikeA });
      stage.drawRing(z.x, z.y, rad * (0.85 + 0.2 * (1 - strikeA)), 4.0 * strikeA + 1, 0xfff6dc, { mat: 'emissive', glow: 0.9, alpha: strikeA });
      stage.drawRing(z.x, z.y, rad * 0.95, 2.4, baseCol, { mat: 'gloss', glow: 0.7, alpha: 0.7 * strikeA });
    }
  }

  /** Draws bolts, slash arcs, trails, lightning arcs, shield/overdrive pulses, particles and beacons. */
  drawFront(stage: Stage2D, world: BastionWorld, time: number, pal: Palette2D): void {
    // --- Dash afterimages (category 5) ---
    for (const m of world.trailMarks) {
      const k = Math.max(0, m.life / Math.max(0.01, m.total));
      stage.drawPoly(m.x, m.y, 15 * (0.72 + 0.28 * k), 6, Math.atan2(-Math.sin(m.angle), -Math.cos(m.angle)), pal.player, {
        mat: 'gloss', glow: 0.4 * k, alpha: 0.34 * k,
      });
      stage.drawCircle(m.x, m.y, 9 * k + 2, pal.playerGlow, { mat: 'flat', alpha: 0.16 * k });
    }

    // --- Slash arc (category 2) ---
    if (world.slashTimer > 0 && world.slashId > 0) {
      const k = Math.max(0, Math.min(1, world.slashTimer / 0.22));
      const sweep = 1 - k;
      const a0 = world.slashAngle - 1.02;
      const a1 = world.slashAngle + 1.02;
      const segs = 9;
      const rBase = 36 + sweep * 20;
      for (let i = 0; i < segs; i += 1) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        if (t0 > 0.25 + sweep * 1.05) break;
        const aa = a0 + (a1 - a0) * t0;
        const ab = a0 + (a1 - a0) * t1;
        const mx = world.px + (Math.cos(aa) + Math.cos(ab)) * 0.5 * rBase;
        const my = world.py + (Math.sin(aa) + Math.sin(ab)) * 0.5 * rBase;
        const segLen = rBase * (a1 - a0) / segs + 4;
        const thick = (11 - i * 0.55) * (0.45 + 0.55 * k);
        stage.drawCapsule(mx, my, segLen, thick, (aa + ab) * 0.5 + Math.PI * 0.5, 0x9fefff, {
          mat: 'emissive', glow: 0.85, alpha: 0.78 * k + 0.1,
        });
        stage.drawCapsule(mx, my, segLen * 0.85, thick * 0.45, (aa + ab) * 0.5 + Math.PI * 0.5, 0xffffff, {
          mat: 'emissive', glow: 0.7, alpha: 0.9 * k,
        });
      }
      // leading edge glint
      const tipA = a0 + (a1 - a0) * Math.min(1, 0.25 + sweep * 1.05);
      stage.drawCircle(world.px + Math.cos(tipA) * (rBase + 6), world.py + Math.sin(tipA) * (rBase + 6), 5.5 * k + 1.5, 0xffffff, {
        mat: 'emissive', glow: 0.95, alpha: 0.9 * k,
      });
    }

    // --- Waypoint beams for telegraphs: incoming mortar shells (category 6 companion) ---
    for (const s of world.shells) {
      if (!s.active) continue;
      const p = Math.max(0, Math.min(1, s.t / Math.max(0.01, s.dur)));
      const arc = Math.sin(p * Math.PI) * 46;
      const sx = s.sx + (s.tx - s.sx) * p;
      const sy = s.sy + (s.ty - s.sy) * p - arc;
      // tracer trail
      for (let k = 0; k < 4; k += 1) {
        const q = Math.max(0, p - k * 0.045);
        const qx = s.sx + (s.tx - s.sx) * q;
        const qy = s.sy + (s.ty - s.sy) * q - Math.sin(q * Math.PI) * 46;
        stage.drawCircle(qx, qy, 7 - k * 1.3, k === 0 ? 0xfff2c8 : COLORS.hazardAmber, { mat: k === 0 ? 'emissive' : 'gloss', glow: 0.5, alpha: 0.85 - k * 0.18 });
      }
      stage.drawCircle(sx, sy, 8.5, 0xffe2a6, { mat: 'emissive', glow: 0.75 });
      stage.drawRing(sx, sy, 12, 2.0, COLORS.hazard, { mat: 'gloss', glow: 0.5, alpha: 0.8 });
    }

    // --- Lightning arcs (category 8) ---
    for (const l of world.lightnings) this.drawLightning(stage, l);

    // --- Pulses / shock rings (categories 4, 7, 8) ---
    for (const p of world.pulses) {
      if (!p.active) continue;
      const k = Math.max(0, Math.min(1, 1 - p.age / Math.max(0.01, p.total)));
      const grow = 1 - k;
      const r = p.radius * (0.35 + 0.65 * (1 - Math.pow(1 - grow, 2)));
      if (p.kind === 'overdrive') {
        stage.drawRing(p.x, p.y, r, 5.5 * k + 1.2, 0xfff2c0, { mat: 'emissive', glow: 0.85, alpha: 0.85 * k });
        stage.drawRing(p.x, p.y, r * 0.86, 3.0 * k + 0.8, COLORS.electric, { mat: 'gloss', glow: 0.7, alpha: 0.6 * k });
        stage.drawRing(p.x, p.y, r * 0.7, 2.0, 0xbfe0ff, { mat: 'gloss', glow: 0.5, alpha: 0.4 * k });
      } else {
        const col = p.radius > 68 ? 0xfff2b0 : 0xbff6ff;
        stage.drawRing(p.x, p.y, r, 3.2 * k + 0.8, col, { mat: 'gloss', glow: 0.75, alpha: 0.75 * k });
        stage.drawCircle(p.x, p.y, r * 0.72, col, { mat: 'flat', alpha: 0.08 * k });
      }
    }

    // --- Arcane bolts (category 1) ---
    for (const b of world.bolts) {
      if (!b.active) continue;
      this.drawBolt(stage, b, time, pal);
    }

    // --- Particles ---
    for (const p of this.particles) {
      if (!p.active) continue;
      const k = Math.max(0, Math.min(1, p.life / Math.max(0.01, p.total)));
      if (p.kind === 0) {
        // spark streak: capsule aligned to velocity, tapered
        const sp = Math.hypot(p.vx, p.vy);
        const ang = sp > 1 ? Math.atan2(p.vy, p.vx) : 0;
        const len = p.size * 2.2 + Math.min(18, sp * 0.035);
        stage.drawCapsule(p.x, p.y, len, Math.max(0.6, p.size * 0.55 * k + 0.4), ang, lerpColorHex(p.color, 0xffffff, 0.25 * k), {
          mat: 'emissive', glow: p.glow, alpha: Math.min(1, k * 1.2),
        });
      } else if (p.kind === 1) {
        stage.drawCircle(p.x, p.y, Math.max(0.5, p.size * (0.5 + 0.5 * k)), p.color, {
          mat: 'emissive', glow: p.glow, alpha: 0.9 * k,
        });
      } else {
        stage.drawCircle(p.x, p.y, p.size * (0.6 + 0.6 * (1 - k)), p.color, { mat: 'flat', alpha: 0.24 * k });
      }
    }

    // --- Shock rings ---
    for (const r of this.rings) {
      if (!r.active) continue;
      const k = Math.max(0, Math.min(1, r.life / Math.max(0.01, r.total)));
      const t = 1 - k;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - t, 2.2));
      stage.drawRing(r.x, r.y, rad, Math.max(0.6, r.thickness * k), lerpColorHex(r.color, 0xffffff, 0.3 * k), {
        mat: 'emissive', glow: r.glow, alpha: Math.min(1, k * 1.1),
      });
    }

    // --- Beacons / flashes ---
    for (const b of this.beacons) {
      if (!b.active) continue;
      const k = Math.max(0, Math.min(1, b.life / Math.max(0.01, b.total)));
      if (b.kind === 'heal') {
        stage.drawCircle(b.x, b.y, b.radius * (1.1 - 0.3 * k), b.color, { mat: 'flat', alpha: 0.16 * k });
        stage.drawRing(b.x, b.y, b.radius * (0.85 + 0.35 * (1 - k)), 2.6 * k + 0.6, b.color, { mat: 'gloss', glow: 0.65, alpha: 0.8 * k });
      } else {
        stage.drawCircle(b.x, b.y, b.radius * (0.55 + 0.6 * (1 - k)), b.color, { mat: 'emissive', glow: 0.8, alpha: 0.72 * k });
        stage.drawCircle(b.x, b.y, b.radius * 0.34 * (0.5 + 0.5 * k), 0xffffff, { mat: 'emissive', glow: 0.6, alpha: 0.75 * k });
      }
    }
  }

  private drawBolt(stage: Stage2D, b: Bolt, time: number, pal: Palette2D): void {
    const col = b.overdrive ? 0xfff2b0 : b.crit ? 0xffe08a : pal.playerGlow;
    const dx = Math.cos(b.angle);
    const dy = Math.sin(b.angle);
    // elongated comet tail (gradient of capsules)
    const tail = 30 + (b.crit ? 10 : 0) + (b.overdrive ? 8 : 0);
    for (let i = 3; i >= 1; i -= 1) {
      const f = i / 4;
      stage.drawCapsule(b.x - dx * tail * f, b.y - dy * tail * f, tail * 0.6, (5.2 - i * 0.9) * (b.overdrive ? 1.25 : 1), b.angle, col, {
        mat: 'gloss', glow: 0.55, alpha: (0.5 - f * 0.35),
      });
    }
    // outer glow body
    stage.drawCapsule(b.x, b.y, 25 + (b.crit ? 7 : 0), b.overdrive ? 6.4 : 5.2, b.angle, col, {
      mat: 'emissive', glow: 0.8, alpha: 0.92,
    });
    // white-hot core
    stage.drawCapsule(b.x + dx * 2, b.y + dy * 2, 16 + (b.crit ? 5 : 0), b.overdrive ? 3.0 : 2.4, b.angle, 0xffffff, {
      mat: 'emissive', glow: 0.65, alpha: 1,
    });
    // orbiting arcane rings
    const spin = time * 12 + b.id;
    stage.drawRing(b.x, b.y, 9 + Math.sin(spin) * 1.4, 1.4, b.overdrive ? 0xfff2b0 : COLORS.violet, { mat: 'gloss', glow: 0.55, alpha: 0.75 });
    if (b.crit) {
      stage.drawPoly(b.x, b.y, 11, 4, spin, 0xfff0a8, { mat: 'gloss', glow: 0.6, alpha: 0.7 });
    }
  }

  private drawLightning(stage: Stage2D, l: LightningFx): void {
    const k = Math.max(0, Math.min(1, 1 - l.age / Math.max(0.01, l.total)));
    const dx = l.tx - l.sx;
    const dy = l.ty - l.sy;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const nx = -dy / len;
    const ny = dx / len;
    const segs = Math.max(5, Math.min(14, Math.floor(len / 22)));
    // Build jagged polyline in deterministic pseudo-noise
    const pts: [number, number][] = [[l.sx, l.sy]];
    const jitterT = Math.floor(l.age * 34);
    for (let i = 1; i < segs; i += 1) {
      const t = i / segs;
      const env = Math.sin(t * Math.PI);
      const jag = (hash01(l.seed + i * 3.3 + jitterT * 1.7) - 0.5) * 34 * env;
      pts.push([l.sx + dx * t + nx * jag, l.sy + dy * t + ny * jag]);
    }
    pts.push([l.tx, l.ty]);
    // Outer halo strokes
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const mx = (a[0] + b[0]) * 0.5;
      const my = (a[1] + b[1]) * 0.5;
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]) + 4;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      stage.drawCapsule(mx, my, segLen, 5.5 * k + 1.6, ang, COLORS.electric, { mat: 'gloss', glow: 0.85, alpha: 0.55 * k + 0.15 });
      stage.drawCapsule(mx, my, segLen, 2.6 * k + 0.8, ang, 0xf2f8ff, { mat: 'emissive', glow: 0.95, alpha: 0.9 * k + 0.1 });
    }
    // branch fork from midpoint
    const mid = pts[Math.floor(pts.length / 2)];
    if (mid) {
      const bx = mid[0] + nx * (hash01(l.seed + 41) - 0.5) * 70;
      const by = mid[1] + ny * (hash01(l.seed + 41) - 0.5) * 70;
      const bAng = Math.atan2(by - mid[1], bx - mid[0]);
      stage.drawCapsule((mid[0] + bx) * 0.5, (mid[1] + by) * 0.5, Math.hypot(bx - mid[0], by - mid[1]), 2.0 * k + 0.6, bAng, 0xcfe4ff, {
        mat: 'emissive', glow: 0.7, alpha: 0.7 * k,
      });
    }
    // impact star at the target
    stage.drawCircle(l.tx, l.ty, 13 * k + 3, 0xffffff, { mat: 'emissive', glow: 0.9, alpha: 0.75 * k });
    stage.drawRing(l.tx, l.ty, 22 + (1 - k) * 12, 2.6 * k + 0.6, COLORS.electric, { mat: 'gloss', glow: 0.7, alpha: 0.75 * k });
  }

  /** Screen-space overlay pass: wave banners, low-health warning vignette, combo pop, heal aura tint. */
  drawOverlay(stage: Stage2D, world: BastionWorld, frame: RenderFrameContext): void {
    const ctx = stage.overlayCanvas.getContext('2d');
    if (!ctx) return;
    const w = stage.overlayCanvas.width / Math.max(1, Math.min(2, frame.dpr || 1));
    const h = stage.overlayCanvas.height / Math.max(1, Math.min(2, frame.dpr || 1));
    const dpr = Math.min(2, frame.dpr || 1);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Screen edge danger vignette (player hurt / core low)
    const coreFrac = world.coreHp / Math.max(1, world.coreMaxHp);
    const hpFrac = world.hp / Math.max(1, world.maxHp);
    const low = coreFrac < 0.34 || hpFrac < 0.3;
    const edgeA = Math.max(this.screenWarn * 0.9, low ? 0.22 + 0.1 * Math.sin(frame.time * 7) : 0);
    if (edgeA > 0.01) {
      const grd = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
      grd.addColorStop(0, 'rgba(255,60,100,0)');
      grd.addColorStop(1, `rgba(255,60,100,${Math.min(0.55, edgeA).toFixed(3)})`);
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
    }
    // Heal aura soft green screen pulse
    if (this.healAura > 0.01) {
      const a = this.healAura * 0.16;
      const grd = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.66);
      grd.addColorStop(0, 'rgba(74,222,128,0)');
      grd.addColorStop(1, `rgba(74,222,128,${a.toFixed(3)})`);
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
    }
    // Overdrive surge tint
    if (world.overdriveTimer > 0) {
      const a = 0.08 + 0.04 * Math.sin(frame.time * 16);
      ctx.fillStyle = `rgba(120,200,255,${a.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      // Electric arcs on the screen border
      ctx.strokeStyle = 'rgba(180,225,255,0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const t = frame.time * 26;
      for (let i = 0; i < 10; i += 1) {
        const px = (i / 10) * w + (hash01(t + i) - 0.5) * 26;
        if (i === 0) ctx.moveTo(px, 0); else ctx.lineTo(px, (hash01(t * 1.3 + i) * 10));
      }
      ctx.stroke();
    }
    ctx.restore();

    // Wave / Overdrive banner via overlay text
    if (this.flashLife > 0 && world.galleryFocus === null) {
      const k = this.flashLife / Math.max(0.01, this.flashTotal);
      const appear = Math.min(1, (1 - k) * 6);
      const fade = Math.min(1, k * 3);
      const alpha = Math.min(appear, fade);
      const scale = 0.85 + 0.15 * Math.min(1, (1 - k) * 5);
      stage.text.drawScreenText(w * 0.5, h * 0.24 - (1 - alpha) * 10, this.flashText, {
        size: Math.round(40 * scale), weight: 900, align: 'center', baseline: 'middle',
        color: '#e9fbff', outlineColor: 'rgba(4,10,26,0.92)', outlineWidth: 7, alpha,
      });
      if (this.flashSub) {
        stage.text.drawScreenText(w * 0.5, h * 0.24 + 34, this.flashSub, {
          size: 16, weight: 800, align: 'center', baseline: 'middle',
          color: '#7df6ff', outlineColor: 'rgba(4,10,26,0.9)', outlineWidth: 4, alpha: alpha * 0.95,
        });
      }
    }
    if (this.comboPop > 0 && world.galleryFocus === null) {
      const a = Math.min(1, this.comboPop * 3);
      stage.text.drawScreenText(w * 0.5, h * 0.155, `COMBO ×${this.comboPopN}`, {
        size: 22, weight: 900, align: 'center', baseline: 'middle',
        color: '#ffd166', outlineColor: 'rgba(8,8,20,0.92)', outlineWidth: 5, alpha: a,
      });
    }
  }
}

// Bridge popups onto the stage overlay text (set per frame by view.ts before FX runs).
let popupSink: Stage2D['text'] | null = null;
export function setPopupSink(text: Stage2D['text'] | null): void {
  popupSink = text;
}
function stageTextPush(_frame: RenderFrameContext, x: number, y: number, text: string, color: string, size: number): void {
  if (popupSink) popupSink.spawnPopup(x, y, text, color, { size, duration: 0.95, vy: -52 });
}

export const _fxDebug = { writeHex };
