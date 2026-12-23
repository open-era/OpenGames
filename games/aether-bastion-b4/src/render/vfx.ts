import type { Stage2D } from '@engine/2d';
import type { Handle } from '@engine/vfx';
import type { BastionWorld, SimEvent } from '../sim/types.ts';

export class BastionVfxBridge {
  private shieldHandle: Handle | null = null;
  private healHandle: Handle | null = null;
  private lastPopupAt = new Map<string, number>();
  private lastWorldTime = 0;

  reset(): void {
    if (this.shieldHandle?.alive) this.shieldHandle.stop();
    if (this.healHandle?.alive) this.healHandle.stop();
    this.shieldHandle = null;
    this.healHandle = null;
    this.lastPopupAt.clear();
    this.lastWorldTime = 0;
  }

  syncAndEmit(
    stage: Stage2D,
    world: BastionWorld,
    events: readonly SimEvent[],
    camTop: number,
  ): void {
    if (world.time < this.lastWorldTime) {
      this.reset();
    }
    this.lastWorldTime = world.time;

    const minPopupY = camTop + 62;

    // 1. Track moving player with sustained handles (NEVER leave bubbles floating behind!)
    const p = world.player;
    if (p.shieldTimer > 0) {
      if (!this.shieldHandle || !this.shieldHandle.alive) {
        this.shieldHandle = stage.vfx.play('shield.bubble', {
          x: p.x,
          y: p.y,
          scale: 0.96,
          colors: ['#00f5ff', '#a5f3fc'],
          intensity: 1.05,
        });
      } else {
        this.shieldHandle.moveTo(p.x, p.y);
      }
    } else if (this.shieldHandle) {
      if (this.shieldHandle.alive) this.shieldHandle.stop();
      this.shieldHandle = null;
    }

    if (p.healAuraTimer > 0) {
      if (!this.healHandle || !this.healHandle.alive) {
        this.healHandle = stage.vfx.play('heal.aura', {
          x: p.x,
          y: p.y,
          scale: 0.95,
          colors: ['#10b981', '#a7f3d0'],
          intensity: 1.0,
        });
      } else {
        this.healHandle.moveTo(p.x, p.y);
      }
    } else if (this.healHandle) {
      if (this.healHandle.alive) this.healHandle.stop();
      this.healHandle = null;
    }

    // 2. Process combat & environment SimEvents
    for (const ev of events) {
      switch (ev.type) {
        case 'boltFired':
          stage.vfx.play('muzzle.pistol-flash', {
            x: ev.x,
            y: ev.y,
            rotation: ev.angle,
            scale: 0.72,
            colors: ['#00f5ff', '#ffffff'],
            intensity: 1.0,
            params: { size: 0.85, smoke: 0 },
          });
          break;

        case 'slashSwing':
          stage.vfx.play('slash.arc', {
            x: ev.x,
            y: ev.y,
            rotation: ev.angle,
            scale: 1.02,
            colors: ['#00f5ff', '#ffffff'],
            intensity: 1.4,
            params: { reach: 1.05, width: 0.56 },
          });
          break;

        case 'dashStart':
          stage.vfx.play('buff.dash-afterimage-streak', {
            x: ev.x,
            y: ev.y,
            rotation: ev.angle,
            scale: 0.95,
            colors: ['#67e8f9', '#e0f2fe'],
            intensity: 1.35,
          });
          break;

        case 'overdriveCast':
          for (let i = 0; i < ev.targets.length; i++) {
            const t = ev.targets[i]!;
            stage.vfx.play('lightning.strike', {
              x: t.x,
              y: t.y,
              element: 'lightning',
              scale: 1.05,
              intensity: 1.35,
              colors: ['#38bdf8', '#e0f2fe'],
            });
          }
          break;

        case 'enemyHit': {
          stage.vfx.play('impact.hit-spark', {
            x: ev.x,
            y: ev.y,
            rotation: ev.angle + Math.PI,
            scale: ev.crit ? 0.95 : 0.72,
            colors: ev.shielded ? ['#f59e0b', '#fef3c7'] : ev.crit ? ['#00f5ff', '#ffffff'] : ['#38bdf8', '#e0f2fe'],
            intensity: ev.crit ? 1.25 : 0.95,
          });
          // Skip hit damage text on lethal frame; throttle same target >= 0.12s
          if (!ev.lethal) {
            const last = this.lastPopupAt.get(ev.targetId) ?? -99;
            if (world.time - last >= 0.12) {
              this.lastPopupAt.set(ev.targetId, world.time);
              stage.vfx.play('text.damage-number', {
                x: ev.x - 10,
                y: Math.max(minPopupY, ev.y - 10),
                text: `${ev.damage}`,
                scale: ev.crit ? 0.92 : 0.78,
                colors: ev.shielded ? '#fbbf24' : ev.crit ? '#67e8f9' : '#f8fafc',
                intensity: ev.crit ? 1.15 : 0.9,
              });
            }
          }
          break;
        }

        case 'enemyKilled':
          stage.vfx.play('explosion.blast', {
            x: ev.x,
            y: ev.y,
            element: ev.isBoss ? 'arcane' : 'fire',
            scale: ev.isBoss ? 1.45 : ev.kind === 'brute' ? 1.05 : 0.78,
            colors: ev.isBoss ? ['#d946ef', '#38bdf8'] : ['#fb7185', '#fb923c'],
            intensity: ev.isBoss ? 1.4 : 1.05,
          });
          stage.vfx.play('text.damage-number', {
            x: ev.x + 14,
            y: Math.max(minPopupY, ev.y - 26),
            text: `+${ev.score}`,
            scale: ev.isBoss ? 1.08 : 0.86,
            colors: ev.isBoss ? '#f0abfc' : '#fde047',
            intensity: 1.05,
          });
          break;

        case 'playerHit':
          stage.vfx.play('impact.hit-spark', {
            x: ev.x,
            y: ev.y,
            scale: 0.9,
            colors: ev.shielded ? ['#00f5ff', '#ffffff'] : ['#f43f5e', '#fecdd3'],
            intensity: 1.15,
          });
          if (!ev.shielded && ev.damage > 0) {
            stage.vfx.play('text.damage-number', {
              x: ev.x - 12,
              y: Math.max(minPopupY, ev.y - 22),
              text: `-${ev.damage}`,
              scale: 0.9,
              colors: '#fb7185',
              intensity: 1.1,
            });
          }
          break;

        case 'coreHit':
          stage.vfx.play('impact.hit-spark', {
            x: ev.x,
            y: ev.y,
            scale: 1.05,
            colors: ['#f59e0b', '#fef08a'],
            intensity: 1.25,
          });
          break;

        case 'hazardSpawn':
          stage.vfx.play('impact.fracture-countdown', {
            x: ev.x,
            y: ev.y,
            scale: ev.radius / 52,
            speed: Math.max(0.8, 1.55 / Math.max(0.58, ev.duration)),
            colors: ['#fb923c', '#ef4444'],
            intensity: 1.15,
          });
          break;

        case 'hazardExplode':
          stage.vfx.play('explosion.blast', {
            x: ev.x,
            y: ev.y,
            element: 'fire',
            scale: Math.max(0.7, ev.radius / 56),
            colors: ['#fb923c', '#ef4444'],
            intensity: 1.15,
          });
          break;

        case 'portalOpen':
          stage.vfx.play('portal.swirl', {
            x: ev.x,
            y: ev.y,
            hold: ev.duration,
            scale: ev.isBoss ? 1.18 : 0.78,
            colors: ev.isBoss ? ['#c084fc', '#f43f5e'] : ['#a855f7', '#38bdf8'],
            intensity: ev.isBoss ? 1.3 : 1.0,
          });
          break;

        case 'pickupCollected':
          if (ev.kind === 'shard') {
            stage.vfx.play('pickup.coin', {
              x: ev.x,
              y: Math.max(minPopupY, ev.y - 6),
              text: `+${ev.value}`,
              scale: 0.84,
              colors: ['#00f5ff', '#fde047'],
              intensity: 1.0,
            });
          } else {
            stage.vfx.play('text.damage-number', {
              x: ev.x,
              y: Math.max(minPopupY, ev.y - 28),
              text: `+${ev.healAmount} HP`,
              scale: 0.95,
              colors: '#34d399',
              intensity: 1.1,
            });
          }
          break;

        case 'waveClear':
          stage.vfx.play('heal.aura', {
            x: world.core.x,
            y: world.core.y,
            hold: 1.1,
            scale: 1.25,
            colors: ['#22d3ee', '#a5f3fc'],
            intensity: 1.1,
          });
          break;

        default:
          break;
      }
    }
  }
}

export interface GalleryVfxPedestal {
  readonly label: string;
  readonly x: number;
  readonly y: number;
}

export function renderGalleryVfxPedestals(
  stage: Stage2D,
  pedestals: readonly GalleryVfxPedestal[],
  time: number,
): void {
  const [p0, p1, p2, p3, p4, p5, p6, p7] = pedestals;
  if (!p0 || !p1 || !p2 || !p3 || !p4 || !p5 || !p6 || !p7) return;

  // OMIT `period` so StageVfx automatically runs its optimal 3-overlap peak cadence!
  stage.vfx.showcase(
    [
      {
        effect: 'muzzle.pistol-flash',
        x: p0.x - 8,
        y: p0.y,
        options: { scale: 0.92, colors: ['#00f5ff', '#ffffff'], intensity: 1.35 },
      },
      {
        effect: 'slash.arc',
        x: p1.x - 14,
        y: p1.y,
        options: {
          speed: 1,
          scale: 0.88,
          intensity: 1.5,
          rotation: -0.25,
          colors: ['#00f5ff', '#ffffff'],
          params: { reach: 1.0, width: 0.55 },
        },
      },
      {
        effect: 'buff.dash-afterimage-streak',
        x: p2.x + 16,
        y: p2.y,
        options: {
          scale: 0.88,
          intensity: 1.4,
          colors: ['#67e8f9', '#e0f2fe'],
        },
      },
      {
        effect: 'impact.fracture-countdown',
        x: p3.x,
        y: p3.y,
        options: {
          scale: 0.60,
          colors: ['#fb923c', '#ef4444'],
          intensity: 1.25,
        },
      },
      {
        effect: 'explosion.blast',
        x: p4.x,
        y: p4.y,
        options: {
          element: 'fire',
          scale: 0.78,
          intensity: 1.25,
        },
      },
      {
        effect: 'lightning.strike',
        x: p5.x,
        y: p5.y + 22,
        options: {
          element: 'lightning',
          scale: 0.88,
          colors: ['#38bdf8', '#e0f2fe'],
          intensity: 1.45,
          params: { height: 2.5, forks: 3, width: 1.35, afterglow: 1.4 },
        },
      },
      {
        effect: 'shield.bubble',
        x: p6.x,
        y: p6.y,
        sustained: true,
        options: {
          scale: 0.76,
          colors: ['#00f5ff', '#a5f3fc'],
          intensity: 1.1,
        },
      },
      {
        effect: 'portal.swirl',
        x: p7.x,
        y: p7.y,
        sustained: true,
        options: {
          scale: 0.74,
          colors: ['#c084fc', '#f43f5e'],
          intensity: 1.15,
        },
      },
    ],
    time,
  );
}
