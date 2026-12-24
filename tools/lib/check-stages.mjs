/**
 * Browser & unit-test helper stages for `tools/check.mjs` (The 20-Stage Anti-Rubbish Acceptance Gate).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as esbuild from 'esbuild';
import { ROOT, ensureTmpDir, pruneEmptyTmpDirs, toRelPath, walkFiles } from './cli.mjs';
import { launchSession, openPage, tileContactSheet, PAD, sleep } from './browser-harness.mjs';

/** Stage 3: Bundle `.ts` unit tests via esbuild and run via `node --test`. */
export async function runGameUnitTests(gameDir, slug) {
  const testFiles = walkFiles(path.join(gameDir, 'tests'), (_full, name) => /\.test\.(?:ts|mts|mjs|js)$/.test(name));
  if (testFiles.length === 0) return { files: 0, skipped: true };

  const nestedTmpDir = fs.mkdtempSync(path.join(ensureTmpDir(), `unit-${slug}-`));
  const compiled = [];
  try {
    for (let i = 0; i < testFiles.length; i++) {
      const f = testFiles[i];
      if (/\.(?:mjs|js)$/.test(f)) {
        compiled.push(f);
        continue;
      }
      const out = path.join(nestedTmpDir, `unit-${process.pid}-${i}-${Date.now()}.mjs`);
      await esbuild.build({
        entryPoints: [f], outfile: out, bundle: true, platform: 'node', format: 'esm',
        target: 'es2022', external: ['three', 'esbuild'], tsconfig: path.join(ROOT, 'tsconfig.base.json'), logLevel: 'silent',
      });
      compiled.push(out);
    }
    execFileSync(process.execPath, ['--test', ...compiled], {
      cwd: ROOT, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { files: testFiles.length, passed: true };
  } finally {
    fs.rmSync(nestedTmpDir, { recursive: true, force: true });
    pruneEmptyTmpDirs();
  }
}

export function assertNonBlank(stats, label) {
  if (!stats || stats.uniqueColors < 3 || stats.stdev < 0.8) {
    throw new Error(`${label}: Canvas appears blank or flat (uniqueColors=${stats?.uniqueColors}, stdev=${stats?.stdev}).`);
  }
}

export function assertZeroPageErrors(driver, label) {
  if (driver.errors.length > 0) {
    throw new Error(`${label}: ${driver.errors[0].type}: ${driver.errors[0].text}`);
  }
}

/** Stages 7 & 8: HTTP boot and `file://` standalone boot. */
export async function checkBootStage(session, relDist, playQuery, isFile) {
  const label = isFile ? 'file-boot' : 'http-boot';
  const query = `${String(playQuery || 'dev=1&auto=1&bot=1').replace(/^\?/, '')}&manual=1`;
  const d = await openPage(session, relDist, { file: isFile, query });
  try {
    await d.load(query);
    await d.waitForReady();
    await d.page.evaluate(() => window.__GAME__?.step?.(0.5));
    await sleep(30);
    assertZeroPageErrors(d, label);
    const stats = await d.frameStats();
    assertNonBlank(stats, label);
    return { stats };
  } finally {
    await d.close();
  }
}

/** Stage 9: Blind start from normal title screen without `auto=1`. */
export async function checkBlindStart(session, relDist) {
  const d = await openPage(session, relDist, { query: '' });
  try {
    await d.load('');
    await d.waitForReady();
    const initial = await d.page.evaluate(() => window.__GAME__?.renderToText?.()?.mode ?? null);
    if (initial !== 'title') {
      throw new Error(`blind-start: Expected initial boot mode "title" without ?auto=1, got "${initial}".`);
    }
    await d.page.keyboard.press('Space');
    await sleep(140);
    let after = await d.page.evaluate(() => window.__GAME__?.renderToText?.()?.mode ?? null);
    if (after === 'title') {
      await d.page.mouse.click(d.width / 2, d.height / 2);
      await sleep(140);
      after = await d.page.evaluate(() => window.__GAME__?.renderToText?.()?.mode ?? null);
    }
    if (after === 'title') {
      await d.page.keyboard.press('Enter');
      await sleep(140);
      after = await d.page.evaluate(() => window.__GAME__?.renderToText?.()?.mode ?? null);
    }
    assertZeroPageErrors(d, 'blind-start');
    if (after !== 'playing' && after !== 'victory' && after !== 'gameover') {
      throw new Error(`blind-start: Expected transition into "playing" after Space/Center-Click, remained "${after}".`);
    }
    return { initialMode: initial, activeMode: after };
  } finally {
    await d.close();
  }
}

/** Stage 10: 9 stepped frames over 45s with bot + contact sheet stitching. */
export async function checkSteppedPlay(session, relDist, gameDir) {
  const query = 'dev=1&auto=1&bot=1&manual=1';
  const d = await openPage(session, relDist, { query });
  try {
    await d.load(query);
    await d.waitForReady();
    const frames = [];
    const signatures = new Set();
    let prevTime = -1;
    for (let i = 0; i < 9; i++) {
      await d.page.evaluate(() => window.__GAME__?.step?.(5));
      await sleep(25);
      const snap = await d.page.evaluate(() => window.__GAME__?.renderToText?.());
      const clockMoved = Boolean(snap && (snap.time > prevTime || (prevTime > 0 && snap.time > 0 && snap.time < prevTime)));
      if (!clockMoved) {
        throw new Error(`stepped-play: Simulation clock did not advance at step ${i + 1} (time=${snap?.time}, prev=${prevTime}).`);
      }
      prevTime = snap.time;
      const buf = await d.page.screenshot({ type: 'png' });
      const stats = await d.frameStatsFromBuffer(buf);
      assertNonBlank(stats, `stepped-play#${i + 1}`);
      signatures.add(stats.signature);
      frames.push({ buffer: buf, label: `#${i + 1} t=${snap.time.toFixed(1)}s ${snap.mode} score=${snap.score}` });
    }
    assertZeroPageErrors(d, 'stepped-play');
    if (signatures.size < 2) {
      throw new Error('stepped-play: Rendered pixels remained frozen across all 9 stepped frames.');
    }
    const outPath = path.join(gameDir, '.shots', 'contact-sheet.png');
    const sheet = await tileContactSheet(frames, outPath, 3, session);
    return { finalTime: prevTime, distinctSignatures: signatures.size, contactSheet: toRelPath(sheet.outPath) };
  } finally {
    await d.close();
  }
}

/** Pure evaluator for Stage 11 (`realtime`) simulation freeze & continuous screen-shake ceilings. */
export function evaluateRealtimeFeel(telemetry) {
  const frames = Number(telemetry?.frames ?? 0);
  const playingSamples = Number(telemetry?.playingSamples ?? 0);
  const deltaTotalTicks = Number(telemetry?.deltaTotalTicks ?? 0);
  const simFrozenPct = Number(telemetry?.simFrozenPct ?? 0);
  const hasFeelStats = Boolean(telemetry?.hasFeelStats);
  const meanTrauma = telemetry?.meanTrauma;
  const peakTrauma = telemetry?.peakTrauma;
  /** @type {{ code: string, stage: string, message: string }[]} */
  const violations = [];
  const enoughSamples = frames >= 60 || (hasFeelStats && deltaTotalTicks >= 60);
  if (playingSamples > 0 && enoughSamples && Number.isFinite(simFrozenPct) && simFrozenPct > 12) {
    violations.push({
      code: 'EXCESSIVE_SIM_FREEZE',
      stage: 'realtime',
      message: `realtime: Excessive simulation freeze/hitstop (${simFrozenPct}% of frames frozen, limit <= 12%). Pass feel: false or throttle hitstop.`,
    });
  }
  if (hasFeelStats && typeof meanTrauma === 'number' && Number.isFinite(meanTrauma) && meanTrauma > 0.55) {
    violations.push({
      code: 'EXCESSIVE_CAMERA_TRAUMA',
      stage: 'realtime',
      message: `realtime: Excessive continuous screen shake (meanTrauma=${meanTrauma}, peakTrauma=${peakTrauma ?? meanTrauma}, limit <= 0.55). Pass feel: false on StageVfx or dampen trauma.`,
    });
  }
  return { ok: violations.length === 0, violations };
}

/** Stage 11: Real-time requestAnimationFrame progression, FPS & feel telemetry probe. */
export async function checkRealtime(session, relDist, quick) {
  const d = await openPage(session, relDist, { query: 'dev=1&auto=1&bot=1' });
  try {
    await d.load('dev=1&auto=1&bot=1');
    await d.waitForReady();
    const t0 = await d.page.evaluate(() => window.__GAME__?.renderToText?.()?.time ?? 0);
    await d.resetFps();
    await d.page.evaluate(() => {
      const g = window.__GAME__;
      const f0 = typeof g?.getFeelStats === 'function' ? g.getFeelStats() : null;
      const P = (window.__feelProbe = {
        active: true,
        rafId: 0,
        playingSamples: 0,
        frozenSamples: 0,
        traumaSamples: 0,
        traumaSum: 0,
        peakTrauma: 0,
        hasFeelStats: Boolean(f0 && typeof f0 === 'object'),
        startHitstopTicks: Number(f0?.hitstopTicks ?? 0),
        startTotalTicks: Number(f0?.totalTicks ?? 0),
        lastTick: null,
        lastCheckMs: 0,
      });
      const sample = (now) => {
        if (!P.active) return;
        try {
          const game = window.__GAME__;
          const snap = typeof game?.renderToText === 'function' ? game.renderToText() : null;
          const mode = snap?.mode ?? null;
          const feel = typeof game?.getFeelStats === 'function' ? game.getFeelStats() : null;
          if (feel && typeof feel === 'object') {
            P.hasFeelStats = true;
            const tr = Number(feel.trauma ?? 0);
            if (Number.isFinite(tr) && mode === 'playing') {
              P.traumaSamples += 1;
              P.traumaSum += tr;
              if (tr > P.peakTrauma) P.peakTrauma = tr;
            }
          }
          if (mode === 'playing') {
            const curTick = typeof snap?.tick === 'number'
              ? snap.tick
              : (typeof snap?.time === 'number' ? snap.time : null);
            if (curTick !== null) {
              if (P.lastTick === null) {
                P.lastTick = curTick;
                P.lastCheckMs = now;
              } else if (now - P.lastCheckMs >= 14) {
                P.playingSamples += 1;
                if (curTick === P.lastTick) P.frozenSamples += 1;
                P.lastTick = curTick;
                P.lastCheckMs = now;
              }
            }
          } else {
            P.lastTick = null;
            P.lastCheckMs = now;
          }
        } catch { /* never disrupt game loop */ }
        P.rafId = window.requestAnimationFrame(sample);
      };
      P.rafId = window.requestAnimationFrame(sample);
    });
    await sleep(quick ? 1200 : 3000);
    const feel = await d.page.evaluate(() => {
      const P = window.__feelProbe;
      if (!P) {
        return {
          hasFeelStats: false, playingSamples: 0, frozenSamples: 0,
          deltaTotalTicks: 0, simFrozenPct: 0, meanTrauma: null, peakTrauma: null,
        };
      }
      P.active = false;
      if (P.rafId) window.cancelAnimationFrame(P.rafId);
      const game = window.__GAME__;
      const f1 = typeof game?.getFeelStats === 'function' ? game.getFeelStats() : null;
      let simFrozenPct = P.playingSamples > 0 ? +((P.frozenSamples / P.playingSamples) * 100).toFixed(2) : 0;
      const hasFeelStats = P.hasFeelStats || Boolean(f1 && typeof f1 === 'object');
      let deltaTotalTicks = 0;
      if (f1 && typeof f1 === 'object') {
        const dTotal = Number(f1.totalTicks ?? 0) - P.startTotalTicks;
        const dHitstop = Number(f1.hitstopTicks ?? 0) - P.startHitstopTicks;
        if (Number.isFinite(dTotal) && dTotal > 0 && Number.isFinite(dHitstop)) {
          deltaTotalTicks = dTotal;
          simFrozenPct = +((Math.max(0, dHitstop) / dTotal) * 100).toFixed(2);
        } else if (typeof f1.simFrozenPct === 'number' && Number.isFinite(f1.simFrozenPct)) {
          simFrozenPct = +f1.simFrozenPct.toFixed(2);
        }
      }
      const meanTrauma = P.traumaSamples > 0 ? +(P.traumaSum / P.traumaSamples).toFixed(3) : null;
      const peakTrauma = P.traumaSamples > 0 ? +P.peakTrauma.toFixed(3) : null;
      return {
        hasFeelStats,
        playingSamples: P.playingSamples,
        frozenSamples: P.frozenSamples,
        deltaTotalTicks,
        simFrozenPct,
        meanTrauma,
        peakTrauma,
      };
    });
    const fps = await d.fpsStats();
    const t1 = await d.page.evaluate(() => window.__GAME__?.renderToText?.()?.time ?? 0);
    assertZeroPageErrors(d, 'realtime');
    if (!fps || fps.frames < (quick ? 10 : 25)) throw new Error(`realtime: Too few rAF frames (${fps?.frames ?? 0}).`);
    if (!(t1 > t0)) throw new Error(`realtime: Simulation clock did not advance (${t0} -> ${t1}).`);
    const feelCheck = evaluateRealtimeFeel({ frames: fps.frames, ...feel });
    if (!feelCheck.ok) {
      throw new Error(feelCheck.violations.map((v) => v.message).join(' | '));
    }
    return {
      fps: fps.fps,
      frames: fps.frames,
      simDeltaSec: +(t1 - t0).toFixed(2),
      simFrozenPct: feel.simFrozenPct,
      meanTrauma: feel.meanTrauma,
      peakTrauma: feel.peakTrauma,
    };
  } finally {
    await d.close();
  }
}

/** Stage 12: User-gesture WebAudio unlock & live waveform RMS/peak gate. */
export async function checkSound(sharedServer, relDist, gpu) {
  const audioSession = await launchSession({ userGesture: true, server: sharedServer, gpu });
  try {
    const d = await openPage(audioSession, relDist, { query: 'dev=1', audio: true });
    try {
      await d.load('dev=1');
      await d.waitForReady();
      await d.page.mouse.click(d.width / 2, d.height / 2);
      await d.page.keyboard.press('Space');
      await d.page.evaluate(() => window.__GAME__?.setBot?.(true));
      let running = 0, rms = 0, peak = 0, contexts = 0;
      for (let i = 0; i < 12; i++) {
        if (i === 4 || i === 8) {
          await d.page.keyboard.press('Space');
          await d.page.mouse.click(d.width / 2, d.height / 2);
        }
        await sleep(110);
        const s = await d.audioSample();
        if (s) {
          contexts = Math.max(contexts, s.contexts);
          running = Math.max(running, s.running);
          rms = Math.max(rms, s.rms);
          peak = Math.max(peak, s.peak);
        }
      }
      assertZeroPageErrors(d, 'sound');
      if (running < 1) throw new Error(`sound: Expected >= 1 running AudioContext after gesture, got ${running}.`);
      if (!(rms >= 0.002)) throw new Error(`sound: Audio output too quiet or silent (rms=${rms}, expected >= 0.002).`);
      if (!(peak < 0.99)) throw new Error(`sound: Audio output clipping (peak=${peak}, expected < 0.99).`);
      return { contexts, running, rms, peak };
    } finally {
      await d.close();
    }
  } finally {
    await audioSession.close();
  }
}

/** Stage 13: Standard Gamepad `A` / `START` start check. */
export async function checkGamepad(session, relDist) {
  const d = await openPage(session, relDist, { query: 'dev=1', pad: true });
  try {
    await d.load('dev=1');
    await d.waitForReady();
    await d.padTap(PAD.A, 90);
    await sleep(140);
    let mode = await d.page.evaluate(() => window.__GAME__?.renderToText?.()?.mode ?? null);
    if (mode === 'title') {
      await d.padTap(PAD.START, 90);
      await sleep(140);
      mode = await d.page.evaluate(() => window.__GAME__?.renderToText?.()?.mode ?? null);
    }
    assertZeroPageErrors(d, 'gamepad');
    if (mode === 'title') throw new Error('gamepad: Pressing Gamepad A / START did not start gameplay from title.');
    return { activeMode: mode };
  } finally {
    await d.close();
  }
}

/** Stage 14: Responsive desktop & mobile touch viewports with zero scroll overflow. */
export async function checkResponsive(session, relDist, playQuery) {
  const specs = [
    { w: 1920, h: 1080, touch: false }, { w: 1280, h: 720, touch: false },
    { w: 844, h: 390, touch: true }, { w: 390, h: 844, touch: true },
  ];
  const query = `${String(playQuery || 'dev=1&auto=1&bot=1').replace(/^\?/, '')}&manual=1`;
  const results = [];
  for (const sp of specs) {
    const d = await openPage(session, relDist, { width: sp.w, height: sp.h, touch: sp.touch, query });
    try {
      await d.load(query);
      await d.waitForReady();
      await d.page.evaluate(() => window.__GAME__?.step?.(0.5));
      await sleep(30);
      const ov = await d.page.evaluate(() => ({
        sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
        iw: window.innerWidth, ih: window.innerHeight,
      }));
      assertZeroPageErrors(d, `responsive(${sp.w}x${sp.h})`);
      if (ov.sw > ov.iw || ov.sh > ov.ih) {
        throw new Error(`responsive(${sp.w}x${sp.h}): Scroll overflow detected (${ov.sw}x${ov.sh} > ${ov.iw}x${ov.ih}).`);
      }
      const stats = await d.frameStats();
      assertNonBlank(stats, `responsive(${sp.w}x${sp.h})`);
      results.push({ viewport: `${sp.w}x${sp.h}`, touch: sp.touch, uniqueColors: stats.uniqueColors });
    } finally {
      await d.close();
    }
  }
  return { viewports: results };
}

/** Stage 15: Seeded input fuzzing + `localStorage` `<slug>.` prefix check. */
export async function checkFuzz(session, relDist, slug, gameId, quick) {
  const d = await openPage(session, relDist, { query: 'auto=1' });
  try {
    await d.load('auto=1');
    await d.waitForReady();
    const bootStorageKeys = await d.page.evaluate(() => { try { return Object.keys(localStorage); } catch { return []; } });
    const badBootKeys = bootStorageKeys.filter((k) => !k.startsWith(`${slug}.`) && !k.startsWith(`${gameId}.`) && k !== 'portal.lang');
    if (badBootKeys.length > 0) {
      throw new Error(`fuzz: Unprefixed localStorage key(s) written at boot: ${badBootKeys.join(', ')} (expected "${slug}." prefix).`);
    }
    await d.page.evaluate(() => { try { localStorage.clear(); } catch { /* ignore */ } });
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Enter', 'Escape', 'KeyP', 'KeyR', 'ShiftLeft', 'KeyE'];
    let s = 0x13579bdf;
    const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const endAt = Date.now() + (quick ? 2200 : 8000);
    const held = new Set();
    while (Date.now() < endAt) {
      const r = rnd();
      if (r < 0.5) {
        const k = keys[Math.floor(rnd() * keys.length)];
        if (held.has(k)) { await d.page.keyboard.up(k); held.delete(k); }
        else { await d.page.keyboard.down(k); held.add(k); }
      } else if (r < 0.8) {
        await d.page.mouse.move(10 + rnd() * (d.width - 20), 10 + rnd() * (d.height - 20));
      } else {
        await d.page.mouse.click(10 + rnd() * (d.width - 20), 10 + rnd() * (d.height - 20));
      }
      await sleep(22);
    }
    for (const k of held) await d.page.keyboard.up(k).catch(() => {});
    assertZeroPageErrors(d, 'fuzz');
    const storageKeys = await d.page.evaluate(() => { try { return Object.keys(localStorage); } catch { return []; } });
    const badKeys = storageKeys.filter((k) => !k.startsWith(`${slug}.`) && !k.startsWith(`${gameId}.`) && k !== 'portal.lang');
    if (badKeys.length > 0) {
      throw new Error(`fuzz: Unprefixed localStorage key(s) written: ${badKeys.join(', ')} (expected "${slug}." prefix).`);
    }
    return { storageKeys };
  } finally {
    await d.close();
  }
}

const I18N_LEAK_RE = /(?<![/@\w.-])([a-z]{2,20}(?:[_-][a-z0-9]+)*\.[a-z][a-zA-Z0-9_-]{1,31}(?:\.[a-z][a-zA-Z0-9_-]{1,31})?)(?![/\w.-])/g;
const I18N_NON_KEY_PREFIXES = new Set(['www', 'http', 'https', 'mailto', 'file', 'blob', 'data']);
const I18N_NON_KEY_SUFFIXES = new Set([
  'com', 'org', 'net', 'io', 'ai', 'dev', 'app', 'gg', 'co', 'edu', 'gov', 'me', 'tv', 'xyz',
  'html', 'htm', 'json', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'css', 'png', 'jpg', 'jpeg',
  'gif', 'webp', 'svg', 'glb', 'gltf', 'gz', 'mp3', 'wav', 'ogg', 'mp4', 'webm', 'txt', 'md',
  'xml', 'pdf', 'zip', 'wasm',
]);

/** Detect leaked raw dot-separated i18n keys (e.g. `hud.score`, `popup.dmg`) in visible DOM text. */
export function findLeakedI18nKeys(text) {
  if (!text || typeof text !== 'string') return [];
  const found = [];
  const seen = new Set();
  I18N_LEAK_RE.lastIndex = 0;
  let m;
  while ((m = I18N_LEAK_RE.exec(text)) !== null) {
    const token = m[1];
    const parts = token.split('.');
    const first = parts[0].toLowerCase();
    const last = parts[parts.length - 1].toLowerCase();
    if (I18N_NON_KEY_PREFIXES.has(first) || I18N_NON_KEY_SUFFIXES.has(last)) continue;
    if (!seen.has(token)) {
      seen.add(token);
      found.push(token);
    }
  }
  return found;
}

/** Stage 16: `lang=xx` pseudolocale box mode, bespoke HUD i18n telemetry, raw key leak & configured languages verification. */
export async function checkI18n(session, relDist, languages, opts = {}) {
  const codes = Array.from(new Set(['xx', ...(Array.isArray(languages) ? languages : ['en'])]));
  const strictLeaks = String(opts?.quality || 'polished').toLowerCase() !== 'prototype';
  const verified = [];
  const leakedI18nKeys = [];
  let hudTelemetry = null;
  for (const code of codes) {
    const query = `dev=1&auto=1&bot=1&manual=1&lang=${encodeURIComponent(code)}`;
    const d = await openPage(session, relDist, { query, locale: code === 'xx' ? 'en-US' : code });
    try {
      await d.load(query);
      await d.waitForReady();
      await d.page.evaluate(() => window.__GAME__?.step?.(0.5));
      await sleep(25);
      assertZeroPageErrors(d, `i18n(${code})`);
      const snap = await d.page.evaluate(() => window.__GAME__?.renderToText?.());
      if (!snap?.lang || snap.lang.toLowerCase() !== code.toLowerCase()) {
        throw new Error(`i18n(${code}): Expected renderToText().lang === "${code}", got "${snap?.lang ?? 'missing'}".`);
      }
      const stats = await d.frameStats();
      assertNonBlank(stats, `i18n(${code})`);

      const bodyText = await d.page.evaluate(() => (document.body ? document.body.innerText : ''));
      const leaks = findLeakedI18nKeys(bodyText);
      if (leaks.length > 0) {
        if (strictLeaks) {
          throw new Error(
            `i18n(${code}): Leaked raw i18n key(s) in visible DOM text: ${leaks.slice(0, 6).join(', ')}. Register every ctx.t(...) key in meta.i18n.`,
          );
        }
        for (const k of leaks) {
          if (!leakedI18nKeys.includes(k)) leakedI18nKeys.push(k);
        }
      }

      if (code.toLowerCase() === 'xx') {
        hudTelemetry = await d.page.evaluate(() => {
          const hudRoot = document.querySelector('.og-custom-hud');
          if (!hudRoot || hudRoot.classList.contains('og-hidden') || hudRoot.childNodes.length === 0) {
            return null;
          }
          const walker = document.createTreeWalker(hudRoot, NodeFilter.SHOW_TEXT);
          let localized = 0;
          const unlocalized = [];
          let node;
          while ((node = walker.nextNode())) {
            const text = (node.nodeValue || '').trim();
            if (!text) continue;
            const parent = node.parentElement;
            if (!parent) continue;
            const tag = parent.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE') continue;
            const cs = window.getComputedStyle(parent);
            if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
            const rect = parent.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) continue;
            if (text.includes('□')) {
              localized += 1;
            } else if (/\p{L}{2,}/u.test(text) && text !== 'II') {
              unlocalized.push(text.slice(0, 48));
            }
          }
          const total = localized + unlocalized.length;
          return {
            totalTextNodes: total,
            hudLocalizedRatio: total > 0 ? +(localized / total).toFixed(2) : 1,
            unlocalizedHudSamples: unlocalized.slice(0, 8),
          };
        });
      }

      verified.push(code);
    } finally {
      await d.close();
    }
  }
  const detail = { languagesVerified: verified };
  if (leakedI18nKeys.length > 0) {
    detail.leakedI18nKeys = leakedI18nKeys.slice(0, 10);
  }
  if (hudTelemetry) {
    detail.hudLocalizedRatio = hudTelemetry.hudLocalizedRatio;
    detail.unlocalizedHudSamples = hudTelemetry.unlocalizedHudSamples;
    if (hudTelemetry.totalTextNodes > 0 && hudTelemetry.hudLocalizedRatio < 0.5) {
      detail.warning = `i18n-hud-coverage: Only ${Math.round(hudTelemetry.hudLocalizedRatio * 100)}% of visible bespoke HUD text nodes localized under ?lang=xx (samples: ${hudTelemetry.unlocalizedHudSamples.slice(0, 3).join(', ')}).`;
    }
  }
  return detail;
}

export {
  minHeroPxForGenre,
  evaluateHeroScale,
  evaluateAntiPlaceholderAndBloom,
  evaluateCraftMetrics,
  checkGalleryProof,
  checkHeroScale,
  checkAntiPlaceholderAndBloom,
  checkProgressionArc,
  primaryViewportForMeta,
} from './craft-stages.mjs';
