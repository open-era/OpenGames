import { lerpColorHex, type Palette2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import { COLORS } from '../content/waves.ts';
import type { Enemy, Pickup } from '../sim/types.ts';

/** Bakes a 4-frame rotating arcane crystal shard sprite sheet (4 x 64px cells). */
export function bakeShardAtlas(stage: Stage2D): Texture2DHandle {
  const frames = 4;
  const cell = 64;
  return stage.bakeAtlas('bastion-shard-atlas', cell * frames, cell, (ctx) => {
    for (let f = 0; f < frames; f += 1) {
      const cx = f * cell + cell * 0.5;
      const cy = cell * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      // soft ground halo
      const halo = ctx.createRadialGradient(0, 4, 2, 0, 4, 28);
      halo.addColorStop(0, 'rgba(56,230,255,0.42)');
      halo.addColorStop(1, 'rgba(56,230,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, 4, 28, 0, Math.PI * 2); ctx.fill();

      ctx.rotate((f / frames) * Math.PI * 0.5);
      const pts: [number, number][] = [
        [0, -21], [12, -6], [8, 15], [0, 22], [-8, 15], [-12, -6],
      ];
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
      ctx.closePath();
      const g = ctx.createLinearGradient(-12, -20, 12, 20);
      g.addColorStop(0, '#c9fbff');
      g.addColorStop(0.4, '#35e8ff');
      g.addColorStop(1, '#1b4fd6');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2.4; ctx.strokeStyle = '#081226'; ctx.lineJoin = 'round'; ctx.stroke();
      // faceted highlight + shadow planes
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(7, -5); ctx.lineTo(0, 2); ctx.lineTo(-7, -5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(10,22,66,0.42)';
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(8, -3); ctx.lineTo(6, 12); ctx.lineTo(0, 19); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.ellipse(-4, -8, 2.4, 4.4, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  });
}

/** Bakes a 512x512 arcane summoning-circle sigil (drawn around the sanctuary core). */
export function bakeSigilAtlas(stage: Stage2D): Texture2DHandle {
  return stage.bakeAtlas('bastion-arena-sigil', 512, 512, (ctx) => {
    const cx = 256;
    const cy = 256;
    ctx.save();
    ctx.translate(cx, cy);
    // faint radial wash
    const wash = ctx.createRadialGradient(0, 0, 30, 0, 0, 250);
    wash.addColorStop(0, 'rgba(53,232,255,0.20)');
    wash.addColorStop(0.55, 'rgba(110,80,255,0.10)');
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wash;
    ctx.beginPath(); ctx.arc(0, 0, 250, 0, Math.PI * 2); ctx.fill();

    const ring = (r: number, w: number, col: string, dash?: number[]) => {
      ctx.beginPath();
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      if (dash) ctx.setLineDash(dash); else ctx.setLineDash([]);
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ring(236, 5, 'rgba(125,246,255,0.88)');
    ring(222, 2, 'rgba(255,61,154,0.72)', [14, 10]);
    ring(176, 4, 'rgba(125,246,255,0.7)');
    ring(168, 1.5, 'rgba(170,140,255,0.7)');
    ring(108, 3, 'rgba(255,209,102,0.75)', [4, 8]);
    ring(96, 2, 'rgba(125,246,255,0.8)');

    // 8-pointed star lattice
    ctx.strokeStyle = 'rgba(125,246,255,0.5)';
    ctx.lineWidth = 2.5;
    for (let k = 0; k < 2; k += 1) {
      ctx.beginPath();
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + (k * Math.PI) / 4;
        const x = Math.cos(a) * 176;
        const y = Math.sin(a) * 176;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    // Rune ticks between the rings
    ctx.strokeStyle = 'rgba(255,220,150,0.85)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const r0 = 184;
      const r1 = i % 3 === 0 ? 212 : 200;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    // Cardinal diamond pylons
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(206, 0);
      ctx.fillStyle = 'rgba(255,61,154,0.85)';
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(11, 0); ctx.lineTo(0, 11); ctx.lineTo(-11, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,236,200,0.92)';
      ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // Center glyph
    ctx.fillStyle = 'rgba(255,209,102,0.22)';
    ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
}

interface RigOptions {
  alpha?: number;
  scale?: number;
  time: number;
  hitFlash?: number;
  entityId?: string;
}

/** Applies a uniform scale about (x, y) into a local-rotated frame helper. */
function frame(px: number, py: number, angle: number, scale: number) {
  const c = Math.cos(angle) * scale;
  const s = Math.sin(angle) * scale;
  return {
    c,
    s,
    angle,
    scale,
    x: (lx: number, ly: number): number => px + lx * c - ly * s,
    y: (lx: number, ly: number): number => py + lx * s + ly * c,
    len: (n: number): number => n * scale,
  };
}

/**
 * Articulated Arcane Vanguard hero (~16 lit gouache/gloss parts, 48x54 world units -> ~96x108 px @1280x720).
 */
export function drawHeroRig(stage: Stage2D, w: {
  px: number; py: number; aimAngle: number; stridePhase: number; vx: number; vy: number;
  invuln: number; dashTimer: number; overdriveTimer: number; slashTimer: number; slashAngle: number;
  overdrive: boolean;
}, pal: Palette2D, time: number, alphaMul = 1): void {
  const a = w.aimAngle;
  const f = frame(w.px, w.py, a, 1);
  const speed = Math.hypot(w.vx, w.vy);
  const moveMag = Math.min(1, speed / 180);
  const swing = Math.sin(w.stridePhase) * moveMag;
  const bob = Math.abs(Math.cos(w.stridePhase)) * moveMag * -1.6;
  const flicker = w.invuln > 0 && w.dashTimer <= 0 && Math.floor(time * 20) % 2 === 0;
  const alpha = Math.max(0, Math.min(1, (flicker ? 0.62 : 1) * alphaMul));
  const id = 'player';
  const od = w.overdrive || w.overdriveTimer > 0;

  const armor = 0x2fbfe0;
  const armorDeep = lerpColorHex(armor, 0x0a1636, 0.66);
  const suit = lerpColorHex(0x26355c, 0x0b1226, 0.5);
  const trim = 0xffcf5c;
  const glow = od ? 0xfff2b0 : pal.playerGlow;
  const violet = COLORS.violet;

  // 1. Rear stabilizer wings (two swept fins behind the shoulders)
  for (const side of [-1, 1]) {
    const wx = f.x(-9, side * 12 * (1 + 0.06 * Math.sin(w.stridePhase * 2)));
    const wy = f.y(-9, side * 12);
    stage.drawCapsule(wx, wy + bob, 22, 4.4, a - Math.PI / 2 + side * 0.62, armorDeep, { mat: 'gouache', alpha, entityId: id });
    stage.drawCapsule(wx, wy + bob, 12, 2.2, a - Math.PI / 2 + side * 0.62, violet, { mat: 'gloss', alpha, glow: 0.35, entityId: id });
  }
  // 2. Thruster pack & twin jets
  const tx = f.x(-15, -8);
  const ty = f.y(-15, -8);
  stage.drawRect(tx, ty + bob, 12, 18, suit, { radius: 4, rotation: a, mat: 'lit', alpha, entityId: id });
  for (const side of [-1, 1]) {
    const jx = f.x(-22, side * 6);
    const jy = f.y(-22, side * 6);
    const jet = w.dashTimer > 0 ? 9 : moveMag > 0.2 ? 4.5 : 2.6;
    stage.drawCapsule(jx, jy + bob, jet * 2, jet * 0.55, a + Math.PI, glow, {
      mat: 'emissive', glow: w.dashTimer > 0 ? 0.9 : 0.45, alpha, entityId: id,
    });
  }
  // 3. Legs (counter-swinging greaves)
  for (const side of [-1, 1]) {
    const lx = f.x(swing * side * 6, side * 7.5);
    const ly = f.y(swing * side * 6, side * 7.5);
    stage.drawCapsule(lx, ly + 10 + bob, 17, 4.6, a + side * 0.12, armorDeep, { mat: 'gouache', alpha, entityId: id });
    stage.drawCircle(f.x(swing * side * 6 + 7, side * 7.5), f.y(swing * side * 6 + 7, side * 7.5) + 11 + bob, 3.4, trim, { mat: 'gloss', alpha, entityId: id });
  }
  // 4. Torso core + chest plate
  stage.drawRect(f.x(0, 0), f.y(0, 0) + bob, 22, 24, armorDeep, { radius: 8, rotation: a, mat: 'gouache', alpha, entityId: id });
  stage.drawRect(f.x(3, 0), f.y(3, 0) + bob, 16, 17, armor, { radius: 5.5, rotation: a, mat: 'gouache', alpha, entityId: id });
  stage.drawRect(f.x(1.5, 0), f.y(1.5, 0) + bob, 8, 9, 0x0d1836, { radius: 3, rotation: a, mat: 'lit', alpha, entityId: id });
  stage.drawCircle(f.x(2, 0), f.y(2, 0) + bob, 3.6, od ? 0xfff6c8 : 0xff7a3d, { mat: 'gloss', glow: od ? 0.9 : 0.35, alpha, entityId: id });
  // 5. Shoulder pauldrons (gouache bevel + glossy gem)
  for (const side of [-1, 1]) {
    const sx = f.x(1 - swing * side * 2, side * 15.5);
    const sy = f.y(1 - swing * side * 2, side * 15.5);
    stage.drawCapsule(sx, sy + bob, 15, 5.6, a - side * 0.32, armor, { mat: 'gouache', alpha, entityId: id });
    stage.drawCircle(sx + side * 1.5 * f.s, sy + bob - side * 1.5 * f.c, 2.3, violet, { mat: 'gloss', glow: 0.35, alpha, entityId: id });
  }
  // 6. Arms & arcane gauntlets
  for (const side of [-1, 1]) {
    const ax = f.x(7 + swing * side * 5, side * 11.5);
    const ay = f.y(7 + swing * side * 5, side * 11.5);
    stage.drawCapsule(ax, ay + bob, 13, 3.8, a - side * 0.25, armorDeep, { mat: 'gouache', alpha, entityId: id });
    stage.drawCircle(f.x(13 + swing * side * 5, side * 10), f.y(13 + swing * side * 5, side * 10) + bob, 3.3, trim, { mat: 'gloss', alpha, entityId: id });
  }
  // 7. Arcane blade arm (right side, brightens during slash)
  const bladeHot = w.slashTimer > 0;
  const bx = f.x(17, 9);
  const by = f.y(17, 9);
  stage.drawCapsule(bx, by + bob, bladeHot ? 34 : 26, bladeHot ? 4.2 : 2.8, a + 0.36, bladeHot ? 0xffffff : glow, {
    mat: 'emissive', glow: bladeHot ? 0.95 : 0.5, alpha, entityId: id,
  });
  // 8. Halo arc behind the helmet
  stage.drawRing(f.x(-2, 0), f.y(-2, 0) + bob - 4, 17.5, 1.6, violet, { mat: 'gloss', glow: 0.3, alpha, entityId: id });
  // 9. Helmet dome + crest fins + visor
  const hx = f.x(2, 0);
  const hy = f.y(2, 0) + bob;
  for (const side of [-1, 1]) {
    stage.drawPoly(hx - f.c * 3.2 * side - f.s * -11, hy - f.s * 3.2 * side - f.c * -11, 5.2, 3, a - Math.PI / 2 + side * 0.36, trim, {
      chevron: false, mat: 'lit', alpha, entityId: id,
    });
  }
  stage.drawCircle(hx, hy, 10.6, armor, { mat: 'gouache', alpha, entityId: id });
  stage.drawCircle(hx - f.c * 1.2, hy - f.s * 1.2, 7.2, lerpColorHex(armor, 0xffffff, 0.18), { mat: 'gouache', alpha, entityId: id });
  // Glossy panoramic visor
  stage.drawCapsule(f.x(6.4, 0), f.y(6.4, 0) + bob, 12.5, 3.2, a, 0x0a1330, { mat: 'lit', alpha, entityId: id });
  stage.drawCapsule(f.x(7.0, 0), f.y(7.0, 0) + bob, 10.2, 2.1, a, od ? 0xfff6c8 : pal.playerGlow, { mat: 'gloss', glow: 0.6, alpha, entityId: id });
  // 10. Energy shield bubble (overdrive active)
  if (od) {
    const pulse = 0.55 + 0.25 * Math.sin(time * 12);
    stage.drawRing(w.px, w.py, 27 + Math.sin(time * 9) * 1.4, 2.4, 0xfff2b0, { mat: 'gloss', glow: 0.75, alpha: 0.55 * pulse * alphaMul });
    stage.drawCircle(w.px, w.py, 24, 0x9fd8ff, { mat: 'flat', alpha: 0.07 * alphaMul });
  }
}

/** Swarm Wisp: hovering hooded arcane wisp with tendrils (10 parts). */
export function drawWispRig(stage: Stage2D, e: Enemy, pal: Palette2D, time: number): void {
  const bob = Math.sin(time * 5 + e.phase) * 2.4;
  const x = e.x;
  const y = e.y + bob;
  const id = e.id;
  const spawnA = e.state === 'spawn' ? Math.max(0.15, 1 - e.stateT / 0.55) : 1;
  const body = 0xb8437f;
  const bodyDeep = lerpColorHex(body, 0x1c0828, 0.74);
  const hot = e.state === 'windup' ? lerpColorHex(COLORS.magenta, 0xffffff, 0.35 + 0.3 * Math.sin(time * 22)) : pal.enemyGlow;
  // 1. Outer cloak hood (gouache octagon)
  stage.drawPoly(x, y, 14.5 * spawnA, 7, time * 0.8 + e.phase, body, { mat: 'gouache', entityId: id });
  // 2-4. Three trailing tendrils (capsules opposite movement)
  for (let i = -1; i <= 1; i += 1) {
    const base = e.angle + Math.PI + i * 0.5;
    const wig = Math.sin(time * 9 + e.phase + i) * 0.4;
    const tx = x + Math.cos(base + wig) * 11;
    const ty = y + Math.sin(base + wig) * 11 + 2;
    stage.drawCapsule(tx, ty, 13, 2.6, base + wig, i === 0 ? hot : bodyDeep, { mat: i === 0 ? 'gloss' : 'gouache', glow: i === 0 ? 0.35 : 0, entityId: id });
  }
  // 5. Inner cowl
  stage.drawCircle(x + Math.cos(e.angle) * 1.5, y + Math.sin(e.angle) * 1.5, 8.6 * spawnA, bodyDeep, { mat: 'gouache', entityId: id });
  // 6. Core ember
  stage.drawCircle(x + Math.cos(e.angle) * 2.5, y + Math.sin(e.angle) * 2.5, 4.6, hot, { mat: 'emissive', glow: 0.6, entityId: id });
  // 7-8. Twin eyes
  for (const side of [-1, 1]) {
    const ex = x + Math.cos(e.angle) * 5.5 - Math.sin(e.angle) * side * 3.4;
    const ey = y + Math.sin(e.angle) * 5.5 + Math.cos(e.angle) * side * 3.4;
    stage.drawCircle(ex, ey, 1.7, 0xfff1d6, { mat: 'gloss', glow: 0.5, entityId: id });
  }
  // 9. Horn wisps
  for (const side of [-1, 1]) {
    stage.drawPoly(x - Math.sin(e.angle) * side * 9 - Math.cos(e.angle) * 6, y + Math.cos(e.angle) * side * 9 - Math.sin(e.angle) * 6, 3.8, 3, e.angle + Math.PI + side * 0.4, COLORS.violet, { mat: 'gloss', chevron: false, entityId: id });
  }
  // 10. Spawn ring / windup charge ring
  if (e.state === 'spawn') {
    stage.drawRing(x, e.y, 20, 1.6, hot, { mat: 'gloss', alpha: spawnA, entityId: id });
  } else if (e.state === 'windup') {
    stage.drawRing(x, e.y, 20 + e.charge * 6, 2.0, 0xffd166, { mat: 'gloss', alpha: 0.85, entityId: id });
  }
}

/** Shielded Sentinel: armored bulwark with a player-facing aegis shield (12 parts). */
export function drawSentinelRig(stage: Stage2D, e: Enemy, pal: Palette2D, time: number): void {
  const x = e.x;
  const y = e.y;
  const id = e.id;
  const a = e.angle;
  const f = frame(x, y, a, 1);
  const spawnA = e.state === 'spawn' ? Math.max(0.15, 1 - e.stateT / 0.55) : 1;
  const armor = 0x9c3a72;
  const armorDeep = lerpColorHex(armor, 0x150a20, 0.72);
  const steel = 0x5b6b86;
  const hot = e.shield <= 0 ? COLORS.hazard : COLORS.magentaSoft;
  const wind = e.state === 'windup' ? e.charge : 0;

  // 1. Rear power pack
  stage.drawRect(f.x(-13, 0), f.y(-13, 0), 12, 22, armorDeep, { radius: 4, rotation: a, mat: 'gouache', entityId: id });
  // 2-3. Legs
  for (const side of [-1, 1]) {
    const st = Math.sin(time * 6 + e.phase + side) * (Math.hypot(e.vx, e.vy) > 14 ? 4 : 0);
    stage.drawCapsule(f.x(-6 + st, side * 10), f.y(-6 + st, side * 10), 15, 5.2, a + side * 0.18, armorDeep, { mat: 'gouache', entityId: id });
  }
  // 4. Main octagonal torso
  stage.drawPoly(x, y, 16.5 * spawnA, 8, a + Math.PI / 8, armor, { mat: 'gouache', entityId: id });
  // 5. Inner chest reactor
  stage.drawCircle(f.x(0, 0), f.y(0, 0), 8.5, armorDeep, { mat: 'gouache', entityId: id });
  stage.drawCircle(f.x(1, 0), f.y(1, 0), 4.6, hot, { mat: 'gloss', glow: 0.5, entityId: id });
  // 6-7. Shoulder pauldrons
  for (const side of [-1, 1]) {
    stage.drawCapsule(f.x(-3, side * 16), f.y(-3, side * 16), 13, 5.4, a - side * 0.3, steel, { mat: 'gouache', entityId: id });
  }
  // 8. Helm & optic
  stage.drawCircle(f.x(2, 0), f.y(2, 0), 7.6, armor, { mat: 'gouache', entityId: id });
  stage.drawCapsule(f.x(6.5, 0), f.y(6.5, 0), 8, 1.9, a, hot, { mat: 'gloss', glow: 0.45, entityId: id });

  // 9-12. Aegis tower shield on the front arc
  const shieldUp = e.shield > 0;
  const sx = f.x(17 + wind * 2, 0);
  const sy = f.y(17 + wind * 2, 0);
  if (shieldUp) {
    const frac = e.shield / Math.max(1, e.shieldMax);
    stage.drawRect(sx, sy, 9, 36, armorDeep, { radius: 5, rotation: a, mat: 'gouache', entityId: id });
    stage.drawRect(f.x(19.5 + wind * 2, 0), f.y(19.5 + wind * 2, 0), 5, 30, COLORS.magenta, { radius: 3.5, rotation: a, mat: 'gloss', glow: 0.35 * frac + wind * 0.3, entityId: id });
    stage.drawRect(f.x(20.5 + wind * 2, 0), f.y(20.5 + wind * 2, 0), 2.2, 18 * frac, 0xffe0ef, { radius: 1.2, rotation: a, mat: 'gloss', glow: 0.5, entityId: id });
    // shield emblem diamond
    stage.drawPoly(f.x(22.5 + wind * 2, 0), f.y(22.5 + wind * 2, 0), 4.4, 4, a, 0xfff2c8, { mat: 'gloss', glow: 0.55, entityId: id });
    if (e.hitFlash > 0) {
      stage.drawRing(x + Math.cos(a) * 16, y + Math.sin(a) * 16, 22, 2.6, 0xfff2f6, { mat: 'gloss', glow: 0.7, alpha: Math.min(1, e.hitFlash * 6), entityId: id });
    }
  } else {
    // Broken aegis: shattered frame stubs and glowing exposed core
    stage.drawCapsule(f.x(16, -12), f.y(16, -12), 12, 3.2, a - 0.5, armorDeep, { mat: 'gouache', entityId: id });
    stage.drawCapsule(f.x(16, 12), f.y(16, 12), 12, 3.2, a + 0.5, armorDeep, { mat: 'gouache', entityId: id });
    stage.drawCircle(f.x(10, 0), f.y(10, 0), 6.2, COLORS.hazardAmber, { mat: 'emissive', glow: 0.6 + 0.2 * Math.sin(time * 16), entityId: id });
    stage.drawRing(x, y, 21, 1.6, COLORS.hazard, { mat: 'gloss', alpha: 0.7, entityId: id });
  }
  if (e.state === 'windup') {
    stage.drawRing(x, y, 25 + wind * 8, 2.2, 0xffd166, { mat: 'gloss', alpha: 0.9, entityId: id });
  }
  // Bash slash trail
  if (e.slashMark > 0) {
    stage.drawCapsule(f.x(24, 0), f.y(24, 0), 30, 4.5, a, 0xfff0d8, { mat: 'emissive', glow: 0.7, alpha: Math.min(1, e.slashMark * 4), entityId: id });
  }
}

/** Mortar Brute: wide carapace, twin claws, dorsal mortar cannon (13 parts). */
export function drawBruteRig(stage: Stage2D, e: Enemy, pal: Palette2D, time: number): void {
  const x = e.x;
  const y = e.y;
  const id = e.id;
  const a = e.angle;
  const f = frame(x, y, a, 1);
  const spawnA = e.state === 'spawn' ? Math.max(0.15, 1 - e.stateT / 0.55) : 1;
  const armor = 0xa84834;
  const armorDeep = lerpColorHex(armor, 0x1c0c0c, 0.74);
  const iron = 0x4a4358;
  const charge = e.state === 'windup' ? e.charge : 0;
  const walk = Math.sin(time * 4.5 + e.phase) * (Math.hypot(e.vx, e.vy) > 8 ? 3.2 : 0.8);

  // 1-2. Heavy stumpy legs
  for (const side of [-1, 1]) {
    stage.drawCapsule(f.x(-4 + walk * side, side * 19), f.y(-4 + walk * side, side * 19), 18, 7, a + side * 0.14, armorDeep, { mat: 'gouache', entityId: id });
  }
  // 3. Rear furnace bulk
  stage.drawRect(f.x(-14, 0), f.y(-14, 0), 22, 34, armorDeep, { radius: 9, rotation: a, mat: 'gouache', entityId: id });
  // 4. Main carapace shell
  stage.drawCircle(x, y, 24.5 * spawnA, armor, { mat: 'gouache', entityId: id });
  stage.drawPoly(x, y, 20.5 * spawnA, 6, a + Math.PI / 6, lerpColorHex(armor, 0x9a5a2a, 0.35), { mat: 'gouache', entityId: id });
  // 5-6. Furnace vents glowing through the back plates
  for (const side of [-1, 1]) {
    stage.drawCapsule(f.x(-11, side * 10), f.y(-11, side * 10), 12, 3.0, a - side * 0.5, COLORS.hazardAmber, { mat: 'emissive', glow: 0.45 + 0.15 * Math.sin(time * 8 + side), entityId: id });
  }
  // 7-8. Side claws / shields
  for (const side of [-1, 1]) {
    const cx = f.x(6 + charge * 3, side * 24);
    const cy = f.y(6 + charge * 3, side * 24);
    stage.drawCapsule(cx, cy, 20, 6.4, a + side * 0.42, iron, { mat: 'gouache', entityId: id });
    stage.drawCircle(f.x(15 + charge * 3, side * 27), f.y(15 + charge * 3, side * 27), 4.2, COLORS.hazardAmber, { mat: 'gloss', glow: 0.4, entityId: id });
  }
  // 9. Dorsal mortar cannon barrel (recoils slightly, glows with charge)
  const recoil = charge * -5;
  stage.drawCapsule(f.x(10 + recoil, 0), f.y(10 + recoil, 0), 34, 7.6, a, iron, { mat: 'gouache', entityId: id });
  stage.drawCapsule(f.x(26 + recoil, 0), f.y(26 + recoil, 0), 8, 9.0, a, armorDeep, { mat: 'gouache', entityId: id });
  stage.drawCircle(f.x(29 + recoil, 0), f.y(29 + recoil, 0), 5.2 + charge * 2.6, charge > 0.2 ? 0xfff0b0 : COLORS.hazardAmber, {
    mat: 'emissive', glow: 0.4 + charge * 0.7, entityId: id,
  });
  // 10. Turret hatch ring
  stage.drawRing(f.x(8, 0), f.y(8, 0), 13, 2.0, armorDeep, { mat: 'gouache', entityId: id });
  // 11. Rear exhaust stacks
  for (const side of [-1, 1]) {
    stage.drawCapsule(f.x(-22, side * 8), f.y(-22, side * 8), 12, 3.6, a + Math.PI * 0.5, iron, { mat: 'lit', entityId: id });
  }
  // 12-13. Charge ring & countdown pips while winding up
  if (e.state === 'windup') {
    stage.drawRing(x, y, 32 + charge * 10, 2.6, charge > 0.75 ? 0xff5a3d : 0xffd166, { mat: 'gloss', glow: 0.4, alpha: 0.9, entityId: id });
    stage.drawRing(x, y, 38 + charge * 12, 1.4, COLORS.hazardAmber, { mat: 'gloss', alpha: 0.6, entityId: id });
  }
  if (e.state === 'recover') {
    stage.drawCircle(x, y, 11, 0x1a1024, { mat: 'gouache', alpha: 0.8, entityId: id });
  }
}

/** Storm Warden mini-boss: layered storm regalia with coil rings and levitating prongs (15 parts). */
export function drawWardenRig(stage: Stage2D, e: Enemy, pal: Palette2D, time: number): void {
  const x = e.x;
  const y = e.y;
  const id = e.id;
  const a = e.angle;
  const f = frame(x, y, a, 1);
  const spawnA = e.state === 'spawn' ? Math.max(0.15, 1 - e.stateT / 0.55) : 1;
  const prime = e.kind === 'warden-prime';
  const bob = Math.sin(time * 2.6 + e.phase) * 3.2;
  const base = prime ? 0x9a3cff : COLORS.violet;
  const deep = lerpColorHex(base, 0x100624, 0.72);
  const hot = prime ? 0xff7ad9 : 0x7fd6ff;
  const charge = e.state === 'windup' ? e.charge : 0;
  const yy = y + bob;

  // 1. Tattered outer robe (large gouache polygon)
  stage.drawPoly(x, yy, 33 * spawnA, 7, time * 0.5, deep, { mat: 'gouache', entityId: id });
  // 2. Inner mantle (gloss glossier octagon)
  stage.drawPoly(x, yy, 25 * spawnA, 6, -time * 0.7, base, { mat: 'gouache', entityId: id });
  // 3-4. Twin storm coil rings orbiting the body
  for (let i = 0; i < 2; i += 1) {
    const ang = time * (prime ? 2.2 : 1.6) + i * Math.PI;
    const rx = x + Math.cos(ang) * 26;
    const ry = yy + Math.sin(ang) * 11;
    stage.drawRing(rx, ry, 9, 2.2, hot, { mat: 'gloss', glow: 0.55, entityId: id });
    stage.drawCircle(rx, ry, 3.0, 0xffffff, { mat: 'gloss', glow: 0.5, entityId: id });
  }
  // 5-6. Levitating prongs / pauldrons
  for (const side of [-1, 1]) {
    const px = f.x(-4, side * 27);
    const py = f.y(-4, side * 27) + bob * 0.6;
    stage.drawPoly(px, py, 10, 4, a + side * 0.4 + Math.sin(time * 3) * 0.1, prime ? 0xff5bb6 : COLORS.electric, { mat: 'gouache', entityId: id });
    stage.drawCapsule(px, py, 18, 2.8, a - Math.PI * 0.5 + side * 0.25, hot, { mat: 'emissive', glow: 0.55, entityId: id });
  }
  // 7. Hood
  stage.drawCircle(f.x(4, 0), f.y(4, 0) + bob, 12.5, deep, { mat: 'gouache', entityId: id });
  // 8. Crown of three storm shards
  for (let i = -1; i <= 1; i += 1) {
    const cx = f.x(2, i * 7.5);
    const cy = f.y(2, i * 7.5) + bob;
    stage.drawPoly(cx, cy, i === 0 ? 6.8 : 5.2, 3, a + Math.PI * 0.5, i === 0 ? 0xffe9a8 : hot, { mat: 'gloss', glow: 0.5, chevron: false, entityId: id });
  }
  // 9. Central storm eye
  stage.drawCircle(f.x(9, 0), f.y(9, 0) + bob, 6.4, 0x0b0f26, { mat: 'lit', entityId: id });
  stage.drawCircle(f.x(10, 0), f.y(10, 0) + bob, 4.4 + charge * 1.4, charge > 0.4 ? 0xfff4c8 : hot, { mat: 'emissive', glow: 0.6 + charge * 0.4, entityId: id });
  // 10-11. Scepter arms
  for (const side of [-1, 1]) {
    stage.drawCapsule(f.x(10, side * 15), f.y(10, side * 15) + bob, 20, 3.2, a + side * 0.35, deep, { mat: 'gouache', entityId: id });
  }
  // 12-13. Base vortex ring (ground)
  stage.drawRing(x, y, 36, 2.2, hot, { mat: 'gloss', alpha: 0.55 + charge * 0.4, entityId: id });
  stage.drawRing(x, y, 30 + Math.sin(time * 5) * 2, 1.4, prime ? 0xff9be0 : COLORS.electric, { mat: 'gloss', alpha: 0.55 + charge * 0.4, entityId: id });
  // 14. Prime extra halo
  if (prime) {
    stage.drawRing(x, yy, 40, 1.6, 0xffd166, { mat: 'gloss', glow: 0.5, alpha: 0.6, entityId: id });
  }
  // 15. Boss aura glow disc
  stage.drawCircle(x, y, 27 * spawnA, hot, { mat: 'flat', alpha: 0.1 + charge * 0.12, entityId: id });
}

/** Sanctuary Core: octagonal dais, orbiting pylons, faceted crystal heart (13 parts). */
export function drawCoreRig(stage: Stage2D, x: number, y: number, coreHp: number, maxHp: number, pulse: number, hitFlash: number, time: number): void {
  const frac = Math.max(0, Math.min(1, coreHp / Math.max(1, maxHp)));
  const id = 'core';
  const danger = frac < 0.35;
  const hot = danger ? 0xff6a8a : 0x9af5ff;
  const base = 0x2c3e5c;
  // 1. Dais base (gouache octagon)
  stage.drawPoly(x, y + 8, 26, 8, Math.PI / 8, base, { mat: 'gouache', entityId: id });
  // 2. Dais top lit ring
  stage.drawCircle(x, y + 6, 19, 0x3f5a86, { mat: 'lit', entityId: id });
  // 3-4. Counter-rotating rune rings
  stage.drawRing(x, y + 4, 23 + pulse * 4, 1.8, hot, { mat: 'gloss', glow: 0.5, alpha: 0.85, entityId: id });
  stage.drawRing(x, y + 2, 15, 1.4, COLORS.gold, { mat: 'gloss', glow: 0.35, alpha: 0.8, entityId: id });
  // 5-7. Three orbiting pylon shards
  for (let i = 0; i < 3; i += 1) {
    const a = time * 1.3 + (i / 3) * Math.PI * 2;
    const px = x + Math.cos(a) * 25;
    const py = y + 2 + Math.sin(a) * 11;
    stage.drawPoly(px, py, 5.4, 4, a, i === 0 ? COLORS.gold : COLORS.cyan, { mat: 'gloss', glow: 0.4, entityId: id });
  }
  // 8. Crystal heart (faceted)
  const b = Math.sin(time * 2.4) * 1.8;
  stage.drawPoly(x, y - 4 + b, 13, 6, time * 0.4, hot, { mat: 'gloss', glow: 0.55 + pulse * 0.3, entityId: id });
  stage.drawPoly(x, y - 4 + b, 8.5, 6, -time * 0.5 + 0.4, lerpColorHex(hot, 0xffffff, 0.55), { mat: 'emissive', glow: 0.6, entityId: id });
  stage.drawCircle(x - 3, y - 7 + b, 2.6, 0xffffff, { mat: 'gloss', glow: 0.5, entityId: id });
  // 9. Core HP gauge arc (segmented pips around the dais)
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI * 0.5 + (i - 4.5) * 0.24;
    const on = i < Math.ceil(frac * 10);
    stage.drawCircle(x + Math.cos(a) * 34, y + 10 + Math.sin(a) * 17, 2.2, on ? (danger ? 0xff6a8a : 0x7df6ff) : 0x243450, {
      mat: on ? 'gloss' : 'lit', glow: on ? 0.4 : 0, alpha: 0.95, entityId: id,
    });
  }
  // 10. Hit flash aura
  if (hitFlash > 0) {
    stage.drawRing(x, y, 34 + (0.3 - hitFlash) * 30, 3, 0xff6a8a, { mat: 'gloss', glow: 0.7, alpha: Math.min(1, hitFlash * 3), entityId: id });
  }
  // 11. Low integrity warning ring
  if (danger) {
    stage.drawCircle(x, y, 28, 0xff4d6d, { mat: 'gloss', alpha: 0.14 + 0.08 * Math.sin(time * 10), entityId: id });
  }
}

/** Crystal shard & heal relic pickup rigs (baked shard sprite + gloss heart). */
export function drawPickupRig(stage: Stage2D, p: Pickup, shardAtlas: Texture2DHandle, time: number): void {
  const bob = Math.sin(time * 4.4 + p.phase) * 2.2;
  if (p.kind === 'shard') {
    const fr = Math.floor((time * 7 + p.phase * 3) % 4);
    const u0 = fr * 0.25;
    stage.drawSprite(shardAtlas, p.x, p.y - 2 + bob, 26, 26, {
      u0, v0: 0, u1: u0 + 0.25, v1: 1, lit: 0.45, glow: 0.32, entityId: p.id,
    });
    // soft spark ring
    stage.drawRing(p.x, p.y, 8 + 1.5 * Math.sin(time * 6 + p.phase), 1.2, 0x9af5ff, { mat: 'gloss', glow: 0.3, alpha: 0.45, entityId: p.id });
    return;
  }
  // Heal relic: emerald orb with aegis cross
  const id = p.id;
  stage.drawCircle(p.x, p.y + bob, 10.5, 0x0f3b2a, { mat: 'gouache', entityId: id });
  stage.drawCircle(p.x, p.y + bob, 8.2, COLORS.emerald, { mat: 'gloss', glow: 0.45, entityId: id });
  stage.drawRect(p.x, p.y + bob, 9.5, 3.4, 0xeafff0, { radius: 1.6, mat: 'gloss', glow: 0.3, entityId: id });
  stage.drawRect(p.x, p.y + bob, 3.4, 9.5, 0xeafff0, { radius: 1.6, mat: 'gloss', glow: 0.3, entityId: id });
  stage.drawRing(p.x, p.y + bob, 12.5 + Math.sin(time * 5 + p.phase) * 1.6, 1.4, COLORS.emeraldSoft, { mat: 'gloss', glow: 0.35, alpha: 0.6, entityId: id });
}

export { COLORS };
