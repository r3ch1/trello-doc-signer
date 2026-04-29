mod commands;

use tauri_plugin_sql::{Migration, MigrationKind};

const MIGRATION_001: &str = include_str!("../migrations/001_initial.sql");

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![Migration {
        version: 1,
        description: "schema inicial",
        sql: MIGRATION_001,
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::default().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:jusfy-signer.db", migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            commands::config::read_config,
            commands::config::write_config,
            commands::paths::get_config_dir,
            commands::paths::get_templates_dir,
            commands::paths::get_documentos_dir,
            commands::templates::ensure_default_templates,
            commands::templates::read_manifest,
            commands::templates::read_template,
            commands::templates::write_pdf_file,
            commands::templates::write_template_file,
            commands::templates::delete_template_file,
            commands::templates::write_manifest,
            commands::files::read_file_bytes,
            commands::files::copy_file,
            commands::files::export_db,
            commands::files::import_db,
            commands::files::get_db_path,
        ])
        .setup(|_app| Ok(()))
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
