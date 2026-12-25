#!/usr/bin/env node
/**
 * Lightweight local HTTP preview server for any HTML5 game or the OpenGames workspace.
 *
 * Usage:
 *   node tools/serve.mjs [path/to/game-dir-or-html] [--port 8080] [--host 127.0.0.1]
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, GAMES_DIR, listGames, parseArgs, isMainModule } from './lib/cli.mjs';
import { startStaticServer } from './lib/static-server.mjs';

function buildIndexHtml() {
  const games = listGames(GAMES_DIR)
    .map((slug) => {
      const dist = path.join(GAMES_DIR, slug, 'dist', 'index.html');
      const raw = path.join(GAMES_DIR, slug, 'index.html');
      const href = fs.existsSync(dist)
        ? `/games/${encodeURIComponent(slug)}/dist/index.html`
        : fs.existsSync(raw)
          ? `/games/${encodeURIComponent(slug)}/index.html`
          : null;
      return href ? { slug, href } : null;
    })
    .filter(Boolean);

  const cards = games.length
    ? games
        .map(
          (g) =>
            `<a class="card" href="${g.href}"><strong>${g.slug}</strong><span>Play →</span></a>`,
        )
        .join('\n')
    : '<p class="empty">No built games in <code>games/</code> yet. Pass any folder or build a game into <code>games/&lt;slug&gt;/dist/index.html</code>.</p>';

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OpenGames — Local Preview Server</title>
<style>
  body{margin:0;min-height:100vh;background:#070c16;color:#e6eef9;font-family:system-ui,sans-serif;padding:40px 24px}
  main{max-width:860px;margin:0 auto}
  h1{margin:0 0 8px;color:#38bdf8}
  p.sub{margin:0 0 24px;color:#94a3b8}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
  a.card{display:flex;justify-content:space-between;align-items:center;padding:16px 18px;border-radius:10px;background:#111a2e;border:1px solid #1e2d4a;color:#f8fafc;text-decoration:none}
  a.card:hover{border-color:#38bdf8;background:#16233d}
  a.card span{color:#38bdf8;font-weight:600;font-size:13px}
  .empty{color:#94a3b8}
</style></head><body><main>
  <h1>OpenGames Local Preview</h1>
  <p class="sub">Framework-free browser game toolbelt · Sculta 3D · OpenVFX · OpenAssets · Playtest</p>
  <div class="grid">${cards}</div>
</main></body></html>`;
}

export async function startPreviewServer(opts = {}) {
  const host = String(opts.host || '127.0.0.1');
  const port = Number(opts.port ?? 8080);
  const target = opts.target ? path.resolve(ROOT, opts.target) : ROOT;
  const isFile = fs.existsSync(target) && fs.statSync(target).isFile();
  const rootDir = isFile ? path.dirname(target) : target;
  const defaultFile = isFile ? path.basename(target) : null;

  return startStaticServer({
    rootDir,
    host,
    port,
    handler: async (req, res) => {
      const pathname = new URL(req.url || '/', `http://${host}:${port || 8080}`).pathname;
      if (defaultFile && (pathname === '/' || pathname === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        fs.createReadStream(path.join(rootDir, defaultFile)).pipe(res);
        return true;
      }
      if (!opts.target && pathname === '/games-index') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(buildIndexHtml());
        return true;
      }
      return false;
    },
  });
}

if (isMainModule(import.meta.url)) {
  const args = parseArgs();
  const target = args._[0];
  const host = typeof args.host === 'string' ? args.host : '127.0.0.1';
  const port = args.port ? Number(args.port) : 8080;
  const srv = await startPreviewServer({ target, host, port });
  console.log(`[serve] Serving ${target || ROOT} at ${srv.url}`);
}
