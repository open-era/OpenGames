/**
 * Lightweight portal `meta.json` listing validator (used by `tools/antgames.mjs` and `tools/pack.mjs`).
 */

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

export function hasUrlOrEmail(text) {
  if (typeof text !== 'string') return false;
  return URL_RE.test(text) || EMAIL_RE.test(text);
}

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

/** Validate a portal `meta.json` listing payload (80-500 char desc, <=60 words, zero links, 20-200 char steps). */
export function validatePortalMeta(meta) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(meta)) {
    return { valid: false, errors: ['Portal meta.json must be a JSON object.'], warnings };
  }

  if (typeof meta.id !== 'string' || !SLUG_RE.test(meta.id)) {
    errors.push('Portal meta "id" must be a lowercase kebab-case slug.');
  }

  if (typeof meta.title !== 'string' || meta.title.trim().length < 2 || meta.title.trim().length > 80) {
    errors.push('Portal meta "title" must be a string between 2 and 80 characters.');
  } else {
    checkNoLinks('title', meta.title, errors);
  }

  if (meta.genre !== undefined) {
    if (typeof meta.genre !== 'string' || meta.genre.trim().length < 2 || meta.genre.trim().length > 40) {
      errors.push('Portal meta "genre" must be a non-empty string (2-40 chars).');
    } else {
      checkNoLinks('genre', meta.genre, errors);
    }
  }

  if (typeof meta.description !== 'string') {
    errors.push('Portal meta "description" is required and must be a string.');
  } else {
    const desc = meta.description.trim();
    if (desc.length < 80 || meta.description.length > 500) {
      errors.push(`Portal meta "description" must be 80-500 characters (got ${desc.length}).`);
    } else {
      checkNoLinks('description', desc, errors);
      const words = countWords(desc);
      if (words > 60) errors.push(`Portal meta "description" exceeds 60 words (got ${words}).`);
    }
  }

  if (!Array.isArray(meta.howToPlay) || meta.howToPlay.length < 2 || meta.howToPlay.length > 5) {
    errors.push('Portal meta "howToPlay" must be an array of 2 to 5 instructional step strings.');
  } else {
    meta.howToPlay.forEach((step, idx) => {
      if (typeof step !== 'string') {
        errors.push(`howToPlay[${idx}] must be a string.`);
        return;
      }
      const trimmed = step.trim();
      if (trimmed.length < 20 || step.length > 200) {
        errors.push(`howToPlay[${idx}] must be 20-200 characters (got ${trimmed.length}).`);
      } else {
        checkNoLinks(`howToPlay[${idx}]`, trimmed, errors);
      }
    });
  }

  if (Array.isArray(meta.controls)) {
    meta.controls.forEach((ctrl, idx) => {
      if (!isPlainObject(ctrl)) {
        errors.push(`controls[${idx}] must be an object with { action, keys }.`);
        return;
      }
      checkNoLinks(`controls[${idx}].action`, ctrl.action, errors);
      if (typeof ctrl.keys === 'string') checkNoLinks(`controls[${idx}].keys`, ctrl.keys, errors);
    });
  }

  for (const field of ['subtitle', 'author', 'summary']) {
    if (typeof meta[field] === 'string') checkNoLinks(field, meta[field], errors);
  }

  return { valid: errors.length === 0, errors, warnings };
}
