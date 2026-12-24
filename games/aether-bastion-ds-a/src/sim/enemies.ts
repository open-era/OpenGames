import { clamp, dist2D, normalizeSafe2D, type RngInterface } from '@engine';
import {
  ARENA_H, ARENA_MARGIN, ARENA_W, ATTACK_HITBOX_SCALE, BOLT_CRIT_MULT, CORE_HEAL_RADIUS, CORE_RADIUS,
  ENEMY_STATS, ENERGY_PER_BOLT_HIT, ENERGY_PER_KILL, ENERGY_PER_SHARD, LIGHTNING_CORE_DAMAGE, LIGHTNING_DAMAGE,
  LIGHTNING_ZONE_RADIUS, MAX_ALIVE_ENEMIES, MORTAR_CORE_DAMAGE, MORTAR_DAMAGE, MORTAR_RADIUS, OVERDRIVE_BOLT_RANGE,
  OVERDRIVE_BOLT_TARGETS, OVERDRIVE_MAX, OVERDRIVE_PULSE_DMG, OVERDRIVE_PULSE_RADIUS, OVERDRIVE_SHIELD, PLAYER_HURT_RADIUS,
  PLAYER_RADIUS, PULSE_CORE_DAMAGE, PULSE_DAMAGE, PULSE_RADIUS, SLASH_ARC, SLASH_CD, SLASH_DMG, SLASH_RANGE, TELEGRAPH,
  waveForTime, type EnemyKind,
} from '../content/waves.ts';
import { makeEnemy, makePickup, makeZone, type TickCtx } from './spawn.ts';
import type { BastionWorld, Bolt, Enemy, Zone, ZoneKind } from './types.ts';

export function addEnergy(w: BastionWorld, amount: number): void {
  if (w.overdriveTimer > 0) return;
  w.energy = clamp(w.energy + amount, 0, OVERDRIVE_MAX);
}


export function playerHurt(w: BastionWorld, amount: number, sx: number, sy: number, tc: TickCtx): void {
  if (w.invuln > 0 || w.outcome !== 'playing') return;
  const dir = normalizeSafe2D(w.px - sx, w.py - sy);
  let dmg = amount;
  if (w.shield > 0) {
    const absorbed = Math.min(w.shield, dmg);
    w.shield -= absorbed;
    dmg -= absorbed;
    tc.emit({ kind: 'shieldAbsorb', x: w.px, y: w.py });
    w.pulses.push({ x: w.px, y: w.py, radius: 58, age: 0.06, total: 0.32, kind: 'shield', active: true });
    if (w.shield <= 0) {
      w.shield = 0;
      w.pulses.push({ x: w.px, y: w.py, radius: 72, age: 0, total: 0.45, kind: 'shield', active: true });
      tc.emit({ kind: 'pulse', x: w.px, y: w.py, radius: 72 });
    }
  }
  if (dmg > 0) {
    w.hp = Math.max(0, w.hp - dmg);
    w.hurtFlash = 0.3;
    tc.emit({ kind: 'hurt', x: w.px, y: w.py });
  }
  w.invuln = 0.85;
  w.vx += dir.x * 190;
  w.vy += dir.y * 190;
  w.combo = 0;
  w.comboTimer = 0;
  if (w.hp <= 0) {
    w.outcome = 'gameover';
    tc.emit({ kind: 'gameover' });
  }
}

export function damageCore(w: BastionWorld, amount: number, tc: TickCtx): void {
  if (w.outcome !== 'playing') return;
  w.coreHp = Math.max(0, w.coreHp - amount);
  w.coreHitFlash = 0.3;
  w.corePulse = 0.45;
  tc.emit({ kind: 'coreHit', x: w.coreX, y: w.coreY });
  if (w.coreHp <= 0) {
    w.outcome = 'gameover';
    tc.emit({ kind: 'gameover' });
  }
}

export function killEnemy(w: BastionWorld, e: Enemy, tc: TickCtx): void {
  if (!e.active) return;
  e.active = false;
  const st = ENEMY_STATS[e.kind];
  const boss = e.kind === 'warden' || e.kind === 'warden-prime';
  w.kills += 1;
  if (e.windupZone >= 0) {
    for (const z of w.zones) {
      if (z.id === e.windupZone && z.phase === 'warn') z.active = false;
    }
  }
  if (boss) {
    for (const z of w.zones) if (z.sourceId === e.id && z.phase === 'warn') z.active = false;
    w.bossesDefeated += 1;
  }
  const mult = 1 + w.combo * 0.15;
  w.score += Math.round(st.score * mult);
  w.combo = Math.min(30, w.combo + 1);
  w.comboTimer = 4.0;
  if (w.combo > w.bestCombo) w.bestCombo = w.combo;
  addEnergy(w, ENERGY_PER_KILL);
  tc.emit({ kind: 'kill', x: e.x, y: e.y, enemy: e.kind, boss });

  for (let i = 0; i < st.shards; i += 1) {
    const a = (i / st.shards) * Math.PI * 2 + tc.rng.angle() * 0.5;
    makePickup(w, 'shard', e.x, e.y, a, boss ? 150 : 92, 5);
  }
  if (tc.rng.chance(st.healChance)) {
    makePickup(w, 'heart', e.x + tc.rng.range(-10, 10), e.y + tc.rng.range(-10, 10), tc.rng.angle(), 55, 24);
  }
}

export interface HitOpts {
  readonly crit?: boolean;
  readonly heavy?: boolean;
  readonly fromX?: number;
  readonly fromY?: number;
  readonly knockback?: number;
}

export function damageEnemy(w: BastionWorld, e: Enemy, baseDmg: number, o: HitOpts, tc: TickCtx): void {
  if (!e.active || e.state === 'spawn') return;
  let dmg = baseDmg;
  const crit = Boolean(o.crit);
  if (crit) dmg *= BOLT_CRIT_MULT;
  dmg = Math.max(1, Math.round(dmg));

  // Shielded Sentinel: frontal aegis absorbs ranged bolts; the blade slash (heavy) pierces it.
  if (e.kind === 'sentinel' && e.shield > 0 && !o.heavy && o.fromX !== undefined && o.fromY !== undefined) {
    const toSrc = normalizeSafe2D(o.fromX - e.x, o.fromY - e.y);
    const facing = Math.cos(e.angle) * toSrc.x + Math.sin(e.angle) * toSrc.y;
    if (facing > -0.3) {
      const before = e.shield;
      e.shield = Math.max(0, e.shield - dmg);
      e.shieldRegenDelay = 4.2;
      e.hitFlash = 0.12;
      if (before > 0 && e.shield <= 0) {
        e.shieldBroken = 3.4;
        tc.emit({ kind: 'shieldBreak', x: e.x, y: e.y });
        w.score += 15;
      } else {
        tc.emit({ kind: 'shieldHit', x: e.x + toSrc.x * (e.radius + 2), y: e.y + toSrc.y * (e.radius + 2) });
      }
      return;
    }
  }

  e.hp -= dmg;
  e.hitFlash = 0.16;
  const weight = o.heavy ? 'heavy' : crit ? 'crit' : 'light';
  tc.emit({ kind: 'hit', weight, x: e.x, y: e.y, amount: dmg });
  if (o.knockback && o.fromX !== undefined && o.fromY !== undefined) {
    const away = normalizeSafe2D(e.x - o.fromX, e.y - o.fromY);
    const resist = e.kind === 'warden' || e.kind === 'warden-prime' ? 0.1 : e.kind === 'brute' ? 0.45 : 1;
    e.vx += away.x * o.knockback * resist;
    e.vy += away.y * o.knockback * resist;
  }
  if (e.kind === 'brute' && e.state === 'windup' && dmg >= 18) {
    // Breaking a Mortar Brute's charge cancels its salvo and stuns it.
    if (e.windupZone >= 0) {
      for (const z of w.zones) if (z.id === e.windupZone && z.phase === 'warn') z.active = false;
      e.windupZone = -1;
    }
    for (const s of w.shells) {
      if (s.active && dist2D(s.tx, s.ty, e.x, e.y) < 170) s.active = false;
    }
    e.state = 'recover';
    e.stateT = 1.2;
    e.stateDur = 1.2;
    e.charge = 0;
    e.cooldown = Math.max(e.cooldown, 1.4);
    tc.emit({ kind: 'shieldBreak', x: e.x, y: e.y });
  }
  if (e.hp <= 0) killEnemy(w, e, tc);
}

export function spawnEnemy(w: BastionWorld, kind: EnemyKind, rng: RngInterface, tc: TickCtx): void {
  const side = rng.int(0, 3);
  let x = ARENA_MARGIN + 24;
  let y = ARENA_MARGIN + 24;
  if (side === 0) { x = rng.range(60, ARENA_W - 60); y = ARENA_MARGIN + 20; }
  else if (side === 1) { x = ARENA_W - ARENA_MARGIN - 20; y = rng.range(60, ARENA_H - 60); }
  else if (side === 2) { x = rng.range(60, ARENA_W - 60); y = ARENA_H - ARENA_MARGIN - 20; }
  else { x = ARENA_MARGIN + 20; y = rng.range(60, ARENA_H - 60); }
  if (dist2D(x, y, w.px, w.py) < 120) {
    x = ARENA_W - x;
    y = ARENA_H - y;
  }
  const e = makeEnemy(`e_${w.nextId++}`, kind, clamp(x, 32, ARENA_W - 32), clamp(y, 32, ARENA_H - 32), w.nextId);
  w.enemies.push(e);
  tc.emit({ kind: 'spawn', x: e.x, y: e.y, enemy: kind });
}

export function startEnemyWindup(
  w: BastionWorld,
  e: Enemy,
  zoneKind: ZoneKind,
  warnSec: number,
  radius: number,
  coreDamage: number,
  tc: TickCtx,
): void {
  const sec = Math.max(0.58, warnSec);
  e.state = 'windup';
  e.stateT = sec;
  e.stateDur = sec;
  e.windupTotal = sec;
  e.charge = 0;
  e.targetX = w.px;
  e.targetY = w.py;
  if (zoneKind === 'mortar') {
    // Mortar Brute: 2-plane salvo (3 planes every third attack). Shells the player, or the core when far.
    const dCore = dist2D(w.coreX, w.coreY, e.x, e.y);
    const playerNearCore = dist2D(w.px, w.py, w.coreX, w.coreY) < 150;
    const targetCore = dCore < 205 && !playerNearCore;
    const bx = targetCore ? w.coreX : w.px;
    const by = targetCore ? w.coreY : w.py;
    const trio = e.attackCount % 3 === 2;
    const offsets: readonly (readonly [number, number])[] = trio
      ? [[0, 0], [58, -32], [-58, 32]]
      : [[0, 0], [38, 26]];
    for (let i = 0; i < offsets.length; i += 1) {
      const off = offsets[i] ?? [0, 0];
      const z = makeZone(w, 'mortar', bx + off[0], by + off[1], radius, sec + i * 0.24, MORTAR_DAMAGE, MORTAR_CORE_DAMAGE, e.id);
      if (e.windupZone < 0) e.windupZone = z.id;
      w.shells.push({ id: w.nextId++, sx: e.x, sy: e.y - 12, tx: z.x, ty: z.y, t: 0, dur: sec + i * 0.24, kind: 'mortar', active: true });
    }
    e.targetX = bx;
    e.targetY = by;
    e.attackCount += 1;
    tc.emit({ kind: 'telegraph', x: bx, y: by, radius, zone: 'mortar' });
    return;
  }
  if (zoneKind === 'lightning') {
    // Storm Warden: chained strikes — player lead, two flanking bolts; Warden Prime adds a core bolt.
    const leadX = clamp(w.px + w.vx * 0.32, ARENA_MARGIN + 8, ARENA_W - ARENA_MARGIN - 8);
    const leadY = clamp(w.py + w.vy * 0.32, ARENA_MARGIN + 8, ARENA_H - ARENA_MARGIN - 8);
    const a0 = tc.rng.angle();
    const list: [number, number, number][] = [[leadX, leadY, sec]];
    list.push([leadX + Math.cos(a0) * 64, leadY + Math.sin(a0) * 64, sec + 0.26]);
    list.push([leadX - Math.cos(a0) * 64, leadY - Math.sin(a0) * 64, sec + 0.52]);
    if (e.kind === 'warden-prime') {
      list.push([w.coreX + Math.cos(a0 + 1.3) * 44, w.coreY + Math.sin(a0 + 1.3) * 44, sec + 0.78]);
    }
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      if (!item) continue;
      const z = makeZone(w, 'lightning', item[0], item[1], radius, item[2], LIGHTNING_DAMAGE, LIGHTNING_CORE_DAMAGE, e.id);
      if (i === 0) e.windupZone = z.id;
    }
    tc.emit({ kind: 'telegraph', x: leadX, y: leadY, radius, zone: 'lightning' });
    return;
  }
  if (zoneKind === 'pulse') {
    e.angle = Math.atan2(w.px - e.x, w.py - e.y);
    const z = makeZone(w, 'pulse', e.x, e.y, radius, sec, PULSE_DAMAGE, coreDamage > 0 ? coreDamage : PULSE_CORE_DAMAGE, e.id);
    e.windupZone = z.id;
    tc.emit({ kind: 'telegraph', x: e.x, y: e.y, radius, zone: 'pulse' });
    return;
  }
  if (zoneKind === 'bash') {
    const z = makeZone(w, 'bash', w.px, w.py, radius, sec, 16, 0, e.id);
    e.windupZone = z.id;
    e.targetX = z.x;
    e.targetY = z.y;
    e.angle = Math.atan2(z.y - e.y, z.x - e.x);
    tc.emit({ kind: 'telegraph', x: z.x, y: z.y, radius, zone: 'bash' });
    return;
  }
  // bite
  const z = makeZone(w, 'bite', e.x, e.y, radius, sec, 10, 0, e.id);
  e.windupZone = z.id;
  tc.emit({ kind: 'telegraph', x: z.x, y: z.y, radius, zone: 'bite' });
}

function enemySteering(w: BastionWorld, e: Enemy, dt: number, tc: TickCtx): void {
  const st = ENEMY_STATS[e.kind];
  const dxC = w.coreX - e.x;
  const dyC = w.coreY - e.y;
  const dCore = Math.hypot(dxC, dyC);
  const dxP = w.px - e.x;
  const dyP = w.py - e.y;
  const dPlayer = Math.hypot(dxP, dyP);

  if (e.kind === 'wisp') {
    let tx = w.coreX;
    let ty = w.coreY;
    let speed = st.speed;
    if (dPlayer < 165 && dCore > 95) { tx = w.px; ty = w.py; speed = st.speed * 1.08; }
    const dir = normalizeSafe2D(tx - e.x, ty - e.y);
    let sx = 0; let sy = 0; let n = 0;
    for (const o of w.enemies) {
      if (o === e || !o.active || o.kind !== 'wisp') continue;
      const d = dist2D(e.x, e.y, o.x, o.y);
      if (d < 34 && d > 0.01) { sx += (e.x - o.x) / d; sy += (e.y - o.y) / d; n += 1; }
    }
    if (n > 0) { sx /= n; sy /= n; }
    const wob = Math.sin(tc.time * 3.1 + e.phase) * 0.42;
    const fn = normalizeSafe2D(dir.x - dir.y * wob + sx * 0.9, dir.y + dir.x * wob + sy * 0.9);
    e.vx += (fn.x * speed - e.vx) * Math.min(1, dt * 6.5);
    e.vy += (fn.y * speed - e.vy) * Math.min(1, dt * 6.5);
    if (e.vx * e.vx + e.vy * e.vy > 4) e.angle = Math.atan2(e.vy, e.vx);
    const biteRange = (e.radius + PLAYER_HURT_RADIUS) * ATTACK_HITBOX_SCALE + 8;
    if (e.cooldown <= 0 && dPlayer <= biteRange) {
      startEnemyWindup(w, e, 'bite', TELEGRAPH.wisp, 27, 0, tc);
    }
    return;
  }

  if (e.kind === 'sentinel') {
    e.angle = Math.atan2(dyP, dxP);
    const standoff = 76;
    const dirC = normalizeSafe2D(dxC, dyC);
    const gx = e.x + dirC.x * (dCore - standoff) - dirC.y * e.orbitDir * 0.7;
    const gy = e.y + dirC.y * (dCore - standoff) + dirC.x * e.orbitDir * 0.7;
    const dir = normalizeSafe2D(gx - e.x, gy - e.y);
    e.vx += (dir.x * st.speed - e.vx) * Math.min(1, dt * 4);
    e.vy += (dir.y * st.speed - e.vy) * Math.min(1, dt * 4);
    if (e.cooldown <= 0) {
      if (dPlayer < 122) {
        startEnemyWindup(w, e, 'bash', TELEGRAPH.bash, 44, 0, tc);
      } else if (dCore < 136) {
        startEnemyWindup(w, e, 'pulse', TELEGRAPH.pulse, 82, PULSE_CORE_DAMAGE, tc);
      }
    }
    return;
  }

  if (e.kind === 'brute') {
    const want = 152;
    const dirC = normalizeSafe2D(dxC, dyC);
    if (dCore > want) {
      e.vx += (dirC.x * st.speed - e.vx) * Math.min(1, dt * 3);
      e.vy += (dirC.y * st.speed - e.vy) * Math.min(1, dt * 3);
    } else {
      e.vx *= Math.exp(-dt * 3);
      e.vy *= Math.exp(-dt * 3);
    }
    e.angle = Math.atan2(w.px - e.x, w.py - e.y);
    if (e.cooldown <= 0 && dCore < 260) {
      startEnemyWindup(w, e, 'mortar', TELEGRAPH.mortar, MORTAR_RADIUS, 0, tc);
    }
    return;
  }

  // Storm Warden / Storm Warden Prime orbit the sanctuary.
  const prime = e.kind === 'warden-prime';
  const orbitR = 152;
  const ang = Math.atan2(e.y - w.coreY, e.x - w.coreX) + e.orbitDir * 0.4 * dt;
  const gx = w.coreX + Math.cos(ang) * orbitR;
  const gy = w.coreY + Math.sin(ang) * orbitR;
  const dir = normalizeSafe2D(gx - e.x, gy - e.y);
  e.vx += (dir.x * st.speed - e.vx) * Math.min(1, dt * 2.4);
  e.vy += (dir.y * st.speed - e.vy) * Math.min(1, dt * 2.4);
  e.angle = Math.atan2(dyP, dxP);
  if (e.cooldown <= 0) {
    const enraged = e.hp < e.maxHp * 0.45;
    if (e.attackCount % 2 === 0) {
      startEnemyWindup(w, e, 'lightning', TELEGRAPH.lightning, LIGHTNING_ZONE_RADIUS, 0, tc);
    } else {
      startEnemyWindup(w, e, 'pulse', TELEGRAPH.pulse, PULSE_RADIUS, 0, tc);
    }
    e.attackCount += 1;
    e.cooldown = (prime ? 1.25 : 1.7) * (enraged ? 0.72 : 1) + tc.rng.range(0, 0.25);
  }
}

export function updateEnemy(w: BastionWorld, e: Enemy, dt: number, tc: TickCtx): void {
  if (!e.active) return;
  if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
  if (e.state === 'spawn') {
    e.stateT -= dt;
    const dir = normalizeSafe2D(w.coreX - e.x, w.coreY - e.y);
    e.vx = dir.x * 28;
    e.vy = dir.y * 28;
    e.x = clamp(e.x + e.vx * dt, ARENA_MARGIN + 6, ARENA_W - ARENA_MARGIN - 6);
    e.y = clamp(e.y + e.vy * dt, ARENA_MARGIN + 6, ARENA_H - ARENA_MARGIN - 6);
    if (e.stateT <= 0) {
      e.state = 'move';
      e.stateT = 0;
      e.cooldown = Math.min(e.cooldown, 0.5);
    }
    return;
  }
  if (e.state === 'windup') {
    e.stateT -= dt;
    e.charge = 1 - clamp(e.stateT / Math.max(0.01, e.stateDur), 0, 1);
    if (e.kind === 'sentinel') e.angle = Math.atan2(w.py - e.y, w.px - e.x);
    e.x = clamp(e.x + e.vx * dt * 0.22, ARENA_MARGIN + 6, ARENA_W - ARENA_MARGIN - 6);
    e.y = clamp(e.y + e.vy * dt * 0.22, ARENA_MARGIN + 6, ARENA_H - ARENA_MARGIN - 6);
    e.vx *= Math.exp(-dt * 4);
    e.vy *= Math.exp(-dt * 4);
    if (e.stateT <= 0) {
      e.state = 'recover';
      e.windupZone = -1;
      if (e.kind === 'sentinel') {
        const dx = e.targetX - e.x;
        const dy = e.targetY - e.y;
        const d = Math.hypot(dx, dy);
        if (d > 2) {
          const dir = normalizeSafe2D(dx, dy);
          e.vx = dir.x * 300;
          e.vy = dir.y * 300;
          e.slashMark = 0.2;
        }
        e.stateDur = 0.55;
        e.stateT = 0.55;
        e.cooldown = 1.7 + tc.rng.range(0, 0.5);
      } else {
        e.stateDur = e.kind === 'brute' ? 1.05 : e.kind === 'warden' || e.kind === 'warden-prime' ? 0.85 : 0.45;
        e.stateT = e.stateDur;
        if (e.kind === 'wisp') e.cooldown = 1.25 + tc.rng.range(0, 0.5);
        if (e.kind === 'brute') e.cooldown = 1.65 + tc.rng.range(0, 0.6);
      }
    }
    return;
  }
  if (e.state === 'recover') {
    e.stateT -= dt;
    e.charge = clamp(e.stateT / Math.max(0.01, e.stateDur), 0, 1);
    if (e.kind === 'sentinel' && e.slashMark > 0) {
      e.slashMark -= dt;
      e.x = clamp(e.x + e.vx * dt, ARENA_MARGIN + 6, ARENA_W - ARENA_MARGIN - 6);
      e.y = clamp(e.y + e.vy * dt, ARENA_MARGIN + 6, ARENA_H - ARENA_MARGIN - 6);
      e.vx *= Math.exp(-dt * 5);
      e.vy *= Math.exp(-dt * 5);
    }
    if (e.stateT <= 0) e.state = 'move';
    return;
  }
  // move
  if (e.cooldown > 0) e.cooldown = Math.max(0, e.cooldown - dt);
  if (e.kind === 'sentinel' && e.shieldMax > 0 && e.shield <= 0) {
    if (e.shieldBroken > 0) e.shieldBroken = Math.max(0, e.shieldBroken - dt);
    if (e.shieldRegenDelay > 0) e.shieldRegenDelay = Math.max(0, e.shieldRegenDelay - dt);
    if (e.shieldBroken <= 0 && e.shieldRegenDelay <= 0) {
      e.shield = e.shieldMax;
      tc.emit({ kind: 'shieldHit', x: e.x, y: e.y });
    }
  }
  enemySteering(w, e, dt, tc);
  e.x = clamp(e.x + e.vx * dt, ARENA_MARGIN + 6, ARENA_W - ARENA_MARGIN - 6);
  e.y = clamp(e.y + e.vy * dt, ARENA_MARGIN + 6, ARENA_H - ARENA_MARGIN - 6);
}

export function updateZone(w: BastionWorld, z: Zone, dt: number, tc: TickCtx): void {
  if (!z.active) return;
  if (z.phase === 'warn') {
    z.timer -= dt;
    if (z.timer <= 0) {
      z.phase = 'strike';
      z.strikeT = 0.34;
      if (z.kind === 'lightning') {
        const src = w.enemies.find((e) => e.id === z.sourceId);
        const sx = src ? src.x : w.coreX;
        const sy = src ? src.y : w.coreY - 80;
        w.lightnings.push({ sx, sy, tx: z.x, ty: z.y, age: 0, total: 0.34, seed: z.id * 17 + 3, active: true });
        tc.emit({ kind: 'lightning', x: z.x, y: z.y, radius: z.radius, sourceX: sx, sourceY: sy });
      } else if (z.kind === 'pulse') {
        w.pulses.push({ x: z.x, y: z.y, radius: z.radius, age: 0, total: 0.44, kind: 'overdrive', active: true });
      } else {
        w.pulses.push({ x: z.x, y: z.y, radius: z.radius * 0.92, age: 0, total: 0.4, kind: 'shield', active: true });
      }
      tc.emit({ kind: 'strike', x: z.x, y: z.y, radius: z.radius, zone: z.kind });
      // Player hit check uses the 80% hurtbox; zones have a 1.25x active hitbox.
      if (dist2D(w.px, w.py, z.x, z.y) <= z.radius * ATTACK_HITBOX_SCALE * 0.92 + PLAYER_HURT_RADIUS) {
        playerHurt(w, z.damage, z.x, z.y, tc);
      }
      if (z.coreDamage > 0 && dist2D(w.coreX, w.coreY, z.x, z.y) <= z.radius + CORE_RADIUS) {
        damageCore(w, z.coreDamage, tc);
      }
      z.dealt = true;
    }
    return;
  }
  z.strikeT -= dt;
  if (z.strikeT <= 0) z.active = false;
}

export function updateBolts(w: BastionWorld, dt: number, tc: TickCtx): void {
  for (const b of w.bolts) {
    if (!b.active) continue;
    if (b.life < 500) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < ARENA_MARGIN || b.x > ARENA_W - ARENA_MARGIN || b.y < ARENA_MARGIN || b.y > ARENA_H - ARENA_MARGIN) {
        b.active = false;
        continue;
      }
    }
    for (const e of w.enemies) {
      if (!e.active || e.state === 'spawn') continue;
      const rr = (b.radius + e.radius) * ATTACK_HITBOX_SCALE;
      if (dist2D(b.x, b.y, e.x, e.y) <= rr) {
        damageEnemy(w, e, b.dmg, {
          crit: b.crit,
          fromX: b.x - b.vx * 0.05,
          fromY: b.y - b.vy * 0.05,
          knockback: b.overdrive ? 140 : 62,
        }, tc);
        addEnergy(w, ENERGY_PER_BOLT_HIT);
        b.active = false;
        break;
      }
    }
  }
}

export function updatePickups(w: BastionWorld, dt: number, tc: TickCtx): void {
  const mult = 1 + w.combo * 0.1;
  for (const p of w.pickups) {
    if (!p.active) continue;
    p.age += dt;
    const dp = dist2D(p.x, p.y, w.px, w.py);
    const pullR = 104 + Math.min(44, p.age * 30);
    if (dp < pullR && p.age > 0.25) {
      const dir = normalizeSafe2D(w.px - p.x, w.py - p.y);
      const sp = 230 + (pullR - dp) * 3.4;
      p.vx += (dir.x * sp - p.vx) * Math.min(1, dt * 9);
      p.vy += (dir.y * sp - p.vy) * Math.min(1, dt * 9);
    } else {
      p.vx *= Math.exp(-dt * 4.2);
      p.vy *= Math.exp(-dt * 4.2);
    }
    p.x = clamp(p.x + p.vx * dt, ARENA_MARGIN + 5, ARENA_W - ARENA_MARGIN - 5);
    p.y = clamp(p.y + p.vy * dt, ARENA_MARGIN + 5, ARENA_H - ARENA_MARGIN - 5);
    if (dp <= PLAYER_RADIUS + 13) {
      p.active = false;
      if (p.kind === 'shard') {
        w.shards += 1;
        w.score += Math.round(p.value * mult);
        addEnergy(w, ENERGY_PER_SHARD);
        tc.emit({ kind: 'pickupShard', x: p.x, y: p.y, amount: p.value });
      } else {
        w.hp = Math.min(w.maxHp, w.hp + p.value);
        w.coreHp = Math.min(w.coreMaxHp, w.coreHp + 4);
        tc.emit({ kind: 'pickupHeart', x: p.x, y: p.y });
      }
    } else if (p.age > 16) {
      p.active = false;
    }
  }
}

export function updateCoreHeal(w: BastionWorld, dt: number, tc: TickCtx): void {
  const d = dist2D(w.px, w.py, w.coreX, w.coreY);
  if (d < CORE_HEAL_RADIUS && w.hp < w.maxHp) {
    const before = w.hp;
    w.hp = Math.min(w.maxHp, w.hp + 5 * dt);
    if (Math.floor(w.hp / 12) > Math.floor(before / 12)) tc.emit({ kind: 'pickupHeart', x: w.px, y: w.py });
  }
}

export function countAlive(w: BastionWorld): number {
  let n = 0;
  for (const e of w.enemies) if (e.active) n += 1;
  return n;
}

export function isBossKind(kind: EnemyKind): boolean {
  return kind === 'warden' || kind === 'warden-prime';
}

export function updateWaves(w: BastionWorld, dt: number, tc: TickCtx): void {
  const wave = waveForTime(w.time);
  if (wave.index !== w.wave) {
    w.wave = wave.index;
    w.waveTitle = wave.title;
    w.waveSubtitle = wave.subtitle;
    w.waveBanner = 2.8;
    tc.emit({ kind: 'wave', wave: wave.index });
  }
  if (w.waveBanner > 0) w.waveBanner = Math.max(0, w.waveBanner - dt);

  const wi = Math.max(0, wave.index - 1);
  const localT = Math.max(0, w.time - wave.startSec);
  for (let gi = 0; gi < wave.groups.length; gi += 1) {
    const g = wave.groups[gi];
    if (!g) continue;
    const slot = wi * 100 + gi;
    const spawned = w.waveSpawnCounts[slot] ?? 0;
    if (spawned >= g.count) continue;
    const due = Math.floor((localT - g.delay) / g.interval) + 1;
    let want = Math.min(g.count, Math.max(0, due));
    const alive = countAlive(w);
    const boss = isBossKind(g.kind);
    if (alive >= MAX_ALIVE_ENEMIES && !boss) want = spawned;
    else if (alive >= MAX_ALIVE_ENEMIES + 6) want = spawned;
    if (want > spawned) {
      const n = Math.min(want - spawned, 3);
      for (let k = 0; k < n; k += 1) spawnEnemy(w, g.kind, tc.rng, tc);
      w.waveSpawnCounts[slot] = spawned + n;
    }
  }

  // Victory: defeat both bosses (Wave 3 mini-boss + Wave 6 Storm Warden Prime).
  if (!w.victoryShown && w.outcome === 'playing' && (w.bossesDefeated >= 2 || w.time >= 200)) {
    w.victoryShown = true;
    w.outcome = 'victory';
    tc.emit({ kind: 'victory' });
  }
}
