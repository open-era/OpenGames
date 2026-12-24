/**
 * OpenGames Master TypeScript Contracts.
 * Shared across @engine, @engine/2d, @engine/3d, headless Node simulation (tools/sim.mjs),
 * and browser runtime. Pure TypeScript types — zero DOM or browser globals executed at import.
 */

import type { ArtStyleId } from './art-recipes.ts';
import type { CameraStyleId, GenreId, PlayStyleId } from './genre-catalog.ts';
import type { AudioStyleId, DifficultyCurveId, HudStyleId, LoopStyleId, PhysicsModelId, PlayerModeId, SettingId, ToneId, WorldGenId } from './matrix-axes.ts';
import type {
  AccessibilityPresetId, AiBehaviorId, AnimationStyleId, CameraJuiceId, ColorPaletteMoodId, CombatStyleId,
  ControlSchemeId, EconomyModelId, FailStateStyleId, LightingMoodId, MetaProgressionId, MusicTimbreId,
  NarrativeDeliveryId, PacingId, PhysicsFeelId, ProceduralAudioFoleyId, ProgressionCurveId, ScoringStructureId,
  SessionLengthId, SoundMixId, UiDensityId, VfxDensityId, WorldScaleId,
} from './matrix-types.ts';

export * from './matrix-types.ts';

export type GameMode = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';

export type VisualPresetId = 'neon-cyber' | 'sunny-stylized' | 'retro-crt' | 'tactical-clean' | 'orbital-hdr' | 'custom';

export type MusicMoodId = 'arcade-drive' | 'synthwave-pulse' | 'cozy-chiptune' | 'tactical-ambient' | 'custom' | 'none';

export type GenreProfile = 'avatar-action' | 'platformer' | 'pointer-puzzle' | 'tactical-strategy' | 'physics-builder' | 'narrative-rpg' | 'custom';

export type GameRenderMode = '2d' | '3d' | 'canvas2d' | 'custom';

export type TitleLayout = 'center-card' | 'top-crest' | 'bottom-bar';

export interface ShellThemeOverrides {
  readonly accent?: string;
  readonly accent2?: string;
  readonly accentInk?: string;
  readonly fg?: string;
  readonly muted?: string;
  readonly surface?: string;
  readonly surfaceStrong?: string;
  readonly btnBg?: string;
  readonly border?: string;
  readonly backdrop?: string;
  readonly glow?: string;
  readonly radius?: string;
  readonly radiusSm?: string;
  readonly font?: string;
  readonly grainAmount?: number;
  readonly ditherSteps?: 0 | 2 | 4 | 32;
}

export type SfxPresetId =
  | 'jump' | 'land' | 'shoot' | 'laser' | 'hit' | 'explosion' | 'coin' | 'powerup'
  | 'dash' | 'alarm' | 'victory' | 'gameover' | 'uiClick' | 'uiHover' | 'cardFlip'
  | 'woodTap' | 'diceRoll' | 'footstep' | 'splash' | 'swordClash' | 'chime' | 'pageTurn';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export type CraftBar = 'prototype' | 'polished' | 'flagship';
export type TargetScope = 'demo' | 'alpha' | 'beta' | 'pre-release' | 'production';
export type ActiveDevice = 'keyboard' | 'mouse' | 'gamepad' | 'touch';

export type EntityTag = 'player' | 'enemy' | 'pickup' | 'goal' | 'hazard' | 'solid' | 'projectile' | 'prop';

export interface ActionBinding {
  readonly keys?: readonly string[];
  readonly mouseButtons?: readonly number[];
  readonly gamepadButtons?: readonly number[];
  readonly gamepadAxis?: { readonly index: number; readonly dir: -1 | 1; readonly threshold?: number };
  readonly touchButton?: { readonly label: string; readonly slot?: number };
  readonly moveAxis?: 'left' | 'right' | 'up' | 'down';
}

export interface InputSnapshot<TAction extends string = string> {
  held(action: TAction): boolean;
  pressed(action: TAction, bufferTicks?: number): boolean;
  released(action: TAction): boolean;
  axis(negative: TAction, positive: TAction): number;
  readonly moveX: number;
  readonly moveY: number;
  readonly pointerX: number;
  readonly pointerY: number;
  readonly pointerNormX: number;
  readonly pointerNormY: number;
  readonly pointerDeltaX: number;
  readonly pointerDeltaY: number;
  readonly dragStartX: number;
  readonly dragStartY: number;
  readonly pointerDown: boolean;
  readonly pointerPressed: boolean;
  readonly pointerReleased: boolean;
  readonly secondaryDown: boolean;
  readonly secondaryPressed: boolean;
  readonly secondaryReleased: boolean;
  readonly wheelDelta: number;
  readonly pointerLocked: boolean;
  readonly activeDevice: ActiveDevice;
}

export interface MutableBotInput<TAction extends string = string> {
  hold(action: TAction): void;
  tap(action: TAction): void;
  setMove(x: number, y: number): void;
  setPointer(normX: number, normY: number, down?: boolean): void;
  setSecondaryPointer?(down: boolean): void;
  setWheel?(delta: number): void;
}

export interface RngInterface {
  readonly seed: number;
  next(): number;
  range(min: number, max: number): number;
  int(minIncl: number, maxIncl: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  weighted<T>(items: readonly { readonly item: T; readonly weight: number }[]): T;
  shuffle<T>(items: T[]): T[];
  angle(): number;
  sign(): -1 | 1;
  noise2D(x: number, y: number): number;
}

export interface SimInitContext {
  readonly seed: number;
  readonly rng: RngInterface;
  readonly godMode: boolean;
  readonly scene: string | null;
  readonly params: Readonly<Record<string, string>>;
}

export interface SimTickContext<TEvent = unknown> {
  readonly tick: number;
  readonly dt: number;
  readonly time: number;
  readonly seed: number;
  readonly rng: RngInterface;
  readonly godMode: boolean;
  emit(event: TEvent): void;
}

export interface InspectedEntity {
  readonly id: string;
  readonly tag: EntityTag;
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  readonly vx?: number;
  readonly vy?: number;
  readonly vz?: number;
  readonly w?: number;
  readonly h?: number;
  readonly radius?: number;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly active?: boolean;
}

export interface WorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly plane?: 'xy' | 'xz';
}

export interface WorldInspection {
  readonly score: number;
  readonly wave?: number;
  readonly level?: string | number;
  readonly objective?: string;
  readonly outcome?: 'playing' | 'gameover' | 'victory';
  readonly bounds: WorldBounds;
  readonly hud?: Readonly<Record<string, string | number>>;
  readonly entities: readonly InspectedEntity[];
  readonly extra?: Readonly<Record<string, unknown>>;
}

export interface SfxOptions {
  readonly pitch?: number;
  readonly volume?: number;
  readonly pan?: number;
  readonly rateLimitMs?: number;
}

export interface MusicState {
  readonly mood?: MusicMoodId;
  readonly bpm?: number;
  readonly bpmScale?: number;
  readonly intensity?: number;
  readonly active?: boolean;
  /** Optional harmonic scale in Hz (e.g. from `AudioStyleRecipe.scaleHz`) to retune procedural music. */
  readonly scaleHz?: readonly number[];
  /** Optional timbre voicing shaping waveforms, decay, and percussion feel. */
  readonly timbre?: MusicTimbreId;
}

export interface VolumeSettings {
  readonly master: number;
  readonly music: number;
  readonly sfx: number;
  readonly muted: boolean;
}

export interface ToneOptions {
  readonly wave?: OscillatorType;
  readonly duration?: number;
  readonly attack?: number;
  readonly release?: number;
  readonly volume?: number;
  readonly pan?: number;
  readonly detune?: number;
  readonly bus?: 'sfx' | 'music';
}

export interface AudioDirectorInterface {
  sfx(preset: SfxPresetId, opts?: SfxOptions): void;
  setMusic(state: MusicState): void;
  stopMusic(): void;
  setVolumes(volumes: Partial<VolumeSettings>): void;
  getVolumes(): VolumeSettings;
  unlock(): void;
  suspend?(): void;
  resume?(): void;
  loadSfxBuffer?(id: string, data: ArrayBuffer | Uint8Array): Promise<void>;
  playBuffer?(id: string, opts?: SfxOptions): void;
  playTone?(freqHz: number, opts?: ToneOptions): void;
  playChord?(freqsHz: readonly number[], opts?: ToneOptions): void;
  startLoop?(id: string, presetOrBufferId: string, opts?: SfxOptions): void;
  stopLoop?(id: string, fadeSec?: number): void;
}

export interface EntityJuiceModifier {
  readonly scaleX: number;
  readonly scaleY: number;
  readonly flashColor: number;
  readonly flashMix: number;
}

export interface JuiceInterface {
  hitstop(durationMs: number): void;
  shake(trauma: number): void;
  flash(entityId: string, colorHex?: number, durationMs?: number): void;
  squash(entityId: string, scaleX: number, scaleY: number, durationMs?: number): void;
  screenFlash(colorHex: number, alpha?: number, durationMs?: number): void;
  getEntityModifier(entityId: string): EntityJuiceModifier;
  getShakeOffset(): { readonly x: number; readonly y: number; readonly angle: number };
  getTrauma?(): number;
  getScreenFlash(): { readonly colorHex: number; readonly alpha: number };
  stepVisuals(realDtSec: number): void;
  consumeHitstop(simDtSec: number): boolean;
  setReducedMotion?(reduced: boolean): void;
  reset(): void;
}

export interface RenderFrameContext {
  /** Present on frames from startGame. A new run can start at exactly the previous timestamp. */
  readonly runId?: number;
  readonly seed?: number;
  readonly audio?: AudioDirectorInterface;
  readonly canvas: HTMLCanvasElement;
  readonly overlayCanvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly alpha: number;
  readonly time: number;
  readonly realTime: number;
  readonly mode: GameMode;
  readonly preset: VisualPresetId;
  readonly quality: QualityTier;
  readonly reducedMotion: boolean;
  readonly hudVisible: boolean;
  readonly juice: JuiceInterface;
  readonly lang: string;
  t(key: string, vars?: Readonly<Record<string, string | number>>): string;
}

export interface GameMeta {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly genre?: string;
  readonly genreId?: GenreId;
  readonly genreProfile?: GenreProfile;
  readonly playStyle?: PlayStyleId;
  readonly cameraStyle?: CameraStyleId;
  readonly setting?: SettingId;
  readonly loopStyle?: LoopStyleId;
  readonly audioStyle?: AudioStyleId;
  readonly physicsModel?: PhysicsModelId;
  readonly playerMode?: PlayerModeId;
  readonly difficultyCurve?: DifficultyCurveId;
  readonly worldGen?: WorldGenId;
  readonly hudStyle?: HudStyleId;
  readonly tone?: ToneId;
  readonly lightingMood?: LightingMoodId;
  readonly metaProgression?: MetaProgressionId;
  readonly pacing?: PacingId;
  readonly controlScheme?: ControlSchemeId;
  readonly colorPaletteMood?: ColorPaletteMoodId;
  readonly failStateStyle?: FailStateStyleId;
  readonly combatStyle?: CombatStyleId;
  readonly aiBehavior?: AiBehaviorId;
  readonly vfxDensity?: VfxDensityId;
  readonly sessionLength?: SessionLengthId;
  readonly economyModel?: EconomyModelId;
  readonly narrativeDelivery?: NarrativeDeliveryId;
  readonly physicsFeel?: PhysicsFeelId;
  readonly cameraJuice?: CameraJuiceId;
  readonly progressionCurve?: ProgressionCurveId;
  readonly worldScale?: WorldScaleId;
  readonly soundMix?: SoundMixId;
  readonly uiDensity?: UiDensityId;
  readonly accessibilityPreset?: AccessibilityPresetId;
  readonly proceduralAudioFoley?: ProceduralAudioFoleyId;
  readonly animationStyle?: AnimationStyleId;
  readonly scoringStructure?: ScoringStructureId;
  readonly description?: string;
  readonly mode: GameRenderMode;
  readonly preset?: VisualPresetId;
  readonly artStyle?: ArtStyleId;
  readonly themeOverrides?: ShellThemeOverrides;
  readonly musicMood?: MusicMoodId;
  readonly quality?: CraftBar;
  readonly target?: TargetScope;
  readonly tickRate?: 60 | 120;
  readonly trackPlayerStuck?: boolean;
  readonly viewport?: {
    readonly width: number;
    readonly height: number;
    readonly orientation?: 'landscape' | 'portrait' | 'any';
  };
  readonly howToPlay?: readonly string[];
  readonly controlsHint?: readonly { readonly action: string; readonly keys: string }[];
  readonly languages?: readonly string[];
  readonly strings?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly touchLayout?: 'stick-buttons' | 'dual-stick' | 'tap-only' | 'none';
  readonly pointerLock?: boolean;
  readonly titleLayout?: TitleLayout;
}

export interface GameLifecycleHooks {
  readonly onGameplayStart?: () => void;
  readonly onGameplayStop?: () => void;
  readonly onBreak?: () => Promise<void> | void;
}

export interface GalleryEntrySpec {
  readonly id: string;
  readonly label: string;
  readonly category?: 'hero' | 'enemy' | 'boss' | 'prop' | 'terrain' | 'vfx';
  readonly scene?: string;
}

export interface HudMountContext {
  readonly hudRoot: HTMLElement;
  readonly lang: string;
  t(key: string, vars?: Readonly<Record<string, string | number>>): string;
  openPause(): void;
  openSettings(): void;
  restart(): void;
}

export interface BespokeHudHandle<TWorld = unknown> {
  update(world: TWorld, inspection: WorldInspection, mode: GameMode): void;
  dispose?(): void;
}

export interface ScreenMountContext {
  readonly screenRoot: HTMLElement;
  readonly lang: string;
  readonly languages: readonly string[];
  t(key: string, vars?: Readonly<Record<string, string | number>>): string;
  setLang(lang: string): void;
  start(): void;
  resume(): void;
  restart(): void;
  openSettings(): void;
}

export interface CustomScreenHandle<TWorld = unknown> {
  update(world: TWorld, inspection: WorldInspection, mode: GameMode): void;
  dispose?(): void;
}

export interface VisualMetrics {
  readonly backend: '2d' | '3d' | 'custom';
  readonly heroScreenWidthPx: number;
  readonly heroScreenHeightPx: number;
  readonly heroScreenSizePx: number;
  readonly focalSubjectSizePx?: number;
  readonly boundTextures: number;
  readonly litMaterialsOrSubparts: number;
  readonly rawPrimitiveActors: number;
  readonly depthLayers: number;
  readonly trianglesOrInstances: number;
  readonly bloomThreshold: number;
  readonly bloomStrength: number;
  readonly debugGridActive: boolean;
  readonly bespokeHudMounted: boolean;
}

export interface GameCartridge<TWorld = unknown, TAction extends string = string, TEvent = unknown, TRenderer = unknown> {
  readonly meta: GameMeta;
  readonly actions: Readonly<Record<TAction, ActionBinding>>;
  readonly gallery?: readonly GalleryEntrySpec[];
  createWorld(ctx: SimInitContext): TWorld;
  stepWorld(world: TWorld, input: InputSnapshot<TAction>, ctx: SimTickContext<TEvent>): void;
  botInput?(
    world: TWorld,
    out: MutableBotInput<TAction>,
    ctx: { readonly rng: RngInterface; readonly tick: number; readonly time: number; readonly skill: number }
  ): void;
  inspect(world: TWorld): WorldInspection;
  setupRenderer?(canvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement, meta: GameMeta): TRenderer | null;
  render?(world: TWorld, frame: RenderFrameContext, renderer: TRenderer, events: readonly TEvent[]): void;
  disposeRenderer?(renderer: TRenderer): void;
  mountHud?(ctx: HudMountContext): BespokeHudHandle<TWorld>;
  mountScreen?(ctx: ScreenMountContext): CustomScreenHandle<TWorld>;
  visualMetrics?(world: TWorld, renderer: TRenderer): Partial<VisualMetrics>;
  onAudio?(events: readonly TEvent[], audio: AudioDirectorInterface, world: TWorld): void;
  readonly lifecycle?: GameLifecycleHooks;
}

export interface TextEntitySummary extends InspectedEntity {
  readonly inFrustum: boolean;
  readonly distToPlayer: number | null;
}

export interface TextRenderSnapshot {
  readonly gameId: string;
  readonly mode: GameMode;
  readonly tick: number;
  readonly time: number;
  readonly seed: number;
  readonly lang: string;
  readonly score: number;
  readonly wave?: number;
  readonly level?: string | number;
  readonly objective?: string;
  readonly hud: Readonly<Record<string, string | number>>;
  readonly bounds: WorldBounds;
  readonly entities: readonly TextEntitySummary[];
  readonly asciiMinimap: readonly string[];
  readonly recentEvents: readonly string[];
  readonly warnings: readonly string[];
}

export interface WindowGameHook {
  ready: boolean;
  step(seconds: number): Record<string, unknown>;
  info(): Record<string, unknown>;
  renderToText(): TextRenderSnapshot;
  visualMetrics(): VisualMetrics;
  getFeelStats?(): {
    readonly trauma: number;
    readonly hitstopTicks: number;
    readonly totalTicks: number;
    readonly simFrozenPct: number;
  };
  dispatchAction(action: string, durationMs?: number): void;
  restart(seed?: number): void;
  setBot(enabled: boolean): void;
  setGod(enabled: boolean): void;
  setPaused(paused: boolean): void;
  setScene(scene: string): void;
  world(): unknown;
}
