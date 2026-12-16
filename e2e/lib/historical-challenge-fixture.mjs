// Test-profile-only historical fixture. Called after verifyLaunch(), before app/driver startup.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { verify } from '../../scripts/desktop-test-profile.mjs';

const id = 'revit-docs';
const original = JSON.parse(fs.readFileSync(new URL('../../src-tauri/src/challenge_library.json', import.meta.url), 'utf8')).find(item => item.id === id);
assert.ok(original);
const historical = {
  ...original,
  version: 0,
  title: 'Synthetic earlier Revit documentation exercise',
  description: 'Synthetic earlier English source retained for version-fallback testing.',
  guided: ['Synthetic earlier instructions for two review sheets.', ...original.guided.slice(1)],
  brief: 'Synthetic earlier English brief for a two-sheet review exercise.',
  checklist: ['Synthetic earlier first criterion', ...original.checklist.slice(1)],
};

export function seedHistoricalChallenge() {
  const profile = verify(); // Exact desktop-test identity, effective paths, marker and schema first.
  const db = new DatabaseSync(profile.database);
  try {
    db.exec('PRAGMA foreign_keys=ON');
    const saved = db.prepare('SELECT content_json FROM challenge_versions WHERE challenge_id=? AND version=0').get(id);
    if (saved) assert.deepEqual(JSON.parse(saved.content_json), historical);
    else db.prepare('INSERT INTO challenge_versions(challenge_id,version,content_json) VALUES (?,?,?)').run(id, 0, JSON.stringify(historical));
    const progress = db.prepare('SELECT content_version,mode,status,notes FROM challenge_progress WHERE challenge_id=?').get(id);
    if (progress) assert.deepEqual({ ...progress }, { content_version: 0, mode: 'guided', status: 'In Progress', notes: 'Synthetic historical note' });
    else db.prepare('INSERT INTO challenge_progress(challenge_id,content_version,mode,status,notes,deadline_date,started_at_ms,completed_at_ms,updated_at_ms) VALUES (?,0,?,?,?,NULL,1,NULL,1)').run(id, 'guided', 'In Progress', 'Synthetic historical note');
    db.prepare('INSERT OR IGNORE INTO challenge_checks(challenge_id,content_version,item_index,checked) VALUES (?,0,0,1)').run(id);
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  } finally { db.close(); }
  verify();
}
