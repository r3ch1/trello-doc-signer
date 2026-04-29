use std::fs;
use std::path::Path;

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
