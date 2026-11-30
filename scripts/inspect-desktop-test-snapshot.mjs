// Read-only, stable-ID inspection of the guarded synthetic profile after the app exits.
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { verify } from './desktop-test-profile.mjs';

const profile = verify(); // Identity, effective folders, schema v14, integrity and foreign keys.
const db = new DatabaseSync(profile.database, { readOnly: true });
const count = (table, where = '1=1', args = []) => db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get(...args).n;
const one = (sql, ...args) => db.prepare(sql).get(...args);
try {
  assert.equal(count('goals', 'id=?', ['desktop-goal']), 1);
  assert.equal(count('goals', 'title=?', ['Synthetic Phase 2 linked goal']), 1);
  const goal = one('SELECT id,target FROM goals WHERE title=?', 'Synthetic Phase 2 linked goal');
  assert.equal(goal.target, 3);
  assert.equal(count('goal_objectives', 'goal_id=? AND task_id=?', [goal.id, 'desktop-task']), 1);
  assert.equal(count('goal_objectives', 'goal_id=? AND habit_id=?', [goal.id, 'desktop-habit']), 1);
  // Linked activity never writes numeric entries; only the explicit correction is active.
  assert.equal(count('goal_entries', 'goal_id=? AND note=? AND amount=2 AND voided_at_ms IS NULL', [goal.id, 'Synthetic Phase 3 corrected entry']), 1);
  assert.equal(count('goal_entries', 'goal_id=? AND voided_at_ms IS NULL', [goal.id]), 1);
  assert.equal(one('SELECT SUM(amount) AS total FROM goal_entries WHERE goal_id=? AND voided_at_ms IS NULL', goal.id).total, 2);
  assert.ok(count('goal_entries', 'goal_id=? AND note=? AND voided_at_ms IS NOT NULL', [goal.id, 'Synthetic Phase 3 initial entry']) >= 1);
  assert.equal(count('tasks', 'id=? AND completed_at_ms IS NULL', ['desktop-task']), 1);
  assert.equal(count('tasks'), 3);
  for (const [taskId, detail] of [['desktop-phase3-task-a', 'Synthetic A coursework detail'], ['desktop-phase3-task-b', 'Synthetic B coursework detail']]) {
    assert.equal(count('tasks', 'id=? AND title=? AND description=? AND completed_at_ms IS NULL', [taskId, 'Synthetic bridge review', detail]), 1);
  }
  assert.equal(count('habits', 'id=?', ['desktop-habit']), 1);
  assert.equal(count('habit_checkins'), 0);
  assert.equal(count('reward_events', 'kind=? AND source_id=?', ['task_completed', 'desktop-task']), 1);
  assert.equal(count('routine_executions', 'routine_id=?', ['desktop-routine']), count('routine_executions'));
  assert.equal(count('routine_executions'), count('routine_executions', 'routine_id=? AND occurrence_date IN (SELECT occurrence_date FROM routine_executions GROUP BY occurrence_date HAVING COUNT(*)=1)', ['desktop-routine']));
  assert.equal(count('recurrence_rules'), 0);
  assert.equal(count('recurrence_occurrences'), 0);
  assert.equal(count('calendar_events', 'id=?', ['desktop-event']), 1);
  assert.equal(count('calendar_events'), 1);
  assert.equal(count('semesters', 'id=?', ['desktop-semester']), 1);
  assert.equal(count('courses', 'id=? AND semester_id=?', ['desktop-course', 'desktop-semester']), 1);
  assert.equal(count('courses'), 3);
  assert.equal(count('courses', 'id=? AND code=? AND semester_id=?', ['desktop-phase3-course-a', 'SYN201', 'desktop-semester']), 1);
  assert.equal(count('courses', 'id=? AND code=? AND semester_id=?', ['desktop-phase3-course-b', 'SYN202', 'desktop-semester']), 1);
  assert.equal(count('study_blocks', 'course_id=? AND title=? AND status=?', ['desktop-course', 'Synthetic phase 2 study', 'planned']), 1);
  const closureBlocks = count('study_blocks', 'course_id=? AND title=? AND status=? AND task_id IS NULL', ['desktop-course', 'Synthetic closure error', 'planned']);
  assert.equal(count('study_blocks'), 3 + closureBlocks); // Three original blocks plus only this phase's disposable Study fixture.
  assert.equal(count('focus_sessions', "study_block_id IN (SELECT id FROM study_blocks WHERE title='Synthetic closure error')"), 0);
  for (const suffix of ['a', 'b']) assert.equal(count('study_blocks', 'id=? AND course_id=? AND task_id=? AND title=? AND status=?', [`desktop-phase3-study-${suffix}`, `desktop-phase3-course-${suffix}`, `desktop-phase3-task-${suffix}`, 'Synthetic bridge study', 'planned']), 1);
  assert.equal(count('focus_sessions', 'status=? AND course_id=? AND task_id=? AND study_block_id=? AND duration_minutes=? AND elapsed_ms>=?', ['completed', 'desktop-phase3-course-a', 'desktop-phase3-task-a', 'desktop-phase3-study-a', 1, 60000]), 1);
  const focus = one('SELECT id FROM focus_sessions WHERE study_block_id=?', 'desktop-phase3-study-a');
  assert.equal(count('focus_sessions'), 1);
  assert.equal(count('reward_events', 'kind=? AND source_id=?', ['focus_completed', focus.id]), 1);
  assert.equal(count('engineering_projects', 'id=?', ['desktop-project']), 1);
  assert.equal(count('challenge_definitions'), 9);
  assert.equal(count('challenge_versions'), 10); // Nine bundled v1 sources plus one guarded synthetic earlier source.
  assert.equal(count('challenge_progress'), 2);
  assert.equal(count('challenge_checks', 'challenge_id=? AND content_version=1 AND item_index=0 AND checked=1', ['acad-drafting']), 1);
  assert.equal(count('challenge_checks', 'challenge_id=? AND content_version=0 AND item_index=0 AND checked=1', ['revit-docs']), 1);
  assert.equal(count('challenge_progress', 'challenge_id=? AND content_version=0 AND mode=? AND notes=?', ['revit-docs', 'guided', 'Synthetic historical note']), 1);
  const historical = JSON.parse(one('SELECT content_json FROM challenge_versions WHERE challenge_id=? AND version=0', 'revit-docs').content_json);
  assert.equal(historical.title, 'Synthetic earlier Revit documentation exercise');
  assert.equal(count('challenge_projects', 'project_id=?', ['desktop-project']), 1);
  assert.equal(count('challenge_progress', 'challenge_id=? AND content_version=?', ['acad-drafting', 1]), 1);
  assert.equal(count('challenge_evidence', 'challenge_id=? AND display_name=?', ['acad-drafting', 'phase3-evidence.txt']), 1);
  const evidence = one('SELECT path FROM challenge_evidence WHERE challenge_id=?', 'acad-drafting');
  assert.ok(path.win32.normalize(evidence.path).toLowerCase().startsWith(path.win32.normalize(profile.data + path.win32.sep).toLowerCase()));
  assert.equal(count('portfolio_case_studies', 'project_id=?', ['desktop-project']), 1);
  assert.equal(count('portfolio_gallery', 'project_id=?', ['desktop-project']), 1);
  assert.equal(count('notes', 'id=?', ['desktop-note']), 1);
  assert.equal(count('knowledge_concepts', 'id IN (?,?)', ['desktop-concept-a', 'desktop-concept-b']), 2);
  assert.equal(count('knowledge_concept_pairs', 'concept_a_id=? AND concept_b_id=?', ['desktop-concept-a', 'desktop-concept-b']), 1);
  assert.equal(count('notion_connection'), 0);
  const settings = JSON.parse(one("SELECT value FROM app_state WHERE key='language_settings'").value);
  assert.equal(settings.manualLocale, 'fr-FR');
  assert.equal(settings.surpriseEnabled, true);
  assert.equal(settings.frequency, 2);
  assert.ok(settings.seed);
  for (const file of db.prepare('SELECT path FROM project_files').all()) assert.ok(path.win32.normalize(file.path).toLowerCase().startsWith(path.win32.normalize(profile.data + path.win32.sep).toLowerCase()));
  console.log(JSON.stringify({ status: 'PASS', schema: profile.schema, goalId: goal.id, studyBlocks: count('study_blocks'), challengeProgress: count('challenge_progress'), portfolioStudies: count('portfolio_case_studies'), routineDates: count('routine_executions'), rewardEvents: count('reward_events') }, null, 2));
} finally { db.close(); }
