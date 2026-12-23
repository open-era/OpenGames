import {
  clamp,
  normalizeSafe2D,
  type InputSnapshot,
  type SimInitContext,
  type SimTickContext,
  type WorldInspection,
} from '@engine';
import { getWaveDefinition, parseGalleryFocus } from './content.ts';
import {
  nextId,
  performBladeSlash,
  spawnEnemy,
  spawnPickup,
  spawnPlayerBolt,
  stepEnemies,
  stepPickups,
  stepProjectilesAndHazards,
  triggerOverdrive,
} from './entities.ts';
import {
  ARENA_MARGIN,
  BOLT_COOLDOWN,
  CORE_MAX_HP,
  CORE_RADIUS,
  CORE_X,
  CORE_Y,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_IFRAMES,
  DASH_SPEED,
  OVERDRIVE_MAX,
  PLAYER_HURT_RADIUS,
  PLAYER_MAX_HP,
  PLAYER_SPEED,
  SLASH_COOLDOWN,
  SLASH_RANGE,
  WORLD_H,
  WORLD_W,
  type BastionAction,
  type BastionEvent,
  type BastionWorld,
  type EnemyKind,
  type GalleryFocus,
} from './types.ts';

export const CAM_VIEW_W = 640;
export const CAM_VIEW_H = 360;

export function computeCameraCenter(px: number, py: number): { readonly x: number; readonly y: number } {
  const minX = Math.min(WORLD_W * 0.5, CAM_VIEW_W * 0.5 - 16);
  const maxX = Math.max(WORLD_W * 0.5, WORLD_W - CAM_VIEW_W * 0.5 + 16);
  const minY = Math.min(WORLD_H * 0.5, CAM_VIEW_H * 0.5 - 16);
  const maxY = Math.max(WORLD_H * 0.5, WORLD_H - CAM_VIEW_H * 0.5 + 16);
  return {
    x: clamp(px, minX, maxX),
    y: clamp(py, minY, maxY),
  };
}

function createGalleryWorld(seed: number, focus: GalleryFocus, ctx: SimInitContext): BastionWorld {
  const cx = WORLD_W * 0.5;
  const cy = WORLD_H * 0.5;
  const topY = cy - 78;

  const w: BastionWorld = {
    seed,
    galleryFocus: focus,
    tick: 0,
    time: 0,
    outcome: 'playing',
    score: 0,
    combo: 3,
    comboTimer: 3,
    kills: 0,
    wave: 3,
    waveTimer: 0,
    waveBannerTimer: 0,
    spawnTimer: 99,
    spawnBudget: 0,
    bossSpawnedThisWave: true,
    nextEntitySeq: 1,
    player: {
      x: focus === 'hero' ? cx : cx - 300,
      y: focus === 'hero' ? cy : topY,
      vx: 0,
      vy: 0,
      aimAngle: -0.22,
      moveAngle: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      shieldHp: 1,
      shieldTimer: 2,
      invuln: 0,
      dashTimer: 0,
      dashCd: 0,
      dashDirX: 1,
      dashDirY: 0,
      fireCd: 0,
      slashCd: 0,
      slashAnimTimer: 0,
      slashAnimAngle: -0.22,
      overdrive: OVERDRIVE_MAX,
      overdrivePulseTimer: 0,
      stridePhase: 0.7,
      muzzleFlashTimer: 0,
      shotParity: 0,
    },
    core: {
      x: focus === 'core' ? cx : cx - 200,
      y: focus === 'core' ? cy : topY,
      hp: CORE_MAX_HP,
      maxHp: CORE_MAX_HP,
      hitFlash: 0,
      healFlash: 0.35,
      pulsePhase: 0,
    },
    enemies: [],
    projectiles: [],
    hazards: [],
    pickups: [],
    pointerWorldX: cx,
    pointerWorldY: cy,
    pointerActive: false,
  };

  if (focus === 'all' || focus === 'wisp') {
    const e = spawnEnemy(w, 'wisp', ctx.rng, { x: focus === 'wisp' ? cx : cx - 100, y: focus === 'wisp' ? cy : topY });
    e.angle = 0.2;
  }
  if (focus === 'all' || focus === 'sentinel') {
    const e = spawnEnemy(w, 'sentinel', ctx.rng, {
      x: focus === 'sentinel' ? cx : cx,
      y: focus === 'sentinel' ? cy : topY,
    });
    e.angle = 0.45;
  }
  if (focus === 'all' || focus === 'brute') {
    const e = spawnEnemy(w, 'brute', ctx.rng, { x: focus === 'brute' ? cx : cx + 100, y: focus === 'brute' ? cy : topY });
    e.angle = 2.6;
  }
  if (focus === 'all' || focus === 'boss') {
    const e = spawnEnemy(w, 'boss', ctx.rng, { x: focus === 'boss' ? cx : cx + 206, y: focus === 'boss' ? cy - 8 : topY - 12 });
    e.angle = Math.PI * 0.5;
  }
  if (focus === 'all' || focus === 'pickup') {
    w.pickups.push({
      id: nextId(w, 'shard'),
      kind: 'shard',
      x: focus === 'pickup' ? cx - 26 : cx + 292,
      y: focus === 'pickup' ? cy : topY - 6,
      vx: 0,
      vy: 0,
      value: 25,
      life: 99,
      phase: 0.4,
    });
    w.pickups.push({
      id: nextId(w, 'heal'),
      kind: 'heal',
      x: focus === 'pickup' ? cx + 26 : cx + 324,
      y: focus === 'pickup' ? cy : topY + 6,
      vx: 0,
      vy: 0,
      value: 1,
      life: 99,
      phase: 1.9,
    });
  }

  return w;
}

export function createBastionWorld(ctx: SimInitContext): BastionWorld {
  const focus = parseGalleryFocus(ctx.scene ?? '');
  if (focus !== null) return createGalleryWorld(ctx.seed, focus, ctx);

  const w: BastionWorld = {
    seed: ctx.seed,
    galleryFocus: null,
    tick: 0,
    time: 0,
    outcome: 'playing',
    score: 0,
    combo: 1,
    comboTimer: 0,
    kills: 0,
    wave: 1,
    waveTimer: 0,
    waveBannerTimer: 2.2,
    spawnTimer: 0.85,
    spawnBudget: 1,
    bossSpawnedThisWave: false,
    nextEntitySeq: 1,
    player: {
      x: CORE_X - 96,
      y: CORE_Y + 56,
      vx: 0,
      vy: 0,
      aimAngle: -0.35,
      moveAngle: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      shieldHp: 0,
      shieldTimer: 0,
      invuln: 0,
      dashTimer: 0,
      dashCd: 0,
      dashDirX: 1,
      dashDirY: 0,
      fireCd: 0,
      slashCd: 0,
      slashAnimTimer: 0,
      slashAnimAngle: -0.35,
      overdrive: 32,
      overdrivePulseTimer: 0,
      stridePhase: 0,
      muzzleFlashTimer: 0,
      shotParity: 0,
    },
    core: {
      x: CORE_X,
      y: CORE_Y,
      hp: CORE_MAX_HP,
      maxHp: CORE_MAX_HP,
      hitFlash: 0,
      healFlash: 0,
      pulsePhase: 0,
    },
    enemies: [],
    projectiles: [],
    hazards: [],
    pickups: [],
    pointerWorldX: CORE_X + 120,
    pointerWorldY: CORE_Y - 40,
    pointerActive: false,
  };

  // Seed opening wave threats & initial shards so the arena is alive on frame 1
  spawnEnemy(w, 'wisp', ctx.rng, { x: CORE_X + 200, y: CORE_Y - 120 });
  spawnEnemy(w, 'wisp', ctx.rng, { x: CORE_X + 215, y: CORE_Y + 95 });
  spawnEnemy(w, 'sentinel', ctx.rng, { x: CORE_X - 245, y: CORE_Y - 110 });
  spawnEnemy(w, 'wisp', ctx.rng, { x: CORE_X + 60, y: CORE_Y - 195 });
  spawnPickup(w, 'shard', CORE_X + 78, CORE_Y + 42, ctx.rng);
  spawnPickup(w, 'shard', CORE_X - 72, CORE_Y - 68, ctx.rng);

  return w;
}

export function stepBastionWorld(
  w: BastionWorld,
  input: InputSnapshot<BastionAction>,
  ctx: SimTickContext<BastionEvent>,
): void {
  const dt = ctx.dt;
  w.tick = ctx.tick;
  w.time += dt;
  w.core.pulsePhase += dt * 2.4;

  // Gallery turntable animation mode
  if (w.galleryFocus !== null) {
    w.player.stridePhase += dt * 4.0;
    w.player.aimAngle = Math.sin(w.time * 1.1) * 0.45 - 0.15;
    for (const e of w.enemies) {
      e.animPhase += dt * 4.5;
      e.angle = Math.sin(w.time * 0.9 + e.radius) * 0.5 + 0.35;
    }
    for (const pk of w.pickups) {
      pk.phase += dt * 4.0;
    }
    return;
  }

  if (w.outcome !== 'playing') return;

  const p = w.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.fireCd = Math.max(0, p.fireCd - dt);
  p.slashCd = Math.max(0, p.slashCd - dt);
  p.slashAnimTimer = Math.max(0, p.slashAnimTimer - dt);
  p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
  p.overdrivePulseTimer = Math.max(0, p.overdrivePulseTimer - dt);
  p.shieldTimer = Math.max(0, p.shieldTimer - dt);
  if (p.shieldTimer <= 0) p.shieldHp = 0;

  w.core.hitFlash = Math.max(0, w.core.hitFlash - dt);
  w.core.healFlash = Math.max(0, w.core.healFlash - dt);
  w.waveBannerTimer = Math.max(0, w.waveBannerTimer - dt);

  if (w.comboTimer > 0) {
    w.comboTimer -= dt;
    if (w.comboTimer <= 0) w.combo = 1;
  }

  // Movement & Phase Dash
  const moveDir = normalizeSafe2D(input.moveX, input.moveY);
  const hasMove = Math.hypot(input.moveX, input.moveY) > 0.08;
  if (hasMove) p.moveAngle = Math.atan2(moveDir.y, moveDir.x);

  if (input.pressed('dash', 5) && p.dashCd <= 0 && p.dashTimer <= 0) {
    const dir = hasMove ? moveDir : { x: Math.cos(p.aimAngle), y: Math.sin(p.aimAngle) };
    p.dashDirX = dir.x;
    p.dashDirY = dir.y;
    p.dashTimer = DASH_DURATION;
    p.dashCd = DASH_COOLDOWN;
    p.invuln = Math.max(p.invuln, DASH_IFRAMES);
    ctx.emit({ kind: 'player-dash', x: p.x, y: p.y, angle: Math.atan2(dir.y, dir.x) });
  }

  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.vx = p.dashDirX * DASH_SPEED;
    p.vy = p.dashDirY * DASH_SPEED;
  } else {
    const targetVx = moveDir.x * PLAYER_SPEED;
    const targetVy = moveDir.y * PLAYER_SPEED;
    const accel = Math.min(1, dt * 16);
    p.vx += (targetVx - p.vx) * accel;
    p.vy += (targetVy - p.vy) * accel;
  }

  p.x = clamp(p.x + p.vx * dt, ARENA_MARGIN + 18, WORLD_W - ARENA_MARGIN - 18);
  p.y = clamp(p.y + p.vy * dt, ARENA_MARGIN + 18, WORLD_H - ARENA_MARGIN - 18);

  // Softly slide around central Sanctuary Core pedestal
  const dcX = p.x - CORE_X;
  const dcY = p.y - CORE_Y;
  const dc = Math.hypot(dcX, dcY);
  const minPlayerCore = CORE_RADIUS + 16;
  if (dc < minPlayerCore) {
    const outDir = dc > 0.001 ? normalizeSafe2D(dcX, dcY) : { x: 1, y: 0 };
    p.x = CORE_X + outDir.x * minPlayerCore;
    p.y = CORE_Y + outDir.y * minPlayerCore;
  }

  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 18) {
    p.stridePhase += dt * (4.8 + speed * 0.028);
  }

  // Aiming: pointer world aim when mouse/touch/bot pointer active, else smart nearest-enemy auto-aim
  const cam = computeCameraCenter(p.x, p.y);
  const ptrWx = cam.x + (input.pointerNormX - 0.5) * CAM_VIEW_W;
  const ptrWy = cam.y + (input.pointerNormY - 0.5) * CAM_VIEW_H;
  if (input.pointerDown || input.pointerPressed || Math.abs(input.pointerDeltaX) > 0.1 || Math.abs(input.pointerDeltaY) > 0.1) {
    w.pointerActive = true;
    w.pointerWorldX = ptrWx;
    w.pointerWorldY = ptrWy;
  }

  let nearestEnemy: { readonly x: number; readonly y: number; readonly dist: number } | null = null;
  for (const e of w.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (!nearestEnemy || d < nearestEnemy.dist) {
      nearestEnemy = { x: e.x, y: e.y, dist: d };
    }
  }

  if (w.pointerActive && (input.activeDevice === 'mouse' || input.pointerDown)) {
    const adx = ptrWx - p.x;
    const ady = ptrWy - p.y;
    if (adx * adx + ady * ady > 1) {
      const aimV = normalizeSafe2D(adx, ady);
      p.aimAngle = Math.atan2(aimV.y, aimV.x);
    }
  } else if (nearestEnemy) {
    const adx = nearestEnemy.x - p.x;
    const ady = nearestEnemy.y - p.y;
    if (adx * adx + ady * ady > 1) {
      const aimV = normalizeSafe2D(adx, ady);
      p.aimAngle = Math.atan2(aimV.y, aimV.x);
    }
  } else if (hasMove) {
    p.aimAngle = p.moveAngle;
  }

  // Primary Arcane Bolt + Close-Range Blade Slash
  const wantsFire = input.held('fire') || input.pointerDown;
  const wantsSlash = input.pressed('slash', 4) || input.held('slash');

  if (wantsSlash && p.slashCd <= 0) {
    performBladeSlash(w, ctx);
    p.slashCd = SLASH_COOLDOWN;
  }

  if (wantsFire) {
    if (p.fireCd <= 0) {
      spawnPlayerBolt(w, ctx);
      p.fireCd = BOLT_COOLDOWN;
    }
    // Seamless hybrid close-range blade cleave when firing near an enemy
    if (p.slashCd <= 0 && nearestEnemy && nearestEnemy.dist <= SLASH_RANGE + 14) {
      performBladeSlash(w, ctx);
      p.slashCd = SLASH_COOLDOWN;
    }
  }

  // Overdrive Lightning & Shield Bubble Pulse
  if ((input.pressed('overdrive', 5) || input.secondaryPressed) && p.overdrive >= OVERDRIVE_MAX) {
    triggerOverdrive(w, ctx);
  }

  // Wave Escalation & Enemy Spawning
  const waveDef = getWaveDefinition(w.wave);
  w.waveTimer += dt;
  w.spawnTimer -= dt;

  if (waveDef.hasBoss && !w.bossSpawnedThisWave && w.waveTimer >= 2.2) {
    w.bossSpawnedThisWave = true;
    spawnEnemy(w, 'boss', ctx.rng);
    ctx.emit({ kind: 'wave-start', wave: w.wave, isBossWave: true });
  }

  if (w.spawnTimer <= 0 && w.enemies.length < waveDef.maxActive) {
    const batch = w.enemies.length < 4 ? 2 : 1;
    for (let b = 0; b < batch && w.enemies.length < waveDef.maxActive; b += 1) {
      const kind: EnemyKind = ctx.rng.weighted(waveDef.weights);
      spawnEnemy(w, kind, ctx.rng);
    }
    w.spawnTimer = waveDef.spawnInterval * ctx.rng.range(0.84, 1.12);
  }

  // Step entities, projectiles, telegraphs & pickups
  stepEnemies(w, dt, ctx);
  stepProjectilesAndHazards(w, dt, ctx);
  stepPickups(w, dt, ctx);

  // Check wave advance
  const bossAlive = w.enemies.some((e) => e.kind === 'boss' && e.hp > 0);
  const waveTimeComplete = w.waveTimer >= waveDef.durationSec;
  const bossClearedEarly = waveDef.hasBoss && w.bossSpawnedThisWave && !bossAlive && w.waveTimer >= 8;
  const waveTimedOutWithBoss = waveDef.hasBoss && w.waveTimer >= waveDef.durationSec + 22;

  if ((!waveDef.hasBoss && waveTimeComplete) || bossClearedEarly || waveTimedOutWithBoss) {
    w.wave += 1;
    w.waveTimer = 0;
    w.waveBannerTimer = 2.4;
    w.bossSpawnedThisWave = false;
    w.score += 200 * w.wave;
    // Reward Sanctuary Core restoration & heal prism on wave clear
    const healed = Math.min(w.core.maxHp - w.core.hp, 15);
    w.core.hp = Math.min(w.core.maxHp, w.core.hp + 15);
    w.core.healFlash = 0.7;
    if (healed > 0) {
      ctx.emit({ kind: 'pickup-heal', x: w.core.x, y: w.core.y, coreHealed: healed });
    }
    const nextDef = getWaveDefinition(w.wave);
    ctx.emit({ kind: 'wave-start', wave: w.wave, isBossWave: nextDef.hasBoss });
  }
}

export function inspectBastionWorld(w: BastionWorld): WorldInspection {
  const entities: Array<WorldInspection['entities'][number]> = [
    {
      id: 'player',
      tag: 'player',
      x: Math.round(w.player.x),
      y: Math.round(w.player.y),
      vx: Math.round(w.player.vx),
      vy: Math.round(w.player.vy),
      w: 36,
      h: 44,
      radius: PLAYER_HURT_RADIUS,
      hp: w.player.hp,
      maxHp: w.player.maxHp,
    },
    {
      id: 'sanctuary-core',
      tag: 'goal',
      x: Math.round(w.core.x),
      y: Math.round(w.core.y),
      radius: CORE_RADIUS,
      hp: Math.round(w.core.hp),
      maxHp: w.core.maxHp,
    },
  ];

  for (const e of w.enemies) {
    entities.push({
      id: e.id,
      tag: 'enemy',
      x: Math.round(e.x),
      y: Math.round(e.y),
      vx: Math.round(e.vx),
      vy: Math.round(e.vy),
      radius: e.radius,
      hp: Math.round(e.hp),
      maxHp: e.maxHp,
    });
  }

  for (const hz of w.hazards) {
    if (hz.detonated) continue;
    entities.push({
      id: hz.id,
      tag: 'hazard',
      x: Math.round(hz.x),
      y: Math.round(hz.y),
      radius: hz.radius,
    });
  }

  for (const pr of w.projectiles) {
    entities.push({
      id: pr.id,
      tag: 'projectile',
      x: Math.round(pr.x),
      y: Math.round(pr.y),
      radius: pr.radius,
    });
  }

  for (const pk of w.pickups) {
    entities.push({
      id: pk.id,
      tag: 'pickup',
      x: Math.round(pk.x),
      y: Math.round(pk.y),
      radius: 14,
    });
  }

  const boss = w.enemies.find((e) => e.kind === 'boss');

  return {
    score: w.score,
    wave: w.wave,
    objective: boss
      ? `Defeat Storm Warden (Wave ${w.wave})`
      : `Defend Sanctuary Core · Wave ${w.wave}`,
    outcome: w.outcome,
    bounds: { minX: 0, minY: 0, maxX: WORLD_W, maxY: WORLD_H, plane: 'xy' },
    hud: {
      hp: w.player.hp,
      coreHp: Math.round(w.core.hp),
      overdrive: Math.round(w.player.overdrive),
      combo: w.combo,
      kills: w.kills,
    },
    entities,
    extra: {
      wave: w.wave,
      kills: w.kills,
      coreHp: Math.round(w.core.hp),
      bossActive: Boolean(boss),
    },
  };
}
