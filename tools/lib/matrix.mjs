/**
 * CLI wrapper around the Universal 36-Axis Composable Game Matrix (`engine/core/matrix.ts`).
 * Re-exports canonical TS catalogs via Node 22 native type-stripping (zero duplication),
 * defines single-source `MATRIX_AXIS_SPECS` metadata, and builds DESIGN.md and summaries.
 */

export { ART_STYLE_IDS, ART_STYLE_RECIPES } from '../../engine/core/art-recipes.ts';
export {
  GENRE_IDS, PLAY_STYLE_IDS, CAMERA_STYLE_IDS, VIEWPORT_ORIENTATIONS,
  GENRE_RECIPES, PLAY_STYLE_RECIPES, CAMERA_STYLE_RECIPES,
} from '../../engine/core/genre-catalog.ts';
export {
  SETTING_IDS, LOOP_STYLE_IDS, AUDIO_STYLE_IDS, PHYSICS_MODEL_IDS, PLAYER_MODE_IDS,
  DIFFICULTY_CURVE_IDS, WORLD_GEN_IDS, HUD_STYLE_IDS, TONE_IDS,
  LIGHTING_MOOD_IDS, META_PROGRESSION_IDS,
  PACING_IDS, CONTROL_SCHEME_IDS, COLOR_PALETTE_MOOD_IDS, FAIL_STATE_STYLE_IDS,
  COMBAT_STYLE_IDS, AI_BEHAVIOR_IDS, VFX_DENSITY_IDS, SESSION_LENGTH_IDS,
  ECONOMY_MODEL_IDS, NARRATIVE_DELIVERY_IDS, PHYSICS_FEEL_IDS, CAMERA_JUICE_IDS,
  PROGRESSION_CURVE_IDS, WORLD_SCALE_IDS, SOUND_MIX_IDS, UI_DENSITY_IDS,
  ACCESSIBILITY_PRESET_IDS, PROCEDURAL_AUDIO_FOLEY_IDS, ANIMATION_STYLE_IDS, SCORING_STRUCTURE_IDS,
  SETTING_RECIPES, LOOP_STYLE_RECIPES, AUDIO_STYLE_RECIPES, PHYSICS_MODEL_RECIPES, PLAYER_MODE_RECIPES,
  DIFFICULTY_CURVE_RECIPES, WORLD_GEN_RECIPES, HUD_STYLE_RECIPES, TONE_RECIPES,
  LIGHTING_MOOD_RECIPES, META_PROGRESSION_RECIPES,
  PACING_RECIPES, CONTROL_SCHEME_RECIPES, COLOR_PALETTE_MOOD_RECIPES, FAIL_STATE_STYLE_RECIPES,
  COMBAT_STYLE_RECIPES, AI_BEHAVIOR_RECIPES, VFX_DENSITY_RECIPES, SESSION_LENGTH_RECIPES,
  ECONOMY_MODEL_RECIPES, NARRATIVE_DELIVERY_RECIPES, PHYSICS_FEEL_RECIPES, CAMERA_JUICE_RECIPES,
  PROGRESSION_CURVE_RECIPES, WORLD_SCALE_RECIPES, SOUND_MIX_RECIPES, UI_DENSITY_RECIPES,
  ACCESSIBILITY_PRESET_RECIPES, PROCEDURAL_AUDIO_FOLEY_RECIPES, ANIMATION_STYLE_RECIPES, SCORING_STRUCTURE_RECIPES,
} from '../../engine/core/matrix-axes.ts';
export { suggestMatrixFromPrompt } from '../../engine/core/matrix-prompt.ts';
export { rollRandomMatrix } from '../../engine/matrix.ts';
export { composeGameBlueprint, listMatrixAxes } from '../../engine/core/matrix.ts';
export { buildControlsAndHowTo } from './matrix-copy.mjs';

import { ART_STYLE_IDS, ART_STYLE_RECIPES } from '../../engine/core/art-recipes.ts';
import {
  CAMERA_STYLE_IDS, CAMERA_STYLE_RECIPES, GENRE_IDS, GENRE_RECIPES,
  PLAY_STYLE_IDS, PLAY_STYLE_RECIPES, VIEWPORT_ORIENTATIONS,
} from '../../engine/core/genre-catalog.ts';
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
} from '../../engine/core/matrix-axes.ts';
import { listMatrixAxes } from '../../engine/core/matrix.ts';
import { buildControlsAndHowTo } from './matrix-copy.mjs';

/** Single-source descriptors for all 36 composable matrix CLI flags, blueprint keys, and game.json fields. */
export const MATRIX_AXIS_SPECS = Object.freeze([
  Object.freeze({ optKey: 'art', cliKey: 'art', flag: '--art', bpKey: 'art', metaKey: 'artStyle', label: 'Art Styles', allowed: ART_STYLE_IDS, code: 'INVALID_ART_STYLE' }),
  Object.freeze({ optKey: 'genreId', cliKey: 'genre-id', flag: '--genre-id', bpKey: 'genre', metaKey: 'genreId', label: 'Genres', allowed: GENRE_IDS, code: 'INVALID_GENRE_ID' }),
  Object.freeze({ optKey: 'play', cliKey: 'play', flag: '--play', bpKey: 'play', metaKey: 'playStyle', label: 'Play Styles', allowed: PLAY_STYLE_IDS, code: 'INVALID_PLAY_STYLE' }),
  Object.freeze({ optKey: 'camera', cliKey: 'camera', flag: '--camera', bpKey: 'camera', metaKey: 'cameraStyle', label: 'Cameras', allowed: CAMERA_STYLE_IDS, code: 'INVALID_CAMERA_STYLE' }),
  Object.freeze({ optKey: 'orientation', cliKey: 'orientation', flag: '--orientation', bpKey: 'orientation', metaKey: null, label: 'Orientations', allowed: VIEWPORT_ORIENTATIONS, code: 'INVALID_ORIENTATION' }),
  Object.freeze({ optKey: 'setting', cliKey: 'setting', flag: '--setting', bpKey: 'setting', metaKey: 'setting', label: 'Settings', allowed: SETTING_IDS, code: 'INVALID_SETTING' }),
  Object.freeze({ optKey: 'loop', cliKey: 'loop', flag: '--loop', bpKey: 'loop', metaKey: 'loopStyle', label: 'Progression Loops', allowed: LOOP_STYLE_IDS, code: 'INVALID_LOOP_STYLE' }),
  Object.freeze({ optKey: 'audio', cliKey: 'audio', flag: '--audio', bpKey: 'audio', metaKey: 'audioStyle', label: 'Audio Soundscapes', allowed: AUDIO_STYLE_IDS, code: 'INVALID_AUDIO_STYLE' }),
  Object.freeze({ optKey: 'physics', cliKey: 'physics', flag: '--physics', bpKey: 'physics', metaKey: 'physicsModel', label: 'Physics Models', allowed: PHYSICS_MODEL_IDS, code: 'INVALID_PHYSICS_MODEL' }),
  Object.freeze({ optKey: 'players', cliKey: 'players', flag: '--players', bpKey: 'players', metaKey: 'playerMode', label: 'Player Modes', allowed: PLAYER_MODE_IDS, code: 'INVALID_PLAYER_MODE' }),
  Object.freeze({ optKey: 'difficulty', cliKey: 'difficulty', flag: '--difficulty', bpKey: 'difficulty', metaKey: 'difficultyCurve', label: 'Difficulty Curves', allowed: DIFFICULTY_CURVE_IDS, code: 'INVALID_DIFFICULTY' }),
  Object.freeze({ optKey: 'worldGen', cliKey: 'world-gen', flag: '--world-gen', bpKey: 'worldGen', metaKey: 'worldGen', label: 'World Structures', allowed: WORLD_GEN_IDS, code: 'INVALID_WORLD_GEN' }),
  Object.freeze({ optKey: 'hudStyle', cliKey: 'hud-style', flag: '--hud-style', bpKey: 'hudStyle', metaKey: 'hudStyle', label: 'HUD & UI Styles', allowed: HUD_STYLE_IDS, code: 'INVALID_HUD_STYLE' }),
  Object.freeze({ optKey: 'tone', cliKey: 'tone', flag: '--tone', bpKey: 'tone', metaKey: 'tone', label: 'Narrative Tones', allowed: TONE_IDS, code: 'INVALID_TONE' }),
  Object.freeze({ optKey: 'lighting', cliKey: 'lighting', flag: '--lighting', bpKey: 'lightingMood', metaKey: 'lightingMood', label: 'Lighting Moods', allowed: LIGHTING_MOOD_IDS, code: 'INVALID_LIGHTING_MOOD' }),
  Object.freeze({ optKey: 'metaProg', cliKey: 'meta-prog', flag: '--meta-prog', bpKey: 'metaProgression', metaKey: 'metaProgression', label: 'Meta-Progressions', allowed: META_PROGRESSION_IDS, code: 'INVALID_META_PROGRESSION' }),
  Object.freeze({ optKey: 'pacing', cliKey: 'pacing', flag: '--pacing', bpKey: 'pacing', metaKey: 'pacing', label: 'Pacing Rhythms', allowed: PACING_IDS, code: 'INVALID_PACING' }),
  Object.freeze({ optKey: 'controls', cliKey: 'controls', flag: '--controls', bpKey: 'controlScheme', metaKey: 'controlScheme', label: 'Control Schemes', allowed: CONTROL_SCHEME_IDS, code: 'INVALID_CONTROL_SCHEME' }),
  Object.freeze({ optKey: 'palette', cliKey: 'palette', flag: '--palette', bpKey: 'colorPaletteMood', metaKey: 'colorPaletteMood', label: 'Color Palette Moods', allowed: COLOR_PALETTE_MOOD_IDS, code: 'INVALID_COLOR_PALETTE_MOOD' }),
  Object.freeze({ optKey: 'failState', cliKey: 'fail-state', flag: '--fail-state', bpKey: 'failStateStyle', metaKey: 'failStateStyle', label: 'Fail-State Styles', allowed: FAIL_STATE_STYLE_IDS, code: 'INVALID_FAIL_STATE_STYLE' }),
  Object.freeze({ optKey: 'combat', cliKey: 'combat', flag: '--combat', bpKey: 'combatStyle', metaKey: 'combatStyle', label: 'Combat Styles', allowed: COMBAT_STYLE_IDS, code: 'INVALID_COMBAT_STYLE' }),
  Object.freeze({ optKey: 'ai', cliKey: 'ai', flag: '--ai', bpKey: 'aiBehavior', metaKey: 'aiBehavior', label: 'AI Behaviors', allowed: AI_BEHAVIOR_IDS, code: 'INVALID_AI_BEHAVIOR' }),
  Object.freeze({ optKey: 'vfx', cliKey: 'vfx', flag: '--vfx', bpKey: 'vfxDensity', metaKey: 'vfxDensity', label: 'VFX Densities', allowed: VFX_DENSITY_IDS, code: 'INVALID_VFX_DENSITY' }),
  Object.freeze({ optKey: 'session', cliKey: 'session', flag: '--session', bpKey: 'sessionLength', metaKey: 'sessionLength', label: 'Session Lengths', allowed: SESSION_LENGTH_IDS, code: 'INVALID_SESSION_LENGTH' }),
  Object.freeze({ optKey: 'economy', cliKey: 'economy', flag: '--economy', bpKey: 'economyModel', metaKey: 'economyModel', label: 'Economy Models', allowed: ECONOMY_MODEL_IDS, code: 'INVALID_ECONOMY_MODEL' }),
  Object.freeze({ optKey: 'narrative', cliKey: 'narrative', flag: '--narrative', bpKey: 'narrativeDelivery', metaKey: 'narrativeDelivery', label: 'Narrative Deliveries', allowed: NARRATIVE_DELIVERY_IDS, code: 'INVALID_NARRATIVE_DELIVERY' }),
  Object.freeze({ optKey: 'feel', cliKey: 'feel', flag: '--feel', bpKey: 'physicsFeel', metaKey: 'physicsFeel', label: 'Physics Feels', allowed: PHYSICS_FEEL_IDS, code: 'INVALID_PHYSICS_FEEL' }),
  Object.freeze({ optKey: 'camJuice', cliKey: 'cam-juice', flag: '--cam-juice', bpKey: 'cameraJuice', metaKey: 'cameraJuice', label: 'Camera Juices', allowed: CAMERA_JUICE_IDS, code: 'INVALID_CAMERA_JUICE' }),
  Object.freeze({ optKey: 'progCurve', cliKey: 'prog-curve', flag: '--prog-curve', bpKey: 'progressionCurve', metaKey: 'progressionCurve', label: 'Progression Curves', allowed: PROGRESSION_CURVE_IDS, code: 'INVALID_PROGRESSION_CURVE' }),
  Object.freeze({ optKey: 'worldScale', cliKey: 'world-scale', flag: '--world-scale', bpKey: 'worldScale', metaKey: 'worldScale', label: 'World Scales', allowed: WORLD_SCALE_IDS, code: 'INVALID_WORLD_SCALE' }),
  Object.freeze({ optKey: 'soundMix', cliKey: 'sound-mix', flag: '--sound-mix', bpKey: 'soundMix', metaKey: 'soundMix', label: 'Sound Mixes', allowed: SOUND_MIX_IDS, code: 'INVALID_SOUND_MIX' }),
  Object.freeze({ optKey: 'uiDensity', cliKey: 'ui-density', flag: '--ui-density', bpKey: 'uiDensity', metaKey: 'uiDensity', label: 'UI Densities', allowed: UI_DENSITY_IDS, code: 'INVALID_UI_DENSITY' }),
  Object.freeze({ optKey: 'a11y', cliKey: 'a11y', flag: '--a11y', bpKey: 'accessibilityPreset', metaKey: 'accessibilityPreset', label: 'Accessibility Presets', allowed: ACCESSIBILITY_PRESET_IDS, code: 'INVALID_ACCESSIBILITY_PRESET' }),
  Object.freeze({ optKey: 'foley', cliKey: 'foley', flag: '--foley', bpKey: 'proceduralAudioFoley', metaKey: 'proceduralAudioFoley', label: 'Procedural Audio Foleys', allowed: PROCEDURAL_AUDIO_FOLEY_IDS, code: 'INVALID_PROCEDURAL_AUDIO_FOLEY' }),
  Object.freeze({ optKey: 'anim', cliKey: 'anim', flag: '--anim', bpKey: 'animationStyle', metaKey: 'animationStyle', label: 'Animation Styles', allowed: ANIMATION_STYLE_IDS, code: 'INVALID_ANIMATION_STYLE' }),
  Object.freeze({ optKey: 'scoring', cliKey: 'scoring', flag: '--scoring', bpKey: 'scoringStructure', metaKey: 'scoringStructure', label: 'Scoring Structures', allowed: SCORING_STRUCTURE_IDS, code: 'INVALID_SCORING_STRUCTURE' }),
]);

const EXTRA_META_KEYS = Object.freeze(['genreProfile', 'viewport']);

/** Pick all 36-axis matrix metadata fields (+ `genreProfile`, `viewport`) from a `game.json` object. */
export function pickMatrixMeta(obj, { includeNull = false } = {}) {
  const src = obj ?? {};
  const out = {};
  for (const spec of MATRIX_AXIS_SPECS) {
    if (!spec.metaKey) continue;
    if (src[spec.metaKey] !== undefined) out[spec.metaKey] = src[spec.metaKey];
    else if (includeNull) out[spec.metaKey] = null;
  }
  for (const k of EXTRA_META_KEYS) {
    if (src[k] !== undefined) out[k] = src[k];
    else if (includeNull) out[k] = null;
  }
  return out;
}

/** Map a `ComposedGameBlueprint` into its canonical `game.json` / `GameMeta` matrix field record. */
export function blueprintToMatrixMeta(bp) {
  const out = { genreProfile: bp.genreProfile };
  for (const spec of MATRIX_AXIS_SPECS) {
    if (spec.metaKey) out[spec.metaKey] = bp[spec.bpKey];
  }
  return out;
}

/** Generate a rich `DESIGN.md` brief with the 36-Axis Matrix, craft targets, primitives, and playbook. */
export function buildMatrixDesignMd({ slug, title, description, quality, target, blueprint: bp }) {
  const r = bp?.recipes ?? {};
  const artR = r.art ?? ART_STYLE_RECIPES[bp.art] ?? ART_STYLE_RECIPES.custom;
  const playR = r.play ?? PLAY_STYLE_RECIPES[bp.play] ?? PLAY_STYLE_RECIPES.custom;
  const camR = r.camera ?? CAMERA_STYLE_RECIPES[bp.camera] ?? CAMERA_STYLE_RECIPES.custom;
  const setR = r.setting ?? SETTING_RECIPES[bp.setting] ?? SETTING_RECIPES.custom;
  const loopR = r.loop ?? LOOP_STYLE_RECIPES[bp.loop] ?? LOOP_STYLE_RECIPES.custom;
  const audR = r.audio ?? AUDIO_STYLE_RECIPES[bp.audio] ?? AUDIO_STYLE_RECIPES.custom;
  const phyR = r.physics ?? PHYSICS_MODEL_RECIPES[bp.physics] ?? PHYSICS_MODEL_RECIPES.custom;
  const plyR = r.players ?? PLAYER_MODE_RECIPES[bp.players] ?? PLAYER_MODE_RECIPES.custom;
  const difR = r.difficulty ?? DIFFICULTY_CURVE_RECIPES[bp.difficulty] ?? DIFFICULTY_CURVE_RECIPES.custom;
  const wgnR = r.worldGen ?? WORLD_GEN_RECIPES[bp.worldGen] ?? WORLD_GEN_RECIPES.custom;
  const hudR = r.hudStyle ?? HUD_STYLE_RECIPES[bp.hudStyle] ?? HUD_STYLE_RECIPES.custom;
  const tonR = r.tone ?? TONE_RECIPES[bp.tone] ?? TONE_RECIPES.custom;
  const litR = r.lightingMood ?? LIGHTING_MOOD_RECIPES[bp.lightingMood] ?? LIGHTING_MOOD_RECIPES.custom;
  const metR = r.metaProgression ?? META_PROGRESSION_RECIPES[bp.metaProgression] ?? META_PROGRESSION_RECIPES.custom;
  const pacR = r.pacing ?? PACING_RECIPES[bp.pacing] ?? PACING_RECIPES.custom;
  const ctlR = r.controlScheme ?? CONTROL_SCHEME_RECIPES[bp.controlScheme] ?? CONTROL_SCHEME_RECIPES.custom;
  const palR = r.colorPaletteMood ?? COLOR_PALETTE_MOOD_RECIPES[bp.colorPaletteMood] ?? COLOR_PALETTE_MOOD_RECIPES['style-native'];
  const faiR = r.failStateStyle ?? FAIL_STATE_STYLE_RECIPES[bp.failStateStyle] ?? FAIL_STATE_STYLE_RECIPES.custom;
  const cmbR = r.combatStyle ?? COMBAT_STYLE_RECIPES[bp.combatStyle] ?? COMBAT_STYLE_RECIPES.custom;
  const aiR = r.aiBehavior ?? AI_BEHAVIOR_RECIPES[bp.aiBehavior] ?? AI_BEHAVIOR_RECIPES.custom;
  const vfxR = r.vfxDensity ?? VFX_DENSITY_RECIPES[bp.vfxDensity] ?? VFX_DENSITY_RECIPES.custom;
  const sesR = r.sessionLength ?? SESSION_LENGTH_RECIPES[bp.sessionLength] ?? SESSION_LENGTH_RECIPES.custom;
  const ecoR = r.economyModel ?? ECONOMY_MODEL_RECIPES[bp.economyModel] ?? ECONOMY_MODEL_RECIPES.custom;
  const narR = r.narrativeDelivery ?? NARRATIVE_DELIVERY_RECIPES[bp.narrativeDelivery] ?? NARRATIVE_DELIVERY_RECIPES.custom;
  const feeR = r.physicsFeel ?? PHYSICS_FEEL_RECIPES[bp.physicsFeel] ?? PHYSICS_FEEL_RECIPES.custom;
  const cjuR = r.cameraJuice ?? CAMERA_JUICE_RECIPES[bp.cameraJuice] ?? CAMERA_JUICE_RECIPES.custom;
  const prcR = r.progressionCurve ?? PROGRESSION_CURVE_RECIPES[bp.progressionCurve] ?? PROGRESSION_CURVE_RECIPES.custom;
  const wscR = r.worldScale ?? WORLD_SCALE_RECIPES[bp.worldScale] ?? WORLD_SCALE_RECIPES.custom;
  const smxR = r.soundMix ?? SOUND_MIX_RECIPES[bp.soundMix] ?? SOUND_MIX_RECIPES.custom;
  const uidR = r.uiDensity ?? UI_DENSITY_RECIPES[bp.uiDensity] ?? UI_DENSITY_RECIPES.custom;
  const a11yR = r.accessibilityPreset ?? ACCESSIBILITY_PRESET_RECIPES[bp.accessibilityPreset] ?? ACCESSIBILITY_PRESET_RECIPES.standard;
  const folR = r.proceduralAudioFoley ?? PROCEDURAL_AUDIO_FOLEY_RECIPES[bp.proceduralAudioFoley] ?? PROCEDURAL_AUDIO_FOLEY_RECIPES.custom;
  const aniR = r.animationStyle ?? ANIMATION_STYLE_RECIPES[bp.animationStyle] ?? ANIMATION_STYLE_RECIPES.custom;
  const scoR = r.scoringStructure ?? SCORING_STRUCTURE_RECIPES[bp.scoringStructure] ?? SCORING_STRUCTURE_RECIPES.custom;
  const craft = bp.craftTargets;
  const vp = bp.viewport;
  const { controls } = buildControlsAndHowTo(bp);
  const chk = (a, b) => (a === b ? 'x' : ' ');
  const expDelta = litR.exposureDelta >= 0 ? `+${litR.exposureDelta}` : `${litR.exposureDelta}`;
  return [
    `# ${title} (\`${slug}\`) — Game Design Brief`, '',
    '## 1. Identity & Gameplay Hook',
    `- **Title**: ${title} | **Quality**: \`${quality}\` | **Target**: \`${target}\` | **Playbook**: \`${bp.playbook}\``,
    `- **Gameplay Hook**: ${description}`, '',
    '## 2. 36-Axis Composable Universal Matrix',
    '| Axis | ID | Direction & Defaults |',
    '| :--- | :--- | :--- |',
    `| **1. Art Style** | \`${bp.art}\` | ${artR.label} (preset \`${bp.preset}\`, surface \`${artR.surfaceKind}\`, terrain \`${artR.terrain2dKind}\`) |`,
    `| **2. Genre** | \`${bp.genre}\` | ${bp.genreLabel} (profile \`${bp.genreProfile}\`) |`,
    `| **3. Play Style** | \`${bp.play}\` | ${playR.label} (touch \`${bp.touchLayout}\`, tick \`${bp.tickRate}Hz\`) |`,
    `| **4. Camera** | \`${bp.camera}\` | ${camR.label} (world plane \`${camR.worldPlane}\`) |`,
    `| **5. Renderer & Viewport** | \`${bp.mode}\` | ${vp.width}x${vp.height} (\`${bp.orientation}\`) |`,
    `| **6. Setting / Universe** | \`${bp.setting}\` | ${setR.label} — props: ${setR.propVocabulary.join(', ')} (${setR.lightingCue}) |`,
    `| **7. Progression Loop** | \`${bp.loop}\` | ${loopR.label} — ${loopR.winCondition} (${loopR.escalationCue}) |`,
    `| **8. Audio Soundscape** | \`${bp.audio}\` | ${audR.label} (music \`${bp.musicMood}\`, ${audR.bpm} BPM, SFX: ${audR.sfxPalette.join(', ')}) |`,
    `| **9. Physics / Sim Model** | \`${bp.physics}\` | ${phyR.label} (${phyR.primitives.join(', ')}) |`,
    `| **10. Player Structure** | \`${bp.players}\` | ${plyR.label} — ${plyR.botRole} |`,
    `| **11. Difficulty Curve** | \`${bp.difficulty}\` | ${difR.label} (telegraph \`>= ${difR.telegraphMinSec}s\`, hurtbox \`${difR.hurtboxScale}x\`, undo \`${difR.allowUndo}\`) — ${difR.pacingNote} |`,
    `| **12. World Structure** | \`${bp.worldGen}\` | ${wgnR.label} — ${wgnR.structureNote} |`,
    `| **13. HUD & UI Style** | \`${bp.hudStyle}\` | ${hudR.label} — ${hudR.layoutCue} (${hudR.borderTreatment}) |`,
    `| **14. Narrative Tone** | \`${bp.tone}\` | ${tonR.label} (juice \`${tonR.juiceScale}x\`) — ${tonR.copyVoice} |`,
    `| **15. Lighting Mood** | \`${bp.lightingMood}\` | ${litR.label} (exposure \`${expDelta}\`, key \`${litR.keyIntensityScale}x\`, fog \`${litR.fogDensityScale}x\`) |`,
    `| **16. Meta-Progression** | \`${bp.metaProgression}\` | ${metR.label} (save \`${metR.usesSaveStore}\`, keys: ${metR.persistKeys.join(', ')}) — ${metR.replayHook} |`,
    `| **17. Pacing Rhythm** | \`${bp.pacing}\` | ${pacR.label} (telegraph \`${pacR.telegraphScale}x\`, hitstop \`${pacR.hitstopScale}x\`, cadence \`${pacR.waveCadenceSec}s\`) — ${pacR.cadenceNote} |`,
    `| **18. Control Scheme** | \`${bp.controlScheme}\` | ${ctlR.label} (touch \`${ctlR.touchLayout}\`, one-handed \`${ctlR.oneHanded}\`) — ${ctlR.ergonomicsNote} |`,
    `| **19. Color Palette Mood** | \`${bp.colorPaletteMood}\` | ${palR.label} (high-contrast \`${palR.highContrast}\`, cvd-safe \`${palR.colorblindSafe}\`) — ${palR.harmonyNote} |`,
    `| **20. Fail-State Style** | \`${bp.failStateStyle}\` | ${faiR.label} (penalty \`${faiR.penaltyKind}\`, rewind \`${faiR.allowRewind}\`) — ${faiR.recoveryNote} |`,
    `| **21. Combat Style** | \`${bp.combatStyle}\` | ${cmbR.label} (telegraph \`>= ${cmbR.telegraphFloorSec}s\`, hitstop \`${cmbR.hitstopMs}ms\`) — ${cmbR.resolutionCue} |`,
    `| **22. AI Behavior** | \`${bp.aiBehavior}\` | ${aiR.label} (cadence \`${aiR.reactionCadenceSec}s\`, steering \`${aiR.usesSteering}\`, pathing \`${aiR.usesPathfinding}\`) — ${aiR.behaviorNote} |`,
    `| **23. VFX Density** | \`${bp.vfxDensity}\` | ${vfxR.label} (particles \`${vfxR.particleScale}x\`, flash \`${vfxR.flashScale}x\`, max \`${vfxR.maxParticlesHint}\`) — ${vfxR.densityNote} |`,
    `| **24. Session Length** | \`${bp.sessionLength}\` | ${sesR.label} (target \`${sesR.targetDurationSec}s\`, escalation \`${sesR.escalationMultiplier}x\`) — ${sesR.sessionSummary} |`,
    `| **25. Economy Model** | \`${bp.economyModel}\` | ${ecoR.label} (currency \`${ecoR.currencyLabel}\`, market \`${ecoR.usesMarket}\`) — ${ecoR.economyNote} |`,
    `| **26. Narrative Delivery** | \`${bp.narrativeDelivery}\` | ${narR.label} (dialogue \`${narR.usesDialogue}\`, codex \`${narR.usesCodex}\`, branching \`${narR.usesBranching}\`) — ${narR.deliveryNote} |`,
    `| **27. Physics Feel** | \`${bp.physicsFeel}\` | ${feeR.label} (accel \`${feeR.accelScale}x\`, friction \`${feeR.frictionScale}x\`, gravity \`${feeR.gravityScale}x\`) — ${feeR.feelNote} |`,
    `| **28. Camera Juice** | \`${bp.cameraJuice}\` | ${cjuR.label} (shake \`${cjuR.shakeScale}x\`, zoom \`${cjuR.zoomPunchScale}x\`, lookahead \`${cjuR.lookaheadScale}x\`) — ${cjuR.framingNote} |`,
    `| **29. Progression Curve** | \`${bp.progressionCurve}\` | ${prcR.label} (scale \`${prcR.powerScalePerWave}x/wave\`, sidegrades \`${prcR.usesSidegrades}\`, risk-curse \`${prcR.usesRiskCurse}\`) — ${prcR.curveNote} |`,
    `| **30. World Scale** | \`${bp.worldScale}\` | ${wscR.label} (span \`${wscR.viewportScreensSpan}x\`, pan \`${wscR.usesCameraPan}\`, minimap \`${wscR.usesMinimap}\`) — ${wscR.scaleNote} |`,
    `| **31. Sound Mix** | \`${bp.soundMix}\` | ${smxR.label} (sfx \`${smxR.sfxVolume}\`, music \`${smxR.musicVolume}\`, musicOn \`${smxR.musicEnabled}\`) — ${smxR.mixNote} |`,
    `| **32. UI Density** | \`${bp.uiDensity}\` | ${uidR.label} (hud \`${uidR.hudScale}x\`, font \`${uidR.fontScale}x\`, touch \`>= ${uidR.minTouchPx}px\`) — ${uidR.densityNote} |`,
    `| **33. Accessibility Preset** | \`${bp.accessibilityPreset}\` | ${a11yR.label} (reducedMotion \`${a11yR.reducedMotion}\`, zeroFlash \`${a11yR.zeroFlashing}\`, speed \`${a11yR.simSpeedScale}x\`) — ${a11yR.a11yNote} |`,
    `| **34. Procedural Audio Foley** | \`${bp.proceduralAudioFoley}\` | ${folR.label} (pitch \`${folR.pitchScale}x\`, lp \`${folR.lowpassHz}Hz\`, gain \`${folR.gainScale}x\`) — ${folR.foleyNote} |`,
    `| **35. Animation Style** | \`${bp.animationStyle}\` | ${aniR.label} (stepFps \`${aniR.stepQuantizeFps}\`, squash \`${aniR.squashScale}x\`, tween \`${aniR.tweenSpeedScale}x\`) — ${aniR.animNote} |`,
    `| **36. Scoring Structure** | \`${bp.scoringStructure}\` | ${scoR.label} (score \`${scoR.showsNumericScore}\`, parStars \`${scoR.showsParStars}\`, medals \`${scoR.showsMedalGrade}\`) — ${scoR.scoringNote} |`, '',
    '## 3. Craft Targets & Recommended `@engine` Primitives',
    `- **Focal Scale**: \`>= ${craft.minFocalPx}px\` | **Depth Layers**: \`>= ${craft.minDepthLayers}\` | **Pixel Art**: \`${craft.pixelArt}\``,
    `- **Bloom Budget**: \`strength <= ${craft.bloomStrength}\`, \`threshold >= ${craft.bloomThreshold}\``,
    `- **Engine Primitives**: ${bp.enginePrimitives.map((p) => `\`${p}\``).join(', ')}`,
    ...(bp.mode === 'custom' ? [] : [
      '- Play [OpenVFX](../../docs/OPENVFX.md) effects through `stage.vfx` in the renderer. Import custom definitions from `@engine/vfx`.',
    ]), '',
    '## 4. Quality & Scope Checklists',
    `- [${chk(quality, 'prototype')}] **Prototype**: Playable core loop, deterministic state, basic HUD, passes \`audit.mjs\` + \`sim.mjs\`.`,
    `- [${chk(quality, 'polished')}] **Polished**: Bespoke \`mountHud\`, \`?scene=gallery\` proof, layered depth, juice & audio, 20-stage \`review.mjs\` + blind \`opengames-critic\`.`,
    `- [${chk(quality, 'flagship')}] **Flagship**: Studio Blender \`.glb.gz\` / lit sprite sheets, custom PBR shaders, \`tour.mjs\`, 60 FPS \`QualityGovernor\`, blind \`opengames-critic\`.`,
    `- [${chk(target, 'demo')}] **Demo (Stage 1 — Gate 1 Slice)**: Complete 3-10 minute escalating slice with verified \`dist/index.html\`.`,
    `- [${chk(target, 'alpha')}] **Alpha (Multi-World Core)**: \`src/content/\` registry, >= 2 \`dev.tour\` stops, 5-seed \`sim.mjs\` sweep, <= 18MB (30MB flagship).`,
    `- [${chk(target, 'beta')}] **Beta (Full Campaign + Save + i18n)**: Versioned \`SaveStore\` (\`src/persistence.ts\`), >= 2 locales, >= 3 \`dev.tour\` stops, 10-seed sweep.`,
    `- [${chk(target, 'pre-release')}] **Pre-Release (RC Gate)**: Portal-ready metadata, 0 audit warnings, 20-seed sweep, \`tour.mjs\`, \`pack.mjs\`, and fresh blind \`opengames-critic\`.`,
    `- [${chk(target, 'production')}] **Production (Full Release Alias)**: Complete Stages 1-4 release package (\`stage: "release"\`, 20-seed / 100-seed sweep, \`tour.mjs\`, \`pack.mjs\`).`, '',
    '## 5. Controls & Pure Simulation Invariants',
    ...controls.map((c) => `- **${c.action}**: \`${c.keys}\``),
    '- **Pure Simulation**: Zero `Math.random`, wall clocks, or DOM globals inside `src/sim/` and `src/content/`; all randomness flows through `ctx.rng`.', '',
  ].join('\n');
}

/** Format a compact human-readable summary of all 36 matrix axes for `--list-matrix`. */
export function formatMatrixSummary() {
  const axes = listMatrixAxes();
  const lines = ['OpenGames Universal 36-Axis Game Matrix:'];
  MATRIX_AXIS_SPECS.forEach((spec, idx) => {
    const num = idx + 1;
    if (spec.optKey === 'orientation') {
      lines.push(`  ${num}. Render Modes (${axes.renderModes.length}) x ${spec.label} (${spec.allowed.length}): ${axes.renderModes.join(', ')} | ${spec.allowed.join(', ')}`);
    } else {
      lines.push(`  ${num}. ${spec.label} (${spec.allowed.length}): ${spec.allowed.join(', ')}`);
    }
  });
  return lines.join('\n');
}
