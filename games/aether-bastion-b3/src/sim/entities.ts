import { clamp, normalizeSafe2D, resolveTelegraphSec } from '@engine';
import {
  ARENA_CX,
  ARENA_CY,
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  CORE_RADIUS,
  ENEMY_SPECS,
  PORTAL_ANCHORS,
  getWavePlan,
} from '../content/catalog.ts';
import type { BastionEvent, BastionWorld, EnemyArchetype, EnemyEntity, PickupKind } from './types.ts';

export interface SimRng {
  next(): number;
  range(min: number, max: number): number;
  int(min: number, max: number): number;
}

export function allocId(w: BastionWorld, prefix: string): string {
  w.nextId += 1;
  return `${prefix}-${w.nextId}`;
}

export function spawnEnemy(
  w: BastionWorld,
  kind: EnemyArchetype,
  x: number,
  y: number,
  hpScale: number,
  rng: SimRng,
): EnemyEntity {
  const spec = ENEMY_SPECS[kind];
  const maxHp = Math.round(spec.hp * hpScale);
  const e: EnemyEntity = {
    id: allocId(w, kind),
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: Math.atan2(ARENA_CY - y, ARENA_CX - x),
    hp: maxHp,
    maxHp,
    radius: spec.visualRadius,
    shieldBrokenTimer: 0,
    attackCd: 0.7 + rng.range(0, 0.75),
    telegraphTimer: 0,
    telegraphDuration: resolveTelegraphSec(spec.telegraphBaseSec, 'action-survivor'),
    telegraphKind: 'none',
    telegraphTargetX: x,
    telegraphTargetY: y,
    lungeTimer: 0,
    lungeVx: 0,
    lungeVy: 0,
    hitFlash: 0,
    animPhase: rng.range(0, Math.PI * 2),
    stride: 0,
    isBoss: kind === 'warden',
  };
  w.enemies.push(e);
  return e;
}

export function spawnPickup(
  w: BastionWorld,
  kind: PickupKind,
  x: number,
  y: number,
  value: number,
  rng: SimRng,
): void {
  const ang = rng.range(0, Math.PI * 2);
  const spd = rng.range(28, 62);
  w.pickups.push({
    id: allocId(w, kind),
    kind,
    x: clamp(x, ARENA_MIN_X + 22, ARENA_MAX_X - 22),
    y: clamp(y, ARENA_MIN_Y + 22, ARENA_MAX_Y - 22),
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    value,
    life: 16,
    phase: rng.range(0, Math.PI * 2),
  });
}

export function spawnWaveSquad(
  w: BastionWorld,
  count: number,
  rng: SimRng,
  events: BastionEvent[],
): void {
  const plan = getWavePlan(w.wave);
  const anchorIdx = rng.int(0, PORTAL_ANCHORS.length - 1);
  const anchor = PORTAL_ANCHORS[anchorIdx] ?? PORTAL_ANCHORS[0]!;
  w.portals.push({
    id: allocId(w, 'portal'),
    x: anchor.x,
    y: anchor.y,
    life: 1.55,
    maxLife: 1.55,
  });
  events.push({ kind: 'portal-open', x: anchor.x, y: anchor.y });

  for (let i = 0; i < count; i += 1) {
    if (w.waveSpawned >= w.waveQuota && !(plan.hasBoss && !w.bossSpawnedThisWave)) break;
    let kind: EnemyArchetype = 'wisp';
    if (plan.hasBoss && !w.bossSpawnedThisWave && w.waveSpawned >= 3) {
      kind = 'warden';
      w.bossSpawnedThisWave = true;
    } else {
      const roll = rng.next();
      if (roll < plan.weights.wisp) kind = 'wisp';
      else if (roll < plan.weights.wisp + plan.weights.sentinel) kind = 'sentinel';
      else kind = 'mortar';
    }
    const spreadAng = (i / Math.max(1, count)) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const dist = i === 0 ? 6 : 22 + rng.range(0, 14);
    const sx = clamp(anchor.x + Math.cos(spreadAng) * dist, ARENA_MIN_X + 24, ARENA_MAX_X - 24);
    const sy = clamp(anchor.y + Math.sin(spreadAng) * dist, ARENA_MIN_Y + 24, ARENA_MAX_Y - 24);
    spawnEnemy(w, kind, sx, sy, plan.hpScale, rng);
    w.waveSpawned += 1;
  }
}

export function damageEnemy(
  w: BastionWorld,
  e: EnemyEntity,
  rawDamage: number,
  hitAngle: number,
  bypassShield: boolean,
  rng: SimRng,
  events: BastionEvent[],
): boolean {
  const spec = ENEMY_SPECS[e.kind];
  let shielded = false;
  let dmg = rawDamage;
  if (spec.hasFrontShield && e.shieldBrokenTimer <= 0 && !bypassShield) {
    const incomingAngle = hitAngle + Math.PI;
    const diff = Math.abs(Math.atan2(Math.sin(incomingAngle - e.facing), Math.cos(incomingAngle - e.facing)));
    if (diff < 1.12) {
      shielded = true;
      dmg = Math.max(5, Math.round(rawDamage * 0.28));
    }
  }
  if (bypassShield && spec.hasFrontShield) {
    e.shieldBrokenTimer = 2.6;
  }

  const crit = bypassShield || (!shielded && rawDamage >= 40);
  e.hp -= dmg;
  e.hitFlash = 0.14;
  const lethal = e.hp <= 0;
  events.push({
    kind: 'enemy-hit',
    targetId: e.id,
    x: e.x,
    y: e.y,
    damage: dmg,
    shielded,
    lethal,
    angle: hitAngle,
    crit,
  });

  if (lethal) {
    w.kills += 1;
    w.waveKilled += 1;
    w.combo = Math.min(8, w.combo + 1);
    w.comboTimer = 4.2;
    const mult = 1 + (w.combo - 1) * 0.25;
    const scoreGain = Math.round(spec.score * mult);
    w.score += scoreGain;
    w.overdrive = clamp(w.overdrive + spec.overdriveGain, 0, 100);
    events.push({
      kind: 'enemy-kill',
      x: e.x,
      y: e.y,
      score: scoreGain,
      isBoss: e.isBoss,
      kindName: e.kind,
    });
    const shardCount = e.isBoss ? 5 : e.kind === 'wisp' ? 1 : 2;
    for (let i = 0; i < shardCount; i += 1) {
      spawnPickup(w, 'shard', e.x, e.y, e.isBoss ? 45 : 25, rng);
    }
    if (e.isBoss || (w.hp < w.maxHp * 0.72 && rng.next() < 0.22)) {
      spawnPickup(w, 'mend', e.x, e.y, e.isBoss ? 28 : 16, rng);
    }
  }
  return lethal;
}

export function stepEnemiesAI(
  w: BastionWorld,
  dt: number,
  rng: SimRng,
  events: BastionEvent[],
): void {
  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i]!;
    const spec = ENEMY_SPECS[e.kind];
    e.animPhase += dt * 5.2;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.shieldBrokenTimer > 0) e.shieldBrokenTimer = Math.max(0, e.shieldBrokenTimer - dt);
    if (e.attackCd > 0) e.attackCd = Math.max(0, e.attackCd - dt);

    // Choose target: wisps alternate hero/core, sentinels/wardens pressure hero or core
    const distHero = Math.hypot(w.px - e.x, w.py - e.y);
    const distCore = Math.hypot(ARENA_CX - e.x, ARENA_CY - e.y);
    const preferCore = e.kind === 'wisp' && distCore < distHero * 0.85;
    const tx = preferCore ? ARENA_CX : w.px;
    const ty = preferCore ? ARENA_CY : w.py;
    const distTarget = Math.hypot(tx - e.x, ty - e.y);
    const dir = normalizeSafe2D(tx - e.x, ty - e.y);

    // Active lunge motion
    if (e.lungeTimer > 0) {
      e.lungeTimer = Math.max(0, e.lungeTimer - dt);
      e.x += e.lungeVx * dt;
      e.y += e.lungeVy * dt;
      e.stride += dt * 16;
      e.x = clamp(e.x, ARENA_MIN_X + e.radius, ARENA_MAX_X - e.radius);
      e.y = clamp(e.y, ARENA_MIN_Y + e.radius, ARENA_MAX_Y - e.radius);
      continue;
    }

    // Active telegraph windup
    if (e.telegraphTimer > 0) {
      e.telegraphTimer -= dt;
      e.vx *= 0.82;
      e.vy *= 0.82;
      if (e.telegraphTimer <= 0) {
        executeEnemyAttack(w, e, spec.damage, rng, events);
        e.telegraphKind = 'none';
        e.attackCd = spec.attackCooldown;
      }
      continue;
    }

    // Separation force
    let sepX = 0;
    let sepY = 0;
    for (let j = 0; j < w.enemies.length; j += 1) {
      if (i === j) continue;
      const o = w.enemies[j]!;
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const d = Math.hypot(dx, dy);
      const minD = e.radius + o.radius + 10;
      if (d > 0.01 && d < minD) {
        const push = (minD - d) / minD;
        sepX += (dx / d) * push * 130;
        sepY += (dy / d) * push * 130;
      }
    }

    const desiredDist = e.kind === 'mortar' ? 210 : e.kind === 'warden' ? 165 : 28;
    let moveMult = 1;
    if (distTarget < desiredDist * 0.85 && (e.kind === 'mortar' || e.kind === 'warden')) {
      moveMult = -0.45;
    } else if (distTarget < desiredDist) {
      moveMult = 0.25;
    }

    const strafeSign = (i % 2 === 0 ? 1 : -1) * (e.kind === 'warden' ? 0.55 : e.kind === 'wisp' ? 0.32 : 0.15);
    const goalVx = (dir.x * moveMult - dir.y * strafeSign) * spec.speed + sepX;
    const goalVy = (dir.y * moveMult + dir.x * strafeSign) * spec.speed + sepY;
    e.vx += (goalVx - e.vx) * Math.min(1, dt * 6.5);
    e.vy += (goalVy - e.vy) * Math.min(1, dt * 6.5);
    e.x = clamp(e.x + e.vx * dt, ARENA_MIN_X + e.radius, ARENA_MAX_X - e.radius);
    e.y = clamp(e.y + e.vy * dt, ARENA_MIN_Y + e.radius, ARENA_MAX_Y - e.radius);
    e.stride += Math.hypot(e.vx, e.vy) * dt * 0.12;
    e.facing = Math.atan2(ty - e.y, tx - e.x);

    // Keep out of core interior
    const cdx = e.x - ARENA_CX;
    const cdy = e.y - ARENA_CY;
    const cd = Math.hypot(cdx, cdy);
    const minCoreD = CORE_RADIUS + e.radius + 2;
    if (cd > 0.01 && cd < minCoreD) {
      e.x = ARENA_CX + (cdx / cd) * minCoreD;
      e.y = ARENA_CY + (cdy / cd) * minCoreD;
    }

    // Begin telegraphed attack when in range
    if (e.attackCd <= 0 && distTarget <= spec.attackRange) {
      const dur = resolveTelegraphSec(spec.telegraphBaseSec, 'action-survivor');
      e.telegraphDuration = dur;
      e.telegraphTimer = dur;
      e.telegraphTargetX = clamp(tx + w.vx * 0.22, ARENA_MIN_X + 36, ARENA_MAX_X - 36);
      e.telegraphTargetY = clamp(ty + w.vy * 0.22, ARENA_MIN_Y + 36, ARENA_MAX_Y - 36);
      if (e.kind === 'wisp') {
        e.telegraphKind = 'lunge';
      } else if (e.kind === 'sentinel') {
        e.telegraphKind = 'slam';
        const hid = allocId(w, 'haz');
        w.hazards.push({
          id: hid,
          kind: 'sentinel-slam',
          x: e.x + Math.cos(e.facing) * 26,
          y: e.y + Math.sin(e.facing) * 26,
          radius: 52,
          elapsed: 0,
          duration: dur,
          damage: spec.damage,
          ownerId: e.id,
        });
        events.push({
          kind: 'telegraph',
          hazardId: hid,
          hazardKind: 'sentinel-slam',
          x: e.x + Math.cos(e.facing) * 26,
          y: e.y + Math.sin(e.facing) * 26,
          radius: 52,
          duration: dur,
        });
      } else if (e.kind === 'mortar') {
        e.telegraphKind = 'mortar';
        const hid = allocId(w, 'haz');
        w.hazards.push({
          id: hid,
          kind: 'mortar-ring',
          x: e.telegraphTargetX,
          y: e.telegraphTargetY,
          radius: 58,
          elapsed: 0,
          duration: dur,
          damage: spec.damage,
          ownerId: e.id,
        });
        // Launch visible mortar shell synced 1:1 with countdown
        w.projectiles.push({
          id: allocId(w, 'mortar-shell'),
          kind: 'mortar',
          friendly: false,
          x: e.x,
          y: e.y,
          vx: (e.telegraphTargetX - e.x) / dur,
          vy: (e.telegraphTargetY - e.y) / dur,
          angle: Math.atan2(e.telegraphTargetY - e.y, e.telegraphTargetX - e.x),
          radius: 9,
          damage: 0,
          life: dur,
          maxLife: dur,
          startX: e.x,
          startY: e.y,
          targetX: e.telegraphTargetX,
          targetY: e.telegraphTargetY,
        });
        events.push({
          kind: 'telegraph',
          hazardId: hid,
          hazardKind: 'mortar-ring',
          x: e.telegraphTargetX,
          y: e.telegraphTargetY,
          radius: 58,
          duration: dur,
        });
      } else {
        e.telegraphKind = 'storm';
        for (let k = 0; k < 2; k += 1) {
          const sx = clamp(
            (k === 0 ? w.px : ARENA_CX) + rng.range(-48, 48),
            ARENA_MIN_X + 44,
            ARENA_MAX_X - 44,
          );
          const sy = clamp(
            (k === 0 ? w.py : ARENA_CY) + rng.range(-48, 48),
            ARENA_MIN_Y + 44,
            ARENA_MAX_Y - 44,
          );
          const hid = allocId(w, 'haz');
          w.hazards.push({
            id: hid,
            kind: 'warden-strike',
            x: sx,
            y: sy,
            radius: 54,
            elapsed: 0,
            duration: dur,
            damage: spec.damage,
            ownerId: e.id,
          });
          events.push({
            kind: 'telegraph',
            hazardId: hid,
            hazardKind: 'warden-strike',
            x: sx,
            y: sy,
            radius: 54,
            duration: dur,
          });
        }
      }
    }
  }
}

function executeEnemyAttack(
  w: BastionWorld,
  e: EnemyEntity,
  damage: number,
  _rng: SimRng,
  _events: BastionEvent[],
): void {
  if (e.telegraphKind === 'lunge') {
    const dir = normalizeSafe2D(e.telegraphTargetX - e.x, e.telegraphTargetY - e.y);
    e.lungeTimer = 0.24;
    e.lungeVx = dir.x * 340;
    e.lungeVy = dir.y * 340;
  } else if (e.telegraphKind === 'storm') {
    const count = 5;
    const base = e.facing;
    for (let k = 0; k < count; k += 1) {
      const ang = base + (k - 2) * 0.26;
      w.projectiles.push({
        id: allocId(w, 'worb'),
        kind: 'warden-orb',
        friendly: false,
        x: e.x + Math.cos(ang) * 24,
        y: e.y + Math.sin(ang) * 24,
        vx: Math.cos(ang) * 215,
        vy: Math.sin(ang) * 215,
        angle: ang,
        radius: 8,
        damage: Math.round(damage * 0.7),
        life: 2.2,
        maxLife: 2.2,
        startX: e.x,
        startY: e.y,
        targetX: e.x,
        targetY: e.y,
      });
    }
  }
}
