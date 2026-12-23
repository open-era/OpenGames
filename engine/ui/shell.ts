import { resolveArtThemeOverrides } from '../core/art-recipes.ts';
import {
  getRuntimeAccessibilityPreset,
  type ColorPaletteMoodId,
  type ControlSchemeId,
  type FailStateStyleId,
  type UiDensityId,
} from '../core/runtime-recipes.ts';
import type { AudioDirectorInterface, GameMeta, GameMode, QualityTier, VisualPresetId, WorldInspection } from '../core/types.ts';
import { createMenuFocus } from '../input/menu-focus.ts';
import type { I18nController } from './i18n.ts';
import { applyColorPaletteMoodTokens, applyHudStyleTokens, applyUiDensityTokens, applyVisualPreset, injectShellTheme } from './theme.ts';

export interface GameShellOptions {
  readonly uiRoot: HTMLElement;
  readonly canvas?: HTMLElement;
  readonly meta: GameMeta;
  readonly i18n: I18nController;
  readonly audio: AudioDirectorInterface;
  readonly initialMode?: GameMode;
  readonly preset?: VisualPresetId;
  readonly quality?: QualityTier;
  readonly reducedMotion?: boolean;
  readonly hudVisible?: boolean;
  readonly customHud?: boolean;
  readonly customScreen?: boolean;
  readonly onStart?: () => void;
  readonly onPause?: () => void;
  readonly onResume?: () => void;
  readonly onRestart?: () => void;
  readonly onQualityChange?: (quality: QualityTier) => void;
  readonly onReducedMotionChange?: (reducedMotion: boolean) => void;
}

export interface GameShellController {
  readonly shellEl: HTMLElement;
  readonly customHudRoot: HTMLElement;
  readonly customScreenRoot: HTMLElement;
  setMode(mode: GameMode, inspection?: WorldInspection): void;
  getMode(): GameMode;
  setPreset(preset: VisualPresetId): void;
  updateHud(inspection: WorldInspection): void;
  setHudVisible(visible: boolean): void;
  triggerStart(): void;
  openPause(): void;
  closePause(): void;
  openSettingsModal(): void;
  triggerRestart(): void;
  getQuality(): QualityTier;
  getReducedMotion(): boolean;
  showFatalError(message?: string): void;
  dispose(): void;
}

const QUALITIES: readonly QualityTier[] = ['low', 'medium', 'high', 'ultra'];

const CONTROL_SCHEME_SUMMARIES: Readonly<Record<ControlSchemeId, string>> = {
  'universal-hybrid': 'WASD / Arrows / Mouse / Gamepad / Touch',
  'one-hand-tap': 'Tap / Left Click / Space',
  'pointer-drag-drop': 'Click & Drag / Touch Drag',
  'twin-stick-aim': 'WASD + Mouse Aim / Dual Sticks',
  'keyboard-precision': 'WASD / Arrows + Space / Shift / Gamepad',
  'mouse-only-tactical': 'Left / Right Click / Tap',
  'typing-keyboard': 'Keyboard Letters + Enter / Backspace',
  'touch-gesture-swipe': 'Swipe / Flick / Mouse Drag',
  'gamepad-first': 'Gamepad Analog + Face Buttons / WASD',
  'accessibility-one-switch': 'Single Switch / Space / Tap',
  'radial-wheel-menu': 'Hold Tab / RB / Middle Click + Aim / Stick',
  'voice-or-macro-hotkeys': 'Number Keys 1-9 / Function Macros / Mouse',
  custom: 'WASD / Arrows / Mouse / Touch',
};

const FAIL_STATE_RECOVERY_HINTS: Readonly<Record<FailStateStyleId, string>> = {
  'permadeath-run': 'Run ended — meta unlocks carry forward into your next fresh seed.',
  'checkpoint-retry': 'Retry instantly from the last checkpoint.',
  'lives-arcade': 'All lives depleted — launch a fresh arcade run to beat your score.',
  'hp-respawn-penalty': 'Respawn cleanly and rebuild your streak.',
  'no-fail-cozy': 'Take your time — continue or reset whenever you like.',
  'undo-turn-rewind': 'Use Undo / Rewind to step back and try a new line.',
  'extraction-lose-loot': 'Unbanked loot lost — banked stash remains safe for the next run.',
  'time-over-score': 'Clock expired — replay to push your split and medal rank.',
  'ironman-hardcore': 'Hardcore run concluded — begin a new ironman attempt.',
  'bankruptcy-debt-bailout': 'Treasury depleted — accept a bailout restructuring or start a new ledger.',
  'narrative-branch-consequence': 'Your choice locked this branch — continue forward or replay to explore another path.',
  custom: '',
};

function mk<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, children?: readonly (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (children) node.append(...children);
  return node;
}

function mkBtn(cls: string, primary: boolean, onClick: (e: MouseEvent) => void): HTMLButtonElement {
  const b = mk('button', cls); b.type = 'button';
  if (primary) b.dataset['ogPrimary'] = 'true';
  b.addEventListener('click', onClick);
  return b;
}

const initHudVis = (): boolean => {
  if (typeof window === 'undefined') return true;
  try { return new URLSearchParams(window.location.search).get('hud') !== '0'; } catch { return true; }
};

interface StoredUserPrefs {
  master?: number;
  music?: number;
  sfx?: number;
  muted?: boolean;
  quality?: QualityTier;
  reducedMotion?: boolean;
}

function readPrefs(gameId: string): StoredUserPrefs {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${gameId}.prefs.v1`);
    return raw ? (JSON.parse(raw) as StoredUserPrefs) : {};
  } catch {
    return {};
  }
}

function writePrefs(gameId: string, prefs: StoredUserPrefs): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${gameId}.prefs.v1`, JSON.stringify(prefs));
  } catch { /* ignore storage quota/sandbox errors */ }
}

function setDialogAttrs(overlay: HTMLElement, heading: HTMLElement, id: string): void {
  heading.id = id;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', id);
}

export function createGameShell(opts: GameShellOptions): GameShellController {
  const { uiRoot, meta, i18n, audio } = opts;
  const savedPrefs = readPrefs(meta.id);
  if (savedPrefs.master !== undefined || savedPrefs.music !== undefined || savedPrefs.sfx !== undefined || savedPrefs.muted !== undefined) {
    audio.setVolumes({
      ...(savedPrefs.master !== undefined ? { master: savedPrefs.master } : {}),
      ...(savedPrefs.music !== undefined ? { music: savedPrefs.music } : {}),
      ...(savedPrefs.sfx !== undefined ? { sfx: savedPrefs.sfx } : {}),
      ...(savedPrefs.muted !== undefined ? { muted: savedPrefs.muted } : {}),
    });
  }
  let mode: GameMode = opts.initialMode ?? 'title';
  let quality: QualityTier = opts.quality ?? savedPrefs.quality ?? 'high';
  const rmMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  let reducedMotion = opts.reducedMotion ?? savedPrefs.reducedMotion ?? Boolean(rmMedia?.matches);
  let hudVisible = opts.hudVisible ?? initHudVis();
  let settingsOpen = false;
  let fatalActive = false;
  let lastInsp: WorldInspection | null = null;
  const persistPrefs = (): void => {
    const v = audio.getVolumes();
    writePrefs(meta.id, { master: v.master, music: v.music, sfx: v.sfx, muted: v.muted, quality, reducedMotion });
  };

  const a11yRecipe = meta.accessibilityPreset ? getRuntimeAccessibilityPreset(meta.accessibilityPreset) : null;
  const effectiveColorPaletteMood: ColorPaletteMoodId | undefined =
    meta.colorPaletteMood ?? (a11yRecipe?.preferColorblindPalette ? 'colorblind-okabe-ito' : undefined);
  const effectiveUiDensity: UiDensityId | undefined =
    meta.uiDensity ?? (a11yRecipe?.preferLargeUi ? 'accessibility-large-text' : undefined);
  const resolvedThemeOverrides = resolveArtThemeOverrides(meta.artStyle, meta.themeOverrides);
  const shellEl = mk('div', 'og-shell');
  injectShellTheme(opts.preset ?? meta.preset ?? 'neon-cyber', uiRoot, resolvedThemeOverrides);
  applyVisualPreset(shellEl, opts.preset ?? meta.preset ?? 'neon-cyber', resolvedThemeOverrides);
  applyHudStyleTokens(uiRoot, meta.hudStyle);
  applyHudStyleTokens(shellEl, meta.hudStyle);
  applyColorPaletteMoodTokens(uiRoot, effectiveColorPaletteMood);
  applyColorPaletteMoodTokens(shellEl, effectiveColorPaletteMood);
  applyUiDensityTokens(uiRoot, effectiveUiDensity);
  applyUiDensityTokens(shellEl, effectiveUiDensity);
  shellEl.dataset['ogTone'] = meta.tone ?? 'custom';
  if (meta.pacing) shellEl.dataset['ogPacing'] = meta.pacing;
  if (meta.controlScheme) shellEl.dataset['ogControls'] = meta.controlScheme;
  if (meta.failStateStyle) shellEl.dataset['ogFailState'] = meta.failStateStyle;
  if (meta.combatStyle) shellEl.dataset['ogCombat'] = meta.combatStyle;
  if (meta.aiBehavior) shellEl.dataset['ogAi'] = meta.aiBehavior;
  if (meta.vfxDensity) shellEl.dataset['ogVfx'] = meta.vfxDensity;
  if (meta.sessionLength) shellEl.dataset['ogSession'] = meta.sessionLength;
  if (meta.economyModel) shellEl.dataset['ogEconomy'] = meta.economyModel;
  if (meta.narrativeDelivery) shellEl.dataset['ogNarrative'] = meta.narrativeDelivery;
  if (meta.physicsFeel) shellEl.dataset['ogFeel'] = meta.physicsFeel;
  if (meta.cameraJuice) shellEl.dataset['ogCamJuice'] = meta.cameraJuice;
  if (meta.progressionCurve) shellEl.dataset['ogProgCurve'] = meta.progressionCurve;
  if (meta.worldScale) shellEl.dataset['ogWorldScale'] = meta.worldScale;
  if (meta.soundMix) shellEl.dataset['ogSoundMix'] = meta.soundMix;
  if (meta.accessibilityPreset) shellEl.dataset['ogA11y'] = meta.accessibilityPreset;
  if (meta.proceduralAudioFoley) shellEl.dataset['ogFoley'] = meta.proceduralAudioFoley;
  if (meta.animationStyle) shellEl.dataset['ogAnim'] = meta.animationStyle;
  if (meta.scoringStructure) shellEl.dataset['ogScoring'] = meta.scoringStructure;
  uiRoot.dataset['ogQuality'] = quality;
  uiRoot.appendChild(shellEl);

  const triggerStart = (): void => {
    if (fatalActive) return;
    audio.unlock(); audio.sfx('uiClick'); settingsOpen = false; mode = 'playing'; syncVis(false); opts.onStart?.();
  };
  const triggerRestart = (): void => {
    if (fatalActive) return;
    audio.unlock(); audio.sfx('uiClick'); settingsOpen = false; mode = 'playing'; syncVis(false); opts.onRestart?.();
  };
  const openSettings = (e: Event): void => {
    e.stopPropagation(); audio.unlock(); audio.sfx('uiClick'); syncSliders(); settingsOpen = true; syncVis(true);
  };

  const hudLeft = mk('div', 'og-hud-group');
  hudLeft.setAttribute('aria-live', 'polite');
  const pauseBtn = mkBtn('og-icon-btn', false, () => {
    if (mode === 'playing') { audio.sfx('uiClick'); mode = 'paused'; syncVis(true); opts.onPause?.(); }
  });
  pauseBtn.textContent = 'II';
  const hudBar = mk('div', 'og-hud og-hidden', [hudLeft, pauseBtn]);
  const hudChips = new Map<string, { el: HTMLElement; text: string }>();
  const setChip = (key: string, text: string | null, accent = false): void => {
    const cur = hudChips.get(key);
    if (!text) { if (cur) { cur.el.remove(); hudChips.delete(key); } return; }
    if (cur) { if (cur.text !== text) { cur.el.textContent = text; cur.text = text; } return; }
    const el = mk('div', accent ? 'og-chip og-chip-accent' : 'og-chip', [text]);
    hudLeft.appendChild(el); hudChips.set(key, { el, text });
  };

  const globeBtn = mkBtn('og-icon-btn', false, (e) => {
    e.stopPropagation(); audio.unlock(); audio.sfx('uiClick');
    i18n.setLang(i18n.languages[(i18n.languages.indexOf(i18n.lang) + 1) % i18n.languages.length] ?? 'en');
  });
  const titleTop = mk('div', 'og-card-top', [globeBtn]);
  const titleH1 = mk('h1', 'og-title'); const titleSub = mk('p', 'og-subtitle'); const titleHint = mk('p', 'og-hint');
  const playBtn = mkBtn('og-btn og-btn-primary', true, (e) => { e.stopPropagation(); triggerStart(); });
  const titleSettingsBtn = mkBtn('og-btn', false, openSettings);
  const titleCard = mk('div', 'og-card', [titleTop, titleH1, titleSub, titleHint, mk('div', 'og-actions', [playBtn, titleSettingsBtn])]);
  const titleLayout = meta.titleLayout ?? 'center-card';
  const titleOverlayCls = titleLayout === 'top-crest'
    ? 'og-overlay og-overlay-top-crest'
    : titleLayout === 'bottom-bar'
      ? 'og-overlay og-overlay-bottom-bar'
      : 'og-overlay';
  const titleOverlay = mk('div', titleOverlayCls, [titleCard]);
  titleOverlay.dataset['ogTitleLayout'] = titleLayout;
  if (titleLayout === 'top-crest') {
    titleOverlay.style.alignItems = 'flex-start';
    titleOverlay.style.paddingTop = '28px';
    titleOverlay.style.background = 'linear-gradient(180deg, rgba(4, 7, 18, 0.32) 0%, rgba(4, 7, 18, 0.08) 46%, rgba(4, 7, 18, 0) 100%)';
    titleCard.style.padding = '16px 22px';
    titleCard.style.gap = '8px';
  } else if (titleLayout === 'bottom-bar') {
    titleOverlay.style.alignItems = 'flex-end';
    titleOverlay.style.paddingBottom = '28px';
    titleOverlay.style.background = 'linear-gradient(0deg, rgba(4, 7, 18, 0.42) 0%, rgba(4, 7, 18, 0.14) 44%, rgba(4, 7, 18, 0) 100%)';
    titleCard.style.padding = '16px 24px';
    titleCard.style.gap = '8px';
  }
  setDialogAttrs(titleOverlay, titleH1, 'og-title-heading');
  titleOverlay.addEventListener('click', () => { if (mode === 'title' && !settingsOpen) triggerStart(); });
  const onCanvasClick = (): void => { if (mode === 'title' && !settingsOpen) triggerStart(); };
  opts.canvas?.addEventListener('click', onCanvasClick);

  const pauseH2 = mk('h2', 'og-title');
  const resumeBtn = mkBtn('og-btn og-btn-primary', true, () => { audio.sfx('uiClick'); mode = 'playing'; syncVis(false); opts.onResume?.(); });
  const restartBtn = mkBtn('og-btn', false, triggerRestart);
  const pauseSettingsBtn = mkBtn('og-btn', false, openSettings);
  const pauseCard = mk('div', 'og-card', [pauseH2, mk('div', 'og-actions', [resumeBtn, restartBtn, pauseSettingsBtn])]);
  const pauseOverlay = mk('div', 'og-overlay og-hidden', [pauseCard]);
  setDialogAttrs(pauseOverlay, pauseH2, 'og-pause-heading');

  const settingsH2 = mk('h2', 'og-title');
  const form = mk('div', 'og-form');
  const makeSlider = (onVal: (v: number) => void) => {
    const lbl = mk('span'); const inp = mk('input', 'og-slider');
    inp.type = 'range'; inp.min = '0'; inp.max = '100'; inp.step = '5';
    inp.addEventListener('input', () => { onVal(Number(inp.value) / 100); persistPrefs(); });
    form.appendChild(mk('label', 'og-row', [lbl, inp]));
    return { lbl, inp };
  };
  const masterS = makeSlider((v) => audio.setVolumes({ master: v, muted: false }));
  const musicS = makeSlider((v) => audio.setVolumes({ music: v }));
  const sfxS = makeSlider((v) => audio.setVolumes({ sfx: v }));

  const qualLbl = mk('span'); const qualSel = mk('select', 'og-select');
  qualSel.addEventListener('change', () => {
    quality = qualSel.value as QualityTier;
    uiRoot.dataset['ogQuality'] = quality;
    persistPrefs();
    opts.onQualityChange?.(quality);
  });
  const rmLbl = mk('span'); const rmCheck = mk('input', 'og-check');
  rmCheck.type = 'checkbox'; rmCheck.checked = reducedMotion;
  rmCheck.addEventListener('change', () => {
    reducedMotion = rmCheck.checked;
    persistPrefs();
    opts.onReducedMotionChange?.(reducedMotion);
  });
  const onRmMediaChange = (e: MediaQueryListEvent): void => {
    if (savedPrefs.reducedMotion !== undefined) return;
    reducedMotion = e.matches;
    rmCheck.checked = reducedMotion;
    opts.onReducedMotionChange?.(reducedMotion);
  };
  rmMedia?.addEventListener?.('change', onRmMediaChange);
  const langLbl = mk('span'); const langSel = mk('select', 'og-select');
  langSel.addEventListener('change', () => i18n.setLang(langSel.value));
  const langRow = mk('label', 'og-row', [langLbl, langSel]);
  form.append(mk('label', 'og-row', [qualLbl, qualSel]), mk('label', 'og-row', [rmLbl, rmCheck]), langRow);

  const howToHdr = mk('p', 'og-section-label'); const howToWrap = mk('div');
  const settingsBackBtn = mkBtn('og-btn og-btn-primary', true, () => { settingsOpen = false; audio.sfx('uiClick'); syncVis(true); });
  const settingsCard = mk('div', 'og-card', [settingsH2, form, howToHdr, howToWrap, mk('div', 'og-actions', [settingsBackBtn])]);
  const settingsOverlay = mk('div', 'og-overlay og-hidden', [settingsCard]);
  setDialogAttrs(settingsOverlay, settingsH2, 'og-settings-heading');

  const resultsH2 = mk('h2', 'og-title'); const resultsStats = mk('div', 'og-stats');
  const resultsHint = mk('p', 'og-subtitle og-hidden');
  const playAgainBtn = mkBtn('og-btn og-btn-primary', true, triggerRestart);
  const resultsCard = mk('div', 'og-card', [resultsH2, resultsStats, resultsHint, mk('div', 'og-actions', [playAgainBtn])]);
  const resultsOverlay = mk('div', 'og-overlay og-hidden', [resultsCard]);
  setDialogAttrs(resultsOverlay, resultsH2, 'og-results-heading');

  const fatalH2 = mk('h2', 'og-title');
  const fatalMsg = mk('p', 'og-subtitle');
  const fatalCard = mk('div', 'og-card', [fatalH2, fatalMsg]);
  const fatalOverlay = mk('div', 'og-overlay og-hidden', [fatalCard]);
  setDialogAttrs(fatalOverlay, fatalH2, 'og-fatal-heading');
  const customHudRoot = mk('div', 'og-custom-hud og-hidden');
  customHudRoot.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2';
  const customScreenRoot = mk('div', 'og-custom-screen og-hidden');
  customScreenRoot.style.cssText = 'position:fixed;inset:0;pointer-events:auto;z-index:4';
  shellEl.append(customHudRoot, hudBar, customScreenRoot, titleOverlay, pauseOverlay, settingsOverlay, resultsOverlay, fatalOverlay);

  const syncSliders = (): void => {
    const v = audio.getVolumes();
    masterS.inp.value = String(Math.round((v.muted ? 0 : v.master) * 100));
    musicS.inp.value = String(Math.round(v.music * 100));
    sfxS.inp.value = String(Math.round(v.sfx * 100));
  };

  const renderResults = (): void => {
    resultsH2.textContent = i18n.t(mode === 'victory' ? 'victory' : 'gameOver');
    resultsStats.replaceChildren(mk('div', 'og-chip og-chip-accent', [`${i18n.t('score')}: ${lastInsp?.score ?? 0}`]));
    if (lastInsp?.wave !== undefined) resultsStats.appendChild(mk('div', 'og-chip', [`${i18n.t('wave')}: ${lastInsp.wave}`]));
    if (lastInsp?.level !== undefined) resultsStats.appendChild(mk('div', 'og-chip', [`${i18n.t('level')}: ${lastInsp.level}`]));
    if (lastInsp?.hud) for (const [k, v] of Object.entries(lastInsp.hud)) resultsStats.appendChild(mk('div', 'og-chip', [`${k}: ${v}`]));
    const hint = mode === 'gameover' && meta.failStateStyle && meta.failStateStyle !== 'custom'
      ? FAIL_STATE_RECOVERY_HINTS[meta.failStateStyle] ?? ''
      : '';
    resultsHint.textContent = hint;
    resultsHint.classList.toggle('og-hidden', !hint);
  };

  const updateHud = (insp: WorldInspection): void => {
    lastInsp = insp;
    setChip('__score', `${i18n.t('score')}: ${insp.score}`, true);
    setChip('__wave', insp.wave !== undefined ? `${i18n.t('wave')}: ${insp.wave}` : null);
    setChip('__level', insp.level !== undefined ? `${i18n.t('level')}: ${insp.level}` : null);
    setChip('__obj', insp.objective ? i18n.t(insp.objective) : null);
    for (const k of Array.from(hudChips.keys())) if (!k.startsWith('__') && (!insp.hud || !(k in insp.hud))) setChip(k, null);
    if (insp.hud) for (const [k, v] of Object.entries(insp.hud)) setChip(k, `${i18n.t(k)}: ${v}`);
  };

  const renderStrings = (): void => {
    const multi = i18n.languages.length > 1;
    titleTop.classList.toggle('og-hidden', !multi); langRow.classList.toggle('og-hidden', !multi);
    globeBtn.textContent = `🌐 ${i18n.lang.toUpperCase()}`; globeBtn.setAttribute('aria-label', i18n.t('language'));
    titleH1.textContent = i18n.t('title');
    const sub = meta.subtitle ? i18n.t('subtitle') : (meta.description ?? '');
    titleSub.textContent = sub; titleSub.classList.toggle('og-hidden', !sub);
    titleHint.textContent = i18n.t('pressToStart'); playBtn.textContent = i18n.t('play'); titleSettingsBtn.textContent = i18n.t('settings');
    pauseBtn.setAttribute('aria-label', i18n.t('paused')); pauseH2.textContent = i18n.t('paused');
    resumeBtn.textContent = i18n.t('resume'); restartBtn.textContent = i18n.t('restart'); pauseSettingsBtn.textContent = i18n.t('settings');
    settingsH2.textContent = i18n.t('settings');
    masterS.lbl.textContent = i18n.t('masterVol'); musicS.lbl.textContent = i18n.t('musicVol'); sfxS.lbl.textContent = i18n.t('sfxVol');
    qualLbl.textContent = i18n.t('quality'); rmLbl.textContent = i18n.t('reducedMotion'); langLbl.textContent = i18n.t('language');
    howToHdr.textContent = i18n.t('howToPlay'); settingsBackBtn.textContent = i18n.t('back'); playAgainBtn.textContent = i18n.t('playAgain');
    fatalH2.textContent = i18n.t('noWebglTitle');

    qualSel.replaceChildren(...QUALITIES.map((q) => { const o = mk('option', undefined, [i18n.t(q)]); o.value = q; o.selected = q === quality; return o; }));
    langSel.replaceChildren(...i18n.languages.map((c) => { const o = mk('option', undefined, [c.toUpperCase()]); o.value = c; o.selected = c === i18n.lang; return o; }));
    const hints = meta.controlsHint?.length
      ? meta.controlsHint
      : meta.controlScheme
        ? [{ action: i18n.t('play'), keys: CONTROL_SCHEME_SUMMARIES[meta.controlScheme] ?? CONTROL_SCHEME_SUMMARIES.custom }]
        : [{ action: i18n.t('move'), keys: 'WASD / Arrows' }, { action: i18n.t('play'), keys: 'Space / Click' }];
    const nodes: HTMLElement[] = [mk('table', 'og-table', hints.map((r) => mk('tr', undefined, [mk('td', undefined, [i18n.t(r.action)]), mk('td', 'og-kbd', [r.keys])])))];
    if (meta.howToPlay?.length) nodes.push(mk('ul', 'og-howto-list', meta.howToPlay.map((tip) => mk('li', undefined, [i18n.t(tip)]))));
    howToWrap.replaceChildren(...nodes);
    if (mode === 'gameover' || mode === 'victory') renderResults();
    if (lastInsp) updateHud(lastInsp);
  };

  const getActiveScope = (): HTMLElement | null =>
    fatalActive ? fatalCard : settingsOpen ? settingsCard :
    (opts.customScreen && mode !== 'playing') ? customScreenRoot :
    mode === 'title' ? titleCard :
    mode === 'paused' ? pauseCard : (mode === 'gameover' || mode === 'victory') ? resultsCard : null;

  function syncVis(focusMenu: boolean): void {
    uiRoot.dataset['ogMode'] = fatalActive ? 'fatal' : settingsOpen ? 'paused' : mode;
    const useCustomScreen = Boolean(opts.customScreen) && !fatalActive && !settingsOpen && mode !== 'playing';
    fatalOverlay.classList.toggle('og-hidden', !fatalActive);
    settingsOverlay.classList.toggle('og-hidden', fatalActive || !settingsOpen);
    customScreenRoot.classList.toggle('og-hidden', !useCustomScreen);
    titleOverlay.classList.toggle('og-hidden', fatalActive || settingsOpen || useCustomScreen || mode !== 'title');
    pauseOverlay.classList.toggle('og-hidden', fatalActive || settingsOpen || useCustomScreen || mode !== 'paused');
    resultsOverlay.classList.toggle('og-hidden', fatalActive || settingsOpen || useCustomScreen || (mode !== 'gameover' && mode !== 'victory'));
    const showHud = !fatalActive && hudVisible && mode === 'playing';
    hudBar.classList.toggle('og-hidden', Boolean(opts.customHud) || !showHud);
    customHudRoot.classList.toggle('og-hidden', !opts.customHud || !showHud);
    if (focusMenu) menuFocus.focusFirst(getActiveScope());
  }

  const menuFocus = createMenuFocus({
    root: shellEl, getActiveScope,
    onMoveFocus: () => audio.sfx('uiHover', { volume: 0.5 }),
    onPrimaryFallback: () => { if (mode === 'title' && !settingsOpen) triggerStart(); else if (!settingsOpen && (mode === 'gameover' || mode === 'victory')) triggerRestart(); },
    onEscape: () => {
      if (fatalActive) return;
      if (settingsOpen) { settingsOpen = false; audio.sfx('uiClick'); syncVis(true); }
      else if (mode === 'playing') { mode = 'paused'; audio.sfx('uiClick'); syncVis(true); opts.onPause?.(); }
      else if (mode === 'paused') { mode = 'playing'; audio.sfx('uiClick'); syncVis(false); opts.onResume?.(); }
    },
    onStartButton: () => {
      if (fatalActive) return;
      if (settingsOpen) { settingsOpen = false; syncVis(true); }
      else if (mode === 'title') triggerStart();
      else if (mode === 'playing') { mode = 'paused'; syncVis(true); opts.onPause?.(); }
      else if (mode === 'paused') { mode = 'playing'; syncVis(false); opts.onResume?.(); }
      else if (mode === 'gameover' || mode === 'victory') triggerRestart();
    },
  });

  const unsubLang = i18n.onChange(() => renderStrings());
  renderStrings(); syncSliders(); syncVis(true);

  return {
    shellEl, customHudRoot, customScreenRoot, getMode: (): GameMode => mode, updateHud,
    triggerStart,
    setMode(nextMode: GameMode, insp?: WorldInspection): void {
      if (insp) updateHud(insp);
      mode = nextMode; settingsOpen = false;
      if (mode === 'gameover' || mode === 'victory') renderResults();
      syncVis(mode !== 'playing');
    },
    setPreset: (p: VisualPresetId): void => {
      applyVisualPreset(uiRoot, p, resolvedThemeOverrides);
      applyVisualPreset(shellEl, p, resolvedThemeOverrides);
      applyColorPaletteMoodTokens(uiRoot, effectiveColorPaletteMood);
      applyColorPaletteMoodTokens(shellEl, effectiveColorPaletteMood);
    },
    setHudVisible(v: boolean): void { hudVisible = v; syncVis(false); },
    openPause(): void { if (mode === 'playing') { audio.sfx('uiClick'); mode = 'paused'; syncVis(true); opts.onPause?.(); } },
    closePause(): void { if (mode === 'paused') { audio.sfx('uiClick'); mode = 'playing'; settingsOpen = false; syncVis(false); opts.onResume?.(); } },
    openSettingsModal(): void { audio.unlock(); audio.sfx('uiClick'); syncSliders(); settingsOpen = true; syncVis(true); },
    triggerRestart,
    getQuality: (): QualityTier => quality,
    getReducedMotion: (): boolean => reducedMotion,
    showFatalError(msg?: string): void { fatalActive = true; fatalMsg.textContent = msg ?? i18n.t('noWebgl'); syncVis(false); },
    dispose(): void {
      unsubLang();
      rmMedia?.removeEventListener?.('change', onRmMediaChange);
      menuFocus.dispose();
      opts.canvas?.removeEventListener('click', onCanvasClick);
      shellEl.remove();
    },
  };
}
