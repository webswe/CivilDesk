use crate::persistence::Database;
use crate::productivity::now_ms;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConceptInput {
    pub id: String,
    pub name: String,
    pub description: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Concept {
    pub id: String,
    pub name: String,
    pub description: String,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteLink {
    pub note_a_id: String,
    pub note_b_id: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConceptLink {
    pub note_id: String,
    pub concept_id: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConceptPair {
    pub concept_a_id: String,
    pub concept_b_id: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeData {
    pub concepts: Vec<Concept>,
    pub note_links: Vec<NoteLink>,
    pub concept_links: Vec<ConceptLink>,
    pub concept_pairs: Vec<ConceptPair>,
}

fn valid(input: &ConceptInput) -> bool {
    !input.id.trim().is_empty()
        && input.id.len() <= 100
        && !input.name.trim().is_empty()
        && input.name.chars().count() <= 200
        && input.description.chars().count() <= 20_000
}
fn pair<'a>(a: &'a str, b: &'a str) -> Result<(&'a str, &'a str), String> {
    if a.is_empty() || b.is_empty() || a == b {
        return Err("Choose two different notes".into());
    }
    Ok(if a < b { (a, b) } else { (b, a) })
}
fn concept_pair<'a>(a: &'a str, b: &'a str) -> Result<(&'a str, &'a str), String> {
    if a.is_empty() || b.is_empty() || a == b {
        return Err("Choose two different concepts".into());
    }
    Ok(if a < b { (a, b) } else { (b, a) })
}

impl Database {
    pub fn knowledge(&self) -> Result<KnowledgeData, String> {
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        let concepts = conn.prepare("SELECT id,name,description,created_at_ms,updated_at_ms FROM knowledge_concepts ORDER BY updated_at_ms DESC,id")
            .map_err(|e| e.to_string())?.query_map([], |row| Ok(Concept { id: row.get(0)?, name: row.get(1)?, description: row.get(2)?, created_at_ms: row.get(3)?, updated_at_ms: row.get(4)? }))
            .map_err(|e| e.to_string())?.collect::<rusqlite::Result<Vec<_>>>().map_err(|e| e.to_string())?;
        let note_links = conn
            .prepare(
                "SELECT note_a_id,note_b_id FROM knowledge_note_links ORDER BY note_a_id,note_b_id",
            )
            .map_err(|e| e.to_string())?
            .query_map([], |row| {
                Ok(NoteLink {
                    note_a_id: row.get(0)?,
                    note_b_id: row.get(1)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())?;
        let concept_links = conn.prepare("SELECT note_id,concept_id FROM knowledge_concept_links ORDER BY note_id,concept_id")
            .map_err(|e| e.to_string())?.query_map([], |row| Ok(ConceptLink { note_id: row.get(0)?, concept_id: row.get(1)? }))
            .map_err(|e| e.to_string())?.collect::<rusqlite::Result<Vec<_>>>().map_err(|e| e.to_string())?;
        let concept_pairs = conn.prepare("SELECT concept_a_id,concept_b_id FROM knowledge_concept_pairs ORDER BY concept_a_id,concept_b_id")
            .map_err(|e| e.to_string())?.query_map([], |row| Ok(ConceptPair { concept_a_id: row.get(0)?, concept_b_id: row.get(1)? }))
            .map_err(|e| e.to_string())?.collect::<rusqlite::Result<Vec<_>>>().map_err(|e| e.to_string())?;
        Ok(KnowledgeData {
            concepts,
            note_links,
            concept_links,
            concept_pairs,
        })
    }

    pub fn create_concept(&self, input: ConceptInput) -> Result<(), String> {
        if !valid(&input) {
            return Err("Concept name or description exceeds its limit".into());
        }
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        conn.execute("INSERT INTO knowledge_concepts(id,name,description,created_at_ms,updated_at_ms) VALUES (?1,?2,?3,?4,?4)",
            params![input.id,input.name.trim(),input.description,now_ms()]).map_err(|e| e.to_string())?;
        Ok(())
    }
    pub fn update_concept(&self, input: ConceptInput) -> Result<(), String> {
        if !valid(&input) {
            return Err("Concept name or description exceeds its limit".into());
        }
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        if conn.execute("UPDATE knowledge_concepts SET name=?2,description=?3,updated_at_ms=MAX(updated_at_ms+1,?4) WHERE id=?1",
            params![input.id,input.name.trim(),input.description,now_ms()]).map_err(|e| e.to_string())? == 0 {
            return Err("Concept no longer exists".into());
        }
        Ok(())
    }
    pub fn delete_concept(&self, id: &str) -> Result<(), String> {
        let conn = self.0.lock().map_err(|_| "database lock failed")?;
        if conn
            .execute("DELETE FROM knowledge_concepts WHERE id=?1", [id])
            .map_err(|e| e.to_string())?
            == 0
        {
            return Err("Concept no longer exists".into());
        }
        Ok(())
    }

    pub fn add_note_link(&self, a: &str, b: &str) -> Result<(), String> {
        let (a, b) = pair(a, b)?;
        let mut conn = self.0.lock().map_err(|_| "database lock failed")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        for id in [a, b] {
            if tx
                .query_row("SELECT 1 FROM notes WHERE id=?1", [id], |row| {
                    row.get::<_, i64>(0)
                })
                .optional()
                .map_err(|e| e.to_string())?
                .is_none()
            {
                return Err("Note no longer exists".into());
            }
        }
        if tx
            .query_row(
                "SELECT 1 FROM knowledge_note_links WHERE note_a_id=?1 AND note_b_id=?2",
                params![a, b],
                |row| row.get::<_, i64>(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .is_some()
        {
            return Err("Notes are already connected".into());
        }
        tx.execute(
            "INSERT INTO knowledge_note_links(note_a_id,note_b_id,created_at_ms) VALUES (?1,?2,?3)",
            params![a, b, now_ms()],
        )
        .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())
    }
    pub fn remove_note_link(&self, a: &str, b: &str) -> Result<(), String> {
        let (a, b) = pair(a, b)?;
        let mut conn = self.0.lock().map_err(|_| "database lock failed")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        if tx
            .execute(
                "DELETE FROM knowledge_note_links WHERE note_a_id=?1 AND note_b_id=?2",
                params![a, b],
            )
            .map_err(|e| e.to_string())?
            == 0
        {
            return Err("Connection no longer exists".into());
        }
        tx.commit().map_err(|e| e.to_string())
    }
    pub fn add_concept_link(&self, note_id: &str, concept_id: &str) -> Result<(), String> {
        let mut conn = self.0.lock().map_err(|_| "database lock failed")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        if tx
            .query_row("SELECT 1 FROM notes WHERE id=?1", [note_id], |row| {
                row.get::<_, i64>(0)
            })
            .optional()
            .map_err(|e| e.to_string())?
            .is_none()
        {
            return Err("Note no longer exists".into());
        }
        if tx
            .query_row(
                "SELECT 1 FROM knowledge_concepts WHERE id=?1",
                [concept_id],
                |row| row.get::<_, i64>(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .is_none()
        {
            return Err("Concept no longer exists".into());
        }
        if tx
            .query_row(
                "SELECT 1 FROM knowledge_concept_links WHERE note_id=?1 AND concept_id=?2",
                params![note_id, concept_id],
                |row| row.get::<_, i64>(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .is_some()
        {
            return Err("Note and concept are already connected".into());
        }
        tx.execute("INSERT INTO knowledge_concept_links(note_id,concept_id,created_at_ms) VALUES (?1,?2,?3)", params![note_id,concept_id,now_ms()]).map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())
    }
    pub fn remove_concept_link(&self, note_id: &str, concept_id: &str) -> Result<(), String> {
        let mut conn = self.0.lock().map_err(|_| "database lock failed")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        if tx
            .execute(
                "DELETE FROM knowledge_concept_links WHERE note_id=?1 AND concept_id=?2",
                params![note_id, concept_id],
            )
            .map_err(|e| e.to_string())?
            == 0
        {
            return Err("Connection no longer exists".into());
        }
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn add_concept_pair(&self, a: &str, b: &str) -> Result<(), String> {
        let (a, b) = concept_pair(a, b)?;
        let mut conn = self.0.lock().map_err(|_| "database lock failed")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        for id in [a, b] {
            if tx
                .query_row(
                    "SELECT 1 FROM knowledge_concepts WHERE id=?1",
                    [id],
                    |row| row.get::<_, i64>(0),
                )
                .optional()
                .map_err(|e| e.to_string())?
                .is_none()
            {
                return Err("Concept no longer exists".into());
            }
        }
        if tx
            .query_row(
                "SELECT 1 FROM knowledge_concept_pairs WHERE concept_a_id=?1 AND concept_b_id=?2",
                params![a, b],
                |row| row.get::<_, i64>(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .is_some()
        {
            return Err("Concepts are already connected".into());
        }
        tx.execute("INSERT INTO knowledge_concept_pairs(concept_a_id,concept_b_id,created_at_ms) VALUES (?1,?2,?3)", params![a,b,now_ms()])
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn remove_concept_pair(&self, a: &str, b: &str) -> Result<(), String> {
        let (a, b) = concept_pair(a, b)?;
        let mut conn = self.0.lock().map_err(|_| "database lock failed")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        if tx
            .execute(
                "DELETE FROM knowledge_concept_pairs WHERE concept_a_id=?1 AND concept_b_id=?2",
                params![a, b],
            )
            .map_err(|e| e.to_string())?
            == 0
        {
            return Err("Connection no longer exists".into());
        }
        tx.commit().map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notes::NoteInput;
    use crate::persistence::migrate;
    use rusqlite::Connection;
    use std::sync::Mutex;

    fn db() -> Database {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrate(&conn).unwrap();
        Database(Mutex::new(conn))
    }
    fn note(id: &str) -> NoteInput {
        NoteInput {
            id: id.into(),
            title: "Same title".into(),
            content: format!("Private {id}"),
            tags: vec!["School".into()],
        }
    }
    fn concept(id: &str) -> ConceptInput {
        ConceptInput {
            id: id.into(),
            name: "Same concept".into(),
            description: "Practice topic".into(),
        }
    }

    #[test]
    fn explicit_links_are_canonical_unique_and_symmetric() {
        let db = db();
        db.create_note(note("a")).unwrap();
        db.create_note(note("b")).unwrap();
        db.create_concept(concept("c")).unwrap();
        db.create_concept(concept("d")).unwrap();
        assert!(db.add_note_link("a", "a").is_err());
        db.add_note_link("b", "a").unwrap();
        assert!(db.add_note_link("a", "b").is_err());
        db.add_concept_link("a", "c").unwrap();
        assert!(db.add_concept_link("a", "c").is_err());
        let data = db.knowledge().unwrap();
        assert_eq!(data.note_links.len(), 1);
        assert_eq!(
            (
                data.note_links[0].note_a_id.as_str(),
                data.note_links[0].note_b_id.as_str()
            ),
            ("a", "b")
        );
        assert_eq!(data.concepts.len(), 2);
        db.remove_note_link("a", "b").unwrap();
        db.remove_concept_link("a", "c").unwrap();
        assert_eq!(db.notes().unwrap().len(), 2);
        assert_eq!(db.knowledge().unwrap().concepts.len(), 2);
        assert!(db.remove_note_link("a", "b").is_err());
        assert!(db.add_concept_link("missing", "c").is_err());
    }

    #[test]
    fn deleting_nodes_cascades_only_links_and_keeps_other_content() {
        let db = db();
        db.create_note(note("a")).unwrap();
        db.create_note(note("b")).unwrap();
        db.create_concept(concept("c")).unwrap();
        db.create_concept(concept("d")).unwrap();
        db.add_note_link("a", "b").unwrap();
        db.add_concept_link("a", "c").unwrap();
        db.add_concept_link("b", "d").unwrap();
        db.delete_note("a").unwrap();
        let after_note = db.knowledge().unwrap();
        assert!(after_note.note_links.is_empty());
        assert_eq!(after_note.concept_links.len(), 1);
        assert_eq!(db.notes().unwrap()[0].content, "Private b");
        db.delete_concept("d").unwrap();
        assert!(db.knowledge().unwrap().concept_links.is_empty());
        assert_eq!(db.notes().unwrap()[0].content, "Private b");
        let mut edited = concept("c");
        edited.name = "Renamed".into();
        db.update_concept(edited).unwrap();
        assert_eq!(db.knowledge().unwrap().concepts[0].name, "Renamed");
        assert!(db.update_concept(concept("missing")).is_err());
    }

    #[test]
    fn concept_pairs_are_canonical_unique_persistent_and_safe_to_remove() {
        let db = db();
        db.create_concept(concept("a")).unwrap();
        db.create_concept(concept("b")).unwrap();
        db.create_concept(concept("c")).unwrap();
        db.create_note(note("n")).unwrap();
        assert!(db.add_concept_pair("a", "a").is_err());
        assert!(db.add_concept_pair("a", "missing").is_err());
        db.add_concept_pair("b", "a").unwrap();
        db.add_concept_pair("b", "c").unwrap();
        assert!(db.add_concept_pair("a", "b").is_err());
        let loaded = db.knowledge().unwrap();
        assert_eq!(loaded.concept_pairs.len(), 2);
        assert_eq!(
            (
                loaded.concept_pairs[0].concept_a_id.as_str(),
                loaded.concept_pairs[0].concept_b_id.as_str()
            ),
            ("a", "b")
        );
        db.remove_concept_pair("a", "b").unwrap();
        assert_eq!(db.knowledge().unwrap().concepts.len(), 3);
        assert!(db.remove_concept_pair("b", "a").is_err());
        db.delete_concept("b").unwrap();
        assert!(db.knowledge().unwrap().concept_pairs.is_empty());
        assert_eq!(db.knowledge().unwrap().concepts.len(), 2);
        assert_eq!(db.notes().unwrap()[0].content, "Private n");
    }
}
