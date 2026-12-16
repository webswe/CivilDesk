// Local Windows native builds share one explicit E: output directory. This is
// deliberately process-local; GitHub runners keep their own target layouts.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LOCAL_CARGO_TARGET = 'E:/build/cargo-target/civildesk';
const sameTarget = (a, b) => path.win32.normalize(a).toLowerCase() === path.win32.normalize(b).toLowerCase();

function resolvedTarget(env) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const manifest = path.join(root, 'src-tauri', 'Cargo.toml');
  const output = execFileSync('cargo', ['metadata', '--no-deps', '--offline', '--format-version', '1', '--manifest-path', manifest], {
    cwd: root, env, encoding: 'utf8', windowsHide: true,
  });
  return JSON.parse(output).target_directory;
}

export function localCargoEnvironment(args, { env = process.env, platform = process.platform, exists = existsSync, metadata = resolvedTarget } = {}) {
  if (platform !== 'win32' || env.GITHUB_ACTIONS === 'true') return env;
  if (args.some(arg => arg === '--target-dir' || arg.startsWith('--target-dir=') || /build\.target-dir/i.test(arg))) {
    throw new Error('Local Cargo target overrides are disabled. Use the shared E: target to avoid filling C:.');
  }
  if (!exists(LOCAL_CARGO_TARGET)) throw new Error(`Local Cargo target is unavailable: ${LOCAL_CARGO_TARGET}. Native build stopped before compilation.`);
  const childEnv = { ...env, CARGO_TARGET_DIR: LOCAL_CARGO_TARGET };
  const actual = metadata(childEnv);
  if (!sameTarget(actual, LOCAL_CARGO_TARGET)) throw new Error(`Cargo resolved ${actual}; expected ${LOCAL_CARGO_TARGET}. Native build stopped before compilation.`);
  return childEnv;
}
