/**
 * Bespoke `pixel-frame` nautical screens (`cartridge.mountScreen`) for Drifting Voyager.
 * Keeps the moonlit lighthouse, archer on the stone pier, and harbor vista brightly visible
 * on the Title screen while framing a crisp stepped brass-and-midnight banner in the upper sky.
 */

import type { CustomScreenHandle, GameMode, ScreenMountContext, WorldInspection } from '@engine';
import type { DriftingWorld } from '../sim/types.ts';

const SCREEN_CSS = `
.dv-screen-wrap {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding: clamp(14px, 2.4vh, 22px) 16px 16px 16px;
  box-sizing: border-box;
  font-family: "Courier New", Consolas, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", monospace;
  color: #f4e4c1;
  background: transparent;
  pointer-events: auto;
}
.dv-screen-wrap.dv-center {
  justify-content: center;
  background: rgba(9, 13, 31, 0.42);
}
.dv-banner {
  max-width: min(680px, 92vw);
  width: 100%;
  background: rgba(13, 20, 43, 0.90);
  border: 3px solid #e6a02e;
  box-shadow: inset 0 0 0 2px #0b0e1c, 0 8px 0 rgba(7, 10, 22, 0.78);
  padding: 15px 26px 16px 26px;
  text-align: center;
  position: relative;
  box-sizing: border-box;
}
.dv-banner::before,
.dv-banner::after {
  content: "";
  position: absolute;
  width: 8px;
  height: 8px;
  background: #ffd15c;
  border: 2px solid #0b0e1c;
}
.dv-banner::before { top: -5px; left: -5px; }
.dv-banner::after { top: -5px; right: -5px; }
.dv-kicker {
  display: inline-block;
  font-size: calc(14px * var(--og-font-scale, 1));
  font-weight: 800;
  color: #7dd3fc;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  margin-bottom: 4px;
}
.dv-title {
  margin: 0 0 8px 0;
  font-size: clamp(28px, 4.2vw, 42px);
  font-weight: 900;
  color: #ffd15c;
  letter-spacing: 0.06em;
  text-shadow: 0 3px 0 #0b0e1c;
  line-height: 1.06;
}
.dv-sub {
  margin: 0 auto 13px auto;
  max-width: 620px;
  font-size: calc(15px * var(--og-font-scale, 1));
  font-weight: 700;
  line-height: 1.38;
  color: #f4e4c1;
}
.dv-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}
.dv-cta {
  cursor: pointer;
  min-width: 148px;
  min-height: 46px;
  padding: 10px 22px;
  border-radius: 0;
  border: 3px solid #ffd15c;
  background: #e6a02e;
  color: #0b0e1c;
  font-family: inherit;
  font-size: calc(17px * var(--og-font-scale, 1));
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  box-shadow: inset 0 -3px 0 #9a5f1f, 0 4px 0 #0b0e1c;
  outline: none;
}
.dv-cta:hover,
.dv-cta:focus-visible {
  background: #ffd15c;
  border-color: #f4e4c1;
  box-shadow: inset 0 -3px 0 #d97706, 0 0 0 3px #0b0e1c, 0 0 0 5px #ffd15c;
}
.dv-sec-btn {
  cursor: pointer;
  min-width: 128px;
  min-height: 46px;
  padding: 10px 18px;
  border-radius: 0;
  border: 3px solid #38bdf8;
  background: #151e38;
  color: #f4e4c1;
  font-family: inherit;
  font-size: calc(15px * var(--og-font-scale, 1));
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  box-shadow: inset 0 0 0 2px #0b0e1c, 0 4px 0 #0b0e1c;
  outline: none;
}
.dv-sec-btn:hover,
.dv-sec-btn:focus-visible {
  background: #23335c;
  border-color: #7dd3fc;
  box-shadow: inset 0 0 0 2px #7dd3fc, 0 4px 0 #0b0e1c;
}
.dv-hint {
  margin-top: 10px;
  font-size: calc(14px * var(--og-font-scale, 1));
  font-weight: 700;
  color: #ffd15c;
  letter-spacing: 0.04em;
}
.dv-stats-row {
  display: flex;
  justify-content: center;
  gap: 18px;
  margin: 0 0 18px 0;
  flex-wrap: wrap;
}
.dv-stat-box {
  background: #151e38;
  border: 2px solid #e6a02e;
  padding: 8px 14px;
  min-width: 112px;
}
.dv-stat-k {
  display: block;
  font-size: calc(14px * var(--og-font-scale, 1));
  color: #7dd3fc;
  font-weight: 800;
}
.dv-stat-v {
  display: block;
  font-size: calc(20px * var(--og-font-scale, 1));
  color: #ffd15c;
  font-weight: 900;
  margin-top: 2px;
}
@media (max-width: 600px) {
  .dv-banner { padding: 12px 12px 14px 12px; }
  .dv-title { font-size: 26px; }
  .dv-sub { font-size: 14px; margin-bottom: 10px; }
}
`;

function mk<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

export function mountVoyagerScreens(ctx: ScreenMountContext): CustomScreenHandle<DriftingWorld> {
  const styleEl = document.createElement('style');
  styleEl.textContent = SCREEN_CSS;
  document.head.appendChild(styleEl);

  const wrap = mk('div', 'dv-screen-wrap');
  const banner = mk('div', 'dv-banner');
  const kicker = mk('div', 'dv-kicker', ctx.t('screenHook'));
  const heading = mk('h1', 'dv-title', ctx.t('title'));
  const sub = mk('p', 'dv-sub', ctx.t('tagline'));
  const statsRow = mk('div', 'dv-stats-row');
  const actions = mk('div', 'dv-actions');
  const hint = mk('div', 'dv-hint', ctx.t('pressToStart'));

  const playBtn = mk('button', 'dv-cta', ctx.t('play'));
  playBtn.type = 'button';
  playBtn.dataset['ogPrimary'] = 'true';
  playBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (activeMode === 'paused') ctx.resume();
    else if (activeMode === 'gameover' || activeMode === 'victory') ctx.restart();
    else ctx.start();
  });

  const restartBtn = mk('button', 'dv-sec-btn', ctx.t('restart'));
  restartBtn.type = 'button';
  restartBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.restart();
  });

  const settingsBtn = mk('button', 'dv-sec-btn', ctx.t('settings'));
  settingsBtn.type = 'button';
  settingsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.openSettings();
  });

  // Clicking open harbor backdrop on Title launches immediately for effortless 1-input start
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap && activeMode === 'title') {
      ctx.start();
    }
  });

  banner.append(kicker, heading, sub, statsRow, actions, hint);
  wrap.append(banner);
  ctx.screenRoot.appendChild(wrap);

  let activeMode: GameMode = 'title';
  let lastRenderedKey = '';

  const renderMode = (world: DriftingWorld, insp: WorldInspection, mode: GameMode): void => {
    activeMode = mode;
    const key = `${mode}|${insp.score}|${world.stage}|${world.lastMedal}|${ctx.lang}`;
    if (key === lastRenderedKey) return;
    lastRenderedKey = key;

    if (mode === 'title') {
      wrap.className = 'dv-screen-wrap';
      kicker.textContent = ctx.t('screenHook');
      kicker.style.display = 'inline-block';
      heading.textContent = ctx.t('title');
      sub.textContent = ctx.t('tagline');
      sub.style.display = 'block';
      statsRow.style.display = 'none';
      hint.textContent = ctx.t('pressToStart');
      hint.style.display = 'block';
      playBtn.textContent = ctx.t('play');
      settingsBtn.textContent = ctx.t('settings');
      actions.replaceChildren(playBtn, settingsBtn);
    } else if (mode === 'paused') {
      wrap.className = 'dv-screen-wrap dv-center';
      kicker.textContent = ctx.t('title');
      kicker.style.display = 'inline-block';
      heading.textContent = ctx.t('paused');
      sub.style.display = 'none';
      statsRow.style.display = 'none';
      hint.style.display = 'none';
      playBtn.textContent = ctx.t('resume');
      restartBtn.textContent = ctx.t('restart');
      settingsBtn.textContent = ctx.t('settings');
      actions.replaceChildren(playBtn, restartBtn, settingsBtn);
    } else if (mode === 'gameover' || mode === 'victory') {
      wrap.className = 'dv-screen-wrap dv-center';
      kicker.textContent = ctx.t('title');
      kicker.style.display = 'inline-block';
      heading.textContent = mode === 'victory' ? ctx.t('victory') : ctx.t('gameOver');
      sub.style.display = 'none';
      hint.style.display = 'none';

      const sBox = mk('div', 'dv-stat-box');
      sBox.append(mk('span', 'dv-stat-k', ctx.t('screenFinalScore')), mk('span', 'dv-stat-v', String(insp.score)));
      const wBox = mk('div', 'dv-stat-box');
      wBox.append(mk('span', 'dv-stat-k', ctx.t('screenStageReached')), mk('span', 'dv-stat-v', ctx.t('hudStage', { n: world.stage })));
      const mBox = mk('div', 'dv-stat-box');
      mBox.append(mk('span', 'dv-stat-k', ctx.t('screenMedal')), mk('span', 'dv-stat-v', ctx.t(`medal${world.lastMedal}`)));
      statsRow.replaceChildren(sBox, wBox, mBox);
      statsRow.style.display = 'flex';

      playBtn.textContent = ctx.t('playAgain');
      settingsBtn.textContent = ctx.t('settings');
      actions.replaceChildren(playBtn, settingsBtn);
    }
  };

  return {
    update(world: DriftingWorld, insp: WorldInspection, mode: GameMode): void {
      if (mode === 'playing') return;
      renderMode(world, insp, mode);
    },
    dispose(): void {
      wrap.remove();
      styleEl.remove();
    },
  };
}
