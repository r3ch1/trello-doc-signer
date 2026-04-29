use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

const DB_FILENAME: &str = "jusfy-signer.db";

fn db_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("não foi possível resolver app_data_dir: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(dir.join(DB_FILENAME))
}

#[tauri::command]
pub fn export_db(app: tauri::AppHandle, dest: String) -> Result<String, String> {
    let src = db_path(&app)?;
    if !src.exists() {
        return Err("banco ainda não existe — abra o app e crie ao menos um cliente antes".into());
    }
    let d = Path::new(&dest);
    if let Some(parent) = d.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::copy(&src, d).map_err(|e| format!("falha ao copiar: {e}"))?;
    Ok(d.to_string_lossy().to_string())
}

#[tauri::command]
pub fn import_db(app: tauri::AppHandle, source: String) -> Result<String, String> {
    let src = Path::new(&source);
    if !src.is_file() {
        return Err(format!("arquivo não encontrado: {source}"));
    }
    let dst = db_path(&app)?;
    // Backup automático do db atual antes de substituir
    if dst.exists() {
        let backup = dst.with_extension(format!(
            "db.bkp.{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(0)
        ));
        let _ = fs::copy(&dst, &backup);
    }
    fs::copy(src, &dst).map_err(|e| format!("falha ao restaurar: {e}"))?;
    Ok(dst.to_string_lossy().to_string())
}

#[tauri::command]
pub fn get_db_path(app: tauri::AppHandle) -> Result<String, String> {
    Ok(db_path(&app)?.to_string_lossy().to_string())
}

#[tauri::command]
pub fn read_file_bytes(path: String) -> Result<Vec<u8>, String> {
    let p = Path::new(&path);
    if !p.is_file() {
        return Err(format!("arquivo não encontrado: {path}"));
    }
    fs::read(p).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn copy_file(src: String, dest: String) -> Result<String, String> {
    let s = Path::new(&src);
    let d = Path::new(&dest);
    if let Some(parent) = d.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::copy(s, d).map_err(|e| e.to_string())?;
    Ok(d.to_string_lossy().to_string())
}
