#!/usr/bin/env node
// Prefer the local CLI for offline search. A fresh clone can also use the hosted catalog.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, isMainModule } from './lib/cli.mjs';
import { hostedAssets } from './lib/hosted-assets.mjs';

const root = process.env.OPENASSETS_DIR || path.join(ROOT, '..', 'OpenAssets');
const entry = path.resolve(root, 'tools', 'assets.mjs');
const setup = 'Clone OpenAssets from the OpenGames root with "git clone https://github.com/open-era/OpenAssets.git ../OpenAssets" or set OPENASSETS_DIR to its checkout.';
const installed = existsSync(entry) && existsSync(path.join(root, 'catalog.json'));
const online = isMainModule(import.meta.url) && process.argv.slice(2).includes('--online');
const assets = installed && !online ? await import(pathToFileURL(entry)) : null;

export function search(...args) {
  if (!assets) throw new Error(setup);
  return assets.search(...args);
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    if (online || (!installed && !process.env.OPENASSETS_DIR)) await hostedAssets(args);
    else if (assets) await assets.main(args);
    else if (!args.length || ['help', '--help'].includes(args[0])) console.log(setup);
    else throw new Error(setup);
  } catch (error) {
    console.error(args.includes('--json') ? JSON.stringify({ error: error.message }) : error.message);
    process.exitCode = 1;
  }
}
