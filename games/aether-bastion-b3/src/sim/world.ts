import {
  clamp,
  normalizeSafe2D,
  type InspectedEntity,
  type InputSnapshot,
  type SimTickContext,
  type WorldInspection,
} from '@engine';
import {
  ARENA_CX,
  ARENA_CY,
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  BOLT_DAMAGE,
  BOLT_SPEED,
  CORE_MAX_HP,
  CORE_RADIUS,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_IFRAMES,
  DASH_SPEED,
  FIRE_COOLDOWN,
  HERO_HURT_RADIUS,
  HERO_MAX_HP,
  HERO_SPEED,
  HERO_VISUAL_RADIUS,
  OVERDRIVE_MAX,
  OVERDRIVE_SHIELD_SEC,
  SLASH_COOLDOWN,
  SLASH_DAMAGE,
  SLASH_RANGE,
  WORLD_H,
  WORLD_W,
  getWavePlan,
} from '../content/catalog.ts';
import { allocId, damageEnemy, spawnEnemy, spawnPickup, spawnWaveSquad, stepEnemiesAI, type SimRng } from './entities.ts';
import type { BastionEvent, BastionWorld } from './types.ts';

export type BastionAction = 'left' | 'right' | 'up' | 'down' | 'fire' | 'slash' | 'dash' | 'overdrive';

export function createBastionWorld(ctx: { readonly rng: SimRng; readonly scene?: string | null }): BastionWorld {
  const scene = ctx.scene ?? null;
  const galleryFocus = scene && scene.startsWith('gallery')
    ? (scene.includes(':') ? scene.slice(scene.indexOf(':') + 1) : 'all')
    : null;

  const plan = getWavePlan(1);
  const w: BastionWorld = {
    time: 0,
    status: 'playing',
    galleryFocus,
    nextId: 1,

    px: ARENA_CX,
    py: ARENA_CY + 78,
    vx: 0,
    vy: 0,
    aimAngle: -Math.PI * 0.5,
    stride: 0,
    hp: HERO_MAX_HP,
    maxHp: HERO_MAX_HP,
    fireCd: 0,
    slashCd: 0,
    slashAnim: 0,
    dashCd: 0,
    dashTimer: 0,
    dashAngle: -Math.PI * 0.5,
    iframeTimer: 0.5,
    shieldTimer: 1.4,
    overdrive: 55,
    heroHitFlash: 0,

    coreHp: CORE_MAX_HP,
    coreMaxHp: CORE_MAX_HP,
    coreHitFlash: 0,
    corePulse: 0,

    wave: 1,
    waveTitle: plan.title,
    waveBannerTimer: 2.1,
    waveSpawned: 0,
    waveKilled: 0,
    waveQuota: plan.quota,
    bossSpawnedThisWave: false,
    spawnTimer: 1.1,
    score: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    shardsCollected: 0,
    wavesCleared: 0,
    lastPointerActive: false,

    enemies: [],
    projectiles: [],
    hazards: [],
    pickups: [],
    portals: [],
  };

  if (galleryFocus !== null) {
    const e1 = spawnEnemy(w, 'wisp', 236, 98, 1, ctx.rng);
    const e2 = spawnEnemy(w, 'sentinel', 320, 98, 1, ctx.rng);
    const e3 = spawnEnemy(w, 'mortar', 404, 98, 1, ctx.rng);
    const e4 = spawnEnemy(w, 'warden', 488, 94, 1, ctx.rng);
    e1.facing = -0.35;
    e2.facing = -0.35;
    e3.facing = -0.35;
    e4.facing = -0.35;
    w.px = 68;
    w.py = 98;
    w.aimAngle = -0.25;
    w.pickups.push(
      { id: 'gal-shard', kind: 'shard', x: 560, y: 98, vx: 0, vy: 0, value: 25, life: 99, phase: 0 },
      { id: 'gal-mend', kind: 'mend', x: 584, y: 102, vx: 0, vy: 0, value: 16, life: 99, phase: 1.8 },
    );
    return w;
  }

  // Initial framing squad visible on Title Vista & frame 1
  spawnEnemy(w, 'wisp', ARENA_CX - 170, ARENA_CY - 120, 1, ctx.rng);
  spawnEnemy(w, 'wisp', ARENA_CX + 175, ARENA_CY - 115, 1, ctx.rng);
  spawnEnemy(w, 'sentinel', ARENA_CX - 195, ARENA_CY + 70, 1, ctx.rng);
  spawnEnemy(w, 'wisp', ARENA_CX + 185, ARENA_CY + 85, 1, ctx.rng);
  w.waveSpawned = 4;
  spawnPickup(w, 'shard', ARENA_CX - 86, ARENA_CY + 34, 25, ctx.rng);
  spawnPickup(w, 'shard', ARENA_CX + 86, ARENA_CY + 34, 25, ctx.rng);

  return w;
}

function hurtHero(w: BastionWorld, dmg: number, events: BastionEvent[]): void {
  if (w.iframeTimer > 0 || w.status !== 'playing') return;
  if (w.shieldTimer > 0) {
    w.iframeTimer = 0.25;
    events.push({ kind: 'hero-hit', x: w.px, y: w.py, damage: 0, shielded: true });
    return;
  }
  w.hp = Math.max(0, w.hp - dmg);
  w.heroHitFlash = 0.22;
  w.iframeTimer = 0.42;
  w.combo = Math.max(0, w.combo - 2);
  events.push({ kind: 'hero-hit', x: w.px, y: w.py, damage: dmg, shielded: false });
  if (w.hp <= 0) {
    w.status = 'over';
  }
}

function hurtCore(w: BastionWorld, dmg: number, events: BastionEvent[]): void {
  if (w.status !== 'playing') return;
  w.coreHp = Math.max(0, w.coreHp - dmg);
  w.coreHitFlash = 0.24;
  events.push({ kind: 'core-hit', x: ARENA_CX, y: ARENA_CY, damage: dmg });
  if (w.coreHp <= 0) {
    w.status = 'over';
  }
}

function findNearestEnemy(w: BastionWorld, maxDist = 9999): { id: string; x: number; y: number; dist: number } | null {
  let best: { id: string; x: number; y: number; dist: number } | null = null;
  for (const e of w.enemies) {
    const d = Math.hypot(e.x - w.px, e.y - w.py);
    if (d <= maxDist && (!best || d < best.dist)) {
      best = { id: e.id, x: e.x, y: e.y, dist: d };
    }
  }
  return best;
}

export function stepBastionWorld(
  w: BastionWorld,
  input: InputSnapshot<BastionAction>,
  ctx: SimTickContext<BastionEvent>,
): void {
  const events: BastionEvent[] = [];
  const dt = ctx.dt;
  w.time += dt;
  w.corePulse += dt * 3.1;

  if (w.galleryFocus !== null || w.status === 'over') {
    for (const e of w.enemies) e.animPhase += dt * 4.5;
    return;
  }

  // Cooldowns & timers
  w.fireCd = Math.max(0, w.fireCd - dt);
  w.slashCd = Math.max(0, w.slashCd - dt);
  w.slashAnim = Math.max(0, w.slashAnim - dt);
  w.dashCd = Math.max(0, w.dashCd - dt);
  w.iframeTimer = Math.max(0, w.iframeTimer - dt);
  w.shieldTimer = Math.max(0, w.shieldTimer - dt);
  w.heroHitFlash = Math.max(0, w.heroHitFlash - dt);
  w.coreHitFlash = Math.max(0, w.coreHitFlash - dt);
  w.waveBannerTimer = Math.max(0, w.waveBannerTimer - dt);
  if (w.comboTimer > 0) {
    w.comboTimer -= dt;
    if (w.comboTimer <= 0) w.combo = 0;
  }

  // 1. Hero movement & Phase Dash
  const moveDir = normalizeSafe2D(input.moveX, input.moveY);
  const wantDash = input.pressed('dash');
  if (wantDash && w.dashCd <= 0) {
    w.dashCd = DASH_COOLDOWN;
    w.dashTimer = DASH_DURATION;
    w.iframeTimer = Math.max(w.iframeTimer, DASH_IFRAMES);
    w.dashAngle = Math.hypot(moveDir.x, moveDir.y) > 0.1 ? Math.atan2(moveDir.y, moveDir.x) : w.aimAngle;
    events.push({ kind: 'dash', x: w.px, y: w.py, angle: w.dashAngle });
  }

  if (w.dashTimer > 0) {
    w.dashTimer = Math.max(0, w.dashTimer - dt);
    w.vx = Math.cos(w.dashAngle) * DASH_SPEED;
    w.vy = Math.sin(w.dashAngle) * DASH_SPEED;
  } else {
    const tvx = moveDir.x * HERO_SPEED;
    const tvy = moveDir.y * HERO_SPEED;
    w.vx += (tvx - w.vx) * Math.min(1, dt * 16);
    w.vy += (tvy - w.vy) * Math.min(1, dt * 16);
  }
  w.px = clamp(w.px + w.vx * dt, ARENA_MIN_X + HERO_VISUAL_RADIUS, ARENA_MAX_X - HERO_VISUAL_RADIUS);
  w.py = clamp(w.py + w.vy * dt, ARENA_MIN_Y + HERO_VISUAL_RADIUS, ARENA_MAX_Y - HERO_VISUAL_RADIUS);
  w.stride += Math.hypot(w.vx, w.vy) * dt * 0.1;

  // Keep hero outside core crystal plinth
  const hcdx = w.px - ARENA_CX;
  const hcdy = w.py - ARENA_CY;
  const hcd = Math.hypot(hcdx, hcdy);
  const minHeroCore = CORE_RADIUS + HERO_VISUAL_RADIUS * 0.85;
  if (hcd > 0.01 && hcd < minHeroCore) {
    w.px = ARENA_CX + (hcdx / hcd) * minHeroCore;
    w.py = ARENA_CY + (hcdy / hcd) * minHeroCore;
  }

  // 2. Aiming (pointer when actively aiming, else smart auto-aim nearest enemy)
  const nearest = findNearestEnemy(w, 460);
  if (input.pointerDown || Math.hypot(input.pointerDeltaX, input.pointerDeltaY) > 1.5) {
    w.lastPointerActive = true;
  }
  if (w.lastPointerActive && input.pointerDown && !nearest) {
    const aimDx = (input.pointerNormX - 0.5) * 640;
    const aimDy = (input.pointerNormY - 0.5) * 360;
    if (Math.hypot(aimDx, aimDy) > 8) w.aimAngle = Math.atan2(aimDy, aimDx);
  } else if (nearest) {
    w.aimAngle = Math.atan2(nearest.y - w.py, nearest.x - w.px);
  } else if (Math.hypot(moveDir.x, moveDir.y) > 0.15) {
    w.aimAngle = Math.atan2(moveDir.y, moveDir.x);
  }

  // 3. Blade Slash (Q/F or close-range fire against nearby foe)
  const wantFire = input.held('fire') || input.pointerDown;
  const wantSlash = input.pressed('slash') || (wantFire && nearest !== null && nearest.dist <= SLASH_RANGE * 0.92);
  if (wantSlash && w.slashCd <= 0) {
    w.slashCd = SLASH_COOLDOWN;
    w.slashAnim = 0.24;
    let hitCount = 0;
    for (const e of w.enemies) {
      const dx = e.x - w.px;
      const dy = e.y - w.py;
      const dist = Math.hypot(dx, dy);
      if (dist <= SLASH_RANGE + e.radius * 1.25) {
        const ang = Math.atan2(dy, dx);
        const diff = Math.abs(Math.atan2(Math.sin(ang - w.aimAngle), Math.cos(ang - w.aimAngle)));
        if (diff <= 1.28 || dist < 34) {
          damageEnemy(w, e, SLASH_DAMAGE, ang, true, ctx.rng, events);
          e.vx += Math.cos(ang) * 165;
          e.vy += Math.sin(ang) * 165;
          hitCount += 1;
        }
      }
    }
    events.push({ kind: 'slash', x: w.px, y: w.py, angle: w.aimAngle, hitCount });
  }

  // 4. Primary Arcane Bolt
  if (wantFire && w.fireCd <= 0 && w.slashAnim <= 0.08) {
    w.fireCd = FIRE_COOLDOWN;
    const bx = w.px + Math.cos(w.aimAngle) * 24;
    const by = w.py + Math.sin(w.aimAngle) * 24;
    w.projectiles.push({
      id: allocId(w, 'bolt'),
      kind: 'bolt',
      friendly: true,
      x: bx,
      y: by,
      vx: Math.cos(w.aimAngle) * BOLT_SPEED,
      vy: Math.sin(w.aimAngle) * BOLT_SPEED,
      angle: w.aimAngle,
      radius: 7,
      damage: BOLT_DAMAGE,
      life: 1.25,
      maxLife: 1.25,
      startX: bx,
      startY: by,
      targetX: bx,
      targetY: by,
    });
    events.push({ kind: 'bolt-fire', x: bx, y: by, angle: w.aimAngle });
  }

  // 5. Overdrive: Aegis Shield Pulse + Chain Lightning
  const wantOverdrive = input.pressed('overdrive') || input.secondaryDown;
  if (wantOverdrive && w.overdrive >= OVERDRIVE_MAX) {
    w.overdrive = 0;
    w.shieldTimer = Math.max(w.shieldTimer, OVERDRIVE_SHIELD_SEC);
    const ranked = [...w.enemies].sort(
      (a, b) => Math.hypot(a.x - w.px, a.y - w.py) - Math.hypot(b.x - w.px, b.y - w.py),
    );
    const struck: { x: number; y: number }[] = [];
    for (const e of ranked.slice(0, 4)) {
      struck.push({ x: e.x, y: e.y });
      damageEnemy(w, e, 78, Math.atan2(e.y - w.py, e.x - w.px), true, ctx.rng, events);
    }
    events.push({ kind: 'overdrive', x: w.px, y: w.py, targets: struck });
  }

  // 6. Step Enemies AI
  stepEnemiesAI(w, dt, ctx.rng, events);

  // Enemy contact damage (80/125 player-favoring)
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    if (!ctx.godMode && Math.hypot(e.x - w.px, e.y - w.py) < HERO_HURT_RADIUS + e.radius * 0.78) {
      hurtHero(w, e.lungeTimer > 0 ? 14 : 9, events);
    }
    const dCore = Math.hypot(e.x - ARENA_CX, e.y - ARENA_CY);
    if (!ctx.godMode && dCore < CORE_RADIUS + e.radius + 6 && e.lungeTimer > 0) {
      e.lungeTimer = 0;
      hurtCore(w, 10, events);
    }
  }

  // 7. Step Projectiles
  for (let i = w.projectiles.length - 1; i >= 0; i -= 1) {
    const p = w.projectiles[i]!;
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (
      p.life <= 0 ||
      p.x < ARENA_MIN_X - 18 ||
      p.x > ARENA_MAX_X + 18 ||
      p.y < ARENA_MIN_Y - 18 ||
      p.y > ARENA_MAX_Y + 18
    ) {
      w.projectiles.splice(i, 1);
      continue;
    }
    if (p.friendly) {
      let hit = false;
      for (const e of w.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(p.x - e.x, p.y - e.y) <= e.radius * 1.25 + p.radius) {
          damageEnemy(w, e, p.damage, p.angle, false, ctx.rng, events);
          hit = true;
          break;
        }
      }
      if (hit) w.projectiles.splice(i, 1);
    } else if (p.kind === 'warden-orb') {
      if (!ctx.godMode && Math.hypot(p.x - w.px, p.y - w.py) <= HERO_HURT_RADIUS + p.radius * 0.85) {
        hurtHero(w, p.damage, events);
        w.projectiles.splice(i, 1);
      } else if (!ctx.godMode && Math.hypot(p.x - ARENA_CX, p.y - ARENA_CY) <= CORE_RADIUS + p.radius) {
        hurtCore(w, Math.round(p.damage * 0.7), events);
        w.projectiles.splice(i, 1);
      }
    }
  }

  // 8. Step Telegraphed Floor Hazards
  for (let i = w.hazards.length - 1; i >= 0; i -= 1) {
    const h = w.hazards[i]!;
    h.elapsed += dt;
    if (h.elapsed >= h.duration) {
      events.push({ kind: 'hazard-detonate', hazardKind: h.kind, x: h.x, y: h.y, radius: h.radius });
      if (!ctx.godMode && Math.hypot(w.px - h.x, w.py - h.y) <= h.radius * 0.86 + HERO_HURT_RADIUS) {
        hurtHero(w, h.damage, events);
      }
      if (!ctx.godMode && Math.hypot(ARENA_CX - h.x, ARENA_CY - h.y) <= h.radius * 0.85 + CORE_RADIUS) {
        hurtCore(w, Math.round(h.damage * 0.65), events);
      }
      w.hazards.splice(i, 1);
    }
  }

  for (let i = w.enemies.length - 1; i >= 0; i -= 1) {
    if (w.enemies[i]!.hp <= 0) w.enemies.splice(i, 1);
  }

  // 9. Step Pickups
  for (let i = w.pickups.length - 1; i >= 0; i -= 1) {
    const pk = w.pickups[i]!;
    pk.life -= dt;
    pk.phase += dt * 4.8;
    pk.vx *= Math.pow(0.08, dt);
    pk.vy *= Math.pow(0.08, dt);
    const dx = w.px - pk.x;
    const dy = w.py - pk.y;
    const d = Math.hypot(dx, dy);
    if (d < 105 && d > 0.1) {
      const pull = (1 - d / 105) * 340;
      pk.vx += (dx / d) * pull * dt * 8;
      pk.vy += (dy / d) * pull * dt * 8;
    }
    pk.x = clamp(pk.x + pk.vx * dt, ARENA_MIN_X + 18, ARENA_MAX_X - 18);
    pk.y = clamp(pk.y + pk.vy * dt, ARENA_MIN_Y + 18, ARENA_MAX_Y - 18);
    if (d <= HERO_VISUAL_RADIUS * 1.25 + 14) {
      if (pk.kind === 'shard') {
        w.shardsCollected += 1;
        w.score += pk.value;
        w.overdrive = clamp(w.overdrive + 8, 0, OVERDRIVE_MAX);
        events.push({ kind: 'pickup', pickupKind: 'shard', x: pk.x, y: pk.y, amount: pk.value });
      } else {
        const healed = Math.min(w.maxHp - w.hp, pk.value);
        w.hp = Math.min(w.maxHp, w.hp + pk.value);
        w.coreHp = Math.min(w.coreMaxHp, w.coreHp + Math.round(pk.value * 0.5));
        events.push({ kind: 'pickup', pickupKind: 'mend', x: w.px, y: w.py, amount: Math.max(pk.value, healed) });
      }
      w.pickups.splice(i, 1);
      continue;
    }
    if (pk.life <= 0) w.pickups.splice(i, 1);
  }

  // 10. Step Portals
  for (let i = w.portals.length - 1; i >= 0; i -= 1) {
    w.portals[i]!.life -= dt;
    if (w.portals[i]!.life <= 0) w.portals.splice(i, 1);
  }

  // 11. Escalating Wave Director
  const plan = getWavePlan(w.wave);
  w.spawnTimer -= dt;
  const remainingToSpawn = w.waveQuota - w.waveSpawned;
  if (w.spawnTimer <= 0 && remainingToSpawn > 0 && w.enemies.length < plan.targetActive) {
    const batch = Math.min(remainingToSpawn, Math.max(2, plan.targetActive - w.enemies.length));
    spawnWaveSquad(w, batch, ctx.rng, events);
    w.spawnTimer = plan.spawnInterval;
  }

  if (w.waveSpawned >= w.waveQuota && w.enemies.length === 0) {
    w.wavesCleared += 1;
    w.score += 300 + w.wave * 100;
    w.hp = Math.min(w.maxHp, w.hp + 16);
    w.coreHp = Math.min(w.coreMaxHp, w.coreHp + 18);
    w.shieldTimer = Math.max(w.shieldTimer, 1.5);
    events.push({ kind: 'wave-clear', wave: w.wave, healX: w.px, healY: w.py });

    w.wave += 1;
    const nextPlan = getWavePlan(w.wave);
    w.waveTitle = nextPlan.title;
    w.waveBannerTimer = 2.4;
    w.waveSpawned = 0;
    w.waveKilled = 0;
    w.waveQuota = nextPlan.quota;
    w.bossSpawnedThisWave = false;
    w.spawnTimer = 0.7;
    events.push({ kind: 'wave-start', wave: w.wave, title: nextPlan.title, hasBoss: nextPlan.hasBoss });
    spawnWaveSquad(w, Math.min(4, nextPlan.targetActive), ctx.rng, events);
  }

  for (const ev of events) {
    ctx.emit(ev);
  }
}

export function inspectBastionWorld(w: BastionWorld): WorldInspection {
  const entities: InspectedEntity[] = [
    {
      id: 'player',
      tag: 'player',
      x: w.px,
      y: w.py,
      vx: w.vx,
      vy: w.vy,
      radius: HERO_VISUAL_RADIUS,
      hp: w.hp,
      maxHp: w.maxHp,
      active: w.status === 'playing',
    },
    {
      id: 'sanctuary-core',
      tag: 'goal',
      x: ARENA_CX,
      y: ARENA_CY,
      radius: CORE_RADIUS,
      hp: w.coreHp,
      maxHp: w.coreMaxHp,
      active: w.coreHp > 0,
    },
  ];
  for (const e of w.enemies) {
    entities.push({
      id: e.id,
      tag: 'enemy',
      x: e.x,
      y: e.y,
      vx: e.vx,
      vy: e.vy,
      radius: e.radius,
      hp: e.hp,
      maxHp: e.maxHp,
      active: e.hp > 0,
    });
  }
  for (const pk of w.pickups) {
    entities.push({ id: pk.id, tag: 'pickup', x: pk.x, y: pk.y, radius: 10, active: true });
  }
  for (const p of w.projectiles) {
    entities.push({ id: p.id, tag: 'projectile', x: p.x, y: p.y, vx: p.vx, vy: p.vy, radius: p.radius, active: true });
  }
  const boss = w.enemies.find((e) => e.isBoss);
  return {
    score: w.score,
    wave: w.wave,
    level: w.wave,
    objective: w.waveTitle,
    outcome: w.status === 'over' ? 'gameover' : 'playing',
    bounds: { minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H, plane: 'xy' },
    hud: {
      hp: Math.ceil(w.hp),
      coreHp: Math.ceil(w.coreHp),
      wave: w.wave,
      kills: w.kills,
      overdrive: Math.round(w.overdrive),
    },
    entities,
    extra: {
      combo: w.combo,
      enemyCount: w.enemies.length,
      bossHp: boss ? boss.hp : 0,
      wavesCleared: w.wavesCleared,
    },
  };
}
