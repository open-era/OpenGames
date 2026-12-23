import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import { OVERDRIVE_MAX, PLAYER_DASH_COOLDOWN, PLAYER_MAX_HP } from '../content/waves.ts';
import type { BastionWorld } from '../sim/types.ts';

const HUD_CSS = `
.ab-hud {
  position: absolute;
  inset: 0;
  padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  font-family: var(--og-font, system-ui, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
  color: #f1f5f9;
  pointer-events: none;
}
.ab-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.ab-panel {
  background: linear-gradient(155deg, rgba(7, 13, 28, 0.9), rgba(14, 24, 46, 0.82));
  border: 1px solid rgba(56, 189, 248, 0.34);
  border-bottom: 2px solid rgba(0, 229, 255, 0.65);
  border-radius: 6px;
  clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px));
  padding: 8px 14px;
  box-shadow: 0 6px 20px rgba(2, 6, 18, 0.48);
  backdrop-filter: blur(8px);
}
.ab-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 218px;
}
.ab-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ab-label {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #94a3b8;
  line-height: 1.1;
}
.ab-val-sm {
  font-size: 14px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: #e0f2fe;
  line-height: 1.1;
}
.ab-cells {
  display: flex;
  gap: 5px;
}
.ab-cell {
  flex: 1;
  height: 11px;
  border-radius: 2px;
  background: rgba(15, 23, 42, 0.62);
  border: 1px solid rgba(148, 163, 184, 0.3);
  transition: background 120ms ease, border-color 120ms ease;
}
.ab-cell-on {
  background: linear-gradient(90deg, #0284c7, #00f5ff);
  border-color: #bae6fd;
}
.ab-cell-low {
  background: linear-gradient(90deg, #be123c, #fb7185);
  border-color: #fecdd3;
}
.ab-track {
  width: 100%;
  height: 7px;
  border-radius: 99px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.24);
  overflow: hidden;
}
.ab-fill-core {
  height: 100%;
  width: 100%;
  background: linear-gradient(90deg, #0ea5e9, #38bdf8, #7df9ff);
  transform-origin: left center;
}
.ab-fill-core-low {
  background: linear-gradient(90deg, #e11d48, #fb7185);
}
.ab-fill-od {
  height: 100%;
  width: 100%;
  background: linear-gradient(90deg, #7c3aed, #38bdf8);
  transform-origin: left center;
}
.ab-fill-od-ready {
  background: linear-gradient(90deg, #f59e0b, #fde047, #7df9ff);
}
.ab-fill-dash {
  height: 100%;
  width: 100%;
  background: linear-gradient(90deg, #38bdf8, #a5f3fc);
  transform-origin: left center;
}
.ab-center {
  text-align: center;
  min-width: 196px;
}
.ab-wave-title {
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 0.08em;
  color: #e0f2fe;
}
.ab-wave-boss {
  color: #fde047;
}
.ab-right {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.ab-score-panel {
  text-align: right;
  min-width: 132px;
}
.ab-score-val {
  font-size: 22px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  color: #fde047;
  line-height: 1.05;
}
.ab-combo {
  font-size: 14px;
  font-weight: 800;
  color: #38bdf8;
  margin-top: 2px;
}
.ab-btn {
  pointer-events: auto;
  cursor: pointer;
  width: 40px;
  height: 40px;
  border-radius: 6px;
  border: 1px solid rgba(56, 189, 248, 0.4);
  background: rgba(10, 18, 36, 0.88);
  color: #e2e8f0;
  font-weight: 800;
  font-size: 15px;
}
.ab-btn:hover {
  border-color: #00f5ff;
  color: #ffffff;
}
.ab-bottom {
  display: flex;
  justify-content: center;
}
.ab-ability-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 6px 16px;
}
.ab-od-pill {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 185px;
}
.ab-dash-pill {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 120px;
}
.ab-ready-text {
  color: #fde047;
}
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mountBastionHud(ctx: HudMountContext): BespokeHudHandle<BastionWorld> {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_CSS;
  document.head.appendChild(styleEl);

  const root = el('div', 'ab-hud');
  const topRow = el('div', 'ab-top');

  // Top-left: Vanguard Hull cells + Sanctuary Core Integrity meter
  const leftPanel = el('div', 'ab-panel ab-left');
  const hpRow = el('div', 'ab-row');
  const hpLbl = el('span', 'ab-label', 'VANGUARD');
  const hpVal = el('span', 'ab-val-sm', `${PLAYER_MAX_HP}/${PLAYER_MAX_HP}`);
  hpRow.append(hpLbl, hpVal);

  const cellsWrap = el('div', 'ab-cells');
  const cells: HTMLElement[] = [];
  for (let i = 0; i < PLAYER_MAX_HP; i += 1) {
    const c = el('div', 'ab-cell ab-cell-on');
    cells.push(c);
    cellsWrap.appendChild(c);
  }

  const coreRow = el('div', 'ab-row');
  const coreLbl = el('span', 'ab-label', 'SANCTUARY');
  const corePctVal = el('span', 'ab-val-sm', '100%');
  coreRow.append(coreLbl, corePctVal);
  const coreTrack = el('div', 'ab-track');
  const coreFill = el('div', 'ab-fill-core');
  coreTrack.appendChild(coreFill);

  leftPanel.append(hpRow, cellsWrap, coreRow, coreTrack);

  // Top-center: Wave status / Boss indicator
  const centerPanel = el('div', 'ab-panel ab-center');
  const centerSub = el('div', 'ab-label', 'BASTION SECTOR');
  const waveVal = el('div', 'ab-wave-title', 'WAVE 01 · 3 HOSTILES');
  centerPanel.append(centerSub, waveVal);

  // Top-right: Tabular Score + Combo + Settings/Pause buttons
  const rightWrap = el('div', 'ab-right');
  const scorePanel = el('div', 'ab-panel ab-score-panel');
  const scoreLbl = el('div', 'ab-label', ctx.t('score'));
  const scoreVal = el('div', 'ab-score-val', '00000');
  const comboVal = el('div', 'ab-combo', 'CHAIN ×1.0');
  scorePanel.append(scoreLbl, scoreVal, comboVal);

  const settingsBtn = el('button', 'ab-btn', '⚙');
  settingsBtn.type = 'button';
  settingsBtn.setAttribute('aria-label', ctx.t('settings'));
  settingsBtn.addEventListener('click', () => ctx.openSettings());

  const pauseBtn = el('button', 'ab-btn', 'II');
  pauseBtn.type = 'button';
  pauseBtn.setAttribute('aria-label', ctx.t('paused'));
  pauseBtn.addEventListener('click', () => ctx.openPause());

  rightWrap.append(scorePanel, settingsBtn, pauseBtn);
  topRow.append(leftPanel, centerPanel, rightWrap);

  // Bottom-center compact Ability Telemetry Bar: Overdrive [E/RMB] + Dash [SHIFT]
  const bottomRow = el('div', 'ab-bottom');
  const abilityBar = el('div', 'ab-panel ab-ability-bar');

  const dashPill = el('div', 'ab-dash-pill');
  const dashLbl = el('span', 'ab-label', 'DASH [SHIFT]');
  const dashTrack = el('div', 'ab-track');
  const dashFill = el('div', 'ab-fill-dash');
  dashTrack.appendChild(dashFill);
  dashPill.append(dashLbl, dashTrack);

  const odPill = el('div', 'ab-od-pill');
  const odLbl = el('span', 'ab-label', 'OVERDRIVE [E]');
  const odTrack = el('div', 'ab-track');
  const odFill = el('div', 'ab-fill-od');
  odTrack.appendChild(odFill);
  odPill.append(odLbl, odTrack);

  abilityBar.append(dashPill, odPill);
  bottomRow.appendChild(abilityBar);

  root.append(topRow, bottomRow);
  ctx.hudRoot.appendChild(root);

  let prevHp = -1;
  let prevCorePct = -1;
  let prevScore = -1;
  let prevCombo = -1;
  let prevWaveText = '';
  let prevOdPct = -1;
  let prevDashPct = -1;

  return {
    update(world: BastionWorld, _inspection: WorldInspection, _mode: GameMode): void {
      if (world.galleryFocus !== null) {
        leftPanel.style.display = 'none';
        rightWrap.style.display = 'none';
        bottomRow.style.display = 'none';
        const tag = `STUDIO GALLERY · ${world.galleryFocus.toUpperCase()}`;
        if (prevWaveText !== tag) {
          centerSub.textContent = 'AETHER BASTION ASSET PROOF';
          waveVal.textContent = tag;
          waveVal.className = 'ab-wave-title';
          prevWaveText = tag;
        }
        return;
      }

      leftPanel.style.display = '';
      rightWrap.style.display = '';
      bottomRow.style.display = '';

      if (world.player.hp !== prevHp) {
        prevHp = world.player.hp;
        hpVal.textContent = `${world.player.hp}/${world.player.maxHp}`;
        const low = world.player.hp <= 2;
        for (let i = 0; i < cells.length; i += 1) {
          const c = cells[i];
          if (!c) continue;
          c.className = i < world.player.hp ? (low ? 'ab-cell ab-cell-low' : 'ab-cell ab-cell-on') : 'ab-cell';
        }
      }

      const corePct = Math.max(0, Math.min(100, Math.round((world.core.hp / Math.max(1, world.core.maxHp)) * 100)));
      if (corePct !== prevCorePct) {
        prevCorePct = corePct;
        corePctVal.textContent = `${corePct}%`;
        coreFill.style.transform = `scaleX(${(corePct / 100).toFixed(2)})`;
        coreFill.className = corePct <= 35 ? 'ab-fill-core ab-fill-core-low' : 'ab-fill-core';
      }

      const bossActive = world.bossActiveId !== null;
      const wText = bossActive
        ? `WAVE ${String(world.wave).padStart(2, '0')} · STORM WARDEN`
        : `WAVE ${String(world.wave).padStart(2, '0')} · ${world.enemies.length} HOSTILES`;
      if (wText !== prevWaveText) {
        prevWaveText = wText;
        centerSub.textContent = bossActive ? 'BOSS ALERT' : 'BASTION SECTOR';
        waveVal.textContent = wText;
        waveVal.className = bossActive ? 'ab-wave-title ab-wave-boss' : 'ab-wave-title';
      }

      if (world.score !== prevScore) {
        prevScore = world.score;
        scoreVal.textContent = String(world.score).padStart(5, '0');
      }

      if (world.player.combo !== prevCombo) {
        prevCombo = world.player.combo;
        const mult = (1 + Math.min(2.5, Math.max(0, world.player.combo - 1) * 0.12)).toFixed(1);
        comboVal.textContent = world.player.combo > 1 ? `CHAIN ×${mult}` : 'CHAIN ×1.0';
      }

      const dashPct = Math.round(Math.max(0, Math.min(1, 1 - world.player.dashCd / PLAYER_DASH_COOLDOWN)) * 100);
      if (dashPct !== prevDashPct) {
        prevDashPct = dashPct;
        dashFill.style.transform = `scaleX(${(dashPct / 100).toFixed(2)})`;
      }

      const odPct = Math.round(Math.max(0, Math.min(1, world.player.overdrive / OVERDRIVE_MAX)) * 100);
      if (odPct !== prevOdPct) {
        prevOdPct = odPct;
        odFill.style.transform = `scaleX(${(odPct / 100).toFixed(2)})`;
        const ready = odPct >= 100;
        odFill.className = ready ? 'ab-fill-od ab-fill-od-ready' : 'ab-fill-od';
        odLbl.textContent = ready ? 'OVERDRIVE READY [E]' : `OVERDRIVE ${odPct}%`;
        odLbl.className = ready ? 'ab-label ab-ready-text' : 'ab-label';
      }
    },
    dispose(): void {
      root.remove();
      styleEl.remove();
    },
  };
}
