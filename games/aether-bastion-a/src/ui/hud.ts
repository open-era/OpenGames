import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import { DASH_COOLDOWN, OVERDRIVE_MAX, PLAYER_MAX_HP, type BastionWorld } from '../sim/types.ts';

const HUD_CSS = `
.ab-hud {
  position: absolute;
  inset: 0;
  padding: max(12px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right)) 0 max(18px, env(safe-area-inset-left));
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  font-family: var(--og-font, system-ui, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif);
  color: #f1f5f9;
  pointer-events: none;
}
.ab-frame {
  position: relative;
  background: linear-gradient(155deg, rgba(8, 13, 28, 0.9), rgba(16, 24, 48, 0.8));
  border: 1px solid rgba(0, 245, 255, 0.34);
  border-bottom: 2px solid rgba(0, 245, 255, 0.72);
  border-radius: 6px;
  padding: 8px 13px;
  backdrop-filter: blur(8px);
  box-shadow: 0 6px 20px rgba(2, 6, 20, 0.45), inset 0 1px 0 rgba(125, 211, 252, 0.16);
}
.ab-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 212px;
}
.ab-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ab-label {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #94a3b8;
}
.ab-hp-cells {
  display: flex;
  gap: 4px;
}
.ab-hp-cell {
  flex: 1;
  height: 10px;
  border-radius: 2px;
  background: rgba(30, 41, 59, 0.55);
  border: 1px solid rgba(148, 163, 184, 0.28);
}
.ab-hp-on {
  background: linear-gradient(90deg, #06b6d4, #38bdf8);
  border-color: #bae6fd;
  box-shadow: 0 0 8px rgba(0, 245, 255, 0.45);
}
.ab-hp-low {
  background: linear-gradient(90deg, #e11d48, #fb7185);
  border-color: #fecdd3;
}
.ab-track {
  flex: 1;
  height: 7px;
  border-radius: 99px;
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.22);
  overflow: hidden;
}
.ab-fill {
  height: 100%;
  width: 100%;
  transform-origin: left center;
}
.ab-dash-fill {
  background: linear-gradient(90deg, #0ea5e9, #67e8f9);
}
.ab-od-fill {
  background: linear-gradient(90deg, #f59e0b, #fde047);
}
.ab-od-ready {
  color: #fde047 !important;
  text-shadow: 0 0 8px rgba(253, 224, 71, 0.6);
}
.ab-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 224px;
  text-align: center;
}
.ab-wave-title {
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 0.09em;
  color: #e0f2fe;
}
.ab-core-wrap {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
}
.ab-core-fill {
  background: linear-gradient(90deg, #06b6d4, #34d399);
}
.ab-core-low {
  background: linear-gradient(90deg, #e11d48, #fb7185);
}
.ab-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ab-score-panel {
  text-align: right;
  min-width: 132px;
}
.ab-score-val {
  font-size: 21px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  color: #fde047;
  line-height: 1.05;
}
.ab-combo {
  font-size: 13px;
  font-weight: 800;
  color: #38bdf8;
}
.ab-btn {
  pointer-events: auto;
  cursor: pointer;
  width: 38px;
  height: 38px;
  border-radius: 6px;
  border: 1px solid rgba(0, 245, 255, 0.35);
  background: rgba(11, 18, 36, 0.88);
  color: #e2e8f0;
  font-weight: 800;
  font-size: 15px;
}
.ab-btn:hover {
  border-color: #00f5ff;
  color: #00f5ff;
}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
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

  // Left: Vanguard Armor Cells + Phase Dash + Overdrive Reactor
  const left = el('div', 'ab-frame ab-left');
  const hpHeader = el('div', 'ab-row');
  const hpLabel = el('span', 'ab-label', 'VANGUARD ARMOR');
  const shieldBadge = el('span', 'ab-label', '');
  hpHeader.append(hpLabel, shieldBadge);

  const cellsWrap = el('div', 'ab-hp-cells');
  const cells: HTMLElement[] = [];
  for (let i = 0; i < PLAYER_MAX_HP; i += 1) {
    const c = el('div', 'ab-hp-cell ab-hp-on');
    cells.push(c);
    cellsWrap.appendChild(c);
  }

  const dashRow = el('div', 'ab-row');
  const dashLbl = el('span', 'ab-label', 'DASH');
  const dashTrack = el('div', 'ab-track');
  const dashFill = el('div', 'ab-fill ab-dash-fill');
  dashTrack.appendChild(dashFill);
  dashRow.append(dashLbl, dashTrack);

  const odRow = el('div', 'ab-row');
  const odLbl = el('span', 'ab-label', 'OVERDRIVE');
  const odTrack = el('div', 'ab-track');
  const odFill = el('div', 'ab-fill ab-od-fill');
  odTrack.appendChild(odFill);
  odRow.append(odLbl, odTrack);

  left.append(hpHeader, cellsWrap, dashRow, odRow);

  // Center: Wave Status + Sanctuary Core Integrity
  const center = el('div', 'ab-frame ab-center');
  const waveVal = el('div', 'ab-wave-title', `${ctx.t('wave')} 01`);
  const coreWrap = el('div', 'ab-core-wrap');
  const coreLbl = el('span', 'ab-label', 'CORE');
  const coreTrack = el('div', 'ab-track');
  const coreFill = el('div', 'ab-fill ab-core-fill');
  const corePct = el('span', 'ab-label', '100%');
  coreTrack.appendChild(coreFill);
  coreWrap.append(coreLbl, coreTrack, corePct);
  center.append(waveVal, coreWrap);

  // Right: Tabular Score + Combo + Settings/Pause
  const right = el('div', 'ab-right');
  const scorePanel = el('div', 'ab-frame ab-score-panel');
  const scoreTop = el('div', 'ab-row');
  const scoreLbl = el('span', 'ab-label', ctx.t('score'));
  const comboLbl = el('span', 'ab-combo', 'x1.0');
  scoreTop.append(scoreLbl, comboLbl);
  const scoreVal = el('div', 'ab-score-val', '00000');
  scorePanel.append(scoreTop, scoreVal);

  const settingsBtn = el('button', 'ab-btn', '⚙');
  settingsBtn.type = 'button';
  settingsBtn.setAttribute('aria-label', ctx.t('settings'));
  settingsBtn.addEventListener('click', () => ctx.openSettings());

  const pauseBtn = el('button', 'ab-btn', 'II');
  pauseBtn.type = 'button';
  pauseBtn.setAttribute('aria-label', ctx.t('paused'));
  pauseBtn.addEventListener('click', () => ctx.openPause());

  right.append(scorePanel, settingsBtn, pauseBtn);
  root.append(left, center, right);
  ctx.hudRoot.appendChild(root);

  let prevHp = -1;
  let prevShield = -1;
  let prevScore = -1;
  let prevCombo = -1;
  let prevDashPct = -1;
  let prevOdPct = -1;
  let prevCorePct = -1;
  let prevWaveText = '';

  return {
    update(world: BastionWorld, _inspection: WorldInspection, _mode: GameMode): void {
      if (world.galleryFocus !== null) {
        left.style.display = 'none';
        right.style.display = 'none';
        coreWrap.style.display = 'none';
        const tag = `STUDIO GALLERY · ${world.galleryFocus.toUpperCase()}`;
        if (prevWaveText !== tag) {
          waveVal.textContent = tag;
          prevWaveText = tag;
        }
        return;
      }

      left.style.display = '';
      right.style.display = '';
      coreWrap.style.display = '';

      if (world.player.hp !== prevHp) {
        prevHp = world.player.hp;
        const low = world.player.hp <= 1;
        for (let i = 0; i < cells.length; i += 1) {
          const c = cells[i];
          if (!c) continue;
          c.className = i < world.player.hp ? (low ? 'ab-hp-cell ab-hp-low' : 'ab-hp-cell ab-hp-on') : 'ab-hp-cell';
        }
      }

      const sh = world.player.shieldTimer > 0 ? world.player.shieldHp : 0;
      if (sh !== prevShield) {
        prevShield = sh;
        shieldBadge.textContent = sh > 0 ? `AEGIS x${sh}` : '';
        shieldBadge.style.color = '#38bdf8';
      }

      const dashP = Math.round(Math.max(0, Math.min(1, 1 - world.player.dashCd / DASH_COOLDOWN)) * 100);
      if (dashP !== prevDashPct) {
        prevDashPct = dashP;
        dashFill.style.transform = `scaleX(${(dashP / 100).toFixed(2)})`;
        dashLbl.textContent = dashP >= 100 ? 'DASH RDY' : 'DASH';
      }

      const odP = Math.round(Math.max(0, Math.min(1, world.player.overdrive / OVERDRIVE_MAX)) * 100);
      if (odP !== prevOdPct) {
        prevOdPct = odP;
        odFill.style.transform = `scaleX(${(odP / 100).toFixed(2)})`;
        if (odP >= 100) {
          odLbl.textContent = 'OVERDRIVE [E]';
          odLbl.classList.add('ab-od-ready');
        } else {
          odLbl.textContent = `OD ${odP}%`;
          odLbl.classList.remove('ab-od-ready');
        }
      }

      const cPct = Math.round(Math.max(0, Math.min(1, world.core.hp / Math.max(1, world.core.maxHp))) * 100);
      if (cPct !== prevCorePct) {
        prevCorePct = cPct;
        coreFill.style.transform = `scaleX(${(cPct / 100).toFixed(2)})`;
        coreFill.className = cPct <= 35 ? 'ab-fill ab-core-low' : 'ab-fill ab-core-fill';
        corePct.textContent = `${cPct}%`;
      }

      const hasBoss = world.enemies.some((e) => e.kind === 'boss');
      const waveText = hasBoss
        ? `WAVE ${String(world.wave).padStart(2, '0')} · STORM WARDEN`
        : `WAVE ${String(world.wave).padStart(2, '0')} · ${world.enemies.length} HOSTILES`;
      if (waveText !== prevWaveText) {
        prevWaveText = waveText;
        waveVal.textContent = waveText;
      }

      if (world.score !== prevScore) {
        prevScore = world.score;
        scoreVal.textContent = String(world.score).padStart(5, '0');
      }

      if (world.combo !== prevCombo) {
        prevCombo = world.combo;
        const mult = (1 + (world.combo - 1) * 0.15).toFixed(1);
        comboLbl.textContent = `x${mult}`;
      }
    },
    dispose(): void {
      root.remove();
      styleEl.remove();
    },
  };
}
