import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as THREE from 'three';

import {
  ART_STYLE_IDS, ART_STYLE_RECIPES, getArtStyleRecipe, isArtStyleId, resolveArtThemeOverrides,
} from './art-recipes.ts';
import {
  CAMERA_STYLE_IDS, CAMERA_STYLE_RECIPES, GENRE_IDS, GENRE_RECIPES,
  PLAY_STYLE_IDS, PLAY_STYLE_RECIPES, VIEWPORT_ORIENTATIONS,
  isCameraStyleId, isGenreId, isPlayStyleId, isViewportOrientation,
} from './genre-catalog.ts';
import {
  ACCESSIBILITY_PRESET_IDS, ACCESSIBILITY_PRESET_RECIPES, AI_BEHAVIOR_IDS, AI_BEHAVIOR_RECIPES,
  ANIMATION_STYLE_IDS, ANIMATION_STYLE_RECIPES, AUDIO_STYLE_IDS, AUDIO_STYLE_RECIPES,
  CAMERA_JUICE_IDS, CAMERA_JUICE_RECIPES, COLOR_PALETTE_MOOD_IDS, COLOR_PALETTE_MOOD_RECIPES,
  COMBAT_STYLE_IDS, COMBAT_STYLE_RECIPES, CONTROL_SCHEME_IDS, CONTROL_SCHEME_RECIPES,
  DIFFICULTY_CURVE_IDS, ECONOMY_MODEL_IDS, ECONOMY_MODEL_RECIPES,
  FAIL_STATE_STYLE_IDS, FAIL_STATE_STYLE_RECIPES, HUD_STYLE_IDS,
  LIGHTING_MOOD_IDS, LIGHTING_MOOD_RECIPES, LOOP_STYLE_IDS,
  META_PROGRESSION_IDS, META_PROGRESSION_RECIPES, NARRATIVE_DELIVERY_IDS, NARRATIVE_DELIVERY_RECIPES,
  PACING_IDS, PACING_RECIPES, PHYSICS_FEEL_IDS, PHYSICS_FEEL_RECIPES,
  PHYSICS_MODEL_IDS, PHYSICS_MODEL_RECIPES, PLAYER_MODE_IDS,
  PROCEDURAL_AUDIO_FOLEY_IDS, PROCEDURAL_AUDIO_FOLEY_RECIPES,
  PROGRESSION_CURVE_IDS, PROGRESSION_CURVE_RECIPES, SCORING_STRUCTURE_IDS, SCORING_STRUCTURE_RECIPES,
  SESSION_LENGTH_IDS, SESSION_LENGTH_RECIPES, SETTING_IDS, SETTING_RECIPES,
  SOUND_MIX_IDS, SOUND_MIX_RECIPES, TONE_IDS, TONE_RECIPES,
  UI_DENSITY_IDS, UI_DENSITY_RECIPES, VFX_DENSITY_IDS, VFX_DENSITY_RECIPES,
  WORLD_GEN_IDS, WORLD_SCALE_IDS, WORLD_SCALE_RECIPES,
  getAccessibilityPresetRecipe, getAiBehaviorRecipe, getAnimationStyleRecipe, getCameraJuiceRecipe,
  getColorPaletteMoodRecipe, getCombatStyleRecipe, getControlSchemeRecipe, getEconomyModelRecipe,
  getFailStateStyleRecipe, getLightingMoodRecipe, getMetaProgressionRecipe, getNarrativeDeliveryRecipe,
  getPacingRecipe, getPhysicsFeelRecipe, getProceduralAudioFoleyRecipe, getProgressionCurveRecipe,
  getScoringStructureRecipe, getSessionLengthRecipe, getSoundMixRecipe, getUiDensityRecipe,
  getVfxDensityRecipe, getWorldScaleRecipe,
  isAccessibilityPresetId, isAiBehaviorId, isAnimationStyleId, isCameraJuiceId, isColorPaletteMoodId,
  isCombatStyleId, isControlSchemeId, isEconomyModelId, isFailStateStyleId, isLightingMoodId,
  isMetaProgressionId, isNarrativeDeliveryId, isPacingId, isPhysicsFeelId, isProceduralAudioFoleyId,
  isProgressionCurveId, isScoringStructureId, isSessionLengthId, isSoundMixId, isUiDensityId,
  isVfxDensityId, isWorldScaleId,
} from './matrix-axes.ts';
import {
  getRuntimeAccessibilityPreset, getRuntimeAiBehavior, getRuntimeAnimationStyle, getRuntimeAudioStyle,
  getRuntimeCameraJuice, getRuntimeColorPaletteMood, getRuntimeCombatStyle, getRuntimeControlScheme,
  getRuntimeEconomyModel, getRuntimeFailStateStyle, getRuntimeLightingMood, getRuntimeMetaDefaults,
  getRuntimeNarrativeDelivery, getRuntimePacing, getRuntimePhysicsFeel, getRuntimeProceduralAudioFoley,
  getRuntimeProgressionCurve, getRuntimeScoringStructure, getRuntimeSessionLength, getRuntimeSoundMix,
  getRuntimeToneScale, getRuntimeUiDensity, getRuntimeVfxDensity, getRuntimeWorldScale,
  isAudioStyleId, isHudStyleId, isToneId, resolveTelegraphSec,
} from './runtime-recipes.ts';
import { composeGameBlueprint, listMatrixAxes } from './matrix.ts';
import { getPalette2DForArtStyle } from '../render2d/palettes.ts';
import { applyArtStyle3D, getPreset3DConfigForArtStyle, PRESET_RIG_NAME } from '../render3d/presets3d.ts';

test('catalog cardinalities, uniqueness, type guards, and listMatrixAxes match across all 36 axes', () => {
  assert.equal(ART_STYLE_IDS.length, 100);
  assert.equal(new Set(ART_STYLE_IDS).size, 100);
  assert.equal(GENRE_IDS.length, 100);
  assert.equal(new Set(GENRE_IDS).size, 100);
  assert.equal(PLAY_STYLE_IDS.length, 40);
  assert.equal(new Set(PLAY_STYLE_IDS).size, 40);
  assert.equal(CAMERA_STYLE_IDS.length, 32);
  assert.equal(new Set(CAMERA_STYLE_IDS).size, 32);
  assert.equal(SETTING_IDS.length, 58);
  assert.equal(new Set(SETTING_IDS).size, 58);
  assert.equal(LOOP_STYLE_IDS.length, 35);
  assert.equal(new Set(LOOP_STYLE_IDS).size, 35);
  assert.equal(AUDIO_STYLE_IDS.length, 45);
  assert.equal(new Set(AUDIO_STYLE_IDS).size, 45);
  assert.equal(PHYSICS_MODEL_IDS.length, 37);
  assert.equal(new Set(PHYSICS_MODEL_IDS).size, 37);
  assert.equal(PLAYER_MODE_IDS.length, 19);
  assert.equal(new Set(PLAYER_MODE_IDS).size, 19);
  assert.equal(DIFFICULTY_CURVE_IDS.length, 18);
  assert.equal(new Set(DIFFICULTY_CURVE_IDS).size, 18);
  assert.equal(WORLD_GEN_IDS.length, 24);
  assert.equal(new Set(WORLD_GEN_IDS).size, 24);
  assert.equal(HUD_STYLE_IDS.length, 36);
  assert.equal(new Set(HUD_STYLE_IDS).size, 36);
  assert.equal(TONE_IDS.length, 28);
  assert.equal(new Set(TONE_IDS).size, 28);
  assert.equal(LIGHTING_MOOD_IDS.length, 32);
  assert.equal(new Set(LIGHTING_MOOD_IDS).size, 32);
  assert.equal(META_PROGRESSION_IDS.length, 28);
  assert.equal(new Set(META_PROGRESSION_IDS).size, 28);
  assert.equal(PACING_IDS.length, 12);
  assert.equal(new Set(PACING_IDS).size, 12);
  assert.equal(CONTROL_SCHEME_IDS.length, 13);
  assert.equal(new Set(CONTROL_SCHEME_IDS).size, 13);
  assert.equal(COLOR_PALETTE_MOOD_IDS.length, 15);
  assert.equal(new Set(COLOR_PALETTE_MOOD_IDS).size, 15);
  assert.equal(FAIL_STATE_STYLE_IDS.length, 12);
  assert.equal(new Set(FAIL_STATE_STYLE_IDS).size, 12);
  assert.equal(COMBAT_STYLE_IDS.length, 11);
  assert.equal(new Set(COMBAT_STYLE_IDS).size, 11);
  assert.equal(AI_BEHAVIOR_IDS.length, 11);
  assert.equal(new Set(AI_BEHAVIOR_IDS).size, 11);
  assert.equal(VFX_DENSITY_IDS.length, 8);
  assert.equal(new Set(VFX_DENSITY_IDS).size, 8);
  assert.equal(SESSION_LENGTH_IDS.length, 8);
  assert.equal(new Set(SESSION_LENGTH_IDS).size, 8);
  assert.equal(ECONOMY_MODEL_IDS.length, 10);
  assert.equal(new Set(ECONOMY_MODEL_IDS).size, 10);
  assert.equal(NARRATIVE_DELIVERY_IDS.length, 9);
  assert.equal(new Set(NARRATIVE_DELIVERY_IDS).size, 9);
  assert.equal(PHYSICS_FEEL_IDS.length, 9);
  assert.equal(new Set(PHYSICS_FEEL_IDS).size, 9);
  assert.equal(CAMERA_JUICE_IDS.length, 8);
  assert.equal(new Set(CAMERA_JUICE_IDS).size, 8);
  assert.equal(PROGRESSION_CURVE_IDS.length, 9);
  assert.equal(new Set(PROGRESSION_CURVE_IDS).size, 9);
  assert.equal(WORLD_SCALE_IDS.length, 8);
  assert.equal(new Set(WORLD_SCALE_IDS).size, 8);
  assert.equal(SOUND_MIX_IDS.length, 8);
  assert.equal(new Set(SOUND_MIX_IDS).size, 8);
  assert.equal(UI_DENSITY_IDS.length, 8);
  assert.equal(new Set(UI_DENSITY_IDS).size, 8);
  assert.equal(ACCESSIBILITY_PRESET_IDS.length, 9);
  assert.equal(new Set(ACCESSIBILITY_PRESET_IDS).size, 9);
  assert.equal(PROCEDURAL_AUDIO_FOLEY_IDS.length, 8);
  assert.equal(new Set(PROCEDURAL_AUDIO_FOLEY_IDS).size, 8);
  assert.equal(ANIMATION_STYLE_IDS.length, 9);
  assert.equal(new Set(ANIMATION_STYLE_IDS).size, 9);
  assert.equal(SCORING_STRUCTURE_IDS.length, 9);
  assert.equal(new Set(SCORING_STRUCTURE_IDS).size, 9);
  assert.equal(VIEWPORT_ORIENTATIONS.length, 3);

  const axes = listMatrixAxes();
  assert.deepEqual(axes.artStyles, ART_STYLE_IDS);
  assert.deepEqual(axes.genres, GENRE_IDS);
  assert.deepEqual(axes.playStyles, PLAY_STYLE_IDS);
  assert.deepEqual(axes.cameraStyles, CAMERA_STYLE_IDS);
  assert.deepEqual(axes.settings, SETTING_IDS);
  assert.deepEqual(axes.loopStyles, LOOP_STYLE_IDS);
  assert.deepEqual(axes.audioStyles, AUDIO_STYLE_IDS);
  assert.deepEqual(axes.physicsModels, PHYSICS_MODEL_IDS);
  assert.deepEqual(axes.playerModes, PLAYER_MODE_IDS);
  assert.deepEqual(axes.difficultyCurves, DIFFICULTY_CURVE_IDS);
  assert.deepEqual(axes.worldGens, WORLD_GEN_IDS);
  assert.deepEqual(axes.hudStyles, HUD_STYLE_IDS);
  assert.deepEqual(axes.tones, TONE_IDS);
  assert.deepEqual(axes.lightingMoods, LIGHTING_MOOD_IDS);
  assert.deepEqual(axes.metaProgressions, META_PROGRESSION_IDS);
  assert.deepEqual(axes.pacings, PACING_IDS);
  assert.deepEqual(axes.controlSchemes, CONTROL_SCHEME_IDS);
  assert.deepEqual(axes.colorPaletteMoods, COLOR_PALETTE_MOOD_IDS);
  assert.deepEqual(axes.failStateStyles, FAIL_STATE_STYLE_IDS);
  assert.deepEqual(axes.combatStyles, COMBAT_STYLE_IDS);
  assert.deepEqual(axes.aiBehaviors, AI_BEHAVIOR_IDS);
  assert.deepEqual(axes.vfxDensities, VFX_DENSITY_IDS);
  assert.deepEqual(axes.sessionLengths, SESSION_LENGTH_IDS);
  assert.deepEqual(axes.economyModels, ECONOMY_MODEL_IDS);
  assert.deepEqual(axes.narrativeDeliveries, NARRATIVE_DELIVERY_IDS);
  assert.deepEqual(axes.physicsFeels, PHYSICS_FEEL_IDS);
  assert.deepEqual(axes.cameraJuices, CAMERA_JUICE_IDS);
  assert.deepEqual(axes.progressionCurves, PROGRESSION_CURVE_IDS);
  assert.deepEqual(axes.worldScales, WORLD_SCALE_IDS);
  assert.deepEqual(axes.soundMixes, SOUND_MIX_IDS);
  assert.deepEqual(axes.uiDensities, UI_DENSITY_IDS);
  assert.deepEqual(axes.accessibilityPresets, ACCESSIBILITY_PRESET_IDS);
  assert.deepEqual(axes.proceduralAudioFoleys, PROCEDURAL_AUDIO_FOLEY_IDS);
  assert.deepEqual(axes.animationStyles, ANIMATION_STYLE_IDS);
  assert.deepEqual(axes.scoringStructures, SCORING_STRUCTURE_IDS);
  assert.deepEqual(axes.orientations, VIEWPORT_ORIENTATIONS);
  assert.deepEqual(axes.renderModes, ['2d', '3d', 'canvas2d', 'custom']);

  for (const id of ART_STYLE_IDS) {
    assert.equal(isArtStyleId(id), true);
    const r = ART_STYLE_RECIPES[id];
    assert.equal(r.id, id);
    assert.ok(r.label.length > 0);
    assert.ok(r.backdropPreset.length > 0);
    assert.ok(r.grainAmount >= 0 && r.grainAmount <= 0.5);
    assert.ok([0, 2, 4, 32].includes(r.ditherSteps));
  }
  assert.equal(isArtStyleId('not-a-style'), false);
  assert.equal(isArtStyleId(undefined), false);
  assert.equal(getArtStyleRecipe('not-a-style').id, 'custom');

  for (const id of PLAY_STYLE_IDS) {
    assert.equal(isPlayStyleId(id), true);
    assert.equal(PLAY_STYLE_RECIPES[id].id, id);
    assert.ok(PLAY_STYLE_RECIPES[id].inputs.length > 0);
  }
  assert.equal(isPlayStyleId('nope'), false);

  for (const id of CAMERA_STYLE_IDS) {
    assert.equal(isCameraStyleId(id), true);
    assert.equal(CAMERA_STYLE_RECIPES[id].id, id);
    assert.ok(CAMERA_STYLE_RECIPES[id].recommendedModes.length > 0);
  }
  assert.equal(isCameraStyleId('nope'), false);

  for (const id of VIEWPORT_ORIENTATIONS) {
    assert.equal(isViewportOrientation(id), true);
  }
  assert.equal(isViewportOrientation('diagonal'), false);

  for (const id of GENRE_IDS) {
    assert.equal(isGenreId(id), true);
    const g = GENRE_RECIPES[id];
    assert.equal(g.id, id);
    assert.equal(isArtStyleId(g.defaultArtStyle), true);
    assert.equal(isPlayStyleId(g.defaultPlayStyle), true);
    assert.equal(isCameraStyleId(g.defaultCamera), true);
    assert.equal(isViewportOrientation(g.defaultOrientation), true);
    assert.ok(g.playbook.startsWith('docs/'));
    assert.ok(g.enginePrimitives.length > 0);
    const bp = composeGameBlueprint({ genre: id });
    if (bp.mode !== 'custom') assert.ok(bp.enginePrimitives.includes('StageVfx'), id);
    for (const legacy of ['ParticleSystem2D', 'createCanvas2DFx', 'createBurstParticles3D', 'createTrailRibbon3D']) {
      assert.ok(!bp.enginePrimitives.includes(legacy), `Genre ${id} still recommends ${legacy}`);
    }
    assert.equal(g.enginePrimitives.includes('overlapCircleCircle2D'), false, `Genre ${id} references removed overlapCircleCircle2D`);
  }
  for (const id of PHYSICS_MODEL_IDS) {
    assert.equal(
      PHYSICS_MODEL_RECIPES[id].primitives.includes('overlapCircleCircle2D'),
      false,
      `Physics ${id} references removed overlapCircleCircle2D`,
    );
  }
  assert.equal(isGenreId('unknown-genre'), false);
});

test('runtime-recipes.ts and runtime-recipes-ext.ts maintain strict zero-value-import isolation from heavy matrix catalogs', () => {
  const forbidden = /(?:^|\n)\s*import(?!\s+type\b)[^;\n]*['"]\.\/(?:matrix-axes(?:-ext|-adv|-ops)?|genre-catalog|matrix|matrix-prompt(?:-rules(?:-ext)?)?)\.ts['"]/;
  const anyCatalogRef = /['"]\.\/(?:matrix-axes(?:-ext|-adv|-ops)?|genre-catalog|matrix|matrix-prompt(?:-rules(?:-ext)?)?)\.ts['"]/;
  for (const file of ['runtime-recipes.ts', 'runtime-recipes-ext.ts']) {
    const src = fs.readFileSync(path.join(import.meta.dirname, file), 'utf8');
    assert.equal(forbidden.test(src), false, `${file} must NOT value-import matrix catalogs`);
    assert.equal(anyCatalogRef.test(src), false, `${file} should not import heavy catalog modules at all`);
  }
});

test('all 100 art styles enforce studio bloom rubric bounds and fixed surface/terrain/pbr mappings', () => {
  for (const id of ART_STYLE_IDS) {
    const recipe = ART_STYLE_RECIPES[id];
    assert.ok(recipe.bloomStrength >= 0 && recipe.bloomStrength <= 0.26, `${id} bloomStrength out of bounds: ${recipe.bloomStrength}`);
    if (recipe.bloomStrength > 0) {
      assert.ok(recipe.bloomThreshold >= 0.88 && recipe.bloomThreshold <= 1.0, `${id} bloomThreshold out of bounds: ${recipe.bloomThreshold}`);
    }

    const pal2d = getPalette2DForArtStyle(id);
    assert.equal(pal2d.id, recipe.basePreset);
    assert.equal(pal2d.gridAlpha, 0);
    assert.ok(pal2d.bloomIntensity >= 0 && pal2d.bloomIntensity <= 0.26, `${id} 2D bloomIntensity out of bounds`);
    assert.ok(pal2d.bloomThreshold >= 0.88 && pal2d.bloomThreshold <= 1.0, `${id} 2D bloomThreshold out of bounds`);

    const cfg3d = getPreset3DConfigForArtStyle(id);
    assert.ok(cfg3d.bloomStrength >= 0 && cfg3d.bloomStrength <= 0.26, `${id} 3D bloomStrength out of bounds`);
    assert.ok(cfg3d.bloomThreshold >= 0.88 && cfg3d.bloomThreshold <= 1.0, `${id} 3D bloomThreshold out of bounds`);
  }

  assert.equal(ART_STYLE_RECIPES['hand-painted-parchment'].terrain2dKind, 'paper-grain');
  assert.equal(ART_STYLE_RECIPES['hand-painted-parchment'].pbrGroundKind, 'terracotta-clay');
  assert.equal(ART_STYLE_RECIPES['lowpoly-clay'].pbrGroundKind, 'terracotta-clay');
  assert.equal(ART_STYLE_RECIPES['minimalist-bauhaus'].terrain2dKind, 'blueprint-grid');
  assert.equal(ART_STYLE_RECIPES['minimalist-bauhaus'].pbrGroundKind, 'drafting-grid');
  assert.equal(ART_STYLE_RECIPES['ink-cel-manga'].terrain2dKind, 'halftone-paper');
  assert.equal(ART_STYLE_RECIPES['ink-cel-manga'].pbrGroundKind, 'terracotta-clay');
  assert.equal(SETTING_RECIPES['underwater-abyss'].defaultArtStyle, 'bioluminescent-abyss');
  assert.equal(SETTING_RECIPES['steampunk-clockwork'].defaultArtStyle, 'steampunk-brass');
});

test('runtime-recipes helpers stay in sync with matrix-axes, matrix-axes-ext, matrix-axes-adv & matrix-axes-ops across Axes 8-36', () => {
  for (const id of AUDIO_STYLE_IDS) {
    assert.equal(isAudioStyleId(id), true);
    const rt = getRuntimeAudioStyle(id);
    const full = AUDIO_STYLE_RECIPES[id];
    assert.equal(rt.musicMood, full.musicMood);
    assert.equal(rt.bpm, full.bpm);
    assert.equal(rt.timbre, full.timbre);
    assert.deepEqual(rt.scaleHz, full.scaleHz);
    assert.deepEqual(rt.sfxPalette, full.sfxPalette);
    assert.ok(rt.sfxPalette.length > 0);
  }
  for (const id of TONE_IDS) {
    assert.equal(isToneId(id), true);
    assert.equal(getRuntimeToneScale(id), TONE_RECIPES[id].juiceScale);
  }
  for (const id of HUD_STYLE_IDS) {
    assert.equal(isHudStyleId(id), true);
  }
  for (const id of LIGHTING_MOOD_IDS) {
    assert.equal(isLightingMoodId(id), true);
    const rt = getRuntimeLightingMood(id);
    const full = getLightingMoodRecipe(id);
    assert.equal(rt.keyTintHex, full.keyTintHex);
    assert.equal(rt.ambient2dAlpha, full.ambient2dAlpha);
    assert.equal(LIGHTING_MOOD_RECIPES[id].id, id);
  }
  for (const id of META_PROGRESSION_IDS) {
    assert.equal(isMetaProgressionId(id), true);
    const rt = getRuntimeMetaDefaults(id);
    const full = getMetaProgressionRecipe(id);
    assert.deepEqual(rt.persistKeys, full.persistKeys);
    assert.equal(rt.usesSaveStore, full.usesSaveStore);
    assert.equal(META_PROGRESSION_RECIPES[id].id, id);
  }
  for (const id of PACING_IDS) {
    assert.equal(isPacingId(id), true);
    const rt = getRuntimePacing(id);
    const full = getPacingRecipe(id);
    assert.equal(rt.telegraphScale, full.telegraphScale);
    assert.equal(PACING_RECIPES[id].id, id);
    assert.ok(resolveTelegraphSec(0.45, id) >= 0.5, `resolveTelegraphSec must enforce >=0.50s floor for ${id}`);
  }
  assert.equal(resolveTelegraphSec(0.5, 'frantic-bullethell'), 0.5);
  assert.equal(resolveTelegraphSec(0.6, 'zen-meditative'), 0.84);

  for (const id of CONTROL_SCHEME_IDS) {
    assert.equal(isControlSchemeId(id), true);
    const rt = getRuntimeControlScheme(id);
    const full = getControlSchemeRecipe(id);
    assert.equal(rt.touchLayout, full.touchLayout);
    assert.equal(CONTROL_SCHEME_RECIPES[id].id, id);
  }
  for (const id of COLOR_PALETTE_MOOD_IDS) {
    assert.equal(isColorPaletteMoodId(id), true);
    const rt = getRuntimeColorPaletteMood(id);
    const full = getColorPaletteMoodRecipe(id);
    assert.deepEqual(rt.swatchesHex, full.swatchesHex);
    assert.equal(COLOR_PALETTE_MOOD_RECIPES[id].id, id);
  }
  assert.equal(getRuntimeColorPaletteMood('style-native').passthrough, true);
  assert.equal(getRuntimeColorPaletteMood('custom').passthrough, true);
  assert.deepEqual(getRuntimeColorPaletteMood('colorblind-okabe-ito').swatchesHex, [
    '#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#D55E00', '#CC79A7',
  ]);
  assert.equal(getRuntimeColorPaletteMood('high-contrast-accessible').highContrast, true);
  assert.equal(getRuntimeColorPaletteMood('colorblind-deuteranopia-safe').colorblindSafe, true);

  for (const id of FAIL_STATE_STYLE_IDS) {
    assert.equal(isFailStateStyleId(id), true);
    const rt = getRuntimeFailStateStyle(id);
    const full = getFailStateStyleRecipe(id);
    assert.equal(rt.allowRewind, full.allowRewind);
    assert.equal(FAIL_STATE_STYLE_RECIPES[id].id, id);
  }
  for (const id of COMBAT_STYLE_IDS) {
    assert.equal(isCombatStyleId(id), true);
    const rt = getRuntimeCombatStyle(id);
    const full = getCombatStyleRecipe(id);
    assert.equal(rt.telegraphFloorSec, full.telegraphFloorSec);
    assert.ok(rt.telegraphFloorSec >= 0.5);
    assert.equal(COMBAT_STYLE_RECIPES[id].id, id);
  }
  for (const id of AI_BEHAVIOR_IDS) {
    assert.equal(isAiBehaviorId(id), true);
    const rt = getRuntimeAiBehavior(id);
    const full = getAiBehaviorRecipe(id);
    assert.equal(rt.usesSteering, full.usesSteering);
    assert.equal(rt.usesDirector, full.usesDirector);
    assert.equal(AI_BEHAVIOR_RECIPES[id].id, id);
  }
  for (const id of VFX_DENSITY_IDS) {
    assert.equal(isVfxDensityId(id), true);
    const rt = getRuntimeVfxDensity(id);
    const full = getVfxDensityRecipe(id);
    assert.equal(rt.particleScale, full.particleScale);
    assert.equal(rt.maxParticlesHint, full.maxParticlesHint);
    assert.equal(VFX_DENSITY_RECIPES[id].id, id);
  }
  for (const id of SESSION_LENGTH_IDS) {
    assert.equal(isSessionLengthId(id), true);
    const rt = getRuntimeSessionLength(id);
    const full = getSessionLengthRecipe(id);
    assert.equal(rt.targetDurationSec, full.targetDurationSec);
    assert.equal(rt.escalationMultiplier, full.escalationMultiplier);
    assert.equal(SESSION_LENGTH_RECIPES[id].id, id);
  }
  for (const id of ECONOMY_MODEL_IDS) {
    assert.equal(isEconomyModelId(id), true);
    const rt = getRuntimeEconomyModel(id);
    const full = getEconomyModelRecipe(id);
    assert.equal(rt.usesCurrency, full.usesCurrency);
    assert.equal(rt.usesMarket, full.usesMarket);
    assert.equal(ECONOMY_MODEL_RECIPES[id].id, id);
  }
  for (const id of NARRATIVE_DELIVERY_IDS) {
    assert.equal(isNarrativeDeliveryId(id), true);
    const rt = getRuntimeNarrativeDelivery(id);
    const full = getNarrativeDeliveryRecipe(id);
    assert.equal(rt.usesDialogue, full.usesDialogue);
    assert.equal(rt.usesCodex, full.usesCodex);
    assert.equal(NARRATIVE_DELIVERY_RECIPES[id].id, id);
  }
  for (const id of PHYSICS_FEEL_IDS) {
    assert.equal(isPhysicsFeelId(id), true);
    const rt = getRuntimePhysicsFeel(id);
    const full = getPhysicsFeelRecipe(id);
    assert.equal(rt.accelScale, full.accelScale);
    assert.equal(rt.gravityScale, full.gravityScale);
    assert.equal(PHYSICS_FEEL_RECIPES[id].id, id);
  }
  for (const id of CAMERA_JUICE_IDS) {
    assert.equal(isCameraJuiceId(id), true);
    const rt = getRuntimeCameraJuice(id);
    const full = getCameraJuiceRecipe(id);
    assert.equal(rt.shakeScale, full.shakeScale);
    assert.equal(rt.reducedMotionDefault, full.reducedMotionDefault);
    assert.equal(CAMERA_JUICE_RECIPES[id].id, id);
  }
  for (const id of PROGRESSION_CURVE_IDS) {
    assert.equal(isProgressionCurveId(id), true);
    const rt = getRuntimeProgressionCurve(id);
    const full = getProgressionCurveRecipe(id);
    assert.equal(rt.powerScalePerWave, full.powerScalePerWave);
    assert.equal(rt.usesRiskCurse, full.usesRiskCurse);
    assert.equal(PROGRESSION_CURVE_RECIPES[id].id, id);
  }
  for (const id of WORLD_SCALE_IDS) {
    assert.equal(isWorldScaleId(id), true);
    const rt = getRuntimeWorldScale(id);
    const full = getWorldScaleRecipe(id);
    assert.equal(rt.viewportScreensSpan, full.viewportScreensSpan);
    assert.equal(rt.usesMinimap, full.usesMinimap);
    assert.equal(WORLD_SCALE_RECIPES[id].id, id);
  }
  for (const id of SOUND_MIX_IDS) {
    assert.equal(isSoundMixId(id), true);
    const rt = getRuntimeSoundMix(id);
    const full = getSoundMixRecipe(id);
    assert.equal(rt.sfxVolume, full.sfxVolume);
    assert.equal(rt.musicVolume, full.musicVolume);
    assert.equal(rt.musicEnabled, full.musicEnabled);
    assert.equal(SOUND_MIX_RECIPES[id].id, id);
  }
  assert.equal(getRuntimeSoundMix('streamer-safe-no-music').musicEnabled, false);
  for (const id of UI_DENSITY_IDS) {
    assert.equal(isUiDensityId(id), true);
    const rt = getRuntimeUiDensity(id);
    const full = getUiDensityRecipe(id);
    assert.equal(rt.hudScale, full.hudScale);
    assert.equal(rt.fontScale, full.fontScale);
    assert.equal(rt.minTouchPx, full.minTouchPx);
    assert.equal(UI_DENSITY_RECIPES[id].id, id);
  }
  for (const id of ACCESSIBILITY_PRESET_IDS) {
    assert.equal(isAccessibilityPresetId(id), true);
    const rt = getRuntimeAccessibilityPreset(id);
    const full = getAccessibilityPresetRecipe(id);
    assert.equal(rt.reducedMotion, full.reducedMotion);
    assert.equal(rt.zeroFlashing, full.zeroFlashing);
    assert.equal(rt.simSpeedScale, full.simSpeedScale);
    assert.equal(ACCESSIBILITY_PRESET_RECIPES[id].id, id);
  }
  for (const id of PROCEDURAL_AUDIO_FOLEY_IDS) {
    assert.equal(isProceduralAudioFoleyId(id), true);
    const rt = getRuntimeProceduralAudioFoley(id);
    const full = getProceduralAudioFoleyRecipe(id);
    assert.equal(rt.pitchScale, full.pitchScale);
    assert.equal(rt.lowpassHz, full.lowpassHz);
    assert.equal(rt.gainScale, full.gainScale);
    assert.equal(PROCEDURAL_AUDIO_FOLEY_RECIPES[id].id, id);
  }
  for (const id of ANIMATION_STYLE_IDS) {
    assert.equal(isAnimationStyleId(id), true);
    const rt = getRuntimeAnimationStyle(id);
    const full = getAnimationStyleRecipe(id);
    assert.equal(rt.stepQuantizeFps, full.stepQuantizeFps);
    assert.equal(rt.squashScale, full.squashScale);
    assert.equal(rt.usesPhysicsSwing, full.usesPhysicsSwing);
    assert.equal(ANIMATION_STYLE_RECIPES[id].id, id);
  }
  for (const id of SCORING_STRUCTURE_IDS) {
    assert.equal(isScoringStructureId(id), true);
    const rt = getRuntimeScoringStructure(id);
    const full = getScoringStructureRecipe(id);
    assert.equal(rt.showsNumericScore, full.showsNumericScore);
    assert.equal(rt.showsParStars, full.showsParStars);
    assert.equal(rt.unscoredCozy, full.unscoredCozy);
    assert.equal(SCORING_STRUCTURE_RECIPES[id].id, id);
  }

  assert.equal(isLightingMoodId('nope'), false);
  assert.equal(isMetaProgressionId('nope'), false);
  assert.equal(isPacingId('nope'), false);
  assert.equal(isControlSchemeId('nope'), false);
  assert.equal(isColorPaletteMoodId('nope'), false);
  assert.equal(isFailStateStyleId('nope'), false);
  assert.equal(isCombatStyleId('nope'), false);
  assert.equal(isAiBehaviorId('nope'), false);
  assert.equal(isVfxDensityId('nope'), false);
  assert.equal(isSessionLengthId('nope'), false);
  assert.equal(isEconomyModelId('nope'), false);
  assert.equal(isNarrativeDeliveryId('nope'), false);
  assert.equal(isPhysicsFeelId('nope'), false);
  assert.equal(isCameraJuiceId('nope'), false);
  assert.equal(isProgressionCurveId('nope'), false);
  assert.equal(isWorldScaleId('nope'), false);
  assert.equal(isSoundMixId('nope'), false);
  assert.equal(isUiDensityId('nope'), false);
  assert.equal(isAccessibilityPresetId('nope'), false);
  assert.equal(isProceduralAudioFoleyId('nope'), false);
  assert.equal(isAnimationStyleId('nope'), false);
  assert.equal(isScoringStructureId('nope'), false);
});

test('resolveArtThemeOverrides merges art tokens and explicit overrides without mutating recipes', () => {
  assert.equal(resolveArtThemeOverrides(undefined, undefined), undefined);
  const merged = resolveArtThemeOverrides('hand-painted-parchment', { accent: '#123456' });
  assert.ok(merged);
  assert.equal(merged.accent, '#123456');
  assert.equal(merged.fg, '#2b2016');
  assert.equal(ART_STYLE_RECIPES['hand-painted-parchment'].themeOverrides.accent, '#9b2c2c');
});

test('applyArtStyle3D mounts themed lighting rig and returns merged Preset3DConfig', () => {
  const scene = new THREE.Scene();
  const cfg = applyArtStyle3D(scene, 'dark-gothic', { ground: false, horizon: false });
  assert.equal(cfg.bgHex, 0x130e1d);
  assert.equal(cfg.bloomStrength, 0.14);
  assert.equal(cfg.bloomThreshold, 0.92);
  assert.ok(scene.getObjectByName(PRESET_RIG_NAME));
});

test('composeGameBlueprint: pixel platformer, parchment deckbuilder, and Axes 17-24 auto-primitives', () => {
  const bp = composeGameBlueprint({ genre: 'platformer-metroidvania', art: 'pixel-16bit' });
  assert.equal(bp.genre, 'platformer-metroidvania');
  assert.equal(bp.genreProfile, 'platformer');
  assert.equal(bp.art, 'pixel-16bit');
  assert.equal(bp.play, 'precision-platformer');
  assert.equal(bp.camera, 'side-view');
  assert.equal(bp.mode, 'canvas2d');
  assert.equal(bp.preset, 'custom');
  assert.equal(bp.archetype, 'action');
  assert.equal(bp.templateName, 'starter-canvas2d');
  assert.equal(bp.orientation, 'landscape');
  assert.deepEqual(bp.viewport, { width: 1280, height: 720, orientation: 'landscape' });
  assert.equal(bp.trackPlayerStuck, true);
  assert.equal(bp.pointerLock, false);
  assert.equal(bp.metaProgression, 'ability-gate-keys');
  assert.equal(bp.colorPaletteMood, 'style-native');
  assert.equal(bp.vfxDensity, 'retro-pixel-burst');
  assert.deepEqual(bp.craftTargets, {
    minFocalPx: 64,
    minDepthLayers: 5,
    bloomStrength: 0,
    bloomThreshold: 1.0,
    pixelArt: true,
  });
  assert.ok(bp.enginePrimitives.includes('CharacterMover2D'));
  assert.equal(bp.enginePrimitives.length, new Set(bp.enginePrimitives).size);

  const webgl2 = composeGameBlueprint({ genre: 'platformer-metroidvania', art: 'pixel-16bit', mode: '2d' });
  assert.equal(webgl2.mode, '2d');
  assert.equal(webgl2.templateName, 'starter-2d');

  // Auto-primitives from Axes 21-24 and expanded WorldGen
  const survivor = composeGameBlueprint({ genre: 'action-survivor' });
  assert.equal(survivor.aiBehavior, 'swarm-flocking');
  assert.ok(survivor.enginePrimitives.includes('flocking2D'));
  assert.ok(survivor.enginePrimitives.includes('createWaveDirector'));

  const stealth = composeGameBlueprint({ genre: 'horror-stealth' });
  assert.equal(stealth.aiBehavior, 'stealth-patrol-alert');
  assert.ok(stealth.enginePrimitives.includes('visionConeCheck2D'));

  const bsp = composeGameBlueprint({ genre: 'topdown-rpg-roguelike', worldGen: 'dungeon-bsp-rooms' });
  assert.ok(bsp.enginePrimitives.includes('generateBspDungeon'));
  assert.ok(bsp.enginePrimitives.includes('createStatusEffectManager'));

  const cave = composeGameBlueprint({ genre: 'submarine-sonar-sim' });
  assert.equal(cave.worldGen, 'cave-cellular-automata');
  assert.ok(cave.enginePrimitives.includes('generateCellularCave'));

  // Auto-primitives from Phase 3 engine modules & Axes 25-28
  const trader = composeGameBlueprint({ genre: 'space-trading-freelancer' });
  assert.equal(trader.economyModel, 'market-supply-demand');
  assert.ok(trader.enginePrimitives.includes('createMarketEconomy'));

  const digger = composeGameBlueprint({ genre: 'mining-drill-dig' });
  assert.ok(digger.enginePrimitives.includes('floodFill2D'));

  const optics = composeGameBlueprint({ genre: 'laser-mirror-optics' });
  assert.ok(optics.enginePrimitives.includes('computeShadowcastFov2D'));
  assert.ok(optics.enginePrimitives.includes('traceLaserBeam2D'));

  const factory = composeGameBlueprint({ genre: 'factory-automation' });
  assert.ok(factory.enginePrimitives.includes('createFlowGraph'));

  const bridge = composeGameBlueprint({ genre: 'physics-bridge-builder' });
  assert.ok(bridge.enginePrimitives.includes('createVerletWorld2D'));
  assert.equal(bridge.animationStyle, 'physics-ragdoll-pendulum');

  const isoDojo3d = composeGameBlueprint({ genre: 'action-rpg-soulslike', setting: 'bamboo-mountain-dojo', camera: 'isometric', mode: '3d' });
  assert.ok(isoDojo3d.enginePrimitives.includes('worldToIso2D'));
  assert.ok(isoDojo3d.enginePrimitives.includes('buildProceduralTree3D'));
  assert.equal(isoDojo3d.lightingMood, 'bamboo-emerald-mist');

  const swarm = composeGameBlueprint({ genre: 'crowd-swarm-commander' });
  assert.ok(swarm.enginePrimitives.includes('dijkstraMap2D'));

  const timeloop = composeGameBlueprint({ genre: 'time-loop-puzzle' });
  assert.ok(timeloop.enginePrimitives.includes('createTimeline'));

  const safari = composeGameBlueprint({ genre: 'photography-safari' });
  assert.ok(safari.enginePrimitives.includes('createQuestTracker'));
  assert.ok(safari.enginePrimitives.includes('createScoreTracker'));

  // Auto-primitives from Phase 3 engine modules & Axes 29-32
  const mechSquad = composeGameBlueprint({ genre: 'mech-tactical-squad' });
  assert.ok(mechSquad.enginePrimitives.includes('createBehaviorTree'));
  assert.ok(mechSquad.enginePrimitives.includes('createFogOfWar2D'));
  assert.ok(mechSquad.enginePrimitives.includes('resolveDamage'));

  const pinballRogue = composeGameBlueprint({ genre: 'pinball-roguelike' });
  assert.ok(pinballRogue.enginePrimitives.includes('createLootTable'));
  assert.equal(pinballRogue.progressionCurve, 'exponential-power-fantasy');

  const ferry = composeGameBlueprint({ genre: 'ferry-boat-harbor-sim' });
  assert.ok(ferry.enginePrimitives.includes('createSpline2D'));
  assert.ok(ferry.enginePrimitives.includes('drawMinimap2D'));
  assert.equal(ferry.worldScale, 'planetary-archipelago');

  const overriddenControls = composeGameBlueprint({ genre: 'action-survivor', controlScheme: 'one-hand-tap' });
  assert.equal(overriddenControls.controlScheme, 'one-hand-tap');
  assert.equal(overriddenControls.touchLayout, 'tap-only');

  const sokoban = composeGameBlueprint({ genre: 'sokoban-push-puzzle' });
  assert.equal(sokoban.failStateStyle, 'undo-turn-rewind');
  assert.ok(sokoban.enginePrimitives.includes('createHistoryStack'));

  const deck = composeGameBlueprint({ genre: 'card-deckbuilder' });
  assert.equal(deck.art, 'hand-painted-parchment');
  assert.equal(deck.play, 'drag-and-drop');
  assert.equal(deck.camera, 'fixed-board');
  assert.equal(deck.mode, 'canvas2d');
  assert.equal(deck.genreProfile, 'pointer-puzzle');
  assert.equal(deck.archetype, 'pointer');
  assert.equal(deck.templateName, 'starter-canvas2d');
  assert.equal(deck.touchLayout, 'tap-only');
  assert.equal(deck.trackPlayerStuck, false);
  assert.equal(deck.craftTargets.bloomStrength, 0);
  assert.equal(deck.craftTargets.minFocalPx, 36);
  assert.equal(deck.craftTargets.minDepthLayers, 3);
  assert.equal(deck.themeOverrides.fg, '#2b2016');
  assert.equal(deck.playbook, 'docs/genres/card-deckbuilder.md');
  assert.ok(deck.enginePrimitives.includes('createDeck'));
  assert.ok(deck.enginePrimitives.includes('createStatusEffectManager'));
  assert.ok(deck.enginePrimitives.includes('evaluateSynergies'));
});

test('composeGameBlueprint: dark-gothic 3D FPS, musicMood precedence, and legacy compatibility', () => {
  const bp = composeGameBlueprint({ genre: 'fps-tps-shooter', art: 'dark-gothic' });
  assert.equal(bp.play, 'first-person-look');
  assert.equal(bp.camera, 'first-person');
  assert.equal(bp.mode, '3d');
  assert.equal(bp.pointerLock, true);
  assert.equal(bp.lightingMood, 'candlelit-warm');
  assert.ok(bp.enginePrimitives.includes('createStage3D'));
  assert.ok(bp.enginePrimitives.includes('raycastAABB3D'));

  const promoted = composeGameBlueprint({ genre: 'horror-stealth', play: 'first-person-look' });
  assert.equal(promoted.camera, 'first-person');
  assert.equal(promoted.mode, '3d');
  assert.equal(promoted.pointerLock, true);

  const blobber = composeGameBlueprint({ genre: 'dungeon-crawler-fp', play: 'first-person-look' });
  assert.equal(blobber.camera, 'first-person-grid');
  assert.equal(blobber.pointerLock, false);

  const gothicAction = composeGameBlueprint({ genre: 'action-survivor', art: 'dark-gothic' });
  assert.equal(gothicAction.audio, 'dark-ambient');
  assert.equal(gothicAction.musicMood, 'tactical-ambient');

  const cozySetting = composeGameBlueprint({ genre: 'action-survivor', setting: 'cozy-pastoral' });
  assert.equal(cozySetting.audio, 'lofi-cozy');
  assert.equal(cozySetting.musicMood, 'cozy-chiptune');

  const explicitMusic = composeGameBlueprint({ genre: 'action-survivor', art: 'dark-gothic', music: 'arcade-drive' });
  assert.equal(explicitMusic.musicMood, 'arcade-drive');

  const blankWithArt = composeGameBlueprint({ archetype: 'blank', art: 'dark-gothic' });
  assert.equal(blankWithArt.musicMood, 'none');

  const shmup = composeGameBlueprint({ genre: 'shmup-bullet-hell' });
  assert.equal(shmup.orientation, 'portrait');
  assert.equal(shmup.pacing, 'frantic-bullethell');

  const idle = composeGameBlueprint({ genre: 'tycoon-idle' });
  assert.equal(idle.metaProgression, 'prestige-reset');
  assert.equal(idle.failStateStyle, 'no-fail-cozy');

  const legacyPreset = composeGameBlueprint({ mode: '2d', preset: 'retro-crt' });
  assert.equal(legacyPreset.art, 'retro-crt');
  assert.equal(legacyPreset.craftTargets.pixelArt, true);
});

test('all 100 genres map to existing playbook files on disk and compose deterministically across 36 axes', () => {
  const repoRoot = path.resolve(import.meta.dirname, '..', '..');
  for (const id of GENRE_IDS) {
    const pb = GENRE_RECIPES[id].playbook;
    const abs = path.join(repoRoot, pb);
    assert.equal(fs.existsSync(abs), true, `Genre "${id}" playbook not found on disk: ${pb}`);
    const a = composeGameBlueprint({ genre: id });
    const b = composeGameBlueprint({ genre: id });
    assert.deepEqual(a, b);
    assert.equal(isLightingMoodId(a.lightingMood), true);
    assert.equal(isMetaProgressionId(a.metaProgression), true);
    assert.equal(isPacingId(a.pacing), true);
    assert.equal(isControlSchemeId(a.controlScheme), true);
    assert.equal(isColorPaletteMoodId(a.colorPaletteMood), true);
    assert.equal(isFailStateStyleId(a.failStateStyle), true);
    assert.equal(isCombatStyleId(a.combatStyle), true);
    assert.equal(isAiBehaviorId(a.aiBehavior), true);
    assert.equal(isVfxDensityId(a.vfxDensity), true);
    assert.equal(isSessionLengthId(a.sessionLength), true);
    assert.equal(isEconomyModelId(a.economyModel), true);
    assert.equal(isNarrativeDeliveryId(a.narrativeDelivery), true);
    assert.equal(isPhysicsFeelId(a.physicsFeel), true);
    assert.equal(isCameraJuiceId(a.cameraJuice), true);
    assert.equal(isProgressionCurveId(a.progressionCurve), true);
    assert.equal(isWorldScaleId(a.worldScale), true);
    assert.equal(isSoundMixId(a.soundMix), true);
    assert.equal(isUiDensityId(a.uiDensity), true);
    assert.equal(isAccessibilityPresetId(a.accessibilityPreset), true);
    assert.equal(isProceduralAudioFoleyId(a.proceduralAudioFoley), true);
    assert.equal(isAnimationStyleId(a.animationStyle), true);
    assert.equal(isScoringStructureId(a.scoringStructure), true);
  }
});
