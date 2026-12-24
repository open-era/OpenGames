/**
 * Schema validators for `games/<slug>/game.json` and portal `meta.json` listing payloads.
 */

import {
  MATRIX_AXIS_SPECS,
  ART_STYLE_IDS, GENRE_IDS, PLAY_STYLE_IDS, CAMERA_STYLE_IDS, VIEWPORT_ORIENTATIONS,
  SETTING_IDS, LOOP_STYLE_IDS, AUDIO_STYLE_IDS, PHYSICS_MODEL_IDS, PLAYER_MODE_IDS,
  DIFFICULTY_CURVE_IDS, WORLD_GEN_IDS, HUD_STYLE_IDS, TONE_IDS,
  LIGHTING_MOOD_IDS, META_PROGRESSION_IDS,
  PACING_IDS, CONTROL_SCHEME_IDS, COLOR_PALETTE_MOOD_IDS, FAIL_STATE_STYLE_IDS,
  COMBAT_STYLE_IDS, AI_BEHAVIOR_IDS, VFX_DENSITY_IDS, SESSION_LENGTH_IDS,
  ECONOMY_MODEL_IDS, NARRATIVE_DELIVERY_IDS, PHYSICS_FEEL_IDS, CAMERA_JUICE_IDS,
  PROGRESSION_CURVE_IDS, WORLD_SCALE_IDS, SOUND_MIX_IDS, UI_DENSITY_IDS,
  ACCESSIBILITY_PRESET_IDS, PROCEDURAL_AUDIO_FOLEY_IDS, ANIMATION_STYLE_IDS, SCORING_STRUCTURE_IDS,
} from './matrix.mjs';

export {
  ART_STYLE_IDS, GENRE_IDS, PLAY_STYLE_IDS, CAMERA_STYLE_IDS, VIEWPORT_ORIENTATIONS,
  SETTING_IDS, LOOP_STYLE_IDS, AUDIO_STYLE_IDS, PHYSICS_MODEL_IDS, PLAYER_MODE_IDS,
  DIFFICULTY_CURVE_IDS, WORLD_GEN_IDS, HUD_STYLE_IDS, TONE_IDS,
  LIGHTING_MOOD_IDS, META_PROGRESSION_IDS,
  PACING_IDS, CONTROL_SCHEME_IDS, COLOR_PALETTE_MOOD_IDS, FAIL_STATE_STYLE_IDS,
  COMBAT_STYLE_IDS, AI_BEHAVIOR_IDS, VFX_DENSITY_IDS, SESSION_LENGTH_IDS,
  ECONOMY_MODEL_IDS, NARRATIVE_DELIVERY_IDS, PHYSICS_FEEL_IDS, CAMERA_JUICE_IDS,
  PROGRESSION_CURVE_IDS, WORLD_SCALE_IDS, SOUND_MIX_IDS, UI_DENSITY_IDS,
  ACCESSIBILITY_PRESET_IDS, PROCEDURAL_AUDIO_FOLEY_IDS, ANIMATION_STYLE_IDS, SCORING_STRUCTURE_IDS,
};

export const VISUAL_PRESETS = Object.freeze([
  'neon-cyber', 'sunny-stylized', 'retro-crt', 'tactical-clean', 'orbital-hdr', 'custom',
]);
export const MUSIC_MOODS = Object.freeze([
  'arcade-drive', 'synthwave-pulse', 'cozy-chiptune', 'tactical-ambient', 'custom', 'none',
]);
export const GENRE_PROFILES = Object.freeze([
  'avatar-action', 'platformer', 'pointer-puzzle', 'tactical-strategy', 'physics-builder', 'narrative-rpg', 'custom',
]);
export const GAME_STAGES = Object.freeze([
  'prototype', 'demo', 'slice', 'progress', 'alpha', 'beta', 'pre-release', 'release',
]);
export const GAME_MODES = Object.freeze(['2d', '3d', 'canvas2d', 'custom']);
export const INPUT_DEVICES = Object.freeze(['keyboard', 'mouse', 'gamepad', 'touch']);
export const QUALITY_BARS = Object.freeze(['prototype', 'polished', 'flagship']);
export const TARGET_SCOPES = Object.freeze(['demo', 'alpha', 'beta', 'pre-release', 'production']);

const TARGET_SCOPE_ALIASES = Object.freeze({
  prerelease: 'pre-release',
  pre_release: 'pre-release',
  'pre release': 'pre-release',
  rc: 'pre-release',
});

/**
 * Normalize user/CLI target scope aliases (`prerelease`, `pre_release`, `pre release`, `rc`)
 * into canonical `TargetScope` values (`demo | alpha | beta | pre-release | production`).
 */
export function normalizeTargetScope(raw) {
  if (raw === undefined || raw === null) return '';
  const norm = String(raw).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!norm) return '';
  return TARGET_SCOPE_ALIASES[norm] ?? norm;
}

/**
 * Canonical milestone specifications for every OpenGames `TargetScope`.
 * `production` is preserved as a backwards-compatible top-tier alias for full release.
 */
export const MILESTONE_SPECS = Object.freeze({
  demo: Object.freeze({
    id: 'demo',
    order: 0,
    label: 'Demo',
    summary: 'Playable vertical slice (3-10 min escalating loop)',
    stage: 'demo',
    allowedStages: Object.freeze(['prototype', 'demo', 'slice', 'progress', 'alpha', 'beta', 'pre-release', 'release']),
    minTourStops: 0,
    minLanguages: 1,
    defaultLanguages: Object.freeze(['en']),
    sweepSeeds: 0,
    maxBundleMb: Object.freeze({ standard: 12, flagship: 25 }),
    requireContentRegistry: false,
    requirePersistence: false,
    requirePortalMeta: false,
    requireZeroAuditWarnings: false,
    requireRcReadiness: false,
  }),
  alpha: Object.freeze({
    id: 'alpha',
    order: 1,
    label: 'Alpha',
    summary: 'Multi-world core architecture with ContentRegistry, >= 2 tour stops, and 5-seed determinism sweep',
    stage: 'alpha',
    allowedStages: Object.freeze(['alpha', 'beta', 'pre-release', 'release']),
    minTourStops: 2,
    minLanguages: 1,
    defaultLanguages: Object.freeze(['en']),
    sweepSeeds: 5,
    maxBundleMb: Object.freeze({ standard: 18, flagship: 30 }),
    requireContentRegistry: true,
    requirePersistence: false,
    requirePortalMeta: false,
    requireZeroAuditWarnings: false,
    requireRcReadiness: false,
  }),
  beta: Object.freeze({
    id: 'beta',
    order: 2,
    label: 'Beta',
    summary: 'Feature-complete campaign with SaveStore persistence, >= 2 locales, >= 3 tour stops, and 10-seed sweep',
    stage: 'beta',
    allowedStages: Object.freeze(['beta', 'pre-release', 'release']),
    minTourStops: 3,
    minLanguages: 2,
    defaultLanguages: Object.freeze(['en', 'zh']),
    sweepSeeds: 10,
    maxBundleMb: Object.freeze({ standard: 25, flagship: 35 }),
    requireContentRegistry: true,
    requirePersistence: true,
    requirePortalMeta: false,
    requireZeroAuditWarnings: false,
    requireRcReadiness: false,
  }),
  'pre-release': Object.freeze({
    id: 'pre-release',
    order: 3,
    label: 'Pre-Release',
    summary: 'Release candidate with strict portal listing metadata, 0 audit warnings, 20-seed sweep, and RC sign-off',
    stage: 'pre-release',
    allowedStages: Object.freeze(['pre-release', 'release']),
    minTourStops: 3,
    minLanguages: 2,
    defaultLanguages: Object.freeze(['en', 'zh']),
    sweepSeeds: 20,
    maxBundleMb: Object.freeze({ standard: 25, flagship: 40 }),
    requireContentRegistry: true,
    requirePersistence: true,
    requirePortalMeta: true,
    requireZeroAuditWarnings: true,
    requireRcReadiness: true,
  }),
  production: Object.freeze({
    id: 'production',
    order: 4,
    label: 'Production',
    summary: 'Backwards-compatible top-tier full release target (strict portal listing, 0 audit warnings, 20-seed sweep, RC sign-off)',
    stage: 'release',
    allowedStages: Object.freeze(['pre-release', 'release']),
    minTourStops: 3,
    minLanguages: 2,
    defaultLanguages: Object.freeze(['en', 'zh']),
    sweepSeeds: 20,
    maxBundleMb: Object.freeze({ standard: 25, flagship: 40 }),
    requireContentRegistry: true,
    requirePersistence: true,
    requirePortalMeta: true,
    requireZeroAuditWarnings: true,
    requireRcReadiness: true,
  }),
});

/** Return the milestone spec for a target scope (accepting aliases; falls back to `demo`). */
export function getMilestoneSpec(rawTarget) {
  const norm = normalizeTargetScope(rawTarget);
  return MILESTONE_SPECS[norm] ?? MILESTONE_SPECS.demo;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANG_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

/** Check if a string contains a URL or email address. */
export function hasUrlOrEmail(text) {
  if (typeof text !== 'string') return false;
  return URL_RE.test(text) || EMAIL_RE.test(text);
}

/** Count whitespace-delimited words in a string. */
export function countWords(text) {
  const trimmed = String(text ?? '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function checkNoLinks(field, value, errors) {
  if (typeof value === 'string' && hasUrlOrEmail(value)) {
    errors.push(`Field "${field}" must not contain URLs or email addresses.`);
  }
}

/** Shared validator for id, title, genre, description, howToPlay, and controls across game.json & portal meta.json. */
function validateListingCore(data, errors, warnings, { strict, expectedSlug }) {
  const pfx = strict ? 'Portal meta' : 'Field';

  if (typeof data.id !== 'string' || !SLUG_RE.test(data.id)) {
    errors.push(`${pfx} "id" must be a lowercase kebab-case slug (e.g. "neon-drift").`);
  } else if (expectedSlug && data.id !== expectedSlug.toLowerCase()) {
    errors.push(`Field "id" ("${data.id}") must match folder slug "${expectedSlug.toLowerCase()}".`);
  }

  if (typeof data.title !== 'string' || data.title.trim().length < 2 || data.title.trim().length > 80) {
    errors.push(`${pfx} "title" must be a string between 2 and 80 characters.`);
  } else {
    checkNoLinks('title', data.title, errors);
  }

  if (!strict || data.genre !== undefined) {
    if (typeof data.genre !== 'string' || data.genre.trim().length < 2 || data.genre.trim().length > 40) {
      errors.push(`${pfx} "genre" must be a non-empty string (2-40 chars, e.g. "Arcade").`);
    } else {
      checkNoLinks('genre', data.genre, errors);
    }
  }

  if (typeof data.description !== 'string') {
    errors.push(`${pfx} "description" is required and must be a string.`);
  } else {
    const desc = data.description.trim();
    const minLen = strict ? 80 : 10;
    if (desc.length < minLen || data.description.length > 500) {
      errors.push(`${pfx} "description" must be ${minLen}-500 characters (got ${desc.length}).`);
    } else {
      checkNoLinks('description', desc, errors);
      if (!strict && desc.length < 80) {
        warnings.push('Field "description" is under 80 characters; portal meta.json listings require 80-500 chars.');
      }
      const words = countWords(desc);
      if (words > 60) {
        const msg = `${pfx} "description" exceeds 60 words (got ${words}); portal meta.json listings require <= 60 words.`;
        (strict ? errors : warnings).push(msg);
      }
    }
  }

  if (!Array.isArray(data.howToPlay) || data.howToPlay.length < 2 || data.howToPlay.length > 5) {
    errors.push(`${pfx} "howToPlay" must be an array of 2 to 5 instructional step strings.`);
  } else {
    const minStep = strict ? 20 : 5;
    data.howToPlay.forEach((step, idx) => {
      if (typeof step !== 'string') {
        errors.push(`howToPlay[${idx}] must be a string.`);
        return;
      }
      const trimmed = step.trim();
      if (trimmed.length < minStep || step.length > 200) {
        errors.push(`howToPlay[${idx}] must be ${minStep}-200 characters (got ${trimmed.length}).`);
      } else {
        checkNoLinks(`howToPlay[${idx}]`, trimmed, errors);
        if (!strict && trimmed.length < 20) {
          warnings.push(`howToPlay[${idx}] is under 20 chars; portal meta.json requires 20-200 chars per step.`);
        }
      }
    });
  }

  const controlsPresent = Array.isArray(data.controls);
  if (!strict && (!controlsPresent || data.controls.length < 1 || data.controls.length > 8)) {
    errors.push('Field "controls" must be an array of 1 to 8 { action, keys } entries.');
  } else if (controlsPresent) {
    data.controls.forEach((ctrl, idx) => {
      if (!isPlainObject(ctrl)) {
        errors.push(`controls[${idx}] must be an object with { action, keys }.`);
        return;
      }
      if (!strict && (typeof ctrl.action !== 'string' || ctrl.action.trim().length === 0)) {
        errors.push(`controls[${idx}].action must be a non-empty string.`);
      } else {
        checkNoLinks(`controls[${idx}].action`, ctrl.action, errors);
      }
      const validKeys =
        (typeof ctrl.keys === 'string' && ctrl.keys.trim().length > 0) ||
        (Array.isArray(ctrl.keys) && ctrl.keys.length > 0 && ctrl.keys.every((k) => typeof k === 'string' && k.trim().length > 0));
      if (!strict && !validKeys) {
        errors.push(`controls[${idx}].keys must be a non-empty string (or non-empty string array).`);
      } else if (typeof ctrl.keys === 'string') {
        checkNoLinks(`controls[${idx}].keys`, ctrl.keys, errors);
      }
    });
  }
}

/** Validate `games/<slug>/game.json`. */
export function validateGameJson(data, expectedSlug) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(data)) {
    return { valid: false, errors: ['game.json must be a JSON object.'], warnings };
  }

  validateListingCore(data, errors, warnings, { strict: false, expectedSlug });

  if (data.subtitle !== undefined) {
    if (typeof data.subtitle !== 'string' || data.subtitle.length > 120) {
      errors.push('Optional field "subtitle" must be a string <= 120 characters.');
    } else {
      checkNoLinks('subtitle', data.subtitle, errors);
    }
  }

  const optEnums = [
    ['genreProfile', GENRE_PROFILES],
    ['quality', QUALITY_BARS],
    ['target', TARGET_SCOPES],
    ...MATRIX_AXIS_SPECS.filter((s) => s.metaKey).map((s) => [s.metaKey, s.allowed]),
  ];
  for (const [key, allowed] of optEnums) {
    if (data[key] !== undefined && !allowed.includes(data[key])) {
      errors.push(`Optional field "${key}" must be one of: ${allowed.join(', ')}.`);
    }
  }

  if (data.viewport !== undefined) {
    if (!isPlainObject(data.viewport)) {
      errors.push('Optional field "viewport" must be an object when provided.');
    } else if (data.viewport.orientation !== undefined && !VIEWPORT_ORIENTATIONS.includes(data.viewport.orientation)) {
      errors.push(`Optional field "viewport.orientation" must be one of: ${VIEWPORT_ORIENTATIONS.join(', ')}.`);
    }
  }

  for (const [key, allowed] of [
    ['mode', GAME_MODES], ['preset', VISUAL_PRESETS], ['musicMood', MUSIC_MOODS], ['stage', GAME_STAGES],
  ]) {
    if (!allowed.includes(data[key])) {
      errors.push(`Field "${key}" must be one of: ${allowed.join(', ')}.`);
    }
  }

  if (!Array.isArray(data.inputs) || data.inputs.length === 0) {
    errors.push(`Field "inputs" must be a non-empty array chosen from: ${INPUT_DEVICES.join(', ')}.`);
  } else {
    for (const dev of data.inputs) {
      if (!INPUT_DEVICES.includes(dev)) {
        errors.push(`Invalid input device "${String(dev)}" in "inputs". Allowed: ${INPUT_DEVICES.join(', ')}.`);
      }
    }
  }

  if (!Array.isArray(data.languages) || data.languages.length === 0) {
    errors.push('Field "languages" must be a non-empty array of language codes (e.g. ["en"]).');
  } else {
    for (const lang of data.languages) {
      if (typeof lang !== 'string' || !LANG_RE.test(lang)) {
        errors.push(`Invalid language tag "${String(lang)}" in "languages".`);
      }
    }
  }

  if (!isPlainObject(data.dev) || typeof data.dev.playQuery !== 'string' || data.dev.playQuery.trim().length === 0) {
    errors.push('Field "dev" must be an object with a non-empty string "playQuery" (e.g. "dev=1&auto=1&bot=1").');
  } else if (data.dev.tour !== undefined) {
    if (!Array.isArray(data.dev.tour)) {
      errors.push('Optional field "dev.tour" must be an array of tour stop objects.');
    } else {
      data.dev.tour.forEach((stop, idx) => {
        if (!isPlainObject(stop)) {
          errors.push(`dev.tour[${idx}] must be an object.`);
        } else if (stop.listen !== undefined && typeof stop.listen !== 'boolean') {
          errors.push(`dev.tour[${idx}].listen must be a boolean when provided.`);
        }
      });
    }
  }

  if (data.build !== undefined && !isPlainObject(data.build)) {
    errors.push('Optional field "build" must be an object when provided.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/** Validate a portal `meta.json` listing payload (strict 80-500 char, <=60 words, zero links, 20-200 char steps). */
export function validatePortalMeta(meta) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(meta)) {
    return { valid: false, errors: ['Portal meta.json must be a JSON object.'], warnings };
  }
  validateListingCore(meta, errors, warnings, { strict: true });
  for (const field of ['subtitle', 'author', 'summary']) {
    if (typeof meta[field] === 'string') checkNoLinks(field, meta[field], errors);
  }
  return { valid: errors.length === 0, errors, warnings };
}
