import { clamp, type RenderFrameContext } from '@engine';
import type { Palette2D, Stage2D } from '@engine/2d';
import type { BastionEvent, BastionWorld, HitSeverity } from '../sim/types.ts';
import { drawArcaneVanguard } from './actors.ts';
import {
  buildJaggedBolt,
  drawGalleryVfxRow,
  drawHealAuraGraphic,
  drawShieldHexDome,
  drawSlashCrescent,
  drawTelegraphRing,
  vfxHash,
  type LightningSegment,
} from './vfx-decals.ts';

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  length: number;
  color: number;
  glow: number;
  shape: 'capsule' | 'diamond' | 'circle';
  rot: number;
  spin: number;
}

interface ShockwaveRing {
  active: boolean;
  x: number;
  y: number;
  r0: number;
  r1: number;
  thickness: number;
  age: number;
  life: number;
  color: number;
  glow: number;
}

interface MuzzleFlash {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  age: number;
  life: number;
  crit: boolean;
}

interface SlashArc {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  range: number;
  age: number;
  life: number;
}

interface AfterimageGhost {
  active: boolean;
  x: number;
  y: number;
  aimAngle: number;
  stridePhase: number;
  age: number;
  life: number;
  tint: number;
}

interface HealAura {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
}

interface LightningBolt {
  active: boolean;
  age: number;
  life: number;
  endX: number;
  endY: number;
  segments: LightningSegment[];
}

interface ShieldPulse {
  active: boolean;
  x: number;
  y: number;
  maxRadius: number;
  age: number;
  life: number;
}

/**
 * 100% Manual VFX Engine (Arm A Control — ZERO OpenVFX).
 * Manages custom particle, arc, shockwave, afterimage, lightning, and aura pools.
 */
export class ManualVfxEngine {
  private readonly sparks: SparkParticle[] = [];
  private readonly rings: ShockwaveRing[] = [];
  private readonly muzzles: MuzzleFlash[] = [];
  private readonly slashes: SlashArc[] = [];
  private readonly ghosts: AfterimageGhost[] = [];
  private readonly heals: HealAura[] = [];
  private readonly bolts: LightningBolt[] = [];
  private readonly pulses: ShieldPulse[] = [];
  private sparkCursor = 0;
  private ghostCooldown = 0;
  private rngSeq = 1;
  private lastTime = -1;

  constructor() {
    for (let i = 0; i < 260; i += 1) {
      this.sparks.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0.3,
        size: 3, length: 10, color: 0x38bdf8, glow: 0.6, shape: 'capsule', rot: 0, spin: 0,
      });
    }
    for (let i = 0; i < 48; i += 1) {
      this.rings.push({
        active: false, x: 0, y: 0, r0: 6, r1: 48, thickness: 4, age: 0, life: 0.35, color: 0x38bdf8, glow: 0.6,
      });
    }
    for (let i = 0; i < 20; i += 1) {
      this.muzzles.push({ active: false, x: 0, y: 0, angle: 0, age: 0, life: 0.12, crit: false });
    }
    for (let i = 0; i < 10; i += 1) {
      this.slashes.push({ active: false, x: 0, y: 0, angle: 0, range: 86, age: 0, life: 0.24 });
    }
    for (let i = 0; i < 18; i += 1) {
      this.ghosts.push({
        active: false, x: 0, y: 0, aimAngle: 0, stridePhase: 0, age: 0, life: 0.26, tint: 0x00f5ff,
      });
    }
    for (let i = 0; i < 12; i += 1) {
      this.heals.push({ active: false, x: 0, y: 0, radius: 34, age: 0, life: 0.78 });
    }
    for (let i = 0; i < 16; i += 1) {
      this.bolts.push({ active: false, age: 0, life: 0.36, endX: 0, endY: 0, segments: [] });
    }
    for (let i = 0; i < 8; i += 1) {
      this.pulses.push({ active: false, x: 0, y: 0, maxRadius: 155, age: 0, life: 0.56 });
    }
  }

  private rand(): number {
    this.rngSeq += 1;
    return vfxHash(this.rngSeq);
  }

  private spawnSpark(
    x: number, y: number, vx: number, vy: number, life: number, size: number,
    length: number, color: number, glow: number, shape: 'capsule' | 'diamond' | 'circle' = 'capsule',
  ): void {
    const slot = this.sparks[this.sparkCursor % this.sparks.length];
    this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
    if (!slot) return;
    slot.active = true;
    slot.x = x; slot.y = y; slot.vx = vx; slot.vy = vy;
    slot.age = 0; slot.life = life; slot.size = size; slot.length = length;
    slot.color = color; slot.glow = glow; slot.shape = shape;
    slot.rot = Math.atan2(vy, vx);
    slot.spin = (this.rand() - 0.5) * 12;
  }

  private spawnRing(
    x: number, y: number, r0: number, r1: number, thickness: number, life: number, color: number, glow: number,
  ): void {
    const slot = this.rings.find((r) => !r.active) ?? this.rings[0];
    if (!slot) return;
    slot.active = true;
    slot.x = x; slot.y = y; slot.r0 = r0; slot.r1 = r1;
    slot.thickness = thickness; slot.age = 0; slot.life = life; slot.color = color; slot.glow = glow;
  }

  private spawnMuzzle(x: number, y: number, angle: number, crit: boolean): void {
    const slot = this.muzzles.find((m) => !m.active) ?? this.muzzles[0];
    if (slot) {
      slot.active = true; slot.x = x; slot.y = y; slot.angle = angle;
      slot.age = 0; slot.life = crit ? 0.14 : 0.11; slot.crit = crit;
    }
    const col = crit ? 0xfde047 : 0x38bdf8;
    for (let i = 0; i < (crit ? 6 : 4); i += 1) {
      const a = angle + (this.rand() - 0.5) * 0.72;
      const spd = 120 + this.rand() * 140;
      this.spawnSpark(x, y, Math.cos(a) * spd, Math.sin(a) * spd, 0.16, 2.2, 11, col, 0.75, 'capsule');
    }
  }

  private spawnSlash(x: number, y: number, angle: number, range: number): void {
    const slot = this.slashes.find((s) => !s.active) ?? this.slashes[0];
    if (slot) {
      slot.active = true; slot.x = x; slot.y = y; slot.angle = angle;
      slot.range = range; slot.age = 0; slot.life = 0.24;
    }
    for (let i = 0; i < 11; i += 1) {
      const a = angle - 1.0 + (i / 10) * 2.0;
      const rad = range * (0.72 + this.rand() * 0.28);
      const sx = x + Math.cos(a) * rad;
      const sy = y + Math.sin(a) * rad;
      const tan = a + Math.PI * 0.5;
      const spd = 85 + this.rand() * 95;
      this.spawnSpark(
        sx, sy, Math.cos(tan) * spd + Math.cos(a) * 40, Math.sin(tan) * spd + Math.sin(a) * 40,
        0.22, 2.6, 13, i % 3 === 0 ? 0xe0f2fe : 0x38bdf8, 0.8, 'capsule',
      );
    }
  }

  private spawnHitSparks(
    stage: Stage2D, x: number, y: number, damage: number, severity: HitSeverity, angle: number, blocked: boolean,
  ): void {
    const count = severity === 'crit' ? 14 : severity === 'heavy' ? 10 : 6;
    const baseCol = blocked ? 0x93c5fd : severity === 'crit' ? 0xfde047 : severity === 'heavy' ? 0xfb923c : 0x38bdf8;
    for (let i = 0; i < count; i += 1) {
      const a = angle + Math.PI + (this.rand() - 0.5) * (severity === 'crit' ? 2.4 : 1.5);
      const spd = (severity === 'crit' ? 190 : 125) + this.rand() * 145;
      this.spawnSpark(
        x, y, Math.cos(a) * spd, Math.sin(a) * spd, 0.22 + this.rand() * 0.14,
        severity === 'crit' ? 3.2 : 2.3, severity === 'crit' ? 15 : 11,
        i % 3 === 0 ? 0xffffff : baseCol, 0.82, i % 4 === 0 ? 'diamond' : 'capsule',
      );
    }
    if (severity === 'crit' || severity === 'heavy') {
      this.spawnRing(x, y, 5, severity === 'crit' ? 32 : 22, 3.2, 0.2, baseCol, 0.78);
    }
    const label = blocked ? `BLK ${damage}` : severity === 'crit' ? `CRIT ${damage}!` : `${damage}`;
    const popCol = blocked ? '#93c5fd' : severity === 'crit' ? '#fde047' : severity === 'heavy' ? '#fb923c' : '#e0f2fe';
    stage.text.spawnPopup(x + (this.rand() - 0.5) * 14, y - 16, label, popCol, {
      size: severity === 'crit' ? 18 : severity === 'heavy' ? 15 : 13,
      duration: severity === 'crit' ? 0.82 : 0.62,
      vy: severity === 'crit' ? -56 : -42,
    });
  }

  private spawnDeathExplosion(
    stage: Stage2D, x: number, y: number, radius: number, points: number, isBoss: boolean,
  ): void {
    const scale = isBoss ? 1.85 : clamp(radius / 18, 0.9, 1.4);
    this.spawnRing(x, y, 8, 52 * scale, 5.2, 0.34, 0xff2a85, 0.85);
    this.spawnRing(x, y, 4, 34 * scale, 3.4, 0.26, 0xfde047, 0.9);
    const debrisCount = isBoss ? 26 : 14;
    for (let i = 0; i < debrisCount; i += 1) {
      const a = (i / debrisCount) * Math.PI * 2 + (this.rand() - 0.5) * 0.35;
      const spd = (95 + this.rand() * 195) * scale;
      const col = i % 3 === 0 ? 0xfde047 : i % 2 === 0 ? 0xff2a85 : 0xc084fc;
      this.spawnSpark(
        x, y, Math.cos(a) * spd, Math.sin(a) * spd, 0.34 + this.rand() * 0.24,
        (3.4 + this.rand() * 2.6) * Math.min(1.4, scale), 14 * Math.min(1.4, scale),
        col, 0.78, i % 2 === 0 ? 'diamond' : 'capsule',
      );
    }
    stage.text.spawnPopup(x, y - 22, `+${points}`, isBoss ? '#fde047' : '#f472b6', {
      size: isBoss ? 22 : 16, duration: isBoss ? 1.1 : 0.8, vy: -52,
    });
  }

  private spawnPickupBurst(stage: Stage2D, x: number, y: number, points: number): void {
    this.spawnRing(x, y, 4, 28, 2.8, 0.28, 0xfde047, 0.72);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const spd = 70 + this.rand() * 85;
      this.spawnSpark(
        x, y, Math.cos(a) * spd, Math.sin(a) * spd - 24, 0.34, 2.8, 8,
        i % 2 === 0 ? 0xfde047 : 0x38bdf8, 0.75, 'diamond',
      );
    }
    stage.text.spawnPopup(x, y - 14, `+${points}`, '#fde047', { size: 14, duration: 0.7, vy: -44 });
  }

  private spawnHealAura(stage: Stage2D, x: number, y: number, coreHealed: number): void {
    const slot = this.heals.find((h) => !h.active) ?? this.heals[0];
    if (slot) {
      slot.active = true; slot.x = x; slot.y = y; slot.radius = 42; slot.age = 0; slot.life = 0.82;
    }
    this.spawnRing(x, y, 10, 48, 3.2, 0.45, 0x34d399, 0.78);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      this.spawnSpark(
        x + Math.cos(a) * 16, y + Math.sin(a) * 16, Math.cos(a) * 28, Math.sin(a) * 28 - 46,
        0.52, 3.0, 8, i % 2 === 0 ? 0x34d399 : 0xa7f3d0, 0.78, 'circle',
      );
    }
    stage.text.spawnPopup(x, y - 20, coreHealed > 0 ? `+${coreHealed} CORE` : '+1 HP', '#34d399', {
      size: 16, duration: 0.85, vy: -48,
    });
  }

  private spawnOverdrive(
    x: number, y: number, targets: readonly { readonly x: number; readonly y: number }[],
  ): void {
    const pulse = this.pulses.find((p) => !p.active) ?? this.pulses[0];
    if (pulse) {
      pulse.active = true; pulse.x = x; pulse.y = y; pulse.maxRadius = 168; pulse.age = 0; pulse.life = 0.58;
    }
    this.spawnRing(x, y, 16, 175, 5.4, 0.45, 0x00f5ff, 0.88);
    this.spawnRing(x, y, 10, 128, 3.6, 0.36, 0xfde047, 0.84);
    for (let i = 0; i < targets.length; i += 1) {
      const tgt = targets[i];
      if (!tgt) continue;
      const bolt = this.bolts.find((b) => !b.active) ?? this.bolts[i % this.bolts.length];
      if (!bolt) continue;
      bolt.active = true; bolt.age = 0; bolt.life = 0.36; bolt.endX = tgt.x; bolt.endY = tgt.y;
      bolt.segments = buildJaggedBolt(x, y, tgt.x, tgt.y, this.rngSeq + i * 53);
      this.spawnRing(tgt.x, tgt.y, 6, 36, 3.4, 0.28, 0x38bdf8, 0.85);
    }
  }

  ingestEvents(
    events: readonly BastionEvent[], stage: Stage2D, frame: RenderFrameContext, w: BastionWorld,
  ): void {
    const dt = this.lastTime >= 0 ? clamp(frame.realTime - this.lastTime, 0, 0.05) : 1 / 60;
    this.lastTime = frame.realTime;

    for (const sp of this.sparks) {
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.life) { sp.active = false; continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      sp.vx *= Math.exp(-4.6 * dt); sp.vy *= Math.exp(-4.6 * dt);
      if (sp.shape === 'diamond') sp.rot += sp.spin * dt;
      else sp.rot = Math.atan2(sp.vy, sp.vx);
    }
    for (const r of this.rings) if (r.active && (r.age += dt) >= r.life) r.active = false;
    for (const m of this.muzzles) if (m.active && (m.age += dt) >= m.life) m.active = false;
    for (const sl of this.slashes) if (sl.active && (sl.age += dt) >= sl.life) sl.active = false;
    for (const g of this.ghosts) if (g.active && (g.age += dt) >= g.life) g.active = false;
    for (const h of this.heals) if (h.active && (h.age += dt) >= h.life) h.active = false;
    for (const b of this.bolts) if (b.active && (b.age += dt) >= b.life) b.active = false;
    for (const pl of this.pulses) if (pl.active && (pl.age += dt) >= pl.life) pl.active = false;

    this.ghostCooldown = Math.max(0, this.ghostCooldown - dt);
    if (w.galleryFocus === null && w.player.dashTimer > 0 && this.ghostCooldown <= 0) {
      this.ghostCooldown = 0.036;
      const slot = this.ghosts.find((g) => !g.active) ?? this.ghosts[0];
      if (slot) {
        slot.active = true; slot.x = w.player.x; slot.y = w.player.y;
        slot.aimAngle = w.player.aimAngle; slot.stridePhase = w.player.stridePhase;
        slot.age = 0; slot.life = 0.26; slot.tint = 0x00f5ff;
      }
      const backA = Math.atan2(-w.player.dashDirY, -w.player.dashDirX);
      for (let i = 0; i < 3; i += 1) {
        const off = (this.rand() - 0.5) * 20;
        this.spawnSpark(
          w.player.x - w.player.dashDirY * off, w.player.y + w.player.dashDirX * off,
          Math.cos(backA) * (150 + this.rand() * 90), Math.sin(backA) * (150 + this.rand() * 90),
          0.18, 2.2, 18, i === 0 ? 0xe0f2fe : 0x00f5ff, 0.8, 'capsule',
        );
      }
    }

    for (const ev of events) {
      if (ev.kind === 'bolt-fire') {
        this.spawnMuzzle(ev.x, ev.y, ev.angle, ev.crit);
      } else if (ev.kind === 'blade-slash') {
        this.spawnSlash(ev.x, ev.y, ev.angle, ev.range);
        frame.juice.squash('player', 1.16, 0.88, 95);
        frame.juice.shake(0.14);
      } else if (ev.kind === 'enemy-hit') {
        this.spawnHitSparks(stage, ev.x, ev.y, ev.damage, ev.severity, ev.angle, ev.blocked === true);
        frame.juice.flash(ev.id, ev.severity === 'crit' ? 0xfef08a : 0xffffff, 95);
        if (ev.severity === 'crit') frame.juice.hitstop(28);
      } else if (ev.kind === 'enemy-death') {
        const isBoss = ev.enemyKind === 'boss';
        this.spawnDeathExplosion(stage, ev.x, ev.y, ev.radius, ev.points, isBoss);
        frame.juice.shake(isBoss ? 0.52 : 0.24);
        frame.juice.hitstop(isBoss ? 52 : 30);
      } else if (ev.kind === 'player-dash') {
        this.spawnRing(ev.x, ev.y, 8, 34, 3.2, 0.22, 0x00f5ff, 0.82);
        frame.juice.squash('player', 1.24, 0.82, 130);
      } else if (ev.kind === 'player-hit') {
        this.spawnRing(ev.x, ev.y, 8, 42, 3.8, 0.28, ev.shielded ? 0x38bdf8 : 0xf43f5e, 0.85);
        frame.juice.flash('player', ev.shielded ? 0x7dd3fc : 0xfda4af, 150);
        frame.juice.shake(ev.shielded ? 0.2 : 0.42);
      } else if (ev.kind === 'core-hit') {
        this.spawnRing(ev.x, ev.y, 26, 66, 4.0, 0.34, 0xf43f5e, 0.82);
        frame.juice.shake(0.28);
      } else if (ev.kind === 'mortar-blast') {
        this.spawnRing(ev.x, ev.y, 10, ev.radius * 1.15, 5.0, 0.32, 0xff2a85, 0.86);
        this.spawnRing(ev.x, ev.y, 6, ev.radius * 0.72, 3.4, 0.24, 0xfbbf24, 0.88);
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2;
          const spd = 95 + this.rand() * 145;
          this.spawnSpark(
            ev.x, ev.y, Math.cos(a) * spd, Math.sin(a) * spd, 0.3, 3.2, 14,
            i % 2 === 0 ? 0xff2a85 : 0xfbbf24, 0.82, 'capsule',
          );
        }
        frame.juice.shake(0.32);
      } else if (ev.kind === 'pickup-shard') {
        this.spawnPickupBurst(stage, ev.x, ev.y, ev.points);
        frame.juice.squash('player', 1.12, 0.9, 90);
      } else if (ev.kind === 'pickup-heal') {
        this.spawnHealAura(stage, ev.x, ev.y, ev.coreHealed);
      } else if (ev.kind === 'overdrive-cast') {
        this.spawnOverdrive(ev.x, ev.y, ev.targets);
        frame.juice.shake(0.45);
        frame.juice.hitstop(42);
      }
    }
  }

  drawGroundVfx(stage: Stage2D, w: BastionWorld, pal: Palette2D, time: number): void {
    for (const g of this.ghosts) {
      if (!g.active) continue;
      const a = Math.max(0, 1 - g.age / g.life) * 0.52;
      drawArcaneVanguard(
        stage,
        { ...w.player, x: g.x, y: g.y, vx: 0, vy: 0, aimAngle: g.aimAngle, stridePhase: g.stridePhase },
        pal,
        time,
        a,
        g.tint,
      );
    }

    for (const hz of w.hazards) {
      const t = clamp(hz.elapsed / Math.max(0.1, hz.duration), 0, 1);
      if (!hz.detonated) {
        drawTelegraphRing(stage, hz.x, hz.y, hz.radius, t, time);
      } else {
        const fa = clamp(hz.postFlash / 0.24, 0, 1);
        stage.drawCircle(hz.x, hz.y, hz.radius * (0.88 + (1 - fa) * 0.16), 0xff2a85, {
          mat: 'emissive', glow: 0.75, alpha: fa * 0.45,
        });
      }
    }

    for (const e of w.enemies) {
      if (e.state !== 'telegraph') continue;
      const t = clamp(e.stateTimer / Math.max(0.1, e.telegraphDuration), 0, 1);
      if (e.kind === 'wisp' || e.kind === 'sentinel' || (e.kind === 'boss' && e.bossPattern === 'storm-surge')) {
        const dx = e.telegraphX - e.x;
        const dy = e.telegraphY - e.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        const reach = Math.min(e.kind === 'boss' ? 185 : 132, d + 20);
        const ex = e.x + (dx / d) * reach;
        const ey = e.y + (dy / d) * reach;
        stage.drawBeam(e.x, e.y, ex, ey, e.radius * 0.85, 0xf43f5e, {
          mat: 'emissive', glow: 0.35 + t * 0.4, alpha: 0.18 + t * 0.24,
        });
        stage.drawBeam(e.x, e.y, ex, ey, 2.6, 0xfde047, {
          mat: 'emissive', glow: 0.65, alpha: 0.45 + t * 0.45,
        });
        drawTelegraphRing(stage, e.x, e.y, e.radius + 14, t, time);
      } else if (e.kind === 'boss' && e.bossPattern === 'ring-volley') {
        drawTelegraphRing(stage, e.x, e.y, e.radius + 36, t, time);
      }
    }
  }

  drawForegroundVfx(stage: Stage2D, w: BastionWorld, time: number): void {
    for (const pr of w.projectiles) {
      if (pr.friendly) {
        const ang = Math.atan2(pr.vy, pr.vx);
        const tx = pr.x - Math.cos(ang) * (pr.crit ? 26 : 20);
        const ty = pr.y - Math.sin(ang) * (pr.crit ? 26 : 20);
        const col = pr.crit ? 0xfde047 : 0x00f5ff;
        stage.drawBeam(tx, ty, pr.x, pr.y, pr.crit ? 7.2 : 5.4, col, { mat: 'emissive', glow: 0.75, alpha: 0.78 });
        stage.drawBeam(tx + (pr.x - tx) * 0.35, ty + (pr.y - ty) * 0.35, pr.x, pr.y, 2.8, 0xffffff, {
          mat: 'emissive', glow: 0.9, alpha: 0.95,
        });
        stage.drawPoly(pr.x, pr.y, pr.crit ? 8.2 : 6.4, 4, ang, col, { mat: 'gloss' });
        stage.drawCircle(pr.x, pr.y, 3.0, 0xffffff, { mat: 'emissive', glow: 0.88 });
      } else {
        stage.drawCircle(pr.x, pr.y, pr.radius + 3.2, 0xff2a85, { mat: 'emissive', glow: 0.55, alpha: 0.45 });
        stage.drawCircle(pr.x, pr.y, pr.radius, 0xf43f5e, { mat: 'gloss' });
        stage.drawCircle(pr.x, pr.y, pr.radius * 0.46, 0xfff1f2, { mat: 'emissive', glow: 0.85 });
      }
    }

    for (const m of this.muzzles) {
      if (!m.active) continue;
      const t = m.age / m.life;
      const inv = 1 - t;
      const col = m.crit ? 0xfde047 : 0x38bdf8;
      const len = (m.crit ? 22 : 16) * (0.55 + t * 0.65);
      stage.drawCircle(m.x, m.y, 8 * inv, 0xffffff, { mat: 'emissive', glow: 0.9, alpha: inv });
      stage.drawBeam(m.x, m.y, m.x + Math.cos(m.angle) * len, m.y + Math.sin(m.angle) * len, 4.5 * inv, col, {
        mat: 'emissive', glow: 0.85, alpha: inv,
      });
      const pA = m.angle + Math.PI * 0.5;
      const cLen = 10 * inv;
      stage.drawBeam(
        m.x - Math.cos(pA) * cLen, m.y - Math.sin(pA) * cLen,
        m.x + Math.cos(pA) * cLen, m.y + Math.sin(pA) * cLen,
        3.2 * inv, 0xffffff, { mat: 'emissive', glow: 0.85, alpha: inv },
      );
    }

    for (const sl of this.slashes) {
      if (sl.active) drawSlashCrescent(stage, sl.x, sl.y, sl.angle, sl.range, sl.age / sl.life);
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      const t = r.age / r.life;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - t) * (1 - t));
      stage.drawRing(r.x, r.y, rad, Math.max(0.8, r.thickness * (1 - t * 0.72)), r.color, {
        mat: 'emissive', glow: r.glow, alpha: 1 - t,
      });
    }

    for (const sp of this.sparks) {
      if (!sp.active) continue;
      const inv = 1 - sp.age / sp.life;
      if (sp.shape === 'capsule') {
        stage.drawCapsule(sp.x, sp.y, sp.length * (0.4 + inv * 0.7), sp.size * (0.4 + inv * 0.6), sp.rot, sp.color, {
          mat: 'emissive', glow: sp.glow, alpha: inv,
        });
      } else if (sp.shape === 'diamond') {
        stage.drawPoly(sp.x, sp.y, sp.size * (0.5 + inv * 0.7), 4, sp.rot, sp.color, {
          mat: 'emissive', glow: sp.glow, alpha: inv,
        });
      } else {
        stage.drawCircle(sp.x, sp.y, sp.size * inv, sp.color, { mat: 'emissive', glow: sp.glow, alpha: inv });
      }
    }

    for (const h of this.heals) {
      if (h.active) drawHealAuraGraphic(stage, h.x, h.y, h.radius, h.age / h.life);
    }

    for (const b of this.bolts) {
      if (!b.active) continue;
      const inv = 1 - b.age / b.life;
      for (const s of b.segments) {
        stage.drawBeam(s.x1, s.y1, s.x2, s.y2, s.branch ? 4.2 : 8.5, 0x38bdf8, {
          mat: 'emissive', glow: 0.85, alpha: inv * 0.65,
        });
        stage.drawBeam(s.x1, s.y1, s.x2, s.y2, s.branch ? 1.8 : 3.4, 0xffffff, {
          mat: 'emissive', glow: 0.95, alpha: inv,
        });
      }
      stage.drawCircle(b.endX, b.endY, 12 * inv, 0x7dd3fc, { mat: 'emissive', glow: 0.9, alpha: inv });
    }

    for (const pl of this.pulses) {
      if (!pl.active) continue;
      const t = pl.age / pl.life;
      drawShieldHexDome(stage, pl.x, pl.y, 22 + (pl.maxRadius - 22) * (1 - (1 - t) * (1 - t)), (1 - t) * 0.85, time);
    }

    if (w.galleryFocus === null && w.player.shieldHp > 0 && w.player.shieldTimer > 0) {
      drawShieldHexDome(stage, w.player.x, w.player.y, 28, 0.62 + Math.sin(time * 9) * 0.14, time);
    }
  }

  drawGalleryVfxShowcase(stage: Stage2D, w: BastionWorld, _pal: Palette2D, time: number): void {
    drawGalleryVfxRow(stage, w, time);
  }
}
