import type { Stage2D } from '@engine/2d';
import type { EnemyKind } from '../content/catalog.ts';
import type { ProjectileEntity } from '../sim/types.ts';

export function drawHero(
  stage: Stage2D,
  x: number,
  y: number,
  aimAngle: number,
  stridePhase: number,
  hitFlash: number,
  slashAnim: number,
  dashTimer: number,
  shieldActive: boolean,
  time: number,
  tagEntity: boolean,
): void {
  const entityId = tagEntity ? 'player' : undefined;
  const flash = hitFlash > 0;
  const cos = Math.cos(aimAngle);
  const sin = Math.sin(aimAngle);
  const perpX = -sin;
  const perpY = cos;
  const stride = Math.sin(stridePhase) * 5.5;

  // Ground contact shadow (untagged so visual bounding box reflects true actor silhouette)
  stage.drawCircle(x + 2, y + 13, 25, 0x02040a, { mat: 'shadow', alpha: 0.54 });

  // Faint arcane aura base ring under hero
  if (dashTimer > 0 || shieldActive) {
    stage.drawRing(x, y, 31, 2.5, 0x22d3ee, { alpha: 0.55, glow: 0.8 });
  }

  // Articulated armored boots
  const bootLX = x + perpX * 10 + cos * stride;
  const bootLY = y + perpY * 10 + sin * stride + 6;
  const bootRX = x - perpX * 10 - cos * stride;
  const bootRY = y - perpY * 10 - sin * stride + 6;
  stage.drawRect(bootLX, bootLY, 12, 10, 0x1e293b, { radius: 4, rotation: aimAngle, mat: 'lit', entityId });
  stage.drawRect(bootRX, bootRY, 12, 10, 0x1e293b, { radius: 4, rotation: aimAngle, mat: 'lit', entityId });

  // Swept Arcane Mantle / Cloak tail behind hero (establishes bold >= 68px silhouette!)
  const cloakBackX = x - cos * 16;
  const cloakBackY = y - sin * 16;
  stage.drawRect(cloakBackX, cloakBackY, 34, 44, flash ? 0xffffff : 0x172554, {
    radius: 12,
    rotation: aimAngle,
    mat: 'gouache',
    entityId,
  });
  // Twin glowing cyan mantle trim fins
  stage.drawRect(cloakBackX + perpX * 16 - cos * 6, cloakBackY + perpY * 16 - sin * 6, 22, 8, 0x0284c7, {
    radius: 4,
    rotation: aimAngle + 0.25,
    mat: 'gloss',
    glow: 0.45,
    entityId,
  });
  stage.drawRect(cloakBackX - perpX * 16 - cos * 6, cloakBackY - perpY * 16 - sin * 6, 22, 8, 0x0284c7, {
    radius: 4,
    rotation: aimAngle - 0.25,
    mat: 'gloss',
    glow: 0.45,
    entityId,
  });

  // Armored Vanguard Cuirass (torso)
  stage.drawRect(x, y, 32, 36, flash ? 0xffffff : 0x1e3a6e, {
    radius: 10,
    rotation: aimAngle,
    mat: 'lit',
    entityId,
  });
  // Glowing runic chest core
  stage.drawCircle(x + cos * 3, y + sin * 3, 7, 0x22d3ee, { mat: 'gloss', glow: 0.9, entityId });

  // Left & Right beveled armored pauldrons
  const pLX = x + perpX * 19;
  const pLY = y + perpY * 19;
  const pRX = x - perpX * 19;
  const pRY = y - perpY * 19;
  stage.drawRect(pLX, pLY, 18, 16, flash ? 0xffffff : 0x334155, {
    radius: 6,
    rotation: aimAngle,
    mat: 'gloss',
    entityId,
  });
  stage.drawRect(pRX, pRY, 18, 16, flash ? 0xffffff : 0x334155, {
    radius: 6,
    rotation: aimAngle,
    mat: 'gloss',
    entityId,
  });
  stage.drawRect(pLX + cos * 2, pLY + sin * 2, 12, 4, 0x38bdf8, {
    radius: 2,
    rotation: aimAngle,
    glow: 0.65,
    entityId,
  });
  stage.drawRect(pRX + cos * 2, pRY + sin * 2, 12, 4, 0x38bdf8, {
    radius: 2,
    rotation: aimAngle,
    glow: 0.65,
    entityId,
  });

  // Right-side Arcane Pulse Lance / Cannon extending toward barrel tip (+30)
  const gunBaseX = x - perpX * 14 + cos * 12;
  const gunBaseY = y - perpY * 14 + sin * 12;
  stage.drawRect(gunBaseX, gunBaseY, 34, 9, 0x0f172a, {
    radius: 3,
    rotation: aimAngle,
    mat: 'lit',
    entityId,
  });
  stage.drawRect(gunBaseX + cos * 6, gunBaseY + sin * 6, 20, 4, 0x00f5ff, {
    radius: 2,
    rotation: aimAngle,
    mat: 'gloss',
    glow: 0.9,
    entityId,
  });
  stage.drawCircle(x + cos * 30 - perpX * 10, y + sin * 30 - perpY * 10, 4.5, 0xe0f2fe, {
    mat: 'gloss',
    glow: 1.0,
    entityId,
  });

  // Left-side Crystalline Energy Blade (swings forward during slashAnim)
  const bladeSwing = slashAnim > 0 ? (0.24 - slashAnim) * 9.5 - 1.1 : -0.45 + Math.sin(time * 3.2) * 0.08;
  const bladeAngle = aimAngle + bladeSwing;
  const bladeX = x + perpX * 15 + Math.cos(bladeAngle) * 18;
  const bladeY = y + perpY * 15 + Math.sin(bladeAngle) * 18;
  stage.drawRect(bladeX, bladeY, 30, 5.5, 0x67e8f9, {
    radius: 2.5,
    rotation: bladeAngle,
    mat: 'gloss',
    glow: 0.9,
    entityId,
  });

  // Hooded Vanguard Helm & Luminous Visor Crest
  stage.drawCircle(x + cos * 2, y + sin * 2, 14, flash ? 0xffffff : 0x0f172a, {
    mat: 'gloss',
    entityId,
  });
  stage.drawRect(x + cos * 9, y + sin * 9, 8, 15, 0x00f5ff, {
    radius: 3,
    rotation: aimAngle,
    mat: 'gloss',
    glow: 1.0,
    entityId,
  });
  // Floating arcane halo arc behind helm
  stage.drawCircle(x - cos * 6, y - sin * 6, 4.5, 0xa5f3fc, {
    alpha: 0.8 + 0.2 * Math.sin(time * 5),
    glow: 0.85,
    entityId,
  });
}

export function drawSanctuaryCore(
  stage: Stage2D,
  x: number,
  y: number,
  hpRatio: number,
  pulsePhase: number,
  hitFlash: number,
  time: number,
  showHealthRing: boolean,
): void {
  const pulse = 1 + Math.sin(pulsePhase) * 0.06;
  const flash = hitFlash > 0;
  const coreColor = hpRatio < 0.35 ? 0xf59e0b : 0x00f5ff;

  // Ground shadow
  stage.drawCircle(x + 2, y + 8, 34, 0x02040a, { mat: 'shadow', alpha: 0.58 });

  // Tiered brass & runestone base pedestal
  stage.drawCircle(x, y, 32, 0x1e2948, { mat: 'lit' });
  stage.drawRing(x, y, 31, 3.5, 0x64748b, { alpha: 0.85 });
  stage.drawCircle(x, y, 24, 0x0f172a, { mat: 'lit' });

  // 4 Orbiting crystal containment pylons
  for (let i = 0; i < 4; i++) {
    const a = time * 0.9 + (i * Math.PI) * 0.5;
    const px = x + Math.cos(a) * 26;
    const py = y + Math.sin(a) * 26;
    stage.drawRect(px, py, 10, 6, 0x94a3b8, { radius: 2, rotation: a, mat: 'gloss' });
    stage.drawCircle(px + Math.cos(a) * 2, py + Math.sin(a) * 2, 3.2, coreColor, { glow: 0.9 });
  }

  // Rotating containment halo
  stage.drawRing(x, y, 20 * pulse, 2.5, coreColor, { alpha: 0.72, glow: 0.8 });

  // Levitating multi-faceted prism crystal
  stage.drawRect(x, y, 22 * pulse, 22 * pulse, flash ? 0xffffff : 0x0284c7, {
    radius: 5,
    rotation: Math.PI * 0.25 + Math.sin(time * 1.4) * 0.14,
    mat: 'gloss',
    glow: 0.75,
  });
  stage.drawRect(x, y, 13 * pulse, 13 * pulse, flash ? 0xffffff : coreColor, {
    radius: 3,
    rotation: Math.PI * 0.25 - Math.sin(time * 1.4) * 0.14,
    mat: 'gloss',
    glow: 0.95,
  });
  stage.drawCircle(x, y, 5.5, 0xf0f9ff, { glow: 1.0 });

  if (showHealthRing && hpRatio < 0.999) {
    const barW = 54;
    stage.drawRect(x, y + 40, barW + 4, 7, 0x090d1e, { radius: 3, alpha: 0.85 });
    stage.drawRect(
      x - (barW * (1 - hpRatio)) * 0.5,
      y + 40,
      Math.max(2, barW * hpRatio),
      4,
      hpRatio < 0.35 ? 0xf59e0b : 0x22d3ee,
      { radius: 2, glow: 0.6 },
    );
  }
}

export function drawEnemy(
  stage: Stage2D,
  kind: EnemyKind,
  x: number,
  y: number,
  facing: number,
  animPhase: number,
  hitFlash: number,
  telegraphProgress: number,
  hpRatio: number,
  showHpBar: boolean,
  time: number,
): void {
  const flash = hitFlash > 0;
  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  const perpX = -sin;
  const perpY = cos;

  // Telegraph ring under enemy when winding up attack (>= 0.58s)
  if (telegraphProgress > 0) {
    const tRingR = kind === 'sentinel' ? 76 : kind === 'warden' ? 54 : 38;
    const tCol = kind === 'warden' ? 0xd946ef : kind === 'sentinel' ? 0xf59e0b : 0xf43f5e;
    stage.drawRing(x, y, tRingR, 3, tCol, { alpha: 0.35 + telegraphProgress * 0.55, glow: 0.85 });
    stage.drawRing(x, y, tRingR * (1 - telegraphProgress * 0.85), 2, 0xffffff, {
      alpha: 0.5 + telegraphProgress * 0.4,
      glow: 0.7,
    });
  }

  if (kind === 'wisp') {
    // Swarm Wisp — Crimson agile predator
    const flutter = Math.sin(animPhase) * 0.35;
    stage.drawCircle(x + 2, y + 10, 14, 0x02040a, { mat: 'shadow', alpha: 0.48 });
    // Swept crimson wings
    stage.drawRect(x - cos * 4 + perpX * 13, y - sin * 4 + perpY * 13, 18, 8, flash ? 0xffffff : 0x9f1239, {
      radius: 4,
      rotation: facing + 0.55 + flutter,
      mat: 'gouache',
    });
    stage.drawRect(x - cos * 4 - perpX * 13, y - sin * 4 - perpY * 13, 18, 8, flash ? 0xffffff : 0x9f1239, {
      radius: 4,
      rotation: facing - 0.55 - flutter,
      mat: 'gouache',
    });
    // Jagged carapace & tail spine
    stage.drawRect(x - cos * 12, y - sin * 12, 14, 7, 0x881337, { radius: 3, rotation: facing, mat: 'lit' });
    stage.drawRect(x, y, 22, 18, flash ? 0xffffff : 0xe11d48, {
      radius: 8,
      rotation: facing,
      mat: 'gloss',
    });
    // Molten eye visor
    stage.drawCircle(x + cos * 6, y + sin * 6, 5.5, 0xfef08a, { mat: 'gloss', glow: 0.95 });
    stage.drawCircle(x + cos * 8, y + sin * 8, 2.5, 0xffffff, { glow: 1.0 });
  } else if (kind === 'sentinel') {
    // Shielded Sentinel — Steel bastion breaker + glowing amber frontal shield
    const bob = Math.sin(animPhase) * 2;
    stage.drawCircle(x + 2, y + 12, 21, 0x02040a, { mat: 'shadow', alpha: 0.54 });
    // Heavy treads / pauldrons
    stage.drawRect(x + perpX * 14, y + perpY * 14 + bob * 0.4, 20, 12, 0x1e293b, {
      radius: 4,
      rotation: facing,
      mat: 'lit',
    });
    stage.drawRect(x - perpX * 14, y - perpY * 14 - bob * 0.4, 20, 12, 0x1e293b, {
      radius: 4,
      rotation: facing,
      mat: 'lit',
    });
    // Steel armored hull
    stage.drawRect(x, y, 30, 32, flash ? 0xffffff : 0x475569, {
      radius: 9,
      rotation: facing,
      mat: 'lit',
    });
    stage.drawRect(x - cos * 4, y - sin * 4, 16, 18, 0x334155, {
      radius: 5,
      rotation: facing,
      mat: 'gouache',
    });
    // Amber reactor core & turret visor
    stage.drawCircle(x + cos * 2, y + sin * 2, 7, 0xf59e0b, { mat: 'gloss', glow: 0.85 });
    // Wide curved amber frontal energy shield
    const shX = x + cos * 20;
    const shY = y + sin * 20;
    stage.drawRect(shX, shY, 8, 38, 0xf59e0b, {
      radius: 4,
      rotation: facing,
      mat: 'gloss',
      alpha: 0.88,
      glow: 0.95,
    });
    stage.drawRect(shX + cos * 2, shY + sin * 2, 3, 30, 0xfef3c7, {
      radius: 2,
      rotation: facing,
      glow: 0.9,
    });
  } else if (kind === 'brute') {
    // Mortar Brute — Bronze-orange 4-legged artillery walker
    stage.drawCircle(x + 2, y + 14, 26, 0x02040a, { mat: 'shadow', alpha: 0.56 });
    // 4 Articulated quadruped mechanical legs
    const legAngles = [0.75, 2.35, -0.75, -2.35];
    for (let i = 0; i < 4; i++) {
      const la = facing + legAngles[i]! + Math.sin(animPhase + i * 1.5) * 0.14;
      const lx = x + Math.cos(la) * 20;
      const ly = y + Math.sin(la) * 20;
      stage.drawRect(lx, ly, 16, 8, 0x7c2d12, { radius: 3, rotation: la, mat: 'gouache' });
      stage.drawCircle(x + Math.cos(la) * 26, y + Math.sin(la) * 26, 4.5, 0x431407, { mat: 'lit' });
    }
    // Armored bronze chassis
    stage.drawRect(x, y, 36, 34, flash ? 0xffffff : 0xb45309, {
      radius: 10,
      rotation: facing,
      mat: 'gouache',
    });
    stage.drawRect(x - cos * 4, y - sin * 4, 24, 24, 0x9a3412, {
      radius: 7,
      rotation: facing,
      mat: 'lit',
    });
    // Twin side heat vents
    stage.drawRect(x + perpX * 16, y + perpY * 16, 12, 6, 0xfb923c, { radius: 2, rotation: facing, glow: 0.65 });
    stage.drawRect(x - perpX * 16, y - perpY * 16, 12, 6, 0xfb923c, { radius: 2, rotation: facing, glow: 0.65 });
    // Central elevated mortar cannon barrel
    stage.drawRect(x + cos * 12, y + sin * 12, 24, 13, 0x292524, {
      radius: 4,
      rotation: facing,
      mat: 'lit',
    });
    stage.drawCircle(x + cos * 22, y + sin * 22, 6.5, 0xfde047, { mat: 'gloss', glow: 0.95 });
  } else {
    // Storm Warden — Violet floating boss construct with twin orbital pylons
    stage.drawCircle(x + 3, y + 16, 33, 0x02040a, { mat: 'shadow', alpha: 0.6 });
    // Swept obsidian-violet mantle wings
    stage.drawRect(x - cos * 10 + perpX * 22, y - sin * 10 + perpY * 22, 32, 14, 0x4c1d95, {
      radius: 6,
      rotation: facing + 0.4,
      mat: 'gouache',
    });
    stage.drawRect(x - cos * 10 - perpX * 22, y - sin * 10 - perpY * 22, 32, 14, 0x4c1d95, {
      radius: 6,
      rotation: facing - 0.4,
      mat: 'gouache',
    });
    // Boss core body
    stage.drawRect(x, y, 44, 46, flash ? 0xffffff : 0x581c87, {
      radius: 13,
      rotation: facing,
      mat: 'gloss',
    });
    stage.drawRect(x + cos * 4, y + sin * 4, 28, 30, 0x7e22ce, {
      radius: 8,
      rotation: facing,
      mat: 'lit',
    });
    // Horned arcane crest
    stage.drawRect(x + cos * 14 + perpX * 12, y + sin * 14 + perpY * 12, 18, 6, 0xc084fc, {
      radius: 3,
      rotation: facing + 0.35,
      glow: 0.85,
    });
    stage.drawRect(x + cos * 14 - perpX * 12, y + sin * 14 - perpY * 12, 18, 6, 0xc084fc, {
      radius: 3,
      rotation: facing - 0.35,
      glow: 0.85,
    });
    // Pulsing plasma eye core
    stage.drawCircle(x + cos * 8, y + sin * 8, 9.5, 0xe879f9, { mat: 'gloss', glow: 1.0 });
    stage.drawCircle(x + cos * 9, y + sin * 9, 4.5, 0xffffff, { glow: 1.0 });
    // Twin orbiting storm pylons
    for (let k = 0; k < 2; k++) {
      const oa = time * 2.2 + k * Math.PI;
      const ox = x + Math.cos(oa) * 34;
      const oy = y + Math.sin(oa) * 34;
      stage.drawRect(ox, oy, 11, 11, 0x1e1b4b, { radius: 3, rotation: oa, mat: 'lit' });
      stage.drawCircle(ox, oy, 4.2, 0xf0abfc, { glow: 0.95 });
    }
  }

  // Diegetic enemy HP bar (strictly hidden in gallery and when full HP)
  if (showHpBar && hpRatio < 0.999) {
    const bw = kind === 'warden' ? 56 : kind === 'brute' ? 38 : 28;
    const by = y - (kind === 'warden' ? 38 : kind === 'brute' ? 30 : 24);
    stage.drawRect(x, by, bw + 3, 6, 0x050814, { radius: 2, alpha: 0.85 });
    stage.drawRect(
      x - (bw * (1 - hpRatio)) * 0.5,
      by,
      Math.max(2, bw * hpRatio),
      3.5,
      kind === 'warden' ? 0xd946ef : 0xf43f5e,
      { radius: 2, glow: 0.6 },
    );
  }
}

export function drawPickup(
  stage: Stage2D,
  kind: 'shard' | 'mend',
  x: number,
  y: number,
  time: number,
): void {
  const bob = Math.sin(time * 4.5 + x * 0.05) * 3;
  const py = y + bob;
  stage.drawCircle(x, y + 10, 10, 0x02040a, { mat: 'shadow', alpha: 0.45 });

  if (kind === 'shard') {
    stage.drawRing(x, py, 13, 2, 0x00f5ff, { alpha: 0.45, glow: 0.65 });
    stage.drawRect(x, py, 12, 16, 0x06b6d4, {
      radius: 3,
      rotation: Math.PI * 0.25 + Math.sin(time * 3) * 0.15,
      mat: 'gloss',
      glow: 0.85,
    });
    stage.drawCircle(x, py, 4.5, 0xe0f2fe, { glow: 1.0 });
  } else {
    stage.drawRing(x, py, 15, 2.5, 0x10b981, { alpha: 0.55, glow: 0.75 });
    stage.drawCircle(x, py, 10.5, 0x059669, { mat: 'gloss', glow: 0.8 });
    stage.drawRect(x, py, 11, 3.5, 0xd1fae5, { radius: 1.5, glow: 0.95 });
    stage.drawRect(x, py, 3.5, 11, 0xd1fae5, { radius: 1.5, glow: 0.95 });
  }
}

export function drawProjectile(stage: Stage2D, pr: ProjectileEntity): void {
  if (pr.friendly) {
    // Synced 1:1 Arcane Bolt body + luminous plasma core
    const cos = Math.cos(pr.angle);
    const sin = Math.sin(pr.angle);
    stage.drawRect(pr.x - cos * 6, pr.y - sin * 6, 18, 5.5, 0x0284c7, {
      radius: 3,
      rotation: pr.angle,
      alpha: 0.72,
      glow: 0.7,
    });
    stage.drawRect(pr.x, pr.y, 16, 6.5, 0x00f5ff, {
      radius: 3,
      rotation: pr.angle,
      mat: 'gloss',
      glow: 0.95,
    });
    stage.drawCircle(pr.x + cos * 4, pr.y + sin * 4, 3.2, 0xffffff, { glow: 1.0 });
  } else {
    // Hostile Storm Warden Arc-Lance orb
    stage.drawCircle(pr.x, pr.y, 10, 0xa21caf, { alpha: 0.55, glow: 0.75 });
    stage.drawCircle(pr.x, pr.y, 7, 0xe879f9, { mat: 'gloss', glow: 0.95 });
    stage.drawCircle(pr.x, pr.y, 3.2, 0xffffff, { glow: 1.0 });
  }
}
