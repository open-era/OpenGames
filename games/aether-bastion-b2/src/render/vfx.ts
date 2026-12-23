import type { RenderFrameContext } from '@engine';
import type { Stage2D } from '@engine/2d';
import { OVERDRIVE_SHIELD_SEC } from '../content/catalog.ts';
import type { AetherWorld, SimEvent } from '../sim/types.ts';

interface LiveVfxHandle {
  readonly alive: boolean;
  moveTo(x: number, y: number): void;
  stop(): void;
  kill(): void;
}

export interface WorldVfxState {
  shieldHandle: LiveVfxHandle | null;
  healHandle: LiveVfxHandle | null;
}

export function createWorldVfxState(): WorldVfxState {
  return { shieldHandle: null, healHandle: null };
}

export const GALLERY_ROW2_Y = 406;
export const GALLERY_ROW2_XS: readonly number[] = [104, 222.8, 341.7, 460.5, 579.4, 698.3, 817.1, 936];
export const GALLERY_ROW2_LABELS: readonly string[] = [
  'MUZZLE FLASH',
  'BLADE SLASH',
  'HIT + DAMAGE',
  'DEATH BLAST',
  'DASH TRAIL',
  'TELEGRAPH RING',
  'PICKUP + HEAL',
  'STORM + SHIELD',
];

function clampPopupY(stage: Stage2D, y: number): number {
  const camTop = stage.camera.y - stage.camera.height * 0.5;
  return Math.max(camTop + 58, y);
}

/**
 * Dispatches all 8 OpenVFX categories (plus spawn portals) from deterministic simulation events.
 * Zero manual particle pools — all effects run through `stage.vfx`.
 */
export function dispatchWorldVfx(
  stage: Stage2D,
  w: AetherWorld,
  frame: RenderFrameContext,
  events: readonly SimEvent[],
  state: WorldVfxState,
): void {
  // Keep sustained auras locked smoothly to the Vanguard hero
  if (state.shieldHandle?.alive) {
    state.shieldHandle.moveTo(w.px, w.py);
    if (w.shieldTimer <= 0) {
      state.shieldHandle.stop();
      state.shieldHandle = null;
    }
  } else {
    state.shieldHandle = null;
  }

  if (state.healHandle?.alive) {
    state.healHandle.moveTo(w.px, w.py);
    if (w.healAuraTimer <= 0) {
      state.healHandle.stop();
      state.healHandle = null;
    }
  } else {
    state.healHandle = null;
  }

  for (const ev of events) {
    if (ev.kind === 'muzzle') {
      stage.vfx.play('muzzle.pistol-flash', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        colors: ['#22d3ee', '#e0f2fe'],
        scale: 0.88,
        intensity: 1.0,
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'slash') {
      stage.vfx.play('slash.arc', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        colors: ev.crit ? ['#fde047', '#22d3ee'] : ['#00f5ff', '#a855f7'],
        scale: ev.crit ? 1.22 : 1.04,
        intensity: ev.crit ? 1.35 : 1.1,
        shake: ev.crit ? 0.2 : 0,
        hitstop: 0,
      });
      frame.juice.squash('player', 1.16, 0.87, 100);
    } else if (ev.kind === 'hit') {
      stage.vfx.play('impact.hit-spark', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        colors: ev.shielded ? '#f59e0b' : ev.crit ? '#fde047' : '#38bdf8',
        scale: ev.heavy ? 1.05 : 0.78,
        intensity: ev.crit ? 1.35 : 0.95,
        shake: 0,
        hitstop: 0,
      });
      // Skip duplicate hit popup on lethal frame so damage & kill score popups never stack
      if (!ev.lethal) {
        stage.vfx.play('text.damage-number', {
          x: ev.x - 10,
          y: clampPopupY(stage, ev.y - 12),
          text: `${ev.damage}${ev.crit ? '!' : ''}`,
          colors: ev.shielded ? '#fbbf24' : ev.crit ? '#fde047' : '#e0f2fe',
          scale: ev.crit ? 0.96 : 0.78,
          intensity: ev.crit ? 1.3 : 0.9,
          shake: 0,
          hitstop: 0,
        });
      }
    } else if (ev.kind === 'kill') {
      const element =
        ev.enemyKind === 'warden' ? 'arcane' : ev.enemyKind === 'brute' ? 'fire' : 'lightning';
      const colors =
        ev.enemyKind === 'warden'
          ? ['#c084fc', '#38bdf8']
          : ev.enemyKind === 'brute'
            ? ['#f97316', '#fde047']
            : ev.enemyKind === 'sentinel'
              ? ['#f59e0b', '#fb7185']
              : ['#f43f5e', '#f472b6'];
      stage.vfx.play('explosion.blast', {
        x: ev.x,
        y: ev.y,
        element,
        colors,
        scale: ev.boss ? 1.45 : ev.points === 0 ? 0.82 : 0.95,
        intensity: ev.boss ? 1.45 : 1.05,
        shake: ev.boss ? 0.52 : ev.points > 0 ? 0.18 : 0.14,
        hitstop: ev.boss ? 0.05 : ev.points > 0 ? 0.016 : 0,
      });
      if (ev.points > 0) {
        stage.vfx.play('text.damage-number', {
          x: ev.x + 14,
          y: clampPopupY(stage, ev.y - 24),
          text: `+${ev.points}`,
          colors: ev.boss ? '#fde047' : '#67e8f9',
          scale: ev.boss ? 1.05 : 0.86,
          intensity: ev.boss ? 1.35 : 1.0,
          shake: 0,
          hitstop: 0,
        });
      }
    } else if (ev.kind === 'dash') {
      stage.vfx.play('buff.dash-afterimage-streak', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        colors: ['#00f5ff', '#818cf8'],
        scale: 1.05,
        intensity: 1.15,
        shake: 0,
        hitstop: 0,
      });
      frame.juice.squash('player', 1.24, 0.82, 110);
    } else if (ev.kind === 'telegraph') {
      stage.vfx.play('impact.fracture-countdown', {
        x: ev.x,
        y: ev.y,
        colors: ev.enemyKind === 'warden' ? ['#c084fc', '#fb7185'] : ['#fb7185', '#f59e0b'],
        scale: Math.max(0.72, ev.radius / 46),
        speed: 1.55 / Math.max(0.55, ev.duration),
        intensity: 1.1,
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'pickup_shard') {
      stage.vfx.play('pickup.coin', {
        x: ev.x,
        y: clampPopupY(stage, ev.y),
        text: `+${ev.points}`,
        colors: { gold: '#fde047', primary: '#22d3ee' },
        scale: 0.92,
        shake: 0,
        hitstop: 0,
      });
      frame.juice.squash('player', 1.12, 0.9, 90);
    } else if (ev.kind === 'pickup_heal') {
      if (state.healHandle?.alive) state.healHandle.stop();
      state.healHandle = stage.vfx.play('heal.aura', {
        x: ev.x,
        y: ev.y,
        colors: ['#34d399', '#a7f3d0'],
        hold: 1.65,
        scale: 1.05,
        shake: 0,
        hitstop: 0,
      });
      stage.vfx.play('pickup.coin', {
        x: ev.x,
        y: clampPopupY(stage, ev.y - 16),
        text: '+MEND',
        colors: { gold: '#6ee7b7', primary: '#34d399' },
        scale: 0.88,
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'overdrive') {
      if (state.shieldHandle?.alive) state.shieldHandle.stop();
      state.shieldHandle = stage.vfx.play('shield.bubble', {
        x: ev.px,
        y: ev.py,
        colors: ['#00f5ff', '#818cf8'],
        hold: OVERDRIVE_SHIELD_SEC,
        scale: 1.15,
        intensity: 1.2,
        shake: 0,
        hitstop: 0,
      });
      stage.vfx.compose([
        {
          effect: 'explosion.blast',
          x: ev.px,
          y: ev.py,
          colors: ['#22d3ee', '#c084fc'],
          scale: 1.15,
          shake: 0.45,
          hitstop: 0.04,
        },
        { effect: 'heal.aura', x: ev.px, y: ev.py, colors: '#34d399', hold: 1.2, scale: 0.95, shake: 0, hitstop: 0 },
      ]);
      if (ev.strikes.length > 0) {
        stage.vfx.sequence(
          ev.strikes.map((st, idx) => ({
            effect: 'lightning.strike',
            x: st.x,
            y: st.y,
            colors: ['#67e8f9', '#e0f2fe'],
            delay: idx * 0.07,
            scale: 1.12,
            intensity: 1.35,
            shake: 0,
            hitstop: 0,
          })),
        );
      }
    } else if (ev.kind === 'shield_break') {
      stage.vfx.play('impact.hit-spark', {
        x: ev.x,
        y: ev.y,
        colors: ['#fde047', '#f59e0b'],
        scale: 1.28,
        intensity: 1.45,
        shake: 0.24,
        hitstop: 0,
      });
    } else if (ev.kind === 'player_hit') {
      stage.vfx.cue('hit.heavy', { x: ev.x, y: ev.y, colors: '#f43f5e', shake: 0.36, hitstop: 0 });
      frame.juice.flash('player', 0xffffff, 150);
    } else if (ev.kind === 'core_hit') {
      stage.vfx.play('impact.hit-spark', {
        x: ev.x,
        y: ev.y,
        colors: ['#fb7185', '#38bdf8'],
        scale: 1.05,
        shake: 0.22,
        hitstop: 0,
      });
      frame.juice.flash('sanctuary_core', 0xffffff, 140);
    } else if (ev.kind === 'portal_open') {
      stage.vfx.play('portal.swirl', {
        x: ev.x,
        y: ev.y,
        colors: ['#a855f7', '#22d3ee'],
        hold: 0.72,
        scale: 0.82,
        shake: 0,
        hitstop: 0,
      });
    }
  }
}

/**
 * Drives all 8 Row-2 OpenVFX pedestals in `?scene=gallery` via `stage.vfx.showcase(...)`
 * so every single OpenVFX category is guaranteed visibly alive & mid-peak at capture time.
 */
export function renderGalleryVfxShowcase(stage: Stage2D, time: number): void {
  const y = GALLERY_ROW2_Y - 16;
  const xs = GALLERY_ROW2_XS;
  stage.vfx.showcase(
    [
      // 1. Muzzle Flash
      {
        effect: 'muzzle.pistol-flash',
        x: (xs[0] ?? 104) - 8,
        y,
        options: { rotation: -0.1, colors: ['#22d3ee', '#ffffff'], scale: 1.28, speed: 0.72, intensity: 1.35 },
      },
      // 2. Blade Slash Arc (tuned speed & sweep so crescent is mid-peak at capture)
      {
        effect: 'slash.arc',
        x: xs[1] ?? 222.8,
        y: y + 2,
        options: {
          rotation: -0.35,
          colors: ['#00f5ff', '#a855f7'],
          scale: 1.15,
          speed: 0.52,
          intensity: 1.4,
          params: { reach: 28, width: 12, sweep: 2.3 },
        },
      },
      // 3. Hit Spark + Floating Damage Number
      {
        effect: 'impact.hit-spark',
        x: (xs[2] ?? 341.7) - 6,
        y: y + 4,
        options: { rotation: -0.4, colors: ['#fde047', '#38bdf8'], scale: 1.22, speed: 0.68, intensity: 1.4 },
      },
      {
        effect: 'text.damage-number',
        x: (xs[2] ?? 341.7) + 12,
        y: y - 10,
        options: { text: '-48!', colors: '#fde047', scale: 0.96, intensity: 1.3 },
      },
      // 4. Death Explosion Blast
      {
        effect: 'explosion.blast',
        x: xs[3] ?? 460.5,
        y,
        options: { element: 'fire', colors: ['#f97316', '#fde047'], scale: 0.92, speed: 0.65, intensity: 1.35 },
      },
      // 5. Dash Afterimage Streak
      {
        effect: 'buff.dash-afterimage-streak',
        x: (xs[4] ?? 579.4) + 6,
        y,
        options: {
          rotation: 0,
          colors: ['#00f5ff', '#818cf8'],
          scale: 1.05,
          speed: 0.62,
          intensity: 1.35,
          params: { copyCount: 4, copyGap: 12 },
        },
      },
      // 6. Warning Telegraph Ring
      {
        effect: 'impact.fracture-countdown',
        x: xs[5] ?? 698.3,
        y: y + 4,
        options: { colors: ['#fb7185', '#f59e0b'], scale: 0.88, intensity: 1.25 },
      },
      // 7. Crystal Pickup Burst + Sustained Heal Aura
      {
        effect: 'heal.aura',
        x: xs[6] ?? 817.1,
        y: y + 6,
        sustained: true,
        options: { colors: ['#34d399', '#a7f3d0'], scale: 0.9, intensity: 1.2 },
      },
      {
        effect: 'pickup.coin',
        x: xs[6] ?? 817.1,
        y: y - 8,
        options: { text: '+50', colors: { gold: '#fde047', primary: '#22d3ee' }, scale: 0.96 },
      },
      // 8. Overdrive Lightning Strike + Sustained Shield Bubble
      {
        effect: 'shield.bubble',
        x: xs[7] ?? 936,
        y: y + 4,
        sustained: true,
        options: { colors: ['#00f5ff', '#818cf8'], scale: 0.88, intensity: 1.25 },
      },
      {
        effect: 'lightning.strike',
        x: xs[7] ?? 936,
        y: y + 2,
        options: { element: 'lightning', colors: ['#67e8f9', '#ffffff'], scale: 0.88, speed: 0.72, intensity: 1.35 },
      },
    ],
    time,
  );
}
