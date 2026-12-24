import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import { DASH_CD, OVERDRIVE_MAX, PLAYER_MAX_HP, WAVES } from '../content/waves.ts';
import type { BastionWorld } from '../sim/types.ts';

const HUD_CSS = `
.ab-hud {
  position: absolute;
  inset: 0;
  overflow: hidden;
  box-sizing: border-box;
  padding: max(10px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  font-family: var(--og-font, system-ui, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
  color: #eaf8ff;
  pointer-events: none;
  user-select: none;
  text-shadow: 0 1px 4px rgba(3, 8, 20, 0.85);
}
.ab-hud * { box-sizing: border-box; }
.ab-top, .ab-bottom {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
}
.ab-top { align-items: stretch; }
.ab-bottom { align-items: flex-end; }
.ab-panel {
  position: relative;
  background:
    linear-gradient(180deg, rgba(16, 28, 58, 0.88) 0%, rgba(8, 14, 34, 0.86) 100%);
  border: 2px solid rgba(53, 232, 255, 0.42);
  border-radius: 6px;
  box-shadow: 0 0 0 1px rgba(4, 8, 22, 0.9), 0 6px 20px rgba(2, 6, 18, 0.55), inset 0 0 18px rgba(53, 232, 255, 0.08);
  padding: 7px 11px 8px;
  clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
}
.ab-panel::before {
  content: '';
  position: absolute;
  left: 8px; right: 8px; top: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, rgba(125, 246, 255, 0.85), transparent);
  opacity: 0.75;
}
.ab-panel-core { min-width: 236px; border-color: rgba(255, 209, 102, 0.5); }
.ab-panel-core::before { background: linear-gradient(90deg, transparent, rgba(255, 209, 102, 0.9), transparent); }
.ab-panel-wave { min-width: 190px; text-align: center; border-color: rgba(139, 92, 246, 0.62); }
.ab-panel-wave::before { background: linear-gradient(90deg, transparent, rgba(200, 160, 255, 0.95), transparent); }
.ab-panel-score { min-width: 176px; text-align: right; border-color: rgba(255, 61, 154, 0.5); }
.ab-panel-score::before { background: linear-gradient(90deg, transparent, rgba(255, 120, 190, 0.9), transparent); }
.ab-panel-self { min-width: 252px; border-color: rgba(53, 232, 255, 0.55); }
.ab-panel-hints { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; justify-content: center; max-width: 60vw; }
.ab-kicker {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #9fdcf5;
  line-height: 1.15;
}
.ab-panel-core .ab-kicker { color: #ffe2a0; }
.ab-panel-score .ab-kicker { justify-content: flex-end; color: #ffb4d6; }
.ab-panel-wave .ab-kicker { justify-content: center; color: #d4c0ff; }
.ab-gem {
  width: 22px; height: 22px; flex: 0 0 22px;
  display: inline-flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at 40% 35%, rgba(255, 246, 210, 0.95), rgba(255, 209, 102, 0.55) 48%, rgba(80, 48, 10, 0.25) 100%);
  clip-path: polygon(50% 0, 88% 25%, 100% 60%, 72% 100%, 28% 100%, 0 60%, 12% 25%);
  box-shadow: 0 0 10px rgba(255, 209, 102, 0.7);
  color: #2a1604;
  font-size: 11px;
  font-weight: 900;
  text-shadow: none;
  animation: ab-gem 2.2s ease-in-out infinite;
}
@keyframes ab-gem { 0%, 100% { transform: scale(1); filter: brightness(1); } 50% { transform: scale(1.12); filter: brightness(1.25); } }
.ab-bar-row { display: flex; align-items: center; gap: 8px; margin-top: 5px; }
.ab-bar {
  position: relative;
  flex: 1;
  height: 12px;
  min-width: 120px;
  background: rgba(6, 11, 26, 0.9);
  border: 1px solid rgba(148, 190, 230, 0.32);
  border-radius: 3px;
  overflow: hidden;
}
.ab-bar-inner {
  position: absolute; left: 0; top: 0; bottom: 0; width: 100%;
  transform-origin: left center;
  transition: transform 90ms linear;
}
.ab-bar-ticks {
  position: absolute; inset: 0;
  background-image: repeating-linear-gradient(90deg, transparent 0, transparent 9%, rgba(4, 8, 20, 0.7) 9%, rgba(4, 8, 20, 0.7) 10%);
  pointer-events: none;
}
.ab-bar-sheen {
  position: absolute; left: 0; right: 0; top: 0; height: 45%;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0));
  pointer-events: none;
}
.ab-core-fill { background: linear-gradient(90deg, #ffb347 0%, #ffd166 45%, #fff2b8 100%); box-shadow: 0 0 10px rgba(255, 209, 102, 0.65); }
.ab-core-fill.ab-low { background: linear-gradient(90deg, #ff2d55 0%, #ff6a8a 100%); animation: ab-throb 0.7s ease-in-out infinite; }
@keyframes ab-throb { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
.ab-hp-fill { background: linear-gradient(90deg, #1fb6ff 0%, #35e8ff 50%, #9af6ff 100%); box-shadow: 0 0 10px rgba(53, 232, 255, 0.55); }
.ab-hp-fill.ab-low { background: linear-gradient(90deg, #ff2d55 0%, #ff7aa0 100%); box-shadow: 0 0 10px rgba(255, 77, 109, 0.7); }
.ab-shield-fill { background: linear-gradient(90deg, rgba(255, 242, 176, 0.9), rgba(255, 255, 255, 0.95)); box-shadow: 0 0 12px rgba(255, 242, 176, 0.8); }
.ab-val {
  font-size: 14px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  min-width: 62px;
  text-align: right;
  color: #f4fbff;
}
.ab-wave-num {
  font-size: 26px;
  font-weight: 900;
  letter-spacing: 0.06em;
  line-height: 1.05;
  color: #f1e8ff;
  text-shadow: 0 0 14px rgba(160, 110, 255, 0.85), 0 2px 0 rgba(10, 6, 30, 0.9);
  font-variant-numeric: tabular-nums;
}
.ab-wave-sub {
  margin-top: 3px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #b9a6ff;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.ab-timer {
  font-variant-numeric: tabular-nums;
  color: #e6dcff;
  background: rgba(10, 8, 30, 0.7);
  border: 1px solid rgba(160, 130, 255, 0.4);
  border-radius: 3px;
  padding: 0 5px;
  font-size: 11px;
}
.ab-score-val {
  font-size: 25px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.05em;
  line-height: 1.02;
  color: #ffe08a;
  text-shadow: 0 0 14px rgba(255, 190, 80, 0.65), 0 2px 0 rgba(30, 14, 4, 0.9);
}
.ab-score-meta {
  margin-top: 4px;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.ab-combo {
  color: #ff8ac4;
  background: rgba(60, 10, 40, 0.65);
  border: 1px solid rgba(255, 61, 154, 0.6);
  border-radius: 3px;
  padding: 1px 6px;
  font-size: 12px;
  font-weight: 900;
  transition: transform 80ms ease;
}
.ab-combo.ab-pop { transform: scale(1.28); background: rgba(255, 61, 154, 0.45); }
.ab-combo.ab-idle { opacity: 0.45; }
.ab-shards { color: #8df3ff; }
.ab-btns { display: flex; gap: 6px; pointer-events: auto; }
.ab-icon-btn {
  pointer-events: auto;
  cursor: pointer;
  width: 38px; height: 38px;
  border-radius: 6px;
  border: 2px solid rgba(53, 232, 255, 0.42);
  background: linear-gradient(180deg, rgba(20, 34, 70, 0.92), rgba(8, 14, 34, 0.92));
  color: #dff6ff;
  font-weight: 900;
  font-size: 14px;
  box-shadow: 0 4px 14px rgba(2, 6, 18, 0.5);
}
.ab-icon-btn:hover { border-color: #7df6ff; color: #ffffff; }
.ab-icon-btn:active { transform: scale(0.95); }
.ab-od-row { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
.ab-od-bar {
  position: relative; flex: 1; height: 11px;
  background: rgba(6, 11, 26, 0.9);
  border: 1px solid rgba(160, 130, 255, 0.45);
  border-radius: 3px; overflow: hidden;
}
.ab-od-fill {
  position: absolute; left: 0; top: 0; bottom: 0; width: 100%;
  transform-origin: left center;
  background: linear-gradient(90deg, #6d4dff 0%, #4f8dff 45%, #35e8ff 80%, #fff2b0 100%);
  box-shadow: 0 0 10px rgba(110, 130, 255, 0.75);
}
.ab-od-ready {
  background: linear-gradient(90deg, #fff2b0, #ffffff, #ffe08a, #fff2b0);
  background-size: 200% 100%;
  animation: ab-shimmer 0.9s linear infinite;
  box-shadow: 0 0 14px rgba(255, 242, 176, 0.95);
}
@keyframes ab-shimmer { 0% { background-position: 0% 0; } 100% { background-position: 200% 0; } }
.ab-od-tag {
  font-size: 11px; font-weight: 900; letter-spacing: 0.12em;
  color: #cdbfff; min-width: 62px; text-align: right;
  font-variant-numeric: tabular-nums;
}
.ab-od-tag.ab-ready { color: #fff2b0; text-shadow: 0 0 10px rgba(255, 242, 176, 0.95); }
.ab-dash {
  display: inline-flex; align-items: center; gap: 5px;
  margin-left: 6px;
  font-size: 11px; font-weight: 900; letter-spacing: 0.1em;
  color: #9be9ff;
}
.ab-dash-dot {
  width: 9px; height: 9px; border-radius: 2px;
  transform: rotate(45deg);
  background: #35e8ff;
  box-shadow: 0 0 8px rgba(53, 232, 255, 0.9);
  transition: transform 80ms ease, background 120ms ease;
}
.ab-dash-dot.ab-cool { background: #39496b; box-shadow: none; transform: rotate(45deg) scale(0.72); }
.ab-chip {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #bfe9ff;
  background: rgba(8, 14, 34, 0.78);
  border: 1px solid rgba(53, 232, 255, 0.28);
  border-radius: 4px;
  padding: 3px 8px;
  white-space: nowrap;
}
.ab-chip b { color: #fff2b0; font-weight: 900; }
.ab-hidden { display: none !important; }
@media (max-width: 900px) {
  .ab-panel-core { min-width: 150px; }
  .ab-panel-wave { min-width: 124px; }
  .ab-panel-score { min-width: 118px; }
  .ab-panel-self { min-width: 164px; }
  .ab-val { font-size: 12px; min-width: 48px; }
  .ab-wave-num { font-size: 18px; }
  .ab-score-val { font-size: 18px; }
  .ab-kicker { font-size: 9px; letter-spacing: 0.1em; }
  .ab-hints { display: none; }
  .ab-chip { font-size: 9px; padding: 2px 5px; }
}
@media (max-height: 460px) {
  .ab-hints { display: none; }
  .ab-panel { padding: 4px 8px 5px; }
  .ab-wave-num { font-size: 17px; }
  .ab-score-val { font-size: 17px; }
  .ab-bar { height: 9px; }
  .ab-od-bar { height: 8px; }
}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function mountBastionHud(ctx: HudMountContext): BespokeHudHandle<BastionWorld> {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_CSS;
  document.head.appendChild(styleEl);

  const root = el('div', 'ab-hud');

  // ---------- TOP ROW ----------
  const top = el('div', 'ab-top');

  // Sanctuary Core integrity
  const corePanel = el('div', 'ab-panel ab-panel-core');
  const coreKicker = el('div', 'ab-kicker');
  const gem = el('span', 'ab-gem', '◆');
  const coreLbl = el('span', 'ab-kicker-t', '');
  coreKicker.append(gem, coreLbl);
  const coreRow = el('div', 'ab-bar-row');
  const coreBar = el('div', 'ab-bar');
  const coreFill = el('div', 'ab-bar-inner ab-core-fill');
  coreFill.style.transform = 'scaleX(1)';
  coreBar.append(coreFill, el('div', 'ab-bar-ticks'), el('div', 'ab-bar-sheen'));
  const coreVal = el('div', 'ab-val', '100/100');
  coreRow.append(coreBar, coreVal);
  corePanel.append(coreKicker, coreRow);

  // Wave crest
  const wavePanel = el('div', 'ab-panel ab-panel-wave');
  const waveKicker = el('div', 'ab-kicker', '');
  const waveNum = el('div', 'ab-wave-num', '01');
  const waveSub = el('div', 'ab-wave-sub');
  const timerEl = el('span', 'ab-timer', '0:00');
  const waveTag = el('span', '', '');
  waveSub.append(waveTag, timerEl);
  wavePanel.append(waveKicker, waveNum, waveSub);

  // Right cluster: buttons + score
  const rightWrap = el('div', 'ab-btns');
  const scorePanel = el('div', 'ab-panel ab-panel-score');
  const scoreKicker = el('div', 'ab-kicker', '');
  const scoreVal = el('div', 'ab-score-val', '000000');
  const scoreMeta = el('div', 'ab-score-meta');
  const comboEl = el('span', 'ab-combo ab-idle', 'x1');
  const shardsEl = el('span', 'ab-shards', '◆ 0');
  scoreMeta.append(comboEl, shardsEl);
  scorePanel.append(scoreKicker, scoreVal, scoreMeta);

  const settingsBtn = el('button', 'ab-icon-btn', '⚙');
  settingsBtn.type = 'button';
  settingsBtn.setAttribute('aria-label', ctx.t('settings'));
  settingsBtn.addEventListener('click', () => ctx.openSettings());
  const pauseBtn = el('button', 'ab-icon-btn', 'II');
  pauseBtn.type = 'button';
  pauseBtn.setAttribute('aria-label', ctx.t('paused'));
  pauseBtn.addEventListener('click', () => ctx.openPause());
  rightWrap.append(settingsBtn, pauseBtn);

  const rightCol = el('div', 'ab-btns');
  rightCol.append(scorePanel, rightWrap);

  top.append(corePanel, wavePanel, rightCol);

  // ---------- BOTTOM ROW ----------
  const bottom = el('div', 'ab-bottom');

  // Vanguard suit status
  const selfPanel = el('div', 'ab-panel ab-panel-self');
  const selfKicker = el('div', 'ab-kicker');
  const selfDot = el('span', 'ab-gem', '✦');
  const selfLbl = el('span', '', '');
  selfKicker.append(selfDot, selfLbl);
  const hpRow = el('div', 'ab-bar-row');
  const hpBar = el('div', 'ab-bar');
  const hpFill = el('div', 'ab-bar-inner ab-hp-fill');
  const shieldFill = el('div', 'ab-bar-inner ab-shield-fill');
  shieldFill.style.opacity = '0';
  hpFill.style.transform = 'scaleX(1)';
  hpBar.append(hpFill, shieldFill, el('div', 'ab-bar-ticks'), el('div', 'ab-bar-sheen'));
  const hpVal = el('div', 'ab-val', '100/100');
  hpRow.append(hpBar, hpVal);

  const odRow = el('div', 'ab-od-row');
  const odBar = el('div', 'ab-od-bar');
  const odFill = el('div', 'ab-od-fill');
  odFill.style.transform = 'scaleX(0)';
  odBar.append(odFill);
  const odTag = el('div', 'ab-od-tag', '0%');
  const dashWrap = el('span', 'ab-dash');
  const dashDot = el('span', 'ab-dash-dot');
  const dashLbl = el('span', '', '');
  dashWrap.append(dashDot, dashLbl);
  odRow.append(odBar, odTag, dashWrap);
  selfPanel.append(selfKicker, hpRow, odRow);

  // Control hints (localized)
  const hints = el('div', 'ab-panel ab-panel-hints ab-hints');
  const hintKeys: readonly [string, string][] = [
    ['hintMove', 'WASD'],
    ['hintAim', 'MOUSE / SPACE'],
    ['hintSlash', 'Q / AUTO'],
    ['hintDash', 'SHIFT'],
    ['hintOverdrive', 'E / RMB'],
  ];
  const hintChips: { chip: HTMLElement; key: string; val: string }[] = [];
  for (const [k, v] of hintKeys) {
    const chip = el('span', 'ab-chip');
    hints.appendChild(chip);
    hintChips.push({ chip, key: k, val: v });
  }

  bottom.append(selfPanel, hints);
  root.append(top, bottom);
  ctx.hudRoot.appendChild(root);

  // Static labels (re-rendered when the language switches).
  let lastLang = ctx.lang;
  const applyLabels = (): void => {
    coreLbl.textContent = ctx.t('coreIntegrity');
    waveKicker.textContent = ctx.t('wave');
    waveTag.textContent = ctx.t('sanctuary');
    scoreKicker.textContent = ctx.t('score');
    selfLbl.textContent = ctx.t('vanguard');
    dashLbl.textContent = ctx.t('dash');
    for (const h of hintChips) h.chip.textContent = `${ctx.t(h.key)} ${h.val}`;
    settingsBtn.setAttribute('aria-label', ctx.t('settings'));
    pauseBtn.setAttribute('aria-label', ctx.t('paused'));
  };
  applyLabels();

  // Tracked caches to avoid needless DOM writes.
  let prevCorePct = -1;
  let prevCoreTxt = '';
  let prevHpPct = -1;
  let prevHpTxt = '';
  let prevShieldPct = -1;
  let prevOdPct = -1;
  let prevOdReady = false;
  let prevDash = -1;
  let prevScore = -1;
  let prevCombo = -1;
  let prevShards = -1;
  let prevWave = -1;
  let prevTimeTxt = '';
  let prevOverdriveOn = false;
  let comboTimer = 0;

  function setPanelVisible(v: boolean): void {
    for (const n of [corePanel, wavePanel, rightCol, selfPanel, hints]) {
      n.classList.toggle('ab-hidden', !v);
    }
  }

  return {
    update(world: BastionWorld, _inspection: WorldInspection, _mode: GameMode): void {
      if (ctx.lang !== lastLang) {
        lastLang = ctx.lang;
        applyLabels();
      }
      if (world.galleryFocus !== null) {
        // Gallery uses the world-space studio labels; keep HUD hidden.
        root.style.opacity = '0';
        return;
      }
      root.style.opacity = '1';
      setPanelVisible(true);

      // Core integrity
      const coreFrac = Math.max(0, Math.min(1, world.coreHp / Math.max(1, world.coreMaxHp)));
      const corePct = Math.round(coreFrac * 100);
      if (corePct !== prevCorePct) {
        prevCorePct = corePct;
        coreFill.style.transform = `scaleX(${(coreFrac).toFixed(3)})`;
        coreFill.classList.toggle('ab-low', coreFrac < 0.34);
      }
      const coreTxt = `${Math.ceil(world.coreHp)}/${world.coreMaxHp}`;
      if (coreTxt !== prevCoreTxt) { prevCoreTxt = coreTxt; coreVal.textContent = coreTxt; }

      // Wave + timer
      if (world.wave !== prevWave) {
        prevWave = world.wave;
        waveNum.textContent = pad2(world.wave);
      }
      const tSec = Math.max(0, Math.floor(world.time));
      const timeTxt = `${Math.floor(tSec / 60)}:${pad2(tSec % 60)}`;
      if (timeTxt !== prevTimeTxt) { prevTimeTxt = timeTxt; timerEl.textContent = timeTxt; }

      // Score, combo, shards
      if (world.score !== prevScore) {
        prevScore = world.score;
        scoreVal.textContent = String(Math.max(0, Math.round(world.score))).padStart(6, '0');
      }
      const comboShow = world.combo >= 2 ? world.combo : 1;
      if (comboShow !== prevCombo) {
        if (comboShow > prevCombo && comboShow > 1) {
          comboEl.classList.add('ab-pop');
          comboTimer = 0.14;
        }
        prevCombo = comboShow;
        comboEl.textContent = `x${comboShow}`;
        comboEl.classList.toggle('ab-idle', comboShow < 2);
      }
      if (comboTimer > 0) {
        comboTimer -= 1 / 60;
        if (comboTimer <= 0) comboEl.classList.remove('ab-pop');
      }
      if (world.shards !== prevShards) {
        prevShards = world.shards;
        shardsEl.textContent = `◆ ${world.shards}`;
      }

      // Vanguard HP + shield
      const hpFrac = Math.max(0, Math.min(1, world.hp / Math.max(1, world.maxHp)));
      const hpPct = Math.round(hpFrac * 100);
      if (hpPct !== prevHpPct) {
        prevHpPct = hpPct;
        hpFill.style.transform = `scaleX(${hpFrac.toFixed(3)})`;
        hpFill.classList.toggle('ab-low', hpFrac < 0.32);
      }
      const hpTxt = `${Math.ceil(world.hp)}/${world.maxHp}`;
      if (hpTxt !== prevHpTxt) { prevHpTxt = hpTxt; hpVal.textContent = hpTxt; }
      const shFrac = Math.max(0, Math.min(1, world.shield / 45));
      const shPct = Math.round(shFrac * 100);
      if (shPct !== prevShieldPct) {
        prevShieldPct = shPct;
        shieldFill.style.transform = `scaleX(${shFrac.toFixed(3)})`;
        shieldFill.style.opacity = shFrac > 0.01 ? '0.85' : '0';
      }

      // Overdrive energy
      const odOn = world.overdriveTimer > 0;
      const odFrac = odOn ? Math.max(0, Math.min(1, world.overdriveTimer / 3.4)) : Math.max(0, Math.min(1, world.energy / OVERDRIVE_MAX));
      const odPct = Math.round(odFrac * 100);
      const odReady = !odOn && world.energy >= OVERDRIVE_MAX;
      if (odPct !== prevOdPct) {
        prevOdPct = odPct;
        odFill.style.transform = `scaleX(${odFrac.toFixed(3)})`;
      }
      if (odReady !== prevOdReady) {
        prevOdReady = odReady;
        odFill.classList.toggle('ab-od-ready', odReady);
        odTag.classList.toggle('ab-ready', odReady);
      }
      if (odOn !== prevOverdriveOn) {
        prevOverdriveOn = odOn;
        selfPanel.style.borderColor = odOn ? 'rgba(255, 242, 176, 0.95)' : 'rgba(53, 232, 255, 0.55)';
      }
      const odText = odOn ? ctx.t('overdrive') : odReady ? ctx.t('ready') : `${odPct}%`;
      if (odTag.textContent !== odText) odTag.textContent = odText;

      // Dash readiness
      const dashReady = world.dashCd <= 0;
      const dashState = dashReady ? 1 : 0;
      if (dashState !== prevDash) {
        prevDash = dashState;
        dashDot.classList.toggle('ab-cool', !dashReady);
        dashLbl.textContent = dashReady ? ctx.t('dash') : ctx.t('dashCool');
      }
      void DASH_CD; void PLAYER_MAX_HP; void WAVES;
    },
    dispose(): void {
      root.remove();
      styleEl.remove();
    },
  };
}
