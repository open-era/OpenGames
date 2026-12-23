/**
 * Stages 17-20 of the 20-Stage Anti-Rubbish Acceptance Gate (`gallery-proof`, `hero-scale`,
 * `anti-placeholder-and-bloom`, `progression-arc`) plus pure craft metric evaluators.
 */

import fs from 'node:fs';
import path from 'node:path';
import { toRelPath } from './cli.mjs';
import { ART_STYLE_RECIPES } from './matrix.mjs';
import { openPage, sleep, tileContactSheet } from './browser-harness.mjs';
import { assertNonBlank, assertZeroPageErrors } from './check-stages.mjs';
import { captureGallery, sha256File } from '../gallery.mjs';

const NON_AVATAR_PROFILES = new Set([
  'pointer-puzzle', 'tactical-strategy', 'physics-builder', 'narrative-rpg', 'custom',
]);

function hexLuminance(hex) {
  return 0.2126 * ((hex >> 16) & 0xff) + 0.7152 * ((hex >> 8) & 0xff) + 0.0722 * (hex & 0xff);
}

/** Derived dynamically from `ART_STYLE_RECIPES`: zero-bloom styles with bright light-paper canvas backgrounds. */
export const LIGHT_PAPER_ART_STYLES = new Set(
  Object.values(ART_STYLE_RECIPES)
    .filter((r) => r.bloomStrength === 0 && hexLuminance(r.palette2d.bgTop) > 150)
    .map((r) => r.id),
);

export function isNonAvatarProfile(genreProfile) {
  return NON_AVATAR_PROFILES.has(String(genreProfile || '').toLowerCase());
}

export function minHeroPxForGenre(genre, genreProfile = '') {
  const gp = String(genreProfile || '').toLowerCase();
  if (gp === 'platformer') return 64;
  if (isNonAvatarProfile(gp)) return 36;
  return /(?:platformer|brawler)/i.test(String(genre || '')) ? 64 : 48;
}

/** Pure evaluator for Stage 18 (`hero-scale`): hero/focal subject screen size + empty-void background bucket check. */
export function evaluateHeroScale(visualMetrics, frameStats, genre = '', genreProfile = '') {
  const minHeroPx = minHeroPxForGenre(genre, genreProfile);
  /** @type {{ code: string, stage: string, message: string }[]} */
  const violations = [];
  const add = (code, message) => violations.push({ code, stage: 'hero-scale', message });

  if (!visualMetrics || typeof visualMetrics !== 'object') {
    add('MISSING_VISUAL_METRICS', 'window.__GAME__.visualMetrics() returned null or non-object.');
    return { ok: false, minHeroPx, violations };
  }

  const heroPx = Math.max(Number(visualMetrics.heroScreenSizePx ?? 0), Number(visualMetrics.focalSubjectSizePx ?? 0));
  if (!(heroPx >= minHeroPx)) {
    add('HERO_TOO_SMALL', `Focal/hero screen size ${heroPx}px is below minimum ${minHeroPx}px required for genre "${genre || genreProfile || 'default'}".`);
  }

  const domPct = Number(frameStats?.dominantBucketPct ?? 0);
  if (domPct > 82) {
    add('EMPTY_VOID_DOMINANT_BG', `Dominant single 4-bit color bucket covers ${domPct}% of the frame (maximum allowed is 82%).`);
  }

  return { ok: violations.length === 0, minHeroPx, violations };
}

/** Pure evaluator for Stage 19 (`anti-placeholder-and-bloom`): actor craft, HUD, textures, depth, and bloom blowout. */
export function evaluateAntiPlaceholderAndBloom(visualMetrics, frameStats, opts = {}) {
  /** @type {{ code: string, stage: string, message: string }[]} */
  const violations = [];

  const add = (code, message) => violations.push({ code, stage: 'anti-placeholder-and-bloom', message });
  if (!visualMetrics || typeof visualMetrics !== 'object') {
    add('MISSING_VISUAL_METRICS', 'window.__GAME__.visualMetrics() returned null or non-object.');
    return { ok: false, violations };
  }
  if (Number(visualMetrics.rawPrimitiveActors ?? 0) > 0) {
    add('RAW_PRIMITIVE_ACTORS', `rawPrimitiveActors is ${visualMetrics.rawPrimitiveActors} (must be 0; replace raw primitive meshes with normalized GLBs or multi-part crafted art).`);
  }
  if (visualMetrics.debugGridActive === true) {
    add('DEBUG_GRID_ACTIVE', 'debugGridActive is true during normal gameplay (disable debug/wireframe grids).');
  }
  if (!visualMetrics.bespokeHudMounted) {
    add('MISSING_BESPOKE_HUD', 'bespokeHudMounted is false (polished/flagship games must mount a custom themed HUD via mountHud).');
  }
  if (
    visualMetrics.backend === '2d' &&
    Number(visualMetrics.boundTextures ?? 0) === 0 &&
    Number(visualMetrics.litMaterialsOrSubparts ?? 0) < 6
  ) {
    add('FLAT_2D_PRIMITIVES', `2D renderer has boundTextures=0 and litMaterialsOrSubparts=${visualMetrics.litMaterialsOrSubparts ?? 0} (requires bound textures or >= 6 layered subparts).`);
  }
  const bloomStrength = Number(visualMetrics.bloomStrength ?? 0);
  if (bloomStrength > 0.26) {
    add('BLOOM_STRENGTH_TOO_HIGH', `bloomStrength is ${bloomStrength} (maximum allowed is 0.26 to prevent muddy glow washout).`);
  }
  const bloomThreshold = Number(visualMetrics.bloomThreshold ?? 1);
  if (bloomStrength > 0.001 && bloomThreshold < 0.88) {
    add('BLOOM_THRESHOLD_TOO_LOW', `bloomThreshold is ${bloomThreshold} (minimum allowed is 0.88 so only emissive highlights bloom).`);
  }
  const minDepthLayers = isNonAvatarProfile(opts?.genreProfile) ? 3 : 5;
  if (visualMetrics.depthLayers !== undefined && Number(visualMetrics.depthLayers) < minDepthLayers) {
    add('INSUFFICIENT_DEPTH_LAYERS', `depthLayers is ${visualMetrics.depthLayers} (minimum allowed is ${minDepthLayers} for profile "${opts?.genreProfile || 'avatar-action'}").`);
  }
  const whitePct = Number(frameStats?.whiteBlowoutPct ?? 0);
  const isLightPaperZeroBloom = bloomStrength <= 0.001 && LIGHT_PAPER_ART_STYLES.has(String(opts?.artStyle || '').toLowerCase());
  const maxWhitePct = isLightPaperZeroBloom ? 45.0 : 6.0;
  if (whitePct > maxWhitePct) {
    add('WHITE_BLOWOUT_WASHOUT', `Blown-out pure-white pixels (R,G,B >= 246) cover ${whitePct}% of the frame (maximum allowed is ${maxWhitePct.toFixed(1)}%).`);
  }
  return { ok: violations.length === 0, violations };
}

/** Combined pure craft & pixel-histogram evaluator for Stages 18 & 19 and negative unit tests. */
export function evaluateCraftMetrics(visualMetrics, frameStats, opts = {}) {
  const hero = evaluateHeroScale(visualMetrics, frameStats, opts.genre, opts.genreProfile);
  const craft = evaluateAntiPlaceholderAndBloom(visualMetrics, frameStats, opts);
  const violations = [...hero.violations, ...craft.violations];
  return { ok: violations.length === 0, minHeroPx: hero.minHeroPx, violations };
}

async function samplePlayFrame(session, relDist, playQuery, stepSec, label, viewport = { width: 1280, height: 720 }) {
  const query = `${String(playQuery || 'dev=1&auto=1&bot=1').replace(/^\?/, '')}&manual=1`;
  const d = await openPage(session, relDist, { width: viewport.width, height: viewport.height, query });
  try {
    await d.load(query);
    await d.waitForReady();
    await d.page.evaluate((dt) => window.__GAME__?.step?.(dt), stepSec);
    await sleep(30);
    assertZeroPageErrors(d, label);
    const stats = await d.frameStats();
    assertNonBlank(stats, label);
    const metrics = await d.page.evaluate(() => window.__GAME__?.visualMetrics?.() ?? null);
    return { stats, metrics };
  } finally {
    await d.close();
  }
}

/** Stage 17: Verify SHA-256-matched `gallery.png` + `gallery.meta.json`, distinct signature vs normal play, and VFX gallery coverage. */
export async function checkGalleryProof(session, slug, relDist, gameDir) {
  const distFile = path.join(gameDir, 'dist', 'index.html');
  const currentSha = sha256File(distFile);
  const galleryPng = path.join(gameDir, '.shots', 'gallery.png');
  const galleryMetaFile = path.join(gameDir, '.shots', 'gallery.meta.json');
  const gameJsonFile = path.join(gameDir, 'game.json');

  let meta = null;
  if (fs.existsSync(gameJsonFile)) {
    try {
      meta = JSON.parse(fs.readFileSync(gameJsonFile, 'utf8'));
    } catch {
      meta = null;
    }
  }
  const vfxBoundCount = Array.isArray(meta?.vfx?.effects) ? meta.vfx.effects.length : 0;

  let galleryMeta = null;
  if (fs.existsSync(galleryPng) && fs.existsSync(galleryMetaFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(galleryMetaFile, 'utf8'));
      if (parsed?.distSha256 === currentSha && parsed?.stats?.signature && parsed?.stats?.uniqueColors >= 24) {
        galleryMeta = parsed;
      }
    } catch {
      galleryMeta = null;
    }
  }
  if (!galleryMeta) {
    galleryMeta = await captureGallery(slug, { session, gamesDir: path.dirname(gameDir) });
  }

  const { stats: playStats } = await samplePlayFrame(
    session, relDist, 'dev=1&auto=1&hud=0', 0.5, 'gallery-proof(normal-play)', { width: 1600, height: 900 },
  );
  if (galleryMeta.stats.signature === playStats.signature) {
    throw new Error(
      `gallery-proof: ?scene=gallery rendered the identical frame signature (${playStats.signature}) as normal ?auto=1 play. Implement a dedicated asset showcase for ?scene=gallery.`,
    );
  }

  let vfxCoverageOk;
  if (vfxBoundCount > 0) {
    const pngNonEmpty = fs.existsSync(galleryPng) && fs.statSync(galleryPng).size > 0;
    const rich = Number(galleryMeta.stats.uniqueColors ?? 0) >= 64;
    if (!pngNonEmpty || !rich) {
      throw new Error(
        `gallery-proof: Game binds ${vfxBoundCount} OpenVFX effect(s), so gallery.png must be non-empty and rich (uniqueColors=${galleryMeta.stats.uniqueColors}, expected >= 64).`,
      );
    }
    vfxCoverageOk = true;
  }

  return {
    distSha256: currentSha,
    uniqueColors: galleryMeta.stats.uniqueColors,
    gallerySignature: galleryMeta.stats.signature,
    playSignature: playStats.signature,
    vfxBoundCount,
    ...(vfxCoverageOk ? { vfxCoverageOk } : {}),
  };
}

export function primaryViewportForMeta(meta) {
  const orient = String(meta?.viewport?.orientation || '').toLowerCase();
  return orient === 'portrait' ? { width: 720, height: 1280 } : { width: 1280, height: 720 };
}

/** Stage 18: Hero / focal subject scale & `<= 82%` dominant background bucket. */
export async function checkHeroScale(session, relDist, playQuery, genre, genreProfile = '', viewport = { width: 1280, height: 720 }) {
  const { stats, metrics } = await samplePlayFrame(session, relDist, playQuery, 1.0, 'hero-scale', viewport);
  const res = evaluateHeroScale(metrics, stats, genre, genreProfile);
  if (!res.ok) throw new Error(`hero-scale: ${res.violations.map((v) => v.message).join(' | ')}`);
  return {
    heroScreenSizePx: Math.max(Number(metrics.heroScreenSizePx ?? 0), Number(metrics.focalSubjectSizePx ?? 0)),
    minHeroPx: res.minHeroPx,
    dominantBucketPct: stats.dominantBucketPct,
  };
}

/** Stage 19: Anti-placeholder craft, bespoke HUD, texture/material richness, depth, and bloom gate. */
export async function checkAntiPlaceholderAndBloom(session, relDist, playQuery, genreProfile = '', viewport = { width: 1280, height: 720 }, artStyle = '') {
  const { stats, metrics } = await samplePlayFrame(session, relDist, playQuery, 1.5, 'anti-placeholder-and-bloom', viewport);
  const res = evaluateAntiPlaceholderAndBloom(metrics, stats, { genreProfile, artStyle });
  if (!res.ok) throw new Error(`anti-placeholder-and-bloom: ${res.violations.map((v) => v.message).join(' | ')}`);
  return {
    backend: metrics.backend,
    rawPrimitiveActors: metrics.rawPrimitiveActors,
    bespokeHudMounted: metrics.bespokeHudMounted,
    boundTextures: metrics.boundTextures,
    litMaterialsOrSubparts: metrics.litMaterialsOrSubparts,
    bloomStrength: metrics.bloomStrength,
    bloomThreshold: metrics.bloomThreshold,
    whiteBlowoutPct: stats.whiteBlowoutPct,
  };
}

/** Stage 20: 180s bot progression arc (`t=10..180s`) verifying `>= 3` signatures, progression, & optional `film-3min.png`. */
export async function checkProgressionArc(session, relDist, opts = {}) {
  const query = 'dev=1&auto=1&bot=1&manual=1';
  const checkpoints = [10, 40, 75, 110, 145, 180];
  const vp = opts?.viewport ?? { width: 1280, height: 720 };
  const d = await openPage(session, relDist, { width: vp.width, height: vp.height, query });
  try {
    await d.load(query);
    await d.waitForReady();

    let elapsed = 0;
    let prevSimTime = -1;
    let restarts = 0;
    let maxScore = 0;
    let maxWave = 0;
    const signatures = new Set();
    const progStates = new Set();
    const timeline = [];
    const frames = [];

    for (const targetSec of checkpoints) {
      while (elapsed < targetSec) {
        const chunk = Math.min(10, targetSec - elapsed);
        await d.page.evaluate((dt) => window.__GAME__?.step?.(dt), chunk);
        elapsed += chunk;
      }
      await sleep(25);
      const snap = await d.page.evaluate(() => window.__GAME__?.renderToText?.() ?? null);
      const buf = await d.page.screenshot({ type: 'png' });
      const stats = await d.frameStatsFromBuffer(buf);
      assertNonBlank(stats, `progression-arc@${targetSec}s`);
      signatures.add(stats.signature);

      const simT = Number(snap?.time ?? 0);
      if (prevSimTime > 0 && simT < prevSimTime) restarts += 1;
      prevSimTime = simT;

      const score = Number(snap?.score ?? 0);
      const wave = snap?.wave ?? null;
      const level = snap?.level ?? null;
      if (score > maxScore) maxScore = score;
      if (typeof wave === 'number' && wave > maxWave) maxWave = wave;
      progStates.add(`${score}|${wave ?? ''}|${level ?? ''}`);
      timeline.push({ atSec: targetSec, score, wave, level, mode: snap?.mode ?? null, signature: stats.signature });
      frames.push({
        buffer: buf,
        label: `t=${targetSec}s w=${wave ?? '-'} s=${score} ${snap?.mode ?? ''}`.trim(),
      });
    }

    assertZeroPageErrors(d, 'progression-arc');
    const minSigs = isNonAvatarProfile(opts?.genreProfile) ? 2 : 3;
    if (signatures.size < minSigs) {
      throw new Error(`progression-arc: Expected >= ${minSigs} distinct frame signatures across 180s bot play, got ${signatures.size}.`);
    }
    if (progStates.size < 2) {
      throw new Error(`progression-arc: Score, wave, and level failed to progress across t=10s..180s (remained ${Array.from(progStates)[0]}).`);
    }
    if (restarts >= 3 && maxWave <= 1 && maxScore < 20) {
      throw new Error(`progression-arc: Bot repeatedly died/restarted (${restarts}x) in wave 1 without meaningful progression (maxScore=${maxScore}).`);
    }

    let film3Min = null;
    if (opts?.gameDir) {
      const stitched = await tileContactSheet(frames, path.join(opts.gameDir, '.shots', 'film-3min.png'), 3, session);
      film3Min = toRelPath(stitched.outPath);
    }

    return { distinctSignatures: signatures.size, distinctProgressionStates: progStates.size, restarts, film3Min, timeline };
  } finally {
    await d.close();
  }
}
