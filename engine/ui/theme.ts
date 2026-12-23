import { ART_FONT_STACKS } from '../core/art-recipes.ts';
import {
  getRuntimeColorPaletteMood,
  getRuntimeUiDensity,
  isColorPaletteMoodId,
  isUiDensityId,
  type ColorPaletteMoodId,
  type HudStyleId,
  type UiDensityId,
} from '../core/runtime-recipes.ts';
import type { ShellThemeOverrides, VisualPresetId } from '../core/types.ts';

export interface HudStyleCssTokens {
  readonly radius: string;
  readonly borderWidth: string;
  readonly borderStyle: string;
  readonly shadow: string;
  readonly blur: string;
}

export const HUD_STYLE_CSS_TOKENS: Readonly<Record<HudStyleId, HudStyleCssTokens>> = {
  'cockpit-mfd': { radius: '3px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 6px 20px rgba(0, 0, 0, 0.42)', blur: 'blur(10px)' },
  'parchment-ribbon': { radius: '4px', borderWidth: '3px', borderStyle: 'double', shadow: '0 6px 16px rgba(24, 16, 8, 0.28)', blur: 'none' },
  'minimal-floating': { radius: '12px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 2px 10px rgba(0, 0, 0, 0.18)', blur: 'blur(6px)' },
  'arcade-marquee': { radius: '6px', borderWidth: '2px', borderStyle: 'solid', shadow: '0 6px 20px var(--og-glow, rgba(0, 240, 255, 0.3))', blur: 'blur(8px)' },
  'tactical-bezel': { radius: '4px', borderWidth: '2px', borderStyle: 'ridge', shadow: '0 6px 18px rgba(0, 0, 0, 0.36)', blur: 'blur(6px)' },
  'pixel-frame': { radius: '0px', borderWidth: '2px', borderStyle: 'solid', shadow: '3px 3px 0 rgba(0, 0, 0, 0.55)', blur: 'none' },
  'storybook-banner': { radius: '18px', borderWidth: '2px', borderStyle: 'solid', shadow: '0 8px 20px rgba(32, 24, 16, 0.22)', blur: 'none' },
  'diegetic-world': { radius: '999px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 4px 12px rgba(0, 0, 0, 0.22)', blur: 'blur(4px)' },
  'typewriter-dossier': { radius: '2px', borderWidth: '1px', borderStyle: 'dashed', shadow: '0 4px 14px rgba(18, 14, 10, 0.34)', blur: 'none' },
  'comic-speech': { radius: '14px', borderWidth: '3px', borderStyle: 'solid', shadow: '4px 4px 0 rgba(16, 16, 16, 0.85)', blur: 'none' },
  'rpg-spellbook': { radius: '8px', borderWidth: '3px', borderStyle: 'double', shadow: '0 8px 24px rgba(24, 14, 6, 0.48)', blur: 'none' },
  'broadcast-scoreboard': { radius: '4px', borderWidth: '2px', borderStyle: 'solid', shadow: '0 6px 18px rgba(0, 0, 0, 0.50)', blur: 'blur(6px)' },
  'crt-terminal': { radius: '2px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 0 14px var(--og-glow, rgba(57, 255, 136, 0.38))', blur: 'none' },
  'minimal-floating-pips': { radius: '999px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 2px 10px rgba(0, 0, 0, 0.20)', blur: 'blur(6px)' },
  'art-deco-marquee': { radius: '2px', borderWidth: '2px', borderStyle: 'double', shadow: '0 6px 20px rgba(212, 175, 55, 0.28)', blur: 'blur(6px)' },
  'hand-drawn-sketch': { radius: '10px', borderWidth: '2px', borderStyle: 'dashed', shadow: '2px 3px 0 rgba(28, 22, 16, 0.35)', blur: 'none' },
  'glass-frosted-card': { radius: '14px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 8px 24px rgba(15, 23, 42, 0.28)', blur: 'blur(14px)' },
  'retro-lcd-bezel': { radius: '4px', borderWidth: '2px', borderStyle: 'inset', shadow: 'inset 0 2px 6px rgba(15, 56, 15, 0.32)', blur: 'none' },
  'sonar-scope-dial': { radius: '999px', borderWidth: '2px', borderStyle: 'solid', shadow: '0 0 16px var(--og-glow, rgba(56, 232, 214, 0.35))', blur: 'blur(6px)' },
  'courtroom-evidence-bar': { radius: '4px', borderWidth: '2px', borderStyle: 'double', shadow: '0 6px 18px rgba(24, 16, 10, 0.44)', blur: 'none' },
  'potion-shelf-ribbon': { radius: '12px', borderWidth: '2px', borderStyle: 'ridge', shadow: '0 6px 18px rgba(38, 22, 14, 0.36)', blur: 'none' },
  'railroad-timetable': { radius: '3px', borderWidth: '2px', borderStyle: 'solid', shadow: '0 4px 14px rgba(14, 16, 20, 0.48)', blur: 'none' },
  'brutalist-monolith-bar': { radius: '0px', borderWidth: '3px', borderStyle: 'solid', shadow: '5px 5px 0 rgba(0, 0, 0, 0.78)', blur: 'none' },
  'camera-viewfinder-hud': { radius: '2px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 0 12px rgba(0, 0, 0, 0.45)', blur: 'blur(4px)' },
  'atc-radar-strip': { radius: '2px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 0 14px var(--og-glow, rgba(56, 232, 160, 0.34))', blur: 'none' },
  'zen-calligraphy-bar': { radius: '6px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 4px 16px rgba(24, 22, 18, 0.20)', blur: 'blur(6px)' },
  'gladiator-banner-crest': { radius: '6px', borderWidth: '3px', borderStyle: 'double', shadow: '0 8px 22px rgba(32, 16, 8, 0.46)', blur: 'none' },
  'art-nouveau-filigree': { radius: '16px', borderWidth: '2px', borderStyle: 'double', shadow: '0 8px 22px rgba(196, 154, 72, 0.30)', blur: 'blur(6px)' },
  'medical-triage-chart': { radius: '6px', borderWidth: '2px', borderStyle: 'solid', shadow: '0 4px 16px rgba(14, 116, 144, 0.28)', blur: 'blur(8px)' },
  'dj-mixer-deck': { radius: '4px', borderWidth: '2px', borderStyle: 'ridge', shadow: '0 0 18px var(--og-glow, rgba(244, 114, 182, 0.42))', blur: 'blur(8px)' },
  'carved-stone-tablet': { radius: '3px', borderWidth: '3px', borderStyle: 'groove', shadow: '0 6px 18px rgba(16, 20, 18, 0.56)', blur: 'none' },
  'bamboo-scroll-strip': { radius: '6px', borderWidth: '2px', borderStyle: 'double', shadow: '0 6px 16px rgba(24, 38, 22, 0.34)', blur: 'none' },
  'hologram-glass-arc': { radius: '18px', borderWidth: '1px', borderStyle: 'solid', shadow: '0 0 18px var(--og-glow, rgba(56, 232, 255, 0.38))', blur: 'blur(14px)' },
  'newspaper-broadsheet': { radius: '1px', borderWidth: '2px', borderStyle: 'double', shadow: '3px 3px 0 rgba(22, 18, 14, 0.42)', blur: 'none' },
  'arcade-neon-bezel': { radius: '8px', borderWidth: '2px', borderStyle: 'ridge', shadow: '0 0 20px var(--og-glow, rgba(192, 132, 252, 0.48))', blur: 'blur(8px)' },
  custom: { radius: 'var(--og-radius-sm, 10px)', borderWidth: '1px', borderStyle: 'solid', shadow: '0 6px 18px rgba(0, 0, 0, 0.32)', blur: 'blur(8px)' },
};

export interface PresetThemeTokens {
  readonly accent: string;
  readonly accent2: string;
  readonly accentInk: string;
  readonly fg: string;
  readonly muted: string;
  readonly surface: string;
  readonly surfaceStrong: string;
  readonly btnBg: string;
  readonly border: string;
  readonly backdrop: string;
  readonly glow: string;
  readonly radius: string;
  readonly radiusSm: string;
  readonly font: string;
}

const SANS_FONT = ART_FONT_STACKS.sans;
const MONO_FONT = ART_FONT_STACKS.mono;

export const VISUAL_PRESET_THEMES: Readonly<Record<VisualPresetId, PresetThemeTokens>> = {
  'neon-cyber': {
    accent: '#00f0ff',
    accent2: '#ff2a85',
    accentInk: '#04121c',
    fg: '#f4f8ff',
    muted: '#b8cae8',
    surface: 'rgba(10, 15, 30, 0.80)',
    surfaceStrong: 'rgba(10, 15, 30, 0.92)',
    btnBg: 'rgba(22, 32, 58, 0.92)',
    border: 'rgba(0, 240, 255, 0.36)',
    backdrop: 'rgba(5, 8, 18, 0.62)',
    glow: 'rgba(0, 240, 255, 0.35)',
    radius: '16px',
    radiusSm: '10px',
    font: SANS_FONT,
  },
  'sunny-stylized': {
    accent: '#ffb703',
    accent2: '#38bdf8',
    accentInk: '#141104',
    fg: '#fffdf7',
    muted: '#d6e2f0',
    surface: 'rgba(18, 30, 48, 0.80)',
    surfaceStrong: 'rgba(18, 30, 48, 0.92)',
    btnBg: 'rgba(30, 46, 72, 0.94)',
    border: 'rgba(255, 183, 3, 0.42)',
    backdrop: 'rgba(10, 18, 32, 0.56)',
    glow: 'rgba(255, 183, 3, 0.32)',
    radius: '20px',
    radiusSm: '12px',
    font: SANS_FONT,
  },
  'retro-crt': {
    accent: '#39ff88',
    accent2: '#ffcc33',
    accentInk: '#04160b',
    fg: '#eafff2',
    muted: '#a7dbb8',
    surface: 'rgba(7, 17, 11, 0.86)',
    surfaceStrong: 'rgba(7, 17, 11, 0.95)',
    btnBg: 'rgba(14, 32, 21, 0.95)',
    border: 'rgba(57, 255, 136, 0.45)',
    backdrop: 'rgba(3, 10, 6, 0.68)',
    glow: 'rgba(57, 255, 136, 0.30)',
    radius: '8px',
    radiusSm: '6px',
    font: MONO_FONT,
  },
  'tactical-clean': {
    accent: '#ff8a2b',
    accent2: '#5cc8ff',
    accentInk: '#170b02',
    fg: '#f5f7fa',
    muted: '#c0cad6',
    surface: 'rgba(16, 21, 28, 0.84)',
    surfaceStrong: 'rgba(16, 21, 28, 0.94)',
    btnBg: 'rgba(28, 36, 48, 0.95)',
    border: 'rgba(255, 138, 43, 0.40)',
    backdrop: 'rgba(8, 11, 16, 0.64)',
    glow: 'rgba(255, 138, 43, 0.28)',
    radius: '10px',
    radiusSm: '6px',
    font: SANS_FONT,
  },
  'orbital-hdr': {
    accent: '#7dd3fc',
    accent2: '#fbbf24',
    accentInk: '#06131f',
    fg: '#f8fafc',
    muted: '#cbd5e1',
    surface: 'rgba(9, 13, 24, 0.82)',
    surfaceStrong: 'rgba(9, 13, 24, 0.93)',
    btnBg: 'rgba(20, 28, 48, 0.94)',
    border: 'rgba(125, 211, 252, 0.38)',
    backdrop: 'rgba(4, 6, 14, 0.64)',
    glow: 'rgba(125, 211, 252, 0.32)',
    radius: '16px',
    radiusSm: '10px',
    font: SANS_FONT,
  },
  custom: {
    accent: '#38bdf8',
    accent2: '#f59e0b',
    accentInk: '#0b1120',
    fg: '#f8fafc',
    muted: '#cbd5e1',
    surface: 'rgba(15, 23, 42, 0.84)',
    surfaceStrong: 'rgba(15, 23, 42, 0.94)',
    btnBg: 'rgba(30, 41, 59, 0.94)',
    border: 'rgba(148, 163, 184, 0.36)',
    backdrop: 'rgba(9, 13, 24, 0.62)',
    glow: 'rgba(56, 189, 248, 0.25)',
    radius: '14px',
    radiusSm: '8px',
    font: SANS_FONT,
  },
};

const STYLE_ID = 'og-shell-theme';

const SHELL_CSS = `
.og-shell, .og-shell * { box-sizing: border-box; }
.og-shell {
  position: absolute; inset: 0; overflow: hidden; pointer-events: none;
  font-family: var(--og-font, ${SANS_FONT}); font-size: calc(16px * var(--og-font-scale, 1)); line-height: 1.4;
  color: var(--og-fg, #f8fafc); user-select: none; z-index: 10;
}
.og-hidden { display: none !important; }
.og-hud {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: max(16px, env(safe-area-inset-left));
  right: max(16px, env(safe-area-inset-right));
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  pointer-events: none; z-index: 12;
}
.og-hud-group { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
.og-chip {
  background: var(--og-surface); border: 1px solid var(--og-border);
  border-radius: var(--og-radius-sm);
  padding: calc(6px * var(--og-hud-scale, 1)) calc(12px * var(--og-hud-scale, 1));
  font-size: calc(16px * var(--og-font-scale, 1)); font-weight: 700;
  color: var(--og-fg); backdrop-filter: blur(10px); box-shadow: 0 4px 14px rgba(0,0,0,0.32);
  white-space: nowrap; max-width: 46vw; overflow: hidden; text-overflow: ellipsis;
}
.og-chip-accent { border-color: var(--og-accent); }
.og-icon-btn {
  pointer-events: auto;
  min-width: max(44px, var(--og-touch-min, 44px));
  min-height: max(40px, var(--og-touch-min, 40px));
  padding: calc(6px * var(--og-hud-scale, 1)) calc(12px * var(--og-hud-scale, 1));
  font-size: calc(16px * var(--og-font-scale, 1)); font-weight: 800; font-family: inherit; color: var(--og-fg);
  background: var(--og-surface-strong); border: 1px solid var(--og-border);
  border-radius: var(--og-radius-sm); cursor: pointer; backdrop-filter: blur(10px);
}
.og-overlay {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: max(18px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
  background: var(--og-backdrop); pointer-events: auto; overflow: hidden; z-index: 15;
}
.og-overlay-top-crest {
  align-items: flex-start;
  padding-top: max(28px, env(safe-area-inset-top));
  background: linear-gradient(180deg, rgba(4, 7, 18, 0.32) 0%, rgba(4, 7, 18, 0.08) 46%, rgba(4, 7, 18, 0) 100%);
}
.og-overlay-top-crest .og-card {
  width: min(480px, 90vw);
  padding: 16px 22px;
  gap: 8px;
}
.og-overlay-top-crest .og-title { font-size: clamp(24px, 3.2vw, 34px); }
.og-overlay-top-crest .og-subtitle { font-size: 15px; }
.og-overlay-bottom-bar {
  align-items: flex-end;
  padding-bottom: max(28px, env(safe-area-inset-bottom));
  background: linear-gradient(0deg, rgba(4, 7, 18, 0.42) 0%, rgba(4, 7, 18, 0.14) 44%, rgba(4, 7, 18, 0) 100%);
}
.og-overlay-bottom-bar .og-card {
  width: min(680px, 92vw);
  padding: 16px 24px;
  gap: 8px;
}
.og-overlay-bottom-bar .og-title { font-size: clamp(24px, 3.2vw, 34px); }
.og-overlay-bottom-bar .og-subtitle { font-size: 15px; }
.og-card {
  width: min(520px, 92vw); max-height: calc(100% - 12px); overflow-y: auto;
  background: var(--og-surface-strong); border: 1px solid var(--og-border);
  border-radius: var(--og-radius); padding: 24px 26px; backdrop-filter: blur(16px);
  box-shadow: 0 20px 52px rgba(0,0,0,0.6); display: flex; flex-direction: column;
  gap: 14px; text-align: center;
}
.og-card-top { display: flex; justify-content: flex-end; gap: 8px; min-height: 0; }
.og-title {
  margin: 0; font-size: clamp(28px, 4vw, 42px); font-weight: 800; line-height: 1.12;
  letter-spacing: -0.02em; color: var(--og-fg); text-shadow: 0 2px 18px var(--og-glow);
}
.og-subtitle { margin: 0; font-size: 18px; color: var(--og-muted); }
.og-hint { margin: 0; font-size: 16px; font-weight: 700; color: var(--og-accent); }
.og-actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-top: 2px; }
.og-btn {
  min-height: max(46px, var(--og-touch-min, 46px));
  padding: calc(10px * var(--og-hud-scale, 1)) calc(22px * var(--og-hud-scale, 1));
  font-size: calc(17px * var(--og-font-scale, 1)); font-weight: 700; font-family: inherit;
  border-radius: var(--og-radius-sm); border: 1px solid var(--og-border);
  background: var(--og-btn-bg); color: var(--og-fg); cursor: pointer;
  transition: transform 0.08s ease, border-color 0.14s ease;
}
.og-btn:hover, .og-icon-btn:hover { border-color: var(--og-accent); }
.og-btn:active, .og-icon-btn:active { transform: scale(0.97); }
.og-btn-primary {
  background: var(--og-accent); color: var(--og-accent-ink); border-color: transparent;
  box-shadow: 0 4px 18px var(--og-glow);
}
.og-shell :focus-visible, .og-shell .og-focused {
  outline: 3px solid var(--og-accent); outline-offset: 2px;
}
.og-shell .og-btn-primary:focus-visible, .og-shell .og-btn-primary.og-focused {
  outline: 3px solid #ffffff; outline-offset: 3px;
}
.og-form { display: flex; flex-direction: column; gap: 10px; text-align: left; }
.og-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  font-size: 16px; font-weight: 600; color: var(--og-fg);
}
.og-slider { width: 170px; height: 24px; accent-color: var(--og-accent); cursor: pointer; }
.og-select {
  min-height: 38px; padding: 4px 10px; font-size: 16px; font-weight: 600; font-family: inherit;
  color: var(--og-fg); background: var(--og-btn-bg); border: 1px solid var(--og-border);
  border-radius: var(--og-radius-sm); cursor: pointer;
}
.og-check { width: 22px; height: 22px; accent-color: var(--og-accent); cursor: pointer; }
.og-section-label { margin: 4px 0 0; font-size: 16px; font-weight: 800; color: var(--og-accent); text-align: left; }
.og-table { width: 100%; border-collapse: collapse; font-size: 16px; text-align: left; }
.og-table td { padding: 5px 6px; border-bottom: 1px solid rgba(255,255,255,0.1); font-size: 16px; }
.og-kbd { font-family: ${MONO_FONT}; font-size: 16px; font-weight: 700; color: var(--og-accent); text-align: right; }
.og-howto-list { margin: 0; padding-left: 20px; text-align: left; font-size: 16px; color: var(--og-muted); }
.og-stats { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
[data-og-mode]:not([data-og-mode="playing"]) .og-touch-layer { display: none !important; }
.og-touch-layer {
  position: absolute; inset: 0; pointer-events: none; z-index: 11;
  touch-action: none; user-select: none;
}
.og-touch-stick {
  position: absolute;
  left: max(22px, env(safe-area-inset-left));
  bottom: max(22px, env(safe-area-inset-bottom));
  width: 122px; height: 122px; border-radius: 50%;
  background: rgba(10, 16, 28, 0.46); border: 2px solid var(--og-border);
  display: flex; align-items: center; justify-content: center; pointer-events: auto; touch-action: none;
}
.og-touch-knob {
  width: 50px; height: 50px; border-radius: 50%; background: var(--og-accent); opacity: 0.86;
  box-shadow: 0 3px 12px rgba(0,0,0,0.45); pointer-events: none;
}
.og-touch-buttons {
  position: absolute;
  right: max(22px, env(safe-area-inset-right));
  bottom: max(26px, env(safe-area-inset-bottom));
  display: flex; gap: 14px;
  align-items: flex-end; pointer-events: none;
}
.og-touch-btn {
  width: max(66px, calc(66px * var(--og-hud-scale, 1)), var(--og-touch-min, 44px));
  height: max(66px, calc(66px * var(--og-hud-scale, 1)), var(--og-touch-min, 44px));
  border-radius: 50%; background: rgba(10, 16, 28, 0.64);
  border: 2px solid var(--og-accent); color: var(--og-fg); font-size: calc(16px * var(--og-font-scale, 1)); font-weight: 800;
  display: flex; align-items: center; justify-content: center;
  pointer-events: auto; touch-action: none; user-select: none; cursor: pointer;
}
.og-touch-btn.og-active { background: var(--og-accent); color: var(--og-accent-ink); transform: scale(0.94); }
[data-og-quality="low"] .og-chip,
[data-og-quality="low"] .og-icon-btn,
[data-og-quality="low"] .og-card { backdrop-filter: none; }
@media (max-height: 460px) {
  .og-card { padding: 14px 18px; gap: 8px; }
  .og-title { font-size: clamp(22px, 5vw, 30px); }
  .og-subtitle, .og-hint { font-size: 14px; }
  .og-btn { min-height: 38px; padding: 7px 16px; font-size: 15px; }
  .og-touch-stick { width: 98px; height: 98px; }
  .og-touch-knob { width: 40px; height: 40px; }
  .og-touch-btn { width: 54px; height: 54px; font-size: 14px; }
}
`;

export function applyVisualPreset(
  target: HTMLElement,
  preset: VisualPresetId = 'neon-cyber',
  overrides?: ShellThemeOverrides,
): void {
  const base = VISUAL_PRESET_THEMES[preset] ?? VISUAL_PRESET_THEMES['custom'];
  const t = overrides ? { ...base, ...overrides } : base;
  target.dataset['ogPreset'] = preset;
  const s = target.style;
  s.setProperty('--og-accent', t.accent);
  s.setProperty('--og-accent-2', t.accent2);
  s.setProperty('--og-accent-ink', t.accentInk);
  s.setProperty('--og-fg', t.fg);
  s.setProperty('--og-muted', t.muted);
  s.setProperty('--og-surface', t.surface);
  s.setProperty('--og-surface-strong', t.surfaceStrong);
  s.setProperty('--og-btn-bg', t.btnBg);
  s.setProperty('--og-border', t.border);
  s.setProperty('--og-backdrop', t.backdrop);
  s.setProperty('--og-glow', t.glow);
  s.setProperty('--og-radius', t.radius);
  s.setProperty('--og-radius-sm', t.radiusSm);
  s.setProperty('--og-font', t.font);
}

export function applyHudStyleTokens(target: HTMLElement, hudStyle?: HudStyleId): void {
  const id: HudStyleId = hudStyle && hudStyle in HUD_STYLE_CSS_TOKENS ? hudStyle : 'custom';
  const tok = HUD_STYLE_CSS_TOKENS[id];
  target.dataset['ogHudStyle'] = id;
  const s = target.style;
  s.setProperty('--og-hud-radius', tok.radius);
  s.setProperty('--og-hud-border-width', tok.borderWidth);
  s.setProperty('--og-hud-border-style', tok.borderStyle);
  s.setProperty('--og-hud-shadow', tok.shadow);
  s.setProperty('--og-hud-blur', tok.blur);
}

export function applyUiDensityTokens(target: HTMLElement, densityId?: UiDensityId): void {
  const id: UiDensityId = isUiDensityId(densityId) ? densityId : 'custom';
  const density = getRuntimeUiDensity(id);
  target.dataset['ogUiDensity'] = id;
  const s = target.style;
  s.setProperty('--og-hud-scale', String(density.hudScale));
  s.setProperty('--og-font-scale', String(density.fontScale));
  s.setProperty('--og-touch-min', `${density.minTouchPx}px`);
}

const PALETTE_SURFACE_OVERRIDES: Partial<Record<ColorPaletteMoodId, { readonly uiFg: string; readonly uiSurface: string; readonly uiAccentInk?: string }>> = {
  'high-contrast-accessible': { uiFg: '#ffffff', uiSurface: 'rgba(0, 0, 0, 0.92)', uiAccentInk: '#000000' },
  'monochrome-accent': { uiFg: '#f8fafc', uiSurface: 'rgba(17, 19, 23, 0.90)' },
};

export function applyColorPaletteMoodTokens(target: HTMLElement, moodId?: ColorPaletteMoodId): void {
  const id: ColorPaletteMoodId = isColorPaletteMoodId(moodId) ? moodId : 'style-native';
  target.dataset['ogPalette'] = id;
  const mood = getRuntimeColorPaletteMood(id);
  if (mood.passthrough) return;
  const s = target.style;
  const accent2 = mood.safeHex || mood.swatchesHex[1] || mood.accentHex;
  if (mood.accentHex) {
    s.setProperty('--og-accent', mood.accentHex);
    s.setProperty('--og-border', mood.accentHex);
    s.setProperty('--og-color-player', mood.accentHex);
  }
  if (accent2) s.setProperty('--og-accent-2', accent2);
  if (mood.dangerHex) {
    s.setProperty('--og-color-enemy', mood.dangerHex);
    s.setProperty('--og-color-hazard', mood.dangerHex);
  }
  if (mood.safeHex) s.setProperty('--og-color-pickup', mood.safeHex);
  const surf = PALETTE_SURFACE_OVERRIDES[id];
  if (surf) {
    s.setProperty('--og-fg', surf.uiFg);
    s.setProperty('--og-surface', surf.uiSurface);
    if (surf.uiAccentInk) s.setProperty('--og-accent-ink', surf.uiAccentInk);
  }
}

export function injectShellTheme(
  preset: VisualPresetId = 'neon-cyber',
  targetRoot?: HTMLElement,
  overrides?: ShellThemeOverrides,
): void {
  if (typeof document === 'undefined') return;
  if (!document.getElementById(STYLE_ID)) {
    const styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = SHELL_CSS;
    document.head.appendChild(styleEl);
  }
  const root = targetRoot ?? document.documentElement;
  applyVisualPreset(root, preset, overrides);
}
