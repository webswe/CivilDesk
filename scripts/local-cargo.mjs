// Supported local entry point for Rust checks/tests without touching C: build output.
import { spawnSync } from 'node:child_process';
import { localCargoEnvironment } from './lib/local-cargo-target.mjs';

const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage: npm run cargo:local -- test --manifest-path src-tauri/Cargo.toml');
  process.exit(2);
}
try {
  const env = localCargoEnvironment(args);
  const result = spawnSync('cargo', args, { stdio: 'inherit', env, windowsHide: true });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
} catch (error) {
  console.error(`[civildesk] ${error.message}`);
  process.exit(1);
}
