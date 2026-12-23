import { lerpColorHex, type Stage2D } from '@engine/2d';
import type { AetherWorld, EnemyEntity, HeroState } from '../sim/types.ts';

export function getHeroBarrelTip(hero: Pick<HeroState, 'x' | 'y' | 'aimAngle' | 'recoil'>): { x: number; y: number } {
  const reach = 30 - hero.recoil * 4;
  const side = 8;
  return {
    x: hero.x + Math.cos(hero.aimAngle) * reach - Math.sin(hero.aimAngle) * side,
    y: hero.y + Math.sin(hero.aimAngle) * reach + Math.cos(hero.aimAngle) * side,
  };
}

export function drawShadowsTelegraphsAndPickups(stage: Stage2D, world: AetherWorld, time: number): void {
  stage.markLayer();

  // Contact shadows under Sanctuary Core, Hero, Enemies, Pickups
  stage.drawCircle(world.core.x, world.core.y + 8, 34, 0x040710, { mat: 'shadow', alpha: 0.58 });
  stage.drawCircle(world.hero.x, world.hero.y + 9, 25, 0x040710, { mat: 'shadow', alpha: 0.55 });
  for (const e of world.enemies) {
    stage.drawCircle(e.x, e.y + 8, e.radius * 1.05, 0x040710, { mat: 'shadow', alpha: 0.52 });
  }
  for (const pk of world.pickups) {
    stage.drawCircle(pk.x, pk.y + 7, 9, 0x040710, { mat: 'shadow', alpha: 0.45 });
  }

  // Enemy attack telegraphs (clear directional cues & shrinking rings)
  for (const e of world.enemies) {
    if (e.phase !== 'telegraph') continue;
    const progress = 1 - Math.max(0, e.phaseTimer) / Math.max(0.1, e.telegraphMax);
    const pulse = 0.5 + 0.5 * Math.sin(time * 22);
    if (e.kind === 'wisp') {
      const ang = Math.atan2(e.targetY - e.y, e.targetX - e.x);
      const len = 112;
      stage.drawRect(
        e.x + Math.cos(ang) * (len * 0.5),
        e.y + Math.sin(ang) * (len * 0.5),
        len,
        5,
        0xff3366,
        { rotation: ang, mat: 'flat', alpha: 0.25 + progress * 0.45 },
      );
      stage.drawRing(e.x, e.y, e.radius + 14 * (1 - progress * 0.65), 2.6, 0xff4d79, {
        mat: 'flat',
        alpha: 0.55 + 0.35 * pulse,
      });
    } else if (e.kind === 'sentinel') {
      const baseA = Math.atan2(e.targetY - e.y, e.targetX - e.x);
      for (const spread of [-0.14, 0.14]) {
        const a = baseA + spread;
        stage.drawRect(e.x + Math.cos(a) * 86, e.y + Math.sin(a) * 86, 150, 2.4, 0xfbbf24, {
          rotation: a,
          mat: 'flat',
          alpha: 0.22 + progress * 0.5,
        });
      }
    } else if (e.kind === 'warden' && e.attackStyle === 'barrage') {
      stage.drawRing(e.x, e.y, e.radius + 20 * (1 - progress * 0.5), 3.4, 0xe879f9, {
        mat: 'flat',
        alpha: 0.48 + 0.35 * pulse,
      });
    }
  }

  // Mortar / Rift ground danger telegraphs
  for (const hz of world.hazards) {
    const p = Math.min(1, hz.elapsed / Math.max(0.1, hz.duration));
    const col = hz.kind === 'rift' ? 0xd946ef : 0xff6b35;
    stage.drawCircle(hz.x, hz.y, hz.radius, col, { mat: 'flat', alpha: 0.10 + p * 0.14 });
    stage.drawRing(hz.x, hz.y, hz.radius, 2.8, col, { mat: 'flat', alpha: 0.72 });
    stage.drawRing(hz.x, hz.y, Math.max(4, hz.radius * (1 - p)), 2.2, 0xfef08a, { mat: 'flat', alpha: 0.78 });
  }

  // Warm gold Aether Shards & emerald Mend Orbs
  for (const pk of world.pickups) {
    const bob = Math.sin(pk.bobPhase) * 3.5;
    if (pk.kind === 'shard') {
      drawAetherShard(stage, pk.x, pk.y + bob, time + pk.bobPhase);
    } else {
      drawMendOrb(stage, pk.x, pk.y + bob, time + pk.bobPhase);
    }
  }
}

export function drawAetherShard(stage: Stage2D, x: number, y: number, phase: number): void {
  const pulse = 0.7 + 0.3 * Math.sin(phase * 3.5);
  stage.drawCircle(x, y, 13, 0xffd84a, { mat: 'flat', alpha: 0.18 * pulse });
  stage.drawRect(x, y, 13, 13, 0xd97706, { rotation: Math.PI / 4 + phase * 0.5, mat: 'gouache' });
  stage.drawRect(x, y, 9.5, 9.5, 0xffd84a, { rotation: Math.PI / 4 + phase * 0.5, mat: 'gloss', glow: 0.65 });
  stage.drawRect(x - 1, y - 1, 4.5, 4.5, 0xfffbeb, { rotation: Math.PI / 4, mat: 'flat', alpha: 0.92 });
}

export function drawMendOrb(stage: Stage2D, x: number, y: number, phase: number): void {
  const pulse = 0.72 + 0.28 * Math.sin(phase * 3.0);
  stage.drawCircle(x, y, 14, 0x34d399, { mat: 'flat', alpha: 0.22 * pulse });
  stage.drawCircle(x, y, 9.5, 0x059669, { mat: 'gouache' });
  stage.drawCircle(x, y, 7.2, 0x34d399, { mat: 'gloss', glow: 0.68 });
  stage.drawRect(x, y, 8.5, 2.6, 0xecfdf5, { mat: 'flat', alpha: 0.95 });
  stage.drawRect(x, y, 2.6, 8.5, 0xecfdf5, { mat: 'flat', alpha: 0.95 });
  stage.drawRing(x, y, 11.5, 1.5, 0x6ee7b7, { mat: 'flat', alpha: 0.65 * pulse });
}

export function drawSanctuaryCore(
  stage: Stage2D,
  x: number,
  y: number,
  pulsePhase: number,
  hitFlash: number,
  hpRatio: number,
  showHealthRing: boolean,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(pulsePhase);
  const coreCol = hitFlash > 0 ? 0xff99aa : lerpColorHex(0x00e5ff, 0xe0f2fe, pulse * 0.55);

  // Outer stepped octagonal pedestal & brass containment frame (11 lit parts)
  stage.drawCircle(x, y, 42, 0x00d8ff, { mat: 'flat', alpha: 0.12 + 0.08 * pulse });
  stage.drawRect(x, y, 48, 48, 0x111c33, { rotation: Math.PI / 4, mat: 'gouache' });
  stage.drawRect(x, y, 44, 44, 0x1b2c4a, { mat: 'lit' });
  stage.drawRing(x, y, 31, 4.2, 0xd4a138, { mat: 'gloss', alpha: 0.88 });
  stage.drawCircle(x, y, 24, 0x071529, { mat: 'flat' });

  // Rotating inner rune rings & faceted crystal prism
  stage.drawRect(x, y, 28, 28, 0x22d3ee, { rotation: pulsePhase * 0.45, mat: 'flat', alpha: 0.32 });
  stage.drawRect(x, y, 24, 24, 0x38bdf8, { rotation: -pulsePhase * 0.65 + Math.PI / 4, mat: 'gloss', glow: 0.68 });
  stage.drawRect(x, y, 16, 16, coreCol, { rotation: pulsePhase * 0.35, mat: 'gloss', glow: 0.82 });
  stage.drawCircle(x, y, 7.5 + pulse * 1.8, 0xffffff, { mat: 'flat', alpha: 0.92, glow: 0.7 });

  // 4 orbiting resonance crystal satellites
  for (let i = 0; i < 4; i++) {
    const a = pulsePhase * 0.85 + (i * Math.PI) / 2;
    const ox = x + Math.cos(a) * 34;
    const oy = y + Math.sin(a) * 34;
    stage.drawRect(ox, oy, 7, 7, 0x67e8f9, { rotation: a + Math.PI / 4, mat: 'gloss', glow: 0.6 });
  }

  if (showHealthRing) {
    const ringCol = hpRatio > 0.5 ? 0x22d3ee : hpRatio > 0.25 ? 0xfbbf24 : 0xf43f5e;
    stage.drawRing(x, y, 40, 2.4, ringCol, { mat: 'flat', alpha: 0.48 });
  }
}

export function drawHeroVanguard(
  stage: Stage2D,
  hero: Pick<HeroState, 'x' | 'y' | 'aimAngle' | 'stridePhase' | 'slashAnim' | 'slashAngle' | 'recoil' | 'hitFlash' | 'shieldTimer'>,
  tagPlayer: boolean,
): void {
  const eid = tagPlayer ? 'player' : undefined;
  const x = hero.x;
  const y = hero.y;
  const ang = hero.aimAngle;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const stride = Math.sin(hero.stridePhase) * 6;
  const armorMain = hero.hitFlash > 0 ? 0xffffff : 0x162844;
  const trimGold = 0xf5b731;
  const cyanBright = 0x00f5ff;

  // Outer combat stance halo (gives crisp hero silhouette & >= 95px screen scale at 1280x720)
  stage.drawRing(x, y, 34, 2.2, hero.shieldTimer > 0 ? 0x67e8f9 : 0x22d3ee, {
    mat: 'flat',
    alpha: hero.shieldTimer > 0 ? 0.55 : 0.28,
    entityId: eid,
  });

  // Twin flowing split neon-indigo energy cloak tails behind hero
  const cloakX = x - cos * 16;
  const cloakY = y - sin * 16;
  stage.drawRect(cloakX - sin * 7, cloakY + cos * 7, 26, 11, 0x1e1b4b, {
    rotation: ang + 0.18 + stride * 0.02,
    mat: 'gouache',
    entityId: eid,
  });
  stage.drawRect(cloakX + sin * 7, cloakY - cos * 7, 26, 11, 0x312e81, {
    rotation: ang - 0.18 - stride * 0.02,
    mat: 'gouache',
    entityId: eid,
  });
  stage.drawRect(cloakX - cos * 8, cloakY - sin * 8, 12, 16, 0x22d3ee, {
    rotation: ang,
    mat: 'flat',
    alpha: 0.42,
    entityId: eid,
  });

  // Articulated striding armored boots
  stage.drawRect(x + cos * stride - sin * 8, y + sin * stride + cos * 8, 13, 8, 0x0f172a, {
    rotation: ang,
    mat: 'lit',
    entityId: eid,
  });
  stage.drawRect(x - cos * stride + sin * 8, y - sin * stride - cos * 8, 13, 8, 0x0f172a, {
    rotation: ang,
    mat: 'lit',
    entityId: eid,
  });

  // Torso cuirass & dorsal cyan core reactor
  stage.drawRect(x, y, 26, 28, armorMain, { rotation: ang, mat: 'gouache', entityId: eid });
  stage.drawRect(x - cos * 3, y - sin * 3, 11, 14, 0x0ea5e9, { rotation: ang, mat: 'gloss', glow: 0.65, entityId: eid });

  // Twin chamfered gold-rimmed shoulder pauldrons
  const lx = x - sin * 14;
  const ly = y + cos * 14;
  const rx = x + sin * 14;
  const ry = y - cos * 14;
  stage.drawRect(lx, ly, 16, 12, 0x1e3a5f, { rotation: ang + 0.2, mat: 'gouache', entityId: eid });
  stage.drawRect(lx, ly, 12, 4, trimGold, { rotation: ang + 0.2, mat: 'gloss', entityId: eid });
  stage.drawRect(rx, ry, 16, 12, 0x1e3a5f, { rotation: ang - 0.2, mat: 'gouache', entityId: eid });
  stage.drawRect(rx, ry, 12, 4, trimGold, { rotation: ang - 0.2, mat: 'gloss', entityId: eid });

  // Offhand Arcane Energy Blade (swings visibly on slashAnim)
  const bladeSwing = hero.slashAnim > 0 ? -1.1 + (1 - hero.slashAnim / 0.28) * 2.2 : -0.58;
  const bladeA = ang + bladeSwing;
  const bx = x + Math.cos(bladeA) * 22 + sin * 10;
  const by = y + Math.sin(bladeA) * 22 - cos * 10;
  stage.drawRect(bx, by, 28, 5.2, cyanBright, { rotation: bladeA, mat: 'gloss', glow: 0.78, entityId: eid });
  stage.drawRect(bx, by, 24, 2.2, 0xffffff, { rotation: bladeA, mat: 'flat', alpha: 0.9, entityId: eid });

  // Right-hand Aether Lance-Cannon extending to barrel tip
  const kick = hero.recoil * 4;
  const gx = x + cos * (17 - kick) - sin * 8;
  const gy = y + sin * (17 - kick) + cos * 8;
  stage.drawRect(gx, gy, 28, 8, 0x1e293b, { rotation: ang, mat: 'lit', entityId: eid });
  stage.drawRect(gx + cos * 4, gy + sin * 4, 18, 3.6, cyanBright, { rotation: ang, mat: 'gloss', glow: 0.72, entityId: eid });
  stage.drawRect(gx - cos * 5, gy - sin * 5, 9, 9.5, trimGold, { rotation: ang, mat: 'gloss', entityId: eid });

  // Vanguard Helmet, Glowing Cyan Visor & Swept Crest
  stage.drawCircle(x + cos * 2, y + sin * 2, 11.5, 0x243b5e, { mat: 'gloss', entityId: eid });
  stage.drawRect(x + cos * 7, y + sin * 7, 6.5, 13, cyanBright, { rotation: ang, mat: 'flat', glow: 0.85, entityId: eid });
  stage.drawRect(x - cos * 3, y - sin * 3, 14, 4, trimGold, { rotation: ang, mat: 'gloss', entityId: eid });
}

export function drawSwarmWisp(stage: Stage2D, e: EnemyEntity, time: number, showHp: boolean): void {
  const pulse = 0.65 + 0.35 * Math.sin(time * 8 + e.animPhase);
  const body = e.hitFlash > 0 ? 0xffffff : 0xe11d48;
  const cos = Math.cos(e.facing);
  const sin = Math.sin(e.facing);

  // Trailing crimson wisps
  stage.drawRect(e.x - cos * 15, e.y - sin * 15, 16, 7, 0x881337, { rotation: e.facing, mat: 'flat', alpha: 0.68 });
  // Swept obsidian fins & faceted crimson diamond chassis
  stage.drawRect(e.x - sin * 11, e.y + cos * 11, 14, 6, 0x1f1224, { rotation: e.facing + 0.55, mat: 'gouache' });
  stage.drawRect(e.x + sin * 11, e.y - cos * 11, 14, 6, 0x1f1224, { rotation: e.facing - 0.55, mat: 'gouache' });
  stage.drawRect(e.x, e.y, 20, 20, body, { rotation: e.facing + Math.PI / 4, mat: 'gloss', glow: 0.6 });
  stage.drawCircle(e.x + cos * 3, e.y + sin * 3, 6.2 + pulse * 1.4, 0xffe4e6, { mat: 'flat', glow: 0.72 });

  // 3 orbiting razor petals
  for (let i = 0; i < 3; i++) {
    const a = e.animPhase + (i * Math.PI * 2) / 3;
    stage.drawRect(e.x + Math.cos(a) * 18, e.y + Math.sin(a) * 18, 6.5, 3.2, 0xfb7185, { rotation: a, mat: 'gloss' });
  }
  if (showHp) drawMiniHpBar(stage, e.x, e.y - 26, 28, e.hp / e.maxHp, 0xf43f5e);
}

export function drawShieldSentinel(stage: Stage2D, e: EnemyEntity, _time: number, showHp: boolean): void {
  const cos = Math.cos(e.facing);
  const sin = Math.sin(e.facing);
  const hull = e.hitFlash > 0 ? 0xffffff : 0x334155;
  const shieldCol = e.shieldFlash > 0 ? 0xffffff : 0xf5b731;

  // Heavy gunmetal armored construct + shoulder armor + twin lance emitters
  stage.drawRect(e.x - cos * 10, e.y - sin * 10, 12, 22, 0x1e293b, { rotation: e.facing, mat: 'lit' });
  stage.drawRect(e.x, e.y, 28, 30, hull, { rotation: e.facing, mat: 'gouache' });
  stage.drawRect(e.x - sin * 15, e.y + cos * 15, 16, 10, 0x475569, { rotation: e.facing, mat: 'lit' });
  stage.drawRect(e.x + sin * 15, e.y - cos * 15, 16, 10, 0x475569, { rotation: e.facing, mat: 'lit' });
  stage.drawRect(e.x + cos * 8 - sin * 11, e.y + sin * 8 + cos * 11, 16, 4.5, 0xfbbf24, { rotation: e.facing, mat: 'gloss' });
  stage.drawRect(e.x + cos * 8 + sin * 11, e.y + sin * 8 - cos * 11, 16, 4.5, 0xfbbf24, { rotation: e.facing, mat: 'gloss' });
  stage.drawCircle(e.x, e.y, 8.5, 0x0f172a, { mat: 'flat' });
  stage.drawCircle(e.x + cos * 2, e.y + sin * 2, 5, 0xf59e0b, { mat: 'gloss', glow: 0.65 });

  // Wide front curved golden Aegis shield
  const sx = e.x + cos * 19;
  const sy = e.y + sin * 19;
  stage.drawRect(sx, sy, 7.5, 36, shieldCol, { rotation: e.facing, mat: 'gloss', glow: 0.72 });
  stage.drawRect(sx - cos * 3 - sin * 17, sy - sin * 3 + cos * 17, 6.5, 13, 0xfef08a, { rotation: e.facing - 0.45, mat: 'gloss' });
  stage.drawRect(sx - cos * 3 + sin * 17, sy - sin * 3 - cos * 17, 6.5, 13, 0xfef08a, { rotation: e.facing + 0.45, mat: 'gloss' });

  if (showHp) drawMiniHpBar(stage, e.x, e.y - 31, 34, e.hp / e.maxHp, 0xf5b731);
}

export function drawMortarBrute(stage: Stage2D, e: EnemyEntity, _time: number, showHp: boolean): void {
  const cos = Math.cos(e.facing);
  const sin = Math.sin(e.facing);
  const hull = e.hitFlash > 0 ? 0xffffff : 0xb45309;

  // 4 articulated bronze-orange mechanical spider legs
  const legAngles = [0.68, 2.38, -0.68, -2.38];
  for (let i = 0; i < 4; i++) {
    const stride = Math.sin(e.animPhase + i * 1.6) * 0.18;
    const a = e.facing + legAngles[i]! + stride;
    const lx = e.x + Math.cos(a) * 21;
    const ly = e.y + Math.sin(a) * 21;
    const fx = e.x + Math.cos(a) * 30;
    const fy = e.y + Math.sin(a) * 30;
    stage.drawRect(lx, ly, 18, 6.5, 0x7c2d12, { rotation: a, mat: 'gouache' });
    stage.drawCircle(fx, fy, 4.5, 0xf97316, { mat: 'gloss' });
  }

  // Heavy riveted siege carapace & furnace vents
  stage.drawRect(e.x, e.y, 34, 32, 0x431407, { rotation: e.facing, mat: 'gouache' });
  stage.drawRect(e.x, e.y, 28, 26, hull, { rotation: e.facing, mat: 'gouache' });
  stage.drawRect(e.x - cos * 8, e.y - sin * 8, 10, 18, 0xfb923c, { rotation: e.facing, mat: 'gloss', glow: 0.55 });

  // Elevated dorsal plasma mortar barrel
  stage.drawCircle(e.x, e.y, 12.5, 0x292524, { mat: 'lit' });
  stage.drawRect(e.x + cos * 12, e.y + sin * 12, 24, 11, 0x57534e, { rotation: e.facing, mat: 'lit' });
  stage.drawCircle(e.x + cos * 22, e.y + sin * 22, 6.5, 0xffedd5, { mat: 'gloss', glow: 0.75 });
  stage.drawRing(e.x + cos * 22, e.y + sin * 22, 7.5, 2.2, 0xf97316, { mat: 'flat' });

  if (showHp) drawMiniHpBar(stage, e.x, e.y - 35, 38, e.hp / e.maxHp, 0xf97316);
}

export function drawStormWarden(stage: Stage2D, e: EnemyEntity, time: number, showHp: boolean): void {
  const cos = Math.cos(e.facing);
  const sin = Math.sin(e.facing);
  const pulse = 0.65 + 0.35 * Math.sin(time * 4.5);
  const mantle = e.hitFlash > 0 ? 0xffffff : 0x4c1d95;

  // Rotating 6-point golden levitation rune halo
  stage.drawRing(e.x, e.y, 38, 2.6, 0xc084fc, { mat: 'flat', alpha: 0.52 * pulse });
  for (let i = 0; i < 6; i++) {
    const a = time * 1.1 + (i * Math.PI) / 3;
    stage.drawRect(e.x + Math.cos(a) * 38, e.y + Math.sin(a) * 38, 7, 7, 0xf5b731, { rotation: a, mat: 'gloss', glow: 0.55 });
  }

  // Twin articulated violet-magenta energy wings
  for (const side of [-1, 1]) {
    const wa = e.facing + side * (1.28 + Math.sin(time * 5) * 0.14);
    const wx = e.x + Math.cos(wa) * 28;
    const wy = e.y + Math.sin(wa) * 28;
    stage.drawRect(wx, wy, 34, 13, 0x9333ea, { rotation: wa, mat: 'gloss', glow: 0.65 });
    stage.drawRect(wx + Math.cos(wa) * 7, wy + Math.sin(wa) * 7, 22, 5.5, 0xf0abfc, { rotation: wa, mat: 'flat', glow: 0.72 });
  }

  // Regal obsidian-violet archon mantle & golden pauldrons
  stage.drawRect(e.x, e.y, 34, 34, 0x1e1038, { rotation: e.facing + Math.PI / 4, mat: 'gouache' });
  stage.drawRect(e.x, e.y, 28, 28, mantle, { rotation: e.facing, mat: 'gouache' });
  stage.drawRect(e.x - sin * 16, e.y + cos * 16, 14, 10, 0xf5b731, { rotation: e.facing, mat: 'gloss' });
  stage.drawRect(e.x + sin * 16, e.y - cos * 16, 14, 10, 0xf5b731, { rotation: e.facing, mat: 'gloss' });

  // Twin levitating storm staves & magenta-white archon core crystal
  stage.drawRect(e.x + cos * 18 - sin * 14, e.y + sin * 18 + cos * 14, 22, 4.5, 0xe879f9, { rotation: e.facing, mat: 'gloss', glow: 0.75 });
  stage.drawRect(e.x + cos * 18 + sin * 14, e.y + sin * 18 - cos * 14, 22, 4.5, 0xe879f9, { rotation: e.facing, mat: 'gloss', glow: 0.75 });
  stage.drawCircle(e.x, e.y, 12, 0x2e1065, { mat: 'lit' });
  stage.drawRect(e.x, e.y, 14, 14, 0xf0abfc, { rotation: time * 1.4, mat: 'gloss', glow: 0.85 });
  stage.drawCircle(e.x, e.y, 6, 0xffffff, { mat: 'flat', glow: 0.8 });

  if (showHp) drawMiniHpBar(stage, e.x, e.y - 46, 56, e.hp / e.maxHp, 0xc084fc);
}

function drawMiniHpBar(stage: Stage2D, x: number, y: number, w: number, ratio: number, col: number): void {
  const clamped = Math.max(0, Math.min(1, ratio));
  if (clamped >= 0.999) return;
  stage.drawRect(x, y, w + 2, 6, 0x050812, { mat: 'flat', alpha: 0.82 });
  const fillW = Math.max(2, w * clamped);
  stage.drawRect(x - (w - fillW) * 0.5, y, fillW, 3.6, col, { mat: 'flat' });
}

export function drawActorsAndProjectiles(stage: Stage2D, world: AetherWorld, time: number): void {
  stage.markLayer();

  // Sanctuary Core
  drawSanctuaryCore(
    stage,
    world.core.x,
    world.core.y,
    world.core.pulsePhase,
    world.core.hitFlash,
    world.core.hp / world.core.maxHp,
    true,
  );

  // Enemies
  for (const e of world.enemies) {
    if (e.kind === 'wisp') drawSwarmWisp(stage, e, time, true);
    else if (e.kind === 'sentinel') drawShieldSentinel(stage, e, time, true);
    else if (e.kind === 'brute') drawMortarBrute(stage, e, time, true);
    else drawStormWarden(stage, e, time, true);
  }

  // Arcane Vanguard Hero (tagged entityId: 'player' for heroScreenSizePx)
  drawHeroVanguard(stage, world.hero, true);

  // Live 1:1 physics projectiles
  for (const p of world.projectiles) {
    const ang = Math.atan2(p.vy, p.vx);
    if (p.kind === 'bolt') {
      stage.drawRect(p.x - Math.cos(ang) * 7, p.y - Math.sin(ang) * 7, 22, 6.5, 0x00e5ff, {
        rotation: ang,
        mat: 'flat',
        alpha: 0.42,
      });
      stage.drawRect(p.x, p.y, 17, 5, 0x38bdf8, { rotation: ang, mat: 'gloss', glow: 0.78 });
      stage.drawRect(p.x + Math.cos(ang) * 3, p.y + Math.sin(ang) * 3, 10, 2.4, 0xffffff, { rotation: ang, mat: 'flat' });
    } else if (p.kind === 'lance') {
      stage.drawRect(p.x, p.y, 18, 5.5, 0xf59e0b, { rotation: ang, mat: 'gloss', glow: 0.72 });
      stage.drawRect(p.x + Math.cos(ang) * 2, p.y + Math.sin(ang) * 2, 10, 2.4, 0xfef9c3, { rotation: ang, mat: 'flat' });
    } else {
      stage.drawCircle(p.x, p.y, 9.5, 0xa855f7, { mat: 'flat', alpha: 0.4 });
      stage.drawRect(p.x, p.y, 11, 11, 0xe879f9, { rotation: time * 7, mat: 'gloss', glow: 0.78 });
      stage.drawCircle(p.x, p.y, 4, 0xffffff, { mat: 'flat' });
    }
  }

  // Live 1:1 arcing mortar shells synced to active mortar hazards
  for (const hz of world.hazards) {
    if (hz.kind !== 'mortar') continue;
    const t = Math.min(1, hz.elapsed / Math.max(0.1, hz.duration));
    const sx = hz.originX + (hz.x - hz.originX) * t;
    const sy = hz.originY + (hz.y - hz.originY) * t - Math.sin(t * Math.PI) * 74;
    stage.drawCircle(sx, sy, 10, 0xf97316, { mat: 'flat', alpha: 0.35 });
    stage.drawCircle(sx, sy, 6.8, 0xfb923c, { mat: 'gloss', glow: 0.8 });
    stage.drawCircle(sx, sy, 3.2, 0xfffbeb, { mat: 'flat' });
  }
}
