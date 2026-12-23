import {
  clamp,
  dist2D,
  normalizeSafe2D,
  type InputSnapshot,
  type InspectedEntity,
  type SimInitContext,
  type SimTickContext,
  type WorldInspection,
} from '@engine';
import {
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  BOLT_COOLDOWN,
  BOLT_DAMAGE,
  BOLT_RADIUS,
  BOLT_SPEED,
  buildWavePlan,
  COMBO_DECAY_SEC,
  CORE_MAX_HP,
  CORE_RADIUS,
  CORE_X,
  CORE_Y,
  HITBOX_GENEROSITY,
  OVERDRIVE_HEAL_SEC,
  OVERDRIVE_LIGHTNING_DMG,
  OVERDRIVE_LIGHTNING_TARGETS,
  OVERDRIVE_MAX,
  OVERDRIVE_SHIELD_SEC,
  OVERDRIVE_START,
  PLAYER_DASH_CD,
  PLAYER_DASH_DURATION,
  PLAYER_DASH_IFRAMES,
  PLAYER_DASH_SPEED,
  PLAYER_MAX_HP,
  PLAYER_SPEED,
  PLAYER_VISUAL_RADIUS,
  SLASH_ARC_RAD,
  SLASH_COOLDOWN,
  SLASH_DAMAGE,
  SLASH_RANGE,
  WORLD_H,
  WORLD_W,
} from '../content/catalog.ts';
import {
  allocId,
  damageEnemy,
  openSpawnPortal,
  spawnEnemy,
  stepEnemies,
  stepProjectilesHazardsPickups,
} from './entities.ts';
import type { ActionId, BastionWorld, SimEvent } from './types.ts';

export function createWorld(ctx: SimInitContext): BastionWorld {
  const wave1 = buildWavePlan(1);
  const world: BastionWorld = {
    scene: ctx.scene,
    time: 0,
    tick: 0,
    nextId: 1,
    outcome: 'playing',
    gameOverReason: 'none',
    score: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    wave: 1,
    waveBannerTimer: 2.2,
    waveIntermission: 0,
    spawnQueue: [...wave1.queue.slice(2)],
    spawnTimer: 0.7,
    maxActiveEnemies: wave1.maxActive,
    spawnInterval: wave1.spawnInterval,
    pointerUsed: false,
    player: {
      x: CORE_X - 74,
      y: CORE_Y + 64,
      vx: 0,
      vy: 0,
      aimAngle: -0.35,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      fireCd: 0,
      slashCd: 0,
      slashAnim: 0,
      slashAngle: -0.35,
      dashCd: 0,
      dashTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      iframeTimer: 0,
      shieldTimer: 0,
      healAuraTimer: 0,
      overdrive: OVERDRIVE_START,
      hitFlash: 0,
      stridePhase: 0,
    },
    core: {
      x: CORE_X,
      y: CORE_Y,
      hp: CORE_MAX_HP,
      maxHp: CORE_MAX_HP,
      pulsePhase: 0,
      hitFlash: 0,
    },
    enemies: [],
    projectiles: [],
    hazards: [],
    pickups: [],
    portals: [],
  };

  // Immediate minute-1 engagement: 3 opening foes framing the deck cleanly
  spawnEnemy(world, 'wisp', 744, 184);
  spawnEnemy(world, 'sentinel', 762, 320);
  spawnEnemy(world, 'wisp', 744, 456);
  return world;
}

export function stepWorld(
  world: BastionWorld,
  input: InputSnapshot<ActionId>,
  ctx: SimTickContext<SimEvent>,
): void {
  if (world.outcome !== 'playing') return;

  const dt = ctx.dt;
  world.time += dt;
  world.tick = ctx.tick;
  world.core.pulsePhase += dt * 2.6;
  world.core.hitFlash = Math.max(0, world.core.hitFlash - dt);
  world.waveBannerTimer = Math.max(0, world.waveBannerTimer - dt);

  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 0;
  }

  stepPlayer(world, input, ctx);
  stepWaveDirector(world, ctx);
  stepEnemies(world, ctx);
  stepProjectilesHazardsPickups(world, ctx);
}

function stepPlayer(
  world: BastionWorld,
  input: InputSnapshot<ActionId>,
  ctx: SimTickContext<SimEvent>,
): void {
  const dt = ctx.dt;
  const p = world.player;
  const c = world.core;

  p.fireCd = Math.max(0, p.fireCd - dt);
  p.slashCd = Math.max(0, p.slashCd - dt);
  p.slashAnim = Math.max(0, p.slashAnim - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.iframeTimer = Math.max(0, p.iframeTimer - dt);
  p.shieldTimer = Math.max(0, p.shieldTimer - dt);
  p.healAuraTimer = Math.max(0, p.healAuraTimer - dt);
  p.hitFlash = Math.max(0, p.hitFlash - dt);

  // Passive Overdrive trickle + smooth heal aura regen
  p.overdrive = clamp(p.overdrive + dt * 3.8, 0, OVERDRIVE_MAX);
  if (p.healAuraTimer > 0) {
    p.hp = Math.min(p.maxHp, p.hp + dt * 6.5);
    c.hp = Math.min(c.maxHp, c.hp + dt * 4.0);
  }

  // Movement vector
  let mx = input.axis('moveLeft', 'moveRight');
  let my = input.axis('moveUp', 'moveDown');
  if (Math.abs(input.moveX) > 0.05 || Math.abs(input.moveY) > 0.05) {
    mx = input.moveX;
    my = input.moveY;
  }
  const moveDir = normalizeSafe2D(mx, my);

  // Aiming: pointer world approximation or nearest enemy fallback
  const hasPointerAim =
    input.pointerDown ||
    input.pointerPressed ||
    input.secondaryDown ||
    input.secondaryPressed ||
    (Math.abs(input.pointerNormX - 0.5) > 0.015 || Math.abs(input.pointerNormY - 0.5) > 0.015);
  if (hasPointerAim) world.pointerUsed = true;

  if (world.pointerUsed) {
    const camX = clamp(CORE_X + (p.x - CORE_X) * 0.22, CORE_X - 55, CORE_X + 55);
    const camY = clamp(CORE_Y + (p.y - CORE_Y) * 0.22, CORE_Y - 38, CORE_Y + 38);
    const viewW = 1280 / 1.40;
    const viewH = 720 / 1.40;
    const worldPtrX = camX + (input.pointerNormX - 0.5) * viewW;
    const worldPtrY = camY + (input.pointerNormY - 0.5) * viewH;
    if (dist2D(p.x, p.y, worldPtrX, worldPtrY) > 8) {
      p.aimAngle = Math.atan2(worldPtrY - p.y, worldPtrX - p.x);
    }
  } else {
    const nearest = findNearestEnemy(world, p.x, p.y);
    if (nearest) {
      p.aimAngle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
    } else if (moveDir.len > 0.1) {
      p.aimAngle = Math.atan2(moveDir.y, moveDir.x);
    }
  }

  // Phase Dash
  if (input.pressed('dash', 4) && p.dashCd <= 0) {
    const dx = moveDir.len > 0.1 ? moveDir.x : Math.cos(p.aimAngle);
    const dy = moveDir.len > 0.1 ? moveDir.y : Math.sin(p.aimAngle);
    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = PLAYER_DASH_DURATION;
    p.iframeTimer = Math.max(p.iframeTimer, PLAYER_DASH_IFRAMES);
    p.dashCd = PLAYER_DASH_CD;
    ctx.emit({ type: 'dashStart', x: p.x, y: p.y, angle: Math.atan2(dy, dx) });
  }

  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.vx = p.dashDirX * PLAYER_DASH_SPEED;
    p.vy = p.dashDirY * PLAYER_DASH_SPEED;
  } else {
    const targetVx = moveDir.x * PLAYER_SPEED;
    const targetVy = moveDir.y * PLAYER_SPEED;
    p.vx += (targetVx - p.vx) * Math.min(1, dt * 16);
    p.vy += (targetVy - p.vy) * Math.min(1, dt * 16);
  }

  p.x = clamp(p.x + p.vx * dt, ARENA_MIN_X + PLAYER_VISUAL_RADIUS, ARENA_MAX_X - PLAYER_VISUAL_RADIUS);
  p.y = clamp(p.y + p.vy * dt, ARENA_MIN_Y + PLAYER_VISUAL_RADIUS, ARENA_MAX_Y - PLAYER_VISUAL_RADIUS);

  // Soft collision around Sanctuary Core
  const cdx = p.x - c.x;
  const cdy = p.y - c.y;
  const cd = Math.hypot(cdx, cdy);
  const minDist = CORE_RADIUS + PLAYER_VISUAL_RADIUS;
  if (cd > 0.001 && cd < minDist) {
    p.x = c.x + (cdx / cd) * minDist;
    p.y = c.y + (cdy / cd) * minDist;
  }

  const speedNow = Math.hypot(p.vx, p.vy);
  if (speedNow > 18) p.stridePhase += dt * (speedNow * 0.045);

  // Storm Overdrive (E / Right-Click)
  if ((input.pressed('overdrive', 5) || input.secondaryPressed) && p.overdrive >= OVERDRIVE_MAX) {
    triggerOverdrive(world, ctx);
  }

  // Close-Range Blade Slash (Q or auto-cleave when firing with enemy inside SLASH_RANGE)
  const wantFire = input.held('fire') || input.pointerDown;
  const nearEnemy = findNearestEnemy(world, p.x, p.y);
  const enemyClose = nearEnemy !== null && dist2D(p.x, p.y, nearEnemy.x, nearEnemy.y) <= SLASH_RANGE * 0.96;

  if ((input.pressed('slash', 4) || (wantFire && enemyClose)) && p.slashCd <= 0) {
    performBladeSlash(world, ctx);
  }

  // Primary Arcane Bolt
  if (wantFire && p.fireCd <= 0) {
    fireArcaneBolt(world, ctx);
  }
}

function fireArcaneBolt(world: BastionWorld, ctx: SimTickContext<SimEvent>): void {
  const p = world.player;
  p.fireCd = BOLT_COOLDOWN;
  const barrelDist = 30;
  const bx = p.x + Math.cos(p.aimAngle) * barrelDist;
  const by = p.y + Math.sin(p.aimAngle) * barrelDist;

  world.projectiles.push({
    id: allocId(world, 'bolt'),
    friendly: true,
    x: bx,
    y: by,
    vx: Math.cos(p.aimAngle) * BOLT_SPEED,
    vy: Math.sin(p.aimAngle) * BOLT_SPEED,
    angle: p.aimAngle,
    radius: BOLT_RADIUS,
    damage: BOLT_DAMAGE,
    life: 1.35,
    maxLife: 1.35,
    kind: 'bolt',
  });
  ctx.emit({ type: 'boltFired', x: bx, y: by, angle: p.aimAngle });
}

function performBladeSlash(world: BastionWorld, ctx: SimTickContext<SimEvent>): void {
  const p = world.player;
  p.slashCd = SLASH_COOLDOWN;
  p.slashAnim = 0.24;
  p.slashAngle = p.aimAngle;
  ctx.emit({ type: 'slashSwing', x: p.x, y: p.y, angle: p.aimAngle });

  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const d = dist2D(p.x, p.y, e.x, e.y);
    if (d > SLASH_RANGE + e.radius * HITBOX_GENEROSITY) continue;
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    let diff = ang - p.aimAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= SLASH_ARC_RAD * 0.55 || d <= 44) {
      damageEnemy(world, e, SLASH_DAMAGE, ang, true, true, ctx);
    }
  }
}

function triggerOverdrive(world: BastionWorld, ctx: SimTickContext<SimEvent>): void {
  const p = world.player;
  p.overdrive = 0;
  p.shieldTimer = Math.max(p.shieldTimer, OVERDRIVE_SHIELD_SEC);
  p.healAuraTimer = Math.max(p.healAuraTimer, OVERDRIVE_HEAL_SEC);

  const sorted = [...world.enemies]
    .filter((e) => e.hp > 0)
    .sort((a, b) => dist2D(a.x, a.y, p.x, p.y) - dist2D(b.x, b.y, p.x, p.y))
    .slice(0, OVERDRIVE_LIGHTNING_TARGETS);

  const targets: { x: number; y: number }[] = [];
  for (const e of sorted) {
    targets.push({ x: e.x, y: e.y });
    e.stunTimer = Math.max(e.stunTimer, 0.75);
    damageEnemy(world, e, OVERDRIVE_LIGHTNING_DMG, Math.atan2(e.y - p.y, e.x - p.x), true, true, ctx);
  }
  ctx.emit({ type: 'overdriveCast', x: p.x, y: p.y, targets });
}

function stepWaveDirector(world: BastionWorld, ctx: SimTickContext<SimEvent>): void {
  const dt = ctx.dt;

  if (world.waveIntermission > 0) {
    world.waveIntermission -= dt;
    if (world.waveIntermission <= 0) {
      world.wave += 1;
      const plan = buildWavePlan(world.wave);
      world.spawnQueue = [...plan.queue];
      world.maxActiveEnemies = plan.maxActive;
      world.spawnInterval = plan.spawnInterval;
      world.spawnTimer = 0.25;
      world.waveBannerTimer = 2.4;
      ctx.emit({ type: 'waveStart', wave: world.wave, hasBoss: plan.hasBoss });
      // Open 2 initial wave portals right away so combat flows without empty gaps
      for (let k = 0; k < 2 && world.spawnQueue.length > 0; k++) {
        openSpawnPortal(world, world.spawnQueue.shift()!, ctx);
      }
    }
    return;
  }

  const activeCount = world.enemies.length + world.portals.length;
  if (world.spawnQueue.length > 0 && activeCount < world.maxActiveEnemies) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      const nextKind = world.spawnQueue.shift()!;
      openSpawnPortal(world, nextKind, ctx);
      world.spawnTimer = activeCount < 3 ? world.spawnInterval * 0.55 : world.spawnInterval;
    }
  }

  if (world.spawnQueue.length === 0 && world.enemies.length === 0 && world.portals.length === 0) {
    const coreHeal = 18;
    world.core.hp = Math.min(world.core.maxHp, world.core.hp + coreHeal);
    world.player.hp = Math.min(world.player.maxHp, world.player.hp + 12);
    world.score += 120 * world.wave;
    world.waveIntermission = 1.9;
    ctx.emit({ type: 'waveClear', wave: world.wave, coreHeal });
  }
}

export function findNearestEnemy(world: BastionWorld, x: number, y: number) {
  let best = null;
  let bestD = Infinity;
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

export function inspectWorld(world: BastionWorld): WorldInspection {
  const entities: InspectedEntity[] = [
    {
      id: 'player',
      tag: 'player',
      x: world.player.x,
      y: world.player.y,
      radius: PLAYER_VISUAL_RADIUS,
      hp: Math.round(world.player.hp),
      maxHp: world.player.maxHp,
    },
    {
      id: 'sanctuary_core',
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
  for (const pr of world.projectiles) {
    entities.push({
      id: pr.id,
      tag: pr.friendly ? 'projectile' : 'hazard',
      x: pr.x,
      y: pr.y,
      radius: pr.radius,
    });
  }
  for (const h of world.hazards) {
    entities.push({
      id: h.id,
      tag: 'hazard',
      x: h.x,
      y: h.y,
      radius: h.radius,
    });
  }
  for (const pk of world.pickups) {
    entities.push({
      id: pk.id,
      tag: 'pickup',
      x: pk.x,
      y: pk.y,
      radius: 12,
    });
  }

  return {
    score: world.score,
    wave: world.wave,
    objective: `Defend Sanctuary Core — Wave ${world.wave}`,
    outcome: world.outcome,
    bounds: { minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H, plane: 'xy' },
    hud: {
      score: world.score,
      wave: world.wave,
      hp: Math.round(world.player.hp),
      coreHp: Math.round(world.core.hp),
      overdrive: Math.round(world.player.overdrive),
      kills: world.kills,
    },
    entities,
  };
}
