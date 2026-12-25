#!/usr/bin/env node
// Runs all toolchain unit test suites (`tools/**/*.test.mjs`).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib/cli.mjs';

function walkTests(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkTests(full, acc);
    else if (e.isFile() && /\.test\.(?:mjs|js)$/.test(e.name)) acc.push(full);
  }
  return acc;
}

const tests = walkTests(path.join(ROOT, 'tools')).sort();
console.log(`[test-all] Running ${tests.length} toolchain test suite(s)...`);
execFileSync(process.execPath, ['--test', '--test-force-exit', ...tests], {
  cwd: ROOT,
  stdio: 'inherit',
  windowsHide: true,
});
console.log(`[test-all] All ${tests.length} test suite(s) passed.`);
