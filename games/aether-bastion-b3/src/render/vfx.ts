import type { Stage2D } from '@engine/2d';
import type { Handle } from '@engine/vfx';
import type { BastionEvent, BastionWorld } from '../sim/types.ts';

export interface BastionVfxState {
  shieldHandle: Handle | null;
  lastDamagePopupAt: Map<string, number>;
  lastTime: number;
}

export function createBastionVfxState(): BastionVfxState {
  return {
    shieldHandle: null,
    lastDamagePopupAt: new Map(),
    lastTime: 0,
  };
}

export function resetBastionVfxState(vfx: BastionVfxState): void {
  if (vfx.shieldHandle?.alive) {
    vfx.shieldHandle.kill();
  }
  vfx.shieldHandle = null;
  vfx.lastDamagePopupAt.clear();
  vfx.lastTime = 0;
}

function clampPopupY(stage: Stage2D, y: number): number {
  const camTop = stage.camera.y - stage.camera.height * 0.5;
  return Math.max(camTop + 62, y);
}

export function driveBastionVfx(
  stage: Stage2D,
  w: BastionWorld,
  events: readonly BastionEvent[],
  vfx: BastionVfxState,
  time: number,
): void {
  // Detect restart / time rewind cleanly
  if (time < vfx.lastTime - 0.1) {
    resetBastionVfxState(vfx);
  }
  vfx.lastTime = time;

  // Sustained Aegis Shield Bubble synced to hero position
  if (w.shieldTimer > 0 && w.status === 'playing') {
    if (!vfx.shieldHandle || !vfx.shieldHandle.alive) {
      vfx.shieldHandle = stage.vfx.play('shield.bubble', {
        x: w.px,
        y: w.py,
        variant: 'fortress',
        colors: '#38bdf8',
        scale: 0.78,
        shake: 0,
        hitstop: 0,
      });
    } else {
      vfx.shieldHandle.moveTo(w.px, w.py);
    }
  } else if (vfx.shieldHandle) {
    if (vfx.shieldHandle.alive) vfx.shieldHandle.stop();
    vfx.shieldHandle = null;
  }

  for (const ev of events) {
    if (ev.kind === 'bolt-fire') {
      stage.vfx.play('muzzle.pistol-flash', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        variant: 'plasma',
        colors: '#38bdf8',
        scale: 0.85,
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'slash') {
      stage.vfx.play('slash.arc', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        variant: ev.hitCount > 0 ? 'heavy' : 'spectral',
        colors: ['#38bdf8', '#e0f2fe'],
        scale: 1.05,
        shake: ev.hitCount > 0 ? 0.25 : 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'dash') {
      stage.vfx.play('buff.dash-afterimage-streak', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        colors: ['#67e8f9', '#e0f2fe'],
        intensity: 1.35,
        scale: 0.95,
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'enemy-hit') {
      stage.vfx.play('impact.hit-spark', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle + Math.PI,
        variant: ev.shielded ? 'chip' : ev.crit ? 'critical' : 'electric',
        colors: ev.shielded ? '#7dd3fc' : ev.crit ? '#fef08a' : '#38bdf8',
        scale: ev.crit ? 1.15 : 0.85,
        shake: 0,
        hitstop: 0,
      });
      // Throttle same-target damage popups >= 0.12s & skip duplicate hit number on lethal frame
      if (!ev.lethal) {
        const prev = vfx.lastDamagePopupAt.get(ev.targetId) ?? -99;
        if (time - prev >= 0.12) {
          vfx.lastDamagePopupAt.set(ev.targetId, time);
          stage.vfx.play('text.damage-number', {
            x: ev.x - 10,
            y: clampPopupY(stage, ev.y - 10),
            text: ev.shielded ? `${ev.damage}` : `${ev.damage}`,
            variant: ev.shielded ? 'chip' : ev.crit ? 'crit' : undefined,
            colors: ev.shielded ? '#94a3b8' : ev.crit ? '#fde047' : '#f8fafc',
            scale: ev.crit ? 1.0 : 0.85,
            shake: 0,
            hitstop: 0,
          });
        }
      }
    } else if (ev.kind === 'enemy-kill') {
      stage.vfx.play('explosion.blast', {
        x: ev.x,
        y: ev.y,
        variant: ev.isBoss ? 'huge' : 'plasma',
        element: ev.isBoss ? 'lightning' : 'arcane',
        colors: ev.isBoss ? ['#c084fc', '#38bdf8'] : ev.kindName === 'mortar' ? ['#fb923c', '#fde047'] : ['#f43f5e', '#38bdf8'],
        scale: ev.isBoss ? 1.25 : 0.72,
        shake: ev.isBoss ? 0.65 : 0.18,
        hitstop: ev.isBoss ? 0.04 : 0,
      });
      // Staggered kill score popup cleanly separated from damage numbers
      stage.vfx.play('pickup.coin', {
        x: ev.x + 14,
        y: clampPopupY(stage, ev.y - 26),
        text: `+${ev.score}`,
        variant: ev.isBoss ? 'jackpot' : 'floaty',
        colors: ev.isBoss ? '#fde047' : '#38bdf8',
        scale: ev.isBoss ? 1.1 : 0.86,
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'overdrive') {
      stage.vfx.compose([
        { effect: 'shield.bubble', x: ev.x, y: ev.y, hold: 1.4, colors: '#38bdf8', scale: 0.95 },
        { effect: 'explosion.blast', x: ev.x, y: ev.y, variant: 'plasma', colors: ['#38bdf8', '#c084fc'], scale: 0.9 },
      ]);
      if (ev.targets.length > 0) {
        stage.vfx.sequence(
          ev.targets.map((t, idx) => ({
            effect: 'lightning.strike',
            x: t.x,
            y: t.y,
            colors: ['#38bdf8', '#e0f2fe'],
            scale: 0.88,
            delay: idx * 0.06,
          })),
        );
      }
    } else if (ev.kind === 'telegraph') {
      stage.vfx.play('impact.fracture-countdown', {
        x: ev.x,
        y: ev.y,
        colors: ev.hazardKind === 'warden-strike' ? '#c084fc' : '#fb923c',
        scale: ev.radius / 68,
        speed: 1.6 / Math.max(0.55, ev.duration),
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'hazard-detonate') {
      if (ev.hazardKind === 'warden-strike') {
        stage.vfx.play('lightning.strike', {
          x: ev.x,
          y: ev.y,
          element: 'lightning',
          colors: ['#c084fc', '#f5d0fe'],
          scale: 0.95,
          shake: 0.35,
          hitstop: 0,
        });
      } else {
        stage.vfx.play('explosion.blast', {
          x: ev.x,
          y: ev.y,
          element: 'fire',
          variant: ev.hazardKind === 'mortar-ring' ? 'huge' : 'small',
          scale: ev.hazardKind === 'mortar-ring' ? 0.85 : 0.68,
          shake: 0.32,
          hitstop: 0,
        });
      }
    } else if (ev.kind === 'pickup') {
      if (ev.pickupKind === 'shard') {
        stage.vfx.play('pickup.coin', {
          x: ev.x,
          y: clampPopupY(stage, ev.y - 14),
          text: `+${ev.amount}`,
          variant: 'gem',
          colors: '#38bdf8',
          scale: 0.85,
          shake: 0,
          hitstop: 0,
        });
      } else {
        stage.vfx.play('heal.aura', {
          x: ev.x,
          y: ev.y,
          hold: 1.35,
          colors: '#34d399',
          scale: 0.88,
          shake: 0,
          hitstop: 0,
        });
        stage.vfx.play('text.damage-number', {
          x: ev.x,
          y: clampPopupY(stage, ev.y - 28),
          text: `+${ev.amount}`,
          variant: 'heal',
          colors: '#34d399',
          scale: 0.98,
          shake: 0,
          hitstop: 0,
        });
      }
    } else if (ev.kind === 'hero-hit') {
      stage.vfx.cue(ev.shielded ? 'hit.light' : 'hit.heavy', {
        x: ev.x,
        y: ev.y,
        colors: ev.shielded ? '#67e8f9' : '#f43f5e',
      });
    } else if (ev.kind === 'core-hit') {
      stage.vfx.play('explosion.blast', {
        x: ev.x,
        y: ev.y,
        variant: 'small',
        colors: '#f43f5e',
        scale: 0.72,
        shake: 0.35,
        hitstop: 0,
      });
    } else if (ev.kind === 'portal-open') {
      stage.vfx.play('portal.swirl', {
        x: ev.x,
        y: ev.y,
        hold: 1.55,
        variant: 'vortex',
        colors: ['#c084fc', '#38bdf8'],
        scale: 0.8,
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'wave-clear') {
      stage.vfx.play('heal.aura', {
        x: ev.healX,
        y: ev.healY,
        hold: 1.4,
        variant: 'holy',
        colors: '#34d399',
        scale: 0.95,
        shake: 0,
        hitstop: 0,
      });
    }
  }
}

export function driveGalleryVfxShowcase(
  stage: Stage2D,
  row2Items: readonly { x: number; y: number }[],
  time: number,
): void {
  const p = row2Items;
  if (p.length < 8) return;
  stage.vfx.showcase(
    [
      {
        effect: 'muzzle.pistol-flash',
        x: p[0]!.x - 8,
        y: p[0]!.y,
        options: { variant: 'plasma', colors: '#38bdf8', scale: 0.92, intensity: 1.25 },
      },
      {
        effect: 'slash.arc',
        x: p[1]!.x - 16,
        y: p[1]!.y,
        options: {
          rotation: -0.22,
          scale: 0.72,
          speed: 0.52,
          intensity: 1.4,
          colors: ['#38bdf8', '#e0f2fe'],
          params: { reach: 0.95, width: 0.85 },
        },
      },
      {
        effect: 'impact.hit-spark',
        x: p[2]!.x,
        y: p[2]!.y,
        options: { variant: 'electric', colors: '#fde047', scale: 0.92, intensity: 1.25 },
      },
      {
        effect: 'explosion.blast',
        x: p[3]!.x,
        y: p[3]!.y,
        options: { variant: 'plasma', element: 'fire', colors: ['#fb923c', '#fde047'], scale: 0.56, intensity: 1.25 },
      },
      {
        effect: 'buff.dash-afterimage-streak',
        x: p[4]!.x + 18,
        y: p[4]!.y,
        options: {
          colors: ['#67e8f9', '#e0f2fe'],
          intensity: 1.4,
          scale: 0.78,
          speed: 0.65,
          params: { copyCount: 4, copySize: 1.25 },
        },
      },
      {
        effect: 'impact.fracture-countdown',
        x: p[5]!.x,
        y: p[5]!.y + 4,
        options: { colors: '#fb923c', scale: 0.52, intensity: 1.2 },
      },
      {
        effect: 'lightning.strike',
        x: p[6]!.x,
        y: p[6]!.y + 16,
        options: { element: 'lightning', colors: ['#38bdf8', '#c084fc'], scale: 0.56, speed: 0.7, intensity: 1.45 },
      },
      {
        effect: 'shield.bubble',
        x: p[7]!.x,
        y: p[7]!.y,
        sustained: true,
        options: { variant: 'fortress', colors: '#38bdf8', scale: 0.62, intensity: 1.2 },
      },
    ],
    time,
  );
}
