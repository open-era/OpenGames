import { createVfx } from '../vfx/core/player.ts';
import { MARK_FLOATS, RIBBON_FLOATS } from '../vfx/core/glsl.ts';
import { MARK_SHAPES } from '../vfx/core/types.ts';
import type { Frame } from '../vfx/core/frame.ts';
import { mountOpenGamesCanvas, type StageCanvas2DLike } from '../vfx/hosts/opengames-canvas.ts';
import { createOpenGamesBridge, type OpenGamesOptions } from '../vfx/hosts/opengames2d.ts';
import { getRemoteOpenVfx } from './openvfx-api.ts';
import type { StageVfxHost } from './stage-vfx.ts';

function rgb(values: ArrayLike<number>, offset = 0): string {
  return `rgb(${Math.round(values[offset]! * 255)},${Math.round(values[offset + 1]! * 255)},${Math.round(values[offset + 2]! * 255)})`;
}

/**
 * A plain Canvas2D target for OpenVFX frames on devices without WebGL2 and for
 * the context-only compatibility API. GLSL-only layers and warps are omitted.
 * The clock, particles, colours, text and trails still come from OpenVFX.
 */
export function paintCanvasFrame(ctx: CanvasRenderingContext2D, frame: Frame, limit = Infinity): void {
  ctx.save();
  try {
    for (const item of frame.items) {
      if (item.kind === 'marks') {
        const m = frame.marks;
        for (let i = Math.max(item.first, frame.markCount - limit); i < item.first + item.count; i++) {
          const o = i * MARK_FLOATS;
          const kind = MARK_SHAPES[m[o + 3]!];
          ctx.save();
          ctx.transform(m[o + 4]!, m[o + 5]!, m[o + 8]!, m[o + 9]!, m[o]!, m[o + 1]!);
          ctx.globalAlpha = m[o + 15]!;
          ctx.fillStyle = ctx.strokeStyle = rgb(m, o + 12);
          if (kind === 'square') ctx.fillRect(-1, -1, 2, 2);
          else if (kind === 'diamond' || kind === 'star' || kind === 'streak') {
            ctx.beginPath();
            ctx.moveTo(-1, 0); ctx.lineTo(0, 0.8); ctx.lineTo(1, 0); ctx.lineTo(0, -0.8);
            ctx.closePath(); ctx.fill();
          } else {
            ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2);
            if (kind === 'ring') { ctx.lineWidth = m[o + 11]!; ctx.stroke(); }
            else ctx.fill();
          }
          ctx.restore();
        }
      } else if (item.kind === 'text') {
        const size = Math.hypot(item.v[0], item.v[1]) * 2;
        ctx.font = `${item.weight} ${size}px ${item.family}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = item.rgba[3];
        if (item.outline > 0) {
          ctx.strokeStyle = rgb(item.art?.ink ?? frame.ink);
          ctx.lineWidth = item.outline * size * 2;
          ctx.strokeText(item.text, item.pos[0], item.pos[1]);
        }
        ctx.fillStyle = rgb(item.rgba);
        ctx.fillText(item.text, item.pos[0], item.pos[1]);
      } else if (item.kind === 'shape' && (item.def.name === 'ring' || item.def.name === 'solid-ring')) {
        const size = Math.hypot(item.u[0], item.u[1]);
        ctx.strokeStyle = rgb(item.c);
        ctx.globalAlpha = item.t[3];
        ctx.lineWidth = Math.max(0.5, item.p[1]! * size);
        ctx.beginPath();
        ctx.arc(item.pos[0], item.pos[1], Math.max(0, item.p[0]! * size), 0, Math.PI * 2);
        ctx.stroke();
      } else if (item.kind === 'ribbon') {
        const v = frame.verts;
        for (let i = item.first; i + 2 < item.first + item.count; i += 3) {
          const j = i * RIBBON_FLOATS;
          ctx.fillStyle = rgb(v, j + 8);
          ctx.globalAlpha = v[j + 11]!;
          ctx.beginPath();
          ctx.moveTo(v[j]!, v[j + 1]!);
          ctx.lineTo(v[j + RIBBON_FLOATS]!, v[j + RIBBON_FLOATS + 1]!);
          ctx.lineTo(v[j + RIBBON_FLOATS * 2]!, v[j + RIBBON_FLOATS * 2 + 1]!);
          ctx.closePath(); ctx.fill();
        }
      }
    }
  } finally {
    ctx.restore();
  }
}

export function mountCanvasEffects(stage: StageCanvas2DLike, options: OpenGamesOptions): StageVfxHost {
  if (typeof document !== 'undefined') {
    try {
      return (getRemoteOpenVfx()?.mountOpenGamesCanvas ?? mountOpenGamesCanvas)(stage, options);
    } catch (error) {
      if (!(error instanceof Error && error.message.startsWith('OpenVFX needs WebGL2'))) throw error;
    }
  }
  const host = createOpenGamesBridge(options, o => createVfx({ ...o, yDown: true, sceneImage: false }));
  return Object.assign(host, {
    draw() {
      if (!host.vfx.active) return;
      const c = stage.ctx;
      const origin = stage.worldToScreen(0, 0);
      const right = stage.worldToScreen(1, 0);
      const down = stage.worldToScreen(0, 1);
      const sx = stage.canvas.width / stage.width, sy = stage.canvas.height / stage.height;
      c.save();
      try {
        c.setTransform((right.x - origin.x) * sx, (right.y - origin.y) * sy,
          (down.x - origin.x) * sx, (down.y - origin.y) * sy, origin.x * sx, origin.y * sy);
        c.globalCompositeOperation = 'source-over';
        c.filter = 'none';
        c.shadowColor = 'transparent';
        paintCanvasFrame(c, host.vfx.frame());
      } finally {
        c.restore();
      }
    },
  });
}
