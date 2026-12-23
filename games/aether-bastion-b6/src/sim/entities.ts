import { clamp, dist2D, normalizeSafe2D, type SimTickContext } from '@engine';
import {
  CORE_POS,
  CORE_RADIUS,
  DECK,
  ENEMY_SPECS,
  HERO_CFG,
  HITBOX_GENEROSITY,
  RIFT_ANCHORS,
  type EnemyKind,
} from '../content/catalog.js';
import type { AetherEvent, AetherWorld, EnemyEntity, PickupEntity } from './types.js';

export function nextId(world: AetherWorld, prefix: string): string {
  world.nextEntitySeq += 1;
  return `${prefix}-${world.nextEntitySeq}`;
}

export function clampToDeck(x: number, y: number, pad: number = DECK.inset): { x: number; y: number } {
  return {
    x: clamp(x, DECK.minX + pad, DECK.maxX - pad),
    y: clamp(y, DECK.minY + pad, DECK.maxY - pad),
  };
}

export function queueSpawnPortal(
  world: AetherWorld,
  kind: EnemyKind,
  ctx: SimTickContext<AetherEvent>,
): void {
  const idx = ctx.rng.int(0, RIFT_ANCHORS.length - 1);
  const [ax, ay] = RIFT_ANCHORS[idx]!;
  const jitterX = ctx.rng.range(-26, 26);
  const jitterY = ctx.rng.range(-22, 22);
  const pos = clampToDeck(ax + jitterX, ay + jitterY, 26);
  const id = nextId(world, 'portal');
  world.portals.push({
    id,
    x: pos.x,
    y: pos.y,
    kind,
    elapsed: 0,
    duration: kind === 'warden' ? 0.95 : 0.72,
  });
  ctx.emit({ type: 'portalOpen', id, x: pos.x, y: pos.y, kind });
}

export function materializeEnemy(world: AetherWorld, kind: EnemyKind, x: number, y: number): EnemyEntity {
  const spec = ENEMY_SPECS[kind];
  const maxHp = Math.round(spec.baseHp + (world.wave - 1) * spec.hpPerWave);
  const facing = Math.atan2(CORE_POS.y - y, CORE_POS.x - x);
  const enemy: EnemyEntity = {
    id: nextId(world, kind),
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    facing,
    hp: maxHp,
    maxHp,
    radius: spec.radius,
    phase: 'chase',
    phaseTimer: 0,
    telegraphMax: Math.max(world.minTelegraphSec, spec.baseTelegraphSec),
    attackCd: 0.75 + (world.nextEntitySeq % 5) * 0.16,
    attackStyle: kind === 'wisp' ? 'lunge' : kind === 'sentinel' ? 'lance' : kind === 'brute' ? 'mortar' : 'barrage',
    targetX: CORE_POS.x,
    targetY: CORE_POS.y,
    hitFlash: 0,
    animPhase: (world.nextEntitySeq * 1.17) % (Math.PI * 2),
    shieldFlash: 0,
  };
  world.enemies.push(enemy);
  return enemy;
}

export function isHitShielded(enemy: EnemyEntity, impactAngle: number): boolean {
  if (!ENEMY_SPECS[enemy.kind].hasFrontShield) return false;
  // Attack comes from opposite of impactAngle (from projectile heading into enemy)
  const incomingFrom = impactAngle + Math.PI;
  let diff = incomingFrom - enemy.facing;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) < 1.05;
}

export function damageEnemy(
  world: AetherWorld,
  enemy: EnemyEntity,
  rawDamage: number,
  angle: number,
  bypassShield: boolean,
  crit: boolean,
  ctx: SimTickContext<AetherEvent>,
): boolean {
  if (enemy.hp <= 0) return false;
  const shielded = !bypassShield && isHitShielded(enemy, angle);
  const dmg = Math.max(4, Math.round(shielded ? rawDamage * 0.4 : rawDamage));
  enemy.hp = Math.max(0, enemy.hp - dmg);
  enemy.hitFlash = 0.14;
  if (shielded) enemy.shieldFlash = 0.26;
  const lethal = enemy.hp <= 0;

  ctx.emit({
    type: 'hit',
    targetId: enemy.id,
    x: enemy.x,
    y: enemy.y,
    angle,
    damage: dmg,
    shielded,
    crit,
    lethal,
  });

  if (lethal) {
    handleEnemyDeath(world, enemy, ctx);
  }
  return lethal;
}

export function handleEnemyDeath(
  world: AetherWorld,
  enemy: EnemyEntity,
  ctx: SimTickContext<AetherEvent>,
): void {
  const spec = ENEMY_SPECS[enemy.kind];
  world.kills += 1;
  world.combo = Math.min(25, world.combo + 1);
  world.comboTimer = 4.2;
  const mult = 1 + Math.min(1.5, (world.combo - 1) * 0.08);
  const gainedScore = Math.round(spec.score * mult);
  world.score += gainedScore;
  world.hero.overdrive = clamp(world.hero.overdrive + spec.overdriveGain, 0, HERO_CFG.overdriveMax);

  ctx.emit({
    type: 'enemyKilled',
    id: enemy.id,
    kind: enemy.kind,
    x: enemy.x,
    y: enemy.y,
    score: gainedScore,
  });

  // Drop warm gold Aether Shards
  for (let i = 0; i < spec.shardCount; i++) {
    const a = ctx.rng.angle();
    const spd = ctx.rng.range(45, 105);
    const pickup: PickupEntity = {
      id: nextId(world, 'shard'),
      kind: 'shard',
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      value: 25,
      life: 16,
      bobPhase: ctx.rng.range(0, Math.PI * 2),
    };
    world.pickups.push(pickup);
  }

  // Drop emerald Mend Orb (boosted chance if Hero or Core hurt)
  const hurtBoost =
    world.hero.hp < world.hero.maxHp * 0.65 || world.core.hp < world.core.maxHp * 0.72 ? 0.22 : 0;
  if (ctx.rng.chance(Math.min(1, spec.mendChance + hurtBoost))) {
    const a = ctx.rng.angle();
    world.pickups.push({
      id: nextId(world, 'mend'),
      kind: 'mend',
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(a) * 62,
      vy: Math.sin(a) * 62,
      value: 18,
      life: 18,
      bobPhase: ctx.rng.range(0, Math.PI * 2),
    });
  }
}

export function hurtHero(world: AetherWorld, rawDamage: number, ctx: SimTickContext<AetherEvent>): void {
  const hero = world.hero;
  if (ctx.godMode || hero.iframeTimer > 0 || hero.dashTimer > 0) return;
  const shielded = hero.shieldTimer > 0;
  const dmg = shielded ? Math.max(2, Math.round(rawDamage * 0.25)) : rawDamage;
  hero.hp = Math.max(0, hero.hp - dmg);
  hero.iframeTimer = HERO_CFG.hurtIframes;
  hero.hitFlash = 0.22;
  if (!shielded) world.combo = Math.max(1, Math.floor(world.combo * 0.6));
  ctx.emit({ type: 'heroHit', x: hero.x, y: hero.y, damage: dmg, shielded });
  if (hero.hp <= 0 && world.outcome === 'playing') {
    world.outcome = 'lost';
    world.lossReason = 'hero';
    ctx.emit({ type: 'gameOver', reason: 'hero', score: world.score, wave: world.wave });
  }
}

export function hurtCore(world: AetherWorld, rawDamage: number, ctx: SimTickContext<AetherEvent>): void {
  if (ctx.godMode) return;
  const dmg = world.hero.shieldTimer > 0 ? Math.max(2, Math.round(rawDamage * 0.45)) : rawDamage;
  world.core.hp = Math.max(0, world.core.hp - dmg);
  world.core.hitFlash = 0.26;
  ctx.emit({ type: 'coreHit', x: world.core.x, y: world.core.y, damage: dmg });
  if (world.core.hp <= 0 && world.outcome === 'playing') {
    world.outcome = 'lost';
    world.lossReason = 'core';
    ctx.emit({ type: 'gameOver', reason: 'core', score: world.score, wave: world.wave });
  }
}

export function stepEnemies(world: AetherWorld, dt: number, ctx: SimTickContext<AetherEvent>): void {
  const hero = world.hero;
  const core = world.core;

  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const spec = ENEMY_SPECS[e.kind];
    e.animPhase += dt * (e.kind === 'wisp' ? 7.5 : e.kind === 'brute' ? 5.2 : 4.2);
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.shieldFlash = Math.max(0, e.shieldFlash - dt);
    e.attackCd = Math.max(0, e.attackCd - dt);

    const distHero = dist2D(e.x, e.y, hero.x, hero.y);
    const distCore = dist2D(e.x, e.y, core.x, core.y);
    const preferCore = e.kind !== 'wisp' ? distCore < distHero + 30 : distCore < distHero - 25;
    const tx = preferCore ? core.x : hero.x;
    const ty = preferCore ? core.y : hero.y;
    const distTarget = preferCore ? distCore : distHero;

    if (e.phase === 'chase') {
      const dir = normalizeSafe2D(tx - e.x, ty - e.y);
      e.facing = Math.atan2(dir.y, dir.x);
      // Soft separation between enemies
      let sepX = 0;
      let sepY = 0;
      for (const other of world.enemies) {
        if (other === e || other.hp <= 0) continue;
        const d = dist2D(e.x, e.y, other.x, other.y);
        const minSep = e.radius + other.radius + 8;
        if (d > 0.01 && d < minSep) {
          const push = (minSep - d) / minSep;
          sepX += ((e.x - other.x) / d) * push * 130;
          sepY += ((e.y - other.y) / d) * push * 130;
        }
      }
      const moveFactor = distTarget > spec.preferredRange * 0.84 ? 1 : distTarget < spec.preferredRange * 0.52 ? -0.35 : 0.2;
      const strafe = e.kind === 'warden' ? Math.sin(e.animPhase * 0.55) * 0.55 : 0;
      e.vx = dir.x * spec.speed * moveFactor - dir.y * spec.speed * strafe + sepX;
      e.vy = dir.y * spec.speed * moveFactor + dir.x * spec.speed * strafe + sepY;
      const nextPos = clampToDeck(e.x + e.vx * dt, e.y + e.vy * dt, e.radius + 6);
      e.x = nextPos.x;
      e.y = nextPos.y;

      if (e.attackCd <= 0 && distTarget <= spec.preferredRange + 85) {
        e.phase = 'telegraph';
        const tele = Math.max(world.minTelegraphSec, spec.baseTelegraphSec);
        e.telegraphMax = tele;
        e.phaseTimer = tele;
        e.targetX = tx;
        e.targetY = ty;
        e.facing = Math.atan2(ty - e.y, tx - e.x);

        if (e.kind === 'warden') {
          e.attackStyle = e.attackStyle === 'barrage' ? 'rift' : 'barrage';
          if (e.attackStyle === 'rift') {
            e.telegraphMax = Math.max(world.minTelegraphSec, 0.90);
            e.phaseTimer = e.telegraphMax;
            spawnWardenRifts(world, e, tx, ty, ctx);
          }
        } else if (e.kind === 'brute') {
          e.attackStyle = 'mortar';
          const hPos = clampToDeck(tx + ctx.rng.range(-24, 24), ty + ctx.rng.range(-24, 24), 38);
          const hid = nextId(world, 'mortar');
          world.hazards.push({
            id: hid,
            sourceId: e.id,
            kind: 'mortar',
            x: hPos.x,
            y: hPos.y,
            originX: e.x,
            originY: e.y,
            radius: 52,
            elapsed: 0,
            duration: tele,
            damage: spec.damage,
          });
          ctx.emit({ type: 'hazardTelegraph', id: hid, x: hPos.x, y: hPos.y, radius: 52, duration: tele, kind: 'mortar' });
        }
      }
    } else if (e.phase === 'telegraph') {
      e.vx *= 0.82;
      e.vy *= 0.82;
      e.phaseTimer -= dt;
      if (e.phaseTimer <= 0) {
        executeEnemyAttack(world, e, ctx);
      }
    } else if (e.phase === 'lunge') {
      e.phaseTimer -= dt;
      const nextPos = clampToDeck(e.x + e.vx * dt, e.y + e.vy * dt, e.radius + 6);
      e.x = nextPos.x;
      e.y = nextPos.y;
      if (dist2D(e.x, e.y, hero.x, hero.y) < e.radius + HERO_CFG.hurtRadius) {
        hurtHero(world, spec.damage, ctx);
      }
      if (dist2D(e.x, e.y, core.x, core.y) < e.radius + CORE_RADIUS) {
        hurtCore(world, spec.damage, ctx);
        e.phaseTimer = 0;
      }
      if (e.phaseTimer <= 0) {
        e.phase = 'recover';
        e.phaseTimer = 0.32;
      }
    } else {
      e.vx *= 0.85;
      e.vy *= 0.85;
      e.phaseTimer -= dt;
      if (e.phaseTimer <= 0) {
        e.phase = 'chase';
      }
    }

    // Prevent sitting directly on top of Sanctuary Core
    const dc = dist2D(e.x, e.y, core.x, core.y);
    const minCore = CORE_RADIUS + e.radius + 4;
    if (dc > 0.01 && dc < minCore) {
      e.x = core.x + ((e.x - core.x) / dc) * minCore;
      e.y = core.y + ((e.y - core.y) / dc) * minCore;
    }
  }
}

function spawnWardenRifts(
  world: AetherWorld,
  boss: EnemyEntity,
  tx: number,
  ty: number,
  ctx: SimTickContext<AetherEvent>,
): void {
  const dur = Math.max(world.minTelegraphSec, 0.92);
  const offsets: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [82, -44],
    [-78, 48],
  ];
  for (const [ox, oy] of offsets) {
    const pos = clampToDeck(tx + ox, ty + oy, 42);
    const id = nextId(world, 'rift');
    world.hazards.push({
      id,
      sourceId: boss.id,
      kind: 'rift',
      x: pos.x,
      y: pos.y,
      originX: boss.x,
      originY: boss.y,
      radius: 48,
      elapsed: 0,
      duration: dur,
      damage: ENEMY_SPECS.warden.damage,
    });
    ctx.emit({ type: 'hazardTelegraph', id, x: pos.x, y: pos.y, radius: 48, duration: dur, kind: 'rift' });
  }
}

function executeEnemyAttack(world: AetherWorld, e: EnemyEntity, ctx: SimTickContext<AetherEvent>): void {
  const spec = ENEMY_SPECS[e.kind];
  e.attackCd = spec.attackCooldown * ctx.rng.range(0.88, 1.14);

  if (e.kind === 'wisp') {
    const dir = normalizeSafe2D(e.targetX - e.x, e.targetY - e.y);
    e.vx = dir.x * 360;
    e.vy = dir.y * 360;
    e.phase = 'lunge';
    e.phaseTimer = 0.30;
    return;
  }

  if (e.kind === 'sentinel') {
    const baseA = Math.atan2(e.targetY - e.y, e.targetX - e.x);
    for (const spread of [-0.14, 0.14]) {
      const a = baseA + spread;
      world.projectiles.push({
        id: nextId(world, 'lance'),
        owner: 'enemy',
        kind: 'lance',
        x: e.x + Math.cos(a) * (e.radius + 6),
        y: e.y + Math.sin(a) * (e.radius + 6),
        vx: Math.cos(a) * 265,
        vy: Math.sin(a) * 265,
        radius: 6,
        damage: spec.damage,
        life: 2.4,
        maxLife: 2.4,
      });
    }
  } else if (e.kind === 'warden' && e.attackStyle === 'barrage') {
    const baseA = Math.atan2(e.targetY - e.y, e.targetX - e.x);
    const bolts = 6;
    for (let i = 0; i < bolts; i++) {
      const a = baseA + (i * Math.PI * 2) / bolts;
      world.projectiles.push({
        id: nextId(world, 'worb'),
        owner: 'enemy',
        kind: 'wardenOrb',
        x: e.x + Math.cos(a) * (e.radius + 8),
        y: e.y + Math.sin(a) * (e.radius + 8),
        vx: Math.cos(a) * 225,
        vy: Math.sin(a) * 225,
        radius: 7,
        damage: spec.damage,
        life: 2.8,
        maxLife: 2.8,
      });
    }
  }

  e.phase = 'recover';
  e.phaseTimer = 0.28;
}

export function stepProjectilesAndHazards(
  world: AetherWorld,
  dt: number,
  ctx: SimTickContext<AetherEvent>,
): void {
  const hero = world.hero;
  const core = world.core;

  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const p = world.projectiles[i]!;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    let remove =
      p.life <= 0 ||
      p.x < DECK.minX - 24 ||
      p.x > DECK.maxX + 24 ||
      p.y < DECK.minY - 24 ||
      p.y > DECK.maxY + 24;

    if (!remove && p.owner === 'hero') {
      for (const e of world.enemies) {
        if (e.hp <= 0) continue;
        const hitR = e.radius * HITBOX_GENEROSITY + p.radius;
        if (dist2D(p.x, p.y, e.x, e.y) <= hitR) {
          const angle = Math.atan2(p.vy, p.vx);
          const crit = world.combo >= 8 && (world.tick + i) % 4 === 0;
          damageEnemy(world, e, crit ? p.damage * 1.4 : p.damage, angle, false, crit, ctx);
          remove = true;
          break;
        }
      }
    } else if (!remove && p.owner === 'enemy') {
      if (dist2D(p.x, p.y, hero.x, hero.y) <= HERO_CFG.hurtRadius + p.radius) {
        hurtHero(world, p.damage, ctx);
        remove = true;
      } else if (dist2D(p.x, p.y, core.x, core.y) <= CORE_RADIUS + p.radius) {
        hurtCore(world, p.damage, ctx);
        remove = true;
      }
    }

    if (remove) world.projectiles.splice(i, 1);
  }

  for (let i = world.hazards.length - 1; i >= 0; i--) {
    const hz = world.hazards[i]!;
    hz.elapsed += dt;
    if (hz.elapsed >= hz.duration) {
      ctx.emit({ type: 'hazardImpact', x: hz.x, y: hz.y, radius: hz.radius, kind: hz.kind });
      if (dist2D(hz.x, hz.y, hero.x, hero.y) <= hz.radius + HERO_CFG.hurtRadius * 0.7) {
        hurtHero(world, hz.damage, ctx);
      }
      if (dist2D(hz.x, hz.y, core.x, core.y) <= hz.radius + CORE_RADIUS * 0.8) {
        hurtCore(world, hz.damage, ctx);
      }
      world.hazards.splice(i, 1);
    }
  }
}
