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
  BOLT_HIT_RADIUS,
  BOLT_SPEED,
  CORE_MAX_HP,
  CORE_RADIUS,
  CORE_X,
  CORE_Y,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_SPEED,
  ENEMY_ARCHETYPES,
  getWaveBlueprint,
  HERO_HURT_RADIUS,
  HERO_MAX_HP,
  HERO_MOVE_SPEED,
  HERO_VISUAL_RADIUS,
  OVERDRIVE_MAX,
  SLASH_ARC_HALF,
  SLASH_COOLDOWN,
  SLASH_DAMAGE,
  SLASH_HIT_RADIUS,
  SLASH_TRIGGER_RANGE,
  WORLD_H,
  WORLD_W,
  type EnemyKind,
} from '../content/catalog.ts';
import {
  damageEnemy,
  hurtCore,
  hurtPlayer,
  makeEnemy,
  pickWeightedEnemy,
  queuePortalSpawn,
  spawnPickup,
  triggerOverdrive,
  wrapAngleDiff,
} from './combat.ts';
import type { AetherAction, AetherWorld, EnemyEntity, GalleryFocus, PickupEntity, SimEvent } from './types.ts';

export const GALLERY_ROW1_Y = 198;
export const GALLERY_ROW1_XS: readonly number[] = [128, 258.6, 389.3, 520, 650.7, 781.3, 912];

function resolveGalleryFocus(scene: string | null, params: Readonly<Record<string, string>>): GalleryFocus {
  if (!scene) return null;
  const sub = scene === 'gallery' ? (params['id'] ?? params['entry'] ?? '') : scene.startsWith('gallery:') ? scene.slice(8) : null;
  if (sub === null) return null;
  if (
    sub === 'hero' ||
    sub === 'core' ||
    sub === 'wisp' ||
    sub === 'sentinel' ||
    sub === 'brute' ||
    sub === 'warden' ||
    sub === 'pickup'
  ) {
    return sub;
  }
  return 'all';
}

export function createAetherWorld(ctx: SimInitContext): AetherWorld {
  const galleryFocus = resolveGalleryFocus(ctx.scene, ctx.params);
  const bp1 = getWaveBlueprint(1);

  const world: AetherWorld = {
    scene: ctx.scene,
    galleryFocus,
    elapsed: 0,
    nextId: 1,
    px: CORE_X,
    py: CORE_Y + 94,
    vx: 0,
    vy: 0,
    aimAngle: -Math.PI * 0.35,
    moveAngle: -Math.PI * 0.5,
    stridePhase: 0,
    hp: HERO_MAX_HP,
    maxHp: HERO_MAX_HP,
    invuln: 0,
    dashCd: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    boltCd: 0,
    slashCd: 0,
    slashVisualTimer: 0,
    slashVisualAngle: 0,
    overdrive: 35,
    shieldTimer: 0,
    healAuraTimer: 0,
    coreHp: CORE_MAX_HP,
    coreMaxHp: CORE_MAX_HP,
    coreHitFlash: 0,
    coreSpin: 0,
    score: 0,
    combo: 1,
    comboTimer: 0,
    wave: 1,
    waveKills: 0,
    waveKillsRequired: bp1.totalKills,
    waveBannerTimer: 0,
    bossSpawnedThisWave: false,
    spawnTimer: 1.4,
    healDropTimer: 14,
    killsTotal: 0,
    enemies: [],
    projectiles: [],
    telegraphs: [],
    pickups: [],
    portals: [],
  };

  if (galleryFocus !== null) {
    const cy = galleryFocus === 'all' ? GALLERY_ROW1_Y : WORLD_H * 0.5;
    const cx = WORLD_W * 0.5;
    world.px = galleryFocus === 'all' ? (GALLERY_ROW1_XS[0] ?? 128) : cx;
    world.py = cy;
    world.aimAngle = 0.25;
    world.overdrive = 100;
    world.score = 4850;
    world.wave = 3;

    const specs: readonly [GalleryFocus, EnemyKind, number, number][] = [
      ['wisp', 'wisp', GALLERY_ROW1_XS[2] ?? 389.3, 1],
      ['sentinel', 'sentinel', GALLERY_ROW1_XS[3] ?? 520, 1],
      ['brute', 'brute', GALLERY_ROW1_XS[4] ?? 650.7, 1],
      ['warden', 'warden', GALLERY_ROW1_XS[5] ?? 781.3, 3],
    ];
    for (let i = 0; i < specs.length; i += 1) {
      const sp = specs[i];
      if (!sp) continue;
      if (galleryFocus === 'all' || galleryFocus === sp[0]) {
        const e = makeEnemy(world, sp[1], galleryFocus === 'all' ? sp[2] : cx, cy, sp[3], 0.3 + i * 0.6);
        e.angle = sp[1] === 'warden' ? Math.PI * 0.5 : 0.2;
        world.enemies.push(e);
      }
    }
    if (galleryFocus === 'all' || galleryFocus === 'pickup') {
      const px = galleryFocus === 'all' ? (GALLERY_ROW1_XS[6] ?? 912) : cx;
      spawnPickup(world, 'shard', px - 18, cy, 50, 0.4);
      spawnPickup(world, 'heal', px + 18, cy, 20, 1.9);
    }
    return world;
  }

  // Pristine Title Vista & Immediate Action Framing
  const starterSpawns: readonly { kind: EnemyKind; x: number; y: number }[] = [
    { kind: 'wisp', x: CORE_X - 245, y: CORE_Y - 110 },
    { kind: 'wisp', x: CORE_X + 250, y: CORE_Y - 96 },
    { kind: 'sentinel', x: CORE_X - 220, y: CORE_Y + 118 },
    { kind: 'wisp', x: CORE_X + 235, y: CORE_Y + 112 },
  ];
  for (const s of starterSpawns) {
    world.enemies.push(makeEnemy(world, s.kind, s.x, s.y, 1, ctx.rng.range(0, Math.PI * 2)));
  }

  const shardOffsets: readonly (readonly [number, number])[] = [
    [-135, -72],
    [138, -68],
    [-128, 88],
    [132, 92],
  ];
  for (let i = 0; i < shardOffsets.length; i += 1) {
    const off = shardOffsets[i];
    if (off) spawnPickup(world, 'shard', CORE_X + off[0], CORE_Y + off[1], 50, i * 1.4);
  }
  return world;
}

function findNearestEnemy(w: AetherWorld, maxDist = Infinity): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestDist = maxDist;
  for (const e of w.enemies) {
    const d = dist2D(w.px, w.py, e.x, e.y);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

function stepEnemies(w: AetherWorld, dt: number, ctx: SimTickContext<SimEvent>): void {
  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e) continue;
    const spec = ENEMY_ARCHETYPES[e.kind];
    e.animPhase += dt * (e.kind === 'wisp' ? 7.5 : 4.2);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.vx *= Math.max(0, 1 - dt * 8);
      e.vy *= Math.max(0, 1 - dt * 8);
      e.x = clamp(e.x + e.vx * dt, ARENA_MIN_X + e.radius, ARENA_MAX_X - e.radius);
      e.y = clamp(e.y + e.vy * dt, ARENA_MIN_Y + e.radius, ARENA_MAX_Y - e.radius);
      continue;
    }
    if (e.shieldBrokenTimer > 0) {
      e.shieldBrokenTimer = Math.max(0, e.shieldBrokenTimer - dt);
      if (e.shieldBrokenTimer <= 0 && spec.hasShield) {
        e.shieldHp = Math.round(45 * (1 + (w.wave - 1) * 0.12));
      }
    }
    if (e.attackCd > 0) e.attackCd = Math.max(0, e.attackCd - dt);

    const dPlayer = dist2D(e.x, e.y, w.px, w.py);
    const dCore = dist2D(e.x, e.y, CORE_X, CORE_Y);
    const chasePlayer = e.kind === 'wisp' ? dPlayer < dCore + 75 : dPlayer < dCore + 40;
    const targetX = chasePlayer ? w.px : CORE_X;
    const targetY = chasePlayer ? w.py : CORE_Y;
    const targetDist = chasePlayer ? dPlayer : dCore;

    if (e.lungeTimer > 0) {
      e.lungeTimer = Math.max(0, e.lungeTimer - dt);
      e.vx = e.lungeVx;
      e.vy = e.lungeVy;
    } else if (e.telegraphTimer > 0) {
      e.telegraphTimer -= dt;
      e.vx *= Math.max(0, 1 - dt * 10);
      e.vy *= Math.max(0, 1 - dt * 10);
      if (e.telegraphTimer <= 0) {
        if (e.kind === 'wisp') {
          const lDir = normalizeSafe2D(e.telegraphTargetX - e.x, e.telegraphTargetY - e.y);
          e.lungeTimer = 0.28;
          e.lungeVx = lDir.x * 365;
          e.lungeVy = lDir.y * 365;
        } else if (e.kind === 'sentinel') {
          if (dist2D(e.x, e.y, w.px, w.py) <= 68) hurtPlayer(w, ctx);
          if (dist2D(e.x, e.y, CORE_X, CORE_Y) <= CORE_RADIUS + 48) {
            hurtCore(w, spec.coreDamage, CORE_X, CORE_Y, ctx);
          }
        } else if (e.kind === 'warden') {
          if (e.wardenPattern % 2 === 1) {
            for (let k = 0; k < 8; k += 1) {
              const a = e.angle + (k / 8) * Math.PI * 2;
              w.nextId += 1;
              w.projectiles.push({
                id: `eorb_${w.nextId}`,
                friendly: false,
                x: e.x + Math.cos(a) * 24,
                y: e.y + Math.sin(a) * 24,
                vx: Math.cos(a) * 215,
                vy: Math.sin(a) * 215,
                angle: a,
                radius: 7.5,
                damage: 1,
                life: 2.3,
                pierce: 0,
                colorHex: 0xc084fc,
              });
            }
          }
          e.wardenPattern += 1;
        }
        e.attackCd = spec.attackCooldown;
      }
    } else {
      const seek = normalizeSafe2D(targetX - e.x, targetY - e.y);
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < w.enemies.length; j += 1) {
        if (i === j) continue;
        const other = w.enemies[j];
        if (!other) continue;
        const dd = dist2D(e.x, e.y, other.x, other.y);
        const minSep = e.radius + other.radius + 10;
        if (dd < minSep && dd > 0.01) {
          const push = (minSep - dd) / minSep;
          sepX += ((e.x - other.x) / dd) * push * 130;
          sepY += ((e.y - other.y) / dd) * push * 130;
        }
      }
      const stopRange = e.kind === 'brute' ? 195 : e.kind === 'warden' ? 175 : 22;
      const moveFactor = targetDist > stopRange ? 1 : 0.15;
      e.vx += (seek.x * spec.speed * moveFactor + sepX - e.vx) * Math.min(1, dt * 7);
      e.vy += (seek.y * spec.speed * moveFactor + sepY - e.vy) * Math.min(1, dt * 7);
      e.angle = Math.atan2(targetY - e.y, targetX - e.x);

      if (e.attackCd <= 0 && targetDist <= spec.attackRange) {
        const dur = e.telegraphDuration;
        if (e.kind === 'brute') {
          w.nextId += 1;
          const tzId = `tz_${w.nextId}`;
          const tx = clamp(targetX + ctx.rng.range(-18, 18), ARENA_MIN_X + 40, ARENA_MAX_X - 40);
          const ty = clamp(targetY + ctx.rng.range(-18, 18), ARENA_MIN_Y + 40, ARENA_MAX_Y - 40);
          w.telegraphs.push({
            id: tzId, x: tx, y: ty, radius: 48, timer: dur, duration: dur,
            damagePlayer: 1, damageCore: spec.coreDamage, enemyKind: 'brute',
          });
          ctx.emit({ kind: 'telegraph', id: tzId, x: tx, y: ty, radius: 48, duration: dur, enemyKind: 'brute' });
          e.telegraphTimer = 0.45;
          e.attackCd = spec.attackCooldown;
        } else if (e.kind === 'warden') {
          if (e.wardenPattern % 2 === 0) {
            const ringTargets: readonly (readonly [number, number])[] = [
              [w.px, w.py],
              [CORE_X + Math.cos(e.angle + 1.2) * 85, CORE_Y + Math.sin(e.angle + 1.2) * 85],
              [CORE_X + Math.cos(e.angle - 1.2) * 85, CORE_Y + Math.sin(e.angle - 1.2) * 85],
            ];
            for (const rt of ringTargets) {
              const rx = clamp(rt[0], ARENA_MIN_X + 44, ARENA_MAX_X - 44);
              const ry = clamp(rt[1], ARENA_MIN_Y + 44, ARENA_MAX_Y - 44);
              w.nextId += 1;
              const tzId = `tz_${w.nextId}`;
              w.telegraphs.push({
                id: tzId, x: rx, y: ry, radius: 52, timer: dur, duration: dur,
                damagePlayer: 1, damageCore: 14, enemyKind: 'warden',
              });
              ctx.emit({ kind: 'telegraph', id: tzId, x: rx, y: ry, radius: 52, duration: dur, enemyKind: 'warden' });
            }
            e.telegraphTimer = 0.55;
            e.wardenPattern += 1;
            e.attackCd = spec.attackCooldown;
          } else {
            e.telegraphTimer = 0.72;
            e.telegraphTargetX = targetX;
            e.telegraphTargetY = targetY;
            ctx.emit({
              kind: 'telegraph', id: `wbar_${e.id}_${Math.floor(w.elapsed * 10)}`,
              x: e.x, y: e.y, radius: 56, duration: 0.72, enemyKind: 'warden',
            });
          }
        } else {
          e.telegraphTimer = dur;
          e.telegraphTargetX = targetX;
          e.telegraphTargetY = targetY;
          ctx.emit({
            kind: 'telegraph', id: `tele_${e.id}_${Math.floor(w.elapsed * 10)}`,
            x: e.kind === 'wisp' ? targetX : e.x,
            y: e.kind === 'wisp' ? targetY : e.y,
            radius: e.kind === 'wisp' ? 32 : 54,
            duration: dur,
            enemyKind: e.kind,
          });
        }
      }
    }

    e.x = clamp(e.x + e.vx * dt, ARENA_MIN_X + e.radius, ARENA_MAX_X - e.radius);
    e.y = clamp(e.y + e.vy * dt, ARENA_MIN_Y + e.radius, ARENA_MAX_Y - e.radius);

    if (dist2D(e.x, e.y, w.px, w.py) <= HERO_HURT_RADIUS + e.radius * 0.85) {
      hurtPlayer(w, ctx);
    }
    const coreTouch = dist2D(e.x, e.y, CORE_X, CORE_Y);
    if (coreTouch <= CORE_RADIUS + e.radius + 4) {
      const push = normalizeSafe2D(e.x - CORE_X, e.y - CORE_Y);
      e.x = CORE_X + (push.len > 0.01 ? push.x : 1) * (CORE_RADIUS + e.radius + 6);
      e.y = CORE_Y + (push.len > 0.01 ? push.y : 0) * (CORE_RADIUS + e.radius + 6);
      if (e.attackCd <= 0.2) {
        hurtCore(w, spec.coreDamage, CORE_X + push.x * CORE_RADIUS, CORE_Y + push.y * CORE_RADIUS, ctx);
        e.attackCd = spec.attackCooldown * 0.75;
      }
    }
  }
}

export function stepAetherWorld(
  w: AetherWorld,
  input: InputSnapshot<AetherAction>,
  ctx: SimTickContext<SimEvent>,
): void {
  const dt = ctx.dt;
  w.coreSpin += dt * 1.45;

  if (w.galleryFocus !== null) {
    w.elapsed += dt;
    w.aimAngle = 0.25 + Math.sin(ctx.time * 1.1) * 0.35;
    w.stridePhase = ctx.time * 2.2;
    for (const e of w.enemies) {
      e.animPhase += dt * 3.1;
      e.angle = 0.25 + Math.sin(ctx.time * 0.9 + e.animPhase * 0.2) * 0.28;
    }
    return;
  }

  if (w.hp <= 0 || w.coreHp <= 0) return;

  w.elapsed += dt;
  if (w.invuln > 0) w.invuln = Math.max(0, w.invuln - dt);
  if (w.dashCd > 0) w.dashCd = Math.max(0, w.dashCd - dt);
  if (w.dashTimer > 0) w.dashTimer = Math.max(0, w.dashTimer - dt);
  if (w.boltCd > 0) w.boltCd = Math.max(0, w.boltCd - dt);
  if (w.slashCd > 0) w.slashCd = Math.max(0, w.slashCd - dt);
  if (w.slashVisualTimer > 0) w.slashVisualTimer = Math.max(0, w.slashVisualTimer - dt);
  if (w.shieldTimer > 0) w.shieldTimer = Math.max(0, w.shieldTimer - dt);
  if (w.healAuraTimer > 0) w.healAuraTimer = Math.max(0, w.healAuraTimer - dt);
  if (w.coreHitFlash > 0) w.coreHitFlash = Math.max(0, w.coreHitFlash - dt);
  if (w.waveBannerTimer > 0) w.waveBannerTimer = Math.max(0, w.waveBannerTimer - dt);
  if (w.comboTimer > 0) {
    w.comboTimer = Math.max(0, w.comboTimer - dt);
    if (w.comboTimer <= 0) w.combo = 1;
  }
  w.overdrive = Math.min(OVERDRIVE_MAX, w.overdrive + dt * 1.4);

  // Movement & Phase Dash
  const mx = input.moveX || input.axis('left', 'right');
  const my = input.moveY || input.axis('up', 'down');
  const moveDir = normalizeSafe2D(mx, my);

  if (input.pressed('dash', 5) && w.dashCd <= 0) {
    const dashDir = moveDir.len > 0.08 ? moveDir : { x: Math.cos(w.aimAngle), y: Math.sin(w.aimAngle), len: 1 };
    w.dashCd = DASH_COOLDOWN;
    w.dashTimer = DASH_DURATION;
    w.dashVx = dashDir.x * DASH_SPEED;
    w.dashVy = dashDir.y * DASH_SPEED;
    w.moveAngle = Math.atan2(dashDir.y, dashDir.x);
    ctx.emit({ kind: 'dash', x: w.px, y: w.py, angle: w.moveAngle });
  }

  if (w.dashTimer > 0) {
    w.vx = w.dashVx;
    w.vy = w.dashVy;
  } else {
    const blend = Math.min(1, dt * 14);
    w.vx += (moveDir.x * HERO_MOVE_SPEED - w.vx) * blend;
    w.vy += (moveDir.y * HERO_MOVE_SPEED - w.vy) * blend;
    if (moveDir.len > 0.08) w.moveAngle = Math.atan2(moveDir.y, moveDir.x);
  }

  w.px = clamp(w.px + w.vx * dt, ARENA_MIN_X + HERO_VISUAL_RADIUS, ARENA_MAX_X - HERO_VISUAL_RADIUS);
  w.py = clamp(w.py + w.vy * dt, ARENA_MIN_Y + HERO_VISUAL_RADIUS, ARENA_MAX_Y - HERO_VISUAL_RADIUS);

  const coreDist = dist2D(w.px, w.py, CORE_X, CORE_Y);
  const coreMinDist = CORE_RADIUS + HERO_VISUAL_RADIUS + 2;
  if (coreDist < coreMinDist) {
    const push = normalizeSafe2D(w.px - CORE_X, w.py - CORE_Y);
    w.px = CORE_X + (push.len > 0.01 ? push.x : 0) * coreMinDist;
    w.py = CORE_Y + (push.len > 0.01 ? push.y : 1) * coreMinDist;
  }
  w.stridePhase += Math.hypot(w.vx, w.vy) * dt * 0.068;

  // Aiming
  const nearest = findNearestEnemy(w, 460);
  if (input.activeDevice === 'mouse' && (input.pointerDown || input.pointerNormX !== 0 || input.pointerNormY !== 0)) {
    const camX = clamp(w.px + w.vx * 0.12, 290, WORLD_W - 290);
    const camY = clamp(w.py + w.vy * 0.12, 155, WORLD_H - 155);
    w.aimAngle = Math.atan2(camY + (input.pointerNormY - 0.5) * 360 - w.py, camX + (input.pointerNormX - 0.5) * 640 - w.px);
  } else if (nearest) {
    w.aimAngle = Math.atan2(nearest.y - w.py, nearest.x - w.px);
  } else if (moveDir.len > 0.08) {
    w.aimAngle = w.moveAngle;
  }

  if ((input.pressed('overdrive', 5) || input.secondaryPressed) && w.overdrive >= OVERDRIVE_MAX) {
    triggerOverdrive(w, ctx);
  }

  const wantSlash = input.pressed('slash', 4) || input.held('slash');
  const wantFire = input.held('fire') || input.pointerDown;
  const closeEnemy = findNearestEnemy(w, SLASH_TRIGGER_RANGE);

  if ((wantSlash || (wantFire && closeEnemy !== null)) && w.slashCd <= 0) {
    w.slashCd = SLASH_COOLDOWN;
    w.slashVisualTimer = 0.22;
    const slashDir = closeEnemy ? Math.atan2(closeEnemy.y - w.py, closeEnemy.x - w.px) : w.aimAngle;
    w.aimAngle = slashDir;
    w.slashVisualAngle = slashDir;
    let landedCrit = false;
    for (const e of w.enemies) {
      const d = dist2D(w.px, w.py, e.x, e.y);
      if (d <= SLASH_HIT_RADIUS + e.radius) {
        const angToE = Math.atan2(e.y - w.py, e.x - w.px);
        if (d < 36 || Math.abs(wrapAngleDiff(angToE, slashDir)) <= SLASH_ARC_HALF) {
          if (e.shieldHp > 0) landedCrit = true;
          damageEnemy(w, e, SLASH_DAMAGE, angToE, { melee: true, crit: e.shieldHp > 0 }, ctx);
        }
      }
    }
    w.enemies = w.enemies.filter((e) => e.hp > 0);
    ctx.emit({ kind: 'slash', x: w.px + Math.cos(slashDir) * 20, y: w.py + Math.sin(slashDir) * 20, angle: slashDir, crit: landedCrit });
  } else if (wantFire && w.boltCd <= 0) {
    w.boltCd = BOLT_COOLDOWN;
    const muzzleX = w.px + Math.cos(w.aimAngle) * 22;
    const muzzleY = w.py + Math.sin(w.aimAngle) * 22;
    const spreadAngles = w.wave >= 3 ? [-0.075, 0.075] : [0];
    for (const offset of spreadAngles) {
      const a = w.aimAngle + offset;
      w.nextId += 1;
      w.projectiles.push({
        id: `bolt_${w.nextId}`, friendly: true, x: muzzleX, y: muzzleY,
        vx: Math.cos(a) * BOLT_SPEED, vy: Math.sin(a) * BOLT_SPEED, angle: a,
        radius: BOLT_HIT_RADIUS, damage: w.wave >= 3 ? Math.round(BOLT_DAMAGE * 0.78) : BOLT_DAMAGE,
        life: 1.05, pierce: w.wave >= 5 ? 1 : 0, colorHex: 0x22d3ee,
      });
    }
    ctx.emit({ kind: 'muzzle', x: muzzleX, y: muzzleY, angle: w.aimAngle });
  }

  // Portals & Wave Director
  for (let i = w.portals.length - 1; i >= 0; i -= 1) {
    const p = w.portals[i];
    if (!p) continue;
    p.timer -= dt;
    if (!p.spawned && p.timer <= 0.16) {
      p.spawned = true;
      w.enemies.push(makeEnemy(w, p.spawnKind, p.x, p.y, w.wave, ctx.rng.range(0, 6.28)));
    }
    if (p.timer <= 0) w.portals.splice(i, 1);
  }

  const bp = getWaveBlueprint(w.wave);
  if (bp.bossWave && !w.bossSpawnedThisWave && w.enemies.every((e) => e.kind !== 'warden')) {
    w.bossSpawnedThisWave = true;
    queuePortalSpawn(w, 'warden', ctx, 1);
  }
  w.spawnTimer -= dt;
  const activeCount = w.enemies.length + w.portals.length;
  if (activeCount < 4) {
    // Keep arena combat consistently lively (4-8 active hostiles)
    const needed = Math.min(2, 4 - activeCount);
    for (let k = 0; k < needed; k += 1) {
      queuePortalSpawn(w, pickWeightedEnemy(ctx.rng, w.wave), ctx);
    }
    w.spawnTimer = bp.spawnInterval * 0.55;
  } else if (w.spawnTimer <= 0 && activeCount < bp.targetActive) {
    queuePortalSpawn(w, pickWeightedEnemy(ctx.rng, w.wave), ctx);
    w.spawnTimer = bp.spawnInterval;
  }

  w.healDropTimer -= dt;
  if (w.healDropTimer <= 0) {
    w.healDropTimer = 16;
    if (w.hp < w.maxHp || w.coreHp < w.coreMaxHp * 0.8) {
      const a = ctx.rng.angle();
      const rad = ctx.rng.range(115, 195);
      spawnPickup(w, 'heal', CORE_X + Math.cos(a) * rad, CORE_Y + Math.sin(a) * rad, 22, ctx.rng.range(0, 6.28));
    }
  }

  const bossAlive = w.enemies.some((e) => e.kind === 'warden') || w.portals.some((p) => p.spawnKind === 'warden');
  if (w.waveKills >= w.waveKillsRequired && (!bp.bossWave || (w.bossSpawnedThisWave && !bossAlive))) {
    w.wave += 1;
    w.waveKills = 0;
    w.waveKillsRequired = getWaveBlueprint(w.wave).totalKills;
    w.bossSpawnedThisWave = false;
    w.waveBannerTimer = 2.4;
    w.coreHp = Math.min(w.coreMaxHp, w.coreHp + 18);
    w.hp = Math.min(w.maxHp, w.hp + 1);
    w.score += 350 * w.wave;
    ctx.emit({ kind: 'wave_clear', wave: w.wave });
    queuePortalSpawn(w, pickWeightedEnemy(ctx.rng, w.wave), ctx, 0);
    queuePortalSpawn(w, pickWeightedEnemy(ctx.rng, w.wave), ctx, 4);
  }

  stepEnemies(w, dt, ctx);

  // Ground Telegraphs
  for (let i = w.telegraphs.length - 1; i >= 0; i -= 1) {
    const tz = w.telegraphs[i];
    if (!tz) continue;
    tz.timer -= dt;
    if (tz.timer <= 0) {
      if (dist2D(tz.x, tz.y, w.px, w.py) <= tz.radius * 0.88 + HERO_HURT_RADIUS) hurtPlayer(w, ctx);
      if (dist2D(tz.x, tz.y, CORE_X, CORE_Y) <= tz.radius + CORE_RADIUS * 0.7) {
        hurtCore(w, tz.damageCore, tz.x, tz.y, ctx);
      }
      ctx.emit({ kind: 'kill', x: tz.x, y: tz.y, enemyKind: tz.enemyKind, points: 0, boss: false });
      w.telegraphs.splice(i, 1);
    }
  }

  // Projectiles
  for (let i = w.projectiles.length - 1; i >= 0; i -= 1) {
    const pr = w.projectiles[i];
    if (!pr) continue;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    if (pr.life <= 0 || pr.x < ARENA_MIN_X - 10 || pr.x > ARENA_MAX_X + 10 || pr.y < ARENA_MIN_Y - 10 || pr.y > ARENA_MAX_Y + 10) {
      w.projectiles.splice(i, 1);
      continue;
    }
    if (pr.friendly) {
      let consumed = false;
      for (const e of w.enemies) {
        if (e.hp <= 0) continue;
        if (dist2D(pr.x, pr.y, e.x, e.y) <= pr.radius + e.radius * 1.15) {
          damageEnemy(w, e, pr.damage, pr.angle, { melee: false }, ctx);
          if (pr.pierce > 0) pr.pierce -= 1;
          else { consumed = true; break; }
        }
      }
      if (consumed) w.projectiles.splice(i, 1);
    } else {
      if (dist2D(pr.x, pr.y, w.px, w.py) <= pr.radius * 0.8 + HERO_HURT_RADIUS) {
        hurtPlayer(w, ctx);
        w.projectiles.splice(i, 1);
      } else if (dist2D(pr.x, pr.y, CORE_X, CORE_Y) <= pr.radius + CORE_RADIUS) {
        hurtCore(w, 8, pr.x, pr.y, ctx);
        w.projectiles.splice(i, 1);
      }
    }
  }
  w.enemies = w.enemies.filter((e) => e.hp > 0);

  // Pickups
  for (let i = w.pickups.length - 1; i >= 0; i -= 1) {
    const pk: PickupEntity | undefined = w.pickups[i];
    if (!pk) continue;
    pk.life -= dt;
    pk.phase += dt * 4.2;
    const d = dist2D(w.px, w.py, pk.x, pk.y);
    if (d < 110 && d > 1) {
      const pull = normalizeSafe2D(w.px - pk.x, w.py - pk.y);
      const pullSpeed = (1 - d / 110) * 290 + 70;
      pk.x += pull.x * pullSpeed * dt;
      pk.y += pull.y * pullSpeed * dt;
    }
    if (d <= 28) {
      if (pk.kind === 'shard') {
        const pts = Math.round(pk.value * (1 + (w.combo - 1) * 0.15));
        w.score += pts;
        w.overdrive = Math.min(OVERDRIVE_MAX, w.overdrive + 16);
        ctx.emit({ kind: 'pickup_shard', x: pk.x, y: pk.y, points: pts });
      } else {
        w.hp = Math.min(w.maxHp, w.hp + 1);
        w.coreHp = Math.min(w.coreMaxHp, w.coreHp + pk.value);
        w.healAuraTimer = 1.65;
        ctx.emit({ kind: 'pickup_heal', x: w.px, y: w.py, amount: pk.value });
      }
      w.pickups.splice(i, 1);
    } else if (pk.life <= 0) {
      w.pickups.splice(i, 1);
    }
  }
}

export function inspectAetherWorld(w: AetherWorld): WorldInspection {
  const showHero = w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'hero';
  const showCore = w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'core';
  const entities: InspectedEntity[] = [];

  if (showHero) {
    entities.push({
      id: 'player', tag: 'player', x: w.px, y: w.py, vx: w.vx, vy: w.vy,
      w: 38, h: 46, radius: HERO_VISUAL_RADIUS, hp: w.hp, maxHp: w.maxHp,
    });
  }
  if (showCore) {
    const cx = w.galleryFocus === 'all' ? (GALLERY_ROW1_XS[1] ?? 258.6) : CORE_X;
    const cy = w.galleryFocus === 'all' ? GALLERY_ROW1_Y : CORE_Y;
    entities.push({
      id: 'sanctuary_core', tag: 'goal', x: cx, y: cy, w: 58, h: 58,
      radius: CORE_RADIUS, hp: w.coreHp, maxHp: w.coreMaxHp,
    });
  }
  for (const e of w.enemies) {
    entities.push({ id: e.id, tag: 'enemy', x: e.x, y: e.y, vx: e.vx, vy: e.vy, radius: e.radius, hp: e.hp, maxHp: e.maxHp });
  }
  for (const pk of w.pickups) {
    entities.push({ id: pk.id, tag: 'pickup', x: pk.x, y: pk.y, w: 28, h: 28, radius: 14 });
  }
  for (const pr of w.projectiles) {
    entities.push({ id: pr.id, tag: pr.friendly ? 'projectile' : 'hazard', x: pr.x, y: pr.y, vx: pr.vx, vy: pr.vy, radius: pr.radius });
  }
  for (const tz of w.telegraphs) {
    entities.push({ id: tz.id, tag: 'hazard', x: tz.x, y: tz.y, radius: tz.radius });
  }

  return {
    score: w.score,
    wave: w.wave,
    objective: 'Defend the Sanctuary Core, shatter Sentinel shields with Blade Slash, and unleash Overdrive',
    outcome: w.hp <= 0 || w.coreHp <= 0 ? 'gameover' : 'playing',
    bounds: { minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H, plane: 'xy' },
    hud: {
      HP: `${w.hp}/${w.maxHp}`,
      CORE: `${Math.round((w.coreHp / w.coreMaxHp) * 100)}%`,
      OVERDRIVE: `${Math.round(w.overdrive)}%`,
      WAVE: `${w.wave}`,
    },
    entities,
  };
}
