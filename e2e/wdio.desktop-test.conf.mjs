// Runs only the dedicated desktop-test binary and never resets an existing profile.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verify } from '../scripts/desktop-test-profile.mjs';
import { waitForAppExit } from './lib/process.mjs';
import { seedHistoricalChallenge } from './lib/historical-challenge-fixture.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const target = 'E:/build/cargo-target/civildesk';
const binary = path.join(target, 'debug', 'civildesk-desktop-test.exe');
const results = path.join(here, 'results', 'desktop-test');
let driver;

export function verifyLaunch() {
  verify();
  if (path.win32.normalize(process.env.CARGO_TARGET_DIR || '').toLowerCase() !== path.win32.normalize(target).toLowerCase()) throw new Error('Desktop test requires the checked E: Cargo target.');
  if (!fs.statSync(binary).isFile()) throw new Error('Dedicated desktop-test binary is missing.');
  const built = fs.statSync(binary).mtimeMs;
  for (const source of ['src-tauri/tauri.desktop-test.conf.json', 'src-tauri/src/lib.rs', 'src-tauri/src/desktop_test.rs', 'src-tauri/src/notion/mod.rs', 'src-tauri/src/notion/secrets.rs', 'src-tauri/src/brightspace.rs']) {
    if (fs.statSync(path.join(root, source)).mtimeMs > built) throw new Error('Desktop-test binary is stale: ' + source);
  }
  const supplied = process.env.CIVILDESK_E2E_DRIVER_PATH;
  if (!supplied || !path.isAbsolute(supplied)) throw new Error('A verified WebView2 driver path is required.');
  const resolved = fs.realpathSync.native(supplied);
  const base = fs.realpathSync.native(process.env.RUNNER_TEMP || os.tmpdir());
  const parts = path.relative(base, resolved).split(path.sep);
  if (parts.length !== 2 || !/^civildesk-e2e-webdriver-[a-f0-9]{32}$/.test(parts[0]) || parts[1].toLowerCase() !== 'msedgedriver.exe') throw new Error('Driver is outside a verified disposable directory.');
  return resolved;
}

fs.mkdirSync(results, { recursive: true });
export const config = {
  runner: 'local', hostname: '127.0.0.1', port: 4457,
  specs: ['./specs/17-desktop-french.e2e.mjs'], maxInstances: 1,
  capabilities: [{ maxInstances: 1, 'wdio:enforceWebDriverClassic': true, 'tauri:options': { application: binary } }],
  logLevel: 'warn', outputDir: results, waitforTimeout: 15000, connectionRetryTimeout: 120000, connectionRetryCount: 1,
  framework: 'mocha', mochaOpts: { ui: 'bdd', timeout: 90000 }, reporters: ['spec'],
  onPrepare: async () => {
    const nativeDriver = verifyLaunch(); // Must pass before any application session.
    seedHistoricalChallenge(); // Guarded synthetic profile only; never changes bundled content.
    const exe = path.join(os.homedir(), '.cargo', 'bin', 'tauri-driver.exe');
    if (!fs.statSync(exe).isFile()) throw new Error('tauri-driver is unavailable.');
    const log = fs.openSync(path.join(results, 'tauri-driver.log'), 'a');
    driver = spawn(exe, ['--port', '4457', '--native-driver', nativeDriver], { stdio: ['ignore', log, log], windowsHide: true });
    driver.on('error', error => { console.error(error); process.exitCode = 1; });
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      try { const response = await fetch('http://127.0.0.1:4457/status'); if (response.ok) return; } catch { /* starting */ }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('tauri-driver did not start.');
  },
  beforeSession: () => { verifyLaunch(); },
  async afterSession() {
    const exit = await waitForAppExit({ binaryPath: binary, timeoutMs: 20000 });
    if (!exit.exited) throw new Error('Desktop-test application did not exit; database inspection stopped.');
    verify();
  },
  onComplete() { driver?.kill(); },
  async afterTest(test, _context, { passed }) {
    if (!passed) {
      const stem = (test.parent + ' ' + test.title).replace(/[^a-z0-9]+/gi, '-').slice(0, 80);
      await browser.saveScreenshot(path.join(results, stem + '.png')).catch(() => {});
    }
  },
};
