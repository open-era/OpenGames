import type { Stage2D } from '@engine/2d';
import type { Handle } from '@engine/vfx';
import type { SimEvent, WorldState } from '../sim/types';

export interface VfxBridge {
  shieldHandle: Handle | null;
  mendHandle: Handle | null;
  lastHitPopupAt: Map<number, number>;
  lastWorldTime: number;
}

export function createVfxBridge(): VfxBridge {
  return {
    shieldHandle: null,
    mendHandle: null,
    lastHitPopupAt: new Map(),
    lastWorldTime: -1,
  };
}

export function resetVfxBridge(bridge: VfxBridge): void {
  if (bridge.shieldHandle?.alive) bridge.shieldHandle.stop();
  if (bridge.mendHandle?.alive) bridge.mendHandle.stop();
  bridge.shieldHandle = null;
  bridge.mendHandle = null;
  bridge.lastHitPopupAt.clear();
  bridge.lastWorldTime = -1;
}

export function syncAndEmitVfx(
  stage: Stage2D,
  bridge: VfxBridge,
  world: WorldState,
  events: readonly SimEvent[],
): void {
  // Cleanly reset sustained handles across restarts or scene switches
  if (world.time < bridge.lastWorldTime) {
    resetVfxBridge(bridge);
  }
  bridge.lastWorldTime = world.time;

  const camTop = stage.camera.y - stage.camera.height * 0.5 / Math.max(0.1, stage.camera.zoom);
  const clampPopupY = (y: number): number => Math.max(camTop + 62, y);

  // Sync sustained Aegis Shield bubble to moving player
  if (world.player.shieldTimer > 0 && world.outcome === 'playing') {
    if (!bridge.shieldHandle || !bridge.shieldHandle.alive) {
      bridge.shieldHandle = stage.vfx.play('shield.bubble', {
        x: world.player.x,
        y: world.player.y,
        scale: 1.05,
        colors: ['#00f5ff', '#bae6fd'],
        intensity: 1.15,
      });
    } else {
      bridge.shieldHandle.moveTo(world.player.x, world.player.y);
    }
  } else if (bridge.shieldHandle?.alive) {
    bridge.shieldHandle.stop();
    bridge.shieldHandle = null;
  }

  // Sync sustained Mend Heal Aura to moving player
  if (world.player.mendTimer > 0 && world.outcome === 'playing') {
    if (!bridge.mendHandle || !bridge.mendHandle.alive) {
      bridge.mendHandle = stage.vfx.play('heal.aura', {
        x: world.player.x,
        y: world.player.y,
        scale: 1.05,
        colors: ['#34d399', '#d1fae5'],
        intensity: 1.2,
      });
    } else {
      bridge.mendHandle.moveTo(world.player.x, world.player.y);
    }
  } else if (bridge.mendHandle?.alive) {
    bridge.mendHandle.stop();
    bridge.mendHandle = null;
  }

  // Dispatch one-shot combat & world OpenVFX from simulation events
  for (const ev of events) {
    switch (ev.type) {
      case 'muzzle':
        stage.vfx.play('muzzle.pistol-flash', {
          x: ev.x,
          y: ev.y,
          rotation: ev.angle,
          variant: 'plasma',
          scale: 0.72,
          colors: ['#00f5ff', '#ffffff'],
          intensity: 1.1,
          shake: 0,
        });
        break;

      case 'slash':
        stage.vfx.play('slash.arc', {
          x: ev.x,
          y: ev.y,
          rotation: ev.angle,
          scale: 1.05,
          intensity: 1.5,
          colors: ['#00f5ff', '#ffffff'],
          params: { reach: 1.08, width: 0.56 },
        });
        break;

      case 'hit': {
        stage.vfx.play('impact.hit-spark', {
          x: ev.x,
          y: ev.y,
          rotation: ev.angle,
          scale: ev.crit ? 0.92 : 0.7,
          colors: ev.crit ? ['#ffd84a', '#ffffff'] : ['#38bdf8', '#ffffff'],
          intensity: ev.crit ? 1.25 : 0.95,
          shake: 0,
        });
        // Skip duplicate damage number on lethal frame & throttle same-target >= 0.12s
        const prev = bridge.lastHitPopupAt.get(ev.targetId) ?? -10;
        if (!ev.lethal && world.time - prev >= 0.12) {
          bridge.lastHitPopupAt.set(ev.targetId, world.time);
          stage.vfx.play('text.damage-number', {
            x: ev.x - 10,
            y: clampPopupY(ev.y - 10),
            text: `${ev.damage}`,
            scale: ev.crit ? 1.02 : 0.86,
            colors: ev.crit ? ['#ffd84a', '#ffffff'] : ['#e0f2fe', '#38bdf8'],
            intensity: ev.crit ? 1.25 : 0.95,
            shake: 0,
          });
        }
        break;
      }

      case 'kill':
        stage.vfx.play('pickup.coin', {
          x: ev.x + 14,
          y: clampPopupY(ev.y - 26),
          text: `+${ev.score}`,
          scale: ev.kind === 'warden' ? 1.2 : 0.88,
          colors: ev.kind === 'warden' ? ['#e879f9', '#ffd84a'] : ['#ffd84a', '#fffbeb'],
          intensity: 1.1,
          shake: 0,
        });
        break;

      case 'explosion':
        stage.vfx.play('explosion.blast', {
          x: ev.x,
          y: ev.y,
          element: ev.isBoss ? 'arcane' : 'fire',
          scale: ev.scale,
          colors: ev.isBoss ? ['#c084fc', '#f472b6'] : ['#fb923c', '#ff3b6b'],
          intensity: ev.isBoss ? 1.3 : 1.05,
        });
        break;

      case 'dash':
        stage.vfx.play('buff.dash-afterimage-streak', {
          x: ev.x,
          y: ev.y,
          rotation: ev.angle,
          scale: 1.0,
          intensity: 1.4,
          colors: ['#67e8f9', '#e0f2fe'],
        });
        break;

      case 'telegraph':
        stage.vfx.play('impact.fracture-countdown', {
          x: ev.x,
          y: ev.y,
          scale: ev.radius / 46,
          speed: 1.6 / Math.max(0.55, ev.duration),
          colors: ev.kind === 'boss_ring' ? ['#c084fc', '#f472b6'] : ['#fb923c', '#ff3b6b'],
          intensity: 1.15,
          shake: 0,
        });
        break;

      case 'pickup_shard':
        stage.vfx.play('pickup.coin', {
          x: ev.x,
          y: clampPopupY(ev.y - 16),
          text: ev.text,
          scale: 0.84,
          colors: ['#ffd84a', '#fffbeb'],
          intensity: 1.05,
          shake: 0,
        });
        break;

      case 'pickup_mend':
        stage.vfx.play('text.damage-number', {
          x: ev.x,
          y: clampPopupY(ev.y - 28),
          text: `+${ev.amount} HP`,
          scale: 0.95,
          colors: ['#34d399', '#d1fae5'],
          intensity: 1.1,
          shake: 0,
        });
        break;

      case 'overdrive_lightning':
        stage.vfx.sequence([
          {
            effect: 'lightning.strike',
            x: ev.x,
            y: ev.y,
            delay: ev.index * 0.06,
            scale: 1.08,
            colors: ['#38bdf8', '#ffffff'],
            intensity: 1.35,
          },
        ]);
        break;

      case 'portal_open':
        stage.vfx.play('portal.swirl', {
          x: ev.x,
          y: ev.y,
          hold: 0.72,
          scale: 0.82,
          colors: ['#a855f7', '#ec4899'],
          intensity: 1.1,
          shake: 0,
        });
        break;

      case 'player_hurt':
      case 'core_hurt':
        stage.vfx.play('impact.hit-spark', {
          x: ev.x,
          y: ev.y,
          scale: 0.95,
          colors: ['#ff3b6b', '#ffffff'],
          intensity: 1.3,
        });
        break;

      default:
        break;
    }
  }
}
