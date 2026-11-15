use crate::persistence::Database;
use crate::productivity::now_ms;
use rusqlite::{params, types::Type};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteInput {
    pub id: String,
    pub title: String,
    pub content: String,
    pub tags: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub title: String,
    pub content: String,
    pub tags: Vec<String>,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
}

fn normalized(input: NoteInput) -> Result<NoteInput, String> {
    if input.id.trim().is_empty()
        || input.id.len() > 100
        || input.title.trim().is_empty()
        || input.title.chars().count() > 200
        || input.content.chars().count() > 100_000
        || input.tags.len() > 20
    {
        return Err("Note title, content or tags exceed their limits".into());
    }
    let mut tags: Vec<String> = Vec::new();
    for tag in input.tags {
        let tag = tag.trim();
        if tag.is_empty() || tag.chars().count() > 40 {
            return Err("Tags must be 1–40 characters".into());
        }
        if !tags
            .iter()
            .any(|existing| existing.to_lowercase() == tag.to_lowercase())
        {
            tags.push(tag.to_owned());
        }
    }
    Ok(NoteInput {
        id: input.id,
        title: input.title.trim().to_owned(),
        content: input.content,
        tags,
    })
}

impl Database {
    pub fn notes(&self) -> Result<Vec<Note>, String> {
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        let notes = conn.prepare("SELECT id,title,content,tags_json,created_at_ms,updated_at_ms FROM notes ORDER BY updated_at_ms DESC,id")
            .map_err(|e| e.to_string())?
            .query_map([], |row| {
                let json: String = row.get(3)?;
                let tags = serde_json::from_str(&json).map_err(|e| rusqlite::Error::FromSqlConversionFailure(3, Type::Text, Box::new(e)))?;
                Ok(Note { id: row.get(0)?, title: row.get(1)?, content: row.get(2)?, tags, created_at_ms: row.get(4)?, updated_at_ms: row.get(5)? })
            }).map_err(|e| e.to_string())?.collect::<rusqlite::Result<_>>().map_err(|e| e.to_string())?;
        Ok(notes)
    }

    pub fn create_note(&self, input: NoteInput) -> Result<(), String> {
        let input = normalized(input)?;
        let tags = serde_json::to_string(&input.tags).map_err(|e| e.to_string())?;
        let now = now_ms();
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        conn.execute("INSERT INTO notes(id,title,content,tags_json,created_at_ms,updated_at_ms) VALUES (?1,?2,?3,?4,?5,?5)",
            params![input.id,input.title,input.content,tags,now]).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn update_note(&self, input: NoteInput) -> Result<(), String> {
        let input = normalized(input)?;
        let tags = serde_json::to_string(&input.tags).map_err(|e| e.to_string())?;
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        let changed = conn.execute("UPDATE notes SET title=?2,content=?3,tags_json=?4,updated_at_ms=MAX(updated_at_ms+1,?5) WHERE id=?1",
            params![input.id,input.title,input.content,tags,now_ms()]).map_err(|e| e.to_string())?;
        if changed == 0 {
            return Err("Note no longer exists".into());
        }
        Ok(())
    }

    pub fn delete_note(&self, id: &str) -> Result<(), String> {
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        if conn
            .execute("DELETE FROM notes WHERE id=?1", [id])
            .map_err(|e| e.to_string())?
            == 0
        {
            return Err("Note no longer exists".into());
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::persistence::migrate;
    use rusqlite::Connection;
    use std::sync::Mutex;

    fn db() -> Database {
        let db = Database(Mutex::new(Connection::open_in_memory().unwrap()));
        migrate(&db.0.lock().unwrap()).unwrap();
        db
    }
    fn input(id: &str, title: &str) -> NoteInput {
        NoteInput {
            id: id.into(),
            title: title.into(),
            content: "private body".into(),
            tags: vec!["School".into(), "school".into(), "Civil 3D".into()],
        }
    }

    #[test]
    fn create_update_and_delete_keep_ids_and_timestamps() {
        let db = db();
        db.create_note(input("one", "Same")).unwrap();
        db.create_note(input("two", "Same")).unwrap();
        let before = db.notes().unwrap();
        assert_eq!(before.len(), 2);
        assert_eq!(before[0].tags, vec!["School", "Civil 3D"]);
        let mut changed = input("one", "Same");
        changed.tags = vec!["Engineering".into()];
        db.update_note(changed).unwrap();
        let after = db.notes().unwrap();
        let edited = after.iter().find(|note| note.id == "one").unwrap();
        assert_eq!(edited.content, "private body");
        assert_eq!(edited.tags, vec!["Engineering"]);
        assert!(edited.updated_at_ms > edited.created_at_ms);
        assert!(db.update_note(input("gone", "Missing")).is_err());
        db.delete_note("one").unwrap();
        assert_eq!(db.notes().unwrap().len(), 1);
        assert!(db.delete_note("one").is_err());
    }
}
