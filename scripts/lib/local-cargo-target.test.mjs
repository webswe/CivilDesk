import { describe, expect, it } from 'vitest';
import { LOCAL_CARGO_TARGET, localCargoEnvironment } from './local-cargo-target.mjs';

const local = (args = [], options = {}) => localCargoEnvironment(args, {
  env: { CARGO_TARGET_DIR: 'C:/temporary/native-build' }, platform: 'win32',
  exists: () => true, metadata: () => LOCAL_CARGO_TARGET, ...options,
});

describe('local Cargo target guard', () => {
it('replaces a process-local C: override with the shared E: target', () => {
  const original = { CARGO_TARGET_DIR: 'C:/temporary/native-build' };
  let observed;
  const child = local([], { env: original, metadata: env => { observed = env.CARGO_TARGET_DIR; return LOCAL_CARGO_TARGET; } });
  expect(observed).toBe(LOCAL_CARGO_TARGET);
  expect(child.CARGO_TARGET_DIR).toBe(LOCAL_CARGO_TARGET);
  expect(original.CARGO_TARGET_DIR).toBe('C:/temporary/native-build');
});

it('stops before compilation if E: is unavailable or Cargo resolves elsewhere', () => {
  expect(() => local([], { exists: () => false })).toThrow(/unavailable/);
  expect(() => local([], { metadata: () => 'C:/temporary/native-build' })).toThrow(/expected/);
});

it('rejects command-line target overrides', () => {
  for (const args of [['test', '--target-dir', 'C:/temp'], ['test', '--target-dir=C:/temp'], ['test', '--config', 'build.target-dir="C:/temp"']]) {
    expect(() => local(args)).toThrow(/overrides are disabled/);
  }
});

it('keeps GitHub runner and non-Windows environments unchanged', () => {
  const runner = { GITHUB_ACTIONS: 'true' };
  expect(localCargoEnvironment([], { env: runner, platform: 'win32' })).toBe(runner);
  const linux = {};
  expect(localCargoEnvironment([], { env: linux, platform: 'linux' })).toBe(linux);
});
});
