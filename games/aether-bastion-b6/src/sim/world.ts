import {
  clamp,
  dist2D,
  normalizeSafe2D,
  resolveTelegraphSec,
  type GameMeta,
  type InputSnapshot,
  type InspectedEntity,
  type SimInitContext,
  type SimTickContext,
  type WorldInspection,
} from '@engine';
import {
  CORE_MAX_HP,
  CORE_POS,
  CORE_RADIUS,
  DECK,
  ENEMY_SPECS,
  HERO_CFG,
  HITBOX_GENEROSITY,
  getWavePlan,
  type EnemyKind,
} from '../content/catalog.js';
import {
  clampToDeck,
  damageEnemy,
  materializeEnemy,
  nextId,
  queueSpawnPortal,
  stepEnemies,
  stepProjectilesAndHazards,
} from './entities.js';
import type { AetherAction, AetherEvent, AetherWorld } from './types.js';

export function createWorld(ctx: SimInitContext, meta: GameMeta): AetherWorld {
  const wave1 = getWavePlan(1);
  const minTelegraphSec = Math.max(0.58, resolveTelegraphSec(0.60, meta.pacing));
  const world: AetherWorld = {
    tick: 0,
    time: 0,
    scene: ctx.scene ?? 'play',
    score: 0,
    combo: 1,
    comboTimer: 0,
    wave: 1,
    waveTimer: 0,
    waveRemainingToSpawn: wave1.totalBudget,
    waveBossPending: false,
    spawnTimer: 0.45,
    breatherTimer: 0,
    kills: 0,
    overdriveCasts: 0,
    outcome: 'playing',
    lossReason: 'none',
    nextEntitySeq: 0,
    minTelegraphSec,
    hero: {
      x: HERO_CFG.startX,
      y: HERO_CFG.startY,
      vx: 0,
      vy: 0,
      aimAngle: -0.25,
      hp: HERO_CFG.maxHp,
      maxHp: HERO_CFG.maxHp,
      fireCd: 0,
      slashCd: 0,
      slashAnim: 0,
      slashAngle: 0,
      dashCd: 0,
      dashTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      iframeTimer: 0,
      shieldTimer: 0,
      healAuraTimer: 0,
      overdrive: HERO_CFG.overdriveStart,
      stridePhase: 0,
      recoil: 0,
      hitFlash: 0,
    },
    core: {
      x: CORE_POS.x,
      y: CORE_POS.y,
      hp: CORE_MAX_HP,
      maxHp: CORE_MAX_HP,
      pulsePhase: 0,
      hitFlash: 0,
    },
    enemies: [],
    projectiles: [],
    hazards: [],
    portals: [],
    pickups: [],
  };

  // Seed initial perimeter encounters so second 1 already feels alive & urgent
  materializeEnemy(world, 'wisp', 748, 186);
  materializeEnemy(world, 'wisp', 754, 452);
  materializeEnemy(world, 'sentinel', 214, 174);
  world.waveRemainingToSpawn = Math.max(3, world.waveRemainingToSpawn - 3);
  return world;
}

export function stepWorld(
  world: AetherWorld,
  input: InputSnapshot<AetherAction>,
  ctx: SimTickContext<AetherEvent>,
): void {
  if (world.outcome !== 'playing' || world.scene === 'gallery') return;
  const dt = ctx.dt;
  world.tick = ctx.tick;
  world.time = ctx.time;
  world.waveTimer += dt;
  world.core.pulsePhase += dt * 2.4;
  world.core.hitFlash = Math.max(0, world.core.hitFlash - dt);

  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 1;
  }

  stepHero(world, input, dt, ctx);
  stepPortalsAndWaves(world, dt, ctx);
  stepEnemies(world, dt, ctx);
  stepProjectilesAndHazards(world, dt, ctx);
  stepPickups(world, dt, ctx);

  // Prune dead enemies
  for (let i = world.enemies.length - 1; i >= 0; i--) {
    if (world.enemies[i]!.hp <= 0) world.enemies.splice(i, 1);
  }
}

function stepHero(
  world: AetherWorld,
  input: InputSnapshot<AetherAction>,
  dt: number,
  ctx: SimTickContext<AetherEvent>,
): void {
  const h = world.hero;
  h.fireCd = Math.max(0, h.fireCd - dt);
  h.slashCd = Math.max(0, h.slashCd - dt);
  h.slashAnim = Math.max(0, h.slashAnim - dt);
  h.dashCd = Math.max(0, h.dashCd - dt);
  h.iframeTimer = Math.max(0, h.iframeTimer - dt);
  h.shieldTimer = Math.max(0, h.shieldTimer - dt);
  h.healAuraTimer = Math.max(0, h.healAuraTimer - dt);
  h.recoil = Math.max(0, h.recoil - dt * 6);
  h.hitFlash = Math.max(0, h.hitFlash - dt);

  // Gentle passive Overdrive trickle & sanctuary ward proximity regen
  h.overdrive = clamp(h.overdrive + dt * 2.1, 0, HERO_CFG.overdriveMax);
  if (dist2D(h.x, h.y, world.core.x, world.core.y) < 108 && h.hp < h.maxHp) {
    h.hp = Math.min(h.maxHp, h.hp + dt * 1.4);
  }

  const moveX = clamp(input.axis('moveLeft', 'moveRight') + input.moveX, -1, 1);
  const moveY = clamp(input.axis('moveUp', 'moveDown') + input.moveY, -1, 1);
  const moveLen = Math.hypot(moveX, moveY);
  const moveDir = moveLen > 0.08 ? { x: moveX / moveLen, y: moveY / moveLen } : { x: 0, y: 0 };

  // Aim: prefer pointer when active, else smart-lock nearest enemy, else movement heading
  const nearest = findNearestEnemy(world, h.x, h.y);
  if (input.activeDevice === 'mouse' || input.pointerDown || input.secondaryDown) {
    const worldPtrX = input.pointerNormX * 960;
    const worldPtrY = input.pointerNormY * 640;
    if (dist2D(h.x, h.y, worldPtrX, worldPtrY) > 10) {
      h.aimAngle = Math.atan2(worldPtrY - h.y, worldPtrX - h.x);
    }
  } else if (nearest) {
    h.aimAngle = Math.atan2(nearest.y - h.y, nearest.x - h.x);
  } else if (moveLen > 0.12) {
    h.aimAngle = Math.atan2(moveDir.y, moveDir.x);
  }

  // Phase Dash
  if (input.pressed('dash', 0.12) && h.dashCd <= 0) {
    const dir = moveLen > 0.1 ? moveDir : { x: Math.cos(h.aimAngle), y: Math.sin(h.aimAngle) };
    h.dashDirX = dir.x;
    h.dashDirY = dir.y;
    h.dashTimer = HERO_CFG.dashDuration;
    h.iframeTimer = Math.max(h.iframeTimer, HERO_CFG.dashIframes);
    h.dashCd = HERO_CFG.dashCooldown;
    ctx.emit({ type: 'dash', x: h.x, y: h.y, angle: Math.atan2(dir.y, dir.x) });
  }

  if (h.dashTimer > 0) {
    h.dashTimer = Math.max(0, h.dashTimer - dt);
    h.vx = h.dashDirX * HERO_CFG.dashSpeed;
    h.vy = h.dashDirY * HERO_CFG.dashSpeed;
  } else {
    h.vx = moveDir.x * HERO_CFG.speed;
    h.vy = moveDir.y * HERO_CFG.speed;
    if (moveLen > 0.1) h.stridePhase += dt * 11;
  }

  const nextPos = clampToDeck(h.x + h.vx * dt, h.y + h.vy * dt, 24);
  h.x = nextPos.x;
  h.y = nextPos.y;

  // Keep hero gently outside the central core crystal plinth
  const dc = dist2D(h.x, h.y, world.core.x, world.core.y);
  const minCore = CORE_RADIUS + 18;
  if (dc > 0.01 && dc < minCore) {
    h.x = world.core.x + ((h.x - world.core.x) / dc) * minCore;
    h.y = world.core.y + ((h.y - world.core.y) / dc) * minCore;
  }

  // Overdrive Lightning Storm + Tracking Aegis Shield
  if ((input.pressed('overdrive', 0.14) || input.secondaryPressed) && h.overdrive >= HERO_CFG.overdriveMax) {
    triggerOverdrive(world, ctx);
  }

  // Close-Range Blade Slash (dedicated Q/F or auto-weave if fire pressed in tight melee)
  const closeEnemy = nearest && dist2D(h.x, h.y, nearest.x, nearest.y) <= HERO_CFG.slashReach * 0.72;
  if ((input.pressed('slash', 0.12) || (input.pressed('fire', 0.08) && closeEnemy)) && h.slashCd <= 0) {
    triggerBladeSlash(world, ctx);
  }

  // Primary Arcane Bolt
  if ((input.held('fire') || input.pointerDown) && h.fireCd <= 0) {
    fireArcaneBolt(world, ctx);
  }
}

function fireArcaneBolt(world: AetherWorld, ctx: SimTickContext<AetherEvent>): void {
  const h = world.hero;
  h.fireCd = HERO_CFG.fireCooldown;
  h.recoil = 1;
  const barrelDist = 28;
  const sideOffset = 8;
  const bx = h.x + Math.cos(h.aimAngle) * barrelDist - Math.sin(h.aimAngle) * sideOffset;
  const by = h.y + Math.sin(h.aimAngle) * barrelDist + Math.cos(h.aimAngle) * sideOffset;
  world.projectiles.push({
    id: nextId(world, 'bolt'),
    owner: 'hero',
    kind: 'bolt',
    x: bx,
    y: by,
    vx: Math.cos(h.aimAngle) * HERO_CFG.boltSpeed,
    vy: Math.sin(h.aimAngle) * HERO_CFG.boltSpeed,
    radius: HERO_CFG.boltRadius,
    damage: HERO_CFG.boltDamage,
    life: 1.35,
    maxLife: 1.35,
  });
  ctx.emit({ type: 'boltFired', x: bx, y: by, angle: h.aimAngle });
}

function triggerBladeSlash(world: AetherWorld, ctx: SimTickContext<AetherEvent>): void {
  const h = world.hero;
  h.slashCd = HERO_CFG.slashCooldown;
  h.slashAnim = 0.28;
  h.slashAngle = h.aimAngle;
  let hits = 0;

  // Deflect/erase nearby enemy projectiles inside the cleave arc
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const p = world.projectiles[i]!;
    if (p.owner !== 'enemy') continue;
    if (dist2D(h.x, h.y, p.x, p.y) <= HERO_CFG.slashReach + 12) {
      world.projectiles.splice(i, 1);
    }
  }

  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const d = dist2D(h.x, h.y, e.x, e.y);
    if (d <= HERO_CFG.slashReach + e.radius * HITBOX_GENEROSITY) {
      let diff = Math.atan2(e.y - h.y, e.x - h.x) - h.aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= HERO_CFG.slashHalfAngle || d < 46) {
        hits += 1;
        damageEnemy(world, e, HERO_CFG.slashDamage, h.aimAngle, true, true, ctx);
        const knock = normalizeSafe2D(e.x - h.x, e.y - h.y);
        const pushed = clampToDeck(e.x + knock.x * 26, e.y + knock.y * 26, e.radius + 6);
        e.x = pushed.x;
        e.y = pushed.y;
      }
    }
  }
  ctx.emit({ type: 'slash', x: h.x, y: h.y, angle: h.aimAngle, hits });
}

function triggerOverdrive(world: AetherWorld, ctx: SimTickContext<AetherEvent>): void {
  const h = world.hero;
  h.overdrive = 0;
  h.shieldTimer = HERO_CFG.overdriveShieldSec;
  world.overdriveCasts += 1;

  // Clear immediate enemy projectiles around hero
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const p = world.projectiles[i]!;
    if (p.owner === 'enemy' && dist2D(h.x, h.y, p.x, p.y) < 175) {
      world.projectiles.splice(i, 1);
    }
  }

  // Pick up to 5 highest-priority targets (Boss first, then closest to Core/Hero)
  const ranked = world.enemies
    .filter((e) => e.hp > 0)
    .sort((a, b) => {
      const aBoss = ENEMY_SPECS[a.kind].isBoss ? -1000 : 0;
      const bBoss = ENEMY_SPECS[b.kind].isBoss ? -1000 : 0;
      const aScore = aBoss + dist2D(a.x, a.y, world.core.x, world.core.y);
      const bScore = bBoss + dist2D(b.x, b.y, world.core.x, world.core.y);
      return aScore - bScore;
    })
    .slice(0, HERO_CFG.overdriveMaxTargets);

  const strikeSummary: Array<{ x: number; y: number; damage: number; id: string }> = [];
  for (const target of ranked) {
    const dmg = ENEMY_SPECS[target.kind].isBoss
      ? Math.round(HERO_CFG.overdriveStrikeDamage * 1.15)
      : HERO_CFG.overdriveStrikeDamage;
    strikeSummary.push({ x: target.x, y: target.y, damage: dmg, id: target.id });
    damageEnemy(world, target, dmg, Math.atan2(target.y - h.y, target.x - h.x), true, true, ctx);
  }

  ctx.emit({ type: 'overdrive', x: h.x, y: h.y, targets: strikeSummary });
}

function stepPortalsAndWaves(world: AetherWorld, dt: number, ctx: SimTickContext<AetherEvent>): void {
  // Resolve opening portals into live enemies
  for (let i = world.portals.length - 1; i >= 0; i--) {
    const portal = world.portals[i]!;
    portal.elapsed += dt;
    if (portal.elapsed >= portal.duration) {
      materializeEnemy(world, portal.kind, portal.x, portal.y);
      world.portals.splice(i, 1);
    }
  }

  if (world.breatherTimer > 0) {
    world.breatherTimer -= dt;
    if (world.breatherTimer <= 0) {
      world.wave += 1;
      world.waveTimer = 0;
      const plan = getWavePlan(world.wave);
      world.waveRemainingToSpawn = plan.totalBudget;
      world.waveBossPending = plan.spawnBoss;
      world.spawnTimer = 0.25;
      ctx.emit({ type: 'waveStart', wave: world.wave, hasBoss: plan.spawnBoss });
    }
    return;
  }

  const plan = getWavePlan(world.wave);
  const activeCount = world.enemies.length + world.portals.length;

  // Spawn Boss early in odd waves >= 3 so boss HUD & encounter shine brightly
  if (world.waveBossPending && activeCount <= plan.targetActive) {
    world.waveBossPending = false;
    queueSpawnPortal(world, 'warden', ctx);
  }

  world.spawnTimer -= dt;
  const needsPressure = activeCount < Math.max(5, plan.targetActive - 1) && world.waveRemainingToSpawn > 0;
  if (world.waveRemainingToSpawn > 0 && (world.spawnTimer <= 0 || needsPressure) && activeCount < plan.targetActive + 2) {
    const kind = pickWeightedKind(plan.weights, ctx);
    queueSpawnPortal(world, kind, ctx);
    world.waveRemainingToSpawn -= 1;
    world.spawnTimer = plan.spawnInterval;
  }

  // Advance wave when quota cleared OR wave clock reaches 16.5s (keeps 3-min arc dense across Waves 1-11+!)
  const cleared = world.waveRemainingToSpawn <= 0 && !world.waveBossPending && activeCount === 0;
  const timedAdvance =
    world.waveTimer >= 16.5 &&
    !world.enemies.some((e) => e.kind === 'warden') &&
    world.waveRemainingToSpawn <= 3;

  if (cleared || timedAdvance) {
    world.breatherTimer = cleared ? 1.1 : 0.4;
    // Slight core mend bonus on wave clear
    world.core.hp = Math.min(world.core.maxHp, world.core.hp + 10);
  }
}

function pickWeightedKind(
  weights: ReadonlyArray<readonly [EnemyKind, number]>,
  ctx: SimTickContext<AetherEvent>,
): EnemyKind {
  let roll = ctx.rng.next();
  for (const [kind, weight] of weights) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return weights[0]![0];
}

function stepPickups(world: AetherWorld, dt: number, ctx: SimTickContext<AetherEvent>): void {
  const h = world.hero;
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const pk = world.pickups[i]!;
    pk.life -= dt;
    pk.bobPhase += dt * 4.5;
    pk.vx *= Math.pow(0.08, dt);
    pk.vy *= Math.pow(0.08, dt);

    const d = dist2D(pk.x, pk.y, h.x, h.y);
    if (d < HERO_CFG.magnetRadius) {
      const pull = normalizeSafe2D(h.x - pk.x, h.y - pk.y);
      const speed = 260 + (1 - d / HERO_CFG.magnetRadius) * 280;
      pk.vx = pull.x * speed;
      pk.vy = pull.y * speed;
    }

    const nextPos = clampToDeck(pk.x + pk.vx * dt, pk.y + pk.vy * dt, 16);
    pk.x = nextPos.x;
    pk.y = nextPos.y;

    if (d <= 28) {
      if (pk.kind === 'shard') {
        const val = Math.round(pk.value * (1 + Math.min(1, (world.combo - 1) * 0.06)));
        world.score += val;
        h.overdrive = clamp(h.overdrive + 11, 0, HERO_CFG.overdriveMax);
        ctx.emit({ type: 'pickup', kind: 'shard', x: pk.x, y: pk.y, value: val });
      } else {
        h.hp = Math.min(h.maxHp, h.hp + pk.value);
        world.core.hp = Math.min(world.core.maxHp, world.core.hp + 12);
        h.healAuraTimer = 2.4;
        ctx.emit({ type: 'pickup', kind: 'mend', x: pk.x, y: pk.y, value: pk.value });
      }
      world.pickups.splice(i, 1);
    } else if (pk.life <= 0) {
      world.pickups.splice(i, 1);
    }
  }
}

function findNearestEnemy(world: AetherWorld, x: number, y: number) {
  let best = world.enemies[0] ?? null;
  let bestDist = best ? dist2D(x, y, best.x, best.y) : Infinity;
  for (let i = 1; i < world.enemies.length; i++) {
    const e = world.enemies[i]!;
    const d = dist2D(x, y, e.x, e.y);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

export function inspectWorld(world: AetherWorld): WorldInspection {
  const entities: InspectedEntity[] = [
    {
      id: 'player',
      tag: 'player',
      x: world.hero.x,
      y: world.hero.y,
      radius: HERO_CFG.visualRadius,
      hp: Math.round(world.hero.hp),
      maxHp: world.hero.maxHp,
    },
    {
      id: 'sanctuary-core',
      tag: 'goal',
      x: world.core.x,
      y: world.core.y,
      radius: CORE_RADIUS,
      hp: Math.round(world.core.hp),
      maxHp: world.core.maxHp,
    },
  ];

  for (const e of world.enemies) {
    entities.push({
      id: e.id,
      tag: 'enemy',
      x: e.x,
      y: e.y,
      radius: e.radius,
      hp: Math.round(e.hp),
      maxHp: e.maxHp,
    });
  }
  for (const p of world.projectiles) {
    entities.push({ id: p.id, tag: 'projectile', x: p.x, y: p.y, radius: p.radius });
  }
  for (const hz of world.hazards) {
    entities.push({ id: hz.id, tag: 'hazard', x: hz.x, y: hz.y, radius: hz.radius });
  }
  for (const pk of world.pickups) {
    entities.push({ id: pk.id, tag: 'pickup', x: pk.x, y: pk.y, radius: 10 });
  }

  return {
    score: world.score,
    wave: world.wave,
    objective: 'Defend the Sanctuary Core',
    outcome: world.outcome === 'lost' ? 'gameover' : 'playing',
    bounds: {
      minX: DECK.minX,
      maxX: DECK.maxX,
      minY: DECK.minY,
      maxY: DECK.maxY,
      plane: 'xy',
    },
    hud: {
      hp: Math.round(world.hero.hp),
      coreHp: Math.round(world.core.hp),
      wave: world.wave,
      storm: Math.round(world.hero.overdrive),
      kills: world.kills,
    },
    entities,
  };
}
