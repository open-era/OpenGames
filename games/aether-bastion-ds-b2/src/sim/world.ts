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
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BOLT_CD,
  BOLT_DMG,
  BOLT_LIFE,
  BOLT_RADIUS,
  BOLT_SPEED,
  CORE_MAX_HP,
  CORE_X,
  CORE_Y,
  DASH_CD,
  DASH_IFRAMES,
  DASH_SPEED,
  DASH_TIME,
  HERO_RADIUS,
  HERO_SPEED,
  OVERDRIVE_CD,
  OVERDRIVE_DMG,
  OVERDRIVE_RANGE,
  OVERDRIVE_TARGETS,
  SHIELD_ORBIT_CD,
  SHIELD_ORBIT_DMG,
  SHIELD_ORBIT_RADIUS,
  SHIELD_TIME,
  SLASH_CD,
  SLASH_DMG,
  SLASH_HALF_ARC,
  SLASH_RANGE,
  SLASH_TIME,
  TOTAL_WAVES,
  waveDef,
} from '../content/catalog.ts';
import {
  angleDiff,
  damageEnemy,
  nearestEnemy,
  stepBolts,
  stepEnemies,
  stepHazards,
  stepPickups,
  stepWave,
} from './combat.ts';
import { createGalleryWorld, initWave, makeHero } from './entities.ts';
import type { AetherAction, AetherEvent, AetherWorld } from './types.ts';

export { createGalleryWorld };

export function isGalleryScene(scene: string | null): boolean {
  return scene !== null && (scene === 'gallery' || scene.startsWith('gallery:'));
}

export function createAetherWorld(ctx: SimInitContext): AetherWorld {
  if (isGalleryScene(ctx.scene)) {
    return createGalleryWorld(ctx.scene ?? 'gallery');
  }
  const w: AetherWorld = {
    scene: null,
    galleryFocus: null,
    seed: ctx.seed,
    time: 0,
    tick: 0,
    outcome: 'playing',
    endTimer: 0,
    hero: makeHero(CORE_X, CORE_Y + 96),
    core: { x: CORE_X, y: CORE_Y, hp: CORE_MAX_HP, maxHp: CORE_MAX_HP, hurtFlash: 0 },
    enemies: [],
    bolts: [],
    enemyBolts: [],
    shells: [],
    hazards: [],
    pickups: [],
    slashes: [],
    wave: 0,
    waveTimer: 0,
    waveDur: 0,
    spawnTimer: 0,
    waveQueue: [],
    waveBossSpawned: false,
    score: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    coreDrainCd: 0,
    nextId: 1,
    events: [],
  };
  initWave(w, 1, ctx.rng, true);
  return w;
}

function stepHero(w: AetherWorld, input: InputSnapshot<AetherAction>, ctx: SimTickContext<AetherEvent>): void {
  const h = w.hero;
  const dt = ctx.dt;
  h.invuln = Math.max(0, h.invuln - dt);
  h.hurtFlash = Math.max(0, h.hurtFlash - dt);
  h.dashCd = Math.max(0, h.dashCd - dt);
  h.attackCd = Math.max(0, h.attackCd - dt);
  h.muzzleFlash = Math.max(0, h.muzzleFlash - dt);
  h.slashCd = Math.max(0, h.slashCd - dt);
  h.slashTimer = Math.max(0, h.slashTimer - dt);
  h.overdriveCd = Math.max(0, h.overdriveCd - dt);
  h.healTimer = Math.max(0, h.healTimer - dt);
  if (h.shieldTimer > 0) {
    h.shieldTimer = Math.max(0, h.shieldTimer - dt);
    if (h.shieldTimer <= 0) ctx.emit({ kind: 'shield-off', x: h.x, y: h.y });
  }
  h.shieldTick = Math.max(0, h.shieldTick - dt);

  const mx = input.moveX || input.axis('left', 'right');
  const my = input.moveY || input.axis('up', 'down');
  const dir = normalizeSafe2D(mx, my);

  // Auto-aim: lock onto the nearest enemy; otherwise face movement direction.
  const target = nearestEnemy(w, h.x, h.y);
  if (target) {
    h.aimAngle = Math.atan2(target.y - h.y, target.x - h.x);
  } else if (dir.len > 0.05) {
    h.aimAngle = Math.atan2(dir.y, dir.x);
  }

  if (input.pressed('dash', 4) && h.dashCd <= 0) {
    const dx = dir.len > 0.05 ? dir.x : Math.cos(h.aimAngle);
    const dy = dir.len > 0.05 ? dir.y : Math.sin(h.aimAngle);
    h.dashDirX = dx;
    h.dashDirY = dy;
    h.dashCd = DASH_CD;
    h.dashTimer = DASH_TIME;
    h.invuln = Math.max(h.invuln, DASH_IFRAMES);
    ctx.emit({ kind: 'dash', x: h.x, y: h.y, angle: Math.atan2(dy, dx) });
  }

  if (h.dashTimer > 0) {
    h.dashTimer = Math.max(0, h.dashTimer - dt);
    h.vx = h.dashDirX * DASH_SPEED;
    h.vy = h.dashDirY * DASH_SPEED;
  } else {
    h.vx += (dir.x * HERO_SPEED - h.vx) * Math.min(1, dt * 13);
    h.vy += (dir.y * HERO_SPEED - h.vy) * Math.min(1, dt * 13);
  }
  h.x = clamp(h.x + h.vx * dt, ARENA_LEFT + HERO_RADIUS, ARENA_RIGHT - HERO_RADIUS);
  h.y = clamp(h.y + h.vy * dt, ARENA_TOP + HERO_RADIUS, ARENA_BOTTOM - HERO_RADIUS);
  h.stridePhase += Math.hypot(h.vx, h.vy) * dt * 0.06;

  // Primary Arcane Bolt.
  const firing = input.held('attack') || input.pointerDown || input.secondaryDown;
  if (firing && h.attackCd <= 0) {
    h.attackCd = BOLT_CD;
    h.muzzleSide = -h.muzzleSide;
    h.muzzleFlash = 0.1;
    const ox = Math.cos(h.aimAngle) * 20 + Math.cos(h.aimAngle + Math.PI * 0.5) * 7 * h.muzzleSide;
    const oy = Math.sin(h.aimAngle) * 20 + Math.sin(h.aimAngle + Math.PI * 0.5) * 7 * h.muzzleSide;
    w.bolts.push({
      id: `b${w.nextId++}`,
      x: h.x + ox,
      y: h.y + oy,
      vx: Math.cos(h.aimAngle) * BOLT_SPEED,
      vy: Math.sin(h.aimAngle) * BOLT_SPEED,
      life: BOLT_LIFE,
      dmg: BOLT_DMG,
      radius: BOLT_RADIUS,
      hot: false,
    });
    ctx.emit({ kind: 'shoot', x: h.x + ox, y: h.y + oy, angle: h.aimAngle });
  }

  // Close-Range Blade Slash.
  if (input.pressed('slash', 4) && h.slashCd <= 0) {
    h.slashCd = SLASH_CD;
    h.slashTimer = SLASH_TIME;
    h.slashAngle = h.aimAngle;
    w.slashes.push({ x: h.x, y: h.y, angle: h.aimAngle, t: 0, dur: SLASH_TIME });
    ctx.emit({ kind: 'slash', x: h.x, y: h.y, angle: h.aimAngle });
    const reach = SLASH_RANGE + 14;
    for (const e of [...w.enemies]) {
      if (e.hp <= 0) continue;
      const d = dist2D(h.x, h.y, e.x, e.y);
      if (d > reach + e.radius) continue;
      const a = Math.atan2(e.y - h.y, e.x - h.x);
      if (Math.abs(angleDiff(a, h.aimAngle)) <= SLASH_HALF_ARC || d < 30 + e.radius) {
        damageEnemy(w, e, SLASH_DMG, a, true, ctx);
      }
    }
    w.enemyBolts = w.enemyBolts.filter((b) => dist2D(h.x, h.y, b.x, b.y) > SLASH_RANGE);
    w.enemies = w.enemies.filter((e) => e.hp > 0);
  }

  // Overdrive Lightning + Tracking Shield.
  if (input.pressed('overdrive', 4) && h.overdriveCd <= 0) {
    h.overdriveCd = OVERDRIVE_CD;
    h.shieldTimer = SHIELD_TIME;
    h.shieldTick = 0;
    const cands = w.enemies
      .filter((e) => e.hp > 0)
      .map((e) => ({ e, d: dist2D(h.x, h.y, e.x, e.y) }))
      .filter((c) => c.d <= OVERDRIVE_RANGE + c.e.radius)
      .sort((a, b) => a.d - b.d)
      .slice(0, OVERDRIVE_TARGETS);
    const targets: { x: number; y: number }[] = [];
    for (const { e } of cands) {
      targets.push({ x: e.x, y: e.y });
      const a = Math.atan2(e.y - h.y, e.x - h.x);
      damageEnemy(w, e, OVERDRIVE_DMG, a, true, ctx);
    }
    w.enemies = w.enemies.filter((e) => e.hp > 0);
    ctx.emit({ kind: 'overdrive', x: h.x, y: h.y, targets });
    ctx.emit({ kind: 'shield-on', x: h.x, y: h.y });
  }

  // Shield orbit zap.
  if (h.shieldTimer > 0 && h.shieldTick <= 0) {
    let zapped = false;
    for (const e of w.enemies) {
      if (e.hp <= 0) continue;
      if (dist2D(h.x, h.y, e.x, e.y) <= SHIELD_ORBIT_RADIUS + e.radius + 8) {
        const a = Math.atan2(e.y - h.y, e.x - h.x);
        damageEnemy(w, e, SHIELD_ORBIT_DMG, a, false, ctx);
        ctx.emit({ kind: 'shield-zap', x: e.x, y: e.y, angle: a });
        h.shieldTick = SHIELD_ORBIT_CD;
        zapped = true;
        break;
      }
    }
    if (zapped) w.enemies = w.enemies.filter((e) => e.hp > 0);
  }
}

export function stepAetherWorld(
  w: AetherWorld,
  input: InputSnapshot<AetherAction>,
  ctx: SimTickContext<AetherEvent>,
): void {
  w.time = ctx.time;
  w.tick = ctx.tick;
  if (w.galleryFocus !== null) {
    w.hero.aimAngle = 0.35 + Math.sin(ctx.time * 1.1) * 0.25;
    w.hero.stridePhase = ctx.time * 2.2;
    for (const e of w.enemies) {
      e.phase += ctx.dt;
      e.angle = Math.PI * 0.5 + Math.sin(ctx.time * 0.9 + e.phase * 0.2) * 0.25;
    }
    return;
  }
  if (w.outcome !== 'playing') {
    w.endTimer += ctx.dt;
    if (w.core.hurtFlash > 0) w.core.hurtFlash = Math.max(0, w.core.hurtFlash - ctx.dt);
    if (w.hero.hurtFlash > 0) w.hero.hurtFlash = Math.max(0, w.hero.hurtFlash - ctx.dt);
    return;
  }
  w.coreDrainCd = Math.max(0, w.coreDrainCd - ctx.dt);
  if (w.comboTimer > 0) {
    w.comboTimer = Math.max(0, w.comboTimer - ctx.dt);
    if (w.comboTimer <= 0) {
      w.combo = 0;
      w.multiplier = 1;
    }
  }
  stepHero(w, input, ctx);
  stepEnemies(w, ctx);
  stepBolts(w, ctx);
  stepHazards(w, ctx);
  stepPickups(w, ctx);
  stepWave(w, ctx);

  for (const s of w.slashes) s.t += ctx.dt;
  w.slashes = w.slashes.filter((s) => s.t < s.dur);
}

export function inspectAetherWorld(w: AetherWorld): WorldInspection {
  const entities: InspectedEntity[] = [];
  const h = w.hero;
  entities.push({
    id: 'player',
    tag: 'player',
    x: h.x,
    y: h.y,
    vx: h.vx,
    vy: h.vy,
    w: 40,
    h: 46,
    radius: HERO_RADIUS,
    hp: Math.round(h.hp),
    maxHp: h.maxHp,
  });
  entities.push({
    id: 'core',
    tag: 'goal',
    x: w.core.x,
    y: w.core.y,
    w: 56,
    h: 56,
    radius: 28,
    hp: Math.round(w.core.hp),
    maxHp: w.core.maxHp,
  });
  for (const e of w.enemies) {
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
      hp: Math.round(e.hp),
      maxHp: e.maxHp,
    });
  }
  for (const p of w.pickups) {
    entities.push({ id: p.id, tag: 'pickup', x: p.x, y: p.y, w: 26, h: 26, radius: 13 });
  }
  for (const z of w.hazards) {
    entities.push({ id: z.id, tag: 'hazard', x: z.x, y: z.y, w: z.radius * 2, h: z.radius * 2, radius: z.radius });
  }
  for (const b of w.enemyBolts) {
    entities.push({ id: b.id, tag: 'projectile', x: b.x, y: b.y, vx: b.vx, vy: b.vy, radius: b.radius });
  }
  for (const b of w.bolts) {
    entities.push({ id: b.id, tag: 'projectile', x: b.x, y: b.y, vx: b.vx, vy: b.vy, radius: b.radius });
  }

  const def = waveDef(Math.max(1, w.wave));
  const boss = w.enemies.find((e) => e.kind === 'boss');
  return {
    score: w.score,
    wave: w.wave,
    objective:
      w.outcome === 'victory'
        ? 'Bastion secured!'
        : def.boss
          ? 'Defeat the Storm Warden and protect the Sanctuary Core'
          : 'Clear the wave and defend the Sanctuary Core',
    outcome: w.outcome,
    bounds: { minX: 0, maxX: 960, minY: 0, maxY: 640, plane: 'xy' },
    hud: {
      HP: `${Math.round(h.hp)}/${h.maxHp}`,
      CORE: `${Math.round(w.core.hp)}/${w.core.maxHp}`,
      WAVE: `${w.wave}/${TOTAL_WAVES}`,
      ENEMIES: String(w.enemies.length),
      COMBO: `${w.combo}x`,
      MULT: `${w.multiplier.toFixed(1)}x`,
      BOSS: boss ? `${Math.round(boss.hp)}/${boss.maxHp}` : 'none',
      TIME: w.time.toFixed(1),
      SHIELD: h.shieldTimer > 0 ? h.shieldTimer.toFixed(1) : '0',
      DASH: h.dashCd <= 0 ? 'READY' : h.dashCd.toFixed(1),
      OVERDRIVE: h.overdriveCd <= 0 ? 'READY' : h.overdriveCd.toFixed(1),
    },
    entities,
  };
}
