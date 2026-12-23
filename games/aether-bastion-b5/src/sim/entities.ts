import { clamp, dist2D, normalizeSafe2D, resolveTelegraphSec, type RngInterface } from '@engine';
import {
  CORE_POS,
  DECK,
  ENEMY_SPECS,
  PLAYER_CFG,
  type EnemyKind,
} from '../content/catalog';
import type {
  EnemyState,
  HazardState,
  PickupState,
  PlayerState,
  PortalState,
  ProjectileState,
  SimEvent,
  WorldState,
} from './types';

export function createInitialPlayer(): PlayerState {
  return {
    x: DECK.cx,
    y: DECK.cy + 94,
    vx: 0,
    vy: 0,
    aimAngle: -Math.PI * 0.5,
    hp: PLAYER_CFG.maxHp,
    maxHp: PLAYER_CFG.maxHp,
    energy: PLAYER_CFG.startEnergy,
    maxEnergy: PLAYER_CFG.maxEnergy,
    fireCd: 0,
    slashCd: 0,
    slashVisTimer: 0,
    slashAngle: -Math.PI * 0.5,
    dashCd: 0,
    dashTimer: 0,
    dashDirX: 0,
    dashDirY: -1,
    iframeTimer: 0,
    shieldTimer: 0,
    mendTimer: 0,
    hitFlash: 0,
    walkPhase: 0,
  };
}

export function spawnPortal(
  world: WorldState,
  kind: EnemyKind,
  rng: RngInterface,
  emit: (ev: SimEvent) => void,
): PortalState {
  const edge = rng.int(0, 3);
  const pad = 42;
  let x: number = DECK.cx;
  let y: number = DECK.cy;
  if (edge === 0) {
    x = rng.range(DECK.minX + pad, DECK.maxX - pad);
    y = DECK.minY + pad;
  } else if (edge === 1) {
    x = rng.range(DECK.minX + pad, DECK.maxX - pad);
    y = DECK.maxY - pad;
  } else if (edge === 2) {
    x = DECK.minX + pad;
    y = rng.range(DECK.minY + pad, DECK.maxY - pad);
  } else {
    x = DECK.maxX - pad;
    y = rng.range(DECK.minY + pad, DECK.maxY - pad);
  }
  const portal: PortalState = {
    id: world.nextEntityId++,
    x,
    y,
    timer: 0.72,
    duration: 0.72,
    pendingKind: kind,
    spawned: false,
  };
  world.portals.push(portal);
  emit({ type: 'portal_open', x, y });
  return portal;
}

export function createEnemyFromPortal(world: WorldState, portal: PortalState): EnemyState {
  const spec = ENEMY_SPECS[portal.pendingKind];
  const hp = Math.round(spec.baseHp + (world.wave - 1) * spec.hpPerWave);
  const dir = normalizeSafe2D(CORE_POS.x - portal.x, CORE_POS.y - portal.y);
  return {
    id: world.nextEntityId++,
    kind: portal.pendingKind,
    x: portal.x,
    y: portal.y,
    vx: 0,
    vy: 0,
    facing: Math.atan2(dir.y, dir.x),
    hp,
    maxHp: hp,
    radius: spec.radius,
    hitRadius: spec.hitRadius,
    aiTimer: 0,
    attackCd: 0.55,
    telegraphTimer: 0,
    telegraphDuration: resolveTelegraphSec(spec.telegraphSec),
    telegraphTargetX: CORE_POS.x,
    telegraphTargetY: CORE_POS.y,
    telegraphType: 'none',
    hitFlash: 0,
    stunTimer: 0,
    animPhase: (portal.id * 1.37) % (Math.PI * 2),
  };
}

export function spawnBolt(
  world: WorldState,
  x: number,
  y: number,
  angle: number,
  emit: (ev: SimEvent) => void,
): ProjectileState {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const muzzleX = x + cos * 26;
  const muzzleY = y + sin * 26;
  const proj: ProjectileState = {
    id: world.nextEntityId++,
    x: muzzleX,
    y: muzzleY,
    vx: cos * PLAYER_CFG.boltSpeed,
    vy: sin * PLAYER_CFG.boltSpeed,
    angle,
    radius: 7,
    damage: PLAYER_CFG.boltDamage + Math.floor((world.wave - 1) * 1.4),
    life: 1.05,
    maxLife: 1.05,
    pierce: world.player.shieldTimer > 0 ? 1 : 0,
  };
  world.projectiles.push(proj);
  emit({ type: 'muzzle', x: muzzleX, y: muzzleY, angle });
  return proj;
}

export function spawnHazard(
  world: WorldState,
  x: number,
  y: number,
  radius: number,
  telegraphBase: number,
  damage: number,
  kind: 'mortar' | 'boss_ring',
  emit: (ev: SimEvent) => void,
): HazardState {
  const duration = resolveTelegraphSec(telegraphBase);
  const clampedX = clamp(x, DECK.minX + 36, DECK.maxX - 36);
  const clampedY = clamp(y, DECK.minY + 36, DECK.maxY - 36);
  const hazard: HazardState = {
    id: world.nextEntityId++,
    x: clampedX,
    y: clampedY,
    radius,
    timer: duration,
    duration,
    damage,
    kind,
  };
  world.hazards.push(hazard);
  emit({ type: 'telegraph', x: clampedX, y: clampedY, radius, duration, kind });
  return hazard;
}

export function dropLoot(world: WorldState, enemy: EnemyState, rng: RngInterface): void {
  const spec = ENEMY_SPECS[enemy.kind];
  if (world.pickups.length < 10) {
    for (let i = 0; i < spec.shardDrop; i++) {
      const a = rng.angle();
      const spd = rng.range(45, 95);
      const p: PickupState = {
        id: world.nextEntityId++,
        kind: 'shard',
        x: enemy.x,
        y: enemy.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 9.5,
        value: 35,
      };
      world.pickups.push(p);
    }
  }
  const lowVitals = world.player.hp < world.player.maxHp * 0.72 || world.coreHp < world.coreMaxHp * 0.75;
  const chance = lowVitals ? Math.min(0.85, spec.mendChance + 0.24) : spec.mendChance;
  if (world.pickups.length < 12 && rng.chance(chance)) {
    const a = rng.angle();
    world.pickups.push({
      id: world.nextEntityId++,
      kind: 'mend',
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(a) * 65,
      vy: Math.sin(a) * 65,
      life: 11,
      value: 22,
    });
  }
}

export function damageEnemy(
  world: WorldState,
  enemy: EnemyState,
  rawDamage: number,
  hitAngle: number,
  isMeleeOrStorm: boolean,
  rng: RngInterface,
  emit: (ev: SimEvent) => void,
): boolean {
  let damage = rawDamage;
  let crit = isMeleeOrStorm;
  const spec = ENEMY_SPECS[enemy.kind];
  if (!isMeleeOrStorm && spec.shieldArc > 0) {
    // Check if shot hits sentinel's front golden shield
    const incomingAngle = Math.atan2(-Math.sin(hitAngle), -Math.cos(hitAngle));
    const diff = Math.abs(Math.atan2(Math.sin(incomingAngle - enemy.facing), Math.cos(incomingAngle - enemy.facing)));
    if (diff < spec.shieldArc * 0.5) {
      damage = Math.max(5, Math.round(damage * 0.52));
      crit = false;
    }
  }
  enemy.hp -= damage;
  enemy.hitFlash = 0.14;
  const lethal = enemy.hp <= 0;
  emit({
    type: 'hit',
    targetId: enemy.id,
    x: enemy.x,
    y: enemy.y,
    angle: hitAngle,
    damage: Math.round(damage),
    crit,
    lethal,
  });
  if (lethal) {
    world.kills += 1;
    world.waveKills += 1;
    world.combo = Math.min(24, world.combo + 1);
    world.comboTimer = 4.4;
    const mult = 1 + Math.min(3.0, Math.floor(world.combo / 3) * 0.35);
    const pts = Math.round(spec.score * mult);
    world.score += pts;
    world.player.energy = Math.min(world.player.maxEnergy, world.player.energy + (enemy.kind === 'warden' ? 24 : 7));
    dropLoot(world, enemy, rng);
    emit({ type: 'kill', targetId: enemy.id, kind: enemy.kind, x: enemy.x, y: enemy.y, score: pts });
    emit({
      type: 'explosion',
      x: enemy.x,
      y: enemy.y,
      scale: enemy.kind === 'warden' ? 1.45 : enemy.kind === 'mortar' ? 1.05 : 0.78,
      isBoss: enemy.kind === 'warden',
    });
    return true;
  }
  return false;
}

export function findNearestEnemy(world: WorldState, x: number, y: number, maxRange = 9999): EnemyState | null {
  let best: EnemyState | null = null;
  let bestD = maxRange;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const d = dist2D(x, y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}
