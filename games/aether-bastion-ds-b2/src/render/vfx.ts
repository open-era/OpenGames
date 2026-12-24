import type { Stage2D } from '@engine/2d';
import {
  FX,
  GALLERY_ROW1,
  GALLERY_ROW1_Y,
  GALLERY_ROW2,
  GALLERY_ROW2_Y,
  gallerySpot,
} from '../content/catalog.ts';
import type { AetherEvent, AetherWorld } from '../sim/types.ts';

export interface HudSafeArea {
  readonly camTop: number;
  readonly hudSafeY: number;
}

/** Fire one-shot OpenVFX from simulation events. Never draws physics projectile bodies here. */
export function playEventVfx(
  stage: Stage2D,
  w: AetherWorld,
  events: readonly AetherEvent[],
  safe: HudSafeArea,
): void {
  const h = w.hero;
  for (const ev of events) {
    switch (ev.kind) {
      case 'shoot': {
        stage.vfx.play('muzzle.pistol-flash', {
          x: ev.x,
          y: ev.y,
          rotation: ev.angle,
          colors: [FX.cyan, FX.cyanBright],
          scale: 0.62,
          intensity: 1.05,
          shake: 0,
          hitstop: 0,
        });
        break;
      }
      case 'slash': {
        stage.vfx.play('slash.arc', {
          x: ev.x + Math.cos(ev.angle) * 20,
          y: ev.y + Math.sin(ev.angle) * 20,
          rotation: ev.angle,
          colors: [FX.cyanBright, FX.cyan],
          scale: 0.96,
          intensity: 1.2,
          shake: 0,
          hitstop: 0,
        });
        break;
      }
      case 'hit': {
        if (ev.lethal) {
          // Kill frame: let the death explosion own the beat.
          break;
        }
        stage.vfx.play('impact.hit-spark', {
          x: ev.x,
          y: ev.y,
          rotation: ev.angle,
          colors: ev.shield ? [FX.gold, FX.orange] : ev.heavy ? [FX.cyanBright, FX.violet] : [FX.cyan, FX.cyanBright],
          scale: ev.heavy ? 1.05 : 0.72,
          intensity: ev.heavy ? 1.35 : 1.0,
          shake: 0,
          hitstop: 0,
        });
        stage.vfx.popup(`-${ev.amount}`, ev.x, ev.y - 14, {
          targetKey: ev.targetId,
          throttleSec: 0.11,
          minY: safe.hudSafeY,
          scatter: 18,
          colors: ev.heavy ? FX.cyanBright : FX.gold,
        });
        break;
      }
      case 'kill': {
        const big = ev.boss || ev.enemyKind === 'mortar';
        stage.vfx.play('explosion.blast', {
          x: ev.x,
          y: ev.y,
          element: ev.boss ? 'lightning' : ev.enemyKind === 'sentinel' ? 'holy' : 'fire',
          colors: ev.boss ? [FX.violet, FX.cyan, FX.white] : ev.enemyKind === 'wisp' ? [FX.magenta, FX.violet] : [FX.orange, FX.gold],
          scale: ev.boss ? 1.85 : big ? 1.15 : 0.72,
          intensity: ev.boss ? 1.5 : 1.05,
          shake: ev.boss ? 0.9 : 0.12,
          hitstop: ev.boss ? 0.12 : 0.02,
        });
        stage.vfx.popup(`+${ev.score}`, ev.x, ev.y - 20, {
          targetKey: `kill_${ev.id}`,
          throttleSec: 0.05,
          minY: safe.hudSafeY,
          scatter: 14,
          colors: FX.gold,
        });
        break;
      }
      case 'dash': {
        stage.vfx.play('buff.dash-afterimage-streak', {
          x: ev.x - Math.cos(ev.angle) * 26,
          y: ev.y - Math.sin(ev.angle) * 26,
          rotation: ev.angle,
          colors: [FX.cyan, FX.cyanBright, FX.violet],
          scale: 0.9,
          intensity: 1.35,
          shake: 0,
          hitstop: 0,
        });
        break;
      }
      case 'overdrive': {
        for (const t of ev.targets) {
          stage.vfx.play('lightning.strike', {
            x: t.x,
            y: t.y,
            element: 'lightning',
            colors: [FX.cyanBright, FX.cyan, FX.violet],
            scale: 0.86,
            intensity: 1.05,
            flash: 0.35,
            shake: 0.18,
            hitstop: 0.03,
          });
        }
        if (ev.targets.length === 0) {
          stage.vfx.play('lightning.strike', {
            x: ev.x + 30,
            y: ev.y - 10,
            element: 'lightning',
            colors: [FX.cyanBright, FX.cyan],
            scale: 0.7,
            intensity: 1.0,
            flash: 0.35,
          });
        }
        break;
      }
      case 'shield-zap': {
        stage.vfx.play('impact.hit-spark', {
          x: ev.x,
          y: ev.y,
          rotation: ev.angle,
          colors: [FX.cyanBright, FX.violet],
          scale: 0.7,
          intensity: 1.15,
          shake: 0,
          hitstop: 0,
        });
        break;
      }
      case 'shield-block': {
        stage.vfx.play('impact.hit-spark', {
          x: ev.x,
          y: ev.y,
          colors: [FX.cyanBright, FX.white],
          scale: 0.55,
          intensity: 1.1,
          shake: 0,
          hitstop: 0,
        });
        break;
      }
      case 'pickup': {
        stage.vfx.play('pickup.coin', {
          x: ev.x,
          y: ev.y - 6,
          text: ev.pickupKind === 'mote' ? `+${ev.points}` : ev.pickupKind === 'heal' ? 'HEAL' : 'SURGE',
          colors: ev.pickupKind === 'mote' ? [FX.gold, FX.gold] : ev.pickupKind === 'heal' ? [FX.green, FX.green] : [FX.violet, FX.cyan],
          scale: ev.pickupKind === 'mote' ? 0.68 : 0.85,
          intensity: 1.0,
          shake: 0,
          hitstop: 0,
        });
        break;
      }
      case 'lightning-impact': {
        stage.vfx.play('lightning.strike', {
          x: ev.x,
          y: ev.y,
          element: 'lightning',
          colors: [FX.red, FX.orange, FX.gold],
          scale: 0.8,
          intensity: 0.95,
          flash: 0.3,
          shake: 0.14,
        });
        break;
      }
      case 'explode': {
        if (ev.hazardKind === 'storm') break; // lightning-impact handles storm
        const big = ev.hazardKind === 'nova';
        stage.vfx.play('explosion.blast', {
          x: ev.x,
          y: ev.y,
          element: big ? 'arcane' : 'fire',
          colors: big ? [FX.magenta, FX.violet, FX.cyan] : [FX.orange, FX.red, FX.gold],
          scale: big ? 1.15 : 0.88,
          intensity: big ? 1.3 : 1.0,
          shake: big ? 0.5 : 0.22,
          hitstop: big ? 0.05 : 0.02,
        });
        break;
      }
      case 'portal': {
        stage.vfx.play('portal.swirl', {
          x: ev.x,
          y: ev.y,
          colors: [FX.violet, FX.magenta],
          scale: 0.72,
          intensity: 0.95,
          hold: 0.5,
          shake: 0,
          hitstop: 0,
        });
        break;
      }
      case 'enemy-shoot': {
        stage.vfx.play('muzzle.pistol-flash', {
          x: ev.x + Math.cos(ev.angle) * 22,
          y: ev.y + Math.sin(ev.angle) * 22,
          rotation: ev.angle,
          colors: ev.boss ? [FX.violet, FX.magenta] : [FX.orange, FX.gold],
          scale: ev.boss ? 0.9 : 0.68,
          intensity: 1.0,
          shake: 0,
          hitstop: 0,
        });
        break;
      }
      case 'heal': {
        stage.vfx.popup(`+${ev.amount}`, ev.x, ev.y - 18, {
          targetKey: 'core-heal',
          throttleSec: 0.2,
          minY: safe.hudSafeY,
          scatter: 12,
          colors: FX.green,
        });
        break;
      }
      case 'hero-hurt': {
        stage.vfx.popup(`-${ev.amount}`, h.x, h.y - 22, {
          targetKey: 'player',
          throttleSec: 0.16,
          minY: safe.hudSafeY,
          scatter: 16,
          colors: FX.red,
        });
        break;
      }
      case 'wave': {
        if (ev.boss) {
          stage.vfx.play('portal.swirl', {
            x: 480,
            y: 200,
            colors: [FX.violet, FX.cyan],
            scale: 1.5,
            intensity: 1.2,
            hold: 0.9,
            shake: 0.3,
            hitstop: 0,
          });
        }
        break;
      }
      case 'victory': {
        stage.vfx.play('explosion.blast', {
          x: ev.x,
          y: ev.y,
          element: 'holy',
          colors: [FX.cyanBright, FX.gold, FX.white],
          scale: 1.8,
          intensity: 1.3,
          shake: 0.5,
          hitstop: 0,
        });
        break;
      }
      case 'gameover': {
        stage.vfx.play('explosion.blast', {
          x: ev.x,
          y: ev.y,
          element: 'fire',
          colors: [FX.red, FX.orange],
          scale: 1.4,
          intensity: 1.1,
          shake: 0.7,
          hitstop: 0,
        });
        break;
      }
      default:
        break;
    }
  }
}

/** Engine-managed sustained auras bound to actor coordinates. */
export function updateTrackedAuras(stage: Stage2D, w: AetherWorld): void {
  const h = w.hero;
  const playing = w.outcome === 'playing';
  stage.vfx.track('aether-shield', 'shield.bubble', h.x, h.y, playing && h.shieldTimer > 0, {
    z: 0,
    scale: 0.86,
    colors: [FX.cyan, FX.cyanBright],
  });
  stage.vfx.track('aether-heal', 'heal.aura', h.x, h.y + 8, playing && h.healTimer > 0, {
    z: 0,
    scale: 0.8,
    colors: [FX.green, FX.cyanBright],
  });
}

/** Row 2 studio VFX pedestals; includes the row-2 plinths behind each effect. */
export function drawGalleryVfx(stage: Stage2D, frameTime: number): void {
  const y = GALLERY_ROW2_Y - 6;
  const x = (key: string): number => gallerySpot(GALLERY_ROW2, key);
  stage.vfx.showcase(
    [
      {
        effect: 'muzzle.pistol-flash',
        x: x('muzzle') - 6,
        y,
        options: { rotation: 0, scale: 0.9, colors: [FX.cyan, FX.cyanBright] },
      },
      {
        effect: 'slash.arc',
        x: x('slash') - 14,
        y,
        options: { rotation: -0.25, scale: 0.78, colors: [FX.cyanBright, FX.cyan] },
      },
      {
        effect: 'impact.hit-spark',
        x: x('spark'),
        y,
        options: { rotation: -0.4, scale: 0.95, colors: [FX.violet, FX.cyanBright] },
      },
      {
        effect: 'impact.fracture-countdown',
        x: x('countdown'),
        y: y + 6,
        options: { scale: 0.56, colors: [FX.orange, FX.gold] },
      },
      {
        effect: 'explosion.blast',
        x: x('blast'),
        y,
        options: { scale: 0.6, element: 'arcane', colors: [FX.violet, FX.cyan] },
      },
      {
        effect: 'buff.dash-afterimage-streak',
        x: x('dash') + 16,
        y,
        options: { rotation: 0, scale: 0.9, colors: [FX.cyan, FX.cyanBright], intensity: 1.4 },
      },
      {
        effect: 'lightning.strike',
        x: x('lightning'),
        y: y + 10,
        options: { scale: 0.7, element: 'lightning', colors: [FX.cyanBright, FX.violet], intensity: 1.1 },
      },
      {
        effect: 'shield.bubble',
        x: x('shield'),
        y,
        sustained: true,
        options: { scale: 0.78, colors: [FX.cyan, FX.cyanBright] },
      },
    ],
    frameTime,
  );
}

/** Labels for the two gallery rows, drawn after VFX/bodies. */
export function drawGalleryLabels(stage: Stage2D): void {
  const style = {
    size: 14,
    weight: 800,
    color: '#e6fbff',
    outlineColor: 'rgba(4, 7, 18, 0.92)',
    outlineWidth: 3.5,
  } as const;
  const row1: readonly [string, string][] = [
    ['hero', 'ARCANE VANGUARD'],
    ['wisp', 'SWARM WISP'],
    ['sentinel', 'SHIELDED SENTINEL'],
    ['mortar', 'MORTAR BRUTE'],
    ['boss', 'STORM WARDEN'],
    ['core', 'SANCTUARY CORE'],
    ['pickups', 'AETHER PICKUPS'],
  ];
  for (const [key, label] of row1) {
    stage.text.drawWorldText(gallerySpot(GALLERY_ROW1, key), GALLERY_ROW1_Y + 44, label, style);
  }
  stage.text.drawWorldText(480, 92, 'ROW 1 · BASTION ROSTER', {
    size: 16,
    weight: 900,
    color: '#35f2ff',
    outlineColor: 'rgba(4, 7, 18, 0.92)',
    outlineWidth: 4,
  });
  const row2: readonly [string, string][] = [
    ['muzzle', 'ARCANE MUZZLE'],
    ['slash', 'BLADE SLASH'],
    ['spark', 'HIT SPARK'],
    ['countdown', 'MORTAR TELEGRAPH'],
    ['blast', 'AETHER BLAST'],
    ['dash', 'PHASE DASH'],
    ['lightning', 'OVERDRIVE STRIKE'],
    ['shield', 'TRACKING SHIELD'],
  ];
  for (const [key, label] of row2) {
    stage.text.drawWorldText(gallerySpot(GALLERY_ROW2, key), GALLERY_ROW2_Y + 62, label, style);
  }
  stage.text.drawWorldText(480, 348, 'ROW 2 · OPENVFX STUDIO', {
    size: 16,
    weight: 900,
    color: '#ffd166',
    outlineColor: 'rgba(4, 7, 18, 0.92)',
    outlineWidth: 4,
  });
}
