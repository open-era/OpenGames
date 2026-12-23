import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import { DASH_COOLDOWN, OVERDRIVE_MAX, SLASH_COOLDOWN } from '../content/catalog.ts';
import type { BastionWorld } from '../sim/types.ts';

function ensureStyles(): void {
  if (document.getElementById('ab-hud-style')) return;
  const style = document.createElement('style');
  style.id = 'ab-hud-style';
  style.textContent = `
    .ab-hud{position:absolute;inset:0;pointer-events:none;font-family:"Rajdhani","Segoe UI",system-ui,sans-serif;color:#e0f2fe;padding:14px 18px;display:flex;flex-direction:column;justify-content:space-between;transition:opacity .18s ease}
    .ab-hud.is-hidden{opacity:0;visibility:hidden}
    .ab-top{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
    .ab-panel{background:linear-gradient(155deg,rgba(8,15,34,.88),rgba(13,24,48,.82));border:1px solid rgba(56,189,248,.48);box-shadow:0 6px 22px rgba(2,6,23,.65),inset 0 1px 0 rgba(186,230,253,.22);clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);padding:10px 14px}
    .ab-vitals{display:flex;flex-direction:column;gap:7px;min-width:276px}
    .ab-bar-row{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:700;letter-spacing:.05em;white-space:nowrap}
    .ab-lbl{width:84px;color:#93c5fd;font-size:14px;white-space:nowrap}
    .ab-track{flex:1;height:11px;background:rgba(2,6,23,.85);border:1px solid rgba(56,189,248,.32);border-radius:2px;overflow:hidden}
    .ab-fill{height:100%;transition:width .1s linear}
    .ab-fill-hp{background:linear-gradient(90deg,#0284c7,#38bdf8,#a5f3fc)}
    .ab-fill-core{background:linear-gradient(90deg,#059669,#34d399,#a7f3d0)}
    .ab-fill-od{background:linear-gradient(90deg,#7c3aed,#c084fc,#fde047)}
    .ab-val{min-width:44px;text-align:right;font-variant-numeric:tabular-nums;font-size:14px;white-space:nowrap}
    .ab-center{display:flex;flex-direction:column;align-items:center;gap:8px}
    .ab-marquee{display:flex;align-items:center;gap:16px;padding:9px 18px;font-size:15px;font-weight:800;letter-spacing:.08em;white-space:nowrap}
    .ab-wave{color:#38bdf8;white-space:nowrap}
    .ab-score{color:#f8fafc;font-variant-numeric:tabular-nums;white-space:nowrap}
    .ab-combo{color:#fde047;white-space:nowrap}
    .ab-boss{display:none;flex-direction:column;gap:5px;min-width:310px;border-color:rgba(192,132,252,.78);background:linear-gradient(155deg,rgba(36,10,64,.9),rgba(18,9,36,.88));padding:8px 14px}
    .ab-boss.is-active{display:flex}
    .ab-boss-head{display:flex;justify-content:space-between;font-size:14px;font-weight:800;letter-spacing:.1em;color:#f5d0fe;white-space:nowrap}
    .ab-boss-track{height:10px;background:rgba(15,5,30,.9);border:1px solid rgba(216,180,254,.45);border-radius:2px;overflow:hidden}
    .ab-boss-fill{height:100%;background:linear-gradient(90deg,#9333ea,#d946ef,#f5d0fe);transition:width .08s linear}
    .ab-skills{display:flex;gap:8px;align-items:center}
    .ab-pill{background:linear-gradient(155deg,rgba(8,15,34,.88),rgba(16,28,54,.84));border:1px solid rgba(56,189,248,.42);border-radius:4px;padding:7px 11px;font-size:14px;font-weight:700;letter-spacing:.05em;white-space:nowrap;color:#cbd5e1}
    .ab-pill.is-ready{border-color:#38bdf8;color:#e0f2fe;box-shadow:0 0 12px rgba(56,189,248,.28)}
    .ab-pill.is-od-ready{border-color:#fde047;color:#fef08a;box-shadow:0 0 14px rgba(250,204,21,.38)}
    .ab-banner{align-self:center;margin-bottom:44px;padding:8px 22px;font-size:16px;font-weight:800;letter-spacing:.14em;color:#e0f2fe;border-color:rgba(56,189,248,.7);opacity:0;visibility:hidden;transform:translateY(6px);transition:opacity .15s ease,transform .15s ease;white-space:nowrap}
    .ab-banner.is-visible{opacity:1;visibility:visible;transform:translateY(0)}
  `;
  document.head.appendChild(style);
}

export function mountBastionHud(ctx: HudMountContext): BespokeHudHandle<BastionWorld> {
  ensureStyles();
  const root = document.createElement('div');
  root.className = 'ab-hud is-hidden';
  root.innerHTML = `
    <div class="ab-top">
      <div class="ab-panel ab-vitals">
        <div class="ab-bar-row"><span class="ab-lbl">VANGUARD</span><div class="ab-track"><div class="ab-fill ab-fill-hp" data-hp></div></div><span class="ab-val" data-hp-v>100</span></div>
        <div class="ab-bar-row"><span class="ab-lbl">CORE</span><div class="ab-track"><div class="ab-fill ab-fill-core" data-core></div></div><span class="ab-val" data-core-v>140</span></div>
        <div class="ab-bar-row"><span class="ab-lbl">STORM</span><div class="ab-track"><div class="ab-fill ab-fill-od" data-od></div></div><span class="ab-val" data-od-v>55%</span></div>
      </div>
      <div class="ab-center">
        <div class="ab-panel ab-marquee">
          <span class="ab-wave" data-wave>WAVE 1</span>
          <span class="ab-score" data-score>SCORE 00000</span>
          <span class="ab-combo" data-combo>x1.0</span>
        </div>
        <div class="ab-panel ab-boss" data-boss>
          <div class="ab-boss-head"><span data-boss-name>STORM WARDEN</span><span data-boss-hp>420</span></div>
          <div class="ab-boss-track"><div class="ab-boss-fill" data-boss-fill></div></div>
        </div>
      </div>
      <div class="ab-skills">
        <div class="ab-pill is-ready" data-slash>[Q] SLASH</div>
        <div class="ab-pill is-ready" data-dash>[SHIFT] DASH</div>
        <div class="ab-pill" data-overdrive>[E] STORM 55%</div>
      </div>
    </div>
    <div class="ab-panel ab-banner" data-banner>WAVE 1 — RIFT BREACH</div>
  `;
  ctx.hudRoot.appendChild(root);

  const elHp = root.querySelector<HTMLElement>('[data-hp]')!;
  const elHpV = root.querySelector<HTMLElement>('[data-hp-v]')!;
  const elCore = root.querySelector<HTMLElement>('[data-core]')!;
  const elCoreV = root.querySelector<HTMLElement>('[data-core-v]')!;
  const elOd = root.querySelector<HTMLElement>('[data-od]')!;
  const elOdV = root.querySelector<HTMLElement>('[data-od-v]')!;
  const elWave = root.querySelector<HTMLElement>('[data-wave]')!;
  const elScore = root.querySelector<HTMLElement>('[data-score]')!;
  const elCombo = root.querySelector<HTMLElement>('[data-combo]')!;
  const elBoss = root.querySelector<HTMLElement>('[data-boss]')!;
  const elBossName = root.querySelector<HTMLElement>('[data-boss-name]')!;
  const elBossHp = root.querySelector<HTMLElement>('[data-boss-hp]')!;
  const elBossFill = root.querySelector<HTMLElement>('[data-boss-fill]')!;
  const elSlash = root.querySelector<HTMLElement>('[data-slash]')!;
  const elDash = root.querySelector<HTMLElement>('[data-dash]')!;
  const elOverdrive = root.querySelector<HTMLElement>('[data-overdrive]')!;
  const elBanner = root.querySelector<HTMLElement>('[data-banner]')!;

  return {
    update(world: BastionWorld, _inspection: WorldInspection, mode: GameMode) {
      const visible = mode === 'playing' && world.galleryFocus === null;
      root.classList.toggle('is-hidden', !visible);
      if (!visible) return;

      elHp.style.width = `${Math.max(0, Math.min(100, (world.hp / world.maxHp) * 100))}%`;
      elHpV.textContent = `${Math.ceil(world.hp)}`;
      elCore.style.width = `${Math.max(0, Math.min(100, (world.coreHp / world.coreMaxHp) * 100))}%`;
      elCoreV.textContent = `${Math.ceil(world.coreHp)}`;
      const odPct = Math.round((world.overdrive / OVERDRIVE_MAX) * 100);
      elOd.style.width = `${odPct}%`;
      elOdV.textContent = `${odPct}%`;

      elWave.textContent = `WAVE ${world.wave}`;
      elScore.textContent = `SCORE ${String(world.score).padStart(5, '0')}`;
      const mult = 1 + Math.max(0, world.combo - 1) * 0.25;
      elCombo.textContent = `x${mult.toFixed(1)}`;

      const boss = world.enemies.find((e) => e.isBoss);
      elBoss.classList.toggle('is-active', Boolean(boss));
      if (boss) {
        elBossName.textContent = world.wave >= 5 ? `STORM WARDEN MK-${Math.floor((world.wave - 1) / 2)}` : 'STORM WARDEN';
        elBossHp.textContent = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
        elBossFill.style.width = `${Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100))}%`;
      }

      const slashReady = world.slashCd <= 0.02;
      elSlash.classList.toggle('is-ready', slashReady);
      elSlash.textContent = slashReady ? '[Q] SLASH' : `[Q] ${Math.ceil((world.slashCd / SLASH_COOLDOWN) * 100)}%`;

      const dashReady = world.dashCd <= 0.02;
      elDash.classList.toggle('is-ready', dashReady);
      elDash.textContent = dashReady ? '[SHIFT] DASH' : `[SHIFT] ${world.dashCd.toFixed(1)}s`;

      const odReady = world.overdrive >= OVERDRIVE_MAX;
      elOverdrive.classList.toggle('is-od-ready', odReady);
      elOverdrive.textContent = odReady ? '[E] STORM READY' : `[E] STORM ${odPct}%`;

      const showBanner = world.waveBannerTimer > 0 && mode === 'playing';
      elBanner.classList.toggle('is-visible', showBanner);
      if (showBanner) elBanner.textContent = world.waveTitle;
    },
    dispose() {
      root.remove();
    },
  };
}
