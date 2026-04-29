use std::path::PathBuf;

pub fn config_dir() -> Result<PathBuf, String> {
    let base = dirs::config_dir().ok_or("não foi possível resolver config_dir do SO")?;
    let dir = base.join("jusfy-signer");
    if !dir.exists() {
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(dir)
}

pub fn templates_dir() -> Result<PathBuf, String> {
    let dir = config_dir()?.join("templates");
    if !dir.exists() {
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(dir)
}

pub fn documentos_dir() -> Result<PathBuf, String> {
    let dir = config_dir()?.join("documentos");
    if !dir.exists() {
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(dir)
}

#[tauri::command]
pub fn get_config_dir() -> Result<String, String> {
    Ok(config_dir()?.to_string_lossy().to_string())
}

#[tauri::command]
pub fn get_templates_dir() -> Result<String, String> {
    Ok(templates_dir()?.to_string_lossy().to_string())
}

#[tauri::command]
pub fn get_documentos_dir() -> Result<String, String> {
    Ok(documentos_dir()?.to_string_lossy().to_string())
}
