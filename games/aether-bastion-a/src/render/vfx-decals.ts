import { clamp } from '@engine';
import type { Stage2D } from '@engine/2d';
import type { BastionWorld } from '../sim/types.ts';
import { drawStudioPedestal } from './terrain.ts';

export interface LightningSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly branch: boolean;
}

/** Deterministic fast hash for visual-only particle scatter. */
export function vfxHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function buildJaggedBolt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seedOffset: number,
): LightningSegment[] {
  const segs: LightningSegment[] = [];
  const steps = 9;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  let prevX = x1;
  let prevY = y1;
  for (let s = 1; s <= steps; s += 1) {
    const t = s / steps;
    const jitter = s === steps ? 0 : (vfxHash(seedOffset + s * 17) - 0.5) * Math.min(26, len * 0.2);
    const cx = x1 + dx * t + nx * jitter;
    const cy = y1 + dy * t + ny * jitter;
    segs.push({ x1: prevX, y1: prevY, x2: cx, y2: cy, branch: false });

    if (s === 3 || s === 6) {
      const ba = Math.atan2(dy, dx) + (vfxHash(seedOffset + s * 31) > 0.5 ? 0.62 : -0.62);
      const bl = Math.min(26, len * 0.22);
      segs.push({ x1: cx, y1: cy, x2: cx + Math.cos(ba) * bl, y2: cy + Math.sin(ba) * bl, branch: true });
    }
    prevX = cx;
    prevY = cy;
  }
  return segs;
}

export function drawTelegraphRing(
  stage: Stage2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
  time: number,
): void {
  const pulse = 0.72 + Math.sin(time * 24) * 0.22;
  const warnCol = progress > 0.78 ? 0xfde047 : 0xff2a85;
  stage.drawCircle(x, y, radius, 0xf43f5e, { mat: 'flat', alpha: 0.12 + progress * 0.16 });
  stage.drawRing(x, y, radius, 3.0, warnCol, { mat: 'emissive', glow: 0.62, alpha: 0.88 * pulse });
  const innerR = Math.max(4, radius * (1 - progress));
  stage.drawRing(x, y, innerR, 2.4, 0xfef08a, { mat: 'emissive', glow: 0.75, alpha: 0.92 });

  const worldScale = stage.worldToScreen(x + radius, y).x - stage.worldToScreen(x, y).x;
  const pxR = Math.max(8, Math.abs(worldScale));
  stage.text.drawDecal(
    (ctx) => {
      ctx.strokeStyle = progress > 0.78 ? 'rgba(253, 224, 71, 0.95)' : 'rgba(255, 42, 133, 0.92)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, pxR * 0.86, -Math.PI * 0.5, -Math.PI * 0.5 + progress * Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 205, 211, 0.78)';
      ctx.lineWidth = 1.6;
      const t0 = pxR * 0.22;
      const t1 = pxR * 0.44;
      ctx.beginPath();
      ctx.moveTo(-t1, 0); ctx.lineTo(-t0, 0);
      ctx.moveTo(t0, 0); ctx.lineTo(t1, 0);
      ctx.moveTo(0, -t1); ctx.lineTo(0, -t0);
      ctx.moveTo(0, t0); ctx.lineTo(0, t1);
      ctx.stroke();
    },
    { x, y, world: true },
  );
}

export function drawSlashCrescent(
  stage: Stage2D,
  x: number,
  y: number,
  angle: number,
  range: number,
  t: number,
): void {
  const inv = Math.max(0, 1 - t);
  const scalePx = Math.abs(stage.worldToScreen(x + range, y).x - stage.worldToScreen(x, y).x);
  const rPx = Math.max(18, scalePx * (0.86 + t * 0.16));
  const startA = angle - 1.12 + t * 0.22;
  const endA = angle + 1.08 + t * 0.14;

  stage.text.drawDecal(
    (ctx) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(0, 245, 255, ${(0.55 * inv).toFixed(3)})`;
      ctx.lineWidth = Math.max(3, rPx * 0.24 * inv);
      ctx.beginPath();
      ctx.arc(0, 0, rPx * 0.88, startA, endA);
      ctx.stroke();

      ctx.strokeStyle = `rgba(129, 140, 248, ${(0.68 * inv).toFixed(3)})`;
      ctx.lineWidth = Math.max(2, rPx * 0.14 * inv);
      ctx.beginPath();
      ctx.arc(0, 0, rPx * 0.94, startA + 0.12, endA);
      ctx.stroke();

      ctx.strokeStyle = `rgba(240, 249, 255, ${(0.95 * inv).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, rPx * 0.065 * inv);
      ctx.beginPath();
      ctx.arc(0, 0, rPx, startA + 0.22, endA + 0.04);
      ctx.stroke();
    },
    { x, y, world: true },
  );
}

export function drawHealAuraGraphic(stage: Stage2D, x: number, y: number, radius: number, t: number): void {
  const inv = Math.max(0, 1 - t);
  stage.drawRing(x, y - t * 14, radius * (0.65 + t * 0.45), 2.8 * inv, 0x34d399, {
    mat: 'emissive',
    glow: 0.72,
    alpha: inv * 0.85,
  });
  const pxR = Math.max(12, Math.abs(stage.worldToScreen(x + radius, y).x - stage.worldToScreen(x, y).x));
  stage.text.drawDecal(
    (ctx) => {
      ctx.strokeStyle = `rgba(52, 211, 153, ${(0.88 * inv).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      for (let k = 0; k < 4; k += 1) {
        const a = t * 2.2 + k * Math.PI * 0.5;
        const cx = Math.cos(a) * pxR * 0.72;
        const cy = Math.sin(a) * pxR * 0.45 - t * 24;
        ctx.beginPath();
        ctx.moveTo(cx - 4.5, cy); ctx.lineTo(cx + 4.5, cy);
        ctx.moveTo(cx, cy - 4.5); ctx.lineTo(cx, cy + 4.5);
        ctx.stroke();
      }
    },
    { x, y, world: true },
  );
}

export function drawShieldHexDome(
  stage: Stage2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  time: number,
): void {
  stage.drawRing(x, y, radius, 2.8, 0x38bdf8, { mat: 'emissive', glow: 0.72, alpha });
  const pxR = Math.max(14, Math.abs(stage.worldToScreen(x + radius, y).x - stage.worldToScreen(x, y).x));
  stage.text.drawDecal(
    (ctx) => {
      ctx.globalAlpha = clamp(alpha, 0, 1);
      const grad = ctx.createRadialGradient(0, 0, pxR * 0.2, 0, 0, pxR);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.04)');
      grad.addColorStop(0.76, 'rgba(56, 189, 248, 0.22)');
      grad.addColorStop(1, 'rgba(186, 230, 253, 0.56)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, pxR, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(time * 0.9);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const hx = Math.cos(a) * pxR * 0.82;
        const hy = Math.sin(a) * pxR * 0.82;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    },
    { x, y, world: true },
  );
}

/**
 * Showcases ALL 8 required manual VFX categories live on labeled studio pedestals in `?scene=gallery`.
 */
export function drawGalleryVfxRow(stage: Stage2D, w: BastionWorld, time: number): void {
  if (w.galleryFocus !== 'all' && w.galleryFocus !== 'vfx') return;
  const cx = 520;
  const rowY = w.galleryFocus === 'vfx' ? 320 : 412;
  const spacing = 88;
  const startX = cx - spacing * 3.5;

  const specs: readonly { readonly label: string; readonly accent: number }[] = [
    { label: '1. BOLT + MUZZLE', accent: 0x00f5ff },
    { label: '2. BLADE SLASH', accent: 0x38bdf8 },
    { label: '3. HIT + POPUP', accent: 0xfde047 },
    { label: '4. DEATH BLAST', accent: 0xff2a85 },
    { label: '5. DASH TRAIL', accent: 0x00f5ff },
    { label: '6. TELEGRAPH', accent: 0xf43f5e },
    { label: '7. SHARD + HEAL', accent: 0x34d399 },
    { label: '8. OVERDRIVE FX', accent: 0x7dd3fc },
  ];

  for (let i = 0; i < specs.length; i += 1) {
    const s = specs[i];
    if (!s) continue;
    const px = startX + i * spacing;
    drawStudioPedestal(stage, px, rowY, s.label, s.accent, 74);

    const cy = rowY - 4;
    const phase = (time * 0.95 + i * 0.17) % 1;

    if (i === 0) {
      const mx = px - 24;
      stage.drawCircle(mx, cy, 8.5, 0xffffff, { mat: 'emissive', glow: 0.9 });
      stage.drawBeam(mx, cy - 10, mx, cy + 10, 3.2, 0x38bdf8, { mat: 'emissive', glow: 0.85 });
      stage.drawBeam(mx, cy, px + 22, cy, 6.2, 0x00f5ff, { mat: 'emissive', glow: 0.82 });
      stage.drawBeam(mx + 12, cy, px + 22, cy, 2.6, 0xffffff, { mat: 'emissive', glow: 0.92 });
      stage.drawPoly(px + 22, cy, 7.2, 4, 0, 0xfde047, { mat: 'gloss' });
    } else if (i === 1) {
      drawSlashCrescent(stage, px - 8, cy, -0.15, 34, phase * 0.45);
      for (let k = 0; k < 5; k += 1) {
        const a = -0.9 + k * 0.42;
        stage.drawCapsule(px - 8 + Math.cos(a) * 30, cy + Math.sin(a) * 30, 8, 2.0, a + 1.5, 0x7dd3fc, {
          mat: 'emissive',
          glow: 0.8,
        });
      }
    } else if (i === 2) {
      stage.drawRing(px, cy, 12 + phase * 10, 2.6, 0xfde047, {
        mat: 'emissive',
        glow: 0.82,
        alpha: 1 - phase * 0.6,
      });
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2 + 0.3;
        const d = 10 + phase * 16;
        stage.drawCapsule(px + Math.cos(a) * d, cy + Math.sin(a) * d, 10, 2.2, a, k % 2 === 0 ? 0xfde047 : 0xfb923c, {
          mat: 'emissive',
          glow: 0.82,
        });
      }
      stage.text.drawWorldText(px, cy - 22, 'CRIT 88!', {
        size: 13,
        weight: 900,
        color: '#fde047',
        outlineWidth: 3.2,
      });
    } else if (i === 3) {
      stage.drawCircle(px, cy, 10, 0xfef08a, { mat: 'emissive', glow: 0.85, alpha: 0.85 });
      stage.drawRing(px, cy, 14 + phase * 16, 3.6, 0xff2a85, {
        mat: 'emissive',
        glow: 0.85,
        alpha: 0.92 - phase * 0.5,
      });
      stage.drawRing(px, cy, 8 + phase * 12, 2.4, 0xfde047, {
        mat: 'emissive',
        glow: 0.85,
        alpha: 0.9 - phase * 0.5,
      });
      for (let k = 0; k < 7; k += 1) {
        const a = (k / 7) * Math.PI * 2;
        const d = 14 + phase * 12;
        stage.drawPoly(px + Math.cos(a) * d, cy + Math.sin(a) * d, 4.2, 4, a + time * 3, k % 2 === 0 ? 0xff2a85 : 0xc084fc, {
          mat: 'emissive',
          glow: 0.72,
        });
      }
    } else if (i === 4) {
      for (let g = 0; g < 3; g += 1) {
        const gx = px - 18 + g * 14;
        const a = 0.26 + g * 0.24;
        stage.drawCircle(gx, cy - 4, 8.5, 0x00f5ff, { mat: 'gouache', alpha: a });
        stage.drawRect(gx, cy + 5, 13, 12, 0x00f5ff, { radius: 4, mat: 'gouache', alpha: a });
      }
      for (let s = 0; s < 4; s += 1) {
        stage.drawCapsule(px - 10, cy - 10 + s * 7, 32, 1.8, 0, s % 2 === 0 ? 0xe0f2fe : 0x00f5ff, {
          mat: 'emissive',
          glow: 0.82,
          alpha: 0.85,
        });
      }
    } else if (i === 5) {
      drawTelegraphRing(stage, px, cy, 24, 0.25 + phase * 0.7, time);
    } else if (i === 6) {
      drawHealAuraGraphic(stage, px, cy + 4, 24, phase * 0.85);
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2 + time;
        stage.drawPoly(px + Math.cos(a) * 16, cy + Math.sin(a) * 12, 3.6, 4, a, 0xfde047, {
          mat: 'emissive',
          glow: 0.78,
        });
      }
    } else if (i === 7) {
      drawShieldHexDome(stage, px, cy, 23, 0.82, time);
      const segs = buildJaggedBolt(px - 26, cy - 22, px + 24, cy + 16, 42 + Math.floor(time * 8));
      for (const sg of segs) {
        stage.drawBeam(sg.x1, sg.y1, sg.x2, sg.y2, sg.branch ? 2.8 : 5.4, 0x38bdf8, {
          mat: 'emissive',
          glow: 0.82,
          alpha: 0.7,
        });
        stage.drawBeam(sg.x1, sg.y1, sg.x2, sg.y2, sg.branch ? 1.4 : 2.4, 0xffffff, {
          mat: 'emissive',
          glow: 0.92,
          alpha: 0.95,
        });
      }
    }
  }
}
