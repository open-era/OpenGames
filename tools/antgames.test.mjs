import assert from 'node:assert/strict';
import test from 'node:test';
import { listingDraft, readRequirements } from './antgames.mjs';

const example = {
  id: 'cloud-hop', title: 'Cloud Hop', genre: 'Cloud Puzzle', inputs: ['keyboard'],
  description: 'Build a chain of floating islands and help a lost rain cloud find its way back to the ocean.',
  howToPlay: ['Move the cloud across the islands.', 'Collect rain to fill the ocean.'],
  controls: [{ action: 'Move', keys: ['A', 'D'] }],
  email: 'private@example.org', accept_terms: true, build: { entry: 'src/main.ts' },
};
const fields = {
  title: { required: true, min: 2, max: 40 }, url: { required: true, max: 300 },
  controls: { required: true, minItems: 1, maxItems: 8 }, howToPlay: { minItems: 2, maxItems: 5 },
  email: { required: true }, accept_terms: { required: true },
};
const rules = { door: { open: false }, genres: ['Puzzle'], inputs: ['keyboard'], fields };

test('Ant Games reads public availability and builds a local draft without accepting terms or sharing private fields', async () => {
  const checked = await readRequirements(async (url, options) => {
    assert.equal(url, 'https://antgames.ai/api/v1/');
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(options.body, undefined);
    return Response.json(rules);
  });
  assert.equal(checked.door.open, false);
  const { draft, issues, finishOnSite } = listingDraft(example, checked, { genre: 'puzzle', url: 'https://example.org/play/' });
  assert.deepEqual(issues, []);
  assert.deepEqual(finishOnSite, ['email', 'accept_terms']);
  assert.equal(draft.genre, 'Puzzle');
  assert.equal(draft.controls[0].keys, 'A / D');
  for (const field of ['email', 'accept_terms', 'build']) assert.equal(Object.hasOwn(draft, field), false);
});

test('Ant Games reports local listing issues and rejects unexpected responses', async () => {
  const { issues } = listingDraft({ ...example, inputs: ['unsupported'] }, rules, { url: 'http://example.org/' });
  assert.match(issues.join(' '), /--genre/);
  assert.match(issues.join(' '), /HTTPS/);
  assert.match(issues.join(' '), /Unsupported input/);
  await assert.rejects(readRequirements(async () => Response.json({})), /Unexpected Ant Games/);
  await assert.rejects(readRequirements(async () => new Response('', { status: 503 })), /HTTP 503/);
});
