import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import { PLAYER_CFG } from '../content/catalog';
import type { WorldState } from '../sim/types';

const CUSTOM_I18N: Record<string, Record<string, string>> = {
  en: {
    hp: 'VANGUARD',
    core: 'CORE',
    storm: 'STORM',
    stormReady: 'STORM [E]',
    wave: 'WAVE',
    score: 'SCORE',
    boss: 'STORM WARDEN',
    combo: 'COMBO',
    pause: 'PAUSE',
    settings: 'AUDIO',
    waveBanner: 'WAVE {wave}',
    bossBanner: 'WAVE {wave} — STORM WARDEN',
  },
  zh: {
    hp: '先锋',
    core: '核心',
    storm: '风暴',
    stormReady: '风暴就绪 [E]',
    wave: '波次',
    score: '分数',
    boss: '风暴典狱长',
    combo: '连击',
    pause: '暂停',
    settings: '设置',
    waveBanner: '第 {wave} 波',
    bossBanner: '第 {wave} 波 — 风暴典狱长',
  },
  ja: {
    hp: 'HP',
    core: 'コア',
    storm: 'ストーム',
    stormReady: 'ストーム [E]',
    wave: 'ウェーブ',
    score: 'スコア',
    boss: 'ストーム・ウォーデン',
    combo: 'コンボ',
    pause: '一時停止',
    settings: '設定',
    waveBanner: 'ウェーブ {wave}',
    bossBanner: 'ウェーブ {wave} — ストーム・ウォーデン',
  },
  es: {
    hp: 'VANGUARDIA',
    core: 'NÚCLEO',
    storm: 'TORMENTA',
    stormReady: 'TORMENTA [E]',
    wave: 'OLEADA',
    score: 'PUNTOS',
    boss: 'GUARDIÁN',
    combo: 'COMBO',
    pause: 'PAUSA',
    settings: 'AJUSTES',
    waveBanner: 'OLEADA {wave}',
    bossBanner: 'OLEADA {wave} — GUARDIÁN',
  },
  fr: {
    hp: 'GARDIEN',
    core: 'CŒUR',
    storm: 'ORAGE',
    stormReady: 'ORAGE [E]',
    wave: 'VAGUE',
    score: 'SCORE',
    boss: 'SEIGNEUR ORAGE',
    combo: 'COMBO',
    pause: 'PAUSE',
    settings: 'OPTIONS',
    waveBanner: 'VAGUE {wave}',
    bossBanner: 'VAGUE {wave} — SEIGNEUR ORAGE',
  },
};

function label(ctx: HudMountContext, engineKey: string, localKey: string, vars?: Record<string, string | number>): string {
  const fromEngine = ctx.t(engineKey, vars);
  if (fromEngine && fromEngine !== engineKey && !fromEngine.startsWith('hud.')) {
    return fromEngine;
  }
  const lang = (ctx.lang || 'en').slice(0, 2).toLowerCase();
  const enDict = CUSTOM_I18N.en as Record<string, string>;
  const dict = CUSTOM_I18N[lang] ?? enDict;
  let str = dict[localKey] ?? enDict[localKey] ?? localKey;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(`{${k}}`, String(v));
    }
  }
  return str;
}

export function mountHud(ctx: HudMountContext): BespokeHudHandle<WorldState> {
  const style = document.createElement('style');
  style.textContent = `
    .ab-hud {
      position: absolute; inset: 0; pointer-events: none;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #e0f2fe; user-select: none;
    }
    .ab-panel {
      background: linear-gradient(150deg, rgba(8, 15, 32, 0.90), rgba(14, 26, 52, 0.84));
      border: 1.5px solid rgba(56, 189, 248, 0.55);
      box-shadow: 0 6px 22px rgba(2, 6, 23, 0.65), inset 0 1px 0 rgba(125, 211, 252, 0.25);
      clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
    }
    .ab-vitals {
      position: absolute; top: 10px; left: 10px; width: 194px;
      padding: 7px 10px; display: flex; flex-direction: column; gap: 4px;
    }
    .ab-bar-row { display: flex; flex-direction: column; gap: 2px; }
    .ab-bar-head {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 14px; font-weight: 700; letter-spacing: 0.04em; white-space: nowrap;
    }
    .ab-track {
      height: 8px; background: rgba(4, 9, 22, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.28); overflow: hidden;
    }
    .ab-fill { height: 100%; transition: width 90ms linear; }
    .ab-fill-hp { background: linear-gradient(90deg, #10b981, #34d399); }
    .ab-fill-core { background: linear-gradient(90deg, #0284c7, #38bdf8); }
    .ab-fill-storm { background: linear-gradient(90deg, #d97706, #ffd84a); }
    .ab-fill-storm.ready { box-shadow: 0 0 12px rgba(255, 216, 74, 0.8); }
    .ab-right {
      position: absolute; top: 12px; right: 14px;
      padding: 8px 12px; display: flex; align-items: center; gap: 14px;
      pointer-events: auto;
    }
    .ab-stat { display: flex; flex-direction: column; align-items: flex-end; line-height: 1.15; white-space: nowrap; }
    .ab-stat-lbl { font-size: 14px; font-weight: 700; color: #7dd3fc; letter-spacing: 0.05em; white-space: nowrap; }
    .ab-stat-val { font-size: 18px; font-weight: 800; color: #f8fafc; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .ab-combo {
      padding: 3px 9px; font-size: 14px; font-weight: 800; white-space: nowrap;
      color: #0b1120; background: linear-gradient(90deg, #ffd84a, #fb923c);
      clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
    }
    .ab-btns { display: flex; gap: 6px; }
    .ab-btn {
      cursor: pointer; padding: 6px 11px; font-size: 14px; font-weight: 700;
      color: #e0f2fe; background: rgba(15, 31, 61, 0.92);
      border: 1.5px solid rgba(56, 189, 248, 0.55); white-space: nowrap;
    }
    .ab-btn:hover { background: rgba(30, 58, 109, 0.96); border-color: #7dd3fc; }
    .ab-boss {
      position: absolute; top: 12px; left: 50%; transform: translateX(-50%);
      width: 310px; padding: 7px 14px; display: none; flex-direction: column; gap: 4px;
      border-color: rgba(192, 132, 252, 0.85);
    }
    .ab-boss-head {
      display: flex; justify-content: space-between; font-size: 14px; font-weight: 800;
      color: #f5d0fe; letter-spacing: 0.06em; white-space: nowrap;
    }
    .ab-boss-fill { height: 100%; background: linear-gradient(90deg, #9333ea, #e879f9); transition: width 90ms linear; }
    .ab-banner {
      position: absolute; top: 76px; left: 50%; transform: translateX(-50%);
      padding: 6px 20px; font-size: 16px; font-weight: 800; letter-spacing: 0.1em;
      color: #f8fafc; white-space: nowrap; opacity: 0; transition: opacity 180ms ease;
      background: linear-gradient(90deg, rgba(14, 26, 52, 0.92), rgba(30, 58, 109, 0.92));
      border: 1.5px solid rgba(56, 189, 248, 0.72);
    }
    .ab-banner.boss { border-color: rgba(232, 121, 249, 0.9); color: #fdf4ff; }
  `;

  const root = document.createElement('div');
  root.className = 'ab-hud';
  root.style.display = 'none';

  root.innerHTML = `
    <div class="ab-panel ab-vitals">
      <div class="ab-bar-row">
        <div class="ab-bar-head"><span data-k="hp-lbl"></span><span data-k="hp-val"></span></div>
        <div class="ab-track"><div class="ab-fill ab-fill-hp" data-k="hp-bar"></div></div>
      </div>
      <div class="ab-bar-row">
        <div class="ab-bar-head"><span data-k="core-lbl"></span><span data-k="core-val"></span></div>
        <div class="ab-track"><div class="ab-fill ab-fill-core" data-k="core-bar"></div></div>
      </div>
      <div class="ab-bar-row">
        <div class="ab-bar-head"><span data-k="storm-lbl"></span><span data-k="storm-val"></span></div>
        <div class="ab-track"><div class="ab-fill ab-fill-storm" data-k="storm-bar"></div></div>
      </div>
    </div>
    <div class="ab-panel ab-boss" data-k="boss-box">
      <div class="ab-boss-head"><span data-k="boss-lbl"></span><span data-k="boss-val"></span></div>
      <div class="ab-track"><div class="ab-boss-fill" data-k="boss-bar"></div></div>
    </div>
    <div class="ab-banner" data-k="banner"></div>
    <div class="ab-panel ab-right">
      <div class="ab-combo" data-k="combo" style="display:none"></div>
      <div class="ab-stat"><span class="ab-stat-lbl" data-k="wave-lbl"></span><span class="ab-stat-val" data-k="wave-val">1</span></div>
      <div class="ab-stat"><span class="ab-stat-lbl" data-k="score-lbl"></span><span class="ab-stat-val" data-k="score-val">0</span></div>
      <div class="ab-btns">
        <button class="ab-btn" type="button" data-k="settings-btn"></button>
        <button class="ab-btn" type="button" data-k="pause-btn"></button>
      </div>
    </div>
  `;

  ctx.hudRoot.appendChild(style);
  ctx.hudRoot.appendChild(root);

  const q = <T extends HTMLElement>(k: string): T => root.querySelector(`[data-k="${k}"]`) as T;
  const hpLbl = q<HTMLSpanElement>('hp-lbl');
  const hpVal = q<HTMLSpanElement>('hp-val');
  const hpBar = q<HTMLDivElement>('hp-bar');
  const coreLbl = q<HTMLSpanElement>('core-lbl');
  const coreVal = q<HTMLSpanElement>('core-val');
  const coreBar = q<HTMLDivElement>('core-bar');
  const stormLbl = q<HTMLSpanElement>('storm-lbl');
  const stormVal = q<HTMLSpanElement>('storm-val');
  const stormBar = q<HTMLDivElement>('storm-bar');
  const bossBox = q<HTMLDivElement>('boss-box');
  const bossLbl = q<HTMLSpanElement>('boss-lbl');
  const bossVal = q<HTMLSpanElement>('boss-val');
  const bossBar = q<HTMLDivElement>('boss-bar');
  const banner = q<HTMLDivElement>('banner');
  const comboEl = q<HTMLDivElement>('combo');
  const waveLbl = q<HTMLSpanElement>('wave-lbl');
  const waveVal = q<HTMLSpanElement>('wave-val');
  const scoreLbl = q<HTMLSpanElement>('score-lbl');
  const scoreVal = q<HTMLSpanElement>('score-val');
  const settingsBtn = q<HTMLButtonElement>('settings-btn');
  const pauseBtn = q<HTMLButtonElement>('pause-btn');

  settingsBtn.addEventListener('click', () => ctx.openSettings());
  pauseBtn.addEventListener('click', () => ctx.openPause());

  return {
    update(world: WorldState, _inspection: WorldInspection, mode: GameMode): void {
      const visible = (mode === 'playing' || mode === 'paused') && world.scene !== 'gallery';
      root.style.display = visible ? '' : 'none';
      if (!visible) return;

      hpLbl.textContent = label(ctx, 'hud.hp', 'hp');
      coreLbl.textContent = label(ctx, 'hud.core', 'core');
      waveLbl.textContent = label(ctx, 'hud.wave', 'wave');
      scoreLbl.textContent = label(ctx, 'hud.score', 'score');
      settingsBtn.textContent = label(ctx, 'hud.settings', 'settings');
      pauseBtn.textContent = label(ctx, 'hud.pause', 'pause');

      const hpPct = Math.max(0, Math.min(100, (world.player.hp / world.player.maxHp) * 100));
      hpVal.textContent = `${Math.ceil(world.player.hp)}`;
      hpBar.style.width = `${hpPct}%`;

      const corePct = Math.max(0, Math.min(100, (world.coreHp / world.coreMaxHp) * 100));
      coreVal.textContent = `${Math.ceil(corePct)}%`;
      coreBar.style.width = `${corePct}%`;

      const stormReady = world.player.energy >= PLAYER_CFG.overdriveCost;
      stormLbl.textContent = label(ctx, stormReady ? 'hud.stormReady' : 'hud.storm', stormReady ? 'stormReady' : 'storm');
      stormLbl.style.color = stormReady ? '#ffd84a' : '#e0f2fe';
      const stormPct = Math.max(0, Math.min(100, (world.player.energy / world.player.maxEnergy) * 100));
      stormVal.textContent = `${Math.floor(world.player.energy)}`;
      stormBar.style.width = `${stormPct}%`;
      stormBar.classList.toggle('ready', stormReady);

      waveVal.textContent = `${world.wave}`;
      scoreVal.textContent = `${world.score}`;

      if (world.combo >= 2) {
        comboEl.style.display = '';
        comboEl.textContent = `${label(ctx, 'hud.combo', 'combo')} ×${world.combo}`;
      } else {
        comboEl.style.display = 'none';
      }

      // Reactive Storm Warden Boss HP Bar
      const boss = world.enemies.find((e) => e.kind === 'warden' && e.hp > 0);
      if (boss) {
        bossBox.style.display = 'flex';
        bossLbl.textContent = label(ctx, 'hud.boss', 'boss');
        bossVal.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
        bossBar.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      } else {
        bossBox.style.display = 'none';
      }

      // Transient localized Wave Banner
      if (world.waveBannerTimer > 0) {
        banner.textContent = label(
          ctx,
          world.waveBannerBoss ? 'hud.bossBanner' : 'hud.waveBanner',
          world.waveBannerBoss ? 'bossBanner' : 'waveBanner',
          { wave: world.waveBannerWave },
        );
        banner.classList.toggle('boss', world.waveBannerBoss);
        banner.style.opacity = `${Math.min(1, world.waveBannerTimer * 1.2)}`;
      } else {
        banner.style.opacity = '0';
      }
    },
    dispose(): void {
      style.remove();
      root.remove();
    },
  };
}
