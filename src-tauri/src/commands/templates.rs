use crate::commands::paths::templates_dir;
use serde::{Deserialize, Serialize};
use std::fs;

#[derive(Serialize, Deserialize)]
pub struct TemplateFile {
    pub id: String,
    pub nome: String,
    pub arquivo: String,
    pub conteudo: String,
    pub campos_obrigatorios: Vec<String>,
    pub variaveis_extras: serde_json::Value,
}

#[derive(Serialize, Deserialize)]
pub struct Manifest {
    pub documentos: Vec<serde_json::Value>,
}

const DEFAULT_MANIFEST: &str = include_str!("../../../resources/templates-default/manifest.json");
const TPL_CONTRATO: &str = include_str!("../../../resources/templates-default/contrato-honorarios.txt");
const TPL_PROCURACAO: &str = include_str!("../../../resources/templates-default/procuracao.txt");
const TPL_HIPO: &str = include_str!("../../../resources/templates-default/hipossuficiencia.txt");

#[tauri::command]
pub fn ensure_default_templates() -> Result<(), String> {
    let dir = templates_dir()?;
    let manifest_path = dir.join("manifest.json");
    if !manifest_path.exists() {
        fs::write(&manifest_path, DEFAULT_MANIFEST).map_err(|e| e.to_string())?;
    }
    let pairs = [
        ("contrato-honorarios.txt", TPL_CONTRATO),
        ("procuracao.txt", TPL_PROCURACAO),
        ("hipossuficiencia.txt", TPL_HIPO),
    ];
    for (name, content) in pairs {
        let p = dir.join(name);
        if !p.exists() {
            fs::write(&p, content).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn read_manifest() -> Result<serde_json::Value, String> {
    ensure_default_templates()?;
    let p = templates_dir()?.join("manifest.json");
    let raw = fs::read_to_string(&p).map_err(|e| e.to_string())?;
    serde_json::from_str(&raw).map_err(|e| format!("manifest.json inválido: {e}"))
}

#[tauri::command]
pub fn read_template(arquivo: String) -> Result<String, String> {
    let p = templates_dir()?.join(&arquivo);
    fs::read_to_string(&p).map_err(|e| format!("não foi possível ler {arquivo}: {e}"))
}

#[tauri::command]
pub fn write_pdf_file(filename: String, bytes: Vec<u8>) -> Result<String, String> {
    let dir = crate::commands::paths::documentos_dir()?;
    let path = dir.join(&filename);
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

fn validate_filename(filename: &str) -> Result<(), String> {
    if filename.is_empty() {
        return Err("nome do arquivo vazio".into());
    }
    if filename.contains('/') || filename.contains('\\') || filename.contains("..") {
        return Err("nome de arquivo inválido (sem barras ou ..)".into());
    }
    if !filename.ends_with(".txt") {
        return Err("template deve terminar em .txt".into());
    }
    Ok(())
}

#[tauri::command]
pub fn write_template_file(filename: String, content: String) -> Result<String, String> {
    validate_filename(&filename)?;
    let dir = templates_dir()?;
    let path = dir.join(&filename);
    fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn delete_template_file(filename: String) -> Result<(), String> {
    validate_filename(&filename)?;
    let dir = templates_dir()?;
    let path = dir.join(&filename);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn write_manifest(value: serde_json::Value) -> Result<(), String> {
    let dir = templates_dir()?;
    let path = dir.join("manifest.json");
    let pretty = serde_json::to_string_pretty(&value).map_err(|e| e.to_string())?;
    fs::write(&path, pretty).map_err(|e| e.to_string())?;
    Ok(())
}
