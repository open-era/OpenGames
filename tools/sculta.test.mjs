import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { batchScultaGame, evalSculta, findScultaRuntime, getScultaInfo } from './sculta.mjs';

const HAS_NATIVE_SCULTA = findScultaRuntime().kind === 'native';

test('findScultaRuntime resolves native binary or npx wasm fallback cleanly', () => {
  const rt = findScultaRuntime();
  assert.ok(rt.kind === 'native' || rt.kind === 'wasm-npx');
  assert.ok(rt.command.length > 0);
});

test('sculta eval compiles watertight Y-up .glb.gz and 4-view studio preview PNG', { skip: !HAS_NATIVE_SCULTA }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-sculta-eval-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const info = getScultaInfo();
  assert.equal(info.ok, true);
  assert.match(info.version, /sculta/i);

  const scriptPath = path.join(dir, 'drone.sculta');
  fs.writeFileSync(scriptPath, [
    'body = box(2, 1.2, 0.5) | bevel("all", 0.08) | smooth(35) | unwrap(45) | mat("hull", color=(0.8, 0.85, 0.9), metallic=0.7, roughness=0.3)',
    'core = cyl(0.3, 0.65) | mat("glow", color=(0.1, 0.9, 1.0), emissive=(0.2, 0.8, 1.0))',
  ].join('\n'), 'utf8');

  const outGlbGz = path.join(dir, 'drone.glb.gz');
  const outPng = path.join(dir, 'drone.png');
  const res = evalSculta(scriptPath, { out: outGlbGz, render: outPng, toUp: 'y', cwd: dir });
  assert.equal(res.ok, true);
  assert.equal(res.upAxis, 'y');
  assert.ok(res.bbox && Array.isArray(res.bbox.size));
  // Sculta Z-up box(2, 1.2, 0.5) + core cyl(0.3, 0.65) -> Y-up GLB must keep height on Y (~0.65) and width on X (~2.0), NOT double-rotated!
  assert.ok(Math.abs(res.bbox.size[0] - 2.0) < 0.15, `expected X width ~2.0, got ${res.bbox.size}`);
  assert.ok(Math.abs(res.bbox.size[1] - 0.65) < 0.15, `expected Y height ~0.65, got ${res.bbox.size}`);
  assert.ok(Math.abs(res.bbox.size[2] - 1.2) < 0.15, `expected Z length ~1.2, got ${res.bbox.size}`);
  assert.equal(res.gzipped, true);
  assert.ok(res.bytes > 100);
  const magic = fs.readFileSync(outGlbGz).subarray(0, 2);
  assert.deepEqual([...magic], [0x1f, 0x8b]);
  assert.ok(fs.existsSync(outPng));
  assert.ok(fs.statSync(outPng).size > 500);
});

test('batchScultaGame works on any folder without game.json and supports --no-gzip (.glb)', { skip: !HAS_NATIVE_SCULTA }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-sculta-batch-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const gameDir = path.join(dir, 'my-vanilla-3d');
  const scultaDir = path.join(gameDir, 'assets', 'sculta');
  fs.mkdirSync(scultaDir, { recursive: true });
  fs.writeFileSync(
    path.join(scultaDir, 'craft.sculta'),
    'hull = cyl(0.6, 1.6) | bevel("top_rim", 0.08) | smooth(35) | unwrap(45) | mat("alloy", color=(0.7,0.8,0.9), metallic=0.8, roughness=0.25)\n',
    'utf8',
  );

  const batch = batchScultaGame(gameDir, { gzip: false });
  assert.equal(batch.ok, true);
  assert.equal(batch.count, 1);
  assert.equal(batch.registered, 0);
  const outGlb = path.join(gameDir, 'assets', 'models', 'craft.glb');
  assert.ok(fs.existsSync(outGlb));
  const magic = (await readFile(outGlb)).subarray(0, 4).toString('ascii');
  assert.equal(magic, 'glTF');
  assert.ok(fs.existsSync(path.join(gameDir, '.shots', 'sculta', 'craft.png')));
});
