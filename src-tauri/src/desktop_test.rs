//! Fail-closed storage boundary for the separately configured desktop-test binary.
//! This runs before Database::open and before the WebView is created.
use std::io::{Error, Result};
use std::path::{Path, PathBuf};
use tauri::Manager;

const ID: &str = "com.webswe.civildesk.desktoptest";
const MARKER: &str = "CivilDesk disposable desktop test profile v1\n";

fn invalid(message: &'static str) -> Error {
    Error::other(message)
}

fn exact_path(actual: &Path, expected: &Path, canonical_expected: &Path) -> Result<()> {
    if actual != expected {
        return Err(invalid(
            "desktop-test path does not match its isolated identity",
        ));
    }
    // Existing junctions or symlinks must not redirect to another profile.
    if actual.exists() && actual.canonicalize()? != canonical_expected {
        return Err(invalid(
            "desktop-test path redirects outside its isolated profile",
        ));
    }
    Ok(())
}

fn verify_resolved(
    identifier: &str,
    roaming: &Path,
    local: &Path,
    data: &Path,
    webview: &Path,
    cache: &Path,
    log: &Path,
) -> Result<PathBuf> {
    if identifier != ID {
        return Err(invalid(
            "desktop-test build requires its dedicated identifier",
        ));
    }
    let roaming_canonical = roaming.canonicalize()?;
    let local_canonical = local.canonicalize()?;
    if roaming_canonical == local_canonical {
        return Err(invalid(
            "desktop-test roaming and local storage must be distinct",
        ));
    }
    exact_path(data, &roaming.join(ID), &roaming_canonical.join(ID))?;
    exact_path(webview, &local.join(ID), &local_canonical.join(ID))?;
    exact_path(
        cache,
        &local.join(ID).join("cache"),
        &local_canonical.join(ID).join("cache"),
    )?;
    exact_path(
        log,
        &local.join(ID).join("logs"),
        &local_canonical.join(ID).join("logs"),
    )?;
    let canonical_data = roaming_canonical.join(ID);
    let database = data.join("civildesk.sqlite3");
    if database.exists() && database.canonicalize()?.parent() != Some(canonical_data.as_path()) {
        return Err(invalid(
            "desktop-test database redirects outside its isolated profile",
        ));
    }
    Ok(database)
}

pub fn verify(app: &mut tauri::App) -> Result<()> {
    let p = app.path();
    let data = p
        .app_data_dir()
        .map_err(|_| invalid("desktop-test data path unavailable"))?;
    let local = p
        .app_local_data_dir()
        .map_err(|_| invalid("desktop-test WebView path unavailable"))?;
    let cache = p
        .app_cache_dir()
        .map_err(|_| invalid("desktop-test cache path unavailable"))?;
    let log = p
        .app_log_dir()
        .map_err(|_| invalid("desktop-test log path unavailable"))?;
    let database = verify_resolved(
        &app.config().identifier,
        &p.data_dir()
            .map_err(|_| invalid("roaming data path unavailable"))?,
        &p.local_data_dir()
            .map_err(|_| invalid("local data path unavailable"))?,
        &data,
        &local,
        &cache,
        &log,
    )?;
    let marker = data.join("desktop-test-profile.txt");
    if marker.canonicalize()?.parent() != Some(data.canonicalize()?.as_path()) {
        return Err(invalid(
            "desktop-test marker redirects outside its isolated profile",
        ));
    }
    if std::fs::read_to_string(marker)? != MARKER {
        return Err(invalid("desktop-test profile marker is missing or invalid"));
    }
    if !database.is_file() {
        return Err(invalid("desktop-test synthetic database is missing"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notion::secrets::{DisabledSecretStore, Secret, SecretStore};

    #[test]
    fn refuses_other_identities_and_profile_paths_before_database_open() {
        let roaming = std::env::temp_dir();
        let local = std::env::current_dir().unwrap();
        let data = roaming.join(ID);
        let webview = local.join(ID);
        let cache = webview.join("cache");
        let log = webview.join("logs");
        assert_eq!(
            verify_resolved(ID, &roaming, &local, &data, &webview, &cache, &log).unwrap(),
            data.join("civildesk.sqlite3")
        );
        assert!(verify_resolved(
            "com.webswe.civildesk",
            &roaming,
            &local,
            &data,
            &webview,
            &cache,
            &log
        )
        .is_err());
        assert!(verify_resolved(
            ID,
            &roaming,
            &local,
            &roaming.join("com.webswe.civildesk"),
            &webview,
            &cache,
            &log
        )
        .is_err());
        assert!(verify_resolved(
            ID,
            &roaming,
            &local,
            &data,
            &local.join("com.webswe.civildesk"),
            &cache,
            &log
        )
        .is_err());
    }

    #[test]
    fn desktop_profile_cannot_reuse_or_store_an_account_credential() {
        let store = DisabledSecretStore;
        assert!(store.get().unwrap().is_none());
        assert!(store.set(&Secret::new("synthetic-only")).is_err());
    }
}
