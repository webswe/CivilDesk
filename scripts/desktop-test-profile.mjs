// Fixed, disposable desktop-acceptance profile. Never resets or replaces an existing profile.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { migrationScripts } from '../e2e/lib/fixture.mjs';

export const ID = 'com.webswe.civildesk.desktoptest';
export const MARKER = 'CivilDesk disposable desktop test profile v1\n';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri/tauri.desktop-test.conf.json'), 'utf8'));
const production = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri/tauri.conf.json'), 'utf8'));

function same(a, b) { return path.win32.normalize(a).toLowerCase() === path.win32.normalize(b).toLowerCase(); }
function knownFolders() {
  const command = "[Environment]::GetFolderPath('ApplicationData'); [Environment]::GetFolderPath('LocalApplicationData')";
  const lines = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/);
  if (lines.length !== 2 || !lines.every(Boolean)) throw new Error('Windows known-folder paths are unavailable.');
  return { roaming: lines[0], local: lines[1] };
}

export function paths({ roaming, local }) {
  if (!roaming || !local || same(roaming, local)) throw new Error('Distinct roaming and local Windows folders are required.');
  return { data: path.win32.join(roaming, ID), webview: path.win32.join(local, ID), database: path.win32.join(roaming, ID, 'civildesk.sqlite3') };
}

export function preflight({ roaming, local } = knownFolders()) {
  if (process.platform !== 'win32') throw new Error('Desktop acceptance requires Windows.');
  if (!same(roaming, process.env.APPDATA || '') || !same(local, process.env.LOCALAPPDATA || '')) throw new Error('Environment paths differ from Windows known folders.');
  if (config.identifier !== ID || production.identifier !== 'com.webswe.civildesk' || ID === production.identifier) throw new Error('Desktop-test or production identity changed.');
  if (config.mainBinaryName !== 'civildesk-desktop-test' || config.bundle.active !== false || config.bundle.createUpdaterArtifacts !== false) throw new Error('Desktop-test binary or bundle settings changed.');
  if (config.app.windows[0]?.title !== 'CivilDesk DESKTOP TEST — Synthetic Data') throw new Error('Desktop-test window title changed.');
  const override = config.app.appDirectoriesOverride;
  for (const [key, expected] of Object.entries({ data: '$DATA/' + ID, localData: '$LOCALDATA/' + ID, cache: '$LOCALDATA/' + ID + '/cache', log: '$LOCALDATA/' + ID + '/logs' })) {
    if (override[key] !== expected) throw new Error('Desktop-test ' + key + ' directory override changed.');
  }
  const result = paths({ roaming: fs.realpathSync.native(roaming), local: fs.realpathSync.native(local) });
  if ([result.data, result.webview].some(p => fs.existsSync(p))) throw new Error('A desktop-test profile already exists. Refusing to replace it.');
  if (same(result.data, result.webview) || same(result.data, path.win32.join(roaming, production.identifier))) throw new Error('Desktop-test storage collides with another profile.');
  return result;
}

export function prepare() {
  const p = preflight();
  fs.mkdirSync(p.data);
  const db = new DatabaseSync(p.database);
  try {
    db.exec('PRAGMA foreign_keys = ON');
    const migrations = migrationScripts();
    if (migrations.length !== 14) throw new Error('Expected exactly the application schema-v14 migrations.');
    for (const sql of migrations) db.exec(sql);
    db.exec(`BEGIN IMMEDIATE;
      INSERT INTO app_state(key,value) VALUES ('preferences','{"displayName":"Synthetic Desktop Tester","onboardingComplete":true,"pipVisible":true,"engagement":"balanced","reducedMotion":false,"focusMode":false,"sidebarCollapsed":false,"dashboardPipEnabled":true}');
      INSERT INTO goals(id,title,kind,target,unit,period,start_date,created_at_ms,updated_at_ms) VALUES ('desktop-goal','Synthetic daily reading','periodic',1,'session','daily','2026-11-01',1,1);
      INSERT INTO goal_targets(goal_id,effective_from,target) VALUES ('desktop-goal','2026-11-01',1);
      INSERT INTO habits(id,name,start_date,created_at_ms,updated_at_ms) VALUES ('desktop-habit','Synthetic daily walk','2026-11-01',1,1);
      INSERT INTO habit_schedules(habit_id,effective_from,frequency,target_count) VALUES ('desktop-habit','2026-10-26','daily',1);
      INSERT INTO routines(id,name,created_at_ms,updated_at_ms) VALUES ('desktop-routine','Synthetic desk reset',1,1);
      INSERT INTO routine_steps(id,routine_id,position,title) VALUES ('desktop-step','desktop-routine',0,'Review synthetic checklist');
      INSERT INTO tasks(id,title,category,priority,due_date,created_at_ms,updated_at_ms) VALUES ('desktop-task','Synthetic task','Personal','normal','2026-11-16',1,1);
      INSERT INTO goal_objectives(id,goal_id,task_id,created_at_ms) VALUES ('desktop-objective','desktop-goal','desktop-task',1);
      INSERT INTO calendar_events(id,title,description,start_date,end_date,all_day,time_zone,created_at_ms,updated_at_ms) VALUES ('desktop-event','Synthetic calendar event','','2026-11-16','2026-11-16',1,'UTC',1,1);
      INSERT INTO semesters(id,name,start_date,end_date,is_active,created_at_ms,updated_at_ms) VALUES ('desktop-semester','Synthetic Fall 2026','2026-08-24','2026-12-18',1,1,1);
      INSERT INTO courses(id,semester_id,code,name,created_at_ms,updated_at_ms) VALUES ('desktop-course','desktop-semester','SYN101','Synthetic course',1,1);
      INSERT INTO engineering_projects(id,title,description,discipline,category,project_type,status,created_at_ms,updated_at_ms) VALUES ('desktop-project','Synthetic footbridge','','Civil','Structural','Study','Planning',1,1);
      INSERT INTO project_milestones(id,project_id,title,description,target_date,created_at_ms,updated_at_ms) VALUES ('desktop-milestone','desktop-project','Synthetic review','','2026-12-01',1,1);
      INSERT INTO notes(id,title,content,created_at_ms,updated_at_ms) VALUES ('desktop-note','Synthetic note','Disposable test content',1,1);
      INSERT INTO knowledge_concepts(id,name,created_at_ms,updated_at_ms) VALUES ('desktop-concept-a','Synthetic concept A',1,1),('desktop-concept-b','Synthetic concept B',1,1);
      INSERT INTO knowledge_concept_pairs(concept_a_id,concept_b_id,created_at_ms) VALUES ('desktop-concept-a','desktop-concept-b',1);
      COMMIT;`);
    if (db.prepare('PRAGMA user_version').get().user_version !== 14 || db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' || db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Synthetic database failed schema or integrity checks.');
  } finally { db.close(); }
  fs.writeFileSync(path.join(p.data, 'desktop-test-profile.txt'), MARKER, { flag: 'wx' });
  return p;
}

export function verify() {
  const { roaming, local } = knownFolders();
  const p = paths({ roaming: fs.realpathSync.native(roaming), local: fs.realpathSync.native(local) });
  if (fs.readFileSync(path.join(p.data, 'desktop-test-profile.txt'), 'utf8') !== MARKER) throw new Error('Desktop-test profile marker is invalid.');
  if (fs.realpathSync.native(p.data).toLowerCase() !== p.data.toLowerCase() || fs.realpathSync.native(p.database).toLowerCase() !== p.database.toLowerCase()) throw new Error('Desktop-test profile redirects outside its own directory.');
  if (fs.existsSync(p.webview) && !same(fs.realpathSync.native(p.webview), p.webview)) throw new Error('Desktop-test WebView2 profile redirects outside its own directory.');
  const db = new DatabaseSync(p.database, { readOnly: true });
  try {
    if (db.prepare('PRAGMA user_version').get().user_version !== 14 || db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' || db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Desktop-test database integrity failed.');
    if (db.prepare("SELECT COUNT(*) AS n FROM app_state WHERE key LIKE 'brightspace_%'").get().n !== 0 || db.prepare('SELECT COUNT(*) AS n FROM notion_connection').get().n !== 0) throw new Error('Desktop-test database contains integration state.');
    return { ...p, schema: 14 };
  } finally { db.close(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = process.argv[2];
  try {
    const result = command === 'preflight' ? preflight() : command === 'prepare' ? prepare() : command === 'verify' ? verify() : null;
    if (!result) throw new Error('Usage: node scripts/desktop-test-profile.mjs preflight|prepare|verify');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
