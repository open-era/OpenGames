import type { RenderFrameContext } from '@engine';
import type { Stage2D } from '@engine/2d';
import { resolveVfxElement, type Handle } from '@engine/vfx';
import type { BastionEvent, BastionWorld } from '../sim/types.ts';

export interface BastionVfxHandles {
  coreLoop: Handle | null;
  shieldBubble: Handle | null;
  healAura: Handle | null;
}

export function createVfxHandles(): BastionVfxHandles {
  return {
    coreLoop: null,
    shieldBubble: null,
    healAura: null,
  };
}

/**
 * Pure OpenVFX dispatcher (`stage.vfx`) for all 8 required VFX categories + spawn portals + core pulse.
 * Zero custom manual particle/explosion/slash/lightning/ring loops!
 */
export function dispatchBastionVfx(
  stage: Stage2D,
  w: BastionWorld,
  frame: RenderFrameContext,
  events: readonly BastionEvent[],
  handles: BastionVfxHandles,
): void {
  const pal = stage.palette;

  // Maintain ambient Sanctuary Core pulse loop via OpenVFX energy.timing-loop-pulse
  const showCore = w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'vfx';
  if (showCore) {
    if (!handles.coreLoop || !handles.coreLoop.alive) {
      handles.coreLoop = stage.vfx.play('energy.timing-loop-pulse', {
        x: w.core.x,
        y: w.core.y,
        scale: 0.92,
        opacity: 0.58,
        colors: { primary: pal.player, secondary: pal.pickupGold, accent: pal.playerGlow },
        params: { loopRadius: 1.55, pulseRate: 2, stripGlow: 0.9 },
      });
    } else {
      handles.coreLoop.moveTo(w.core.x, w.core.y);
    }
  } else if (handles.coreLoop?.alive) {
    handles.coreLoop.stop();
    handles.coreLoop = null;
  }

  // Track sustained shield bubble & heal aura on the Vanguard Hero (in combat; keep pedestal anchor in gallery)
  if (w.galleryFocus === null) {
    if (handles.shieldBubble?.alive) {
      if (w.player.shieldTimer > 0) {
        handles.shieldBubble.moveTo(w.player.x, w.player.y);
      } else {
        handles.shieldBubble.stop();
        handles.shieldBubble = null;
      }
    }
    if (handles.healAura?.alive) {
      handles.healAura.moveTo(w.player.x, w.player.y);
    }
  }

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev) continue;

    if (ev.kind === 'boltFire') {
      // Category 1: Arcane projectile bolt + muzzle flash
      stage.vfx.play('muzzle.pistol-flash', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        scale: ev.crit ? 0.95 : 0.72,
        colors: ev.crit
          ? { primary: pal.pickupGold, core: '#ffffff', secondary: pal.playerGlow }
          : { primary: pal.player, core: '#ffffff', secondary: pal.playerGlow },
        shake: 0,
        hitstop: 0,
      });
      stage.vfx.play('projectile.bolt', {
        x: ev.x,
        y: ev.y,
        target: [ev.tx, ev.ty],
        scale: ev.crit ? 1.05 : 0.85,
        colors: ev.crit
          ? { primary: pal.pickupGold, secondary: pal.playerGlow, core: '#ffffff' }
          : { primary: pal.player, secondary: pal.accent, core: '#e0f2fe' },
        params: { flight: 0.28, size: ev.crit ? 0.28 : 0.21, embers: 45, sparks: 10 },
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'bladeSlash') {
      // Category 2: Melee blade slash arc
      stage.vfx.play('slash.arc', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        scale: 1.15,
        intensity: ev.hitCount > 0 ? 1.35 : 1.0,
        colors: { primary: pal.playerGlow, secondary: pal.pickupGold, core: '#ffffff' },
        params: { reach: 2.35, sweep: 2.65, width: 0.68, sparks: 18, glints: 10 },
        shake: ev.hitCount > 0 ? 0.18 : 0,
        hitstop: 0,
      });
      frame.juice.squash('player', 1.18, 0.86, 110);
    } else if (ev.kind === 'hit') {
      // Category 3: Light / heavy / critical hit sparks + floating score/damage popups
      const cueName = ev.tier === 'crit' ? 'hit.crit' : ev.tier === 'heavy' ? 'hit.heavy' : 'hit.light';
      stage.vfx.cue(cueName, {
        x: ev.x,
        y: ev.y,
        scale: ev.tier === 'crit' ? 1.15 : ev.tier === 'heavy' ? 0.92 : 0.72,
        colors: ev.shielded
          ? { primary: pal.pickupGold, secondary: '#ffffff' }
          : ev.tier === 'crit'
            ? { primary: pal.pickupGold, secondary: pal.playerGlow, core: '#ffffff' }
            : { primary: pal.playerGlow, secondary: pal.enemyGlow },
        shake: 0,
        hitstop: 0,
      });
      stage.vfx.play('text.damage-number', {
        x: ev.x,
        y: ev.y - 8,
        text: ev.tier === 'crit' ? `${ev.amount}!` : ev.shielded ? `${ev.amount} ⛨` : `${ev.amount}`,
        intensity: ev.tier === 'crit' ? 1.45 : 1.0,
        scale: ev.tier === 'crit' ? 0.95 : 0.78,
        colors: ev.tier === 'crit'
          ? { bad: '#fde047', primary: '#fde047', core: '#ffffff' }
          : ev.shielded
            ? { bad: '#94a3b8', primary: '#cbd5e1' }
            : { bad: '#38bdf8', primary: '#e0f2fe' },
        params: { role: 0, numberSize: ev.tier === 'crit' ? 1.18 : 0.92, sparks: 6 },
        shake: 0,
        hitstop: 0,
      });
      frame.juice.flash(ev.targetId, 0xffffff, 95);
      if (ev.tier === 'crit') {
        frame.juice.hitstop(24);
        frame.juice.shake(0.14);
      }
    } else if (ev.kind === 'enemyDeath') {
      // Category 4: Enemy death explosion blast + shockwave
      stage.vfx.compose(
        [
          {
            effect: 'explosion.blast',
            scale: ev.boss ? 1.65 : ev.enemyKind === 'brute' ? 1.18 : 0.88,
            intensity: ev.boss ? 1.6 : 1.1,
            colors: ev.boss
              ? { primary: '#c084fc', secondary: '#facc15', core: '#ffffff' }
              : { primary: pal.enemy, secondary: '#f59e0b', core: '#fff1f2' },
            shake: 0,
            hitstop: 0,
          },
          {
            effect: 'arcane.dispel',
            scale: ev.boss ? 1.35 : 0.78,
            colors: { primary: ev.boss ? '#c084fc' : pal.enemyGlow, secondary: pal.accent },
            params: { radius: ev.boss ? 3.4 : 2.1, glyphs: ev.boss ? 12 : 6, fragments: 16 },
            shake: 0,
            hitstop: 0,
          },
        ],
        { x: ev.x, y: ev.y },
      );
      stage.vfx.play('text.damage-number', {
        x: ev.x,
        y: ev.y - 18,
        text: `+${ev.score}`,
        scale: ev.boss ? 1.15 : 0.82,
        colors: { good: '#fde047', primary: '#fde047' },
        params: { role: 1, numberSize: ev.boss ? 1.25 : 0.9, rise: 1.5 },
        shake: 0,
        hitstop: 0,
      });
      frame.juice.shake(ev.boss ? 0.52 : ev.enemyKind === 'brute' ? 0.28 : 0.16);
      if (ev.boss) frame.juice.hitstop(52);
    } else if (ev.kind === 'dash') {
      // Category 5: Dash speed trail / afterimage
      stage.vfx.play('buff.dash-afterimage-streak', {
        x: ev.x,
        y: ev.y,
        rotation: ev.angle,
        scale: 1.05,
        colors: { primary: pal.player, secondary: pal.playerGlow, accent: '#e0f2fe' },
        params: { copyCount: 4, copyGap: 0.75, wakeWidth: 0.28, sparkCount: 18 },
        shake: 0,
        hitstop: 0,
      });
      frame.juice.squash('player', 1.28, 0.76, 130);
    } else if (ev.kind === 'telegraphStart') {
      // Category 6: Enemy attack warning telegraph ring (>= 0.55s countdown)
      const radUnits = Math.max(1.35, Math.min(2.75, ev.radius / 24));
      const warnSec = Math.max(0.6, Math.min(1.0, ev.duration));
      stage.vfx.play('impact.fracture-countdown', {
        x: ev.x,
        y: ev.y,
        scale: 1.0,
        colors: {
          primary: ev.enemyKind === 'warden' ? '#e879f9' : '#ff2a55',
          secondary: '#fbbf24',
          bad: '#ff2a55',
          accent: '#fef08a',
        },
        params: {
          radius: radUnits,
          warning: warnSec,
          band: 0.13,
          cracks: ev.enemyKind === 'wisp' ? 4 : 7,
          reach: radUnits * 0.95,
          chips: 14,
        },
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'telegraphDetonate') {
      // Secondary micro-shake on heavy mortar / boss impact
      if (ev.enemyKind === 'brute' || ev.enemyKind === 'warden') {
        frame.juice.shake(0.2);
      }
    } else if (ev.kind === 'pickupShard') {
      // Category 7a: Crystal shard / coin pickup burst
      stage.vfx.compose(
        [
          {
            effect: 'pickup.gem',
            scale: 0.92,
            colors: { primary: pal.pickupCyan, gold: pal.pickupGold, accent: '#fef08a' },
            shake: 0,
            hitstop: 0,
          },
          {
            effect: 'pickup.coin',
            text: `+${ev.points}`,
            scale: 0.78,
            colors: { gold: pal.pickupGold, primary: '#fef08a' },
            shake: 0,
            hitstop: 0,
          },
        ],
        { x: ev.x, y: ev.y },
      );
      frame.juice.squash('player', 1.14, 0.88, 100);
    } else if (ev.kind === 'pickupHeal') {
      // Category 7b: Heal aura glow
      const hx = w.galleryFocus !== null ? ev.x : w.player.x;
      const hy = w.galleryFocus !== null ? ev.y : w.player.y;
      if (handles.healAura?.alive) handles.healAura.stop();
      handles.healAura = stage.vfx.play('heal.aura', {
        x: hx,
        y: hy,
        hold: 1.45,
        scale: 1.05,
        colors: { good: '#34d399', primary: '#10b981', light: '#ecfdf5' },
        shake: 0,
        hitstop: 0,
      });
      stage.vfx.play('text.damage-number', {
        x: hx,
        y: hy - 16,
        text: `+${ev.healAmount} HP`,
        scale: 0.92,
        colors: { good: '#34d399', primary: '#6ee7b7' },
        params: { role: 1, numberSize: 1.05 },
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'overdriveCast') {
      // Category 8: Overdrive lightning strike + shield bubble pulse + dispel shockwave
      if (handles.shieldBubble?.alive) handles.shieldBubble.stop();
      handles.shieldBubble = stage.vfx.play('shield.bubble', {
        x: ev.x,
        y: ev.y,
        hold: ev.shieldDuration,
        scale: 1.12,
        colors: { primary: pal.player, secondary: pal.pickupGold, core: '#e0f2fe' },
        params: { radius: 1.35, pattern: 1.25, rim: 1.35, sparks: 18, twinkles: 7 },
        shake: 0,
        hitstop: 0,
      });
      stage.vfx.play('arcane.dispel', {
        x: ev.x,
        y: ev.y,
        scale: 1.45,
        colors: { primary: pal.playerGlow, secondary: pal.pickupGold },
        params: { radius: 3.6, glyphs: 12, fragments: 24, sparks: 20 },
        shake: 0,
        hitstop: 0,
      });
      const lightningEl = resolveVfxElement('lightning');
      const strikeSteps = ev.strikes.map((st, idx) => ({
        after: idx === 0 ? 0 : 0.055,
        effect: 'lightning.strike',
        x: st.x,
        y: st.y,
        element: lightningEl ?? null,
        scale: 1.12,
        intensity: 1.35,
        colors: { primary: '#38bdf8', secondary: '#fde047', core: '#ffffff' },
        shake: 0,
        hitstop: 0,
      }));
      if (strikeSteps.length > 0) {
        stage.vfx.sequence(strikeSteps);
      }
      frame.juice.shake(0.38);
      frame.juice.hitstop(36);
      if (!frame.reducedMotion) frame.juice.screenFlash(0x00f5ff, 0.14, 140);
    } else if (ev.kind === 'spawnPortal') {
      stage.vfx.play('portal.swirl', {
        x: ev.x,
        y: ev.y,
        hold: ev.boss ? 1.35 : 0.72,
        scale: ev.boss ? 1.45 : 0.85,
        colors: ev.boss
          ? { primary: '#c084fc', secondary: '#facc15', core: '#ffffff' }
          : { primary: pal.enemy, secondary: '#6d28d9' },
        shake: 0,
        hitstop: 0,
      });
    } else if (ev.kind === 'playerHurt') {
      stage.vfx.cue('hit.heavy', {
        x: ev.x,
        y: ev.y,
        colors: { primary: '#ff2a55', secondary: '#fef08a' },
        shake: 0,
        hitstop: 0,
      });
      frame.juice.flash('player', 0xff4d6d, 170);
      frame.juice.shake(0.36);
      if (!frame.reducedMotion) frame.juice.screenFlash(0xff2a55, 0.18, 160);
    } else if (ev.kind === 'coreHurt') {
      stage.vfx.cue('hit.heavy', {
        x: ev.x,
        y: ev.y,
        scale: 1.15,
        colors: { primary: '#ff2a55', secondary: '#38bdf8' },
        shake: 0,
        hitstop: 0,
      });
      frame.juice.shake(0.28);
    }
  }
}
