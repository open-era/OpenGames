import {
  clamp,
  dist2D,
  normalizeSafe2D,
  type SimTickContext,
} from '@engine';
import {
  ARENA_BOTTOM,
  ARENA_CX,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BOSS_NOVA_WINDUP,
  BOSS_STORM_WINDUP,
  BOSS_SUMMON_WINDUP,
  COMBO_WINDOW,
  CORE_REGEN,
  CORE_X,
  CORE_Y,
  HERO_RADIUS,
  MORTAR_FLIGHT,
  MORTAR_RADIUS,
  PICKUP_COLLECT,
  PICKUP_MAGNET,
  PICKUP_SURGE_CD,
  SHIELD_BLOCK_RADIUS,
  SHIELD_REDUCTION,
  TOTAL_WAVES,
  WAVE_MIN_SEC,
  WAVE_SEC,
  WISP_WINDUP,
  SENTINEL_WINDUP,
  MORTAR_WINDUP,
  waveDef,
  type AddKind,
} from '../content/catalog.ts';
import { addHazard, emitEv, initWave, rimSpawnPoint, spawnEnemy, spawnPickup } from './entities.ts';
import type { AetherEvent, AetherWorld, Enemy, HeroState } from './types.ts';

export function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function nearestEnemy(w: AetherWorld, x: number, y: number, maxDist = 720): Enemy | null {
  let best: Enemy | null = null;
  let bestD = maxDist;
  for (const e of w.enemies) {
    const d = dist2D(x, y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function hurtHero(w: AetherWorld, raw: number, ctx: SimTickContext<AetherEvent>, causeX: number, causeY: number): void {
  const h = w.hero;
  if (h.invuln > 0 || w.outcome !== 'playing') return;
  let amt = raw;
  if (h.shieldTimer > 0) {
    amt *= SHIELD_REDUCTION;
    emitEv(w, { kind: 'shield-block', x: h.x, y: h.y });
  }
  amt = Math.max(1, Math.round(amt));
  if (!ctx.godMode) h.hp = Math.max(0, h.hp - amt);
  h.invuln = 0.62;
  h.hurtFlash = 0.24;
  ctx.emit({ kind: 'hero-hurt', x: causeX, y: causeY, amount: amt });
  if (h.hp <= 0) endRun(w, 'gameover', ctx);
}

export function hurtCore(w: AetherWorld, amt: number, ctx: SimTickContext<AetherEvent>, fromX: number, fromY: number): void {
  if (w.outcome !== 'playing') return;
  const c = w.core;
  if (!ctx.godMode) c.hp = Math.max(0, c.hp - amt);
  c.hurtFlash = 0.28;
  ctx.emit({ kind: 'core-hurt', x: fromX, y: fromY, amount: amt });
  if (c.hp <= 0) endRun(w, 'gameover', ctx);
}

export function endRun(w: AetherWorld, outcome: 'victory' | 'gameover', ctx: SimTickContext<AetherEvent>): void {
  if (w.outcome !== 'playing') return;
  w.outcome = outcome;
  w.endTimer = 0;
  const x = outcome === 'victory' ? CORE_X : w.hero.x;
  const y = outcome === 'victory' ? CORE_Y : w.hero.y;
  ctx.emit({ kind: outcome, x, y });
}

export function damageEnemy(
  w: AetherWorld,
  e: Enemy,
  amount: number,
  angle: number,
  heavy: boolean,
  ctx: SimTickContext<AetherEvent>,
): void {
  if (e.hp <= 0) return;
  let dmg = amount;
  let shieldHit = false;
  if (e.kind === 'sentinel' && e.shieldHp > 0) {
    const absorb = Math.min(e.shieldHp, dmg * 0.6);
    e.shieldHp -= absorb;
    dmg -= absorb;
    shieldHit = true;
  }
  e.hp = Math.max(0, e.hp - dmg);
  e.hurtFlash = 0.16;
  if (e.kind !== 'boss' && e.kind !== 'mortar') {
    e.stun = heavy ? 1 : 0.75;
  }
  const lethal = e.hp <= 0;
  ctx.emit({
    kind: 'hit',
    x: e.x,
    y: e.y,
    angle,
    amount: Math.round(amount),
    targetId: e.id,
    heavy,
    lethal,
    shield: shieldHit,
    enemyKind: e.kind,
  });
  if (lethal) killEnemy(w, e, ctx);
}

function killEnemy(w: AetherWorld, e: Enemy, ctx: SimTickContext<AetherEvent>): void {
  w.combo += 1;
  w.comboTimer = COMBO_WINDOW;
  w.multiplier = 1 + Math.min(2, Math.floor(w.combo / 5) * 0.5);
  const score = Math.round(e.baseScore * w.multiplier);
  w.score += score;
  w.kills += 1;
  ctx.emit({ kind: 'kill', x: e.x, y: e.y, id: e.id, enemyKind: e.kind, score, boss: e.kind === 'boss' });

  if (e.kind === 'wisp') {
    spawnPickup(w, 'mote', e.x, e.y, ctx.rng);
    if (ctx.rng.chance(0.1)) spawnPickup(w, 'heal', e.x, e.y, ctx.rng);
  } else if (e.kind === 'sentinel') {
    spawnPickup(w, 'mote', e.x, e.y, ctx.rng);
    spawnPickup(w, 'mote', e.x, e.y, ctx.rng);
    if (ctx.rng.chance(0.25)) spawnPickup(w, 'surge', e.x, e.y, ctx.rng);
  } else if (e.kind === 'mortar') {
    spawnPickup(w, 'heal', e.x, e.y, ctx.rng);
    spawnPickup(w, 'mote', e.x, e.y, ctx.rng);
    spawnPickup(w, 'mote', e.x, e.y, ctx.rng);
  } else {
    spawnPickup(w, 'heal', e.x, e.y, ctx.rng);
    spawnPickup(w, 'surge', e.x, e.y, ctx.rng);
    spawnPickup(w, 'mote', e.x, e.y, ctx.rng);
    spawnPickup(w, 'mote', e.x, e.y, ctx.rng);
    spawnPickup(w, 'mote', e.x, e.y, ctx.rng);
  }

  if (e.kind === 'boss') {
    w.hazards = w.hazards.filter((h) => h.kind === 'mortar');
    w.enemyBolts = [];
  }
}

function startBossPattern(w: AetherWorld, e: Enemy, ctx: SimTickContext<AetherEvent>): void {
  const h = w.hero;
  const c = w.core;
  e.enraged = e.hp <= e.maxHp * 0.5;
  const pattern = e.pattern % 3;
  e.pattern += 1;
  e.state = 'windup';
  e.timer = 0;
  if (pattern === 0) {
    e.windupDur = e.enraged ? BOSS_NOVA_WINDUP * 0.88 : BOSS_NOVA_WINDUP;
    const zone = addHazard(w, 'nova', e.x, e.y, 118, e.windupDur, e.dmg, 14, e.id);
    e.hazardId = zone.id;
    e.targetX = e.x;
    e.targetY = e.y;
    ctx.emit({ kind: 'hazard', x: e.x, y: e.y, radius: 118, hazardKind: 'nova', dur: e.windupDur });
  } else if (pattern === 1) {
    e.windupDur = e.enraged ? BOSS_STORM_WINDUP * 0.88 : BOSS_STORM_WINDUP;
    const target = dist2D(e.x, e.y, h.x, h.y) < 380 ? h : c;
    e.summonLeft = 0;
    for (let i = 0; i < 3; i += 1) {
      const a = ctx.rng.angle();
      const r = i === 0 ? 0 : 38;
      const sx = clamp(target.x + Math.cos(a) * r, ARENA_LEFT + 24, ARENA_RIGHT - 24);
      const sy = clamp(target.y + Math.sin(a) * r, ARENA_TOP + 24, ARENA_BOTTOM - 24);
      addHazard(w, 'storm', sx, sy, 54, e.windupDur, e.dmg, 8, e.id);
      ctx.emit({ kind: 'hazard', x: sx, y: sy, radius: 54, hazardKind: 'storm', dur: e.windupDur });
    }
  } else {
    e.windupDur = BOSS_SUMMON_WINDUP;
    e.targetX = CORE_X;
    e.targetY = CORE_Y;
    e.summonLeft = e.enraged ? 4 : 3;
  }
}

function resolveEnemyAttack(
  w: AetherWorld,
  e: Enemy,
  ctx: SimTickContext<AetherEvent>,
  h: HeroState,
): void {
  e.timer = 0;
  if (e.kind === 'wisp') {
    e.state = 'attack';
    return;
  }
  if (e.kind === 'sentinel') {
    const base = e.angle;
    const speed = 195 + w.wave * 6;
    for (const off of [-0.26, 0, 0.26]) {
      const a = base + off;
      w.enemyBolts.push({
        id: `eb${w.nextId++}`,
        x: e.x + Math.cos(a) * (e.radius + 4),
        y: e.y + Math.sin(a) * (e.radius + 4),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 4.2,
        dmg: e.dmg,
        radius: 6,
        angle: a,
        boss: false,
      });
    }
    ctx.emit({ kind: 'enemy-shoot', x: e.x, y: e.y, angle: base, boss: false });
    e.state = 'recover';
    e.attackCd = 2.3;
    return;
  }
  if (e.kind === 'boss') {
    const bossAngle = Math.atan2(h.y - e.y, h.x - e.x);
    if (e.summonLeft > 0) {
      for (let i = 0; i < e.summonLeft; i += 1) {
        const a = (i / e.summonLeft) * Math.PI * 2 + e.phase;
        const sx = clamp(e.x + Math.cos(a) * 96, ARENA_LEFT + 30, ARENA_RIGHT - 30);
        const sy = clamp(e.y + Math.sin(a) * 96, ARENA_TOP + 30, ARENA_BOTTOM - 30);
        const kind: AddKind = i % 3 === 2 ? 'sentinel' : 'wisp';
        spawnEnemy(w, kind, sx, sy, ctx.rng, e.bossWave);
        ctx.emit({ kind: 'portal', x: sx, y: sy });
      }
      const fan = e.enraged ? 7 : 5;
      const speed = 175 + e.bossWave * 8;
      for (let i = 0; i < fan; i += 1) {
        const a = bossAngle + (i - (fan - 1) / 2) * 0.3;
        w.enemyBolts.push({
          id: `eb${w.nextId++}`,
          x: e.x + Math.cos(a) * (e.radius + 4),
          y: e.y + Math.sin(a) * (e.radius + 4),
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          life: 5,
          dmg: 12,
          radius: 7,
          angle: a,
          boss: true,
        });
      }
      ctx.emit({ kind: 'enemy-shoot', x: e.x, y: e.y, angle: bossAngle, boss: true });
    }
    e.state = 'recover';
    return;
  }
  e.state = 'recover';
}

export function stepEnemies(w: AetherWorld, ctx: SimTickContext<AetherEvent>): void {
  const h = w.hero;
  const c = w.core;
  const dt = ctx.dt;
  const bossAlive = w.enemies.some((e) => e.kind === 'boss' && e.hp > 0);

  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    e.hurtFlash = Math.max(0, e.hurtFlash - dt);
    e.stun = Math.max(0, e.stun - dt);
    e.phase += dt;
    e.timer += dt;
    if (e.kind === 'sentinel' && e.shieldHp < e.shieldMax && e.hurtFlash <= 0) {
      e.shieldHp = Math.min(e.shieldMax, e.shieldHp + e.shieldMax * 0.16 * dt);
    }
    const slowed = e.stun > 0 ? 0.35 : 1;

    const dHero = dist2D(e.x, e.y, h.x, h.y);
    const pursueHero = e.kind === 'wisp' ? dHero < 260 : dHero < 300 && !bossAlive;
    const tx = pursueHero ? h.x : c.x;
    const ty = pursueHero ? h.y : c.y;
    const toT = normalizeSafe2D(tx - e.x, ty - e.y);
    const desiredAngle = Math.atan2(ty - e.y, tx - e.x);

    if (e.state === 'chase') {
      e.angle += angleDiff(desiredAngle, e.angle) * Math.min(1, dt * 6);
      const speedMul = e.kind === 'boss' && e.enraged ? 1.35 : 1;
      if (e.kind === 'sentinel' && dHero < 190 && dHero > 0.01) {
        const away = normalizeSafe2D(e.x - h.x, e.y - h.y);
        e.vx = away.x * e.speed * 0.8;
        e.vy = away.y * e.speed * 0.8;
      } else if (e.kind === 'mortar' && dHero < 250 && dHero > 0.01) {
        const away = normalizeSafe2D(e.x - h.x, e.y - h.y);
        e.vx = away.x * e.speed * 0.75;
        e.vy = away.y * e.speed * 0.75;
      } else {
        e.vx = toT.x * e.speed * slowed * speedMul;
        e.vy = toT.y * e.speed * slowed * speedMul;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      e.attackCd -= dt;
      if (e.attackCd <= 0) {
        if (e.kind === 'wisp' && dHero < 190) {
          e.state = 'windup';
          e.timer = 0;
          e.windupDur = WISP_WINDUP;
          const d = normalizeSafe2D(h.x - e.x, h.y - e.y);
          e.lungeDirX = d.len > 0.05 ? d.x : Math.cos(e.angle);
          e.lungeDirY = d.len > 0.05 ? d.y : Math.sin(e.angle);
          e.lungeHit = false;
          e.angle = Math.atan2(e.lungeDirY, e.lungeDirX);
        } else if (e.kind === 'sentinel' && dHero < 340) {
          e.state = 'windup';
          e.timer = 0;
          e.windupDur = SENTINEL_WINDUP;
          e.angle = Math.atan2(h.y - e.y, h.x - e.x);
        } else if (e.kind === 'mortar' && dHero < 420) {
          e.state = 'windup';
          e.timer = 0;
          e.windupDur = MORTAR_WINDUP + MORTAR_FLIGHT;
          const lead = MORTAR_FLIGHT + MORTAR_WINDUP * 0.4;
          e.targetX = clamp(h.x + h.vx * lead, ARENA_LEFT + 18, ARENA_RIGHT - 18);
          e.targetY = clamp(h.y + h.vy * lead, ARENA_TOP + 18, ARENA_BOTTOM - 18);
          const zone = addHazard(w, 'mortar', e.targetX, e.targetY, MORTAR_RADIUS, e.windupDur, e.dmg, 12, e.id);
          e.hazardId = zone.id;
          ctx.emit({ kind: 'hazard', x: e.targetX, y: e.targetY, radius: MORTAR_RADIUS, hazardKind: 'mortar', dur: e.windupDur });
        } else if (e.kind === 'boss') {
          startBossPattern(w, e, ctx);
        }
      }
    } else if (e.state === 'windup') {
      e.vx *= 0.86;
      e.vy *= 0.86;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.kind === 'mortar') {
        const windup = e.windupDur - MORTAR_FLIGHT;
        if (e.timer >= windup && e.hazardId !== '') {
          const hid = e.hazardId;
          e.hazardId = '';
          w.shells.push({
            id: `s${w.nextId++}`,
            x0: e.x,
            y0: e.y,
            x1: e.targetX,
            y1: e.targetY,
            t: 0,
            dur: MORTAR_FLIGHT,
            hazardId: hid,
          });
        }
        if (e.timer >= e.windupDur) {
          e.state = 'recover';
          e.timer = 0;
          e.attackCd = 2.4;
        }
      } else if (e.timer >= e.windupDur) {
        resolveEnemyAttack(w, e, ctx, h);
      }
    } else if (e.state === 'attack') {
      if (e.kind === 'wisp') {
        e.x += e.lungeDirX * 400 * dt;
        e.y += e.lungeDirY * 400 * dt;
        if (!e.lungeHit && dist2D(e.x, e.y, h.x, h.y) <= e.radius + HERO_RADIUS + 3) {
          e.lungeHit = true;
          hurtHero(w, e.dmg, ctx, h.x, h.y);
        }
        if (e.timer >= 0.26) {
          e.state = 'recover';
          e.timer = 0;
          e.attackCd = 1.3;
        }
      } else if (e.kind === 'boss') {
        if (e.timer >= e.windupDur) {
          e.state = 'recover';
          e.timer = 0;
          e.attackCd = e.enraged ? 0.55 : 0.85;
        }
      } else {
        e.state = 'recover';
        e.timer = 0;
      }
    } else {
      e.vx *= 0.88;
      e.vy *= 0.88;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      const recoverDur = e.kind === 'boss' ? (e.enraged ? 0.48 : 0.72) : 0.45;
      if (e.timer >= recoverDur) {
        e.state = 'chase';
        e.timer = 0;
        if (e.kind === 'wisp') e.attackCd = 0.7;
      }
    }

    e.x = clamp(e.x, ARENA_LEFT + e.radius * 0.6, ARENA_RIGHT - e.radius * 0.6);
    e.y = clamp(e.y, ARENA_TOP + e.radius * 0.6, ARENA_BOTTOM - e.radius * 0.6);

    const dc = dist2D(e.x, e.y, c.x, c.y);
    const touch = e.radius + 32;
    if (dc < touch && dc > 0.01) {
      const push = normalizeSafe2D(e.x - c.x, e.y - c.y);
      e.x = c.x + push.x * touch;
      e.y = c.y + push.y * touch;
      if (w.coreDrainCd <= 0 && e.kind !== 'boss') {
        const drain = e.kind === 'wisp' ? 4 : e.kind === 'sentinel' ? 6 : 8;
        hurtCore(w, drain, ctx, c.x, c.y);
        w.coreDrainCd = 0.55;
      }
    }
  }

  // Soft separation so enemies fan out instead of stacking.
  for (let i = 0; i < w.enemies.length; i += 1) {
    const a = w.enemies[i];
    if (!a || a.hp <= 0) continue;
    for (let j = i + 1; j < w.enemies.length; j += 1) {
      const b = w.enemies[j];
      if (!b || b.hp <= 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minD = (a.radius + b.radius) * 0.9;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < minD * minD) {
        const d = Math.sqrt(d2);
        const push = (minD - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        const aw = a.kind === 'boss' ? 0.1 : 1;
        const bw = b.kind === 'boss' ? 0.1 : 1;
        a.x -= nx * push * aw;
        a.y -= ny * push * aw;
        b.x += nx * push * bw;
        b.y += ny * push * bw;
      }
    }
  }
}

export function stepBolts(w: AetherWorld, ctx: SimTickContext<AetherEvent>): void {
  const dt = ctx.dt;
  const h = w.hero;
  const c = w.core;

  const keptBolts = [];
  for (const b of w.bolts) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let alive = b.life > 0 && b.x > ARENA_LEFT - 20 && b.x < ARENA_RIGHT + 20 && b.y > ARENA_TOP - 20 && b.y < ARENA_BOTTOM + 20;
    if (alive) {
      for (const e of w.enemies) {
        if (e.hp <= 0) continue;
        if (dist2D(b.x, b.y, e.x, e.y) <= b.radius + e.radius) {
          damageEnemy(w, e, b.dmg, Math.atan2(b.vy, b.vx), false, ctx);
          alive = false;
          break;
        }
      }
    }
    if (alive) keptBolts.push(b);
  }
  w.bolts = keptBolts;
  w.enemies = w.enemies.filter((e) => e.hp > 0);

  const keptEnemy = [];
  for (const b of w.enemyBolts) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let alive = b.life > 0 && b.x > ARENA_LEFT - 20 && b.x < ARENA_RIGHT + 20 && b.y > ARENA_TOP - 20 && b.y < ARENA_BOTTOM + 20;
    if (alive) {
      const dH = dist2D(b.x, b.y, h.x, h.y);
      if (dH <= b.radius + HERO_RADIUS + 2) {
        if (h.shieldTimer > 0 && dH <= SHIELD_BLOCK_RADIUS + b.radius) {
          emitEv(w, { kind: 'shield-block', x: b.x, y: b.y });
          alive = false;
        } else if (h.invuln <= 0) {
          hurtHero(w, b.dmg, ctx, b.x, b.y);
          alive = false;
        } else if (h.dashTimer > 0) {
          alive = false;
        }
      }
    }
    if (alive && dist2D(b.x, b.y, c.x, c.y) <= b.radius + 28) {
      hurtCore(w, Math.max(2, Math.round(b.dmg * 0.8)), ctx, b.x, b.y);
      alive = false;
    }
    if (alive) keptEnemy.push(b);
  }
  w.enemyBolts = keptEnemy;

  for (const s of w.shells) s.t += dt;
  w.shells = w.shells.filter((s) => w.hazards.some((z) => z.id === s.hazardId));
}

function applyBlast(w: AetherWorld, x: number, y: number, radius: number, dmgHero: number, dmgCore: number, ctx: SimTickContext<AetherEvent>): void {
  const h = w.hero;
  if (dist2D(x, y, h.x, h.y) <= radius + HERO_RADIUS * 0.5) {
    hurtHero(w, dmgHero, ctx, h.x, h.y);
  }
  const c = w.core;
  if (dist2D(x, y, c.x, c.y) <= radius + 26) {
    hurtCore(w, dmgCore, ctx, c.x, c.y);
  }
}

export function stepHazards(w: AetherWorld, ctx: SimTickContext<AetherEvent>): void {
  const dt = ctx.dt;
  const kept = [];
  for (const z of w.hazards) {
    z.t += dt;
    if (z.t >= z.dur) {
      if (z.kind === 'storm') {
        ctx.emit({ kind: 'lightning-impact', x: z.x, y: z.y });
      }
      ctx.emit({ kind: 'explode', x: z.x, y: z.y, radius: z.radius, hazardKind: z.kind });
      applyBlast(w, z.x, z.y, z.radius, z.dmgHero, z.dmgCore, ctx);
    } else {
      kept.push(z);
    }
  }
  w.hazards = kept;
  w.shells = w.shells.filter((s) => w.hazards.some((z) => z.id === s.hazardId));
}

export function stepPickups(w: AetherWorld, ctx: SimTickContext<AetherEvent>): void {
  const dt = ctx.dt;
  const h = w.hero;
  const kept = [];
  for (const p of w.pickups) {
    p.age += dt;
    const d = dist2D(p.x, p.y, h.x, h.y);
    if (d < PICKUP_MAGNET && d > 0.01) {
      const pull = normalizeSafe2D(h.x - p.x, h.y - p.y);
      const accel = 520 + (1 - d / PICKUP_MAGNET) * 620;
      p.vx += pull.x * accel * dt;
      p.vy += pull.y * accel * dt;
    } else {
      p.vx *= 0.9;
      p.vy *= 0.9;
    }
    p.x = clamp(p.x + p.vx * dt, ARENA_LEFT + 12, ARENA_RIGHT - 12);
    p.y = clamp(p.y + p.vy * dt, ARENA_TOP + 12, ARENA_BOTTOM - 12);
    if (d <= PICKUP_COLLECT) {
      if (p.kind === 'mote') {
        const pts = Math.round(p.value * w.multiplier);
        w.score += pts;
        ctx.emit({ kind: 'pickup', x: p.x, y: p.y, points: pts, pickupKind: 'mote' });
      } else if (p.kind === 'heal') {
        const before = h.hp;
        h.hp = Math.min(h.maxHp, h.hp + p.value);
        h.healTimer = 0.9;
        ctx.emit({ kind: 'heal', x: p.x, y: p.y, amount: h.hp - before });
        ctx.emit({ kind: 'pickup', x: p.x, y: p.y, points: p.value, pickupKind: 'heal' });
      } else {
        h.overdriveCd = Math.max(0, h.overdriveCd - PICKUP_SURGE_CD);
        ctx.emit({ kind: 'pickup', x: p.x, y: p.y, points: p.value, pickupKind: 'surge' });
      }
    } else {
      kept.push(p);
    }
  }
  w.pickups = kept;
}

export function stepWave(w: AetherWorld, ctx: SimTickContext<AetherEvent>): void {
  const dt = ctx.dt;
  const def = waveDef(w.wave);
  w.waveTimer += dt;
  w.waveDur += dt;

  if (def.boss && !w.waveBossSpawned && w.waveTimer >= 2.0) {
    w.waveBossSpawned = true;
    const bx = clamp(w.hero.x + (w.hero.x > CORE_X ? -1 : 1) * 150, ARENA_LEFT + 70, ARENA_RIGHT - 70);
    const by = ARENA_TOP + 70;
    spawnEnemy(w, 'boss', bx, by, ctx.rng, w.wave);
    ctx.emit({ kind: 'portal', x: bx, y: by });
  }

  if (w.waveQueue.length > 0 && w.spawnTimer <= 0) {
    let addsAlive = 0;
    for (const e of w.enemies) if (e.kind !== 'boss') addsAlive += 1;
    const nextKind = w.waveQueue[0];
    if (nextKind !== undefined && (addsAlive < def.maxActive || nextKind === 'boss')) {
      const pt = rimSpawnPoint(ctx.rng, w.hero.x, w.hero.y);
      if (nextKind === 'boss') {
        w.waveQueue.shift();
        if (!w.waveBossSpawned) {
          w.waveBossSpawned = true;
          spawnEnemy(w, 'boss', pt.x, pt.y, ctx.rng, w.wave);
          ctx.emit({ kind: 'portal', x: pt.x, y: pt.y });
        }
      } else {
        w.waveQueue.shift();
        spawnEnemy(w, nextKind, pt.x, pt.y, ctx.rng);
        ctx.emit({ kind: 'portal', x: pt.x, y: pt.y });
      }
      w.spawnTimer = def.interval;
    } else {
      w.spawnTimer = 0.12;
    }
  } else if (w.spawnTimer > 0) {
    w.spawnTimer -= dt;
  }

  let nearCore = false;
  for (const e of w.enemies) {
    if (e.hp > 0 && dist2D(e.x, e.y, w.core.x, w.core.y) < 120) {
      nearCore = true;
      break;
    }
  }
  if (!nearCore && w.core.hp < w.core.maxHp) {
    w.core.hp = Math.min(w.core.maxHp, w.core.hp + CORE_REGEN * dt);
  }
  w.core.hurtFlash = Math.max(0, w.core.hurtFlash - dt);

  const anyBossQueued = w.waveQueue.includes('boss');
  const bossPending = (def.boss && !w.waveBossSpawned) || anyBossQueued;
  const cleared = w.waveQueue.length === 0 && w.enemies.length === 0 && !bossPending;
  const timedOut = w.waveTimer >= WAVE_SEC;
  const earlyClear = cleared && w.waveTimer >= WAVE_MIN_SEC;
  if (cleared && w.wave >= TOTAL_WAVES) {
    if (w.outcome === 'playing') {
      w.score += 500;
      endRun(w, 'victory', ctx);
    }
    return;
  }
  if (earlyClear || timedOut) {
    const next = Math.min(TOTAL_WAVES, w.wave + 1);
    if (next !== w.wave) {
      w.core.hp = Math.min(w.core.maxHp, w.core.hp + 8);
      ctx.emit({ kind: 'heal', x: w.core.x, y: w.core.y, amount: 8 });
      initWave(w, next, ctx.rng, true);
    }
  }
  void ARENA_CX;
}
