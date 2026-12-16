use crate::persistence::Database;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LanguageSettings {
    pub manual_locale: Option<String>,
    pub surprise_enabled: bool,
    pub frequency: u8,
    pub seed: String,
    pub english_override_date: Option<String>,
}

impl Default for LanguageSettings {
    fn default() -> Self {
        Self {
            manual_locale: Some("en-US".into()),
            surprise_enabled: false,
            frequency: 1,
            seed: String::new(),
            english_override_date: None,
        }
    }
}

impl LanguageSettings {
    fn validate(&self) -> Result<(), String> {
        if !matches!(
            self.manual_locale.as_deref(),
            None | Some("en-US") | Some("fr-FR")
        ) {
            return Err("Invalid language choice".into());
        }
        if !matches!(self.frequency, 1 | 2) {
            return Err("French days must occur once or twice per week".into());
        }
        if self.surprise_enabled && self.seed.is_empty() {
            return Err("French days require a private seed".into());
        }
        if self.seed.len() > 128
            || !self
                .seed
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-')
        {
            return Err("Invalid French-day seed".into());
        }
        if let Some(day) = &self.english_override_date {
            if !crate::productivity::valid_date(day) {
                return Err("Invalid English override date".into());
            }
        }
        Ok(())
    }
}

impl Database {
    pub fn language_settings(&self) -> Result<LanguageSettings, String> {
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        let saved: Option<String> = conn
            .query_row(
                "SELECT value FROM app_state WHERE key='language_settings'",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        match saved {
            Some(value) => {
                let settings: LanguageSettings = serde_json::from_str(&value)
                    .map_err(|e| format!("Invalid language settings: {e}"))?;
                settings.validate()?;
                Ok(settings)
            }
            None => Ok(LanguageSettings::default()),
        }
    }

    pub fn save_language_settings(&self, settings: LanguageSettings) -> Result<(), String> {
        settings.validate()?;
        let value = serde_json::to_string(&settings).map_err(|e| e.to_string())?;
        let mut conn = self.0.lock().map_err(|_| "database lock failed")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute("INSERT INTO app_state(key,value) VALUES ('language_settings',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value", params![value]).map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    #[test]
    fn settings_round_trip_without_mutating_other_records() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE app_state(key TEXT PRIMARY KEY, value TEXT NOT NULL); INSERT INTO app_state VALUES ('marker','keep');").unwrap();
        let db = Database(std::sync::Mutex::new(conn));
        let settings = LanguageSettings {
            surprise_enabled: true,
            manual_locale: None,
            seed: "private-seed-1".into(),
            ..Default::default()
        };
        db.save_language_settings(settings.clone()).unwrap();
        assert_eq!(db.language_settings().unwrap(), settings);
        assert!(db
            .save_language_settings(LanguageSettings {
                frequency: 3,
                ..settings
            })
            .is_err());
        let conn = db.0.lock().unwrap();
        let marker: String = conn
            .query_row("SELECT value FROM app_state WHERE key='marker'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(marker, "keep");
    }
}
