use crate::commands::paths::config_dir;
use serde_json::Value;
use std::fs;
use uuid::Uuid;

fn config_file_path() -> Result<std::path::PathBuf, String> {
    Ok(config_dir()?.join("config.json"))
}

fn default_config() -> Value {
    serde_json::json!({
        "device_id": Uuid::new_v4().to_string(),
        "trello": {
            "apiKey": "",
            "token": "",
            "boards": {
                "funil": {
                    "id": "qVAd26ji",
                    "lists": {
                        "novos_leads": "",
                        "primeiro_contato": "",
                        "analise_documentos": "",
                        "proposta_enviada": "",
                        "cliente_convertido": "",
                        "lead_perdido": ""
                    }
                },
                "casos": {
                    "id": "asGVbNEh",
                    "lists": {
                        "coleta_documentos": "",
                        "analise_estrategica": "",
                        "elaborar_notificacao": "",
                        "notificacao_enviada": "",
                        "em_negociacao": "",
                        "acordo_homologado": "",
                        "acordo_frustrado": "",
                        "peticao_inicial": "",
                        "processo_distribuido": "",
                        "aguardando_citacao": "",
                        "contestacao_recebida": "",
                        "instrucao_probatoria": "",
                        "sentenca": "",
                        "fase_recursal": "",
                        "liquidacao_execucao": "",
                        "arquivado_baixado": "",
                        "analise_resultado": ""
                    }
                }
            }
        },
        "jusfy": { "apiKey": "", "enabled": false, "endpoint": "https://api.jusfy.com.br" },
        "advogada": {
            "nome": "", "oab": "", "uf": "", "cpf": "",
            "endereco_escritorio": "", "telefone_escritorio": "",
            "email_escritorio": "", "logo_path": ""
        },
        "app": {
            "auto_sync": true,
            "sync_interval_seconds": 300,
            "anexar_pdf_no_trello": true,
            "cidade_padrao": "",
            "wizard_completo": false
        }
    })
}

#[tauri::command]
pub fn read_config() -> Result<Value, String> {
    let path = config_file_path()?;
    if !path.exists() {
        let cfg = default_config();
        fs::write(&path, serde_json::to_string_pretty(&cfg).unwrap())
            .map_err(|e| e.to_string())?;
        return Ok(cfg);
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&raw).map_err(|e| format!("config.json inválido: {e}"))
}

#[tauri::command]
pub fn write_config(value: Value) -> Result<(), String> {
    let path = config_file_path()?;
    fs::write(&path, serde_json::to_string_pretty(&value).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    Ok(())
}
