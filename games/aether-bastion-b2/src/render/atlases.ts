import type { Stage2D, Texture2DHandle } from '@engine/2d';

/**
 * Bakes a 4-frame (256x64, 64x64 per frame) faceted prismatic Aether Shard sprite sheet
 * with dark ink silhouette, orbiting gold rune halo, cyan-indigo facets, and specular glint.
 */
export function bakeShardAtlas(stage: Stage2D): Texture2DHandle {
  const frames = 4;
  const cell = 64;
  return stage.bakeAtlas('ab-aether-shard', cell * frames, cell, (ctx) => {
    for (let f = 0; f < frames; f += 1) {
      const cx = f * cell + cell * 0.5;
      const cy = cell * 0.5;
      const rot = (f / frames) * Math.PI;
      const pulse = 1 + Math.sin((f / frames) * Math.PI * 2) * 0.06;

      ctx.save();
      ctx.translate(cx, cy);

      // Orbiting gilded rune ring
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, 0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, 0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(-0.6, -0.6, 21.5, 10.5, 0.35, Math.PI * 0.85, Math.PI * 1.9);
      ctx.stroke();
      ctx.restore();

      // Faceted diamond-crystal shard
      ctx.scale(pulse, pulse);
      const pts: readonly (readonly [number, number])[] = [
        [0, -20],
        [12, -5],
        [9, 12],
        [0, 20],
        [-9, 12],
        [-12, -5],
      ];
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        const pt = pts[i] ?? [0, 0];
        if (i === 0) ctx.moveTo(pt[0], pt[1]);
        else ctx.lineTo(pt[0], pt[1]);
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(-12, -18, 12, 18);
      grad.addColorStop(0, '#cffafe');
      grad.addColorStop(0.45, '#06b6d4');
      grad.addColorStop(1, '#3b82f6');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = '#070b14';
      ctx.stroke();

      // Crown highlight facet
      ctx.fillStyle = 'rgba(224, 249, 255, 0.68)';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(8, -4);
      ctx.lineTo(0, 3);
      ctx.lineTo(-8, -4);
      ctx.closePath();
      ctx.fill();

      // Specular slash
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.ellipse(-3.8, -8, 3.4, 1.5, -0.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  });
}

/**
 * Bakes a 4-frame (256x64, 64x64 per frame) emerald Sanctuary Mend Orb sprite sheet
 * with ink silhouette, radiant cross sigil, and rotating filigree collar.
 */
export function bakeHealAtlas(stage: Stage2D): Texture2DHandle {
  const frames = 4;
  const cell = 64;
  return stage.bakeAtlas('ab-mend-orb', cell * frames, cell, (ctx) => {
    for (let f = 0; f < frames; f += 1) {
      const cx = f * cell + cell * 0.5;
      const cy = cell * 0.5;
      const rot = (f / frames) * Math.PI * 0.5;

      ctx.save();
      ctx.translate(cx, cy);

      // Outer luminous collar
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = '#071316';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Core emerald orb
      const grad = ctx.createRadialGradient(-4, -5, 2, 0, 0, 16);
      grad.addColorStop(0, '#ecfdf5');
      grad.addColorStop(0.45, '#34d399');
      grad.addColorStop(1, '#047857');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#051014';
      ctx.stroke();

      // Sanctuary mend cross sigil
      ctx.fillStyle = '#f0fdf4';
      ctx.fillRect(-3, -9, 6, 18);
      ctx.fillRect(-9, -3, 18, 6);

      ctx.restore();
    }
  });
}
