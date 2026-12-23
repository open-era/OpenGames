import type { Stage2D } from '@engine/2d';
import type { AetherEvent, AetherWorld } from '../sim/types.ts';
import { getHeroBarrelTip } from './actors.ts';
import { GALLERY_LAYOUT } from './terrain.ts';

export class BastionVfxController {
  private readonly activePortals = new Set<string>();

  syncTrackedAuras(stage: Stage2D, world: AetherWorld): void {
    const h = world.hero;

    // Engine-managed tracking auras: auto start, moveTo every frame, stop & clear on restart!
    stage.vfx.track('hero-shield', 'shield.bubble', h.x, h.y, h.shieldTimer > 0, {
      scale: 0.94,
      colors: ['#00f5ff', '#bae6fd'],
      params: { radius: 1.48, rim: 1.05 },
    });

    stage.vfx.track('hero-heal', 'heal.aura', h.x, h.y, h.healAuraTimer > 0, {
      scale: 0.88,
      colors: ['#34d399', '#a7f3d0'],
      params: { radius: 1.32 },
    });

    // Track live spawn portals with portal.swirl and cleanly deactivate finished portals
    const liveIds = new Set<string>();
    for (const portal of world.portals) {
      liveIds.add(portal.id);
      this.activePortals.add(portal.id);
      stage.vfx.track(portal.id, 'portal.swirl', portal.x, portal.y, true, {
        scale: portal.kind === 'warden' ? 1.15 : 0.78,
        colors: portal.kind === 'warden' ? ['#c084fc', '#f5b731'] : ['#ff3366', '#fb7185'],
      });
    }
    for (const id of this.activePortals) {
      if (!liveIds.has(id)) {
        stage.vfx.track(id, 'portal.swirl', 0, 0, false);
        this.activePortals.delete(id);
      }
    }
  }

  processEvents(
    stage: Stage2D,
    world: AetherWorld,
    events: readonly AetherEvent[],
    camTopY: number,
  ): void {
    const hudSafeY = camTopY + 88;
    const tip = getHeroBarrelTip(world.hero);

    for (const ev of events) {
      switch (ev.type) {
        case 'boltFired':
          stage.vfx.play('muzzle.pistol-flash', {
            x: tip.x,
            y: tip.y,
            rotation: ev.angle,
            variant: 'plasma',
            scale: 0.74,
            colors: ['#00f5ff', '#ffffff'],
          });
          break;

        case 'slash':
          stage.vfx.play('slash.arc', {
            x: ev.x,
            y: ev.y,
            rotation: ev.angle,
            scale: 1.16,
            intensity: 1.4,
            colors: ['#00f5ff', '#ffffff'],
            params: { reach: 1.12, width: 0.58 },
          });
          break;

        case 'dash':
          stage.vfx.play('buff.dash-afterimage-streak', {
            x: ev.x,
            y: ev.y,
            rotation: ev.angle,
            scale: 0.96,
            intensity: 1.38,
            colors: ['#67e8f9', '#e0f2fe'],
          });
          break;

        case 'hit':
          stage.vfx.play('impact.hit-spark', {
            x: ev.x,
            y: ev.y,
            rotation: ev.angle,
            scale: ev.crit ? 0.92 : 0.72,
            colors: ev.shielded ? '#ffd84a' : '#00f5ff',
          });
          if (!ev.lethal) {
            stage.vfx.popup(ev.shielded ? `${ev.damage}` : `-${ev.damage}`, ev.x, ev.y - 16, {
              targetKey: ev.targetId,
              throttleSec: 0.11,
              minY: hudSafeY,
              scatter: 18,
              colors: ev.shielded ? '#ffd84a' : ev.crit ? '#67e8f9' : '#f8fafc',
              scale: ev.crit ? 1.02 : 0.84,
            });
          }
          break;

        case 'enemyKilled':
          stage.vfx.play('explosion.blast', {
            x: ev.x,
            y: ev.y,
            scale: ev.kind === 'warden' ? 1.35 : ev.kind === 'brute' ? 0.92 : 0.68,
            element: ev.kind === 'warden' ? 'arcane' : 'fire',
            colors: ev.kind === 'warden' ? ['#c084fc', '#f5d0fe'] : undefined,
          });
          stage.vfx.popup(`+${ev.score}`, ev.x, ev.y - 18, {
            targetKey: ev.id,
            throttleSec: 0.05,
            minY: hudSafeY,
            scatter: 22,
            colors: '#ffd84a',
            scale: ev.kind === 'warden' ? 1.24 : 0.94,
          });
          break;

        case 'hazardTelegraph':
          stage.vfx.play('impact.fracture-countdown', {
            x: ev.x,
            y: ev.y,
            scale: Math.max(0.7, ev.radius / 40),
            speed: 1.6 / Math.max(0.45, ev.duration),
            colors: ev.kind === 'rift' ? ['#c084fc', '#f472b6'] : ['#ff5e3a', '#ffd166'],
          });
          break;

        case 'hazardImpact':
          stage.vfx.play('explosion.blast', {
            x: ev.x,
            y: ev.y,
            scale: 0.94,
            element: ev.kind === 'rift' ? 'arcane' : 'fire',
          });
          break;

        case 'pickup':
          if (ev.kind === 'shard') {
            stage.vfx.play('pickup.coin', {
              x: ev.x,
              y: ev.y,
              text: `+${ev.value}`,
              scale: 0.84,
              colors: ['#ffd84a', '#fef08a'],
            });
          } else {
            stage.vfx.popup(`+${ev.value} HP`, ev.x, ev.y - 16, {
              targetKey: 'hero-mend',
              throttleSec: 0.16,
              minY: hudSafeY,
              scatter: 14,
              colors: '#34d399',
              scale: 0.96,
            });
          }
          break;

        case 'overdrive': {
          // Moderate lightning intensity keeps dark obsidian contrast crisp during storms
          const steps = ev.targets.map((t, idx) => ({
            effect: 'lightning.strike',
            x: t.x,
            y: t.y,
            delay: idx * 0.06,
            scale: 0.92,
            intensity: 1.05,
            colors: ['#38bdf8', '#e0f2fe'],
            params: { afterglow: 0.35, pool: 0.42 },
          }));
          stage.vfx.sequence([
            {
              effect: 'explosion.blast',
              x: ev.x,
              y: ev.y,
              delay: 0,
              scale: 0.88,
              intensity: 0.95,
              colors: ['#00f5ff', '#bae6fd'],
            },
            ...steps,
          ]);
          for (const t of ev.targets) {
            stage.vfx.popup(`-${t.damage}`, t.x, t.y - 22, {
              targetKey: `storm-${t.id}`,
              throttleSec: 0.05,
              minY: hudSafeY,
              scatter: 20,
              colors: '#67e8f9',
              scale: 1.08,
            });
          }
          break;
        }

        case 'heroHit':
          stage.vfx.play('impact.hit-spark', {
            x: ev.x,
            y: ev.y,
            scale: 0.85,
            colors: ev.shielded ? '#67e8f9' : '#ff3366',
          });
          stage.vfx.popup(`-${ev.damage}`, ev.x, ev.y - 20, {
            targetKey: 'hero-dmg',
            throttleSec: 0.16,
            minY: hudSafeY,
            scatter: 14,
            colors: ev.shielded ? '#67e8f9' : '#fb7185',
            scale: 0.95,
          });
          break;

        case 'coreHit':
          stage.vfx.play('impact.hit-spark', {
            x: ev.x,
            y: ev.y,
            scale: 1.0,
            colors: '#fb7185',
          });
          stage.vfx.popup(`-${ev.damage}`, ev.x, ev.y - 28, {
            targetKey: 'core-dmg',
            throttleSec: 0.2,
            minY: hudSafeY,
            scatter: 16,
            colors: '#fb7185',
            scale: 1.0,
          });
          break;

        default:
          break;
      }
    }
  }

  renderGalleryShowcase(stage: Stage2D, time: number): void {
    const s = GALLERY_LAYOUT.vfxSlots;
    // Omit `period` so StageVfx automatically applies peak pre-roll & non-overlapping text cadence!
    stage.vfx.showcase(
      [
        {
          effect: 'muzzle.pistol-flash',
          x: s[0]!.x - 8,
          y: s[0]!.y,
          options: { variant: 'plasma', scale: 0.92, colors: ['#00f5ff', '#ffffff'] },
        },
        {
          effect: 'slash.arc',
          x: s[1]!.x - 12,
          y: s[1]!.y,
          options: {
            rotation: -0.22,
            scale: 0.92,
            intensity: 1.5,
            colors: ['#00f5ff', '#ffffff'],
            params: { reach: 1.0, width: 0.55 },
          },
        },
        {
          effect: 'explosion.blast',
          x: s[2]!.x,
          y: s[2]!.y,
          options: { scale: 0.68, element: 'fire' },
        },
        {
          effect: 'impact.hit-spark',
          x: s[2]!.x + 12,
          y: s[2]!.y - 10,
          options: { scale: 0.85, colors: '#ffd84a' },
        },
        {
          effect: 'buff.dash-afterimage-streak',
          x: s[3]!.x + 16,
          y: s[3]!.y,
          options: { scale: 0.86, intensity: 1.4, colors: ['#67e8f9', '#e0f2fe'] },
        },
        {
          effect: 'impact.fracture-countdown',
          x: s[4]!.x,
          y: s[4]!.y,
          options: { scale: 0.78, colors: ['#ff5e3a', '#ffd166'] },
        },
        {
          effect: 'lightning.strike',
          x: s[5]!.x,
          y: s[5]!.y + 8,
          options: { scale: 0.72, intensity: 1.05, element: 'lightning', params: { afterglow: 0.35 } },
        },
        {
          effect: 'shield.bubble',
          x: s[6]!.x,
          y: s[6]!.y,
          sustained: true,
          options: { scale: 0.76, colors: ['#00f5ff', '#bae6fd'] },
        },
        {
          effect: 'heal.aura',
          x: s[6]!.x,
          y: s[6]!.y + 4,
          sustained: true,
          options: { scale: 0.76, colors: ['#34d399', '#a7f3d0'] },
        },
        {
          effect: 'portal.swirl',
          x: s[7]!.x,
          y: s[7]!.y + 4,
          sustained: true,
          options: { scale: 0.68, colors: ['#c084fc', '#ff3366'] },
        },
        {
          effect: 'pickup.coin',
          x: s[7]!.x,
          y: s[7]!.y - 10,
          options: { scale: 0.78, text: '+25', colors: ['#ffd84a', '#fef08a'] },
        },
      ],
      time,
    );
  }
}
