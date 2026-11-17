use serde::Serialize;
use std::collections::BTreeMap;

/// Only application-owned, explicitly identified failures use this wire shape.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub code: &'static str,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub params: BTreeMap<&'static str, i64>,
}

impl AppError {
    pub fn new(code: &'static str) -> Self {
        Self {
            code,
            params: BTreeMap::new(),
        }
    }

    pub fn number(mut self, key: &'static str, value: i64) -> Self {
        self.params.insert(key, value);
        self
    }
}

/// Untouched paths keep Tauri's existing string rejection shape.
#[derive(Debug, Serialize)]
#[serde(untagged)]
pub enum CommandError {
    Coded(AppError),
    Legacy(String),
}

impl CommandError {
    pub fn coded(code: &'static str) -> Self {
        Self::Coded(AppError::new(code))
    }
}

impl From<String> for CommandError {
    fn from(value: String) -> Self {
        Self::Legacy(value)
    }
}
impl From<&str> for CommandError {
    fn from(value: &str) -> Self {
        Self::Legacy(value.to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tauri_rejection_shapes_are_stable() {
        assert_eq!(
            serde_json::to_value(CommandError::Coded(
                AppError::new("progress.invalid_amount").number("max", 1_000_000_000)
            ))
            .unwrap(),
            serde_json::json!({"code":"progress.invalid_amount","params":{"max":1000000000}})
        );
        assert_eq!(
            serde_json::to_value(CommandError::Legacy("unchanged".into())).unwrap(),
            "unchanged"
        );
    }
}
