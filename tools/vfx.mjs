#!/usr/bin/env node
// Keep the published installer byte-for-byte intact. OpenGames installs into engine/vfx.
import path from 'node:path';
import { ROOT, isMainModule } from './lib/cli.mjs';
import { HELP, main as run } from '../engine/vfx/installer.mjs';

export function main(args, out = console.log) {
  const [command] = args;
  if (!command || ['-h', '--help', 'help'].includes(command)) {
    out(HELP.replaceAll('node vfx.mjs', 'node tools/vfx.mjs')
      .replace('the current folder', 'the OpenGames engine folder'));
    return 0;
  }
  if (['list', 'verify', 'update', 'add'].includes(command) && !args.includes('--to')) {
    return run([...args, '--to', path.join(ROOT, 'engine')], out);
  }
  return run(args, out);
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    process.exitCode = await main(args);
  } catch (error) {
    console.error(args.includes('--json') ? JSON.stringify({ error: error.message }) : error.message);
    process.exitCode = Number.isInteger(error.code) ? error.code : 1;
  }
}
