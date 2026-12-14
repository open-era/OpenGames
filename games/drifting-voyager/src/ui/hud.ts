/**
 * Bespoke `pixel-frame` world-themed DOM HUD (`cartridge.mountHud`) for Drifting Voyager.
 * Enforces >= 14px legible labels, 100% `ctx.t(...)` i18n coverage (zero untranslated leaks
 * under `lang=xx`), and crisp 2px stepped brass-and-midnight pixel double borders.
 */

import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import { MAX_WARDS, type DriftingWorld } from '../sim/types.ts';

const HUD_CSS = `
.dv-hud {
  position: absolute;
  inset: 0;
  padding: max(12px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 0 max(14px, env(safe-area-inset-left));
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  font-family: "Courier New", Consolas, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", monospace;
  color: #f4e4c1;
  pointer-events: none;
  box-sizing: border-box;
}
.dv-cluster {
  display: flex;
  align-items: stretch;
  gap: 8px;
  flex-wrap: nowrap;
  min-width: 0;
}
.dv-frame {
  background: #0d142b;
  border: 3px solid #e6a02e;
  box-shadow: inset 0 0 0 2px #0b0e1c, 0 4px 0 #0b0e1c;
  border-radius: 0;
  padding: 6px 12px;
  display: flex;
  align-items: center;
  gap: 14px;
  image-rendering: pixelated;
}
.dv-frame-wind {
  border-color: #38bdf8;
}
.dv-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dv-lbl {
  font-size: calc(14px * var(--og-font-scale, 1));
  font-weight: 800;
  color: #ffd15c;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  line-height: 1.1;
  white-space: nowrap;
}
.dv-val {
  font-size: calc(18px * var(--og-font-scale, 1));
  font-weight: 900;
  color: #f4e4c1;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
  white-space: nowrap;
}
.dv-val-haul {
  color: #7dd3fc;
}
.dv-val-combo {
  color: #fb7185;
}
.dv-wards {
  display: flex;
  align-items: center;
  gap: 5px;
  padding-top: 2px;
}
.dv-pip {
  width: 14px;
  height: 16px;
  border: 2px solid #0b0e1c;
  background: #ffd15c;
  box-shadow: inset 0 -4px 0 #ff7a29;
  display: inline-block;
}
.dv-pip-off {
  background: #1e293b;
  box-shadow: none;
}
.dv-focus-track {
  width: 66px;
  height: 12px;
  background: #1e293b;
  border: 2px solid #0b0e1c;
  position: relative;
  margin-top: 3px;
}
.dv-focus-fill {
  height: 100%;
  background: #38bdf8;
  width: 100%;
}
.dv-wind-arrow {
  font-size: calc(18px * var(--og-font-scale, 1));
  font-weight: 900;
  color: #7dd3fc;
  letter-spacing: 0.03em;
  white-space: nowrap;
}
.dv-wind-shift {
  color: #ffd15c;
}
.dv-btn {
  pointer-events: auto;
  cursor: pointer;
  min-width: 44px;
  height: 46px;
  padding: 0 10px;
  border-radius: 0;
  border: 3px solid #e6a02e;
  box-shadow: inset 0 0 0 2px #0b0e1c, 0 3px 0 #0b0e1c;
  background: #151e38;
  color: #f4e4c1;
  font-family: inherit;
  font-size: calc(15px * var(--og-font-scale, 1));
  font-weight: 900;
  outline: none;
}
.dv-btn:hover,
.dv-btn:focus-visible {
  background: #23335c;
  border-color: #ffd15c;
  box-shadow: inset 0 0 0 2px #ffd15c, 0 3px 0 #0b0e1c;
}
@media (max-width: 900px) {
  .dv-hud { padding: 6px 6px 0 6px; gap: 4px; }
  .dv-frame { padding: 4px 6px; gap: 6px; }
  .dv-lbl { font-size: 14px; }
  .dv-val, .dv-wind-arrow { font-size: 15px; }
  .dv-hide-sm { display: none; }
}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatSplit(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export function mountVoyagerHud(ctx: HudMountContext): BespokeHudHandle<DriftingWorld> {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_CSS;
  document.head.appendChild(styleEl);

  const root = el('div', 'dv-hud');

  // Left Cluster: Stage + Lantern Wards + Focus
  const leftCluster = el('div', 'dv-cluster');
  const stageFrame = el('div', 'dv-frame');

  const stageStat = el('div', 'dv-stat');
  const stageLbl = el('span', 'dv-lbl', ctx.t('level'));
  const stageVal = el('span', 'dv-val', ctx.t('hudStage', { n: 1 }));
  stageStat.append(stageLbl, stageVal);

  const wardStat = el('div', 'dv-stat');
  const wardLbl = el('span', 'dv-lbl', ctx.t('hudWards'));
  const wardRow = el('div', 'dv-wards');
  const wardPips: HTMLSpanElement[] = [];
  for (let i = 0; i < MAX_WARDS; i++) {
    const pip = el('span', 'dv-pip');
    wardPips.push(pip);
    wardRow.append(pip);
  }
  wardStat.append(wardLbl, wardRow);

  const focusStat = el('div', 'dv-stat dv-hide-sm');
  const focusLbl = el('span', 'dv-lbl', ctx.t('hudFocus'));
  const focusTrack = el('div', 'dv-focus-track');
  const focusFill = el('div', 'dv-focus-fill');
  focusTrack.append(focusFill);
  focusStat.append(focusLbl, focusTrack);

  stageFrame.append(stageStat, wardStat, focusStat);
  leftCluster.append(stageFrame);

  // Center Cluster: Live Wind-Vane Gauge + Speedrun Split Timer
  const centerCluster = el('div', 'dv-cluster');
  const windFrame = el('div', 'dv-frame dv-frame-wind');

  const windStat = el('div', 'dv-stat');
  const windLbl = el('span', 'dv-lbl', ctx.t('hudWind'));
  const windVal = el('span', 'dv-wind-arrow', `<< ${ctx.t('hudKt', { n: 5 })}`);
  windStat.append(windLbl, windVal);

  const timerStat = el('div', 'dv-stat dv-hide-sm');
  const timerLbl = el('span', 'dv-lbl', ctx.t('hudSplit'));
  const timerVal = el('span', 'dv-val', '0:00');
  timerStat.append(timerLbl, timerVal);

  windFrame.append(windStat, timerStat);
  centerCluster.append(windFrame);

  // Right Cluster: Banked Score + Unbanked Haul + Combo + Controls
  const rightCluster = el('div', 'dv-cluster');
  const scoreFrame = el('div', 'dv-frame');

  const scoreStat = el('div', 'dv-stat');
  const scoreLbl = el('span', 'dv-lbl', ctx.t('score'));
  const scoreVal = el('span', 'dv-val', '0');
  scoreStat.append(scoreLbl, scoreVal);

  const haulStat = el('div', 'dv-stat dv-hide-sm');
  const haulLbl = el('span', 'dv-lbl', ctx.t('hudHaul'));
  const haulVal = el('span', 'dv-val dv-val-haul', '+0');
  haulStat.append(haulLbl, haulVal);

  const comboStat = el('div', 'dv-stat dv-hide-sm');
  const comboLbl = el('span', 'dv-lbl', ctx.t('hudChain'));
  const comboVal = el('span', 'dv-val dv-val-combo', ctx.t('hudMult', { m: '1' }));
  comboStat.append(comboLbl, comboVal);

  scoreFrame.append(scoreStat, haulStat, comboStat);

  const settingsBtn = el('button', 'dv-btn', ctx.t('hudCfg'));
  settingsBtn.type = 'button';
  settingsBtn.setAttribute('aria-label', ctx.t('settings'));
  settingsBtn.addEventListener('click', () => ctx.openSettings());

  const pauseBtn = el('button', 'dv-btn', '❚❚');
  pauseBtn.type = 'button';
  pauseBtn.setAttribute('aria-label', ctx.t('paused'));
  pauseBtn.addEventListener('click', () => ctx.openPause());

  rightCluster.append(scoreFrame, settingsBtn, pauseBtn);
  root.append(leftCluster, centerCluster, rightCluster);
  ctx.hudRoot.appendChild(root);

  let prevScore = -1;
  let prevHaul = -1;
  let prevStage = -1;
  let prevWards = -1;
  let prevCombo = -1;
  let prevWindKt = 9999;
  let prevWindShift = false;
  let prevSec = -1;
  let prevFocusPct = -1;

  return {
    update(world: DriftingWorld, _insp: WorldInspection, mode: GameMode): void {
      root.style.display = world.galleryMode || mode === 'title' ? 'none' : 'flex';
      if (world.galleryMode) return;

      if (world.score !== prevScore) {
        prevScore = world.score;
        scoreVal.textContent = String(world.score);
      }
      if (world.unbankedHaul !== prevHaul) {
        prevHaul = world.unbankedHaul;
        haulVal.textContent = `+${world.unbankedHaul}`;
      }
      if (world.stage !== prevStage) {
        prevStage = world.stage;
        stageVal.textContent = ctx.t('hudStage', { n: world.stage });
      }
      if (world.archer.wards !== prevWards) {
        prevWards = world.archer.wards;
        for (let i = 0; i < wardPips.length; i++) {
          wardPips[i]!.className = i < world.archer.wards ? 'dv-pip' : 'dv-pip dv-pip-off';
        }
      }
      if (world.combo !== prevCombo) {
        prevCombo = world.combo;
        const mult = (1 + Math.min(3, world.combo * 0.25)).toFixed(2).replace(/\.00$/, '');
        comboVal.textContent = ctx.t('hudMult', { m: mult });
      }
      const windKt = Math.round(world.wind.current * 0.15);
      const shifting = world.wind.telegraphSec > 0;
      if (windKt !== prevWindKt || shifting !== prevWindShift) {
        prevWindKt = windKt;
        prevWindShift = shifting;
        const arrows = Math.abs(windKt) >= 16 ? (windKt >= 0 ? '>>>' : '<<<') : windKt >= 0 ? '>>' : '<<';
        windVal.textContent = `${arrows} ${ctx.t('hudKt', { n: Math.abs(windKt) })}`;
        windVal.className = shifting ? 'dv-wind-arrow dv-wind-shift' : 'dv-wind-arrow';
      }
      const sec = Math.floor(world.stageTime);
      if (sec !== prevSec) {
        prevSec = sec;
        timerVal.textContent = formatSplit(sec);
      }
      const focusPct = Math.round(world.archer.focusMeter * 100);
      if (focusPct !== prevFocusPct) {
        prevFocusPct = focusPct;
        focusFill.style.width = `${focusPct}%`;
      }
    },
    dispose(): void {
      root.remove();
      styleEl.remove();
    },
  };
}
