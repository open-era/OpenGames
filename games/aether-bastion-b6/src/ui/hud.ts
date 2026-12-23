import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import { HERO_CFG } from '../content/catalog.ts';
import type { AetherWorld } from '../sim/types.ts';

const CUSTOM_LOCALES: Record<string, Record<string, string>> = {
  en: {
    vanguard: 'VANGUARD',
    core: 'CORE',
    storm: 'STORM',
    dash: 'DASH',
    ready: 'READY',
    boss: 'STORM WARDEN',
    wave: 'WAVE',
    score: 'SCORE',
    combo: 'COMBO',
    settings: 'SETTINGS',
    pause: 'PAUSE',
  },
  zh: {
    vanguard: '先锋',
    core: '核心',
    storm: '风暴',
    dash: '闪避',
    ready: '就绪',
    boss: '风暴守望者',
    wave: '波次',
    score: '分数',
    combo: '连击',
    settings: '设置',
    pause: '暂停',
  },
  ja: {
    vanguard: 'ヴァンガード',
    core: 'コア',
    storm: 'ストーム',
    dash: 'ダッシュ',
    ready: '準備完了',
    boss: 'ストームウォーデン',
    wave: 'ウェーブ',
    score: 'スコア',
    combo: 'コンボ',
    settings: '設定',
    pause: '一時停止',
  },
  es: {
    vanguard: 'VANGUARDIA',
    core: 'NÚCLEO',
    storm: 'TORMENTA',
    dash: 'IMPULSO',
    ready: 'LISTO',
    boss: 'GUARDIÁN',
    wave: 'OLEADA',
    score: 'PUNTOS',
    combo: 'COMBO',
    settings: 'AJUSTES',
    pause: 'PAUSA',
  },
  fr: {
    vanguard: 'AVANT-GARDE',
    core: 'CŒUR',
    storm: 'TEMPÊTE',
    dash: 'RUÉE',
    ready: 'PRÊT',
    boss: 'GARDIEN',
    wave: 'VAGUE',
    score: 'SCORE',
    combo: 'COMBO',
    settings: 'OPTIONS',
    pause: 'PAUSE',
  },
  de: {
    vanguard: 'VORHUT',
    core: 'KERN',
    storm: 'STURM',
    dash: 'SPRINT',
    ready: 'BEREIT',
    boss: 'STURMWÄCHTER',
    wave: 'WELLE',
    score: 'PUNKTE',
    combo: 'KOMBO',
    settings: 'OPTIONEN',
    pause: 'PAUSE',
  },
  ko: {
    vanguard: '선봉대',
    core: '코어',
    storm: '폭풍',
    dash: '대시',
    ready: '준비됨',
    boss: '스톰 워든',
    wave: '웨이브',
    score: '점수',
    combo: '콤보',
    settings: '설정',
    pause: '일시정지',
  },
};

function loc(ctx: HudMountContext, engineKey: string, customKey: string): string {
  const fromEngine = ctx.t(engineKey);
  if (fromEngine && fromEngine !== engineKey) return fromEngine;
  const baseLang = (ctx.lang || 'en').split('-')[0]!.toLowerCase();
  const table = CUSTOM_LOCALES[baseLang];
  if (table && table[customKey]) return table[customKey]!;
  const en = CUSTOM_LOCALES.en![customKey] ?? customKey;
  if (baseLang !== 'en') return `⟦${en}⟧`;
  return en;
}

export function mountBastionHud(ctx: HudMountContext): BespokeHudHandle<AetherWorld> {
  const styleId = 'aether-bastion-hud-css';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      .ab-hud{position:absolute;inset:0;pointer-events:none;font-family:'Segoe UI',system-ui,sans-serif;color:#e2f3ff;user-select:none}
      .ab-top{display:flex;align-items:flex-start;justify-content:space-between;padding:8px 14px;gap:12px}
      .ab-panel{background:linear-gradient(155deg,rgba(8,15,31,0.92),rgba(13,26,51,0.86));border:1px solid rgba(56,189,248,0.48);box-shadow:0 4px 18px rgba(0,0,0,0.55),inset 0 0 12px rgba(0,229,255,0.10);clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);padding:6px 11px}
      .ab-vitals{display:flex;flex-direction:column;gap:4px;min-width:242px}
      .ab-row{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;letter-spacing:0.04em;white-space:nowrap}
      .ab-lbl{min-width:84px;color:#93c5fd;font-size:14px;white-space:nowrap}
      .ab-bar{flex:1;height:10px;background:rgba(4,9,20,0.9);border:1px solid rgba(103,232,249,0.28);overflow:hidden;position:relative;min-width:104px}
      .ab-fill{height:100%;transition:width 80ms linear}
      .ab-val{min-width:44px;text-align:right;font-size:14px;font-variant-numeric:tabular-nums;color:#f8fafc;white-space:nowrap}
      .ab-hp{background:linear-gradient(90deg,#059669,#34d399)}
      .ab-core{background:linear-gradient(90deg,#0284c7,#22d3ee)}
      .ab-storm{background:linear-gradient(90deg,#d97706,#ffd84a)}
      .ab-storm-rdy{background:linear-gradient(90deg,#00e5ff,#fde047);box-shadow:0 0 10px rgba(0,245,255,0.75)}
      .ab-sub{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:1px}
      .ab-dash-pip{display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border:1px solid rgba(103,232,249,0.45);background:rgba(7,19,38,0.85);font-size:14px;font-weight:700;white-space:nowrap;color:#67e8f9}
      .ab-dash-dot{width:9px;height:9px;border-radius:50%;background:#00f5ff;box-shadow:0 0 8px #00f5ff}
      .ab-dash-pip.cooling{opacity:0.65;border-color:rgba(148,163,184,0.35);color:#94a3b8}
      .ab-dash-pip.cooling .ab-dash-dot{background:#475569;box-shadow:none}
      .ab-center{display:flex;flex-direction:column;align-items:center;gap:6px}
      .ab-score-bar{display:flex;align-items:center;gap:16px;font-size:15px;font-weight:800;letter-spacing:0.05em;white-space:nowrap}
      .ab-kv{display:flex;align-items:baseline;gap:6px;white-space:nowrap}
      .ab-k{color:#67e8f9;font-size:14px;font-weight:700;white-space:nowrap}
      .ab-v{color:#fff;font-size:16px;font-variant-numeric:tabular-nums;white-space:nowrap}
      .ab-combo{color:#ffd84a;font-size:14px;font-weight:800;white-space:nowrap}
      .ab-boss{display:none;flex-direction:column;gap:4px;min-width:300px;border-color:rgba(192,132,252,0.72);background:linear-gradient(155deg,rgba(26,10,48,0.93),rgba(46,16,101,0.88))}
      .ab-boss-head{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:14px;font-weight:800;color:#f0abfc;white-space:nowrap}
      .ab-boss-bar{height:11px;background:rgba(12,5,24,0.92);border:1px solid rgba(216,180,254,0.45);overflow:hidden}
      .ab-boss-fill{height:100%;background:linear-gradient(90deg,#9333ea,#e879f9,#f5b731);transition:width 80ms linear}
      .ab-actions{display:flex;gap:8px;pointer-events:auto}
      .ab-btn{cursor:pointer;background:linear-gradient(155deg,rgba(9,18,36,0.92),rgba(19,35,66,0.88));border:1px solid rgba(56,189,248,0.52);color:#e0f2fe;font-size:14px;font-weight:700;padding:7px 12px;white-space:nowrap;clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px)}
      .ab-btn:hover{border-color:#00f5ff;color:#fff;background:rgba(14,116,144,0.55)}
    `;
    document.head.appendChild(style);
  }

  const root = document.createElement('div');
  root.className = 'ab-hud';
  root.style.display = 'none';

  const txtVanguard = loc(ctx, 'hud.vanguard', 'vanguard');
  const txtCore = loc(ctx, 'hud.core', 'core');
  const txtStorm = loc(ctx, 'hud.storm', 'storm');
  const txtDash = loc(ctx, 'hud.dash', 'dash');
  const txtReady = loc(ctx, 'hud.ready', 'ready');
  const txtBoss = loc(ctx, 'hud.boss', 'boss');
  const txtWave = loc(ctx, 'hud.wave', 'wave');
  const txtScore = loc(ctx, 'hud.score', 'score');
  const txtCombo = loc(ctx, 'hud.combo', 'combo');
  const txtSettings = loc(ctx, 'hud.settings', 'settings');
  const txtPause = loc(ctx, 'hud.pause', 'pause');

  root.innerHTML = `
    <div class="ab-top">
      <div class="ab-panel ab-vitals">
        <div class="ab-row">
          <span class="ab-lbl">${txtVanguard}</span>
          <div class="ab-bar"><div class="ab-fill ab-hp" data-el="hpFill" style="width:100%"></div></div>
          <span class="ab-val" data-el="hpVal">130</span>
        </div>
        <div class="ab-row">
          <span class="ab-lbl">${txtCore}</span>
          <div class="ab-bar"><div class="ab-fill ab-core" data-el="coreFill" style="width:100%"></div></div>
          <span class="ab-val" data-el="coreVal">220</span>
        </div>
        <div class="ab-row">
          <span class="ab-lbl">${txtStorm}</span>
          <div class="ab-bar"><div class="ab-fill ab-storm" data-el="stormFill" style="width:68%"></div></div>
          <span class="ab-val" data-el="stormVal">68%</span>
        </div>
        <div class="ab-sub">
          <span class="ab-dash-pip" data-el="dashPip"><span class="ab-dash-dot"></span><span data-el="dashTxt">${txtDash}: ${txtReady}</span></span>
        </div>
      </div>

      <div class="ab-center">
        <div class="ab-panel ab-score-bar">
          <span class="ab-kv"><span class="ab-k">${txtWave}</span><span class="ab-v" data-el="waveVal">1</span></span>
          <span class="ab-kv"><span class="ab-k">${txtScore}</span><span class="ab-v" data-el="scoreVal">0</span></span>
          <span class="ab-combo" data-el="comboVal" style="display:none">${txtCombo} x1</span>
        </div>
        <div class="ab-panel ab-boss" data-el="bossBox">
          <div class="ab-boss-head"><span>${txtBoss}</span><span data-el="bossVal">0</span></div>
          <div class="ab-boss-bar"><div class="ab-boss-fill" data-el="bossFill" style="width:100%"></div></div>
        </div>
      </div>

      <div class="ab-actions">
        <button type="button" class="ab-btn" data-el="settingsBtn">${txtSettings}</button>
        <button type="button" class="ab-btn" data-el="pauseBtn">${txtPause}</button>
      </div>
    </div>
  `;

  ctx.hudRoot.appendChild(root);

  const q = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-el="${name}"]`)!;
  const hpFill = q<HTMLDivElement>('hpFill');
  const hpVal = q<HTMLSpanElement>('hpVal');
  const coreFill = q<HTMLDivElement>('coreFill');
  const coreVal = q<HTMLSpanElement>('coreVal');
  const stormFill = q<HTMLDivElement>('stormFill');
  const stormVal = q<HTMLSpanElement>('stormVal');
  const dashPip = q<HTMLSpanElement>('dashPip');
  const dashTxt = q<HTMLSpanElement>('dashTxt');
  const waveVal = q<HTMLSpanElement>('waveVal');
  const scoreVal = q<HTMLSpanElement>('scoreVal');
  const comboVal = q<HTMLSpanElement>('comboVal');
  const bossBox = q<HTMLDivElement>('bossBox');
  const bossFill = q<HTMLDivElement>('bossFill');
  const bossVal = q<HTMLSpanElement>('bossVal');

  q<HTMLButtonElement>('settingsBtn').addEventListener('click', () => ctx.openSettings());
  q<HTMLButtonElement>('pauseBtn').addEventListener('click', () => ctx.openPause());

  return {
    update(world: AetherWorld, _insp: WorldInspection, mode: GameMode) {
      const visible = (mode === 'playing' || mode === 'paused') && !world.scene.startsWith('gallery');
      root.style.display = visible ? '' : 'none';
      if (!visible) return;

      const hpPct = Math.max(0, Math.min(100, (world.hero.hp / world.hero.maxHp) * 100));
      hpFill.style.width = `${hpPct.toFixed(1)}%`;
      hpVal.textContent = `${Math.ceil(world.hero.hp)}`;

      const corePct = Math.max(0, Math.min(100, (world.core.hp / world.core.maxHp) * 100));
      coreFill.style.width = `${corePct.toFixed(1)}%`;
      coreVal.textContent = `${Math.ceil(world.core.hp)}`;

      const stormPct = Math.max(0, Math.min(100, (world.hero.overdrive / HERO_CFG.overdriveMax) * 100));
      stormFill.style.width = `${stormPct.toFixed(1)}%`;
      const stormReady = stormPct >= 99.5;
      stormFill.className = stormReady ? 'ab-fill ab-storm-rdy' : 'ab-fill ab-storm';
      stormVal.textContent = stormReady ? txtReady : `${Math.floor(stormPct)}%`;

      const dashReady = world.hero.dashCd <= 0.02;
      dashPip.className = dashReady ? 'ab-dash-pip' : 'ab-dash-pip cooling';
      dashTxt.textContent = dashReady ? `${txtDash}: ${txtReady}` : `${txtDash} ${world.hero.dashCd.toFixed(1)}s`;

      waveVal.textContent = `${world.wave}`;
      scoreVal.textContent = `${world.score}`;
      if (world.combo > 1) {
        comboVal.style.display = '';
        comboVal.textContent = `${txtCombo} x${world.combo}`;
      } else {
        comboVal.style.display = 'none';
      }

      const boss = world.enemies.find((e) => e.kind === 'warden' && e.hp > 0);
      if (boss) {
        bossBox.style.display = 'flex';
        bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`;
        bossVal.textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
      } else {
        bossBox.style.display = 'none';
      }
    },
    dispose() {
      root.remove();
    },
  };
}
