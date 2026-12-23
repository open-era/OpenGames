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
  ARENA_MARGIN,
  CORE_MAX_HP,
  CORE_RADIUS,
  CORE_X,
  CORE_Y,
  ENEMY_ARCHETYPES,
  OVERDRIVE_MAX,
  PLAYER_DASH_COOLDOWN,
  PLAYER_DASH_DURATION,
  PLAYER_DASH_SPEED,
  PLAYER_FIRE_COOLDOWN,
  PLAYER_HURT_RADIUS,
  PLAYER_MAX_HP,
  PLAYER_SLASH_COOLDOWN,
  PLAYER_SLASH_RANGE,
  PLAYER_SPEED,
  PLAYER_VISUAL_H,
  PLAYER_VISUAL_W,
  WORLD_H,
  WORLD_W,
  getWaveDefinition,
} from '../content/waves.ts';
import {
  fireArcaneBolt,
  performBladeSlash,
  spawnEnemy,
  stepEnemies,
  stepPickups,
  stepProjectiles,
  stepTelegraphs,
  triggerOverdrive,
} from './entities.ts';
import type {
  BastionAction,
  BastionEvent,
  BastionWorld,
  EnemyEntity,
  EnemyKind,
  GalleryFocus,
  PickupEntity,
} from './types.ts';

function resolveGalleryFocus(
  scene: string | null,
  params: Readonly<Record<string, string>>,
): GalleryFocus {
  if (!scene) return null;
  const sub = scene.startsWith('gallery:') ? scene.slice(8) : params['id'] ?? params['entry'] ?? '';
  if (scene === 'gallery' || scene.startsWith('gallery:')) {
    if (
      sub === 'hero' ||
      sub === 'wisp' ||
      sub === 'sentinel' ||
      sub === 'brute' ||
      sub === 'warden' ||
      sub === 'pickups' ||
      sub === 'vfx'
    ) {
      return sub;
    }
    return 'all';
  }
  return null;
}

function makeGalleryEnemy(kind: EnemyKind, x: number, y: number): EnemyEntity {
  const spec = ENEMY_ARCHETYPES[kind];
  return {
    id: `gallery_${kind}`,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: Math.PI * 0.5,
    radius: spec.radius,
    hp: spec.baseHp,
    maxHp: spec.baseHp,
    speed: 0,
    scoreValue: spec.scoreValue,
    aiState: kind === 'brute' ? 'telegraph' : 'advance',
    stateTimer: 0.45,
    telegraphDuration: spec.telegraphSec,
    targetX: x,
    targetY: y + 40,
    attackCd: 1,
    animPhase: 0.6,
    hitFlash: 0,
    shieldArc: spec.shieldArc,
    summonCd: 0,
  };
}

function createGalleryWorld(ctx: SimInitContext, focus: Exclude<GalleryFocus, null>): BastionWorld {
  const row1Y = WORLD_H * 0.36;
  const row2Y = WORLD_H * 0.68;
  const isAll = focus === 'all';
  const cx = WORLD_W * 0.5;
  const cy = WORLD_H * 0.52;

  const enemies: EnemyEntity[] = [];
  if (isAll || focus === 'wisp') enemies.push(makeGalleryEnemy('wisp', isAll ? cx - 90 : cx, isAll ? row1Y : cy));
  if (isAll || focus === 'sentinel') enemies.push(makeGalleryEnemy('sentinel', isAll ? cx + 90 : cx, isAll ? row1Y : cy));
  if (isAll || focus === 'brute') enemies.push(makeGalleryEnemy('brute', isAll ? cx + 270 : cx, isAll ? row1Y : cy));
  if (isAll || focus === 'warden') enemies.push(makeGalleryEnemy('warden', isAll ? cx - 180 : cx, isAll ? row2Y : cy));

  const pickups: PickupEntity[] = [];
  if (isAll || focus === 'pickups') {
    const px = isAll ? cx + 20 : cx;
    const py = isAll ? row2Y : cy;
    pickups.push(
      { id: 'gallery_shard', kind: 'shard', x: px - 24, y: py, vx: 0, vy: 0, radius: 13, value: 25, age: 0, maxAge: 99, phase: 0 },
      { id: 'gallery_heal', kind: 'heal', x: px + 24, y: py, vx: 0, vy: 0, radius: 14, value: 1, age: 0, maxAge: 99, phase: 1.8 },
    );
  }

  return {
    scene: ctx.scene,
    galleryFocus: focus,
    galleryVfxTimer: 0.05,
    galleryVfxStep: 0,
    time: 0,
    nextId: 10,
    score: 2450,
    kills: 28,
    wave: 3,
    waveElapsed: 0,
    waveQuota: 14,
    waveSpawned: 0,
    waveKills: 0,
    spawnTimer: 99,
    bossSpawnedThisWave: true,
    bossActiveId: isAll || focus === 'warden' ? 'gallery_warden' : null,
    bannerTimer: 0,
    bannerText: '',
    outcome: 'playing',
    player: {
      x: isAll ? cx - 270 : cx,
      y: isAll ? row1Y : cy,
      vx: 0,
      vy: 0,
      aimAngle: Math.PI * 0.42,
      moveAngle: Math.PI * 0.5,
      stridePhase: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      fireCd: 0,
      slashCd: 0,
      slashVisualTimer: 0,
      slashAngle: 0,
      dashCd: 0,
      dashTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      invulnTimer: 0,
      shieldTimer: isAll || focus === 'vfx' ? 99 : 0,
      overdrive: OVERDRIVE_MAX,
      overdriveMax: OVERDRIVE_MAX,
      combo: 8,
      comboTimer: 3,
      shotsFired: 0,
    },
    core: {
      x: isAll ? cx + 220 : cx,
      y: isAll ? row2Y : cy,
      radius: CORE_RADIUS,
      hp: CORE_MAX_HP,
      maxHp: CORE_MAX_HP,
      pulsePhase: 0,
      damageFlash: 0,
    },
    enemies,
    projectiles: [],
    telegraphs: [],
    pickups,
  };
}

export function createBastionWorld(ctx: SimInitContext): BastionWorld {
  const galleryFocus = resolveGalleryFocus(ctx.scene, ctx.params);
  if (galleryFocus !== null) {
    return createGalleryWorld(ctx, galleryFocus);
  }

  const wave1 = getWaveDefinition(1);
  const w: BastionWorld = {
    scene: ctx.scene,
    galleryFocus: null,
    galleryVfxTimer: 0,
    galleryVfxStep: 0,
    time: 0,
    nextId: 1,
    score: 0,
    kills: 0,
    wave: 1,
    waveElapsed: 0,
    waveQuota: wave1.quota,
    waveSpawned: 0,
    waveKills: 0,
    spawnTimer: 0.4,
    bossSpawnedThisWave: false,
    bossActiveId: null,
    bannerTimer: 2.2,
    bannerText: 'WAVE 01 · DEFEND THE SANCTUARY CORE',
    outcome: 'playing',
    player: {
      x: CORE_X,
      y: CORE_Y + 92,
      vx: 0,
      vy: 0,
      aimAngle: -Math.PI * 0.5,
      moveAngle: -Math.PI * 0.5,
      stridePhase: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      fireCd: 0,
      slashCd: 0,
      slashVisualTimer: 0,
      slashAngle: -Math.PI * 0.5,
      dashCd: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: -1,
      invulnTimer: 0,
      shieldTimer: 0,
      overdrive: 35,
      overdriveMax: OVERDRIVE_MAX,
      combo: 0,
      comboTimer: 0,
      shotsFired: 0,
    },
    core: {
      x: CORE_X,
      y: CORE_Y,
      radius: CORE_RADIUS,
      hp: CORE_MAX_HP,
      maxHp: CORE_MAX_HP,
      pulsePhase: 0,
      damageFlash: 0,
    },
    enemies: [],
    projectiles: [],
    telegraphs: [],
    pickups: [],
  };

  // Seed 2 starter Crystal Shards near the Sanctuary Core for immediate minute-1 tactile pickup
  w.pickups.push(
    { id: 'init_shard_1', kind: 'shard', x: CORE_X - 78, y: CORE_Y + 52, vx: 0, vy: 0, radius: 12, value: 25, age: 0, maxAge: 25, phase: 0.2 },
    { id: 'init_shard_2', kind: 'shard', x: CORE_X + 78, y: CORE_Y + 52, vx: 0, vy: 0, radius: 12, value: 25, age: 0, maxAge: 25, phase: 2.1 },
  );

  // Seed initial wave vanguard enemies immediately so frame 0 has live readable action!
  const fakeEmit = () => {};
  const initCtx: SimTickContext<BastionEvent> = {
    tick: 0,
    dt: 1 / 60,
    time: 0,
    seed: ctx.seed,
    rng: ctx.rng,
    godMode: ctx.godMode,
    emit: fakeEmit,
  };
  spawnEnemy(w, 'wisp', initCtx, { x: CORE_X - 240, y: CORE_Y - 140 });
  spawnEnemy(w, 'wisp', initCtx, { x: CORE_X + 240, y: CORE_Y - 140 });
  spawnEnemy(w, 'sentinel', initCtx, { x: CORE_X, y: CORE_Y - 210 });
  w.waveSpawned = 3;

  return w;
}

function stepGalleryShowcase(w: BastionWorld, ctx: SimTickContext<BastionEvent>): void {
  w.time += ctx.dt;
  w.player.aimAngle = Math.PI * 0.5 + Math.sin(w.time * 1.1) * 0.45;
  w.player.stridePhase = w.time * 2.4;
  w.core.pulsePhase = w.time * 2.4;
  for (const e of w.enemies) {
    e.animPhase += ctx.dt * 3.6;
    e.angle = Math.PI * 0.5 + Math.sin(w.time * 0.9 + e.radius) * 0.35;
  }

  // Trigger all 8 OpenVFX categories together across the gallery pedestals so gallery.png showcases every category!
  w.galleryVfxTimer -= ctx.dt;
  if (w.galleryVfxTimer <= 0) {
    w.galleryVfxTimer = 1.05;
    w.galleryVfxStep += 1;
    const cx = WORLD_W * 0.5;
    const row1Y = WORLD_H * 0.36;
    const row2Y = WORLD_H * 0.68;
    const isAll = w.galleryFocus === 'all';
    const vfxX = isAll ? cx + 220 : cx;
    const vfxY = isAll ? row2Y : WORLD_H * 0.52;

    if (isAll || w.galleryFocus === 'hero' || w.galleryFocus === 'vfx') {
      ctx.emit({
        kind: 'boltFire',
        x: w.player.x + 22,
        y: w.player.y - 4,
        tx: w.player.x + 118,
        ty: w.player.y - 14,
        angle: -0.08,
        crit: true,
      });
      ctx.emit({ kind: 'bladeSlash', x: w.player.x + 16, y: w.player.y + 8, angle: 0.35, reach: 62, hitCount: 1 });
      ctx.emit({ kind: 'dash', x: w.player.x - 22, y: w.player.y + 8, angle: 0.1 });
    }
    if (isAll || w.galleryFocus === 'wisp' || w.galleryFocus === 'vfx') {
      const wx = isAll ? cx - 90 : cx;
      const wy = isAll ? row1Y : WORLD_H * 0.52;
      ctx.emit({ kind: 'hit', x: wx, y: wy - 4, amount: 48, tier: 'crit', targetId: 'gallery_wisp', shielded: false });
    }
    if (isAll || w.galleryFocus === 'sentinel' || w.galleryFocus === 'vfx') {
      const sx = isAll ? cx + 90 : cx;
      const sy = isAll ? row1Y : WORLD_H * 0.52;
      ctx.emit({ kind: 'enemyDeath', x: sx, y: sy, enemyKind: 'sentinel', score: 120, boss: false });
    }
    if (isAll || w.galleryFocus === 'brute' || w.galleryFocus === 'vfx') {
      const bx = isAll ? cx + 270 : cx;
      const by = isAll ? row1Y : WORLD_H * 0.52;
      ctx.emit({ kind: 'telegraphStart', x: bx, y: by + 4, radius: 50, duration: 0.85, enemyKind: 'brute' });
    }
    if (isAll || w.galleryFocus === 'pickups' || w.galleryFocus === 'vfx') {
      const px = isAll ? cx + 20 : cx;
      const py = isAll ? row2Y : WORLD_H * 0.52;
      ctx.emit({ kind: 'pickupShard', x: px - 24, y: py, points: 50, combo: 5 });
      ctx.emit({ kind: 'pickupHeal', x: px + 24, y: py, healAmount: 1 });
    }
    if (isAll || w.galleryFocus === 'warden' || w.galleryFocus === 'vfx') {
      const targetX = isAll ? cx - 180 : cx;
      const targetY = isAll ? row2Y : WORLD_H * 0.52;
      ctx.emit({
        kind: 'overdriveCast',
        x: vfxX,
        y: vfxY,
        strikes: [{ x: targetX, y: targetY, damage: 95 }],
        shieldDuration: 2.2,
      });
    }
  }
}

function findNearestEnemy(w: BastionWorld, maxDist = Infinity): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestD = maxDist;
  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e || e.hp <= 0) continue;
    const d = dist2D(w.player.x, w.player.y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function stepBastionWorld(
  w: BastionWorld,
  input: InputSnapshot<BastionAction>,
  ctx: SimTickContext<BastionEvent>,
): void {
  if (w.galleryFocus !== null) {
    stepGalleryShowcase(w, ctx);
    return;
  }
  if (w.outcome !== 'playing') return;

  w.time += ctx.dt;
  w.waveElapsed += ctx.dt;
  w.core.pulsePhase += ctx.dt * 2.5;
  if (w.core.damageFlash > 0) w.core.damageFlash = Math.max(0, w.core.damageFlash - ctx.dt);
  if (w.bannerTimer > 0) w.bannerTimer = Math.max(0, w.bannerTimer - ctx.dt);

  const p = w.player;
  if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - ctx.dt);
  if (p.slashCd > 0) p.slashCd = Math.max(0, p.slashCd - ctx.dt);
  if (p.slashVisualTimer > 0) p.slashVisualTimer = Math.max(0, p.slashVisualTimer - ctx.dt);
  if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - ctx.dt);
  if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - ctx.dt);
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - ctx.dt);
  if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - ctx.dt);
  if (p.comboTimer > 0) {
    p.comboTimer = Math.max(0, p.comboTimer - ctx.dt);
    if (p.comboTimer === 0) p.combo = 0;
  }

  // Movement
  const mx = input.moveX || input.axis('left', 'right');
  const my = input.moveY || input.axis('up', 'down');
  const moveDir = normalizeSafe2D(mx, my);
  if (moveDir.len > 0.05) {
    p.moveAngle = Math.atan2(moveDir.y, moveDir.x);
  }

  // Aiming: use pointer when mouse/touch is active, otherwise smart auto-aim toward nearest threat
  const nearest = findNearestEnemy(w);
  const usingPointer = input.activeDevice === 'mouse' || input.activeDevice === 'touch' || input.pointerDown;
  if (usingPointer && (input.pointerNormX > 0.001 || input.pointerNormY > 0.001)) {
    const aimWorldX = input.pointerNormX * WORLD_W;
    const aimWorldY = input.pointerNormY * WORLD_H;
    const toPtr = normalizeSafe2D(aimWorldX - p.x, aimWorldY - p.y);
    if (toPtr.len > 0.05) p.aimAngle = Math.atan2(toPtr.y, toPtr.x);
  } else if (nearest) {
    p.aimAngle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
  } else if (moveDir.len > 0.05) {
    p.aimAngle = p.moveAngle;
  }

  // Dash with i-frames
  if (input.pressed('dash', 5) && p.dashCd <= 0) {
    const dDir = moveDir.len > 0.05 ? moveDir : { x: Math.cos(p.aimAngle), y: Math.sin(p.aimAngle), len: 1 };
    p.dashDirX = dDir.x;
    p.dashDirY = dDir.y;
    p.dashTimer = PLAYER_DASH_DURATION;
    p.dashCd = PLAYER_DASH_COOLDOWN;
    p.invulnTimer = Math.max(p.invulnTimer, PLAYER_DASH_DURATION + 0.08);
    p.vx = dDir.x * PLAYER_DASH_SPEED;
    p.vy = dDir.y * PLAYER_DASH_SPEED;
    ctx.emit({ kind: 'dash', x: p.x, y: p.y, angle: Math.atan2(dDir.y, dDir.x) });
  }

  if (p.dashTimer > 0) {
    p.vx = p.dashDirX * PLAYER_DASH_SPEED;
    p.vy = p.dashDirY * PLAYER_DASH_SPEED;
  } else {
    const targetVx = moveDir.x * PLAYER_SPEED;
    const targetVy = moveDir.y * PLAYER_SPEED;
    p.vx += (targetVx - p.vx) * Math.min(1, ctx.dt * 14);
    p.vy += (targetVy - p.vy) * Math.min(1, ctx.dt * 14);
  }

  p.x = clamp(p.x + p.vx * ctx.dt, ARENA_MARGIN + 18, WORLD_W - ARENA_MARGIN - 18);
  p.y = clamp(p.y + p.vy * ctx.dt, ARENA_MARGIN + 22, WORLD_H - ARENA_MARGIN - 22);

  // Softly push player out of Sanctuary Core pedestal center so hero doesn't clip through crystal
  const dCore = dist2D(p.x, p.y, w.core.x, w.core.y);
  const minPlayerCore = CORE_RADIUS + 18;
  if (dCore < minPlayerCore && dCore > 0.01) {
    const push = normalizeSafe2D(p.x - w.core.x, p.y - w.core.y);
    p.x = w.core.x + push.x * minPlayerCore;
    p.y = w.core.y + push.y * minPlayerCore;
  }
  p.stridePhase += Math.hypot(p.vx, p.vy) * ctx.dt * 0.072;

  // Overdrive Lightning + Shield Pulse (E / Right-Click)
  const wantOverdrive = input.pressed('overdrive', 5) || input.secondaryPressed;
  if (wantOverdrive && p.overdrive >= OVERDRIVE_MAX) {
    triggerOverdrive(w, ctx);
  }

  // Close-Range Blade Slash (explicit Slash key OR smart melee combo when firing near enemy)
  const nearDist = nearest ? dist2D(p.x, p.y, nearest.x, nearest.y) : Infinity;
  const wantSlash =
    input.pressed('slash', 5) ||
    ((input.held('fire') || input.pointerDown) && nearDist <= PLAYER_SLASH_RANGE * 0.92 && p.slashCd <= 0);
  if (wantSlash && p.slashCd <= 0) {
    p.slashCd = PLAYER_SLASH_COOLDOWN;
    const slashAng = nearest && nearDist <= PLAYER_SLASH_RANGE * 1.15
      ? Math.atan2(nearest.y - p.y, nearest.x - p.x)
      : p.aimAngle;
    performBladeSlash(w, slashAng, ctx);
  }

  // Primary Arcane Bolt
  const wantFire = input.held('fire') || input.pressed('fire', 4) || input.pointerDown;
  if (wantFire && p.fireCd <= 0) {
    p.fireCd = PLAYER_FIRE_COOLDOWN;
    fireArcaneBolt(w, p.aimAngle, ctx);
  }

  // Escalating Wave Director
  const waveDef = getWaveDefinition(w.wave);
  w.spawnTimer -= ctx.dt;
  if (waveDef.bossWave && !w.bossSpawnedThisWave && w.waveSpawned >= 4) {
    w.bossSpawnedThisWave = true;
    spawnEnemy(w, 'warden', ctx, { x: WORLD_W * 0.5, y: ARENA_MARGIN + 52 });
    w.bannerText = `WAVE ${String(w.wave).padStart(2, '0')} · STORM WARDEN ARRIVES!`;
    w.bannerTimer = 3.0;
    ctx.emit({ kind: 'waveBanner', wave: w.wave, bossWave: true });
  } else if (w.spawnTimer <= 0 && w.waveSpawned < waveDef.quota && w.enemies.length < waveDef.maxActive) {
    const kind = ctx.rng.weighted(waveDef.weights);
    spawnEnemy(w, kind, ctx);
    w.waveSpawned += 1;
    w.spawnTimer = waveDef.spawnInterval;
  }

  stepProjectiles(w, ctx);
  stepTelegraphs(w, ctx);
  stepEnemies(w, ctx);
  stepPickups(w, ctx);

  // Advance Wave once quota + boss are cleared (or safety timer if wave drags past 38s)
  const waveCleared =
    w.waveSpawned >= waveDef.quota &&
    w.enemies.length === 0 &&
    (!waveDef.bossWave || w.bossSpawnedThisWave);
  if (waveCleared) {
    w.wave += 1;
    const nextDef = getWaveDefinition(w.wave);
    w.waveElapsed = 0;
    w.waveQuota = nextDef.quota;
    w.waveSpawned = 0;
    w.waveKills = 0;
    w.bossSpawnedThisWave = false;
    w.spawnTimer = 1.05;
    w.score += 150 * (w.wave - 1);
    p.overdrive = Math.min(OVERDRIVE_MAX, p.overdrive + 20);
    w.core.hp = Math.min(w.core.maxHp, w.core.hp + 15);
    w.bannerText = nextDef.bossWave
      ? `WAVE ${String(w.wave).padStart(2, '0')} · BOSS APPROACHING`
      : `WAVE ${String(w.wave).padStart(2, '0')} · ARCANE SURGE`;
    w.bannerTimer = 2.6;
    ctx.emit({ kind: 'waveBanner', wave: w.wave, bossWave: nextDef.bossWave });
  }
}

export function inspectBastionWorld(w: BastionWorld): WorldInspection {
  const entities: InspectedEntity[] = [];
  const showHero = w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'hero';
  if (showHero) {
    entities.push({
      id: 'player',
      tag: 'player',
      x: w.player.x,
      y: w.player.y,
      vx: w.player.vx,
      vy: w.player.vy,
      w: PLAYER_VISUAL_W,
      h: PLAYER_VISUAL_H,
      radius: PLAYER_HURT_RADIUS,
      hp: w.player.hp,
      maxHp: w.player.maxHp,
    });
  }

  if (w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'vfx') {
    entities.push({
      id: 'sanctuary_core',
      tag: 'goal',
      x: w.core.x,
      y: w.core.y,
      w: CORE_RADIUS * 2,
      h: CORE_RADIUS * 2,
      radius: CORE_RADIUS,
      hp: w.core.hp,
      maxHp: w.core.maxHp,
    });
  }

  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e) continue;
    entities.push({
      id: e.id,
      tag: 'enemy',
      x: e.x,
      y: e.y,
      vx: e.vx,
      vy: e.vy,
      w: e.radius * 2,
      h: e.radius * 2,
      radius: e.radius,
      hp: e.hp,
      maxHp: e.maxHp,
    });
  }

  for (let i = 0; i < w.telegraphs.length; i += 1) {
    const tz = w.telegraphs[i];
    if (!tz || tz.detonated) continue;
    entities.push({
      id: tz.id,
      tag: 'hazard',
      x: tz.x,
      y: tz.y,
      radius: tz.radius,
    });
  }

  for (let i = 0; i < w.projectiles.length; i += 1) {
    const pr = w.projectiles[i];
    if (!pr) continue;
    entities.push({
      id: pr.id,
      tag: 'projectile',
      x: pr.x,
      y: pr.y,
      vx: pr.vx,
      vy: pr.vy,
      radius: pr.radius,
    });
  }

  for (let i = 0; i < w.pickups.length; i += 1) {
    const pk = w.pickups[i];
    if (!pk) continue;
    entities.push({
      id: pk.id,
      tag: 'pickup',
      x: pk.x,
      y: pk.y,
      w: pk.radius * 2,
      h: pk.radius * 2,
      radius: pk.radius,
    });
  }

  return {
    score: w.score,
    wave: w.wave,
    objective: 'Defend the Sanctuary Core from escalating arcane waves and the Storm Warden',
    outcome: w.outcome,
    bounds: { minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H, plane: 'xy' },
    hud: {
      HP: `${w.player.hp}/${w.player.maxHp}`,
      CORE: `${Math.round((w.core.hp / w.core.maxHp) * 100)}%`,
      OVERDRIVE: `${Math.round(w.player.overdrive)}%`,
    },
    entities,
    extra: {
      kills: w.kills,
      combo: w.player.combo,
      coreHp: w.core.hp,
      bossActive: w.bossActiveId !== null,
    },
  };
}
