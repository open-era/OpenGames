import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import { DASH_COOLDOWN, OVERDRIVE_MAX } from '../content/catalog.ts';
import type { AetherWorld } from '../sim/types.ts';

const HUD_CSS = `
.ab-hud {
  position: absolute;
  inset: 0;
  padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  font-family: var(--og-font, "Segoe UI", system-ui, -apple-system, sans-serif);
  color: #e2e8f0;
  pointer-events: none;
}
.ab-panel {
  background: linear-gradient(155deg, rgba(8, 13, 28, 0.90), rgba(16, 24, 48, 0.82));
  border: 1px solid rgba(56, 189, 248, 0.34);
  border-bottom: 2px solid rgba(34, 211, 238, 0.72);
  border-radius: 10px;
  padding: 8px 14px;
  box-shadow: 0 8px 24px rgba(2, 6, 20, 0.48), inset 0 1px 0 rgba(165, 243, 252, 0.14);
  backdrop-filter: blur(8px);
}
.ab-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 244px;
}
.ab-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.ab-label {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #94a3b8;
  white-space: nowrap;
}
.ab-val-sm {
  font-size: 14px;
  font-weight: 800;
  color: #e0f2fe;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ab-cells {
  display: flex;
  gap: 5px;
  flex: 1;
}
.ab-cell {
  flex: 1;
  height: 10px;
  border-radius: 3px;
  background: rgba(30, 41, 59, 0.55);
  border: 1px solid rgba(148, 163, 184, 0.28);
  transition: background 120ms ease;
}
.ab-cell-on {
  background: linear-gradient(90deg, #06b6d4, #67e8f9);
  border-color: #cffafe;
  box-shadow: 0 0 8px rgba(34, 211, 238, 0.45);
}
.ab-cell-low {
  background: linear-gradient(90deg, #e11d48, #fb7185);
  border-color: #fecdd3;
}
.ab-track {
  flex: 1;
  height: 8px;
  border-radius: 99px;
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.22);
  overflow: hidden;
  min-width: 84px;
}
.ab-fill {
  height: 100%;
  width: 100%;
  border-radius: 99px;
  transform-origin: left center;
}
.ab-fill-core {
  background: linear-gradient(90deg, #0ea5e9, #34d399);
}
.ab-fill-dash {
  background: linear-gradient(90deg, #38bdf8, #818cf8);
}
.ab-fill-od {
  background: linear-gradient(90deg, #a855f7, #f59e0b);
}
.ab-fill-od-ready {
  background: linear-gradient(90deg, #fde047, #38bdf8);
  box-shadow: 0 0 10px rgba(253, 224, 71, 0.65);
}
.ab-center {
  text-align: center;
  padding: 8px 20px;
  min-width: 248px;
}
.ab-center-boss {
  border-color: rgba(192, 132, 252, 0.65);
  border-bottom-color: #c084fc;
}
.ab-wave-title {
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 0.06em;
  color: #f0f9ff;
  white-space: nowrap;
}
.ab-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ab-score-panel {
  text-align: right;
  min-width: 166px;
}
.ab-score-top {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}
.ab-combo {
  font-size: 14px;
  font-weight: 900;
  color: #fde047;
  white-space: nowrap;
}
.ab-score-val {
  font-size: 22px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  color: #fde047;
  line-height: 1.08;
  white-space: nowrap;
}
.ab-btn {
  pointer-events: auto;
  cursor: pointer;
  min-width: 40px;
  height: 40px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid rgba(56, 189, 248, 0.4);
  background: rgba(10, 16, 34, 0.88);
  color: #e2e8f0;
  font-weight: 800;
  font-size: 15px;
  white-space: nowrap;
}
.ab-btn:hover {
  border-color: #38bdf8;
  color: #ffffff;
}
`;

function mk<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mountAetherHud(ctx: HudMountContext): BespokeHudHandle<AetherWorld> {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_CSS;
  document.head.appendChild(styleEl);

  const root = mk('div', 'ab-hud');

  // Left: Vanguard HP + Core Integrity + Dash/Overdrive bars
  const leftPanel = mk('div', 'ab-panel ab-left');
  const hpRow = mk('div', 'ab-row');
  const hpLbl = mk('span', 'ab-label', 'VANGUARD');
  const cellsWrap = mk('div', 'ab-cells');
  const cells: HTMLElement[] = [];
  for (let i = 0; i < 5; i += 1) {
    const c = mk('div', 'ab-cell ab-cell-on');
    cells.push(c);
    cellsWrap.appendChild(c);
  }
  hpRow.append(hpLbl, cellsWrap);

  const coreRow = mk('div', 'ab-row');
  const coreLbl = mk('span', 'ab-label', 'CORE');
  const coreTrack = mk('div', 'ab-track');
  const coreFill = mk('div', 'ab-fill ab-fill-core');
  coreTrack.appendChild(coreFill);
  const coreVal = mk('span', 'ab-val-sm', '100%');
  coreRow.append(coreLbl, coreTrack, coreVal);

  const capRow = mk('div', 'ab-row');
  const dashLbl = mk('span', 'ab-label', 'DASH');
  const dashTrack = mk('div', 'ab-track');
  const dashFill = mk('div', 'ab-fill ab-fill-dash');
  dashTrack.appendChild(dashFill);
  const odLbl = mk('span', 'ab-label', 'OD');
  const odTrack = mk('div', 'ab-track');
  const odFill = mk('div', 'ab-fill ab-fill-od');
  odTrack.appendChild(odFill);
  capRow.append(dashLbl, dashTrack, odLbl, odTrack);

  leftPanel.append(hpRow, coreRow, capRow);

  // Center: Wave & Hostiles / Boss Status (or Gallery Header)
  const centerPanel = mk('div', 'ab-panel ab-center');
  const centerSub = mk('div', 'ab-label', 'BASTION STATUS');
  const centerMain = mk('div', 'ab-wave-title', 'WAVE 01 · 04 FOES');
  centerPanel.append(centerSub, centerMain);

  // Right: Score + Combo + Settings & Pause
  const rightWrap = mk('div', 'ab-right');
  const scorePanel = mk('div', 'ab-panel ab-score-panel');
  const scoreTop = mk('div', 'ab-score-top');
  const comboEl = mk('span', 'ab-combo', '×1');
  const scoreLbl = mk('span', 'ab-label', ctx.t('score'));
  scoreTop.append(comboEl, scoreLbl);
  const scoreVal = mk('div', 'ab-score-val', '00000');
  scorePanel.append(scoreTop, scoreVal);

  const settingsBtn = mk('button', 'ab-btn', '⚙');
  settingsBtn.type = 'button';
  settingsBtn.setAttribute('aria-label', ctx.t('settings'));
  settingsBtn.addEventListener('click', () => ctx.openSettings());

  const pauseBtn = mk('button', 'ab-btn', 'II');
  pauseBtn.type = 'button';
  pauseBtn.setAttribute('aria-label', ctx.t('paused'));
  pauseBtn.addEventListener('click', () => ctx.openPause());

  rightWrap.append(scorePanel, settingsBtn, pauseBtn);
  root.append(leftPanel, centerPanel, rightWrap);
  ctx.hudRoot.appendChild(root);

  let prevHp = -1;
  let prevCorePct = -1;
  let prevDashPct = -1;
  let prevOdPct = -1;
  let prevCenter = '';
  let prevScore = -1;
  let prevCombo = -1;

  return {
    update(w: AetherWorld, _inspection: WorldInspection, mode: GameMode): void {
      if (w.galleryFocus !== null) {
        leftPanel.style.display = 'none';
        rightWrap.style.display = 'none';
        centerPanel.style.display = '';
        centerPanel.className = 'ab-panel ab-center';
        const tag = `STUDIO GALLERY · ${w.galleryFocus.toUpperCase()}`;
        if (prevCenter !== tag) {
          prevCenter = tag;
          centerSub.textContent = 'ACTORS & OPENVFX SHOWCASE';
          centerMain.textContent = tag;
        }
        return;
      }

      // Hide HUD cleanly on Title screen so the title vista stays pristine
      const isTitle = mode === 'title';
      leftPanel.style.display = isTitle ? 'none' : '';
      centerPanel.style.display = isTitle ? 'none' : '';
      rightWrap.style.display = isTitle ? 'none' : '';
      if (isTitle) return;

      if (w.hp !== prevHp) {
        prevHp = w.hp;
        const low = w.hp <= 1;
        for (let i = 0; i < cells.length; i += 1) {
          const c = cells[i];
          if (!c) continue;
          c.className = i < w.hp ? (low ? 'ab-cell ab-cell-low' : 'ab-cell ab-cell-on') : 'ab-cell';
        }
      }

      const corePct = Math.round((w.coreHp / Math.max(1, w.coreMaxHp)) * 100);
      if (corePct !== prevCorePct) {
        prevCorePct = corePct;
        coreFill.style.transform = `scaleX(${(corePct / 100).toFixed(2)})`;
        coreVal.textContent = `${corePct}%`;
      }

      const dashPct = Math.round(Math.max(0, Math.min(1, 1 - w.dashCd / DASH_COOLDOWN)) * 100);
      if (dashPct !== prevDashPct) {
        prevDashPct = dashPct;
        dashFill.style.transform = `scaleX(${(dashPct / 100).toFixed(2)})`;
      }

      const odPct = Math.round(Math.max(0, Math.min(1, w.overdrive / OVERDRIVE_MAX)) * 100);
      if (odPct !== prevOdPct) {
        prevOdPct = odPct;
        odFill.style.transform = `scaleX(${(odPct / 100).toFixed(2)})`;
        odFill.className = odPct >= 100 ? 'ab-fill ab-fill-od-ready' : 'ab-fill ab-fill-od';
        odLbl.textContent = odPct >= 100 ? 'OD [E]' : 'OD';
        odLbl.style.color = odPct >= 100 ? '#fde047' : '#94a3b8';
      }

      const hasBoss = w.enemies.some((e) => e.kind === 'warden');
      const centerKey = hasBoss
        ? `BOSS · STORM WARDEN · W${String(w.wave).padStart(2, '0')}`
        : `WAVE ${String(w.wave).padStart(2, '0')} · ${String(w.enemies.length).padStart(2, '0')} FOES`;
      if (centerKey !== prevCenter) {
        prevCenter = centerKey;
        centerPanel.className = hasBoss ? 'ab-panel ab-center ab-center-boss' : 'ab-panel ab-center';
        centerSub.textContent = hasBoss ? 'ELITE THREAT ACTIVE' : 'BASTION STATUS';
        centerMain.textContent = centerKey;
      }

      if (w.score !== prevScore) {
        prevScore = w.score;
        scoreVal.textContent = String(w.score).padStart(5, '0');
      }
      if (w.combo !== prevCombo) {
        prevCombo = w.combo;
        comboEl.textContent = `×${w.combo}`;
      }
    },
    dispose(): void {
      root.remove();
      styleEl.remove();
    },
  };
}
