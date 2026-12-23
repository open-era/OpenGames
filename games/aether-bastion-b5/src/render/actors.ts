import type { Stage2D } from '@engine/2d';
import { CORE_POS } from '../content/catalog';
import type { EnemyState, HazardState, PickupState, PlayerState, PortalState, ProjectileState } from '../sim/types';

export function drawSanctuaryCore(
  stage: Stage2D,
  x: number,
  y: number,
  time: number,
  hpRatio: number,
  hitFlash: number,
  scale = 1,
): void {
  const s = scale;
  const bob = Math.sin(time * 2.8) * 3.5 * s;
  const coreCol = hitFlash > 0 ? 0xff4d7d : hpRatio < 0.4 ? 0xfb923c : 0x22d3ee;
  const innerCol = hitFlash > 0 ? 0xffd1dc : 0xe0f2fe;

  // Ground contact shadow + octagonal bronze-slate plinth
  stage.drawCircle(x, y + 6 * s, 34 * s, 0x030612, { mat: 'shadow', alpha: 0.65 });
  stage.drawRect(x, y, 52 * s, 52 * s, 0x1e2e4d, { radius: 12 * s, mat: 'lit' });
  stage.drawRect(x, y, 48 * s, 48 * s, 0x2a4069, { radius: 10 * s, rotation: Math.PI * 0.25, mat: 'gouache' });
  stage.drawRing(x, y, 30 * s, 3.5 * s, 0xd4a13e, { mat: 'gloss', alpha: 0.85 });

  // Outer rotating containment ring + cardinal runes
  stage.drawRing(x, y + bob * 0.3, 24 * s, 2.5 * s, coreCol, { mat: 'gloss', alpha: 0.78, glow: 0.65 });
  for (let i = 0; i < 4; i++) {
    const a = time * 1.15 + (i * Math.PI) * 0.5;
    const rx = x + Math.cos(a) * 28 * s;
    const ry = y + Math.sin(a) * 28 * s;
    stage.drawRect(rx, ry, 7 * s, 7 * s, i % 2 === 0 ? 0xfbbf24 : coreCol, {
      rotation: a + Math.PI * 0.25,
      radius: 1.5 * s,
      mat: 'gloss',
      glow: 0.55,
    });
  }

  // Faceted levitating crystal octahedron
  stage.drawRect(x, y + bob, 26 * s, 26 * s, 0x0284c7, {
    rotation: Math.PI * 0.25,
    radius: 4 * s,
    mat: 'gloss',
    glow: 0.6,
  });
  stage.drawRect(x, y + bob - 2 * s, 18 * s, 22 * s, coreCol, {
    rotation: Math.PI * 0.25,
    radius: 3 * s,
    mat: 'gloss',
    glow: 0.85,
  });
  stage.drawRect(x - 2 * s, y + bob - 4 * s, 9 * s, 12 * s, innerCol, {
    rotation: Math.PI * 0.25,
    radius: 2 * s,
    mat: 'gloss',
    glow: 0.95,
  });
}

export function drawArcaneVanguard(
  stage: Stage2D,
  p: Pick<PlayerState, 'x' | 'y' | 'aimAngle' | 'walkPhase' | 'hitFlash' | 'slashVisTimer' | 'slashAngle' | 'shieldTimer'>,
  time: number,
  scale = 1,
  markHero = true,
): void {
  const s = scale;
  const eid = markHero ? 'player' : undefined;
  const cos = Math.cos(p.aimAngle);
  const sin = Math.sin(p.aimAngle);
  const rx = -sin;
  const ry = cos;
  const stride = Math.sin(p.walkPhase) * 4.5 * s;
  const hit = p.hitFlash > 0;
  const armorMain = hit ? 0xff7aa8 : 0x1e3a6d;
  const armorLight = hit ? 0xffc2d6 : 0x38bdf8;
  const goldTrim = 0xfbbf24;

  // Ground contact shadow + subtle cyan stance ring (also anchors >=90px hero framing cleanly)
  stage.drawCircle(p.x, p.y + 8 * s, 32 * s, 0x030612, { mat: 'shadow', alpha: 0.62, entityId: eid });
  stage.drawRing(p.x, p.y + 2 * s, 35 * s, 2.2 * s, p.shieldTimer > 0 ? 0x67e8f9 : 0x22d3ee, {
    mat: 'gloss',
    alpha: p.shieldTimer > 0 ? 0.82 : 0.34,
    glow: 0.55,
    entityId: eid,
  });

  // Flowing twin-tail Arcane Cloak behind hero
  const cloakWave = Math.sin(time * 6 + p.walkPhase) * 4 * s;
  stage.drawRect(
    p.x - cos * 15 * s + rx * (8 * s + cloakWave * 0.4),
    p.y - sin * 15 * s + ry * (8 * s + cloakWave * 0.4),
    26 * s,
    14 * s,
    0x172554,
    { rotation: p.aimAngle + 0.18, radius: 5 * s, mat: 'gouache', entityId: eid },
  );
  stage.drawRect(
    p.x - cos * 16 * s - rx * (8 * s - cloakWave * 0.4),
    p.y - sin * 16 * s - ry * (8 * s - cloakWave * 0.4),
    26 * s,
    14 * s,
    0x1e3a8a,
    { rotation: p.aimAngle - 0.18, radius: 5 * s, mat: 'gouache', entityId: eid },
  );

  // Articulated armored greaves / boots
  stage.drawRect(p.x + rx * 9 * s + cos * stride, p.y + ry * 9 * s + sin * stride, 13 * s, 10 * s, 0x0f172a, {
    rotation: p.aimAngle,
    radius: 4 * s,
    mat: 'lit',
    entityId: eid,
  });
  stage.drawRect(p.x - rx * 9 * s - cos * stride, p.y - ry * 9 * s - sin * stride, 13 * s, 10 * s, 0x0f172a, {
    rotation: p.aimAngle,
    radius: 4 * s,
    mat: 'lit',
    entityId: eid,
  });

  // Sculpted armored torso & glowing chest core
  stage.drawRect(p.x, p.y, 32 * s, 30 * s, armorMain, {
    rotation: p.aimAngle,
    radius: 9 * s,
    mat: 'gouache',
    entityId: eid,
  });
  stage.drawRect(p.x + cos * 3 * s, p.y + sin * 3 * s, 14 * s, 16 * s, 0x0f2547, {
    rotation: p.aimAngle,
    radius: 4 * s,
    mat: 'lit',
    entityId: eid,
  });

  // Dual beveled shoulder pauldrons with gold trim
  for (const side of [-1, 1]) {
    const px = p.x + rx * 17 * side * s - cos * 2 * s;
    const py = p.y + ry * 17 * side * s - sin * 2 * s;
    stage.drawRect(px, py, 16 * s, 14 * s, 0x264b8a, {
      rotation: p.aimAngle + side * 0.25,
      radius: 5 * s,
      mat: 'gouache',
      entityId: eid,
    });
    stage.drawRect(px + cos * 2 * s, py + sin * 2 * s, 11 * s, 4 * s, goldTrim, {
      rotation: p.aimAngle + side * 0.25,
      radius: 2 * s,
      mat: 'gloss',
      entityId: eid,
    });
  }

  // Right-hand Arcane Bolt Caster / Staff
  const staffX = p.x + rx * 16 * s + cos * 16 * s;
  const staffY = p.y + ry * 16 * s + sin * 16 * s;
  stage.drawRect(staffX, staffY, 28 * s, 6.5 * s, 0x334155, {
    rotation: p.aimAngle,
    radius: 2.5 * s,
    mat: 'lit',
    entityId: eid,
  });
  stage.drawRect(staffX + cos * 12 * s, staffY + sin * 12 * s, 11 * s, 9 * s, armorLight, {
    rotation: p.aimAngle + Math.PI * 0.25,
    radius: 2.5 * s,
    mat: 'gloss',
    glow: 0.85,
    entityId: eid,
  });

  // Left-hand Aether Rune Blade (swings when slashing!)
  const bladeSwing = p.slashVisTimer > 0 ? (0.5 - p.slashVisTimer / 0.22) * 2.4 : -0.55;
  const bladeAng = p.aimAngle + bladeSwing;
  const bx = p.x - rx * 17 * s + Math.cos(bladeAng) * 14 * s;
  const by = p.y - ry * 17 * s + Math.sin(bladeAng) * 14 * s;
  stage.drawRect(bx, by, 26 * s, 6 * s, 0x67e8f9, {
    rotation: bladeAng,
    radius: 3 * s,
    mat: 'gloss',
    glow: 0.72,
    entityId: eid,
  });
  stage.drawRect(bx - Math.cos(bladeAng) * 10 * s, by - Math.sin(bladeAng) * 10 * s, 6 * s, 12 * s, goldTrim, {
    rotation: bladeAng,
    radius: 2 * s,
    mat: 'gloss',
    entityId: eid,
  });

  // Hooded Arcane Helm + Luminous Cyan Visor + Floating Halo Crest
  stage.drawCircle(p.x, p.y - 2 * s, 13.5 * s, 0x16294f, { mat: 'gouache', entityId: eid });
  stage.drawRect(p.x + cos * 6 * s, p.y - 2 * s + sin * 6 * s, 9 * s, 13 * s, 0x67e8f9, {
    rotation: p.aimAngle,
    radius: 3.5 * s,
    mat: 'gloss',
    glow: 0.9,
    entityId: eid,
  });
  stage.drawRect(p.x - cos * 5 * s, p.y - 2 * s - sin * 5 * s, 7 * s, 16 * s, goldTrim, {
    rotation: p.aimAngle,
    radius: 2.5 * s,
    mat: 'gloss',
    entityId: eid,
  });
}

export function drawEnemy(
  stage: Stage2D,
  e: Pick<EnemyState, 'kind' | 'x' | 'y' | 'facing' | 'hp' | 'maxHp' | 'radius' | 'hitFlash' | 'telegraphTimer' | 'telegraphDuration' | 'animPhase'>,
  time: number,
  showHealthBar = true,
  scale = 1,
): void {
  const s = scale;
  const hit = e.hitFlash > 0;
  const teleFrac = e.telegraphTimer > 0 && e.telegraphDuration > 0 ? 1 - e.telegraphTimer / e.telegraphDuration : 0;
  const cos = Math.cos(e.facing);
  const sin = Math.sin(e.facing);
  const rx = -sin;
  const ry = cos;

  // Telegraph ground charge ring before lunge/slam
  if (teleFrac > 0) {
    const r = (e.radius + 14 - teleFrac * 8) * s;
    stage.drawRing(e.x, e.y, r, 3 * s, e.kind === 'warden' ? 0xe879f9 : 0xff4d7d, {
      mat: 'gloss',
      alpha: 0.45 + teleFrac * 0.45,
      glow: 0.85,
    });
  }

  // Contact shadow
  stage.drawCircle(e.x, e.y + 7 * s, (e.radius + 5) * s, 0x030612, { mat: 'shadow', alpha: 0.58 });

  if (e.kind === 'wisp') {
    const flap = Math.sin(e.animPhase + time * 4) * 0.35;
    // Swept crimson wing-blades & fiery tail
    stage.drawRect(e.x - cos * 14 * s, e.y - sin * 14 * s, 18 * s, 8 * s, 0x9f1239, {
      rotation: e.facing,
      radius: 4 * s,
      mat: 'gouache',
    });
    for (const side of [-1, 1]) {
      stage.drawRect(
        e.x + rx * 13 * side * s - cos * 4 * s,
        e.y + ry * 13 * side * s - sin * 4 * s,
        20 * s,
        7 * s,
        hit ? 0xffffff : 0xff3b6b,
        { rotation: e.facing + side * (0.65 + flap), radius: 3 * s, mat: 'gloss', glow: 0.55 },
      );
    }
    stage.drawRect(e.x, e.y, 20 * s, 18 * s, hit ? 0xffcbd8 : 0x3b0d24, {
      rotation: e.facing + Math.PI * 0.25,
      radius: 5 * s,
      mat: 'lit',
    });
    stage.drawCircle(e.x + cos * 4 * s, e.y + sin * 4 * s, 7 * s, hit ? 0xffffff : 0xff6b97, {
      mat: 'gloss',
      glow: 0.85,
    });
    stage.drawCircle(e.x + cos * 6 * s, e.y + sin * 6 * s, 3.2 * s, 0xffffff, { mat: 'gloss', glow: 0.95 });
  } else if (e.kind === 'sentinel') {
    const step = Math.sin(e.animPhase) * 3.5 * s;
    // Heavy boots & gunmetal torso
    stage.drawRect(e.x + rx * 9 * s + cos * step, e.y + ry * 9 * s + sin * step, 12 * s, 9 * s, 0x1e293b, {
      rotation: e.facing,
      radius: 3 * s,
      mat: 'lit',
    });
    stage.drawRect(e.x - rx * 9 * s - cos * step, e.y - ry * 9 * s - sin * step, 12 * s, 9 * s, 0x1e293b, {
      rotation: e.facing,
      radius: 3 * s,
      mat: 'lit',
    });
    stage.drawRect(e.x, e.y, 28 * s, 28 * s, hit ? 0xfef08a : 0x334155, {
      rotation: e.facing,
      radius: 7 * s,
      mat: 'gouache',
    });
    // Dual gunmetal pauldrons
    for (const side of [-1, 1]) {
      stage.drawRect(e.x + rx * 16 * side * s, e.y + ry * 16 * side * s, 13 * s, 11 * s, 0x475569, {
        rotation: e.facing,
        radius: 4 * s,
        mat: 'lit',
      });
    }
    // Shock lance on right flank
    stage.drawRect(e.x + rx * 14 * s + cos * 15 * s, e.y + ry * 14 * s + sin * 15 * s, 26 * s, 5 * s, 0xfbbf24, {
      rotation: e.facing,
      radius: 2 * s,
      mat: 'gloss',
      glow: 0.65,
    });
    // Iconic curved Golden Front Shield
    stage.drawRect(e.x + cos * 18 * s, e.y + sin * 18 * s, 10 * s, 34 * s, 0xfbbf24, {
      rotation: e.facing,
      radius: 4 * s,
      mat: 'gloss',
      glow: 0.65,
    });
    stage.drawRect(e.x + cos * 19.5 * s, e.y + sin * 19.5 * s, 5 * s, 24 * s, 0xfef3c7, {
      rotation: e.facing,
      radius: 2 * s,
      mat: 'gloss',
      glow: 0.8,
    });
    // Helmet & crimson visor
    stage.drawCircle(e.x - cos * 2 * s, e.y - sin * 2 * s, 10 * s, 0x1e293b, { mat: 'gouache' });
    stage.drawRect(e.x + cos * 4 * s, e.y + sin * 4 * s, 5 * s, 10 * s, 0xf97316, {
      rotation: e.facing,
      radius: 2 * s,
      mat: 'gloss',
      glow: 0.8,
    });
  } else if (e.kind === 'mortar') {
    // 4 articulated bronze-orange walker legs
    for (let i = 0; i < 4; i++) {
      const a = e.facing + Math.PI * 0.25 + (i * Math.PI) * 0.5;
      const lift = Math.sin(e.animPhase + i * 1.6) * 2.5 * s;
      const lx = e.x + Math.cos(a) * (20 * s + lift);
      const ly = e.y + Math.sin(a) * (20 * s + lift);
      stage.drawRect(lx, ly, 16 * s, 7.5 * s, 0x7c2d12, { rotation: a, radius: 3 * s, mat: 'lit' });
      stage.drawCircle(e.x + Math.cos(a) * 26 * s, e.y + Math.sin(a) * 26 * s, 4 * s, 0xf97316, { mat: 'gloss' });
    }
    // Armored bronze artillery chassis
    stage.drawRect(e.x, e.y, 34 * s, 32 * s, hit ? 0xffedd5 : 0x9a3412, {
      rotation: e.facing,
      radius: 10 * s,
      mat: 'gouache',
    });
    stage.drawRect(e.x, e.y, 26 * s, 24 * s, hit ? 0xffffff : 0xea580c, {
      rotation: e.facing + Math.PI * 0.25,
      radius: 6 * s,
      mat: 'lit',
    });
    // Elevated plasma mortar bore
    stage.drawCircle(e.x + cos * 4 * s, e.y + sin * 4 * s, 11.5 * s, 0x1c1917, { mat: 'lit' });
    stage.drawCircle(e.x + cos * 5 * s, e.y + sin * 5 * s, 7 * s, teleFrac > 0 ? 0xfef08a : 0xfb923c, {
      mat: 'gloss',
      glow: 0.9,
    });
  } else {
    // Storm Warden Mini-Boss (Violet + Gold + Twin Orbiting Pylons)
    const cloakPulse = Math.sin(time * 4.2) * 3 * s;
    stage.drawRing(e.x, e.y, 40 * s, 2.5 * s, 0xc084fc, { mat: 'gloss', alpha: 0.55, glow: 0.65 });
    for (const side of [-1, 1]) {
      const a = time * 2.1 + (side === 1 ? 0 : Math.PI);
      const ox = e.x + Math.cos(a) * 36 * s;
      const oy = e.y + Math.sin(a) * 36 * s;
      stage.drawRect(ox, oy, 10 * s, 10 * s, 0xe879f9, {
        rotation: a + Math.PI * 0.25,
        radius: 2 * s,
        mat: 'gloss',
        glow: 0.85,
      });
    }
    // Tattered royal void cloak
    stage.drawRect(e.x - cos * 14 * s, e.y - sin * 14 * s, 34 * s, 44 * s + cloakPulse, 0x3b0764, {
      rotation: e.facing,
      radius: 12 * s,
      mat: 'gouache',
    });
    // Broad crystalline torso + pauldrons
    stage.drawRect(e.x, e.y, 42 * s, 40 * s, hit ? 0xf5d0fe : 0x581c87, {
      rotation: e.facing,
      radius: 11 * s,
      mat: 'gouache',
    });
    for (const side of [-1, 1]) {
      stage.drawRect(e.x + rx * 23 * side * s, e.y + ry * 23 * side * s, 18 * s, 16 * s, 0x7e22ce, {
        rotation: e.facing + side * 0.3,
        radius: 5 * s,
        mat: 'gloss',
      });
      stage.drawRect(e.x + rx * 24 * side * s, e.y + ry * 24 * side * s, 12 * s, 4 * s, 0xfbbf24, {
        rotation: e.facing + side * 0.3,
        radius: 2 * s,
        mat: 'gloss',
      });
    }
    // Horned Crown Helm + Radiant Violet Core
    stage.drawCircle(e.x, e.y, 16 * s, 0x2e1065, { mat: 'lit' });
    stage.drawRect(e.x + cos * 7 * s, e.y + sin * 7 * s, 10 * s, 16 * s, 0xf0abfc, {
      rotation: e.facing,
      radius: 4 * s,
      mat: 'gloss',
      glow: 0.95,
    });
    stage.drawRect(e.x + rx * 16 * s + cos * 18 * s, e.y + ry * 16 * s + sin * 18 * s, 34 * s, 7 * s, 0xc084fc, {
      rotation: e.facing,
      radius: 3 * s,
      mat: 'gloss',
      glow: 0.85,
    });
  }

  // Crisp combat health bar (ONLY in active gameplay when damaged, NEVER in gallery)
  if (showHealthBar && e.hp < e.maxHp && e.kind !== 'warden') {
    const bw = Math.max(30, e.radius * 2.0);
    const by = e.y - e.radius - 13;
    const ratio = Math.max(0, e.hp / e.maxHp);
    stage.drawRect(e.x, by, bw + 2, 6, 0x050814, { radius: 2, mat: 'flat', alpha: 0.85 });
    stage.drawRect(e.x - bw * 0.5 * (1 - ratio), by, bw * ratio, 4, 0xff4d7d, { radius: 1.5, mat: 'gloss' });
  }
}

export function drawPickup(stage: Stage2D, pk: Pick<PickupState, 'kind' | 'x' | 'y'>, time: number, scale = 1): void {
  const s = scale;
  const bob = Math.sin(time * 5.2 + pk.x * 0.05) * 3.2 * s;
  stage.drawCircle(pk.x, pk.y + 8 * s, 12 * s, 0x030612, { mat: 'shadow', alpha: 0.5 });

  if (pk.kind === 'shard') {
    // Warm gold/amber Aether Shard (#ffd84a) — crisp faceted crystal with high contrast against cyan conduits
    stage.drawRing(pk.x, pk.y + bob, 13 * s, 1.8 * s, 0xf59e0b, { mat: 'gloss', alpha: 0.45, glow: 0.5 });
    stage.drawRect(pk.x, pk.y + bob, 13 * s, 17 * s, 0xb45309, {
      rotation: Math.PI * 0.25,
      radius: 2.5 * s,
      mat: 'lit',
    });
    stage.drawRect(pk.x, pk.y + bob - 1 * s, 9.5 * s, 13 * s, 0xffd84a, {
      rotation: Math.PI * 0.25,
      radius: 2 * s,
      mat: 'gloss',
      glow: 0.85,
    });
    stage.drawRect(pk.x - 1.2 * s, pk.y + bob - 2.2 * s, 4 * s, 6 * s, 0xfffbeb, {
      rotation: Math.PI * 0.25,
      radius: 1 * s,
      mat: 'gloss',
      glow: 0.95,
    });
  } else {
    // Emerald Mend Orb (#34d399) — crisp restorative cross emblem
    stage.drawRing(pk.x, pk.y + bob, 13 * s, 1.8 * s, 0x10b981, { mat: 'gloss', alpha: 0.45, glow: 0.5 });
    stage.drawCircle(pk.x, pk.y + bob, 10 * s, 0x047857, { mat: 'gouache' });
    stage.drawCircle(pk.x, pk.y + bob - 0.8 * s, 7.6 * s, 0x34d399, { mat: 'gloss', glow: 0.72 });
    stage.drawRect(pk.x, pk.y + bob - 0.8 * s, 9 * s, 3 * s, 0xffffff, { radius: 1 * s, mat: 'gloss', glow: 0.9 });
    stage.drawRect(pk.x, pk.y + bob - 0.8 * s, 3 * s, 9 * s, 0xffffff, { radius: 1 * s, mat: 'gloss', glow: 0.9 });
  }
}

export function drawProjectile(stage: Stage2D, proj: ProjectileState): void {
  // Live 1:1 Arcane Bolt synced directly to physics
  stage.drawRect(proj.x - Math.cos(proj.angle) * 6, proj.y - Math.sin(proj.angle) * 6, 22, 6, 0x0284c7, {
    rotation: proj.angle,
    radius: 3,
    mat: 'gloss',
    alpha: 0.72,
    glow: 0.65,
  });
  stage.drawRect(proj.x, proj.y, 16, 5.5, 0x38bdf8, {
    rotation: proj.angle,
    radius: 2.5,
    mat: 'gloss',
    glow: 0.85,
  });
  stage.drawRect(proj.x + Math.cos(proj.angle) * 4, proj.y + Math.sin(proj.angle) * 4, 8, 3.2, 0xffffff, {
    rotation: proj.angle,
    radius: 1.5,
    mat: 'gloss',
    glow: 0.98,
  });
}

export function drawGroundIndicators(
  stage: Stage2D,
  hazards: readonly HazardState[],
  portals: readonly PortalState[],
): void {
  for (const h of hazards) {
    const progress = 1 - Math.max(0, h.timer / Math.max(0.01, h.duration));
    const col = h.kind === 'boss_ring' ? 0xd946ef : 0xf97316;
    stage.drawCircle(h.x, h.y, h.radius, col, { mat: 'flat', alpha: 0.12 + progress * 0.18 });
    stage.drawRing(h.x, h.y, h.radius, 2.6, col, { mat: 'gloss', alpha: 0.75, glow: 0.6 });
    stage.drawRing(h.x, h.y, Math.max(6, h.radius * (1 - progress)), 2.2, 0xfef08a, {
      mat: 'gloss',
      alpha: 0.8,
      glow: 0.75,
    });
  }
  for (const pt of portals) {
    const frac = Math.min(1, 1 - pt.timer / Math.max(0.01, pt.duration));
    stage.drawCircle(pt.x, pt.y, 18 + frac * 10, 0x581c87, { mat: 'flat', alpha: 0.45 });
    stage.drawRing(pt.x, pt.y, 22 + frac * 8, 2.5, 0xc084fc, { mat: 'gloss', alpha: 0.72, glow: 0.7 });
  }
}

export function drawCoreLinkAccent(stage: Stage2D, coreHpRatio: number, time: number): void {
  if (coreHpRatio < 0.45) {
    const pulse = 0.35 + 0.3 * Math.sin(time * 8);
    stage.drawRing(CORE_POS.x, CORE_POS.y, 48, 3, 0xff4d7d, { mat: 'gloss', alpha: pulse, glow: 0.8 });
  }
}
