/**
 * OpenGames Browser Runtime & Cartridge Entrypoint (`defineGame` + `startGame`).
 * - `defineGame(cartridge)` is 100% pure & Node-safe for `tools/sim.mjs` and unit tests.
 * - `startGame(cartridge)` boots the full browser loop, 4-device input, WebAudio, UI shell,
 *   URL query sandbox (?dev=1&auto=1&bot=1&manual=1&seed=...), and window.__GAME__ hooks.
 */

import { createAudioDirector } from '../audio/audio-director.ts';
import { createBotInputAdapter, createInputManager } from '../input/input-manager.ts';
import { createI18n } from '../ui/i18n.ts';
import { createGameShell } from '../ui/shell.ts';
import { validateCartridge } from './diagnostics.ts';
import { buildTextSnapshot, mountWindowHarness, PlayerStuckTracker } from './harness-bridge.ts';
import { createJuice } from './juice.ts';
import { EventQueue } from './pool.ts';
import { createRng } from './rng.ts';
import {
  getRuntimeAccessibilityPreset,
  getRuntimeAudioStyle,
  getRuntimeCameraJuice,
  getRuntimeControlScheme,
  getRuntimePacing,
  getRuntimeProceduralAudioFoley,
  getRuntimeSoundMix,
  getRuntimeToneScale,
  type PacingId,
} from './runtime-recipes.ts';
import type {
  BespokeHudHandle,
  CustomScreenHandle,
  GameCartridge,
  GameMode,
  InputSnapshot,
  JuiceInterface,
  QualityTier,
  RenderFrameContext,
  VisualMetrics,
  VisualPresetId,
  WindowGameHook,
} from './types.ts';

const MAX_ACCUM_STEPS = 5;

const PACING_BPM_SCALES: Readonly<Record<PacingId, number>> = {
  'zen-meditative': 0.80,
  'contemplative-turn': 0.85,
  'steady-adventure': 1.0,
  'tactical-deliberate': 0.92,
  'brisk-arcade': 1.08,
  'frantic-bullethell': 1.18,
  'micro-burst-5sec': 1.22,
  'slow-burn-tension': 0.88,
  'rhythm-locked': 1.0,
  'escalating-crescendo': 1.06,
  'turn-timed-blitz': 1.1,
  custom: 1.0,
};

export function defineGame<TWorld, TAction extends string = string, TEvent = unknown, TRenderer = unknown>(
  cartridge: GameCartridge<TWorld, TAction, TEvent, TRenderer>,
): GameCartridge<TWorld, TAction, TEvent, TRenderer> {
  validateCartridge(cartridge);
  return cartridge;
}

interface ParsedUrlFlags {
  readonly dev: boolean;
  readonly auto: boolean;
  readonly bot: boolean;
  readonly god: boolean;
  readonly manual: boolean;
  readonly mute: boolean;
  readonly hud: boolean;
  readonly ads: boolean;
  readonly seed: number;
  readonly ffSec: number;
  readonly skill: number;
  readonly scene: string | null;
  readonly quality: QualityTier | null;
  readonly preset: VisualPresetId | null;
  readonly params: Readonly<Record<string, string>>;
}

function parseUrlFlags(search: string): ParsedUrlFlags {
  const sp = new URLSearchParams(search);
  const params: Record<string, string> = {};
  sp.forEach((v, k) => { params[k] = v; });
  const seedRaw = Number(sp.get('seed'));
  const ffRaw = Number(sp.get('ff'));
  const skillRaw = Number(sp.get('skill'));
  const skill = Number.isFinite(skillRaw) && sp.has('skill') ? Math.max(0, Math.min(1, skillRaw)) : 0.85;
  const q = sp.get('quality');
  const quality: QualityTier | null =
    q === 'low' || q === 'medium' || q === 'high' || q === 'ultra' ? q : null;
  const p = sp.get('preset');
  const preset: VisualPresetId | null =
    p === 'neon-cyber' || p === 'sunny-stylized' || p === 'retro-crt' || p === 'tactical-clean' || p === 'orbital-hdr' || p === 'custom'
      ? p
      : null;
  return {
    dev: sp.get('dev') === '1',
    auto: sp.get('auto') === '1',
    bot: sp.get('bot') === '1',
    god: sp.get('god') === '1' || sp.get('god') === '2',
    manual: sp.get('manual') === '1',
    mute: sp.get('mute') === '1',
    hud: sp.get('hud') !== '0',
    ads: sp.get('ads') !== '0',
    seed: Number.isFinite(seedRaw) && sp.has('seed') ? (seedRaw >>> 0) : 1,
    ffSec: Number.isFinite(ffRaw) && ffRaw > 0 ? Math.min(ffRaw, 600) : 0,
    skill,
    scene: sp.get('scene'),
    quality,
    preset,
    params,
  };
}

function ensureDomLayers(): { canvas: HTMLCanvasElement; overlay: HTMLCanvasElement; uiRoot: HTMLElement } {
  let canvas = document.getElementById('game') as HTMLCanvasElement | null;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'game';
    document.body.appendChild(canvas);
  }
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;z-index:1';

  let overlay = document.getElementById('overlay') as HTMLCanvasElement | null;
  if (!overlay) {
    overlay = document.createElement('canvas');
    overlay.id = 'overlay';
    document.body.appendChild(overlay);
  }
  overlay.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:2';

  let uiRoot = document.getElementById('ui') as HTMLElement | null;
  if (!uiRoot) {
    uiRoot = document.createElement('div');
    uiRoot.id = 'ui';
    document.body.appendChild(uiRoot);
  }
  uiRoot.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3';
  document.documentElement.style.cssText = 'margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#05070d';
  document.body.style.cssText = 'margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#05070d;user-select:none';
  return { canvas, overlay, uiRoot };
}

export interface RunningGameHandle {
  dispose(): void;
}

export function startGame<TWorld, TAction extends string = string, TEvent = unknown, TRenderer = unknown>(
  cartridge: GameCartridge<TWorld, TAction, TEvent, TRenderer>,
): RunningGameHandle {
  validateCartridge(cartridge);
  const flags = parseUrlFlags(window.location.search);
  const tickRate = cartridge.meta.tickRate ?? 60;
  const fixedDt = 1 / tickRate;
  const activePreset: VisualPresetId = flags.preset ?? cartridge.meta.preset ?? 'neon-cyber';

  const pacingRecipe = cartridge.meta.pacing ? getRuntimePacing(cartridge.meta.pacing) : null;
  const controlRecipe = cartridge.meta.controlScheme ? getRuntimeControlScheme(cartridge.meta.controlScheme) : null;
  const soundMixRecipe = cartridge.meta.soundMix ? getRuntimeSoundMix(cartridge.meta.soundMix) : null;
  const pacingBpmScale = cartridge.meta.pacing ? PACING_BPM_SCALES[cartridge.meta.pacing] : undefined;

  const { canvas, overlay, uiRoot } = ensureDomLayers();
  const i18n = createI18n(cartridge.meta, window.location.search);
  const audio = createAudioDirector({ muted: flags.mute });
  if (soundMixRecipe) {
    audio.setVolumes({
      sfx: soundMixRecipe.sfxVolume,
      music: soundMixRecipe.musicEnabled ? soundMixRecipe.musicVolume : 0,
    });
  }
  if (cartridge.meta.proceduralAudioFoley) {
    audio.setFoleyProfile(getRuntimeProceduralAudioFoley(cartridge.meta.proceduralAudioFoley));
  }
  const input = createInputManager({
    target: canvas,
    uiRoot,
    actions: cartridge.actions,
    touchLayout: cartridge.meta.touchLayout ?? controlRecipe?.touchLayout,
    pointerLock: cartridge.meta.pointerLock,
  });
  const botAdapter = createBotInputAdapter(cartridge.actions);
  const onContextMenu = (e: Event): void => { e.preventDefault(); };
  canvas.addEventListener('contextmenu', onContextMenu);

  let seed = flags.seed;
  let botEnabled = flags.bot;
  let godEnabled = flags.god;
  let activeScene = flags.scene;
  let mode: GameMode = flags.auto ? 'playing' : 'title';
  let tick = 0;
  let simTime = 0;
  let realTime = 0;
  let accum = 0;
  let rafId = 0;
  let lastRafMs = 0;
  let hitstopTicks = 0;
  let feelTotalTicks = 0;

  let simRng = createRng(seed);
  let botRng = createRng((seed ^ 0x9e3779b9) >>> 0);
  const trackStuck =
    cartridge.meta.trackPlayerStuck ??
    (cartridge.meta.genreProfile === undefined ||
      cartridge.meta.genreProfile === 'avatar-action' ||
      cartridge.meta.genreProfile === 'platformer');
  const events = new EventQueue<TEvent>();
  const recentEventRaw: TEvent[] = [];
  const stuckTracker = new PlayerStuckTracker();
  const cameraJuiceRecipe = cartridge.meta.cameraJuice ? getRuntimeCameraJuice(cartridge.meta.cameraJuice) : null;
  const a11yRecipe = cartridge.meta.accessibilityPreset
    ? getRuntimeAccessibilityPreset(cartridge.meta.accessibilityPreset)
    : null;
  const vfxReducedMotion = cartridge.meta.vfxDensity === 'reduced-accessibility';
  const cameraReducedMotion = Boolean(cameraJuiceRecipe?.reducedMotionDefault);
  const a11yReducedMotion = Boolean(a11yRecipe?.reducedMotion || a11yRecipe?.zeroFlashing);
  const forceReducedMotion = vfxReducedMotion || cameraReducedMotion || a11yReducedMotion;
  const initialReducedMotion =
    forceReducedMotion ||
    (typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  const toneScale = cartridge.meta.tone ? getRuntimeToneScale(cartridge.meta.tone) : null;
  let combinedJuiceScale: number | null = null;
  if (toneScale !== null || cameraJuiceRecipe !== null) {
    if (cameraJuiceRecipe?.shakeScale === 0) {
      combinedJuiceScale = 0;
    } else {
      const raw = (cameraJuiceRecipe?.shakeScale ?? 1) * (0.5 + 0.5 * (toneScale ?? 1));
      combinedJuiceScale = Math.max(0.25, Math.min(1.25, raw));
    }
  }
  const baseJuice = createJuice({
    seed,
    reducedMotion: initialReducedMotion,
    ...(combinedJuiceScale !== null ? { scale: combinedJuiceScale } : {}),
    ...(pacingRecipe !== null ? { hitstopScale: pacingRecipe.hitstopScale } : {}),
  });
  const juice: JuiceInterface = a11yRecipe?.zeroFlashing
    ? {
        ...baseJuice,
        screenFlash: () => {},
        flash: () => {},
      }
    : baseJuice;

  let runId = 0;
  const createFreshWorld = (): TWorld => {
    runId += 1;
    tick = 0;
    simTime = 0;
    accum = 0;
    hitstopTicks = 0;
    feelTotalTicks = 0;
    events.clear();
    recentEventRaw.length = 0;
    stuckTracker.reset();
    juice.reset();
    input.reset();
    botAdapter.reset();
    simRng = createRng(seed);
    botRng = createRng((seed ^ 0x9e3779b9) >>> 0);
    return cartridge.createWorld({ seed, rng: simRng, godMode: godEnabled, scene: activeScene, params: flags.params });
  };

  let world = createFreshWorld();

  const audioRecipe = cartridge.meta.audioStyle ? getRuntimeAudioStyle(cartridge.meta.audioStyle) : null;
  const musicEnabledByMix = soundMixRecipe ? soundMixRecipe.musicEnabled : true;
  const baseMusicMood = musicEnabledByMix
    ? (cartridge.meta.musicMood ?? audioRecipe?.musicMood ?? 'arcade-drive')
    : 'none';
  const baseMusicBpm = audioRecipe && audioRecipe.bpm > 0 ? audioRecipe.bpm : undefined;
  const baseScaleHz = audioRecipe && audioRecipe.scaleHz.length >= 2 ? audioRecipe.scaleHz : undefined;
  const baseTimbre = audioRecipe?.timbre;
  const setMusicIntensity = (intensity: number): void => {
    if (!musicEnabledByMix) {
      audio.stopMusic();
      return;
    }
    audio.setMusic({
      mood: baseMusicMood,
      ...(baseMusicBpm ? { bpm: baseMusicBpm } : {}),
      ...(pacingBpmScale !== undefined ? { bpmScale: pacingBpmScale } : {}),
      ...(baseScaleHz ? { scaleHz: baseScaleHz } : {}),
      ...(baseTimbre ? { timbre: baseTimbre } : {}),
      intensity,
      active: true,
    });
  };

  const shell = createGameShell({
    uiRoot,
    canvas,
    meta: cartridge.meta,
    i18n,
    audio,
    initialMode: mode,
    preset: activePreset,
    quality: flags.quality ?? 'high',
    ...(forceReducedMotion ? { reducedMotion: true } : {}),
    hudVisible: flags.hud,
    customHud: Boolean(cartridge.mountHud),
    customScreen: Boolean(cartridge.mountScreen),
    onStart: () => {
      mode = 'playing';
      setMusicIntensity(0.55);
      cartridge.lifecycle?.onGameplayStart?.();
    },
    onPause: () => {
      mode = 'paused';
      setMusicIntensity(0.2);
      cartridge.lifecycle?.onGameplayStop?.();
    },
    onResume: () => {
      mode = 'playing';
      setMusicIntensity(0.55);
      cartridge.lifecycle?.onGameplayStart?.();
    },
    onRestart: () => {
      world = createFreshWorld();
      mode = 'playing';
      shell.setMode('playing', cartridge.inspect(world));
      setMusicIntensity(0.55);
      cartridge.lifecycle?.onGameplayStart?.();
    },
    onReducedMotionChange: (rm) => { juice.setReducedMotion?.(rm); },
  });
  juice.setReducedMotion?.(shell.getReducedMotion());

  setMusicIntensity(mode === 'playing' ? 0.55 : 0.25);

  const rendererState = cartridge.setupRenderer ? cartridge.setupRenderer(canvas, overlay, cartridge.meta) : (null as TRenderer);
  document.getElementById('boot')?.remove();
  if (cartridge.setupRenderer && rendererState === null) {
    shell.showFatalError(i18n.t('noWebgl'));
  }

  let bespokeHud: BespokeHudHandle<TWorld> | null = null;
  if (cartridge.mountHud) {
    bespokeHud = cartridge.mountHud({
      hudRoot: shell.customHudRoot,
      get lang() { return i18n.getLang(); },
      t: (k, vars) => i18n.t(k, vars),
      openPause: () => shell.openPause(),
      openSettings: () => shell.openSettingsModal(),
      restart: () => shell.triggerRestart(),
    });
  }

  let customScreen: CustomScreenHandle<TWorld> | null = null;
  if (cartridge.mountScreen) {
    customScreen = cartridge.mountScreen({
      screenRoot: shell.customScreenRoot,
      get lang() { return i18n.getLang(); },
      languages: i18n.languages,
      t: (k, vars) => i18n.t(k, vars),
      setLang: (code) => i18n.setLang(code),
      start: () => shell.triggerStart(),
      resume: () => shell.closePause(),
      restart: () => shell.triggerRestart(),
      openSettings: () => shell.openSettingsModal(),
    });
  }

  const advanceOneTick = (): void => {
    feelTotalTicks += 1;
    if (juice.consumeHitstop(fixedDt)) {
      hitstopTicks += 1;
      return;
    }
    let snap: InputSnapshot<TAction>;
    if (botEnabled && cartridge.botInput) {
      botAdapter.beginTick();
      cartridge.botInput(world, botAdapter.mutable, { rng: botRng, tick, time: simTime, skill: flags.skill });
      snap = botAdapter.commitTick(canvas.clientWidth || 1280, canvas.clientHeight || 720);
    } else {
      snap = input.poll();
    }
    cartridge.stepWorld(world, snap, {
      tick,
      dt: fixedDt,
      time: simTime,
      seed,
      rng: simRng,
      godMode: godEnabled,
      emit: (ev) => {
        events.emit(ev);
        if (recentEventRaw.length >= 16) recentEventRaw.shift();
        recentEventRaw.push(ev);
      },
    });
    tick += 1;
    simTime = tick * fixedDt;
    const insp = cartridge.inspect(world);
    if (trackStuck) stuckTracker.observe(insp.entities, mode === 'playing');
    if (insp.outcome === 'gameover' || insp.outcome === 'victory') {
      mode = insp.outcome;
      audio.sfx(insp.outcome === 'victory' ? 'victory' : 'gameover');
      shell.setMode(mode, insp);
      cartridge.lifecycle?.onGameplayStop?.();
    }
  };

  const drawFrame = (alpha: number, visualDt: number): void => {
    juice.stepVisuals(visualDt);
    const drained = events.drain();
    if (drained.length > 0 && cartridge.onAudio) {
      cartridge.onAudio(drained, audio, world);
    }
    const insp = cartridge.inspect(world);
    shell.updateHud(insp);
    bespokeHud?.update(world, insp, mode);
    customScreen?.update(world, insp, mode);
    if (cartridge.render && (rendererState !== null || !cartridge.setupRenderer)) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
      const h = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
      const frame: RenderFrameContext = {
        runId,
        seed,
        audio,
        canvas,
        overlayCanvas: overlay,
        width: w,
        height: h,
        dpr,
        alpha,
        time: simTime,
        realTime,
        mode,
        preset: activePreset,
        quality: shell.getQuality(),
        reducedMotion: a11yRecipe?.zeroFlashing === true || shell.getReducedMotion(),
        hudVisible: flags.hud,
        juice,
        lang: i18n.getLang(),
        t: (k, vars) => i18n.t(k, vars),
      };
      cartridge.render(world, frame, rendererState as TRenderer, drained);
    }
  };

  if (flags.ffSec > 0) {
    mode = 'playing';
    shell.setMode('playing');
    const ffTicks = Math.round(flags.ffSec * tickRate);
    for (let i = 0; i < ffTicks; i++) {
      if (ffTicks - i === 12) events.clear();
      advanceOneTick();
    }
  }
  drawFrame(1, 0);

  const onKeyPause = (e: KeyboardEvent): void => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.code === 'KeyP') {
      if (mode === 'playing') shell.openPause();
      else if (mode === 'paused') shell.closePause();
    }
  };
  const onVisChange = (): void => {
    if (document.hidden) {
      if (!flags.dev) audio.suspend?.();
      if (!flags.dev && mode === 'playing') {
        shell.openPause();
      }
    } else if (!flags.dev) {
      audio.resume?.();
    }
  };
  window.addEventListener('keydown', onKeyPause);
  document.addEventListener('visibilitychange', onVisChange);

  const hook: WindowGameHook = {
    ready: true,
    step(seconds: number) {
      const totalTicks = Math.max(0, Math.round(seconds * tickRate));
      if (mode === 'title' && flags.auto) { mode = 'playing'; shell.setMode('playing'); }
      for (let i = 0; i < totalTicks; i++) {
        if (totalTicks > 18 && totalTicks - i === 12) events.clear();
        if (mode === 'playing' || mode === 'paused') advanceOneTick();
        else if ((mode === 'gameover' || mode === 'victory') && botEnabled) {
          world = createFreshWorld();
          mode = 'playing';
          shell.setMode('playing');
        }
      }
      realTime += Math.max(0, seconds);
      drawFrame(1, Math.max(0, seconds));
      return hook.info();
    },
    info() {
      const insp = cartridge.inspect(world);
      return {
        gameId: cartridge.meta.id,
        mode,
        tick,
        time: +simTime.toFixed(4),
        lang: i18n.getLang(),
        score: insp.score,
        wave: insp.wave,
        level: insp.level,
        quality: shell.getQuality(),
      };
    },
    renderToText() {
      const formattedEvents = recentEventRaw.map((ev) => (typeof ev === 'string' ? ev : JSON.stringify(ev)));
      return buildTextSnapshot({
        gameId: cartridge.meta.id,
        mode,
        tick,
        time: simTime,
        seed,
        lang: i18n.getLang(),
        inspection: cartridge.inspect(world),
        recentEvents: formattedEvents,
        stuckTicks: stuckTracker.stuckTicks,
      });
    },
    visualMetrics(): VisualMetrics {
      const hasStageMetrics = rendererState as { getVisualMetrics?: () => Partial<VisualMetrics>; stage?: { getVisualMetrics?: () => Partial<VisualMetrics> } } | null;
      const fromStage = hasStageMetrics?.getVisualMetrics?.() ?? hasStageMetrics?.stage?.getVisualMetrics?.() ?? {};
      const fromCart = rendererState !== null ? (cartridge.visualMetrics?.(world, rendererState) ?? {}) : {};
      const insp = cartridge.inspect(world);
      const player = insp.entities.find((e) => e.tag === 'player' && e.active !== false);
      const vpW = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
      const vpH = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
      const bw = Math.max(1e-3, insp.bounds.maxX - insp.bounds.minX);
      const bh = Math.max(1e-3, insp.bounds.maxY - insp.bounds.minY);
      const fitScale = Math.min(vpW / bw, vpH / bh);
      const estW = player ? ((player.w ?? (player.radius !== undefined ? player.radius * 2 : 0)) * fitScale) : 0;
      const estH = player ? ((player.h ?? (player.radius !== undefined ? player.radius * 2 : 0)) * fitScale) : 0;
      const heroW = fromCart.heroScreenWidthPx ?? fromStage.heroScreenWidthPx ?? estW;
      const heroH = fromCart.heroScreenHeightPx ?? fromStage.heroScreenHeightPx ?? estH;
      const defaultBackend: '2d' | '3d' | 'custom' =
        cartridge.meta.mode === '3d' ? '3d' : cartridge.meta.mode === '2d' ? '2d' : 'custom';
      const focalPx = fromCart.focalSubjectSizePx ?? fromStage.focalSubjectSizePx;
      const heroSize = Math.max(heroW, heroH, fromCart.heroScreenSizePx ?? fromStage.heroScreenSizePx ?? 0);
      return {
        backend: fromCart.backend ?? fromStage.backend ?? defaultBackend,
        heroScreenWidthPx: +heroW.toFixed(1),
        heroScreenHeightPx: +heroH.toFixed(1),
        heroScreenSizePx: +heroSize.toFixed(1),
        ...(focalPx !== undefined ? { focalSubjectSizePx: +focalPx.toFixed(1) } : {}),
        boundTextures: fromCart.boundTextures ?? fromStage.boundTextures ?? 0,
        litMaterialsOrSubparts: fromCart.litMaterialsOrSubparts ?? fromStage.litMaterialsOrSubparts ?? 0,
        rawPrimitiveActors: fromCart.rawPrimitiveActors ?? fromStage.rawPrimitiveActors ?? 0,
        depthLayers: fromCart.depthLayers ?? fromStage.depthLayers ?? 1,
        trianglesOrInstances: fromCart.trianglesOrInstances ?? fromStage.trianglesOrInstances ?? 0,
        bloomThreshold: fromCart.bloomThreshold ?? fromStage.bloomThreshold ?? 0.9,
        bloomStrength: fromCart.bloomStrength ?? fromStage.bloomStrength ?? 0.22,
        debugGridActive: fromCart.debugGridActive ?? fromStage.debugGridActive ?? false,
        bespokeHudMounted: Boolean(bespokeHud),
      };
    },
    getFeelStats() {
      const trauma = +(juice.getTrauma?.() ?? 0).toFixed(4);
      const simFrozenPct = feelTotalTicks > 0 ? +((hitstopTicks / feelTotalTicks) * 100).toFixed(2) : 0;
      return {
        trauma,
        hitstopTicks,
        totalTicks: feelTotalTicks,
        simFrozenPct,
      };
    },
    dispatchAction(action: string, durationMs = 100) {
      if (mode === 'title') { mode = 'playing'; shell.setMode('playing'); }
      input.injectSyntheticAction(action, Math.max(1, Math.round((durationMs / 1000) * tickRate)));
    },
    restart(newSeed?: number) {
      if (newSeed !== undefined) seed = newSeed >>> 0;
      world = createFreshWorld();
      mode = 'playing';
      shell.setMode('playing', cartridge.inspect(world));
      drawFrame(1, 0);
    },
    setBot(enabled: boolean) { botEnabled = Boolean(enabled); },
    setGod(enabled: boolean) { godEnabled = Boolean(enabled); },
    setPaused(paused: boolean) {
      if (paused) {
        if (mode === 'playing') shell.openPause();
        else { mode = 'paused'; shell.setMode('paused', cartridge.inspect(world)); }
      } else {
        if (mode === 'paused') shell.closePause();
        else { mode = 'playing'; shell.setMode('playing', cartridge.inspect(world)); }
      }
    },
    setScene(scene: string) {
      activeScene = scene || null;
      world = createFreshWorld();
      mode = 'playing';
      shell.setMode('playing', cartridge.inspect(world));
      drawFrame(1, 0);
    },
    world: () => world,
  };
  mountWindowHarness(hook);

  const onRaf = (nowMs: number): void => {
    rafId = window.requestAnimationFrame(onRaf);
    const rawDt = lastRafMs > 0 ? Math.min(0.25, Math.max(0, (nowMs - lastRafMs) / 1000)) : fixedDt;
    lastRafMs = nowMs;
    if (flags.manual) return;
    realTime += rawDt;
    if (mode === 'playing') {
      accum += rawDt;
      let steps = 0;
      while (accum >= fixedDt && steps < MAX_ACCUM_STEPS) {
        advanceOneTick();
        accum -= fixedDt;
        steps += 1;
      }
      if (steps === MAX_ACCUM_STEPS) accum = 0;
    }
    drawFrame(mode === 'playing' ? accum / fixedDt : 1, rawDt);
  };
  rafId = window.requestAnimationFrame(onRaf);

  return {
    dispose() {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyPause);
      document.removeEventListener('visibilitychange', onVisChange);
      canvas.removeEventListener('contextmenu', onContextMenu);
      bespokeHud?.dispose?.();
      customScreen?.dispose?.();
      if (rendererState !== null) cartridge.disposeRenderer?.(rendererState);
      input.dispose();
      shell.dispose();
      audio.dispose();
    },
  };
}
