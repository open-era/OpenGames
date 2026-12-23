import { lerpColorHex, type Palette2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import type { BastionWorld, EnemyEntity } from '../sim/types.ts';

/**
 * Layer 4a: Animated painterly pickups (Crystal Shards & Heal Orbs) from baked sprite atlas.
 */
export function drawPickups(
  stage: Stage2D,
  pickupAtlas: Texture2DHandle,
  w: BastionWorld,
  time: number,
): void {
  stage.markLayer();
  const frameIdx = Math.floor(time * 7) % 4;
  const u0 = frameIdx * 0.25;
  const u1 = u0 + 0.25;
  for (let i = 0; i < w.pickups.length; i += 1) {
    const pk = w.pickups[i];
    if (!pk) continue;
    const isHeal = pk.kind === 'heal';
    const bob = Math.sin(time * 4.5 + pk.phase) * 2.8;
    const sz = isHeal ? 34 : 30;
    stage.drawSprite(pickupAtlas, pk.x, pk.y - 2 + bob, sz, sz, {
      u0,
      v0: isHeal ? 0.5 : 0,
      u1,
      v1: isHeal ? 1 : 0.5,
      lit: 0.32,
      glow: 0.28,
      entityId: pk.id,
    });
  }
}

/**
 * Multi-part (9 subparts) articulated Swarm Wisp with orbiting crescent rune-fins.
 */
function drawSwarmWisp(stage: Stage2D, e: EnemyEntity, pal: Palette2D): void {
  const id = e.id;
  const r = e.radius;
  const telegraph = e.aiState === 'telegraph';
  const flash = e.hitFlash > 0;
  const hull = flash ? 0xffffff : 0x231538;
  const core = flash ? 0xffe4e6 : telegraph ? 0xfbbf24 : pal.enemy;
  const rim = telegraph ? 0xfef08a : pal.enemyGlow;
  const hover = Math.sin(e.animPhase) * 2.4;
  const x = e.x;
  const y = e.y + hover;

  // 3 orbiting obsidian-and-magenta crescent rune-fins
  for (let k = 0; k < 3; k += 1) {
    const a = e.animPhase * 0.8 + (k * Math.PI * 2) / 3;
    const fx = x + Math.cos(a) * (r * 0.98);
    const fy = y + Math.sin(a) * (r * 0.98);
    stage.drawPoly(fx, fy, 6.2, 3, a, hull, { chevron: true, mat: 'gouache', entityId: id });
    stage.drawCircle(fx, fy, 2.2, rim, { mat: 'gloss', entityId: id });
  }

  // Main obsidian shell & glowing plasma mantle
  stage.drawPoly(x, y, r * 0.85, 6, e.angle, hull, { mat: 'gouache', entityId: id });
  stage.drawCircle(x, y, r * 0.56, core, { mat: 'gloss', entityId: id });

  // Directional hunter optic
  const ox = x + Math.cos(e.angle) * 4.5;
  const oy = y + Math.sin(e.angle) * 4.5;
  stage.drawCircle(ox, oy, 4.2, 0x0b0f1c, { mat: 'lit', entityId: id });
  stage.drawCircle(ox, oy, 2.2, 0xfff1f2, { mat: 'emissive', glow: telegraph ? 0.9 : 0.45, entityId: id });
}

/**
 * Multi-part (12 subparts) articulated Shielded Sentinel with directional frontal energy barrier.
 */
function drawShieldedSentinel(stage: Stage2D, e: EnemyEntity, pal: Palette2D): void {
  const id = e.id;
  const r = e.radius;
  const telegraph = e.aiState === 'telegraph';
  const flash = e.hitFlash > 0;
  const armorDark = flash ? 0xffffff : 0x1f2438;
  const armorMid = flash ? 0xfef08a : lerpColorHex(pal.enemy, 0x7c2d12, 0.35);
  const trimGold = pal.pickupGold;
  const fx = Math.cos(e.angle);
  const fy = Math.sin(e.angle);
  const px = -fy;
  const py = fx;

  // Heavy articulated pauldrons & twin rear stabilizer fins
  stage.drawCapsule(e.x + px * (r * 0.72), e.y + py * (r * 0.72), 14, 5.2, e.angle + 0.3, armorDark, {
    mat: 'gouache',
    entityId: id,
  });
  stage.drawCapsule(e.x - px * (r * 0.72), e.y - py * (r * 0.72), 14, 5.2, e.angle - 0.3, armorDark, {
    mat: 'gouache',
    entityId: id,
  });
  stage.drawRect(e.x - fx * 8, e.y - fy * 8, 12, 18, 0x334155, {
    rotation: e.angle,
    radius: 4,
    mat: 'lit',
    entityId: id,
  });

  // Armored hexagonal torso & golden crest
  stage.drawPoly(e.x, e.y, r * 0.92, 6, e.angle, armorDark, { mat: 'gouache', entityId: id });
  stage.drawPoly(e.x, e.y, r * 0.62, 6, e.angle, armorMid, { mat: 'gouache', entityId: id });
  stage.drawCircle(e.x - fx * 2, e.y - fy * 2, 4.5, trimGold, { mat: 'gloss', entityId: id });

  // Visor slit
  stage.drawCapsule(e.x + fx * 6.5, e.y + fy * 6.5, 11, 2.8, e.angle + Math.PI * 0.5, 0x090d16, {
    mat: 'lit',
    entityId: id,
  });
  stage.drawCapsule(e.x + fx * 7, e.y + fy * 7, 8, 1.7, e.angle + Math.PI * 0.5, telegraph ? 0xfef08a : pal.enemyGlow, {
    mat: 'emissive',
    glow: telegraph ? 0.85 : 0.45,
    entityId: id,
  });

  // Signature frontal directional Aegis Shield plates (clearly communicates flank/slash counterplay!)
  const shX = e.x + fx * (r * 0.96);
  const shY = e.y + fy * (r * 0.96);
  stage.drawRect(shX, shY, 6.5, r * 1.48, 0x0f172a, {
    rotation: e.angle,
    radius: 3,
    mat: 'gouache',
    entityId: id,
  });
  stage.drawRect(shX + fx * 1.8, shY + fy * 1.8, 4.2, r * 1.38, telegraph ? 0xff4d6d : 0xf59e0b, {
    rotation: e.angle,
    radius: 2,
    mat: 'gloss',
    entityId: id,
  });
  stage.drawCircle(shX + px * (r * 0.52), shY + py * (r * 0.52), 3.2, 0xfef08a, { mat: 'gloss', entityId: id });
  stage.drawCircle(shX - px * (r * 0.52), shY - py * (r * 0.52), 3.2, 0xfef08a, { mat: 'gloss', entityId: id });
}

/**
 * Multi-part (13 subparts) articulated Telegraphing Mortar Brute with twin dorsal siege cannons.
 */
function drawMortarBrute(stage: Stage2D, e: EnemyEntity, pal: Palette2D): void {
  const id = e.id;
  const r = e.radius;
  const telegraph = e.aiState === 'telegraph';
  const flash = e.hitFlash > 0;
  const chassis = flash ? 0xffffff : 0x1b192e;
  const plate = flash ? 0xfecdd3 : 0x9f1239;
  const glowCol = telegraph ? 0xfbbf24 : pal.hazardGlow;
  const recoil = telegraph ? Math.sin(e.animPhase * 4.5) * 2.2 : 0;

  // 4 heavy quadrupedal piston legs
  for (let k = 0; k < 4; k += 1) {
    const a = e.angle + Math.PI * 0.25 + k * Math.PI * 0.5;
    const lx = e.x + Math.cos(a) * (r * 0.94);
    const ly = e.y + Math.sin(a) * (r * 0.94);
    stage.drawCapsule(lx, ly, 13, 5.2, a, 0x334155, { mat: 'gouache', entityId: id });
    stage.drawCircle(lx + Math.cos(a) * 3, ly + Math.sin(a) * 3, 4.2, 0x0f172a, { mat: 'lit', entityId: id });
  }

  // Broad octagonal siege carapace
  stage.drawPoly(e.x, e.y, r * 0.98, 8, Math.PI * 0.125, chassis, { mat: 'gouache', entityId: id });
  stage.drawPoly(e.x, e.y, r * 0.7, 8, Math.PI * 0.125, plate, { mat: 'gouache', entityId: id });

  // Twin dorsal mortar barrels
  const fx = Math.cos(e.angle);
  const fy = Math.sin(e.angle);
  const px = -fy;
  const py = fx;
  for (const side of [-1, 1] as const) {
    const bx = e.x + px * 9.5 * side + fx * (3 - recoil);
    const by = e.y + py * 9.5 * side + fy * (3 - recoil);
    stage.drawRect(bx, by, 17, 7.5, 0x263248, { rotation: e.angle, radius: 2.5, mat: 'lit', entityId: id });
    stage.drawCircle(bx + fx * 6.5, by + fy * 6.5, 3.8, glowCol, {
      mat: telegraph ? 'emissive' : 'gloss',
      glow: telegraph ? 0.95 : 0.3,
      entityId: id,
    });
  }

  // Central furnace core
  stage.drawCircle(e.x, e.y, 7.2, 0x090d16, { mat: 'lit', entityId: id });
  stage.drawCircle(e.x, e.y, 4.8, glowCol, {
    mat: 'emissive',
    glow: telegraph ? 0.9 : 0.4,
    entityId: id,
  });
}

/**
 * Multi-part (16 subparts) towering Storm Warden Mini-Boss with 3 orbiting storm-coil pylons.
 */
function drawStormWarden(stage: Stage2D, e: EnemyEntity, pal: Palette2D, time: number): void {
  const id = e.id;
  const r = e.radius;
  const telegraph = e.aiState === 'telegraph';
  const flash = e.hitFlash > 0;
  const obsidian = flash ? 0xffffff : 0x16112b;
  const royal = flash ? 0xf5d0fe : 0x7e22ce;
  const arcGold = pal.pickupGold;
  const stormCyan = telegraph ? 0xff4d6d : 0x38bdf8;

  // 3 orbiting storm-coil pylons linked by arcane brackets
  for (let k = 0; k < 3; k += 1) {
    const a = time * 1.45 + (k * Math.PI * 2) / 3;
    const ox = e.x + Math.cos(a) * (r + 13);
    const oy = e.y + Math.sin(a) * (r + 13);
    stage.drawCapsule((e.x + ox) * 0.5, (e.y + oy) * 0.5, r * 0.9, 2.6, a, 0x3b2f63, {
      mat: 'lit',
      entityId: id,
    });
    stage.drawPoly(ox, oy, 8.5, 6, a, obsidian, { mat: 'gouache', entityId: id });
    stage.drawCircle(ox, oy, 4.2, stormCyan, {
      mat: 'emissive',
      glow: telegraph ? 0.9 : 0.55,
      entityId: id,
    });
  }

  // Twin gilded storm-lance shoulder arms
  const fx = Math.cos(e.angle);
  const fy = Math.sin(e.angle);
  const px = -fy;
  const py = fx;
  for (const side of [-1, 1] as const) {
    const ax = e.x + px * (r * 0.85) * side + fx * 6;
    const ay = e.y + py * (r * 0.85) * side + fy * 6;
    stage.drawCapsule(ax, ay, 24, 6.2, e.angle + side * 0.16, obsidian, { mat: 'gouache', entityId: id });
    stage.drawPoly(ax + fx * 12, ay + fy * 12, 6.5, 3, e.angle, arcGold, {
      chevron: true,
      mat: 'gloss',
      entityId: id,
    });
  }

  // Towering octagonal arcane throne-chassis & crown
  stage.drawPoly(e.x, e.y, r * 0.98, 8, Math.PI * 0.125, obsidian, { mat: 'gouache', entityId: id });
  stage.drawPoly(e.x, e.y, r * 0.74, 8, Math.PI * 0.125 + time * 0.2, royal, { mat: 'gouache', entityId: id });
  stage.drawRing(e.x, e.y, r * 0.56, 3.2, arcGold, { mat: 'gloss', entityId: id });

  // Radiant unstable storm core
  stage.drawCircle(e.x, e.y, r * 0.36, 0x0b0f1e, { mat: 'lit', entityId: id });
  stage.drawCircle(e.x, e.y, r * 0.25, stormCyan, {
    mat: 'emissive',
    glow: telegraph ? 0.98 : 0.65,
    entityId: id,
  });

  // Boss HP bar cleanly above the Warden
  stage.text.drawBar(e.x, e.y - r - 20, 82, 8, e.hp / Math.max(1, e.maxHp), 0xc084fc, {
    world: true,
    centered: true,
    bgColor: 'rgba(10, 8, 26, 0.88)',
    borderColor: 'rgba(250, 204, 21, 0.7)',
  });
}

/**
 * Multi-part (14 subparts) 3/4 top-down Arcane Vanguard Hero (~36x42 world units -> ~68x79 px at 1280x720).
 */
export function drawVanguardHero(stage: Stage2D, w: BastionWorld, pal: Palette2D, time: number): void {
  const p = w.player;
  const fx = Math.cos(p.aimAngle);
  const fy = Math.sin(p.aimAngle);
  const px = -fy;
  const py = fx;
  const moveMag = Math.min(1, Math.hypot(p.vx, p.vy) / 260);
  const swing = Math.sin(p.stridePhase) * moveMag;
  const bob = Math.abs(Math.cos(p.stridePhase)) * moveMag * -2.0;
  const hx = p.x;
  const hy = p.y + bob;

  const armorPrimary = pal.player;
  const armorDeep = lerpColorHex(pal.player, 0x10203a, 0.58);
  const cloakSlate = 0x162138;
  const trimGold = pal.pickupGold;
  const alpha = p.invulnTimer > 0 && p.dashTimer <= 0 && Math.floor(time * 18) % 2 === 1 ? 0.65 : 1;

  // 1. Twin arcane mantle thrusters
  const packX = hx - fx * 6;
  const packY = hy - 1 - fy * 3.5;
  stage.drawRect(packX - 7, packY, 7.5, 16, cloakSlate, { radius: 3, mat: 'lit', alpha, entityId: 'player' });
  stage.drawRect(packX + 7, packY, 7.5, 16, cloakSlate, { radius: 3, mat: 'lit', alpha, entityId: 'player' });
  if (p.dashTimer > 0 || moveMag > 0.28) {
    const glow = p.dashTimer > 0 ? 0.95 : 0.35;
    stage.drawCircle(packX - 7, packY + 9, p.dashTimer > 0 ? 4.4 : 2.6, pal.playerGlow, {
      mat: 'emissive',
      glow,
      alpha,
      entityId: 'player',
    });
    stage.drawCircle(packX + 7, packY + 9, p.dashTimer > 0 ? 4.4 : 2.6, pal.playerGlow, {
      mat: 'emissive',
      glow,
      alpha,
      entityId: 'player',
    });
  }

  // 2. Striding armored greaves
  stage.drawCapsule(hx - 7.5, hy + 15.5 + swing * 4.4, 11.5, 4.4, Math.PI * 0.5, armorDeep, {
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });
  stage.drawCapsule(hx + 7.5, hy + 15.5 - swing * 4.4, 11.5, 4.4, Math.PI * 0.5, armorDeep, {
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });

  // 3. Sculpted torso cuirass & golden rune reactor core
  stage.drawRect(hx, hy + 2.5, 22, 19.5, armorDeep, { radius: 7, mat: 'gouache', alpha, entityId: 'player' });
  stage.drawRect(hx + fx * 1.5, hy + 1.5, 15, 11.5, armorPrimary, {
    radius: 4.5,
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });
  stage.drawCircle(hx + fx * 2.4, hy + 1.8, 3.8, p.overdrive >= p.overdriveMax ? 0xfef08a : trimGold, {
    mat: 'gloss',
    alpha,
    entityId: 'player',
  });

  // 4. Articulated pauldrons & arcane weapon gauntlets (right focus lance, left energy blade emitter)
  const rightArmX = hx + px * 11.5 + fx * 8;
  const rightArmY = hy + py * 11.5 + fy * 8;
  stage.drawCapsule(rightArmX, rightArmY, 16, 4.4, p.aimAngle, armorPrimary, {
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });
  stage.drawCircle(rightArmX + fx * 8, rightArmY + fy * 8, 3.4, pal.playerGlow, {
    mat: 'emissive',
    glow: 0.65,
    alpha,
    entityId: 'player',
  });

  const leftArmX = hx - px * 12.5 - swing * 2.8;
  const leftArmY = hy - py * 12.5 + 2;
  stage.drawCapsule(leftArmX, leftArmY, 13, 4.4, p.aimAngle - 0.35, armorPrimary, {
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });
  stage.drawPoly(leftArmX + fx * 8, leftArmY + fy * 8, 5.2, 3, p.aimAngle, trimGold, {
    chevron: true,
    mat: 'gloss',
    alpha,
    entityId: 'player',
  });

  // 5. Sentinel helm, twin golden crest fins & glossy cyan panoramic visor
  const headX = hx + fx * 1.4;
  const headY = hy - 11.2 + fy * 1.1;
  stage.drawPoly(headX - 8.8, headY - 6.8, 5.6, 3, -Math.PI * 0.68, trimGold, {
    chevron: false,
    mat: 'lit',
    alpha,
    entityId: 'player',
  });
  stage.drawPoly(headX + 8.8, headY - 6.8, 5.6, 3, -Math.PI * 0.32, trimGold, {
    chevron: false,
    mat: 'lit',
    alpha,
    entityId: 'player',
  });
  stage.drawCircle(headX, headY, 10.8, armorPrimary, { mat: 'gouache', alpha, entityId: 'player' });

  const visorX = headX + fx * 3.4;
  const visorY = headY + 0.8 + fy * 2.4;
  stage.drawCapsule(visorX, visorY, 13.5, 3.6, fx * 0.14, 0x0b1324, {
    mat: 'lit',
    alpha,
    entityId: 'player',
  });
  stage.drawCapsule(visorX, visorY - 0.3, 11.2, 2.5, fx * 0.14, pal.playerGlow, {
    mat: 'gloss',
    alpha,
    entityId: 'player',
  });
}

/** Layer 4b: All articulated actors (enemies + boss + Arcane Vanguard hero). */
export function drawActorsLayer(stage: Stage2D, w: BastionWorld, pal: Palette2D, time: number): void {
  stage.markLayer();
  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e) continue;
    if (e.kind === 'wisp') drawSwarmWisp(stage, e, pal);
    else if (e.kind === 'sentinel') drawShieldedSentinel(stage, e, pal);
    else if (e.kind === 'brute') drawMortarBrute(stage, e, pal);
    else drawStormWarden(stage, e, pal, time);

    if (w.galleryFocus === null && e.kind !== 'warden' && e.hp < e.maxHp) {
      stage.text.drawBar(e.x, e.y - e.radius - 11, 34, 4.5, e.hp / Math.max(1, e.maxHp), 0xff2a85, {
        world: true,
        centered: true,
        bgColor: 'rgba(6, 10, 22, 0.78)',
      });
    }
  }

  if (w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'hero') {
    drawVanguardHero(stage, w, pal, time);
  }
}
