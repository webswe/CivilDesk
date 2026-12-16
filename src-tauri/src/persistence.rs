use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::{path::Path, sync::Mutex};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Preferences {
    pub display_name: String,
    pub onboarding_complete: bool,
    pub pip_visible: bool,
    pub engagement: String,
    pub reduced_motion: bool,
    pub focus_mode: bool,
    pub sidebar_collapsed: bool,
    pub dashboard_pip_enabled: bool,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            display_name: String::new(),
            onboarding_complete: false,
            pip_visible: true,
            engagement: "balanced".into(),
            reduced_motion: false,
            focus_mode: false,
            sidebar_collapsed: false,
            dashboard_pip_enabled: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompanionRecord {
    pub state: String,
    pub experience: u64,
    pub level: u32,
    pub coins: u64,
    pub updated_at: String,
}

impl Default for CompanionRecord {
    fn default() -> Self {
        Self {
            state: "awake".into(),
            experience: 0,
            level: 1,
            coins: 0,
            updated_at: "1970-01-01T00:00:00.000Z".into(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AppSnapshot {
    pub preferences: Preferences,
    pub companion: CompanionRecord,
}

pub struct Database(pub(crate) Mutex<Connection>);

impl Database {
    pub fn open(path: &Path) -> Result<Self, String> {
        let connection = Connection::open(path).map_err(|e| e.to_string())?;
        connection
            .busy_timeout(std::time::Duration::from_secs(5))
            .map_err(|e| e.to_string())?;
        let integrity: String = connection
            .query_row("PRAGMA quick_check", [], |row| row.get(0))
            .map_err(|e| format!("SQLite integrity check could not run: {e}"))?;
        if integrity != "ok" {
            return Err(format!("SQLite integrity check failed: {integrity}"));
        }
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .map_err(|e| e.to_string())?;
        migrate(&connection).map_err(|e| format!("Database migration failed: {e}"))?;
        crate::challenges::seed(&connection)
            .map_err(|e| format!("Challenge library could not load: {e}"))?;
        connection.execute("UPDATE focus_sessions SET status = 'paused', run_started_at_ms = NULL WHERE status = 'running'", [])
            .map_err(|e| format!("Could not recover interrupted focus sessions: {e}"))?;
        Ok(Self(Mutex::new(connection)))
    }

    pub fn load(&self) -> Result<AppSnapshot, String> {
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        let read = |key: &str| -> Result<Option<String>, String> {
            conn.query_row("SELECT value FROM app_state WHERE key = ?1", [key], |row| {
                row.get(0)
            })
            .optional()
            .map_err(|e| e.to_string())
        };
        let preferences = match read("preferences")? {
            Some(value) => {
                serde_json::from_str(&value).map_err(|e| format!("Invalid preferences: {e}"))?
            }
            None => Preferences::default(),
        };
        let companion = match read("companion")? {
            Some(value) => serde_json::from_str(&value)
                .map_err(|e| format!("Invalid companion record: {e}"))?,
            None => CompanionRecord::default(),
        };
        Ok(AppSnapshot {
            preferences,
            companion,
        })
    }

    pub fn save(&self, snapshot: &AppSnapshot) -> Result<(), String> {
        if snapshot.preferences.display_name.chars().count() > 60 {
            return Err("Display name is too long".into());
        }
        if !["quiet", "balanced", "playful"].contains(&snapshot.preferences.engagement.as_str()) {
            return Err("Invalid engagement preference".into());
        }
        if ![
            "awake",
            "happy",
            "curious",
            "relaxed",
            "bored",
            "sleepy",
            "sleeping",
            "startled",
            "affectionate",
            "focused",
            "celebrating",
        ]
        .contains(&snapshot.companion.state.as_str())
        {
            return Err("Invalid companion state".into());
        }
        let mut conn = self.0.lock().map_err(|_| "database lock failed")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        for (key, value) in [
            (
                "preferences",
                serde_json::to_string(&snapshot.preferences).map_err(|e| e.to_string())?,
            ),
            (
                "companion",
                serde_json::to_string(&snapshot.companion).map_err(|e| e.to_string())?,
            ),
        ] {
            tx.execute("INSERT INTO app_state(key,value) VALUES (?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value", params![key, value]).map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }
}

pub(crate) fn migrate(conn: &Connection) -> Result<(), String> {
    let version: u32 = conn
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(|e| format!("Could not read database schema version: {e}"))?;
    if version > 14 {
        return Err(format!(
            "Database schema version {version} is newer than supported version 14"
        ));
    }
    if version == 0 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE app_state (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
            CREATE TABLE reward_events (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, source_id TEXT NOT NULL, occurred_at TEXT NOT NULL, UNIQUE(kind, source_id));
            CREATE TABLE earned_achievements (definition_id TEXT NOT NULL, rule_version INTEGER NOT NULL, event_id TEXT NOT NULL REFERENCES reward_events(id), earned_at TEXT NOT NULL, PRIMARY KEY(definition_id, rule_version));
            CREATE TABLE cosmetic_unlocks (cosmetic_id TEXT PRIMARY KEY NOT NULL, source_event_id TEXT NOT NULL REFERENCES reward_events(id), unlocked_at TEXT NOT NULL);
            PRAGMA user_version = 1; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 2 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE tasks (
                id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT '', priority TEXT NOT NULL DEFAULT 'normal',
                due_date TEXT, due_time TEXT, subtasks_json TEXT NOT NULL DEFAULT '[]',
                reminder_offset_minutes INTEGER, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL,
                completed_at_ms INTEGER, first_completed_at_ms INTEGER
            );
            CREATE INDEX tasks_due ON tasks(due_date, due_time);
            CREATE TABLE focus_sessions (
                id TEXT PRIMARY KEY NOT NULL, task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
                status TEXT NOT NULL, duration_minutes INTEGER NOT NULL, break_minutes INTEGER NOT NULL,
                started_at_ms INTEGER NOT NULL, run_started_at_ms INTEGER, elapsed_ms INTEGER NOT NULL DEFAULT 0,
                finished_at_ms INTEGER
            );
            CREATE UNIQUE INDEX one_active_focus ON focus_sessions((1)) WHERE status IN ('running', 'paused');
            CREATE TABLE focus_defaults (id INTEGER PRIMARY KEY CHECK(id = 1), duration_minutes INTEGER NOT NULL, break_minutes INTEGER NOT NULL);
            INSERT INTO focus_defaults VALUES (1, 25, 5);
            CREATE TABLE pip_customization (id INTEGER PRIMARY KEY CHECK(id = 1), style_id TEXT NOT NULL, scarf INTEGER NOT NULL, headphones INTEGER NOT NULL);
            INSERT INTO pip_customization VALUES (1, 'classic', 0, 0);
            ALTER TABLE reward_events ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;
            PRAGMA user_version = 2; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 3 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE calendar_events (
                id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL,
                start_date TEXT NOT NULL, start_time TEXT, end_date TEXT NOT NULL, end_time TEXT,
                all_day INTEGER NOT NULL, time_zone TEXT NOT NULL,
                start_at_ms INTEGER, end_at_ms INTEGER, reminder_offset_minutes INTEGER,
                created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
            );
            CREATE INDEX calendar_events_start ON calendar_events(start_date, start_time);
            CREATE TABLE reminder_preferences (
                id INTEGER PRIMARY KEY CHECK(id = 1), enabled INTEGER NOT NULL,
                quiet_start TEXT NOT NULL, quiet_end TEXT NOT NULL
            );
            INSERT INTO reminder_preferences VALUES (1, 1, '22:00', '08:00');
            CREATE TABLE reminder_deliveries (
                source_kind TEXT NOT NULL, source_id TEXT NOT NULL, scheduled_at_ms INTEGER NOT NULL,
                delivered_at_ms INTEGER NOT NULL, PRIMARY KEY(source_kind,source_id,scheduled_at_ms)
            );
            PRAGMA user_version = 3; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 4 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE engineering_projects (
                id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL,
                discipline TEXT NOT NULL, category TEXT NOT NULL, project_type TEXT NOT NULL,
                software_json TEXT NOT NULL DEFAULT '[]', start_date TEXT, target_date TEXT,
                status TEXT NOT NULL CHECK(status IN ('Planning','In Progress','On Hold','Completed','Archived')),
                priority TEXT, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL,
                completed_at_ms INTEGER, portfolio_candidate INTEGER NOT NULL DEFAULT 0,
                portfolio_summary TEXT NOT NULL DEFAULT '', objectives TEXT NOT NULL DEFAULT '',
                contributions TEXT NOT NULL DEFAULT '', skills TEXT NOT NULL DEFAULT '',
                decisions TEXT NOT NULL DEFAULT '', lessons TEXT NOT NULL DEFAULT ''
            );
            ALTER TABLE tasks ADD COLUMN project_id TEXT REFERENCES engineering_projects(id) ON DELETE SET NULL;
            CREATE INDEX tasks_project ON tasks(project_id);
            CREATE TABLE project_milestones (
                id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
                title TEXT NOT NULL, description TEXT NOT NULL, target_date TEXT NOT NULL,
                completed_at_ms INTEGER, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
            );
            CREATE INDEX milestones_date ON project_milestones(target_date);
            CREATE TABLE project_files (
                id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
                display_name TEXT NOT NULL, path TEXT NOT NULL, category TEXT NOT NULL,
                description TEXT NOT NULL, added_at_ms INTEGER NOT NULL
            );
            CREATE TABLE project_journal (
                id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
                title TEXT NOT NULL, entry_date TEXT NOT NULL, description TEXT NOT NULL,
                work_completed TEXT NOT NULL, problems TEXT NOT NULL, solutions TEXT NOT NULL,
                skills TEXT NOT NULL, file_ids_json TEXT NOT NULL DEFAULT '[]',
                created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
            );
            PRAGMA user_version = 4; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 5 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE challenge_definitions (id TEXT PRIMARY KEY, track TEXT NOT NULL, discipline TEXT NOT NULL, difficulty TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
            CREATE TABLE challenge_versions (challenge_id TEXT NOT NULL REFERENCES challenge_definitions(id), version INTEGER NOT NULL, content_json TEXT NOT NULL, PRIMARY KEY(challenge_id,version));
            CREATE TABLE learning_pathways (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, track TEXT NOT NULL);
            CREATE TABLE pathway_challenges (pathway_id TEXT NOT NULL REFERENCES learning_pathways(id), challenge_id TEXT NOT NULL REFERENCES challenge_definitions(id), position INTEGER NOT NULL, PRIMARY KEY(pathway_id,challenge_id), UNIQUE(pathway_id,position));
            CREATE TABLE challenge_prerequisites (challenge_id TEXT NOT NULL REFERENCES challenge_definitions(id), prerequisite_id TEXT NOT NULL REFERENCES challenge_definitions(id), PRIMARY KEY(challenge_id,prerequisite_id), CHECK(challenge_id<>prerequisite_id));
            CREATE TABLE challenge_settings (id INTEGER PRIMARY KEY CHECK(id=1), automatic INTEGER NOT NULL DEFAULT 0, tracks_json TEXT NOT NULL DEFAULT '[\"AutoCAD\",\"Civil 3D\",\"Revit\"]', difficulties_json TEXT NOT NULL DEFAULT '[\"Beginner\",\"Intermediate\",\"Advanced\"]', weekly_count INTEGER NOT NULL DEFAULT 2 CHECK(weekly_count BETWEEN 1 AND 9));
            INSERT INTO challenge_settings(id) VALUES (1);
            CREATE TABLE weekly_challenges (id TEXT PRIMARY KEY, week_start TEXT NOT NULL, challenge_id TEXT NOT NULL REFERENCES challenge_definitions(id), content_version INTEGER NOT NULL, source TEXT NOT NULL CHECK(source IN ('automatic','manual')), status TEXT NOT NULL CHECK(status IN ('Not Started','In Progress','Completed','Skipped')), created_at_ms INTEGER NOT NULL, UNIQUE(week_start,challenge_id), FOREIGN KEY(challenge_id,content_version) REFERENCES challenge_versions(challenge_id,version));
            CREATE INDEX weekly_challenges_week ON weekly_challenges(week_start);
            CREATE TABLE challenge_progress (challenge_id TEXT PRIMARY KEY REFERENCES challenge_definitions(id), content_version INTEGER NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('guided','brief')), status TEXT NOT NULL CHECK(status IN ('In Progress','Completed','Skipped')), notes TEXT NOT NULL DEFAULT '', deadline_date TEXT, started_at_ms INTEGER NOT NULL, completed_at_ms INTEGER, updated_at_ms INTEGER NOT NULL, FOREIGN KEY(challenge_id,content_version) REFERENCES challenge_versions(challenge_id,version));
            CREATE TABLE challenge_checks (challenge_id TEXT NOT NULL REFERENCES challenge_definitions(id), content_version INTEGER NOT NULL, item_index INTEGER NOT NULL, checked INTEGER NOT NULL, PRIMARY KEY(challenge_id,content_version,item_index), FOREIGN KEY(challenge_id,content_version) REFERENCES challenge_versions(challenge_id,version));
            CREATE TABLE challenge_evidence (id TEXT PRIMARY KEY, challenge_id TEXT NOT NULL REFERENCES challenge_definitions(id), display_name TEXT NOT NULL, path TEXT NOT NULL, category TEXT NOT NULL, added_at_ms INTEGER NOT NULL, UNIQUE(challenge_id,path));
            CREATE TABLE engineering_skills (id TEXT PRIMARY KEY, title TEXT NOT NULL, track TEXT NOT NULL);
            CREATE TABLE challenge_skills (challenge_id TEXT NOT NULL REFERENCES challenge_definitions(id), skill_id TEXT NOT NULL REFERENCES engineering_skills(id), PRIMARY KEY(challenge_id,skill_id));
            CREATE TABLE challenge_projects (challenge_id TEXT NOT NULL REFERENCES challenge_definitions(id), project_id TEXT NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE, created_at_ms INTEGER NOT NULL, created_from_challenge INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(challenge_id,project_id));
            CREATE UNIQUE INDEX challenge_one_created_project ON challenge_projects(challenge_id) WHERE created_from_challenge=1;
            CREATE TABLE engineering_events (kind TEXT NOT NULL, source_id TEXT NOT NULL, occurred_at_ms INTEGER NOT NULL, PRIMARY KEY(kind,source_id));
            PRAGMA user_version = 5; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 6 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE semesters (
                id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, institution TEXT NOT NULL DEFAULT '',
                start_date TEXT NOT NULL, end_date TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 0 CHECK(is_active IN (0,1)),
                archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
                created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL,
                CHECK(end_date >= start_date), CHECK(NOT (is_active = 1 AND archived = 1))
            );
            CREATE UNIQUE INDEX one_active_semester ON semesters((1)) WHERE is_active = 1;
            CREATE TABLE courses (
                id TEXT PRIMARY KEY NOT NULL, semester_id TEXT NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
                code TEXT NOT NULL, name TEXT NOT NULL, instructor TEXT NOT NULL DEFAULT '',
                description TEXT NOT NULL DEFAULT '', meeting_schedule TEXT NOT NULL DEFAULT '',
                location TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '',
                archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
                created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX courses_semester_code ON courses(semester_id, code COLLATE NOCASE);
            CREATE TABLE task_academic (
                task_id TEXT PRIMARY KEY NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
                work_type TEXT NOT NULL CHECK(work_type IN ('assignment','quiz','exam','general')),
                reference_notes TEXT NOT NULL DEFAULT '', created_at_ms INTEGER NOT NULL
            );
            CREATE INDEX task_academic_course ON task_academic(course_id);
            PRAGMA user_version = 6; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 7 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE study_blocks (
                id TEXT PRIMARY KEY NOT NULL,
                course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
                task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
                title TEXT NOT NULL DEFAULT '',
                start_date TEXT NOT NULL, start_time TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL CHECK(duration_minutes BETWEEN 5 AND 480),
                status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','cancelled')),
                created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL, cancelled_at_ms INTEGER
            );
            CREATE INDEX study_blocks_date ON study_blocks(start_date, start_time);
            CREATE INDEX study_blocks_course ON study_blocks(course_id);
            CREATE INDEX study_blocks_task ON study_blocks(task_id);
            CREATE TABLE study_goals (
                course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
                effective_week TEXT NOT NULL,
                weekly_minutes INTEGER CHECK(weekly_minutes BETWEEN 1 AND 10080),
                weekly_sessions INTEGER CHECK(weekly_sessions BETWEEN 1 AND 100),
                updated_at_ms INTEGER NOT NULL,
                PRIMARY KEY(course_id, effective_week)
            );
            ALTER TABLE focus_sessions ADD COLUMN course_id TEXT REFERENCES courses(id) ON DELETE RESTRICT;
            ALTER TABLE focus_sessions ADD COLUMN study_block_id TEXT REFERENCES study_blocks(id) ON DELETE SET NULL;
            CREATE INDEX focus_sessions_course ON focus_sessions(course_id, finished_at_ms);
            CREATE INDEX focus_sessions_block ON focus_sessions(study_block_id);
            PRAGMA user_version = 7; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 8 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE goals (
                id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
                kind TEXT NOT NULL CHECK(kind IN ('binary','numeric','periodic')),
                target INTEGER CHECK(target IS NULL OR target > 0),
                unit TEXT NOT NULL DEFAULT '',
                period TEXT CHECK(period IS NULL OR period IN ('daily','weekly','monthly')),
                start_date TEXT NOT NULL, target_date TEXT,
                status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','archived','completed')),
                completed_at_ms INTEGER, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL,
                CHECK((kind='binary' AND target IS NULL AND period IS NULL)
                   OR (kind='numeric' AND target IS NOT NULL AND period IS NULL)
                   OR (kind='periodic' AND target IS NOT NULL AND period IS NOT NULL))
            );
            CREATE TABLE goal_targets (
                goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE RESTRICT,
                effective_from TEXT NOT NULL, target INTEGER NOT NULL CHECK(target > 0),
                PRIMARY KEY(goal_id, effective_from)
            );
            CREATE TABLE goal_entries (
                id TEXT PRIMARY KEY NOT NULL, goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE RESTRICT,
                entry_date TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 1000000000),
                note TEXT NOT NULL DEFAULT '', created_at_ms INTEGER NOT NULL, voided_at_ms INTEGER
            );
            CREATE INDEX goal_entries_goal ON goal_entries(goal_id, entry_date);
            CREATE TABLE habits (
                id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','archived')),
                start_date TEXT NOT NULL, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
            );
            CREATE TABLE habit_schedules (
                habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE RESTRICT,
                effective_from TEXT NOT NULL,
                frequency TEXT NOT NULL CHECK(frequency IN ('daily','weekly')),
                target_count INTEGER NOT NULL CHECK(target_count BETWEEN 1 AND 7),
                preferred_days TEXT NOT NULL DEFAULT '',
                PRIMARY KEY(habit_id, effective_from),
                CHECK(frequency = 'weekly' OR target_count = 1)
            );
            CREATE TABLE habit_checkins (
                habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE RESTRICT,
                occurrence_date TEXT NOT NULL, created_at_ms INTEGER NOT NULL,
                PRIMARY KEY(habit_id, occurrence_date)
            );
            CREATE TABLE routines (
                id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
                schedule_days TEXT NOT NULL DEFAULT '', schedule_time TEXT,
                status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','archived')),
                created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
            );
            CREATE TABLE routine_steps (
                id TEXT PRIMARY KEY NOT NULL, routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE RESTRICT,
                position INTEGER NOT NULL, title TEXT NOT NULL
            );
            CREATE INDEX routine_steps_routine ON routine_steps(routine_id, position);
            CREATE TABLE routine_executions (
                id TEXT PRIMARY KEY NOT NULL, routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE RESTRICT,
                occurrence_date TEXT NOT NULL, started_at_ms INTEGER NOT NULL, completed_at_ms INTEGER,
                UNIQUE(routine_id, occurrence_date)
            );
            CREATE TABLE routine_execution_steps (
                execution_id TEXT NOT NULL REFERENCES routine_executions(id) ON DELETE CASCADE,
                position INTEGER NOT NULL, step_id TEXT NOT NULL, title TEXT NOT NULL, done_at_ms INTEGER,
                PRIMARY KEY(execution_id, position)
            );
            CREATE TABLE recurrence_rules (
                id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
                priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),
                category TEXT NOT NULL DEFAULT 'Personal',
                frequency TEXT NOT NULL CHECK(frequency IN ('daily','weekly','monthly')),
                weekdays TEXT NOT NULL DEFAULT '',
                month_day INTEGER CHECK(month_day IS NULL OR month_day BETWEEN 1 AND 31),
                start_date TEXT NOT NULL, end_date TEXT, due_time TEXT, reminder_offset_minutes INTEGER,
                status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','ended')),
                created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
            );
            CREATE TABLE recurrence_occurrences (
                rule_id TEXT NOT NULL REFERENCES recurrence_rules(id) ON DELETE RESTRICT,
                occurrence_date TEXT NOT NULL,
                task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
                status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','skipped')),
                created_at_ms INTEGER NOT NULL,
                PRIMARY KEY(rule_id, occurrence_date)
            );
            CREATE UNIQUE INDEX recurrence_occurrence_task ON recurrence_occurrences(task_id) WHERE task_id IS NOT NULL;
            CREATE TABLE daily_priorities (
                plan_date TEXT NOT NULL, task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                position INTEGER NOT NULL, created_at_ms INTEGER NOT NULL,
                PRIMARY KEY(plan_date, task_id)
            );
            CREATE INDEX daily_priorities_date ON daily_priorities(plan_date, position);
            PRAGMA user_version = 8; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 9 {
        conn.execute_batch("BEGIN IMMEDIATE;
            CREATE TABLE portfolio_case_studies (
                project_id TEXT PRIMARY KEY NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
                team_kind TEXT NOT NULL DEFAULT 'individual' CHECK(team_kind IN ('individual','team')),
                background TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '', constraints TEXT NOT NULL DEFAULT '',
                approach TEXT NOT NULL DEFAULT '', methodology TEXT NOT NULL DEFAULT '',
                challenges TEXT NOT NULL DEFAULT '', solutions TEXT NOT NULL DEFAULT '',
                deliverables TEXT NOT NULL DEFAULT '', outcomes TEXT NOT NULL DEFAULT '',
                created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
            );
            CREATE TABLE portfolio_tools (
                id TEXT PRIMARY KEY NOT NULL,
                project_id TEXT NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
                kind TEXT NOT NULL CHECK(kind IN ('software','skill')),
                name TEXT NOT NULL COLLATE NOCASE CHECK(length(trim(name)) > 0),
                skill_id TEXT REFERENCES engineering_skills(id) ON DELETE SET NULL,
                position INTEGER NOT NULL, created_at_ms INTEGER NOT NULL,
                UNIQUE(project_id, kind, name)
            );
            CREATE TABLE portfolio_gallery (
                id TEXT PRIMARY KEY NOT NULL,
                project_id TEXT NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
                file_id TEXT NOT NULL REFERENCES project_files(id) ON DELETE CASCADE,
                caption TEXT NOT NULL DEFAULT '', alt_text TEXT NOT NULL DEFAULT '',
                position INTEGER NOT NULL, created_at_ms INTEGER NOT NULL,
                UNIQUE(project_id, file_id)
            );
            CREATE TABLE portfolio_milestones (
                project_id TEXT NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
                milestone_id TEXT NOT NULL REFERENCES project_milestones(id) ON DELETE CASCADE,
                PRIMARY KEY(project_id, milestone_id)
            );
            CREATE INDEX portfolio_gallery_order ON portfolio_gallery(project_id, position);
            PRAGMA user_version = 9; COMMIT;")
            .map_err(|e| e.to_string())?;
    }
    if version < 10 {
        // Phase 5A: nonsecret Notion connection metadata and the user's remembered sources. Credentials are never stored here.
        conn.execute_batch(
            "BEGIN IMMEDIATE;
            CREATE TABLE notion_connection (
                id TEXT PRIMARY KEY NOT NULL CHECK(id = 'default'),
                identifier TEXT NOT NULL,
                bot_name TEXT, workspace_id TEXT, workspace_name TEXT,
                status TEXT NOT NULL CHECK(status IN ('connected','auth_failed','restricted')),
                connected_at_ms INTEGER NOT NULL, last_verified_at_ms INTEGER
            );
            CREATE TABLE notion_sources (
                connection_id TEXT NOT NULL REFERENCES notion_connection(id) ON DELETE CASCADE,
                resource_id TEXT NOT NULL,
                resource_type TEXT NOT NULL CHECK(resource_type IN ('page','data_source')),
                display_name TEXT NOT NULL, database_id TEXT,
                selected INTEGER NOT NULL DEFAULT 1 CHECK(selected IN (0,1)),
                selected_at_ms INTEGER NOT NULL, last_verified_at_ms INTEGER,
                PRIMARY KEY(connection_id, resource_id)
            );
            PRAGMA user_version = 10; COMMIT;",
        )
        .map_err(|e| e.to_string())?;
    }
    if version < 11 {
        // Standalone plain-text notes. No existing record is moved or reinterpreted.
        conn.execute_batch(
            "BEGIN IMMEDIATE;
            CREATE TABLE notes (
                id TEXT PRIMARY KEY NOT NULL,
                title TEXT NOT NULL,
                content TEXT NOT NULL DEFAULT '',
                tags_json TEXT NOT NULL DEFAULT '[]',
                created_at_ms INTEGER NOT NULL,
                updated_at_ms INTEGER NOT NULL
            );
            CREATE INDEX notes_recent_idx ON notes(updated_at_ms DESC, id);
            PRAGMA user_version = 11; COMMIT;",
        )
        .map_err(|e| e.to_string())?;
    }
    if version < 12 {
        // Explicit concepts and relationships; existing notes and other records remain untouched.
        conn.execute_batch(
            "BEGIN IMMEDIATE;
            CREATE TABLE knowledge_concepts (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                created_at_ms INTEGER NOT NULL,
                updated_at_ms INTEGER NOT NULL
            );
            CREATE INDEX knowledge_concepts_recent_idx ON knowledge_concepts(updated_at_ms DESC,id);
            CREATE TABLE knowledge_note_links (
                note_a_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
                note_b_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
                created_at_ms INTEGER NOT NULL,
                PRIMARY KEY(note_a_id,note_b_id),
                CHECK(note_a_id < note_b_id)
            );
            CREATE INDEX knowledge_note_links_b_idx ON knowledge_note_links(note_b_id);
            CREATE TABLE knowledge_concept_links (
                note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
                concept_id TEXT NOT NULL REFERENCES knowledge_concepts(id) ON DELETE CASCADE,
                created_at_ms INTEGER NOT NULL,
                PRIMARY KEY(note_id,concept_id)
            );
            CREATE INDEX knowledge_concept_links_concept_idx ON knowledge_concept_links(concept_id);
            PRAGMA user_version = 12; COMMIT;",
        )
        .map_err(|e| e.to_string())?;
    }
    if version < 13 {
        // Undirected, explicitly created concept links; no existing records are rewritten.
        conn.execute_batch(
            "BEGIN IMMEDIATE;
            CREATE TABLE knowledge_concept_pairs (
                concept_a_id TEXT NOT NULL REFERENCES knowledge_concepts(id) ON DELETE CASCADE,
                concept_b_id TEXT NOT NULL REFERENCES knowledge_concepts(id) ON DELETE CASCADE,
                created_at_ms INTEGER NOT NULL,
                PRIMARY KEY(concept_a_id,concept_b_id),
                CHECK(concept_a_id < concept_b_id)
            );
            CREATE INDEX knowledge_concept_pairs_b_idx ON knowledge_concept_pairs(concept_b_id);
            PRAGMA user_version = 13; COMMIT;",
        )
        .map_err(|e| e.to_string())?;
    }
    if version < 14 {
        conn.execute_batch(
            "BEGIN IMMEDIATE;
            CREATE TABLE goal_objectives (
                id TEXT PRIMARY KEY NOT NULL,
                goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
                task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
                habit_id TEXT REFERENCES habits(id) ON DELETE CASCADE,
                created_at_ms INTEGER NOT NULL,
                CHECK((task_id IS NOT NULL) != (habit_id IS NOT NULL)),
                UNIQUE(goal_id,task_id), UNIQUE(goal_id,habit_id)
            );
            CREATE INDEX goal_objectives_goal_idx ON goal_objectives(goal_id);
            CREATE INDEX goal_objectives_task_idx ON goal_objectives(task_id);
            CREATE INDEX goal_objectives_habit_idx ON goal_objectives(habit_id);
            PRAGMA user_version = 14; COMMIT;",
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn unique_test_path() -> std::path::PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!(
            "civildesk-test-{}-{nanos}.sqlite3",
            std::process::id()
        ))
    }
    #[test]
    fn migration_and_round_trip() {
        let db = Database(Mutex::new(Connection::open_in_memory().unwrap()));
        migrate(&db.0.lock().unwrap()).unwrap();
        migrate(&db.0.lock().unwrap()).unwrap();
        let mut snapshot = db.load().unwrap();
        snapshot.preferences.display_name = "Alex".into();
        snapshot.companion.state = "sleeping".into();
        db.save(&snapshot).unwrap();
        let loaded = db.load().unwrap();
        assert_eq!(loaded.preferences.display_name, "Alex");
        assert_eq!(loaded.companion.state, "sleeping");
    }
    #[test]
    fn notes_migration_preserves_existing_records() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrate(&conn).unwrap();
        crate::challenges::seed(&conn).unwrap();
        conn.execute_batch("INSERT INTO app_state(key,value) VALUES ('marker','keep');
            INSERT INTO engineering_projects(id,title,description,discipline,category,project_type,status,created_at_ms,updated_at_ms)
                VALUES ('project-1','Existing project','','Civil','','Educational','Planning',1,1);
            INSERT INTO project_journal(id,project_id,title,entry_date,description,work_completed,problems,solutions,skills,created_at_ms,updated_at_ms)
                VALUES ('journal-1','project-1','Existing journal','2026-01-01','','','','','',1,1);
            INSERT INTO semesters(id,name,start_date,end_date,created_at_ms,updated_at_ms)
                VALUES ('semester-1','Existing semester','2026-01-01','2026-05-01',1,1);
            INSERT INTO courses(id,semester_id,code,name,created_at_ms,updated_at_ms)
                VALUES ('course-1','semester-1','CE 101','Existing course',1,1);
            INSERT INTO tasks(id,title,created_at_ms,updated_at_ms)
                VALUES ('task-1','Existing coursework',1,1);
            INSERT INTO task_academic(task_id,course_id,work_type,created_at_ms)
                VALUES ('task-1','course-1','assignment',1);
            INSERT INTO study_blocks(id,course_id,title,start_date,start_time,duration_minutes,created_at_ms,updated_at_ms)
                VALUES ('study-1','course-1','Existing study','2026-01-02','09:00',30,1,1);
            INSERT INTO portfolio_case_studies(project_id,background,created_at_ms,updated_at_ms)
                VALUES ('project-1','Existing private case study',1,1);
            INSERT INTO goals(id,title,kind,target,unit,start_date,created_at_ms,updated_at_ms)
                VALUES ('goal-1','Existing goal','numeric',3,'steps','2026-01-01',1,1);
            INSERT INTO challenge_progress(challenge_id,content_version,mode,status,started_at_ms,updated_at_ms)
                VALUES ('acad-drafting',1,'guided','In Progress',1,1);
            DROP TABLE goal_objectives; DROP TABLE knowledge_concept_pairs; DROP TABLE knowledge_note_links; DROP TABLE knowledge_concept_links; DROP TABLE knowledge_concepts; DROP INDEX notes_recent_idx; DROP TABLE notes; PRAGMA user_version = 10;").unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap();
        conn.execute("INSERT INTO goal_objectives(id,goal_id,task_id,created_at_ms) VALUES ('link-1','goal-1','task-1',2)", []).unwrap();
        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(version, 14);
        for (table, id) in [
            ("engineering_projects", "project-1"),
            ("project_journal", "journal-1"),
            ("courses", "course-1"),
            ("study_blocks", "study-1"),
            ("goals", "goal-1"),
        ] {
            let sql = format!("SELECT COUNT(*) FROM {table} WHERE id=?1");
            let count: i64 = conn.query_row(&sql, [id], |row| row.get(0)).unwrap();
            assert_eq!(count, 1);
        }
        let coursework: i64 = conn.query_row("SELECT COUNT(*) FROM task_academic WHERE task_id='task-1' AND course_id='course-1'", [], |row| row.get(0)).unwrap();
        assert_eq!(coursework, 1);
        let portfolio: String = conn
            .query_row(
                "SELECT background FROM portfolio_case_studies WHERE project_id='project-1'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(portfolio, "Existing private case study");
        let challenge_version: i64 = conn
            .query_row(
                "SELECT content_version FROM challenge_progress WHERE challenge_id='acad-drafting'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(challenge_version, 1);
        let linked: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM goal_objectives WHERE goal_id='goal-1' AND task_id='task-1'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(linked, 1);
        let violations: i64 = conn
            .query_row("SELECT COUNT(*) FROM pragma_foreign_key_check", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(violations, 0);
        let marker: String = conn
            .query_row(
                "SELECT value FROM app_state WHERE key='marker'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(marker, "keep");
        let notes: i64 = conn
            .query_row("SELECT COUNT(*) FROM notes", [], |row| row.get(0))
            .unwrap();
        assert_eq!(notes, 0);
    }
    #[test]
    fn knowledge_migration_preserves_v11_notes_and_settings() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrate(&conn).unwrap();
        conn.execute_batch("INSERT INTO app_state(key,value) VALUES ('marker','keep');
            INSERT INTO notes(id,title,content,tags_json,created_at_ms,updated_at_ms)
                VALUES ('note-1','Site Grading','Private original text','[\"School\",\"Civil 3D\"]',1,2);
            DROP TABLE goal_objectives; DROP TABLE knowledge_concept_pairs; DROP TABLE knowledge_note_links; DROP TABLE knowledge_concept_links; DROP TABLE knowledge_concepts;
            PRAGMA user_version = 11;").unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap();
        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(version, 14);
        let stored: (String, String, String, i64, i64) = conn.query_row(
            "SELECT title,content,tags_json,created_at_ms,updated_at_ms FROM notes WHERE id='note-1'", [],
            |row| Ok((row.get(0)?,row.get(1)?,row.get(2)?,row.get(3)?,row.get(4)?))).unwrap();
        assert_eq!(
            stored,
            (
                "Site Grading".into(),
                "Private original text".into(),
                "[\"School\",\"Civil 3D\"]".into(),
                1,
                2
            )
        );
        let marker: String = conn
            .query_row(
                "SELECT value FROM app_state WHERE key='marker'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(marker, "keep");
        let bad_foreign_keys: i64 = conn
            .query_row("SELECT COUNT(*) FROM pragma_foreign_key_check", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(bad_foreign_keys, 0);
    }
    #[test]
    fn concept_pair_migration_preserves_v12_knowledge() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrate(&conn).unwrap();
        conn.execute_batch("INSERT INTO app_state(key,value) VALUES ('marker','keep');
            INSERT INTO notes(id,title,content,tags_json,created_at_ms,updated_at_ms) VALUES
                ('n1','Same title','Private original','[\"School\"]',1,2),
                ('n2','Same title','Other original','[]',3,4);
            INSERT INTO knowledge_concepts(id,name,description,created_at_ms,updated_at_ms) VALUES
                ('c1','Same concept','First',5,6),('c2','Same concept','Second',7,8);
            INSERT INTO knowledge_note_links(note_a_id,note_b_id,created_at_ms) VALUES ('n1','n2',9);
            INSERT INTO knowledge_concept_links(note_id,concept_id,created_at_ms) VALUES ('n1','c1',10);
            DROP TABLE goal_objectives; DROP TABLE knowledge_concept_pairs; PRAGMA user_version = 12;").unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap();
        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(version, 14);
        let original: (String, String, String, i64, i64) = conn.query_row("SELECT title,content,tags_json,created_at_ms,updated_at_ms FROM notes WHERE id='n1'", [], |row| Ok((row.get(0)?,row.get(1)?,row.get(2)?,row.get(3)?,row.get(4)?))).unwrap();
        assert_eq!(
            original,
            (
                "Same title".into(),
                "Private original".into(),
                "[\"School\"]".into(),
                1,
                2
            )
        );
        for (table, count) in [
            ("knowledge_concepts", 2),
            ("knowledge_note_links", 1),
            ("knowledge_concept_links", 1),
            ("knowledge_concept_pairs", 0),
        ] {
            let sql = format!("SELECT COUNT(*) FROM {table}");
            let stored: i64 = conn.query_row(&sql, [], |row| row.get(0)).unwrap();
            assert_eq!(stored, count, "{table}");
        }
        let marker: String = conn
            .query_row(
                "SELECT value FROM app_state WHERE key='marker'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(marker, "keep");
        let violations: i64 = conn
            .query_row("SELECT COUNT(*) FROM pragma_foreign_key_check", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(violations, 0);
    }
    #[test]
    fn goal_objective_migration_preserves_v13_personal_and_knowledge_data() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrate(&conn).unwrap();
        conn.execute_batch(
            "INSERT INTO app_state(key,value) VALUES ('marker','keep');
            INSERT INTO goals(id,title,kind,target,unit,start_date,created_at_ms,updated_at_ms)
                VALUES ('goal','Read', 'numeric',12,'books','2026-01-01',1,1);
            INSERT INTO goal_entries(id,goal_id,entry_date,amount,created_at_ms)
                VALUES ('entry','goal','2026-01-02',2,2);
            INSERT INTO notes(id,title,content,created_at_ms,updated_at_ms)
                VALUES ('note','Private note','Keep original text',1,1);
            INSERT INTO knowledge_concepts(id,name,created_at_ms,updated_at_ms)
                VALUES ('concept','Reading',1,1);
            INSERT INTO knowledge_concept_links(note_id,concept_id,created_at_ms)
                VALUES ('note','concept',1);
            DROP TABLE goal_objectives; PRAGMA user_version = 13;",
        )
        .unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap();
        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap();
        assert_eq!(version, 14);
        for (table, count) in [
            ("goals", 1),
            ("goal_entries", 1),
            ("notes", 1),
            ("knowledge_concept_links", 1),
            ("goal_objectives", 0),
        ] {
            let sql = format!("SELECT COUNT(*) FROM {table}");
            let stored: i64 = conn.query_row(&sql, [], |row| row.get(0)).unwrap();
            assert_eq!(stored, count, "{table}");
        }
        let text: String = conn
            .query_row("SELECT content FROM notes WHERE id='note'", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(text, "Keep original text");
        let marker: String = conn
            .query_row(
                "SELECT value FROM app_state WHERE key='marker'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(marker, "keep");
        let violations: i64 = conn
            .query_row("SELECT COUNT(*) FROM pragma_foreign_key_check", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(violations, 0);
    }
    #[test]
    fn rejects_invalid_state() {
        let db = Database(Mutex::new(Connection::open_in_memory().unwrap()));
        migrate(&db.0.lock().unwrap()).unwrap();
        let mut snapshot = AppSnapshot::default();
        snapshot.companion.state = "unknown".into();
        assert!(db.save(&snapshot).is_err());
    }

    #[test]
    fn reopening_preserves_data_and_migration_version() {
        let path = unique_test_path();
        {
            let db = Database::open(&path).unwrap();
            let mut snapshot = AppSnapshot::default();
            snapshot.preferences.display_name = "Alex".into();
            snapshot.preferences.onboarding_complete = true;
            snapshot.preferences.pip_visible = false;
            db.save(&snapshot).unwrap();
        }
        {
            let db = Database::open(&path).unwrap();
            let snapshot = db.load().unwrap();
            assert_eq!(snapshot.preferences.display_name, "Alex");
            assert!(snapshot.preferences.onboarding_complete);
            assert!(!snapshot.preferences.pip_visible);
            let version: u32 =
                db.0.lock()
                    .unwrap()
                    .pragma_query_value(None, "user_version", |row| row.get(0))
                    .unwrap();
            assert_eq!(version, 14);
        }
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn corrupt_database_is_rejected_without_replacement() {
        let path = unique_test_path();
        let bytes = b"not a SQLite database";
        std::fs::write(&path, bytes).unwrap();
        assert!(Database::open(&path).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), bytes);
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn newer_schema_is_rejected_without_changing_data() {
        let path = unique_test_path();
        {
            let connection = Connection::open(&path).unwrap();
            connection.execute_batch("CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL); INSERT INTO app_state VALUES ('marker', 'keep'); PRAGMA user_version = 15;").unwrap();
        }
        assert!(Database::open(&path).is_err());
        let connection = Connection::open(&path).unwrap();
        let marker: String = connection
            .query_row(
                "SELECT value FROM app_state WHERE key='marker'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(marker, "keep");
        drop(connection);
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn phase_one_database_migrates_without_losing_preferences() {
        let path = unique_test_path();
        {
            let c = Connection::open(&path).unwrap();
            c.execute_batch("CREATE TABLE app_state (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
                CREATE TABLE reward_events (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, source_id TEXT NOT NULL, occurred_at TEXT NOT NULL, UNIQUE(kind, source_id));
                CREATE TABLE earned_achievements (definition_id TEXT NOT NULL, rule_version INTEGER NOT NULL, event_id TEXT NOT NULL REFERENCES reward_events(id), earned_at TEXT NOT NULL, PRIMARY KEY(definition_id, rule_version));
                CREATE TABLE cosmetic_unlocks (cosmetic_id TEXT PRIMARY KEY NOT NULL, source_event_id TEXT NOT NULL REFERENCES reward_events(id), unlocked_at TEXT NOT NULL);
                INSERT INTO app_state VALUES ('preferences', '{\"displayName\":\"Alex\",\"onboardingComplete\":true,\"pipVisible\":true,\"engagement\":\"balanced\",\"reducedMotion\":false,\"focusMode\":false,\"sidebarCollapsed\":false,\"dashboardPipEnabled\":true}');
                PRAGMA user_version = 1;").unwrap();
        }
        let db = Database::open(&path).unwrap();
        assert_eq!(db.load().unwrap().preferences.display_name, "Alex");
        assert_eq!(db.workspace().unwrap().tasks.len(), 0);
        let version: i64 =
            db.0.lock()
                .unwrap()
                .pragma_query_value(None, "user_version", |r| r.get(0))
                .unwrap();
        assert_eq!(version, 14);
        drop(db);
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn version_three_migration_preserves_tasks_and_adds_project_link() {
        let path = unique_test_path();
        {
            let c = Connection::open(&path).unwrap();
            c.execute_batch("CREATE TABLE tasks (id TEXT PRIMARY KEY NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,category TEXT NOT NULL,priority TEXT NOT NULL,due_date TEXT,due_time TEXT,subtasks_json TEXT NOT NULL,reminder_offset_minutes INTEGER,created_at_ms INTEGER NOT NULL,updated_at_ms INTEGER NOT NULL,completed_at_ms INTEGER,first_completed_at_ms INTEGER);
                INSERT INTO tasks VALUES ('existing','Original task','','','normal',NULL,NULL,'[]',NULL,1,1,NULL,NULL);
                CREATE TABLE focus_sessions (id TEXT PRIMARY KEY NOT NULL, task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL, status TEXT NOT NULL, duration_minutes INTEGER NOT NULL, break_minutes INTEGER NOT NULL, started_at_ms INTEGER NOT NULL, run_started_at_ms INTEGER, elapsed_ms INTEGER NOT NULL DEFAULT 0, finished_at_ms INTEGER);
                PRAGMA user_version = 3;").unwrap();
        }
        let db = Database::open(&path).unwrap();
        let c = db.0.lock().unwrap();
        let (title, project_id): (String, Option<String>) = c
            .query_row(
                "SELECT title,project_id FROM tasks WHERE id='existing'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(title, "Original task");
        assert_eq!(project_id, None);
        let version: i64 = c
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(version, 14);
        drop(c);
        drop(db);
        std::fs::remove_file(path).unwrap();
    }
}
