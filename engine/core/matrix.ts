/**
 * Universal 36-Axis Composable Game Matrix (`Genre × ArtStyle × PlayStyle × Camera × ... × AccessibilityPreset × ProceduralAudioFoley × AnimationStyle × ScoringStructure`).
 * Deterministic blueprint composer shared by `@engine/matrix`, `tools/new-game.mjs`, and game cartridges.
 * Pure TypeScript — zero DOM, Canvas, or Three.js dependencies.
 */

import {
  ART_STYLE_IDS, ART_STYLE_RECIPES, isArtStyleId,
  type ArtStyleId, type ArtStyleRecipe,
} from './art-recipes.ts';
import {
  CAMERA_STYLE_IDS, CAMERA_STYLE_RECIPES, GENRE_IDS, GENRE_RECIPES,
  PLAY_STYLE_IDS, PLAY_STYLE_RECIPES, VIEWPORT_ORIENTATIONS,
  isCameraStyleId, isGenreId, isPlayStyleId, isViewportOrientation,
  type CameraStyleId, type CameraStyleRecipe, type GenreId, type GenreRecipe,
  type PlayStyleId, type PlayStyleRecipe, type TouchLayoutKind, type ViewportOrientation,
} from './genre-catalog.ts';
import {
  ACCESSIBILITY_PRESET_IDS, ACCESSIBILITY_PRESET_RECIPES, AI_BEHAVIOR_IDS, AI_BEHAVIOR_RECIPES,
  ANIMATION_STYLE_IDS, ANIMATION_STYLE_RECIPES, AUDIO_STYLE_IDS, AUDIO_STYLE_RECIPES,
  CAMERA_JUICE_IDS, CAMERA_JUICE_RECIPES, COLOR_PALETTE_MOOD_IDS, COLOR_PALETTE_MOOD_RECIPES,
  COMBAT_STYLE_IDS, COMBAT_STYLE_RECIPES, CONTROL_SCHEME_IDS, CONTROL_SCHEME_RECIPES,
  DIFFICULTY_CURVE_IDS, DIFFICULTY_CURVE_RECIPES, ECONOMY_MODEL_IDS, ECONOMY_MODEL_RECIPES,
  FAIL_STATE_STYLE_IDS, FAIL_STATE_STYLE_RECIPES, HUD_STYLE_IDS, HUD_STYLE_RECIPES,
  LIGHTING_MOOD_IDS, LIGHTING_MOOD_RECIPES, LOOP_STYLE_IDS, LOOP_STYLE_RECIPES,
  META_PROGRESSION_IDS, META_PROGRESSION_RECIPES, NARRATIVE_DELIVERY_IDS, NARRATIVE_DELIVERY_RECIPES,
  PACING_IDS, PACING_RECIPES, PHYSICS_FEEL_IDS, PHYSICS_FEEL_RECIPES,
  PHYSICS_MODEL_IDS, PHYSICS_MODEL_RECIPES, PLAYER_MODE_IDS, PLAYER_MODE_RECIPES,
  PROCEDURAL_AUDIO_FOLEY_IDS, PROCEDURAL_AUDIO_FOLEY_RECIPES,
  PROGRESSION_CURVE_IDS, PROGRESSION_CURVE_RECIPES, SCORING_STRUCTURE_IDS, SCORING_STRUCTURE_RECIPES,
  SESSION_LENGTH_IDS, SESSION_LENGTH_RECIPES, SETTING_IDS, SETTING_RECIPES,
  SOUND_MIX_IDS, SOUND_MIX_RECIPES, TONE_IDS, TONE_RECIPES,
  UI_DENSITY_IDS, UI_DENSITY_RECIPES, VFX_DENSITY_IDS, VFX_DENSITY_RECIPES,
  WORLD_GEN_IDS, WORLD_GEN_RECIPES, WORLD_SCALE_IDS, WORLD_SCALE_RECIPES,
  inferAccessibilityPreset, inferAiBehaviorForGenreAndLoop, inferAnimationStyle,
  inferAudioForArtAndSetting, inferCameraJuiceForCameraToneAndVfx,
  inferColorPaletteMoodForArtAndSetting, inferCombatStyleForGenreAndPlay,
  inferControlSchemeForPlay, inferDifficultyForGenreAndLoop, inferEconomyForGenreAndLoop,
  inferFailStateForGenreLoopAndDifficulty, inferHudStyleForArtAndGenre,
  inferLightingMoodForSettingAndArt, inferLoopForGenre,
  inferMetaProgressionForGenreAndLoop, inferNarrativeForGenreAndTone, inferPacingForGenreAndLoop,
  inferPhysicsFeelForPhysicsPlayAndGenre, inferPhysicsForGenreAndPlay, inferPlayerModeForGenre,
  inferProceduralAudioFoley, inferProgressionCurveForGenreAndLoop, inferScoringStructure,
  inferSessionLengthForLoopAndPacing, inferSettingForGenre,
  inferSoundMixForAudioAndPacing, inferToneForSettingAndArt, inferUiDensityForGenreHudAndOrientation,
  inferVfxDensityForArtAndTone, inferWorldGenForGenreAndLoop, inferWorldScaleForGenreAndWorldGen,
  isAccessibilityPresetId, isAiBehaviorId, isAnimationStyleId, isAudioStyleId, isCameraJuiceId,
  isColorPaletteMoodId, isCombatStyleId, isControlSchemeId, isDifficultyCurveId, isEconomyModelId,
  isFailStateStyleId, isHudStyleId, isLightingMoodId, isLoopStyleId, isMetaProgressionId,
  isNarrativeDeliveryId, isPacingId, isPhysicsFeelId, isPhysicsModelId, isPlayerModeId,
  isProceduralAudioFoleyId, isProgressionCurveId, isScoringStructureId, isSessionLengthId,
  isSettingId, isSoundMixId, isToneId, isUiDensityId, isVfxDensityId, isWorldGenId, isWorldScaleId,
  type AccessibilityPresetId, type AccessibilityPresetRecipe, type AiBehaviorId, type AiBehaviorRecipe,
  type AnimationStyleId, type AnimationStyleRecipe, type AudioStyleId, type AudioStyleRecipe,
  type CameraJuiceId, type CameraJuiceRecipe, type ColorPaletteMoodId, type ColorPaletteMoodRecipe,
  type CombatStyleId, type CombatStyleRecipe, type ControlSchemeId, type ControlSchemeRecipe,
  type DifficultyCurveId, type DifficultyCurveRecipe, type EconomyModelId, type EconomyModelRecipe,
  type FailStateStyleId, type FailStateStyleRecipe, type HudStyleId, type HudStyleRecipe,
  type LightingMoodRecipe, type LoopStyleId, type LoopStyleRecipe, type MetaProgressionRecipe,
  type NarrativeDeliveryId, type NarrativeDeliveryRecipe, type PacingId, type PacingRecipe,
  type PhysicsFeelId, type PhysicsFeelRecipe, type PhysicsModelId, type PhysicsModelRecipe,
  type PlayerModeId, type PlayerModeRecipe, type ProceduralAudioFoleyId, type ProceduralAudioFoleyRecipe,
  type ProgressionCurveId, type ProgressionCurveRecipe, type ScoringStructureId, type ScoringStructureRecipe,
  type SessionLengthId, type SessionLengthRecipe, type SettingId, type SettingRecipe,
  type SoundMixId, type SoundMixRecipe, type ToneId, type ToneRecipe,
  type UiDensityId, type UiDensityRecipe, type VfxDensityId, type VfxDensityRecipe,
  type WorldGenId, type WorldGenRecipe, type WorldScaleId, type WorldScaleRecipe,
} from './matrix-axes.ts';
import type {
  ActiveDevice, GameRenderMode, GenreProfile, LightingMoodId,
  MetaProgressionId, MusicMoodId, ShellThemeOverrides, VisualPresetId,
} from './types.ts';

export type ScaffoldArchetype = 'action' | 'pointer' | 'blank';
export type StarterTemplateName = 'starter-2d' | 'starter-3d' | 'starter-canvas2d' | 'starter-blank';

export interface GameMatrixInput {
  readonly genre?: GenreId; readonly art?: ArtStyleId; readonly play?: PlayStyleId; readonly camera?: CameraStyleId;
  readonly mode?: GameRenderMode; readonly setting?: SettingId; readonly loop?: LoopStyleId; readonly audio?: AudioStyleId;
  readonly physics?: PhysicsModelId; readonly players?: PlayerModeId; readonly difficulty?: DifficultyCurveId; readonly worldGen?: WorldGenId;
  readonly hudStyle?: HudStyleId; readonly tone?: ToneId; readonly lightingMood?: LightingMoodId; readonly metaProgression?: MetaProgressionId;
  readonly pacing?: PacingId; readonly controlScheme?: ControlSchemeId; readonly colorPaletteMood?: ColorPaletteMoodId;
  readonly failStateStyle?: FailStateStyleId; readonly combatStyle?: CombatStyleId; readonly aiBehavior?: AiBehaviorId;
  readonly vfxDensity?: VfxDensityId; readonly sessionLength?: SessionLengthId;
  readonly economyModel?: EconomyModelId; readonly narrativeDelivery?: NarrativeDeliveryId;
  readonly physicsFeel?: PhysicsFeelId; readonly cameraJuice?: CameraJuiceId;
  readonly progressionCurve?: ProgressionCurveId; readonly worldScale?: WorldScaleId;
  readonly soundMix?: SoundMixId; readonly uiDensity?: UiDensityId;
  readonly accessibilityPreset?: AccessibilityPresetId; readonly proceduralAudioFoley?: ProceduralAudioFoleyId;
  readonly animationStyle?: AnimationStyleId; readonly scoringStructure?: ScoringStructureId;
  readonly archetype?: ScaffoldArchetype; readonly profile?: GenreProfile; readonly preset?: VisualPresetId;
  readonly music?: MusicMoodId; readonly orientation?: ViewportOrientation;
  readonly genreLabel?: string; readonly themeOverrides?: ShellThemeOverrides;
}

export type GameBlueprintInput = GameMatrixInput;

export interface BlueprintViewport {
  readonly width: number; readonly height: number; readonly orientation: ViewportOrientation;
}

export interface BlueprintCraftTargets {
  readonly minFocalPx: 36 | 48 | 64; readonly minDepthLayers: 3 | 5;
  readonly bloomStrength: number; readonly bloomThreshold: number; readonly pixelArt: boolean;
}

export interface ComposedGameBlueprint {
  readonly genre: GenreId; readonly genreLabel: string; readonly genreProfile: GenreProfile;
  readonly art: ArtStyleId; readonly play: PlayStyleId; readonly camera: CameraStyleId;
  readonly setting: SettingId; readonly loop: LoopStyleId; readonly audio: AudioStyleId;
  readonly physics: PhysicsModelId; readonly players: PlayerModeId; readonly difficulty: DifficultyCurveId;
  readonly worldGen: WorldGenId; readonly hudStyle: HudStyleId; readonly tone: ToneId;
  readonly lightingMood: LightingMoodId; readonly metaProgression: MetaProgressionId; readonly pacing: PacingId;
  readonly controlScheme: ControlSchemeId; readonly colorPaletteMood: ColorPaletteMoodId; readonly failStateStyle: FailStateStyleId;
  readonly combatStyle: CombatStyleId; readonly aiBehavior: AiBehaviorId; readonly vfxDensity: VfxDensityId;
  readonly sessionLength: SessionLengthId; readonly economyModel: EconomyModelId;
  readonly narrativeDelivery: NarrativeDeliveryId; readonly physicsFeel: PhysicsFeelId; readonly cameraJuice: CameraJuiceId;
  readonly progressionCurve: ProgressionCurveId; readonly worldScale: WorldScaleId;
  readonly soundMix: SoundMixId; readonly uiDensity: UiDensityId;
  readonly accessibilityPreset: AccessibilityPresetId; readonly proceduralAudioFoley: ProceduralAudioFoleyId;
  readonly animationStyle: AnimationStyleId; readonly scoringStructure: ScoringStructureId;
  readonly mode: GameRenderMode; readonly preset: VisualPresetId; readonly musicMood: MusicMoodId;
  readonly orientation: ViewportOrientation; readonly viewport: BlueprintViewport;
  readonly archetype: ScaffoldArchetype; readonly templateName: StarterTemplateName;
  readonly themeOverrides: ShellThemeOverrides; readonly inputs: readonly ActiveDevice[];
  readonly touchLayout: TouchLayoutKind; readonly pointerLock: boolean; readonly trackPlayerStuck: boolean;
  readonly tickRate: 60 | 120; readonly craftTargets: BlueprintCraftTargets;
  readonly enginePrimitives: readonly string[]; readonly playbook: string; readonly warnings: readonly string[];
  readonly recipes: {
    readonly genre: GenreRecipe; readonly art: ArtStyleRecipe; readonly play: PlayStyleRecipe; readonly camera: CameraStyleRecipe;
    readonly setting: SettingRecipe; readonly loop: LoopStyleRecipe; readonly audio: AudioStyleRecipe; readonly physics: PhysicsModelRecipe;
    readonly players: PlayerModeRecipe; readonly difficulty: DifficultyCurveRecipe; readonly worldGen: WorldGenRecipe;
    readonly hudStyle: HudStyleRecipe; readonly tone: ToneRecipe; readonly lightingMood: LightingMoodRecipe;
    readonly metaProgression: MetaProgressionRecipe; readonly pacing: PacingRecipe; readonly controlScheme: ControlSchemeRecipe;
    readonly colorPaletteMood: ColorPaletteMoodRecipe; readonly failStateStyle: FailStateStyleRecipe;
    readonly combatStyle: CombatStyleRecipe; readonly aiBehavior: AiBehaviorRecipe; readonly vfxDensity: VfxDensityRecipe;
    readonly sessionLength: SessionLengthRecipe; readonly economyModel: EconomyModelRecipe;
    readonly narrativeDelivery: NarrativeDeliveryRecipe; readonly physicsFeel: PhysicsFeelRecipe; readonly cameraJuice: CameraJuiceRecipe;
    readonly progressionCurve: ProgressionCurveRecipe; readonly worldScale: WorldScaleRecipe;
    readonly soundMix: SoundMixRecipe; readonly uiDensity: UiDensityRecipe;
    readonly accessibilityPreset: AccessibilityPresetRecipe; readonly proceduralAudioFoley: ProceduralAudioFoleyRecipe;
    readonly animationStyle: AnimationStyleRecipe; readonly scoringStructure: ScoringStructureRecipe;
  };
}

export type GameBlueprint = ComposedGameBlueprint;

export interface MatrixAxesSummary {
  readonly genres: readonly GenreId[]; readonly artStyles: readonly ArtStyleId[];
  readonly playStyles: readonly PlayStyleId[]; readonly cameraStyles: readonly CameraStyleId[];
  readonly settings: readonly SettingId[]; readonly loopStyles: readonly LoopStyleId[];
  readonly audioStyles: readonly AudioStyleId[]; readonly physicsModels: readonly PhysicsModelId[];
  readonly playerModes: readonly PlayerModeId[]; readonly difficultyCurves: readonly DifficultyCurveId[];
  readonly worldGens: readonly WorldGenId[]; readonly hudStyles: readonly HudStyleId[];
  readonly tones: readonly ToneId[]; readonly lightingMoods: readonly LightingMoodId[];
  readonly metaProgressions: readonly MetaProgressionId[]; readonly pacings: readonly PacingId[];
  readonly controlSchemes: readonly ControlSchemeId[]; readonly colorPaletteMoods: readonly ColorPaletteMoodId[];
  readonly failStateStyles: readonly FailStateStyleId[]; readonly combatStyles: readonly CombatStyleId[];
  readonly aiBehaviors: readonly AiBehaviorId[]; readonly vfxDensities: readonly VfxDensityId[];
  readonly sessionLengths: readonly SessionLengthId[]; readonly economyModels: readonly EconomyModelId[];
  readonly narrativeDeliveries: readonly NarrativeDeliveryId[]; readonly physicsFeels: readonly PhysicsFeelId[];
  readonly cameraJuices: readonly CameraJuiceId[]; readonly progressionCurves: readonly ProgressionCurveId[];
  readonly worldScales: readonly WorldScaleId[]; readonly soundMixes: readonly SoundMixId[];
  readonly uiDensities: readonly UiDensityId[]; readonly accessibilityPresets: readonly AccessibilityPresetId[];
  readonly proceduralAudioFoleys: readonly ProceduralAudioFoleyId[]; readonly animationStyles: readonly AnimationStyleId[];
  readonly scoringStructures: readonly ScoringStructureId[];
  readonly orientations: readonly ViewportOrientation[]; readonly renderModes: readonly GameRenderMode[];
}

const MODE_PRIMITIVES: Readonly<Record<GameRenderMode, readonly string[]>> = {
  '2d': ['createStage2D', 'getPalette2DForArtStyle', 'bakeTerrainTexture2D', 'StageVfx'],
  '3d': ['createStage3D', 'applyArtStyle3D', 'bakeProceduralPbrMaterial', 'StageVfx'],
  canvas2d: ['createStageCanvas2D', 'bakeProceduralSurface', 'StageVfx'],
  custom: ['defineGame'],
};

const RENDER_MODES: readonly GameRenderMode[] = ['2d', '3d', 'canvas2d', 'custom'];

const STATUS_EFFECT_GENRES: ReadonlySet<GenreId> = new Set<GenreId>([
  'tactical-srpg', 'turn-based-jrpg', 'action-rpg-soulslike', 'topdown-rpg-roguelike',
  'card-deckbuilder', 'deck-tactics-grid', 'alchemy-potion-craft', 'tower-climb-roguelike',
  'rhythm-tactics-dungeon', 'mech-tactical-squad',
]);

function resolveGenreId(input: GameMatrixInput): GenreId {
  if (input.genre && isGenreId(input.genre)) return input.genre;
  if (input.archetype === 'pointer' || input.profile === 'pointer-puzzle') return 'puzzle-match-logic';
  if (input.archetype === 'blank' || input.profile === 'custom') return 'custom';
  if (input.profile === 'platformer') return 'platformer-metroidvania';
  if (input.profile === 'tactical-strategy') return 'tower-defense';
  if (input.profile === 'physics-builder') return 'physics-contraption';
  if (input.profile === 'narrative-rpg') return 'topdown-rpg-roguelike';
  return 'action-survivor';
}

function resolveArchetypeAndTemplate(
  explicitArchetype: ScaffoldArchetype | undefined,
  mode: GameRenderMode,
  genreId: GenreId,
  pointerFirst: boolean,
): { readonly archetype: ScaffoldArchetype; readonly templateName: StarterTemplateName } {
  if (explicitArchetype === 'blank') return { archetype: 'blank', templateName: 'starter-blank' };
  if (explicitArchetype === 'pointer') return { archetype: 'pointer', templateName: 'starter-canvas2d' };
  if (explicitArchetype === 'action') {
    const templateName: StarterTemplateName =
      mode === '3d' ? 'starter-3d' : mode === 'canvas2d' ? 'starter-canvas2d' : 'starter-2d';
    return { archetype: 'action', templateName };
  }
  if (mode === 'custom' && genreId === 'custom') return { archetype: 'blank', templateName: 'starter-blank' };
  if (mode === '3d') return { archetype: 'action', templateName: 'starter-3d' };
  if (mode === 'canvas2d') return { archetype: pointerFirst ? 'pointer' : 'action', templateName: 'starter-canvas2d' };
  return { archetype: pointerFirst ? 'pointer' : 'action', templateName: 'starter-2d' };
}

export function composeGameBlueprint(input: GameMatrixInput = {}): ComposedGameBlueprint {
  const genreId = resolveGenreId(input);
  const g = GENRE_RECIPES[genreId];

  const settingId: SettingId = input.setting && isSettingId(input.setting) ? input.setting : inferSettingForGenre(genreId);
  const s = SETTING_RECIPES[settingId];

  const artId: ArtStyleId =
    input.art && isArtStyleId(input.art)
      ? input.art
      : input.preset && isArtStyleId(input.preset)
        ? input.preset
        : input.setting && isSettingId(input.setting)
          ? s.defaultArtStyle
          : input.archetype === 'pointer' || input.archetype === 'blank'
            ? 'custom'
            : g.defaultArtStyle;
  const a = ART_STYLE_RECIPES[artId];

  const playId: PlayStyleId = input.play && isPlayStyleId(input.play) ? input.play : g.defaultPlayStyle;
  const p = PLAY_STYLE_RECIPES[playId];

  const cameraId: CameraStyleId =
    input.camera && isCameraStyleId(input.camera)
      ? input.camera
      : playId === 'first-person-look' && g.defaultCamera !== 'first-person-grid'
        ? 'first-person'
        : g.defaultCamera;
  const c = CAMERA_STYLE_RECIPES[cameraId];

  const loopId: LoopStyleId = input.loop && isLoopStyleId(input.loop) ? input.loop : inferLoopForGenre(genreId);
  const l = LOOP_STYLE_RECIPES[loopId];
  const audioId: AudioStyleId = input.audio && isAudioStyleId(input.audio) ? input.audio : inferAudioForArtAndSetting(artId, settingId);
  const au = AUDIO_STYLE_RECIPES[audioId];
  const physicsId: PhysicsModelId = input.physics && isPhysicsModelId(input.physics) ? input.physics : inferPhysicsForGenreAndPlay(genreId, playId);
  const ph = PHYSICS_MODEL_RECIPES[physicsId];
  const playersId: PlayerModeId = input.players && isPlayerModeId(input.players) ? input.players : inferPlayerModeForGenre(genreId, loopId);
  const pm = PLAYER_MODE_RECIPES[playersId];
  const difficultyId: DifficultyCurveId = input.difficulty && isDifficultyCurveId(input.difficulty) ? input.difficulty : inferDifficultyForGenreAndLoop(genreId, loopId);
  const df = DIFFICULTY_CURVE_RECIPES[difficultyId];
  const worldGenId: WorldGenId = input.worldGen && isWorldGenId(input.worldGen) ? input.worldGen : inferWorldGenForGenreAndLoop(genreId, loopId);
  const wg = WORLD_GEN_RECIPES[worldGenId];
  const hudStyleId: HudStyleId = input.hudStyle && isHudStyleId(input.hudStyle) ? input.hudStyle : inferHudStyleForArtAndGenre(artId, genreId);
  const hs = HUD_STYLE_RECIPES[hudStyleId];
  const toneId: ToneId = input.tone && isToneId(input.tone) ? input.tone : inferToneForSettingAndArt(settingId, artId);
  const tn = TONE_RECIPES[toneId];
  const lightingMoodId: LightingMoodId = input.lightingMood && isLightingMoodId(input.lightingMood) ? input.lightingMood : inferLightingMoodForSettingAndArt(settingId, artId);
  const lm = LIGHTING_MOOD_RECIPES[lightingMoodId];
  const metaProgressionId: MetaProgressionId = input.metaProgression && isMetaProgressionId(input.metaProgression) ? input.metaProgression : inferMetaProgressionForGenreAndLoop(genreId, loopId);
  const mp = META_PROGRESSION_RECIPES[metaProgressionId];

  const mode: GameRenderMode =
    input.mode
      ? input.mode
      : input.archetype === 'pointer' || input.archetype === 'blank'
        ? 'canvas2d'
        : c.requires3D
          ? '3d'
          : a.preferCanvas2d && g.defaultMode !== '3d'
            ? 'canvas2d'
            : g.defaultMode;

  const orientation: ViewportOrientation =
    input.orientation && isViewportOrientation(input.orientation)
      ? input.orientation
      : c.preferPortrait
        ? 'portrait'
        : g.defaultOrientation;
  const viewport: BlueprintViewport = orientation === 'portrait'
    ? { width: 720, height: 1280, orientation }
    : { width: 1280, height: 720, orientation };

  const pacingId: PacingId = input.pacing && isPacingId(input.pacing) ? input.pacing : inferPacingForGenreAndLoop(genreId, loopId);
  const pc = PACING_RECIPES[pacingId];
  const explicitControlScheme = Boolean(input.controlScheme && isControlSchemeId(input.controlScheme));
  const controlSchemeId: ControlSchemeId = input.controlScheme && isControlSchemeId(input.controlScheme) ? input.controlScheme : inferControlSchemeForPlay(playId, orientation);
  const cs = CONTROL_SCHEME_RECIPES[controlSchemeId];
  const colorPaletteMoodId: ColorPaletteMoodId = input.colorPaletteMood && isColorPaletteMoodId(input.colorPaletteMood) ? input.colorPaletteMood : inferColorPaletteMoodForArtAndSetting(artId, settingId);
  const cm = COLOR_PALETTE_MOOD_RECIPES[colorPaletteMoodId];
  const failStateStyleId: FailStateStyleId = input.failStateStyle && isFailStateStyleId(input.failStateStyle) ? input.failStateStyle : inferFailStateForGenreLoopAndDifficulty(genreId, loopId, difficultyId);
  const fs = FAIL_STATE_STYLE_RECIPES[failStateStyleId];
  const combatStyleId: CombatStyleId = input.combatStyle && isCombatStyleId(input.combatStyle) ? input.combatStyle : inferCombatStyleForGenreAndPlay(genreId, playId);
  const cb = COMBAT_STYLE_RECIPES[combatStyleId];
  const aiBehaviorId: AiBehaviorId = input.aiBehavior && isAiBehaviorId(input.aiBehavior) ? input.aiBehavior : inferAiBehaviorForGenreAndLoop(genreId, loopId);
  const ai = AI_BEHAVIOR_RECIPES[aiBehaviorId];
  const explicitA11y = input.accessibilityPreset && isAccessibilityPresetId(input.accessibilityPreset)
    ? input.accessibilityPreset
    : undefined;
  const vfxDensityId: VfxDensityId = input.vfxDensity && isVfxDensityId(input.vfxDensity)
    ? input.vfxDensity
    : explicitA11y === 'zero-flashing-photosensitive'
      ? 'reduced-accessibility'
      : inferVfxDensityForArtAndTone(artId, toneId);
  const vf = VFX_DENSITY_RECIPES[vfxDensityId];
  const sessionLengthId: SessionLengthId = input.sessionLength && isSessionLengthId(input.sessionLength) ? input.sessionLength : inferSessionLengthForLoopAndPacing(loopId, pacingId);
  const sl = SESSION_LENGTH_RECIPES[sessionLengthId];
  const economyModelId: EconomyModelId = input.economyModel && isEconomyModelId(input.economyModel) ? input.economyModel : inferEconomyForGenreAndLoop(genreId, loopId);
  const em = ECONOMY_MODEL_RECIPES[economyModelId];
  const narrativeDeliveryId: NarrativeDeliveryId = input.narrativeDelivery && isNarrativeDeliveryId(input.narrativeDelivery) ? input.narrativeDelivery : inferNarrativeForGenreAndTone(genreId, toneId, loopId);
  const nd = NARRATIVE_DELIVERY_RECIPES[narrativeDeliveryId];
  const physicsFeelId: PhysicsFeelId = input.physicsFeel && isPhysicsFeelId(input.physicsFeel) ? input.physicsFeel : inferPhysicsFeelForPhysicsPlayAndGenre(physicsId, playId, genreId);
  const pf = PHYSICS_FEEL_RECIPES[physicsFeelId];
  const cameraJuiceId: CameraJuiceId = input.cameraJuice && isCameraJuiceId(input.cameraJuice) ? input.cameraJuice : inferCameraJuiceForCameraToneAndVfx(cameraId, toneId, vfxDensityId);
  const cj = CAMERA_JUICE_RECIPES[cameraJuiceId];
  const progressionCurveId: ProgressionCurveId = input.progressionCurve && isProgressionCurveId(input.progressionCurve) ? input.progressionCurve : inferProgressionCurveForGenreAndLoop(genreId, loopId);
  const prc = PROGRESSION_CURVE_RECIPES[progressionCurveId];
  const worldScaleId: WorldScaleId = input.worldScale && isWorldScaleId(input.worldScale) ? input.worldScale : inferWorldScaleForGenreAndWorldGen(genreId, worldGenId, cameraId);
  const ws = WORLD_SCALE_RECIPES[worldScaleId];
  const soundMixId: SoundMixId = input.soundMix && isSoundMixId(input.soundMix) ? input.soundMix : inferSoundMixForAudioAndPacing(audioId, pacingId, toneId);
  const sm = SOUND_MIX_RECIPES[soundMixId];
  const uiDensityId: UiDensityId = input.uiDensity && isUiDensityId(input.uiDensity) ? input.uiDensity : inferUiDensityForGenreHudAndOrientation(genreId, hudStyleId, orientation);
  const ud = UI_DENSITY_RECIPES[uiDensityId];
  const accessibilityPresetId: AccessibilityPresetId = explicitA11y
    ?? inferAccessibilityPreset(vfxDensityId, cameraJuiceId, colorPaletteMoodId, controlSchemeId, uiDensityId);
  const a11y = ACCESSIBILITY_PRESET_RECIPES[accessibilityPresetId];
  const proceduralAudioFoleyId: ProceduralAudioFoleyId = input.proceduralAudioFoley && isProceduralAudioFoleyId(input.proceduralAudioFoley)
    ? input.proceduralAudioFoley
    : inferProceduralAudioFoley(audioId, artId, toneId);
  const foley = PROCEDURAL_AUDIO_FOLEY_RECIPES[proceduralAudioFoleyId];
  const animationStyleId: AnimationStyleId = input.animationStyle && isAnimationStyleId(input.animationStyle)
    ? input.animationStyle
    : inferAnimationStyle(artId, playId, physicsId);
  const anim = ANIMATION_STYLE_RECIPES[animationStyleId];
  const scoringStructureId: ScoringStructureId = input.scoringStructure && isScoringStructureId(input.scoringStructure)
    ? input.scoringStructure
    : inferScoringStructure(genreId, loopId, failStateStyleId);
  const sc = SCORING_STRUCTURE_RECIPES[scoringStructureId];

  const genreProfile: GenreProfile = input.profile ?? g.genreProfile;
  const preset: VisualPresetId = input.preset ?? a.basePreset;
  const themeOverrides: ShellThemeOverrides = { ...a.themeOverrides, ...(input.themeOverrides ?? {}) };

  const audioDrivenByInput = Boolean(
    (input.audio && isAudioStyleId(input.audio)) || (input.art && isArtStyleId(input.art)) || (input.setting && isSettingId(input.setting)),
  );
  const musicMood: MusicMoodId =
    input.music ?? (input.archetype === 'blank' ? 'none' : audioDrivenByInput ? au.musicMood : g.defaultMusicMood);

  const genreLabel = input.genreLabel?.trim() || g.label;
  const { archetype, templateName } = resolveArchetypeAndTemplate(input.archetype, mode, genreId, p.pointerFirst);

  const inputs: readonly ActiveDevice[] = explicitControlScheme ? cs.primaryDevices : p.inputs;
  const touchLayout: TouchLayoutKind = explicitControlScheme ? cs.touchLayout : p.touchLayout;
  const pointerLock = p.pointerLock && mode === '3d' && cameraId !== 'first-person-grid';
  const trackPlayerStuck =
    g.trackPlayerStuck && !p.pointerFirst && playId !== 'turn-based' && playId !== 'grid-step-turn' &&
    playId !== 'command-queue-program' && playId !== 'typing-text' && playId !== 'idle-incremental' &&
    playId !== 'narrative-choice' && playId !== 'dialogue-cross-examine' && playId !== 'deck-grid-placement' &&
    playId !== 'tile-rotate-connect' && playId !== 'merge-drag-stack' && playId !== 'airspace-vector-draw' &&
    playId !== 'origami-crease-fold' && playId !== 'turntable-scratch-cue' && playId !== 'bow-draw-wind-aim';

  const craftTargets: BlueprintCraftTargets = {
    minFocalPx: g.minFocalPx, minDepthLayers: g.minDepthLayers,
    bloomStrength: a.bloomStrength, bloomThreshold: a.bloomThreshold, pixelArt: a.pixelArt,
  };

  const extraAutoPrimitives: string[] = [];
  if (l.needsSaveStore || mp.usesSaveStore) extraAutoPrimitives.push('createSaveStore');
  if (fs.allowRewind) extraAutoPrimitives.push('createHistoryStack');
  if (aiBehaviorId === 'swarm-flocking') extraAutoPrimitives.push('flocking2D');
  if (aiBehaviorId === 'stealth-patrol-alert' || aiBehaviorId === 'tactical-flanking' || combatStyleId === 'stealth-takedown') {
    extraAutoPrimitives.push('visionConeCheck2D');
  }
  if (aiBehaviorId === 'adaptive-director' || difficultyId === 'director-intensity-wave' || loopId === 'wave-survival') {
    extraAutoPrimitives.push('createWaveDirector');
  }
  if (STATUS_EFFECT_GENRES.has(genreId) || combatStyleId === 'card-synergy-combo' || combatStyleId === 'turn-tactical-grid') {
    extraAutoPrimitives.push('createStatusEffectManager');
  }
  if (worldGenId === 'dungeon-bsp-rooms') extraAutoPrimitives.push('generateBspDungeon');
  if (worldGenId === 'cave-cellular-automata') extraAutoPrimitives.push('generateCellularCave');
  if (economyModelId === 'market-supply-demand' || loopId === 'trade-route-arbitrage') extraAutoPrimitives.push('createMarketEconomy');
  if (loopId === 'contract-gig-board' || loopId === 'narrative-chapters' || loopId === 'photo-album-expedition' || loopId === 'forensics-lab-case' || narrativeDeliveryId === 'procedural-chronicle-log' || narrativeDeliveryId === 'branching-choice-tree') {
    extraAutoPrimitives.push('createQuestTracker');
  }
  if (genreId === 'mining-drill-dig' || genreId === 'pipe-circuit-routing' || genreId === 'ice-sliding-puzzle' || worldGenId === 'mineral-vein-strata' || worldGenId === 'circuit-logic-board') {
    extraAutoPrimitives.push('floodFill2D');
  }
  if (combatStyleId === 'stealth-takedown' || genreId === 'laser-mirror-optics' || genreId === 'dungeon-crawler-fp' || genreId === 'horror-stealth') {
    extraAutoPrimitives.push('computeShadowcastFov2D');
  }
  if (genreId === 'crowd-swarm-commander' || physicsId === 'crowd-flow-field' || genreId === 'tower-defense') {
    extraAutoPrimitives.push('dijkstraMap2D');
  }
  if (economyModelId === 'score-multiplier-chain' || loopId === 'time-attack-trial' || loopId === 'endless-score-chase' || loopId === 'delivery-shift-rush' || loopId === 'dj-crowd-hype-set') {
    extraAutoPrimitives.push('createScoreTracker');
  }
  if (genreId === 'rhythm-music' || genreId === 'rhythm-runner' || genreId === 'rhythm-tactics-dungeon' || genreId === 'music-dj-turntable' || genreId === 'time-loop-puzzle' || loopId === 'time-loop-reset-knowledge' || loopId === 'boss-rush') {
    extraAutoPrimitives.push('createTimeline');
  }
  if (aiBehaviorId === 'tactical-flanking' || aiBehaviorId === 'stealth-patrol-alert' || aiBehaviorId === 'utility-colony-needs' || aiBehaviorId === 'boss-phase-scripted' || genreId === 'mech-tactical-squad' || genreId === 'hospital-clinic-tycoon') {
    extraAutoPrimitives.push('createBehaviorTree');
  }
  if (economyModelId === 'gacha-loot-drops' || loopId === 'roguelike-run' || loopId === 'extraction-expedition' || genreId === 'pinball-roguelike' || genreId === 'survivors-bullet-heaven-3d') {
    extraAutoPrimitives.push('createLootTable');
  }
  if (worldGenId === 'procedural-track-spline' || physicsId === 'rail-track-spline' || physicsId === 'arrow-wind-ballistics' || aiBehaviorId === 'racing-spline-rival' || genreId === 'ferry-boat-harbor-sim' || genreId === 'archery-wind-range') {
    extraAutoPrimitives.push('createSpline2D');
  }
  if (genreId === 'rts-4x' || genreId === 'mech-tactical-squad' || genreId === 'submarine-sonar-sim' || genreId === 'dungeon-crawler-fp' || genreId === 'horror-stealth' || worldGenId === 'procedural-rooms' || worldGenId === 'dungeon-bsp-rooms') {
    extraAutoPrimitives.push('createFogOfWar2D');
  }
  if (!cb.nonViolent && (combatStyleId === 'melee-combo-parry' || combatStyleId === 'projectile-ranged' || combatStyleId === 'turn-tactical-grid' || genreId === 'survivors-bullet-heaven-3d' || genreId === 'mech-tactical-squad' || genreId === 'rhythm-tactics-dungeon')) {
    extraAutoPrimitives.push('resolveDamage');
  }
  if (ws.usesMinimap || genreId === 'ferry-boat-harbor-sim' || genreId === 'air-traffic-control') {
    extraAutoPrimitives.push('drawMinimap2D');
  }
  if (physicsId === 'cloth-rope-verlet' || physicsId === 'grapple-pendulum' || physicsId === 'structural-truss-stress' || animationStyleId === 'physics-ragdoll-pendulum') {
    extraAutoPrimitives.push('createVerletWorld2D');
  }
  if (physicsId === 'optics-ray-reflection' || genreId === 'laser-mirror-optics') {
    extraAutoPrimitives.push('traceLaserBeam2D');
  }
  if (physicsId === 'belt-graph-flow' || genreId === 'factory-automation' || genreId === 'pipe-circuit-routing') {
    extraAutoPrimitives.push('createFlowGraph');
  }
  if (combatStyleId === 'card-synergy-combo' || genreId === 'card-deckbuilder' || genreId === 'auto-battler' || genreId === 'deck-tactics-grid' || genreId === 'deck-city-builder' || genreId === 'casino-dice-roguelike') {
    extraAutoPrimitives.push('evaluateSynergies');
  }
  if (cameraId === 'isometric' || cameraId === 'isometric-rotatable-4dir' || artId === 'isometric-pixel' || artId === 'isometric-diorama' || artId === 'isometric-bauhaus' || artId === 'isometric-paper-craft') {
    extraAutoPrimitives.push('worldToIso2D');
  }
  if (mode === '3d' && (settingId === 'cozy-pastoral' || settingId === 'solarpunk-botanical' || settingId === 'high-fantasy' || settingId === 'alpine-mountain-peak' || settingId === 'safari-savanna-reserve' || settingId === 'mayan-jungle-temple' || settingId === 'bamboo-mountain-dojo' || settingId === 'cozy-lighthouse-coast')) {
    extraAutoPrimitives.push('buildProceduralTree3D');
  }

  const enginePrimitives = Array.from(
    new Set<string>([
      ...MODE_PRIMITIVES[mode], ...g.enginePrimitives, ...p.extraPrimitives,
      ...ph.primitives, ...wg.primitives, ...extraAutoPrimitives,
    ]),
  );

  const warnings: string[] = [];
  if (c.requires3D && mode !== '3d' && mode !== 'custom') {
    warnings.push(`Camera "${cameraId}" normally requires 3D rendering, but mode was forced to "${mode}".`);
  }
  if (p.pointerLock && mode !== '3d' && cameraId !== 'first-person-grid') {
    warnings.push(`Play style "${playId}" enables pointerLock only in 3D mode (current mode="${mode}").`);
  }
  if ((physicsId === 'flight-6dof' || physicsId === 'vehicle-drift') && playId === 'turn-based') {
    warnings.push(`Physics model "${physicsId}" paired with turn-based play — confirm discrete turn stepping is intentional.`);
  }
  if (a.pixelArt && mode === '3d') {
    warnings.push(`Pixel-art style "${artId}" paired with 3D mode — consider nearest-neighbor textures or voxel/lowpoly shading.`);
  }
  if (genreId === 'rhythm-music' && audioId === 'silent-tactile') {
    warnings.push('Genre "rhythm-music" paired with "silent-tactile" audio — rhythm games normally require rhythmic music/beat cues.');
  }
  if (loopId === 'wave-survival' && difficultyId === 'sandbox-peaceful') {
    warnings.push('Loop "wave-survival" paired with "sandbox-peaceful" difficulty — confirm zero-fail escalation is intentional.');
  }
  if (hudStyleId === 'pixel-frame' && mode === '3d' && !a.pixelArt) {
    warnings.push('HUD style "pixel-frame" paired with smooth 3D rendering — consider "cockpit-mfd" or "tactical-bezel" for cohesive chrome.');
  }
  if (pacingId === 'rhythm-locked' && audioId === 'silent-tactile') {
    warnings.push('Pacing "rhythm-locked" paired with "silent-tactile" audio — beat-locked pacing requires audible beat cues.');
  }
  if (failStateStyleId === 'no-fail-cozy' && difficultyId === 'punishing-precision') {
    warnings.push('Fail state "no-fail-cozy" paired with "punishing-precision" difficulty — confirm zero-fail penalty matches precision stakes.');
  }
  if (failStateStyleId === 'ironman-hardcore' && difficultyId === 'sandbox-peaceful') {
    warnings.push('Fail state "ironman-hardcore" paired with "sandbox-peaceful" difficulty — ironman wipe conflicts with peaceful sandbox rules.');
  }
  if (controlSchemeId === 'typing-keyboard' && orientation === 'portrait') {
    warnings.push('Control scheme "typing-keyboard" paired with "portrait" viewport — physical keyboard typing usually plays best in landscape.');
  }
  if (vfxDensityId === 'juicy-arcade' && pacingId === 'zen-meditative') {
    warnings.push('VFX density "juicy-arcade" paired with "zen-meditative" pacing — consider "minimal-clean" or "crisp-tactile" VFX for serene clarity.');
  }
  if (combatStyleId === 'non-violent-puzzle' && aiBehaviorId === 'boss-phase-scripted') {
    warnings.push('Combat style "non-violent-puzzle" paired with "boss-phase-scripted" AI — confirm non-violent boss encounter mechanics.');
  }
  if (sessionLengthId === 'micro-2min' && loopId === 'narrative-chapters') {
    warnings.push('Session length "micro-2min" paired with "narrative-chapters" loop — 2-minute bursts rarely fit multi-chapter story arcs.');
  }
  if (cameraJuiceId === 'punched-impact-shake' && vfxDensityId === 'reduced-accessibility') {
    warnings.push('Camera juice "punched-impact-shake" paired with "reduced-accessibility" VFX — consider "motion-safe-reduced" camera juice for sensory comfort.');
  }
  if (economyModelId === 'market-supply-demand' && sessionLengthId === 'micro-2min') {
    warnings.push('Economy model "market-supply-demand" paired with "micro-2min" session — dynamic market cycles rarely mature in 2-minute bursts.');
  }
  if (soundMixId === 'streamer-safe-no-music' && pacingId === 'rhythm-locked') {
    warnings.push('Sound mix "streamer-safe-no-music" paired with "rhythm-locked" pacing — beat-locked gameplay requires audible music cues.');
  }
  if (uiDensityId === 'zero-chrome-diegetic' && (genreId === 'sports-management-gm' || genreId === 'hospital-clinic-tycoon')) {
    warnings.push(`UI density "zero-chrome-diegetic" paired with "${genreId}" — management sims typically require structured multi-panel HUD chrome.`);
  }
  if (accessibilityPresetId === 'zero-flashing-photosensitive' && vfxDensityId === 'juicy-arcade') {
    warnings.push('Accessibility preset "zero-flashing-photosensitive" paired with "juicy-arcade" VFX — consider "reduced-accessibility" or "minimal-clean" VFX to keep visuals flash-free.');
  }
  if (scoringStructureId === 'cozy-unscored-sandbox' && failStateStyleId === 'ironman-hardcore') {
    warnings.push('Scoring structure "cozy-unscored-sandbox" paired with "ironman-hardcore" fail state — unscored cozy sandboxes conflict with permanent save wipes.');
  }

  return {
    genre: genreId, genreLabel, genreProfile, art: artId, play: playId, camera: cameraId,
    setting: settingId, loop: loopId, audio: audioId, physics: physicsId, players: playersId,
    difficulty: difficultyId, worldGen: worldGenId, hudStyle: hudStyleId, tone: toneId,
    lightingMood: lightingMoodId, metaProgression: metaProgressionId, pacing: pacingId,
    controlScheme: controlSchemeId, colorPaletteMood: colorPaletteMoodId, failStateStyle: failStateStyleId,
    combatStyle: combatStyleId, aiBehavior: aiBehaviorId, vfxDensity: vfxDensityId,
    sessionLength: sessionLengthId, economyModel: economyModelId, narrativeDelivery: narrativeDeliveryId,
    physicsFeel: physicsFeelId, cameraJuice: cameraJuiceId, progressionCurve: progressionCurveId,
    worldScale: worldScaleId, soundMix: soundMixId, uiDensity: uiDensityId,
    accessibilityPreset: accessibilityPresetId, proceduralAudioFoley: proceduralAudioFoleyId,
    animationStyle: animationStyleId, scoringStructure: scoringStructureId,
    mode, preset, musicMood, orientation, viewport, archetype, templateName, themeOverrides,
    inputs, touchLayout, pointerLock, trackPlayerStuck, tickRate: p.defaultTickRate,
    craftTargets, enginePrimitives, playbook: g.playbook, warnings,
    recipes: {
      genre: g, art: a, play: p, camera: c, setting: s, loop: l, audio: au, physics: ph,
      players: pm, difficulty: df, worldGen: wg, hudStyle: hs, tone: tn, lightingMood: lm,
      metaProgression: mp, pacing: pc, controlScheme: cs, colorPaletteMood: cm, failStateStyle: fs,
      combatStyle: cb, aiBehavior: ai, vfxDensity: vf, sessionLength: sl,
      economyModel: em, narrativeDelivery: nd, physicsFeel: pf, cameraJuice: cj,
      progressionCurve: prc, worldScale: ws, soundMix: sm, uiDensity: ud,
      accessibilityPreset: a11y, proceduralAudioFoley: foley, animationStyle: anim, scoringStructure: sc,
    },
  };
}

export function listMatrixAxes(): MatrixAxesSummary {
  return {
    genres: GENRE_IDS, artStyles: ART_STYLE_IDS, playStyles: PLAY_STYLE_IDS, cameraStyles: CAMERA_STYLE_IDS,
    settings: SETTING_IDS, loopStyles: LOOP_STYLE_IDS, audioStyles: AUDIO_STYLE_IDS, physicsModels: PHYSICS_MODEL_IDS,
    playerModes: PLAYER_MODE_IDS, difficultyCurves: DIFFICULTY_CURVE_IDS, worldGens: WORLD_GEN_IDS,
    hudStyles: HUD_STYLE_IDS, tones: TONE_IDS, lightingMoods: LIGHTING_MOOD_IDS,
    metaProgressions: META_PROGRESSION_IDS, pacings: PACING_IDS, controlSchemes: CONTROL_SCHEME_IDS,
    colorPaletteMoods: COLOR_PALETTE_MOOD_IDS, failStateStyles: FAIL_STATE_STYLE_IDS,
    combatStyles: COMBAT_STYLE_IDS, aiBehaviors: AI_BEHAVIOR_IDS, vfxDensities: VFX_DENSITY_IDS,
    sessionLengths: SESSION_LENGTH_IDS, economyModels: ECONOMY_MODEL_IDS,
    narrativeDeliveries: NARRATIVE_DELIVERY_IDS, physicsFeels: PHYSICS_FEEL_IDS,
    cameraJuices: CAMERA_JUICE_IDS, progressionCurves: PROGRESSION_CURVE_IDS,
    worldScales: WORLD_SCALE_IDS, soundMixes: SOUND_MIX_IDS, uiDensities: UI_DENSITY_IDS,
    accessibilityPresets: ACCESSIBILITY_PRESET_IDS, proceduralAudioFoleys: PROCEDURAL_AUDIO_FOLEY_IDS,
    animationStyles: ANIMATION_STYLE_IDS, scoringStructures: SCORING_STRUCTURE_IDS,
    orientations: VIEWPORT_ORIENTATIONS, renderModes: RENDER_MODES,
  };
}
