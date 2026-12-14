#!/usr/bin/env node
// Ant Games accepts a link to a hosted game. This command only reads public requirements.
// All game metadata, including the proposed URL, stays on this machine.
import { isMainModule, parseArgs, readGameJson } from './lib/cli.mjs';
import { readJson } from './lib/companion-fetch.mjs';
import { validatePortalMeta } from './lib/game-schema.mjs';

const API = 'https://antgames.ai/api/v1/';
const help = `Check Ant Games availability and prepare an optional local listing draft.

  node tools/antgames.mjs [--json]
  node tools/antgames.mjs <slug> [--url <https-play-link>] [--genre Arcade] [--json]

Only the public requirements are fetched. Review the draft and terms at https://antgames.ai/submit/.`;

export async function readRequirements(request = fetch) {
  const data = await readJson(API, 512 * 1024, request);
  if (typeof data.door?.open !== 'boolean' || !Array.isArray(data.genres) || !Array.isArray(data.inputs) ||
      !data.fields?.title || !data.fields?.url || !data.fields?.controls) {
    throw new Error('Unexpected Ant Games requirements. Check https://antgames.ai/submit.md');
  }
  return data;
}

export function listingDraft(meta, rules, options = {}) {
  const { fields, genres, inputs } = rules;
  const proposed = options.genre ?? meta.genre;
  const genre = genres.find(g => g.toLowerCase() === String(proposed).toLowerCase());
  const draft = {
    title: meta.title, url: options.url ?? '', description: meta.description, genre: genre ?? '',
    howToPlay: meta.howToPlay,
    controls: (meta.controls ?? []).map(({ action, keys }) => ({ action, keys: Array.isArray(keys) ? keys.join(' / ') : keys })),
    inputs: meta.inputs ?? [],
  };
  const issues = validatePortalMeta({ ...meta, ...draft, genre: genre ?? meta.genre }).errors;
  if (!genre) issues.push('Choose --genre from the Ant Games list.');
  if (!URL.canParse(draft.url) || new URL(draft.url).protocol !== 'https:' || draft.url.length > fields.url.max) {
    issues.push('Provide --url with the HTTPS link where visitors can play.');
  }
  if (draft.inputs.some(input => !inputs.includes(input))) issues.push('Unsupported input device.');
  function checkText(key, value, spec) {
    if (typeof value !== 'string' || value.trim().length < spec?.min || value.length > spec?.max ||
        value.trim().split(/\s+/).length > spec?.maxWords) issues.push(`Check the length of ${key} against the live requirements.`);
  }
  checkText('title', draft.title, fields.title);
  checkText('description', draft.description, fields.description);
  for (const [i, step] of (draft.howToPlay ?? []).entries()) checkText(`howToPlay[${i}]`, step, fields.howToPlay?.item);
  for (const [i, row] of draft.controls.entries()) {
    for (const key of ['action', 'keys']) checkText(`controls[${i}].${key}`, row[key], fields.controls.row?.[key]);
  }
  for (const key of ['howToPlay', 'controls']) {
    const count = draft[key]?.length ?? 0;
    if (count < fields[key]?.minItems || count > fields[key]?.maxItems) issues.push(`Check the number of ${key} entries.`);
  }
  // Never infer consent or an email address. Also report any new required fields added by the site.
  const finishOnSite = Object.keys(fields).filter(key => fields[key].required && !Object.hasOwn(draft, key));
  return { draft, issues, finishOnSite };
}

async function main(args) {
  if (args.help || args._[0] === 'help') return console.log(help);
  if (args._.length > 1 || Object.keys(args).some(key => !['_', 'genre', 'url', 'json'].includes(key))) {
    throw new Error(help);
  }
  const [slug] = args._;
  const game = slug && readGameJson(slug);
  if (slug && !game) throw new Error('Missing game.json for ' + slug);
  const rules = await readRequirements();
  const { door, queue, docs, genres, inputs } = rules;
  const result = { door, queue, docs, genres, inputs, ...(game && listingDraft(game, rules, args)) };
  if (args.json) return console.log(JSON.stringify(result, null, 2));
  console.log(`Ant Games submissions are ${door.open ? 'open' : 'closed'}${door.reason ? ' — ' + door.reason : ''}.`);
  console.log('Genres — ' + genres.join(', '));
  if (game) {
    console.log(JSON.stringify(result.draft, null, 2));
    for (const message of result.issues) console.log('- ' + message);
    console.log('Complete on the site — ' + result.finishOnSite.join(', '));
  }
  console.log('Submission guide — ' + docs);
}

if (isMainModule(import.meta.url)) {
  const args = parseArgs();
  main(args).catch(error => {
    console.error(args.json ? JSON.stringify({ error: error.message }) : error.message);
    process.exitCode = 1;
  });
}
