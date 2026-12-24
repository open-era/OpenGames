/**
 * OpenGames Sculta 3D Modeling Bridge (`tools/sculta.mjs`).
 * Pure-Rust / WASM headless 3D polyhedral & B-rep modeling via https://github.com/wrong-nebula/sculta.
 * Automatically detects local native `sculta` (SCULTA_BIN / %LOCALAPPDATA%\sculta\bin / ~/.local/bin / PATH)
 * or falls back cleanly to `npx -y sculta-3d` (zero-install WASM).
 *
 * Usage:
 *   node tools/sculta.mjs info [--json]
 *   node tools/sculta.mjs spec [--topic deform|uv|curves|remesh|scene|stdlib]
 *   node tools/sculta.mjs eval <script.sculta> --out <model.glb|model.glb.gz> [--render <preview.png>]
 *     [--scene] [--unit m] [--to-up y|z] [--strict|--no-strict] [--critique] [--size 512] [--view quad] [--json]
 *   node tools/sculta.mjs batch <slug> [--dir assets/sculta] [--out-dir assets/models]
 *     [--render-dir .shots/sculta] [--to-up y|z] [--no-register] [--json]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import {
  ROOT, GAMES_DIR, resolveGame, readGameJson,
  parseArgs, emitResult, failResult, isMainModule,
} from './lib/cli.mjs';

const IS_WIN = process.platform === 'win32';

/** Locate native `sculta` binary or fall back to `npx -y sculta-3d` WASM. */
export function findScultaRuntime(opts = {}) {
  const candidates = [];
  if (opts.bin) candidates.push(String(opts.bin));
  if (process.env.SCULTA_BIN) candidates.push(process.env.SCULTA_BIN);
  if (IS_WIN) {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(path.join(localApp, 'sculta', 'bin', 'sculta.exe'));
    candidates.push(path.join(os.homedir(), '.local', 'bin', 'sculta.exe'));
  } else {
    candidates.push(path.join(os.homedir(), '.local', 'bin', 'sculta'));
    candidates.push('/usr/local/bin/sculta');
  }
  for (const cand of candidates) {
    if (cand && fs.existsSync(cand)) {
      return { kind: 'native', command: cand, prefixArgs: [] };
    }
  }
  const probe = spawnSync(IS_WIN ? 'where' : 'which', [IS_WIN ? 'sculta.exe' : 'sculta'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (probe.status === 0 && probe.stdout.trim()) {
    const first = probe.stdout.trim().split(/\r?\n/)[0].trim();
    if (first && fs.existsSync(first)) {
      return { kind: 'native', command: first, prefixArgs: [] };
    }
  }
  return {
    kind: 'wasm-npx',
    command: IS_WIN ? 'npx.cmd' : 'npx',
    prefixArgs: ['-y', 'sculta-3d'],
  };
}

function runSculta(scultaArgs, opts = {}) {
  const rt = opts.runtime ?? findScultaRuntime(opts);
  const fullArgs = [...rt.prefixArgs, ...scultaArgs];
  const res = spawnSync(rt.command, fullArgs, {
    cwd: opts.cwd ?? ROOT,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
    shell: IS_WIN && /\.cmd$/i.test(rt.command),
  });
  return {
    runtime: rt,
    status: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
    error: res.error ? res.error.message : '',
  };
}

export function getScultaInfo(opts = {}) {
  const rt = findScultaRuntime(opts);
  const v = runSculta(['--version'], { ...opts, runtime: rt });
  return {
    ok: v.status === 0,
    kind: rt.kind,
    command: rt.command,
    version: (v.stdout || v.stderr).trim() || 'unknown',
  };
}

/**
 * Evaluate a `.sculta` script into a watertight `.glb` or `.glb.gz` (converted to Y-up by default for Three.js Stage3D)
 * and optional 4-view studio preview `.png`.
 */
export function evalSculta(scriptPath, opts = {}) {
  const absScript = path.resolve(opts.cwd ?? ROOT, scriptPath);
  if (!fs.existsSync(absScript)) {
    throw Object.assign(new Error(`Sculta script not found: ${scriptPath}`), { code: 'SCULTA_SCRIPT_NOT_FOUND' });
  }
  const outPath = opts.out ? path.resolve(opts.cwd ?? ROOT, opts.out) : '';
  const wantGz = outPath.toLowerCase().endsWith('.glb.gz');
  const toUp = String(opts.toUp ?? 'y').toLowerCase();
  const wantYUp = toUp === 'y';
  const sceneMode = opts.scene !== false;
  const strict = opts.strict !== false;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-sculta-'));
  try {
    const rawGlb = path.join(tmpDir, 'raw.glb');
    const yUpGlb = path.join(tmpDir, 'yup.glb');
    const args = ['eval'];
    if (strict) args.push('--strict');
    else args.push('--no-strict');
    if (sceneMode) args.push('--scene');
    if (opts.unit) args.push('--unit', String(opts.unit));
    if (opts.critique) args.push('--critique');
    if (opts.pivot) args.push('--pivot', String(opts.pivot));
    if (outPath) args.push('--out', rawGlb);
    if (opts.render) {
      const absRender = path.resolve(opts.cwd ?? ROOT, opts.render);
      fs.mkdirSync(path.dirname(absRender), { recursive: true });
      args.push('--render', absRender, '--size', String(opts.size ?? 512), '--view', String(opts.view ?? 'quad'));
    }
    args.push('--json', absScript);

    const evalRes = runSculta(args, opts);
    if (evalRes.status !== 0) {
      const detail = (evalRes.stderr || evalRes.stdout || evalRes.error).trim();
      throw Object.assign(new Error(`sculta eval failed (${evalRes.status}): ${detail}`), {
        code: 'SCULTA_EVAL_FAILED',
      });
    }

    let finalGlbSrc = rawGlb;
    if (outPath && wantYUp && fs.existsSync(rawGlb)) {
      const conv = runSculta(['convert', '--from-up', 'z', '--to-up', 'y', rawGlb, yUpGlb], {
        ...opts,
        runtime: evalRes.runtime,
      });
      if (conv.status !== 0) {
        const detail = (conv.stderr || conv.stdout || conv.error).trim();
        throw Object.assign(new Error(`sculta Y-up convert failed: ${detail}`), { code: 'SCULTA_CONVERT_FAILED' });
      }
      finalGlbSrc = yUpGlb;
    }

    let bytes = 0;
    let rawBytes = 0;
    if (outPath) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      const rawBuf = fs.readFileSync(finalGlbSrc);
      rawBytes = rawBuf.length;
      if (wantGz) {
        const gzBuf = zlib.gzipSync(rawBuf, { level: 9 });
        fs.writeFileSync(outPath, gzBuf);
        bytes = gzBuf.length;
      } else {
        fs.writeFileSync(outPath, rawBuf);
        bytes = rawBuf.length;
      }
    }

    let report = null;
    try {
      report = JSON.parse(evalRes.stdout.trim());
    } catch {
      report = { raw: evalRes.stdout.trim() };
    }

    return {
      ok: true,
      runtime: evalRes.runtime.kind,
      script: path.relative(ROOT, absScript).replace(/\\/g, '/'),
      out: outPath ? path.relative(ROOT, outPath).replace(/\\/g, '/') : null,
      render: opts.render ? path.relative(ROOT, path.resolve(opts.cwd ?? ROOT, opts.render)).replace(/\\/g, '/') : null,
      upAxis: wantYUp ? 'y' : 'z',
      gzipped: wantGz,
      rawBytes,
      bytes,
      kb: +(bytes / 1024).toFixed(2),
      report,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Batch-compile all `*.sculta` scripts under `games/<slug>/assets/sculta/` into Y-up `.glb.gz`
 * under `games/<slug>/assets/models/` + 4-view previews under `games/<slug>/.shots/sculta/`,
 * and optionally register them in `game.json` (`build.data`).
 */
export function batchScultaGame(slug, opts = {}) {
  const gamesDir = opts.gamesDir ?? GAMES_DIR;
  const canonical = resolveGame(slug, gamesDir);
  const gameDir = path.join(gamesDir, canonical);
  const srcDir = path.resolve(gameDir, opts.dir || 'assets/sculta');
  const outDir = path.resolve(gameDir, opts.outDir || 'assets/models');
  const renderDir = opts.renderDir === false ? null : path.resolve(gameDir, opts.renderDir || '.shots/sculta');

  if (!fs.existsSync(srcDir)) {
    throw Object.assign(new Error(`Sculta source folder not found: ${srcDir}`), { code: 'SCULTA_DIR_NOT_FOUND' });
  }
  const scripts = fs
    .readdirSync(srcDir)
    .filter((f) => f.toLowerCase().endsWith('.sculta'))
    .sort();
  if (scripts.length === 0) {
    throw Object.assign(new Error(`No .sculta scripts found in ${srcDir}`), { code: 'SCULTA_NO_SCRIPTS' });
  }

  const runtime = findScultaRuntime(opts);
  const results = [];
  for (const file of scripts) {
    const base = file.slice(0, -'.sculta'.length);
    const outFile = path.join(outDir, `${base}.glb.gz`);
    const renderFile = renderDir ? path.join(renderDir, `${base}.png`) : undefined;
    const r = evalSculta(path.join(srcDir, file), {
      ...opts,
      runtime,
      cwd: gameDir,
      out: outFile,
      render: renderFile,
      scene: opts.scene !== false,
      toUp: opts.toUp ?? 'y',
    });
    results.push({ id: `models/${base}.glb.gz`, relFile: `assets/models/${base}.glb.gz`, ...r });
  }

  let registered = 0;
  if (opts.register !== false) {
    const metaPath = path.join(gameDir, 'game.json');
    const meta = readGameJson(canonical, gamesDir);
    if (!meta.build || typeof meta.build !== 'object') meta.build = {};
    if (!meta.build.data || typeof meta.build.data !== 'object' || Array.isArray(meta.build.data)) {
      meta.build.data = {};
    }
    for (const r of results) {
      meta.build.data[r.id] = r.relFile;
      registered++;
    }
    fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  }

  return {
    ok: true,
    slug: canonical,
    runtime: runtime.kind,
    count: results.length,
    registered,
    models: results,
  };
}

function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  const sub = String(args._[0] || 'info').toLowerCase();

  try {
    if (sub === 'info') {
      const info = getScultaInfo();
      emitResult(info, isJson, (d) => `[sculta] ${d.version} (${d.kind}: ${d.command})`);
      return;
    }
    if (sub === 'spec') {
      const specArgs = ['spec'];
      if (typeof args.topic === 'string' && args.topic) specArgs.push('--topic', args.topic);
      const r = runSculta(specArgs);
      if (r.status !== 0) failResult('SCULTA_SPEC_FAILED', (r.stderr || r.stdout).trim(), '', {}, isJson);
      process.stdout.write(r.stdout);
      return;
    }
    if (sub === 'eval') {
      const script = args._[1];
      if (!script) {
        failResult('MISSING_SCRIPT', 'Usage: node tools/sculta.mjs eval <script.sculta> --out <out.glb|out.glb.gz> [--render <preview.png>] [--json]', '', {}, isJson);
      }
      const res = evalSculta(script, {
        out: typeof args.out === 'string' ? args.out : undefined,
        render: typeof args.render === 'string' ? args.render : undefined,
        scene: args['single-part'] ? false : true,
        strict: args['no-strict'] ? false : true,
        critique: Boolean(args.critique),
        unit: typeof args.unit === 'string' ? args.unit : undefined,
        pivot: typeof args.pivot === 'string' ? args.pivot : undefined,
        toUp: typeof args['to-up'] === 'string' ? args['to-up'] : 'y',
        size: args.size ? Number(args.size) : 512,
        view: typeof args.view === 'string' ? args.view : 'quad',
      });
      emitResult(res, isJson, (d) =>
        `[sculta] Built ${d.out ?? '(dry-run)'} (${d.kb} KB, up=${d.upAxis})${d.render ? ` + preview ${d.render}` : ''}`);
      return;
    }
    if (sub === 'batch') {
      const slug = args._[1];
      if (!slug) {
        failResult('MISSING_SLUG', 'Usage: node tools/sculta.mjs batch <slug> [--dir assets/sculta] [--out-dir assets/models] [--json]', '', {}, isJson);
      }
      const res = batchScultaGame(slug, {
        dir: typeof args.dir === 'string' ? args.dir : undefined,
        outDir: typeof args['out-dir'] === 'string' ? args['out-dir'] : undefined,
        renderDir: args['no-render'] ? false : (typeof args['render-dir'] === 'string' ? args['render-dir'] : undefined),
        toUp: typeof args['to-up'] === 'string' ? args['to-up'] : 'y',
        register: !args['no-register'],
        critique: Boolean(args.critique),
        size: args.size ? Number(args.size) : 512,
      });
      emitResult(res, isJson, (d) =>
        `[sculta] Batch compiled ${d.count} model(s) for ${d.slug} (${d.registered} registered in game.json build.data)`);
      return;
    }
    failResult('UNKNOWN_SUBCOMMAND', `Unknown sculta subcommand "${sub}". Use: info | spec | eval | batch`, '', {}, isJson);
  } catch (err) {
    failResult(err?.code || 'SCULTA_ERROR', err?.message || String(err), '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) main();
