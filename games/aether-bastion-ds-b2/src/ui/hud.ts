import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import {
  DASH_CD,
  OVERDRIVE_CD,
  SHIELD_TIME,
  TOTAL_WAVES,
  WAVE_SEC,
  waveDef,
} from '../content/catalog.ts';
import type { AetherWorld } from '../sim/types.ts';

const HUD_CSS = `
.ab2-hud {
  position: absolute;
  inset: 0;
  padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  font-family: var(--og-font, "Rajdhani", "Segoe UI", system-ui, sans-serif);
  color: #e6fbff;
  pointer-events: none;
  user-select: none;
  z-index: 5;
}
.ab2-panel {
  position: relative;
  background: linear-gradient(160deg, rgba(7, 11, 26, 0.94), rgba(13, 20, 44, 0.88));
  border: 1px solid rgba(53, 242, 255, 0.46);
  border-left: 3px solid #35f2ff;
  box-shadow: 0 8px 22px rgba(2, 4, 14, 0.55), inset 0 0 18px rgba(53, 242, 255, 0.09);
  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
  padding: 10px 15px 12px 15px;
  backdrop-filter: blur(8px);
}
.ab2-left { display: flex; flex-direction: column; gap: 7px; min-width: 238px; }
.ab2-row { display: flex; align-items: center; gap: 9px; white-space: nowrap; }
.ab2-label {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #a6ecff;
  white-space: nowrap;
}
.ab2-val { font-size: 16px; font-weight: 900; font-variant-numeric: tabular-nums; white-space: nowrap; min-width: 34px; text-align: right; }
.ab2-bar-track {
  position: relative;
  flex: 1;
  height: 12px;
  background: rgba(6, 10, 22, 0.9);
  border: 1px solid rgba(120, 170, 220, 0.35);
  clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
  overflow: hidden;
}
.ab2-bar-fill { position: absolute; inset: 0; transform-origin: left center; transition: transform 90ms linear; }
.ab2-hp-fill { background: linear-gradient(90deg, #0fd5f0, #8ff8ff); box-shadow: 0 0 12px rgba(53, 242, 255, 0.6); }
.ab2-hp-low { background: linear-gradient(90deg, #ff2a55, #ff8a6b); }
.ab2-core-fill { background: linear-gradient(90deg, #7c4dff, #35f2ff); }
.ab2-core-low { background: linear-gradient(90deg, #ff2a55, #ffd166); }
.ab2-cd-row { display: flex; gap: 7px; white-space: nowrap; }
.ab2-cd {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 9px;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.05em;
  white-space: nowrap;
  border: 1px solid rgba(53, 242, 255, 0.36);
  background: rgba(8, 14, 30, 0.85);
  clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
}
.ab2-cd-ready { border-color: #35f2ff; color: #e6fbff; }
.ab2-cd-wait { color: #8ea6c9; }
.ab2-cd-num { font-variant-numeric: tabular-nums; color: #ffd166; white-space: nowrap; }
.ab2-center { display: flex; flex-direction: column; align-items: center; gap: 5px; text-align: center; min-width: 274px; }
.ab2-wave { font-size: 20px; font-weight: 900; letter-spacing: 0.13em; color: #e6fbff; white-space: nowrap; text-shadow: 0 0 12px rgba(53, 242, 255, 0.5); }
.ab2-wave-sub { font-size: 14px; font-weight: 800; letter-spacing: 0.06em; color: #ffd166; white-space: nowrap; }
.ab2-wave-track {
  width: 100%;
  height: 6px;
  background: rgba(6, 10, 22, 0.9);
  border: 1px solid rgba(53, 242, 255, 0.35);
  overflow: hidden;
}
.ab2-wave-fill { height: 100%; width: 100%; transform-origin: left center; background: linear-gradient(90deg, #ffd166, #ff2a85); }
.ab2-boss { width: 310px; display: none; flex-direction: column; align-items: center; gap: 4px; margin-top: 4px; }
.ab2-boss-name { font-size: 14px; font-weight: 900; letter-spacing: 0.14em; color: #ff8fd0; white-space: nowrap; text-shadow: 0 0 10px rgba(255, 42, 133, 0.6); }
.ab2-boss-track { width: 100%; height: 11px; background: rgba(6, 10, 22, 0.92); border: 1px solid rgba(255, 42, 133, 0.6); overflow: hidden; }
.ab2-boss-fill { height: 100%; width: 100%; transform-origin: left center; background: linear-gradient(90deg, #a855f7, #ff2a85, #ffd166); }
.ab2-right { display: flex; align-items: flex-start; gap: 8px; }
.ab2-score-box { text-align: right; min-width: 152px; border-left: none; border-right: 3px solid #ffd166; clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 8px 100%, 0 calc(100% - 8px)); }
.ab2-score-val { font-size: 24px; font-weight: 900; line-height: 1.05; color: #ffd166; font-variant-numeric: tabular-nums; letter-spacing: 0.04em; white-space: nowrap; text-shadow: 0 0 14px rgba(255, 209, 102, 0.45); }
.ab2-combo { font-size: 14px; font-weight: 800; color: #8ff8ff; white-space: nowrap; }
.ab2-btn {
  pointer-events: auto;
  cursor: pointer;
  width: 42px;
  height: 42px;
  font-size: 15px;
  font-weight: 900;
  color: #e6fbff;
  background: rgba(10, 16, 34, 0.9);
  border: 1px solid rgba(53, 242, 255, 0.5);
  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
}
.ab2-btn:hover { border-color: #ffd166; color: #ffd166; }
@media (max-width: 940px) {
  .ab2-left { min-width: 200px; }
  .ab2-score-val { font-size: 19px; }
  .ab2-score-box { min-width: 128px; }
  .ab2-center { min-width: 208px; }
  .ab2-boss { width: 220px; }
  .ab2-btn { width: 38px; height: 38px; }
}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mountAetherHud(ctx: HudMountContext): BespokeHudHandle<AetherWorld> {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_CSS;
  document.head.appendChild(styleEl);

  const root = el('div', 'ab2-hud');

  // ── Left: Vanguard HP, Sanctuary Core HP, ability cooldowns ──────────────
  const leftPanel = el('div', 'ab2-panel ab2-left');
  const hpRow = el('div', 'ab2-row');
  const hpLabel = el('span', 'ab2-label', ctx.t('vanguard'));
  const hpVal = el('span', 'ab2-val', '100');
  const hpTrack = el('div', 'ab2-bar-track');
  const hpFill = el('div', 'ab2-bar-fill ab2-hp-fill');
  hpTrack.appendChild(hpFill);
  hpRow.append(hpLabel, hpTrack, hpVal);

  const coreRow = el('div', 'ab2-row');
  const coreLabel = el('span', 'ab2-label', ctx.t('core'));
  const coreVal = el('span', 'ab2-val', '100');
  const coreTrack = el('div', 'ab2-bar-track');
  const coreFill = el('div', 'ab2-bar-fill ab2-core-fill');
  coreTrack.appendChild(coreFill);
  coreRow.append(coreLabel, coreTrack, coreVal);

  const cdRow = el('div', 'ab2-cd-row');
  const makeCd = (label: string): { box: HTMLDivElement; num: HTMLSpanElement } => {
    const box = el('div', 'ab2-cd ab2-cd-ready');
    const lbl = el('span', '', label);
    const num = el('span', 'ab2-cd-num', 'RDY');
    box.append(lbl, num);
    cdRow.appendChild(box);
    return { box, num };
  };
  const dashCd = makeCd('DASH');
  const odCd = makeCd('OVERDRIVE');
  leftPanel.append(hpRow, coreRow, cdRow);

  // ── Center: wave crest + wave timer + boss bar ───────────────────────────
  const centerWrap = el('div', 'ab2-center');
  const centerPanel = el('div', 'ab2-panel ab2-center');
  const waveVal = el('div', 'ab2-wave', `WAVE 1 / ${TOTAL_WAVES}`);
  const waveSub = el('div', 'ab2-wave-sub', ctx.t('defendCore'));
  const waveTrack = el('div', 'ab2-wave-track');
  const waveFill = el('div', 'ab2-wave-fill');
  waveTrack.appendChild(waveFill);
  centerPanel.append(waveVal, waveSub, waveTrack);

  const bossBox = el('div', 'ab2-boss');
  const bossName = el('div', 'ab2-boss-name', ctx.t('stormWarden'));
  const bossTrack = el('div', 'ab2-boss-track');
  const bossFill = el('div', 'ab2-boss-fill');
  bossTrack.appendChild(bossFill);
  bossBox.append(bossName, bossTrack);
  centerWrap.append(centerPanel, bossBox);

  // ── Right: score, combo, settings / pause ────────────────────────────────
  const rightWrap = el('div', 'ab2-right');
  const scoreBox = el('div', 'ab2-panel ab2-score-box');
  const scoreLbl = el('div', 'ab2-label', ctx.t('score'));
  const scoreVal = el('div', 'ab2-score-val', '000000');
  const comboVal = el('div', 'ab2-combo', ctx.t('combo') + ' x1.0');
  scoreBox.append(scoreLbl, scoreVal, comboVal);

  const settingsBtn = el('button', 'ab2-btn', '⚙');
  settingsBtn.type = 'button';
  settingsBtn.title = ctx.t('settings');
  settingsBtn.setAttribute('aria-label', ctx.t('settings'));
  settingsBtn.addEventListener('click', () => ctx.openSettings());

  const pauseBtn = el('button', 'ab2-btn', 'II');
  pauseBtn.type = 'button';
  pauseBtn.title = ctx.t('paused');
  pauseBtn.setAttribute('aria-label', ctx.t('paused'));
  pauseBtn.addEventListener('click', () => ctx.openPause());

  rightWrap.append(scoreBox, settingsBtn, pauseBtn);
  root.append(leftPanel, centerWrap, rightWrap);
  ctx.hudRoot.appendChild(root);

  let prevHp = -1;
  let prevCore = -1;
  let prevScore = -1;
  let prevCombo = -1;
  let prevWave = -1;
  let prevDash = '';
  let prevOd = '';
  let prevBossHp = -1;
  let prevVis = '';

  return {
    update(world: AetherWorld, _inspection: WorldInspection, mode: GameMode): void {
      const vis = world.galleryFocus !== null ? 'gallery' : mode === 'playing' || mode === 'paused' ? 'play' : 'title';
      if (vis !== prevVis) {
        prevVis = vis;
        root.style.display = vis === 'play' ? 'flex' : 'none';
      }
      if (vis !== 'play') return;

      const hp = Math.max(0, Math.ceil(world.hero.hp));
      if (hp !== prevHp) {
        prevHp = hp;
        const ratio = Math.max(0, Math.min(1, world.hero.hp / Math.max(1, world.hero.maxHp)));
        hpFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
        hpFill.className = `ab2-bar-fill ${ratio <= 0.34 ? 'ab2-hp-low' : 'ab2-hp-fill'}`;
        hpVal.textContent = String(hp);
        hpVal.style.color = ratio <= 0.34 ? '#ff6b81' : '#e6fbff';
      }

      const core = Math.max(0, Math.ceil(world.core.hp));
      if (core !== prevCore) {
        prevCore = core;
        const ratio = Math.max(0, Math.min(1, world.core.hp / Math.max(1, world.core.maxHp)));
        coreFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
        coreFill.className = `ab2-bar-fill ${ratio <= 0.34 ? 'ab2-core-low' : 'ab2-core-fill'}`;
        coreVal.textContent = String(core);
        coreVal.style.color = ratio <= 0.34 ? '#ff6b81' : '#e6fbff';
      }

      const dashReady = world.hero.dashCd <= 0;
      const dashTxt = dashReady ? 'RDY' : `${Math.max(0, world.hero.dashCd).toFixed(1)}s`;
      if (dashTxt !== prevDash) {
        prevDash = dashTxt;
        dashCd.box.className = `ab2-cd ${dashReady ? 'ab2-cd-ready' : 'ab2-cd-wait'}`;
        dashCd.num.textContent = dashTxt;
      }
      const odReady = world.hero.overdriveCd <= 0;
      const odTxt = world.hero.shieldTimer > 0
        ? `SHD ${Math.max(0, world.hero.shieldTimer).toFixed(1)}`
        : odReady
          ? 'RDY'
          : `${Math.max(0, world.hero.overdriveCd).toFixed(1)}s`;
      if (odTxt !== prevOd) {
        prevOd = odTxt;
        odCd.box.className = `ab2-cd ${odReady || world.hero.shieldTimer > 0 ? 'ab2-cd-ready' : 'ab2-cd-wait'}`;
        odCd.num.textContent = odTxt;
      }

      if (world.wave !== prevWave) {
        prevWave = world.wave;
        waveVal.textContent = `WAVE ${world.wave} / ${TOTAL_WAVES}`;
      }
      const def = waveDef(Math.max(1, world.wave));
      const remain = Math.max(0, WAVE_SEC - world.waveTimer);
      const boss = world.enemies.find((e) => e.kind === 'boss' && e.hp > 0);
      const subTxt = boss
        ? ctx.t('defeatBoss')
        : def.boss
          ? ctx.t('bossIncoming')
          : `${ctx.t('nextWave')} ${remain.toFixed(0)}s · ${ctx.t('foes')} ${world.enemies.length}/${def.maxActive}`;
      if (waveSub.textContent !== subTxt) waveSub.textContent = subTxt;
      waveFill.style.transform = `scaleX(${Math.max(0, Math.min(1, remain / WAVE_SEC)).toFixed(3)})`;

      if (boss) {
        bossBox.style.display = 'flex';
        const bhp = Math.ceil(boss.hp);
        if (bhp !== prevBossHp) {
          prevBossHp = bhp;
          bossFill.style.transform = `scaleX(${Math.max(0, boss.hp / Math.max(1, boss.maxHp)).toFixed(3)})`;
          bossName.textContent = `${ctx.t('stormWarden')} · ${bhp}`;
        }
      } else {
        bossBox.style.display = 'none';
        prevBossHp = -1;
      }

      if (world.score !== prevScore) {
        prevScore = world.score;
        scoreVal.textContent = String(world.score).padStart(6, '0');
      }
      const comboKey = world.combo * 100 + Math.round(world.multiplier * 10);
      if (comboKey !== prevCombo) {
        prevCombo = comboKey;
        comboVal.textContent = `${ctx.t('combo')} ${world.combo} · x${world.multiplier.toFixed(1)}`;
      }
    },
    dispose(): void {
      root.remove();
      styleEl.remove();
    },
  };
}

export const HUD_CONSTANTS = { DASH_CD, OVERDRIVE_CD, SHIELD_TIME } as const;
