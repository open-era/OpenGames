import {
  clamp,
  dist2D,
  normalizeSafe2D,
  resolveTelegraphSec,
  type InputSnapshot,
  type RngInterface,
  type SimTickContext,
  type WorldInspection,
  type InspectedEntity,
} from '@engine';

interface WorldInitCtx {
  seed: number;
  rng: RngInterface;
  godMode: boolean;
  scene: string | null;
  params: Record<string, string>;
}
import {
  CORE_POS,
  DECK,
  ENEMY_SPECS,
  PLAYER_CFG,
  WORLD_H,
  WORLD_W,
  getWaveDef,
  type EnemyKind,
} from '../content/catalog';
import {
  createEnemyFromPortal,
  createInitialPlayer,
  damageEnemy,
  findNearestEnemy,
  spawnBolt,
  spawnHazard,
  spawnPortal,
} from './entities';
import type { ActionId, EnemyState, SimEvent, WorldState } from './types';

function pickWeightedKind(wave: number, rng: SimTickContext<SimEvent>['rng']): EnemyKind {
  const def = getWaveDef(wave);
  let total = 0;
  for (const w of def.weights) total += w.weight;
  let roll = rng.range(0, total);
  for (const w of def.weights) {
    roll -= w.weight;
    if (roll <= 0) return w.kind;
  }
  return 'wisp';
}

export function createWorld(ctx: WorldInitCtx): WorldState {
  const world: WorldState = {
    time: 0,
    score: 0,
    wave: 1,
    waveTimer: 0,
    waveKills: 0,
    waveBannerTimer: 2.2,
    waveBannerWave: 1,
    waveBannerBoss: false,
    spawnTimer: 0.35,
    bossSpawnedThisWave: false,
    combo: 0,
    comboTimer: 0,
    kills: 0,
    coreHp: PLAYER_CFG.coreMaxHp,
    coreMaxHp: PLAYER_CFG.coreMaxHp,
    coreHitFlash: 0,
    outcome: 'playing',
    nextEntityId: 1,
    scene: ctx.scene,
    player: createInitialPlayer(),
    enemies: [],
    projectiles: [],
    hazards: [],
    pickups: [],
    portals: [],
  };

  // Seed an immediate lively opening squad on the bastion edges
  if (ctx.scene !== 'gallery') {
    const opening: readonly { kind: EnemyKind; x: number; y: number }[] = [
      { kind: 'wisp', x: DECK.minX + 64, y: DECK.minY + 56 },
      { kind: 'wisp', x: DECK.maxX - 64, y: DECK.minY + 56 },
      { kind: 'sentinel', x: DECK.minX + 68, y: DECK.maxY - 62 },
      { kind: 'mortar', x: DECK.maxX - 68, y: DECK.maxY - 62 },
    ];
    for (const [i, item] of opening.entries()) {
      world.portals.push({
        id: world.nextEntityId++,
        x: item.x,
        y: item.y,
        timer: 0.35 + i * 0.14,
        duration: 0.65,
        pendingKind: item.kind,
        spawned: false,
      });
    }
  }
  return world;
}

function applyPlayerDamage(world: WorldState, amount: number, ctx: SimTickContext<SimEvent>): void {
  if (ctx.godMode || world.player.iframeTimer > 0 || world.outcome !== 'playing') return;
  const dmg = world.player.shieldTimer > 0 ? Math.max(3, Math.round(amount * 0.32)) : amount;
  world.player.hp = Math.max(0, world.player.hp - dmg);
  world.player.iframeTimer = 0.42;
  world.player.hitFlash = 0.22;
  ctx.emit({ type: 'player_hurt', x: world.player.x, y: world.player.y, damage: dmg });
  if (world.player.hp <= 0) {
    world.outcome = 'gameover';
    ctx.emit({ type: 'gameover', score: world.score, wave: world.wave });
  }
}

function applyCoreDamage(world: WorldState, amount: number, ctx: SimTickContext<SimEvent>): void {
  if (ctx.godMode || world.outcome !== 'playing') return;
  world.coreHp = Math.max(0, world.coreHp - amount);
  world.coreHitFlash = 0.24;
  ctx.emit({ type: 'core_hurt', x: CORE_POS.x, y: CORE_POS.y, damage: amount });
  if (world.coreHp <= 0) {
    world.outcome = 'gameover';
    ctx.emit({ type: 'gameover', score: world.score, wave: world.wave });
  }
}

function triggerBladeSlash(world: WorldState, ctx: SimTickContext<SimEvent>): void {
  const p = world.player;
  p.slashCd = PLAYER_CFG.slashCooldown;
  p.slashVisTimer = 0.22;
  p.slashAngle = p.aimAngle;
  ctx.emit({ type: 'slash', x: p.x, y: p.y, angle: p.aimAngle });

  const damage = PLAYER_CFG.slashDamage + Math.floor((world.wave - 1) * 3);
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const d = dist2D(p.x, p.y, e.x, e.y);
    if (d <= PLAYER_CFG.slashRange + e.hitRadius) {
      const angToEnemy = Math.atan2(e.y - p.y, e.x - p.x);
      const diff = Math.abs(Math.atan2(Math.sin(angToEnemy - p.aimAngle), Math.cos(angToEnemy - p.aimAngle)));
      if (diff <= 1.25 || d <= 48) {
        const push = normalizeSafe2D(e.x - p.x, e.y - p.y);
        e.vx += push.x * 230;
        e.vy += push.y * 230;
        e.stunTimer = Math.max(e.stunTimer, 0.22);
        damageEnemy(world, e, damage, angToEnemy, true, ctx.rng, ctx.emit);
      }
    }
  }
}

function triggerOverdrive(world: WorldState, ctx: SimTickContext<SimEvent>): void {
  const p = world.player;
  p.energy = Math.max(0, p.energy - PLAYER_CFG.overdriveCost);
  p.shieldTimer = PLAYER_CFG.shieldDuration;
  p.iframeTimer = Math.max(p.iframeTimer, 0.45);
  ctx.emit({ type: 'shield_on', x: p.x, y: p.y });

  // Pick up to 3 highest-threat living enemies (prioritize bosses & closest to Core)
  const candidates = world.enemies
    .filter((e) => e.hp > 0)
    .sort((a, b) => {
      const scoreA = (a.kind === 'warden' ? -500 : 0) + dist2D(a.x, a.y, CORE_POS.x, CORE_POS.y);
      const scoreB = (b.kind === 'warden' ? -500 : 0) + dist2D(b.x, b.y, CORE_POS.x, CORE_POS.y);
      return scoreA - scoreB;
    })
    .slice(0, 3);

  const stormDmg = 68 + Math.floor((world.wave - 1) * 5);
  for (const [i, target] of candidates.entries()) {
    ctx.emit({ type: 'overdrive_lightning', x: target.x, y: target.y, index: i });
    target.stunTimer = Math.max(target.stunTimer, 0.55);
    damageEnemy(world, target, stormDmg, Math.atan2(target.y - p.y, target.x - p.x), true, ctx.rng, ctx.emit);
    // Splash damage around strike point
    for (const other of world.enemies) {
      if (other.id === target.id || other.hp <= 0) continue;
      if (dist2D(target.x, target.y, other.x, other.y) <= 78) {
        damageEnemy(world, other, Math.round(stormDmg * 0.48), 0, true, ctx.rng, ctx.emit);
      }
    }
  }
}

function stepEnemies(world: WorldState, dt: number, ctx: SimTickContext<SimEvent>): void {
  const p = world.player;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const spec = ENEMY_SPECS[e.kind];
    e.animPhase += dt * (e.kind === 'wisp' ? 8 : 5);
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.attackCd = Math.max(0, e.attackCd - dt);

    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.x = clamp(e.x + e.vx * dt, DECK.minX + 24, DECK.maxX - 24);
      e.y = clamp(e.y + e.vy * dt, DECK.minY + 24, DECK.maxY - 24);
      e.vx *= Math.max(0, 1 - dt * 7);
      e.vy *= Math.max(0, 1 - dt * 7);
      continue;
    }

    // Target selection: Wisps & Sentinels target whichever of Player or Core is closer (or Core if player is far)
    const dPlayer = dist2D(e.x, e.y, p.x, p.y);
    const dCore = dist2D(e.x, e.y, CORE_POS.x, CORE_POS.y);
    const targetCore = e.kind === 'sentinel' ? dCore < dPlayer + 60 : dCore < dPlayer - 20;
    const tx = targetCore ? CORE_POS.x : p.x;
    const ty = targetCore ? CORE_POS.y : p.y;
    const distTarget = targetCore ? dCore : dPlayer;
    const dir = normalizeSafe2D(tx - e.x, ty - e.y);
    e.facing = Math.atan2(dir.y, dir.x);

    if (e.telegraphTimer > 0) {
      e.telegraphTimer -= dt;
      e.vx *= Math.max(0, 1 - dt * 8);
      e.vy *= Math.max(0, 1 - dt * 8);
      if (e.telegraphTimer <= 0) {
        executeEnemyAttack(world, e, ctx);
      }
    } else if (e.attackCd <= 0 && distTarget <= spec.attackRange) {
      startEnemyTelegraph(world, e, tx, ty, ctx);
    } else {
      // Steering with mild separation
      let sepX = 0;
      let sepY = 0;
      for (const other of world.enemies) {
        if (other.id === e.id || other.hp <= 0) continue;
        const dx = e.x - other.x;
        const dy = e.y - other.y;
        const d = Math.hypot(dx, dy);
        const minSep = e.radius + other.radius + 10;
        if (d > 0.01 && d < minSep) {
          sepX += (dx / d) * ((minSep - d) / minSep) * 140;
          sepY += (dy / d) * ((minSep - d) / minSep) * 140;
        }
      }
      const speedScale = 1 + Math.min(0.32, (world.wave - 1) * 0.03);
      const desiredSpd = e.kind === 'mortar' && distTarget < 190 ? spec.speed * 0.25 : spec.speed * speedScale;
      const shieldSlow = p.shieldTimer > 0 && dPlayer < 120 ? 0.65 : 1;
      e.vx += ((dir.x * desiredSpd + sepX) * shieldSlow - e.vx) * Math.min(1, dt * 6);
      e.vy += ((dir.y * desiredSpd + sepY) * shieldSlow - e.vy) * Math.min(1, dt * 6);
    }

    e.x = clamp(e.x + e.vx * dt, DECK.minX + 24, DECK.maxX - 24);
    e.y = clamp(e.y + e.vy * dt, DECK.minY + 24, DECK.maxY - 24);

    // Keep enemies outside Sanctuary Core solid plinth
    const coreDist = dist2D(e.x, e.y, CORE_POS.x, CORE_POS.y);
    const minCore = CORE_POS.radius + e.radius;
    if (coreDist < minCore && coreDist > 0.01) {
      const push = normalizeSafe2D(e.x - CORE_POS.x, e.y - CORE_POS.y);
      e.x = CORE_POS.x + push.x * minCore;
      e.y = CORE_POS.y + push.y * minCore;
    }
  }
}

function startEnemyTelegraph(
  world: WorldState,
  e: EnemyState,
  tx: number,
  ty: number,
  ctx: SimTickContext<SimEvent>,
): void {
  const spec = ENEMY_SPECS[e.kind];
  const dur = resolveTelegraphSec(spec.telegraphSec);
  e.telegraphDuration = dur;
  e.telegraphTimer = dur;
  e.telegraphTargetX = tx;
  e.telegraphTargetY = ty;

  if (e.kind === 'mortar') {
    e.telegraphType = 'mortar';
    spawnHazard(world, tx, ty, 54, spec.telegraphSec, spec.damage, 'mortar', ctx.emit);
  } else if (e.kind === 'warden') {
    e.telegraphType = 'slam';
    spawnHazard(world, tx, ty, 62, spec.telegraphSec, spec.damage, 'boss_ring', ctx.emit);
    const a1 = ctx.rng.angle();
    spawnHazard(world, tx + Math.cos(a1) * 86, ty + Math.sin(a1) * 86, 48, spec.telegraphSec + 0.14, spec.damage - 4, 'boss_ring', ctx.emit);
  } else {
    e.telegraphType = 'lunge';
  }
}

function executeEnemyAttack(world: WorldState, e: EnemyState, ctx: SimTickContext<SimEvent>): void {
  const spec = ENEMY_SPECS[e.kind];
  const p = world.player;
  e.attackCd = spec.attackCooldown;

  if (e.telegraphType === 'lunge') {
    const dir = normalizeSafe2D(e.telegraphTargetX - e.x, e.telegraphTargetY - e.y);
    e.vx = dir.x * (e.kind === 'wisp' ? 320 : 210);
    e.vy = dir.y * (e.kind === 'wisp' ? 320 : 210);
    if (dist2D(e.x, e.y, p.x, p.y) <= e.radius + PLAYER_CFG.hurtRadius + 30) {
      applyPlayerDamage(world, spec.damage, ctx);
    } else if (dist2D(e.x, e.y, CORE_POS.x, CORE_POS.y) <= e.radius + CORE_POS.radius + 26) {
      applyCoreDamage(world, Math.round(spec.damage * 0.65), ctx);
    }
  } else if (e.telegraphType === 'slam') {
    const dir = normalizeSafe2D(e.telegraphTargetX - e.x, e.telegraphTargetY - e.y);
    e.vx = dir.x * 220;
    e.vy = dir.y * 220;
  }
  e.telegraphType = 'none';
}

export function stepWorld(
  world: WorldState,
  input: InputSnapshot<ActionId>,
  ctx: SimTickContext<SimEvent>,
): void {
  if (world.scene === 'gallery' || world.outcome !== 'playing') {
    world.time += ctx.dt;
    return;
  }

  const dt = ctx.dt;
  world.time += dt;
  world.waveTimer += dt;
  world.coreHitFlash = Math.max(0, world.coreHitFlash - dt);
  world.waveBannerTimer = Math.max(0, world.waveBannerTimer - dt);

  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 0;
  }

  const p = world.player;
  p.fireCd = Math.max(0, p.fireCd - dt);
  p.slashCd = Math.max(0, p.slashCd - dt);
  p.slashVisTimer = Math.max(0, p.slashVisTimer - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.iframeTimer = Math.max(0, p.iframeTimer - dt);
  p.shieldTimer = Math.max(0, p.shieldTimer - dt);
  p.hitFlash = Math.max(0, p.hitFlash - dt);
  p.energy = Math.min(p.maxEnergy, p.energy + dt * 5.8);

  if (p.mendTimer > 0) {
    p.mendTimer = Math.max(0, p.mendTimer - dt);
    p.hp = Math.min(p.maxHp, p.hp + dt * 6);
    world.coreHp = Math.min(world.coreMaxHp, world.coreHp + dt * 3.5);
  }

  // Movement & Phase Dash
  const move = normalizeSafe2D(input.moveX, input.moveY);
  if (input.pressed('dash', 4) && p.dashCd <= 0) {
    const dDir = move.len > 0.1 ? move : { x: Math.cos(p.aimAngle), y: Math.sin(p.aimAngle) };
    p.dashDirX = dDir.x;
    p.dashDirY = dDir.y;
    p.dashTimer = PLAYER_CFG.dashDuration;
    p.dashCd = PLAYER_CFG.dashCooldown;
    p.iframeTimer = Math.max(p.iframeTimer, PLAYER_CFG.dashIframe);
    ctx.emit({ type: 'dash', x: p.x, y: p.y, angle: Math.atan2(dDir.y, dDir.x) });
  }

  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.vx = p.dashDirX * PLAYER_CFG.dashSpeed;
    p.vy = p.dashDirY * PLAYER_CFG.dashSpeed;
  } else {
    p.vx = move.x * PLAYER_CFG.speed;
    p.vy = move.y * PLAYER_CFG.speed;
    if (move.len > 0.1) p.walkPhase += dt * 11;
  }

  p.x = clamp(p.x + p.vx * dt, DECK.minX + 24, DECK.maxX - 24);
  p.y = clamp(p.y + p.vy * dt, DECK.minY + 24, DECK.maxY - 24);

  // Soft collision around Sanctuary Core plinth
  const coreDist = dist2D(p.x, p.y, CORE_POS.x, CORE_POS.y);
  const minPlayerCore = CORE_POS.radius + PLAYER_CFG.visualRadius;
  if (coreDist < minPlayerCore && coreDist > 0.01) {
    const push = normalizeSafe2D(p.x - CORE_POS.x, p.y - CORE_POS.y);
    p.x = CORE_POS.x + push.x * minPlayerCore;
    p.y = CORE_POS.y + push.y * minPlayerCore;
  }

  // Aim resolution: pointer in world space when active, else auto-aim nearest enemy
  const pointerWorldX = input.pointerNormX * WORLD_W;
  const pointerWorldY = input.pointerNormY * WORLD_H;
  const pointerActive = input.pointerDown || input.secondaryDown || (Math.abs(input.pointerNormX - 0.5) > 0.01 || Math.abs(input.pointerNormY - 0.5) > 0.01);
  const nearest = findNearestEnemy(world, p.x, p.y);
  if (pointerActive && (input.pointerDown || !nearest)) {
    p.aimAngle = Math.atan2(pointerWorldY - p.y, pointerWorldX - p.x);
  } else if (nearest) {
    p.aimAngle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
  } else if (move.len > 0.1) {
    p.aimAngle = Math.atan2(move.y, move.x);
  }

  // Overdrive Storm
  if ((input.pressed('overdrive', 4) || input.secondaryPressed) && p.energy >= PLAYER_CFG.overdriveCost) {
    triggerOverdrive(world, ctx);
  }

  // Blade Slash (explicit key OR auto close-quarters cleave while firing)
  const closeEnemy = nearest && dist2D(p.x, p.y, nearest.x, nearest.y) <= 84;
  if ((input.pressed('slash', 4) || (input.held('fire') && closeEnemy)) && p.slashCd <= 0) {
    triggerBladeSlash(world, ctx);
  }

  // Primary Arcane Bolt
  if ((input.held('fire') || input.pointerDown) && p.fireCd <= 0) {
    p.fireCd = p.shieldTimer > 0 ? PLAYER_CFG.fireCooldown * 0.78 : PLAYER_CFG.fireCooldown;
    spawnBolt(world, p.x, p.y, p.aimAngle, ctx.emit);
  }

  // Portals -> spawn enemies
  for (let i = world.portals.length - 1; i >= 0; i--) {
    const portal = world.portals[i];
    if (!portal) continue;
    portal.timer -= dt;
    if (!portal.spawned && portal.timer <= 0.12) {
      portal.spawned = true;
      world.enemies.push(createEnemyFromPortal(world, portal));
    }
    if (portal.timer <= 0) {
      world.portals.splice(i, 1);
    }
  }

  // Wave manager & squad spawner (keeps 4-7 active foes across Waves 1-10+)
  const wDef = getWaveDef(world.wave);
  if (wDef.hasBoss && !world.bossSpawnedThisWave && world.waveTimer >= 1.5) {
    world.bossSpawnedThisWave = true;
    spawnPortal(world, 'warden', ctx.rng, ctx.emit);
  }

  const activeCount = world.enemies.length + world.portals.length;
  world.spawnTimer -= dt;
  const urgentReinforce = activeCount < 4 && world.spawnTimer < wDef.spawnInterval * 0.75;
  if ((world.spawnTimer <= 0 || urgentReinforce) && activeCount < wDef.maxActive) {
    const room = wDef.maxActive - activeCount;
    const count = Math.min(room, activeCount < 4 ? Math.max(wDef.squadSize, 5 - activeCount) : wDef.squadSize);
    for (let i = 0; i < count; i++) {
      spawnPortal(world, pickWeightedKind(world.wave, ctx.rng), ctx.rng, ctx.emit);
    }
    world.spawnTimer = wDef.spawnInterval;
  }

  const bossAlive = world.enemies.some((e) => e.kind === 'warden' && e.hp > 0);
  if (world.waveTimer >= wDef.durationSec && (!wDef.hasBoss || (world.bossSpawnedThisWave && !bossAlive))) {
    world.wave += 1;
    world.waveTimer = 0;
    world.waveKills = 0;
    world.bossSpawnedThisWave = false;
    const nextDef = getWaveDef(world.wave);
    world.waveBannerTimer = 2.4;
    world.waveBannerWave = world.wave;
    world.waveBannerBoss = nextDef.hasBoss;
    world.score += 150 * (world.wave - 1);
    ctx.emit({ type: 'wave_start', wave: world.wave, hasBoss: nextDef.hasBoss });
  }

  // Step projectiles
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const proj = world.projectiles[i];
    if (!proj) continue;
    proj.life -= dt;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    let remove = proj.life <= 0 || proj.x < DECK.minX - 20 || proj.x > DECK.maxX + 20 || proj.y < DECK.minY - 20 || proj.y > DECK.maxY + 20;

    if (!remove) {
      for (const e of world.enemies) {
        if (e.hp <= 0) continue;
        if (dist2D(proj.x, proj.y, e.x, e.y) <= proj.radius + e.hitRadius) {
          damageEnemy(world, e, proj.damage, proj.angle, false, ctx.rng, ctx.emit);
          if (proj.pierce > 0) {
            proj.pierce -= 1;
          } else {
            remove = true;
            break;
          }
        }
      }
    }
    if (remove) world.projectiles.splice(i, 1);
  }

  // Step enemies & remove dead
  stepEnemies(world, dt, ctx);
  for (let i = world.enemies.length - 1; i >= 0; i--) {
    const e = world.enemies[i];
    if (e && e.hp <= 0) world.enemies.splice(i, 1);
  }

  // Step mortar / boss hazards
  for (let i = world.hazards.length - 1; i >= 0; i--) {
    const h = world.hazards[i];
    if (!h) continue;
    h.timer -= dt;
    if (h.timer <= 0) {
      ctx.emit({ type: 'explosion', x: h.x, y: h.y, scale: h.kind === 'boss_ring' ? 1.15 : 0.92, isBoss: h.kind === 'boss_ring' });
      if (dist2D(h.x, h.y, p.x, p.y) <= h.radius + PLAYER_CFG.hurtRadius * 0.7) {
        applyPlayerDamage(world, h.damage, ctx);
      }
      if (dist2D(h.x, h.y, CORE_POS.x, CORE_POS.y) <= h.radius + CORE_POS.radius * 0.75) {
        applyCoreDamage(world, Math.round(h.damage * 0.55), ctx);
      }
      world.hazards.splice(i, 1);
    }
  }

  // Step pickups
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const pk = world.pickups[i];
    if (!pk) continue;
    pk.life -= dt;
    const d = dist2D(pk.x, pk.y, p.x, p.y);
    if (d < PLAYER_CFG.pickupMagnet) {
      const pull = normalizeSafe2D(p.x - pk.x, p.y - pk.y);
      const speed = 360 * (1.2 - d / PLAYER_CFG.pickupMagnet);
      pk.vx = pull.x * speed;
      pk.vy = pull.y * speed;
    } else {
      pk.vx *= Math.max(0, 1 - dt * 5);
      pk.vy *= Math.max(0, 1 - dt * 5);
    }
    pk.x = clamp(pk.x + pk.vx * dt, DECK.minX + 18, DECK.maxX - 18);
    pk.y = clamp(pk.y + pk.vy * dt, DECK.minY + 18, DECK.maxY - 18);

    if (d <= 28) {
      if (pk.kind === 'shard') {
        const mult = 1 + Math.min(2.5, Math.floor(world.combo / 3) * 0.3);
        const pts = Math.round(pk.value * mult);
        world.score += pts;
        p.energy = Math.min(p.maxEnergy, p.energy + 10);
        world.coreHp = Math.min(world.coreMaxHp, world.coreHp + 2);
        ctx.emit({ type: 'pickup_shard', x: pk.x, y: pk.y, text: `+${pts}` });
      } else {
        p.hp = Math.min(p.maxHp, p.hp + pk.value);
        world.coreHp = Math.min(world.coreMaxHp, world.coreHp + 10);
        p.mendTimer = PLAYER_CFG.mendDuration;
        ctx.emit({ type: 'pickup_mend', x: pk.x, y: pk.y, amount: pk.value });
      }
      world.pickups.splice(i, 1);
    } else if (pk.life <= 0) {
      world.pickups.splice(i, 1);
    }
  }
}

export function inspectWorld(world: WorldState): WorldInspection {
  const entities: InspectedEntity[] = [
    {
      id: 'player',
      tag: 'player',
      x: world.player.x,
      y: world.player.y,
      radius: PLAYER_CFG.visualRadius,
      hp: Math.round(world.player.hp),
      maxHp: world.player.maxHp,
    },
    {
      id: 'core',
      tag: 'goal',
      x: CORE_POS.x,
      y: CORE_POS.y,
      radius: CORE_POS.radius,
      hp: Math.round(world.coreHp),
      maxHp: world.coreMaxHp,
    },
  ];

  for (const e of world.enemies) {
    entities.push({
      id: `enemy-${e.id}`,
      tag: 'enemy',
      x: e.x,
      y: e.y,
      radius: e.radius,
      hp: Math.round(e.hp),
      maxHp: e.maxHp,
    });
  }
  for (const proj of world.projectiles) {
    entities.push({
      id: `proj-${proj.id}`,
      tag: 'projectile',
      x: proj.x,
      y: proj.y,
      radius: proj.radius,
    });
  }
  for (const h of world.hazards) {
    entities.push({
      id: `haz-${h.id}`,
      tag: 'hazard',
      x: h.x,
      y: h.y,
      radius: h.radius,
    });
  }
  for (const pk of world.pickups) {
    entities.push({
      id: `pk-${pk.id}`,
      tag: 'pickup',
      x: pk.x,
      y: pk.y,
      radius: 12,
    });
  }

  return {
    score: world.score,
    wave: world.wave,
    objective: 'Defend the Sanctuary Core',
    outcome: world.outcome,
    bounds: { minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H, plane: 'xy' },
    hud: {
      score: world.score,
      wave: world.wave,
      hp: Math.round(world.player.hp),
      core: Math.round(world.coreHp),
      energy: Math.round(world.player.energy),
      kills: world.kills,
    },
    entities,
  };
}
