import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { localCargoEnvironment } from './lib/local-cargo-target.mjs';
import { verify } from './desktop-test-profile.mjs';
import { verifyLaunch } from '../e2e/wdio.desktop-test.conf.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try {
  verify();
  const env = localCargoEnvironment([], { env: process.env });
  process.env.CARGO_TARGET_DIR = env.CARGO_TARGET_DIR;
  verifyLaunch();
  if (process.argv[2] === '--preflight') {
    console.log('Desktop-test launch preflight passed; application was not launched.');
    process.exit(0);
  }
  const cli = path.join(root, 'e2e/node_modules/@wdio/cli/bin/wdio.js');
  const result = spawnSync(process.execPath, [cli, 'run', 'wdio.desktop-test.conf.mjs'], { cwd: path.join(root, 'e2e'), env, stdio: 'inherit', windowsHide: true });
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error('Desktop-test launch refused:', error.message);
  process.exitCode = 1;
}
