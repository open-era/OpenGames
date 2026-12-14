import { clamp, type RenderFrameContext } from '@engine';
import { defineEffect, type StageVfx } from '@engine/vfx';
import { WORLD_W, type VoyagerEvent } from '../sim/types.ts';

const gold = '#ffd15c';
const spray = '#7dd3fc';
const ember = '#fb7185';

const label = defineEffect({
  id: 'pickup.harbor-label', category: 'pickup', title: 'Harbor score',
  use: 'Float a localized score or stage message above a harbor event.',
  find: { en: ['score', 'label', 'reward'], zh: ['得分', '奖励'] }, events: [],
  timing: 'once', duration: 0.9, extent: 6, params: {},
  build(fx) {
    fx.text({ name: 'label', size: 0.45, color: 'primary', pos: u => [0, 0.96 * u], alpha: u => Math.min(1, 4 * (1 - u)) });
  },
  reduced(fx) {
    fx.text({ name: 'label', size: 0.45, color: 'primary', alpha: u => Math.min(1, 4 * (1 - u)) });
  },
});

const droplets = defineEffect({
  id: 'impact.sea-spray', category: 'impact', title: 'Sea spray',
  use: 'Kick up a short fan of pixel spray where something touches the water.',
  find: { en: ['water', 'spray', 'splash'], zh: ['水花', '飞溅'] }, events: [],
  timing: 'once', duration: 0.5, extent: 2, params: {},
  build(fx) {
    fx.sprites({
      name: 'drops', sprite: 'square', count: 10, size: [0.05, 0.09], life: [0.28, 0.5],
      dir: Math.PI * 0.5, spread: 1.8, speed: [1, 3.7], gravity: 7,
      color: ['primary', 'core'], sizeOver: u => 1 - u * 0.7,
    });
  },
});

export function playVoyagerEffects(vfx: StageVfx, events: readonly VoyagerEvent[], frame: RenderFrameContext): void {
  let lane = 0;
  function popup(text: string, x: number, y: number, color: string, scale = 1): void {
    const margin = Math.min(WORLD_W / 2, text.length * 7 * scale + 32);
    vfx.play(label, {
      text, x: clamp(x, margin, WORLD_W - margin), y: Math.max(158, y - 28 - lane++ * 44),
      scale, colors: { primary: color, ink: '#090d1f' }, font: { outline: 0.11 },
    });
  }

  for (const ev of events) {
    if (ev.kind === 'shoot') {
      vfx.play(droplets, { x: ev.x, y: ev.y, scale: 0.58, rotation: -Math.PI / 2, colors: ev.focused ? spray : gold });
    } else if (ev.kind === 'bullseye') {
      vfx.cue('hit.crit', { x: ev.x, y: ev.y, colors: [gold, ember, '#fff1c1'] });
      popup(frame.t('popupBullseye', { pts: ev.points }), ev.x, ev.y, gold, 1.08);
    } else if (ev.kind === 'hit') {
      vfx.cue('hit.light', { x: ev.x, y: ev.y, colors: ['#f4e4c1', '#b37547'], hitstop: 0.65 });
      popup(`+${ev.points}`, ev.x, ev.y, '#f4e4c1');
    } else if (ev.kind === 'ricochet') {
      vfx.cue('bullet.impact', { x: ev.x, y: ev.y, rotation: Math.PI, hitstop: 0 });
      popup(frame.t('popupClang'), ev.x, ev.y, '#cbd5e1');
    } else if (ev.kind === 'splash') {
      vfx.play(droplets, { x: ev.x, y: ev.y, colors: spray });
    } else if (ev.kind === 'bank') {
      vfx.cue('score.gain', { x: ev.x, y: ev.y, scale: 1.4, variant: 'plain', colors: { gold } });
      frame.juice.shake(0.22);
      popup(frame.t('popupBanked', { pts: ev.amount }), ev.x, ev.y, gold, 1.12);
    } else if (ev.kind === 'intercept') {
      vfx.cue('explode.small', { x: ev.x, y: ev.y, colors: [spray, ember], hitstop: 0.55, shake: 0.5 });
      popup(frame.t('popupIntercept', { pts: ev.points }), ev.x, ev.y, spray);
    } else if (ev.kind === 'playerHit') {
      vfx.cue('explode.small', { x: ev.x, y: ev.y, colors: ember, hitstop: 0.75, flash: 0 });
      if (!frame.reducedMotion) frame.juice.screenFlash(0xe63956, 0.24, 210);
      const msg = ev.lostLoot > 0 ? frame.t('popupWardLost', { lost: ev.lostLoot }) : frame.t('popupWardShattered');
      popup(msg, ev.x + 28, ev.y, ember);
    } else if (ev.kind === 'stageClear') {
      vfx.cue('pickup.gem', { x: WORLD_W / 2, y: 248, variant: 'plain', colors: { gold }, scale: 1.4 });
      const medal = frame.t(`medal${ev.medal}`);
      popup(frame.t('popupStageClear', { n: ev.stage, medal, bonus: ev.bonus }), WORLD_W / 2, 270, gold, 1.18);
    } else if (ev.kind === 'bossReveal') {
      frame.juice.shake(0.28);
      popup(frame.t('popupBossReveal'), WORLD_W * 0.58, 278, '#5eead4', 1.18);
    }
  }
}
