import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import type { BastionWorld } from '../sim/types.ts';

export function mountBastionHud(ctx: HudMountContext): BespokeHudHandle<BastionWorld> {
  const root = document.createElement('div');
  root.className = 'ab-hud-root';
  root.style.cssText = [
    'position:absolute;inset:0;pointer-events:none;z-index:20;',
    'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;',
    'display:flex;flex-direction:column;justify-content:space-between;padding:12px 16px;',
    'box-sizing:border-box;user-select:none;',
  ].join('');

  const topRow = document.createElement('div');
  topRow.style.cssText =
    'display:flex;align-items:flex-start;justify-content:space-between;gap:12px;width:100%;';

  // Left: Vanguard HP, Core HP, Storm Overdrive
  const vitalsPanel = document.createElement('div');
  vitalsPanel.style.cssText = [
    'display:flex;flex-direction:column;gap:6px;padding:10px 14px;min-width:252px;',
    'background:linear-gradient(135deg,rgba(8,14,34,0.88),rgba(14,24,54,0.82));',
    'border:1px solid rgba(56,189,248,0.48);border-radius:10px;',
    'box-shadow:0 4px 18px rgba(0,0,0,0.45),inset 0 1px 0 rgba(125,211,252,0.22);',
  ].join('');

  const makeMeter = (label: string, barGradient: string) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-direction:column;gap:3px;';
    const head = document.createElement('div');
    head.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;font-size:14px;font-weight:700;letter-spacing:0.04em;white-space:nowrap;color:#e0f2fe;';
    const lbl = document.createElement('span');
    lbl.textContent = label;
    const val = document.createElement('span');
    val.style.cssText = 'color:#bae6fd;font-variant-numeric:tabular-nums;white-space:nowrap;';
    head.append(lbl, val);

    const track = document.createElement('div');
    track.style.cssText =
      'height:8px;width:100%;background:rgba(4,8,20,0.9);border-radius:5px;overflow:hidden;border:1px solid rgba(148,163,184,0.25);';
    const fill = document.createElement('div');
    fill.style.cssText = `height:100%;width:100%;background:${barGradient};transition:width 80ms linear;`;
    track.append(fill);
    row.append(head, track);
    return { row, val, fill };
  };

  const hpMeter = makeMeter(ctx.t('VANGUARD'), 'linear-gradient(90deg,#06b6d4,#34d399)');
  const coreMeter = makeMeter(ctx.t('CORE'), 'linear-gradient(90deg,#0284c7,#38bdf8)');
  const odMeter = makeMeter(ctx.t('OVERDRIVE'), 'linear-gradient(90deg,#8b5cf6,#22d3ee)');
  vitalsPanel.append(hpMeter.row, coreMeter.row, odMeter.row);

  // Center: Wave, Score, Combo & Reactive Violet Boss Bar
  const centerStack = document.createElement('div');
  centerStack.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;';

  const scorePanel = document.createElement('div');
  scorePanel.style.cssText = [
    'display:flex;align-items:center;gap:16px;padding:9px 18px;',
    'background:linear-gradient(135deg,rgba(8,14,34,0.88),rgba(17,24,52,0.84));',
    'border:1px solid rgba(56,189,248,0.45);border-radius:10px;',
    'box-shadow:0 4px 16px rgba(0,0,0,0.45);white-space:nowrap;',
  ].join('');

  const waveBadge = document.createElement('span');
  waveBadge.style.cssText =
    'font-size:15px;font-weight:800;letter-spacing:0.06em;color:#67e8f9;white-space:nowrap;';
  const scoreBadge = document.createElement('span');
  scoreBadge.style.cssText =
    'font-size:16px;font-weight:800;color:#f8fafc;font-variant-numeric:tabular-nums;white-space:nowrap;';
  const comboBadge = document.createElement('span');
  comboBadge.style.cssText =
    'font-size:14px;font-weight:800;color:#fde047;white-space:nowrap;display:none;';
  scorePanel.append(waveBadge, scoreBadge, comboBadge);

  const bossBar = document.createElement('div');
  bossBar.style.cssText = [
    'display:none;flex-direction:column;gap:4px;padding:7px 14px;min-width:300px;',
    'background:linear-gradient(135deg,rgba(32,10,56,0.92),rgba(18,8,38,0.88));',
    'border:1px solid rgba(217,70,239,0.75);border-radius:9px;',
    'box-shadow:0 0 18px rgba(192,38,211,0.35);',
  ].join('');
  const bossHead = document.createElement('div');
  bossHead.style.cssText =
    'display:flex;justify-content:space-between;font-size:14px;font-weight:800;color:#f5d0fe;white-space:nowrap;';
  const bossName = document.createElement('span');
  bossName.textContent = ctx.t('STORM WARDEN');
  const bossHpVal = document.createElement('span');
  bossHpVal.style.cssText = 'font-variant-numeric:tabular-nums;white-space:nowrap;';
  bossHead.append(bossName, bossHpVal);
  const bossTrack = document.createElement('div');
  bossTrack.style.cssText =
    'height:9px;width:100%;background:rgba(12,4,24,0.9);border-radius:5px;overflow:hidden;';
  const bossFill = document.createElement('div');
  bossFill.style.cssText =
    'height:100%;width:100%;background:linear-gradient(90deg,#a855f7,#f0abfc);transition:width 80ms linear;';
  bossTrack.append(bossFill);
  bossBar.append(bossHead, bossTrack);

  centerStack.append(scorePanel, bossBar);

  // Right: Action Controls (Settings & Pause)
  const rightBar = document.createElement('div');
  rightBar.style.cssText = 'display:flex;align-items:center;gap:8px;pointer-events:auto;';

  const makeBtn = (label: string, onClick: () => void) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = [
      'padding:8px 14px;font-size:14px;font-weight:700;letter-spacing:0.04em;',
      'color:#e0f2fe;background:rgba(10,18,42,0.88);white-space:nowrap;cursor:pointer;',
      'border:1px solid rgba(56,189,248,0.48);border-radius:8px;',
      'box-shadow:0 3px 12px rgba(0,0,0,0.4);',
    ].join('');
    btn.addEventListener('click', onClick);
    return btn;
  };

  const settingsBtn = makeBtn(ctx.t('SETTINGS'), () => ctx.openSettings());
  const pauseBtn = makeBtn(ctx.t('PAUSE'), () => ctx.openPause());
  rightBar.append(settingsBtn, pauseBtn);

  topRow.append(vitalsPanel, centerStack, rightBar);
  root.append(topRow);
  ctx.hudRoot.append(root);

  return {
    update(world: BastionWorld, _inspection: WorldInspection, mode: GameMode): void {
      const visible = mode === 'playing' || mode === 'paused';
      root.style.display = visible ? 'flex' : 'none';
      if (!visible) return;

      const p = world.player;
      const c = world.core;
      const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
      const corePct = Math.max(0, Math.min(100, (c.hp / c.maxHp) * 100));
      const odPct = Math.max(0, Math.min(100, p.overdrive));

      hpMeter.val.textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
      hpMeter.fill.style.width = `${hpPct.toFixed(1)}%`;

      coreMeter.val.textContent = `${Math.ceil(c.hp)}/${c.maxHp}`;
      coreMeter.fill.style.width = `${corePct.toFixed(1)}%`;
      coreMeter.fill.style.background =
        corePct < 35
          ? 'linear-gradient(90deg,#ef4444,#f59e0b)'
          : 'linear-gradient(90deg,#0284c7,#38bdf8)';

      odMeter.val.textContent = odPct >= 100 ? ctx.t('READY [E]') : `${Math.floor(odPct)}%`;
      odMeter.val.style.color = odPct >= 100 ? '#67e8f9' : '#bae6fd';
      odMeter.fill.style.width = `${odPct.toFixed(1)}%`;

      waveBadge.textContent = `${ctx.t('WAVE')} ${world.wave}`;
      scoreBadge.textContent = `${ctx.t('SCORE')} ${world.score.toLocaleString()}`;

      if (world.combo >= 2) {
        const mult = (1 + Math.min(2.5, world.combo * 0.12)).toFixed(1);
        comboBadge.textContent = `x${mult}`;
        comboBadge.style.display = 'inline';
      } else {
        comboBadge.style.display = 'none';
      }

      const boss = world.enemies.find((e) => e.kind === 'warden' && e.hp > 0);
      if (boss) {
        const bpct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
        bossBar.style.display = 'flex';
        bossHpVal.textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
        bossFill.style.width = `${bpct.toFixed(1)}%`;
      } else {
        bossBar.style.display = 'none';
      }
    },
    dispose(): void {
      root.remove();
    },
  };
}
