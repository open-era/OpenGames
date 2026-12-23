import { clamp, normalizeSafe2D, type RngInterface, type SimTickContext } from '@engine';
import { ENEMY_SPECS, getWaveDefinition } from './content.ts';
import {
  ARENA_MARGIN,
  BOLT_SPEED,
  CORE_RADIUS,
  CORE_X,
  CORE_Y,
  OVERDRIVE_MAX,
  PLAYER_HURT_RADIUS,
  SHIELD_DURATION,
  SLASH_HALF_ARC,
  SLASH_RANGE,
  WORLD_H,
  WORLD_W,
  type BastionEvent,
  type BastionWorld,
  type BossAttackPattern,
  type EnemyEntity,
  type EnemyKind,
  type HitSeverity,
  type PickupKind,
} from './types.ts';

function wrapAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function nextId(w: BastionWorld, prefix: string): string {
  w.nextEntitySeq += 1;
  return `${prefix}-${w.nextEntitySeq}`;
}

export function spawnEnemy(
  w: BastionWorld,
  kind: EnemyKind,
  rng: RngInterface,
  forcedPos?: { readonly x: number; readonly y: number },
): EnemyEntity {
  const spec = ENEMY_SPECS[kind];
  const waveDef = getWaveDefinition(w.wave);
  let x = forcedPos?.x ?? WORLD_W * 0.5;
  let y = forcedPos?.y ?? ARENA_MARGIN + 24;

  if (!forcedPos) {
    // Spawn on an active engagement ring (220..300u from player) inside arena bounds so combat stays lively
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const a = rng.angle();
      const r = rng.range(220, 305);
      x = clamp(w.player.x + Math.cos(a) * r, ARENA_MARGIN + 36, WORLD_W - ARENA_MARGIN - 36);
      y = clamp(w.player.y + Math.sin(a) * r, ARENA_MARGIN + 36, WORLD_H - ARENA_MARGIN - 36);
      if (Math.hypot(x - w.player.x, y - w.player.y) >= 195 && Math.hypot(x - CORE_X, y - CORE_Y) >= 115) break;
    }
  }

  const maxHp = Math.round(spec.baseHp * waveDef.hpScale);
  const toCenter = normalizeSafe2D(CORE_X - x, CORE_Y - y);
  const enemy: EnemyEntity = {
    id: nextId(w, kind),
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: Math.atan2(toCenter.y, toCenter.x),
    radius: spec.radius,
    hp: maxHp,
    maxHp,
    state: 'approach',
    stateTimer: 0,
    telegraphDuration: spec.telegraphSec,
    telegraphX: w.player.x,
    telegraphY: w.player.y,
    telegraphRadius: kind === 'brute' ? 56 : kind === 'boss' ? 68 : 34,
    attackCd: rng.range(0.55, spec.attackCd),
    animPhase: rng.range(0, Math.PI * 2),
    hitFlash: 0,
    bossPattern: 'ring-volley',
    bossCycle: 0,
    shieldArc: spec.shieldArc,
    scoreValue: Math.round(spec.scoreValue * (1 + (w.wave - 1) * 0.12)),
  };
  w.enemies.push(enemy);
  return enemy;
}

export function spawnPickup(
  w: BastionWorld,
  kind: PickupKind,
  x: number,
  y: number,
  rng: RngInterface,
): void {
  if (w.pickups.length >= 42) return;
  const a = rng.angle();
  const spd = rng.range(38, 92);
  w.pickups.push({
    id: nextId(w, kind),
    kind,
    x: clamp(x, ARENA_MARGIN + 18, WORLD_W - ARENA_MARGIN - 18),
    y: clamp(y, ARENA_MARGIN + 18, WORLD_H - ARENA_MARGIN - 18),
    vx: Math.cos(a) * spd,
    vy: Math.sin(a) * spd,
    value: kind === 'shard' ? 25 : 1,
    life: 16,
    phase: rng.range(0, Math.PI * 2),
  });
}

export function spawnPlayerBolt(w: BastionWorld, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  p.shotParity = (p.shotParity + 1) % 5;
  const isCrit = p.shotParity === 0 || ctx.rng.chance(0.18);
  const spread = ctx.rng.range(-0.032, 0.032);
  const ang = p.aimAngle + spread;
  const muzzleX = p.x + Math.cos(p.aimAngle) * 20;
  const muzzleY = p.y + Math.sin(p.aimAngle) * 20;
  const waveBonus = 1 + (w.wave - 1) * 0.06;
  const dmg = Math.round((isCrit ? 34 : 21) * waveBonus);

  w.projectiles.push({
    id: nextId(w, 'bolt'),
    friendly: true,
    kind: 'bolt',
    x: muzzleX,
    y: muzzleY,
    vx: Math.cos(ang) * BOLT_SPEED,
    vy: Math.sin(ang) * BOLT_SPEED,
    radius: isCrit ? 7.5 : 6,
    damage: dmg,
    life: 1.05,
    maxLife: 1.05,
    crit: isCrit,
  });

  p.muzzleFlashTimer = 0.085;
  ctx.emit({ kind: 'bolt-fire', x: muzzleX, y: muzzleY, angle: ang, crit: isCrit });
}

export function damageEnemy(
  w: BastionWorld,
  e: EnemyEntity,
  rawDamage: number,
  impactAngle: number,
  isMeleeOrPiercing: boolean,
  isCrit: boolean,
  ctx: SimTickContext<BastionEvent>,
): void {
  if (e.hp <= 0) return;

  let damage = rawDamage;
  let blocked = false;
  if (!isMeleeOrPiercing && e.shieldArc > 0) {
    // Frontal shield blocks non-piercing bolts approaching from front arc
    const incomingFrom = impactAngle + Math.PI;
    const diff = Math.abs(wrapAngleDiff(incomingFrom, e.angle));
    if (diff < e.shieldArc * 0.5) {
      damage = Math.max(4, Math.round(rawDamage * 0.36));
      blocked = true;
    }
  }

  e.hp -= damage;
  e.hitFlash = 0.14;

  // Knockback impulse (lighter on heavy brute/boss)
  const kb = e.kind === 'boss' ? 14 : e.kind === 'brute' ? 38 : isMeleeOrPiercing ? 115 : 62;
  e.vx += Math.cos(impactAngle) * kb;
  e.vy += Math.sin(impactAngle) * kb;

  const severity: HitSeverity = isCrit ? 'crit' : isMeleeOrPiercing || damage >= 30 ? 'heavy' : 'light';
  ctx.emit({
    kind: 'enemy-hit',
    id: e.id,
    x: e.x,
    y: e.y,
    damage,
    severity,
    blocked,
    angle: impactAngle,
  });

  // Charge Overdrive slightly on every hit
  w.player.overdrive = Math.min(OVERDRIVE_MAX, w.player.overdrive + (isMeleeOrPiercing ? 4.2 : 2.1));

  if (e.hp <= 0) {
    w.kills += 1;
    w.combo = Math.min(12, w.combo + 1);
    w.comboTimer = 4.2;
    const mult = 1 + (w.combo - 1) * 0.15;
    const pts = Math.round(e.scoreValue * mult);
    w.score += pts;
    w.player.overdrive = Math.min(OVERDRIVE_MAX, w.player.overdrive + (e.kind === 'boss' ? 40 : 9));

    const spec = ENEMY_SPECS[e.kind];
    for (let i = 0; i < spec.shardDrops; i += 1) {
      spawnPickup(w, 'shard', e.x, e.y, ctx.rng);
    }
    if (e.kind === 'boss' || (e.kind === 'brute' && ctx.rng.chance(0.45)) || (w.kills % 9 === 0)) {
      spawnPickup(w, 'heal', e.x, e.y, ctx.rng);
    }

    ctx.emit({
      kind: 'enemy-death',
      id: e.id,
      enemyKind: e.kind,
      x: e.x,
      y: e.y,
      radius: e.radius,
      points: pts,
    });
  }
}

export function performBladeSlash(w: BastionWorld, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  p.slashAnimTimer = 0.22;
  p.slashAnimAngle = p.aimAngle;
  ctx.emit({ kind: 'blade-slash', x: p.x, y: p.y, angle: p.aimAngle, range: SLASH_RANGE });

  const waveBonus = 1 + (w.wave - 1) * 0.08;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const dist = Math.hypot(dx, dy);
    // 80/125 generous melee hit radius (1.15x enemy radius)
    if (dist > SLASH_RANGE + e.radius * 1.15) continue;
    const ang = Math.atan2(dy, dx);
    if (Math.abs(wrapAngleDiff(ang, p.aimAngle)) > SLASH_HALF_ARC && dist > 30) continue;
    const isCrit = ctx.rng.chance(0.32);
    const dmg = Math.round((isCrit ? 62 : 42) * waveBonus);
    damageEnemy(w, e, dmg, ang, true, isCrit, ctx);
  }
}

export function triggerOverdrive(w: BastionWorld, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  p.overdrive = 0;
  p.overdrivePulseTimer = 0.65;
  p.shieldHp = 2;
  p.shieldTimer = SHIELD_DURATION;

  // Pulse heal on Sanctuary Core
  const coreHealed = Math.min(w.core.maxHp - w.core.hp, 14);
  w.core.hp = Math.min(w.core.maxHp, w.core.hp + 14);
  w.core.healFlash = 0.65;

  // Clear nearby enemy projectiles and mortar hazards inside shield pulse
  for (let i = w.projectiles.length - 1; i >= 0; i -= 1) {
    const pr = w.projectiles[i];
    if (!pr || pr.friendly) continue;
    if (Math.hypot(pr.x - p.x, pr.y - p.y) <= 210) {
      w.projectiles.splice(i, 1);
    }
  }

  // Chain lightning hits up to 6 nearest active enemies within visible engagement radius
  const alive = w.enemies
    .filter((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 340)
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
    .slice(0, 6);

  const strikeDmg = Math.round(78 * (1 + (w.wave - 1) * 0.1));
  const targets: { readonly x: number; readonly y: number; readonly damage: number }[] = [];
  for (const e of alive) {
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    targets.push({ x: e.x, y: e.y, damage: strikeDmg });
    damageEnemy(w, e, strikeDmg, ang, true, true, ctx);
  }

  ctx.emit({ kind: 'overdrive-cast', x: p.x, y: p.y, targets });
  if (coreHealed > 0) {
    ctx.emit({ kind: 'pickup-heal', x: w.core.x, y: w.core.y, coreHealed });
  }
}

export function hurtPlayer(w: BastionWorld, amount: number, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  if (p.invuln > 0 || w.outcome !== 'playing') return;

  if (p.shieldHp > 0 && p.shieldTimer > 0) {
    p.shieldHp -= 1;
    p.invuln = 0.55;
    ctx.emit({ kind: 'player-hit', x: p.x, y: p.y, shielded: true });
    return;
  }

  p.hp = ctx.godMode ? Math.max(1, p.hp - amount) : Math.max(0, p.hp - amount);
  p.invuln = 0.85;
  w.combo = 1;
  w.comboTimer = 0;
  ctx.emit({ kind: 'player-hit', x: p.x, y: p.y, shielded: false });

  if (p.hp <= 0) {
    w.outcome = 'gameover';
    ctx.emit({ kind: 'gameover' });
  }
}

export function hurtCore(w: BastionWorld, amount: number, ctx: SimTickContext<BastionEvent>): void {
  if (w.outcome !== 'playing') return;
  w.core.hp = ctx.godMode ? Math.max(1, w.core.hp - amount) : Math.max(0, w.core.hp - amount);
  w.core.hitFlash = 0.25;
  ctx.emit({ kind: 'core-hit', x: w.core.x, y: w.core.y, hp: w.core.hp });
  if (w.core.hp <= 0) {
    w.outcome = 'gameover';
    ctx.emit({ kind: 'gameover' });
  }
}

export function stepEnemies(w: BastionWorld, dt: number, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  const waveDef = getWaveDefinition(w.wave);

  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e || e.hp <= 0) continue;
    const spec = ENEMY_SPECS[e.kind];
    const moveSpd = spec.speed * waveDef.speedScale;

    e.animPhase += dt * (e.kind === 'wisp' ? 7.5 : e.kind === 'boss' ? 3.2 : 4.6);
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.attackCd = Math.max(0, e.attackCd - dt);

    // Choose primary target: Wisps & Brutes pressure player or core if closer
    const distP = Math.hypot(p.x - e.x, p.y - e.y);
    const distC = Math.hypot(CORE_X - e.x, CORE_Y - e.y);
    const targetCore = (e.kind === 'wisp' || e.kind === 'brute') && distC < distP * 0.72;
    const tx = targetCore ? CORE_X : p.x;
    const ty = targetCore ? CORE_Y : p.y;
    const distT = targetCore ? distC : distP;
    const toT = normalizeSafe2D(tx - e.x, ty - e.y);

    if (e.state === 'approach') {
      const desiredAngle = Math.atan2(toT.y, toT.x);
      // Smooth turn for Shielded Sentinel so flanking works cleanly!
      const turnRate = e.kind === 'sentinel' ? 3.2 : 6.5;
      e.angle += wrapAngleDiff(desiredAngle, e.angle) * Math.min(1, dt * turnRate);

      // Soft separation between enemies
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < w.enemies.length; j += 1) {
        if (i === j) continue;
        const o = w.enemies[j];
        if (!o || o.hp <= 0) continue;
        const ddx = e.x - o.x;
        const ddy = e.y - o.y;
        const d = Math.hypot(ddx, ddy);
        const minD = e.radius + o.radius + 10;
        if (d > 0.01 && d < minD) {
          const push = (minD - d) / minD;
          sepX += (ddx / d) * push * 130;
          sepY += (ddy / d) * push * 130;
        }
      }

      const desiredDist = e.kind === 'brute' ? 235 : e.kind === 'boss' ? 175 : 44;
      const moveFactor = distT > desiredDist ? 1 : e.kind === 'brute' ? -0.35 : 0.25;
      e.vx += (toT.x * moveSpd * moveFactor + sepX - e.vx) * Math.min(1, dt * 6);
      e.vy += (toT.y * moveSpd * moveFactor + sepY - e.vy) * Math.min(1, dt * 6);

      const triggerDist = e.kind === 'wisp' ? 148 : e.kind === 'sentinel' ? 112 : e.kind === 'brute' ? 350 : 320;
      if (e.attackCd <= 0 && distT <= triggerDist) {
        e.state = 'telegraph';
        e.stateTimer = 0;
        e.telegraphX = tx;
        e.telegraphY = ty;
        if (e.kind === 'boss') {
          const patterns: readonly BossAttackPattern[] = ['ring-volley', 'mortar-barrage', 'storm-surge'];
          e.bossPattern = patterns[e.bossCycle % patterns.length] ?? 'ring-volley';
          e.bossCycle += 1;
          e.telegraphDuration =
            e.bossPattern === 'mortar-barrage' ? 0.92 : e.bossPattern === 'ring-volley' ? 0.8 : 0.74;
          if (e.bossPattern === 'mortar-barrage') {
            for (let m = 0; m < 3; m += 1) {
              const offsetA = (m / 3) * Math.PI * 2 + w.time * 0.7;
              const mx = clamp(tx + (m === 0 ? 0 : Math.cos(offsetA) * 76), ARENA_MARGIN + 42, WORLD_W - ARENA_MARGIN - 42);
              const my = clamp(ty + (m === 0 ? 0 : Math.sin(offsetA) * 76), ARENA_MARGIN + 42, WORLD_H - ARENA_MARGIN - 42);
              w.hazards.push({
                id: nextId(w, 'hazard'),
                sourceKind: 'boss',
                x: mx,
                y: my,
                radius: 58,
                elapsed: 0,
                duration: 0.92,
                damage: 1,
                detonated: false,
                postFlash: 0,
              });
            }
          }
        } else if (e.kind === 'brute') {
          e.telegraphDuration = spec.telegraphSec; // >= 0.88s
          const mx = clamp(tx + ctx.rng.range(-18, 18), ARENA_MARGIN + 40, WORLD_W - ARENA_MARGIN - 40);
          const my = clamp(ty + ctx.rng.range(-18, 18), ARENA_MARGIN + 40, WORLD_H - ARENA_MARGIN - 40);
          e.telegraphX = mx;
          e.telegraphY = my;
          w.hazards.push({
            id: nextId(w, 'hazard'),
            sourceKind: 'brute',
            x: mx,
            y: my,
            radius: 56,
            elapsed: 0,
            duration: e.telegraphDuration,
            damage: 1,
            detonated: false,
            postFlash: 0,
          });
        } else {
          e.telegraphDuration = spec.telegraphSec; // >= 0.58s (wisp) / >= 0.66s (sentinel)
        }
        ctx.emit({
          kind: 'telegraph-start',
          x: e.telegraphX,
          y: e.telegraphY,
          radius: e.telegraphRadius,
          isBoss: e.kind === 'boss',
        });
      }
    } else if (e.state === 'telegraph') {
      e.stateTimer += dt;
      e.vx *= Math.exp(-9 * dt);
      e.vy *= Math.exp(-9 * dt);
      if (e.stateTimer < e.telegraphDuration * 0.45) {
        e.angle = Math.atan2(e.telegraphY - e.y, e.telegraphX - e.x);
      }
      if (e.stateTimer >= e.telegraphDuration) {
        e.state = 'attack';
        e.stateTimer = 0;
        const lungeDir = normalizeSafe2D(e.telegraphX - e.x, e.telegraphY - e.y);
        if (e.kind === 'wisp') {
          e.vx = lungeDir.x * 390;
          e.vy = lungeDir.y * 390;
        } else if (e.kind === 'sentinel') {
          e.vx = lungeDir.x * 320;
          e.vy = lungeDir.y * 320;
        } else if (e.kind === 'boss') {
          if (e.bossPattern === 'storm-surge') {
            e.vx = lungeDir.x * 355;
            e.vy = lungeDir.y * 355;
          } else if (e.bossPattern === 'ring-volley') {
            const count = 10;
            const baseA = Math.atan2(p.y - e.y, p.x - e.x);
            for (let k = 0; k < count; k += 1) {
              const a = baseA + (k / count) * Math.PI * 2;
              w.projectiles.push({
                id: nextId(w, 'proj'),
                friendly: false,
                kind: 'enemy-orb',
                x: e.x + Math.cos(a) * (e.radius + 8),
                y: e.y + Math.sin(a) * (e.radius + 8),
                vx: Math.cos(a) * 230,
                vy: Math.sin(a) * 230,
                radius: 7,
                damage: 1,
                life: 2.6,
                maxLife: 2.6,
                crit: false,
              });
            }
          }
        }
      }
    } else if (e.state === 'attack') {
      e.stateTimer += dt;
      const activeDur = e.kind === 'wisp' ? 0.28 : e.kind === 'sentinel' ? 0.3 : e.kind === 'boss' && e.bossPattern === 'storm-surge' ? 0.44 : 0.2;
      // Active lunge/thrust hit check (only during post-telegraph attack frames!)
      if (e.kind === 'wisp' || e.kind === 'sentinel' || (e.kind === 'boss' && e.bossPattern === 'storm-surge')) {
        if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius * 0.92 + PLAYER_HURT_RADIUS) {
          hurtPlayer(w, 1, ctx);
        }
        if (Math.hypot(CORE_X - e.x, CORE_Y - e.y) < e.radius + CORE_RADIUS + 4) {
          hurtCore(w, e.kind === 'boss' ? 12 : 6, ctx);
          e.state = 'recover';
          e.stateTimer = 0;
          e.attackCd = spec.attackCd;
        }
      }
      if (e.stateTimer >= activeDur) {
        e.state = 'recover';
        e.stateTimer = 0;
        e.attackCd = spec.attackCd * (e.kind === 'boss' ? 0.92 : 1);
      }
    } else {
      // recover
      e.stateTimer += dt;
      e.vx *= Math.exp(-7 * dt);
      e.vy *= Math.exp(-7 * dt);
      if (e.stateTimer >= 0.36) {
        e.state = 'approach';
        e.stateTimer = 0;
      }
    }

    e.x = clamp(e.x + e.vx * dt, ARENA_MARGIN + e.radius, WORLD_W - ARENA_MARGIN - e.radius);
    e.y = clamp(e.y + e.vy * dt, ARENA_MARGIN + e.radius, WORLD_H - ARENA_MARGIN - e.radius);

    // Prevent overlapping the central Sanctuary Core solid body
    const dcX = e.x - CORE_X;
    const dcY = e.y - CORE_Y;
    const dc = Math.hypot(dcX, dcY);
    const minCoreDist = CORE_RADIUS + e.radius + 2;
    if (dc < minCoreDist) {
      const pushDir = dc > 0.001 ? normalizeSafe2D(dcX, dcY) : { x: 1, y: 0 };
      e.x = CORE_X + pushDir.x * minCoreDist;
      e.y = CORE_Y + pushDir.y * minCoreDist;
    }
  }

  // Prune dead enemies
  for (let i = w.enemies.length - 1; i >= 0; i -= 1) {
    const e = w.enemies[i];
    if (!e || e.hp <= 0) w.enemies.splice(i, 1);
  }
}

export function stepProjectilesAndHazards(w: BastionWorld, dt: number, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;

  // Step projectiles
  for (let i = w.projectiles.length - 1; i >= 0; i -= 1) {
    const pr = w.projectiles[i];
    if (!pr) continue;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;

    let remove =
      pr.life <= 0 ||
      pr.x < ARENA_MARGIN ||
      pr.x > WORLD_W - ARENA_MARGIN ||
      pr.y < ARENA_MARGIN ||
      pr.y > WORLD_H - ARENA_MARGIN;

    if (!remove && pr.friendly) {
      for (const e of w.enemies) {
        if (e.hp <= 0) continue;
        // 80/125 generous hitbox on enemy (1.12x)
        if (Math.hypot(pr.x - e.x, pr.y - e.y) <= e.radius * 1.12 + pr.radius) {
          damageEnemy(w, e, pr.damage, Math.atan2(pr.vy, pr.vx), false, pr.crit, ctx);
          remove = true;
          break;
        }
      }
    } else if (!remove && !pr.friendly) {
      if (Math.hypot(pr.x - p.x, pr.y - p.y) <= PLAYER_HURT_RADIUS + pr.radius * 0.85) {
        hurtPlayer(w, pr.damage, ctx);
        remove = true;
      } else if (Math.hypot(pr.x - CORE_X, pr.y - CORE_Y) <= CORE_RADIUS + pr.radius) {
        hurtCore(w, 5, ctx);
        remove = true;
      }
    }

    if (remove) w.projectiles.splice(i, 1);
  }

  // Step mortar / boss telegraph hazards (>= 0.88s countdown before detonation)
  for (let i = w.hazards.length - 1; i >= 0; i -= 1) {
    const hz = w.hazards[i];
    if (!hz) continue;
    if (!hz.detonated) {
      hz.elapsed += dt;
      if (hz.elapsed >= hz.duration) {
        hz.detonated = true;
        hz.postFlash = 0.24;
        ctx.emit({ kind: 'mortar-blast', x: hz.x, y: hz.y, radius: hz.radius });
        if (Math.hypot(p.x - hz.x, p.y - hz.y) <= hz.radius * 0.88 + PLAYER_HURT_RADIUS) {
          hurtPlayer(w, hz.damage, ctx);
        }
        if (Math.hypot(CORE_X - hz.x, CORE_Y - hz.y) <= hz.radius + CORE_RADIUS) {
          hurtCore(w, hz.sourceKind === 'boss' ? 10 : 8, ctx);
        }
      }
    } else {
      hz.postFlash -= dt;
      if (hz.postFlash <= 0) w.hazards.splice(i, 1);
    }
  }
}

export function stepPickups(w: BastionWorld, dt: number, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  for (let i = w.pickups.length - 1; i >= 0; i -= 1) {
    const pk = w.pickups[i];
    if (!pk) continue;
    pk.life -= dt;
    pk.phase += dt * 4.2;
    pk.vx *= Math.exp(-5.5 * dt);
    pk.vy *= Math.exp(-5.5 * dt);

    const dx = p.x - pk.x;
    const dy = p.y - pk.y;
    const dist = Math.hypot(dx, dy);

    // 1.25x magnetic draw radius
    if (dist < 108) {
      const pull = normalizeSafe2D(dx, dy);
      const strength = 360 * (1 - dist / 120) + 120;
      pk.vx += pull.x * strength * dt * 6;
      pk.vy += pull.y * strength * dt * 6;
    }

    pk.x = clamp(pk.x + pk.vx * dt, ARENA_MARGIN + 14, WORLD_W - ARENA_MARGIN - 14);
    pk.y = clamp(pk.y + pk.vy * dt, ARENA_MARGIN + 14, WORLD_H - ARENA_MARGIN - 14);

    if (dist <= 28) {
      if (pk.kind === 'shard') {
        const mult = 1 + (w.combo - 1) * 0.15;
        const pts = Math.round(pk.value * mult);
        w.score += pts;
        w.comboTimer = Math.max(w.comboTimer, 3.0);
        p.overdrive = Math.min(OVERDRIVE_MAX, p.overdrive + 11);
        ctx.emit({ kind: 'pickup-shard', x: pk.x, y: pk.y, points: pts });
      } else {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        const coreHealed = Math.min(w.core.maxHp - w.core.hp, 12);
        w.core.hp = Math.min(w.core.maxHp, w.core.hp + 12);
        w.core.healFlash = 0.55;
        w.score += 50;
        ctx.emit({ kind: 'pickup-heal', x: pk.x, y: pk.y, coreHealed });
      }
      w.pickups.splice(i, 1);
      continue;
    }

    if (pk.life <= 0) w.pickups.splice(i, 1);
  }
}
