-- Schema inicial Jusfy Signer
CREATE TABLE IF NOT EXISTS clientes (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT,
  telefone TEXT,
  cpf_cnpj TEXT,
  rg TEXT,
  nacionalidade TEXT DEFAULT 'brasileiro(a)',
  estado_civil TEXT,
  profissao TEXT,
  endereco_completo TEXT,
  renda_mensal TEXT,
  observacoes TEXT,

  trello_funil_card_id TEXT,
  trello_caso_card_id TEXT,
  status_atual TEXT,
  board_atual TEXT,

  sync_status TEXT NOT NULL DEFAULT 'synced',
  trello_last_activity TEXT,

  deleted_at TEXT,

  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_clientes_nome ON clientes(nome);
CREATE INDEX IF NOT EXISTS idx_clientes_cpf ON clientes(cpf_cnpj);
CREATE INDEX IF NOT EXISTS idx_clientes_status ON clientes(status_atual);
CREATE INDEX IF NOT EXISTS idx_clientes_sync ON clientes(sync_status);
CREATE INDEX IF NOT EXISTS idx_clientes_funil_card ON clientes(trello_funil_card_id);
CREATE INDEX IF NOT EXISTS idx_clientes_caso_card ON clientes(trello_caso_card_id);

CREATE TABLE IF NOT EXISTS clientes_field_timestamps (
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,
  updated_at_unix INTEGER NOT NULL,
  PRIMARY KEY (cliente_id, field_name)
);

CREATE INDEX IF NOT EXISTS idx_field_ts_cliente ON clientes_field_timestamps(cliente_id);

CREATE TABLE IF NOT EXISTS documentos_gerados (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL,
  template_nome TEXT NOT NULL,
  variaveis_extras TEXT,
  arquivo_path TEXT,
  jusfy_envelope_id TEXT,
  status_assinatura TEXT,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  assinado_em TEXT
);

CREATE INDEX IF NOT EXISTS idx_docs_cliente ON documentos_gerados(cliente_id);

CREATE TABLE IF NOT EXISTS sync_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  acao TEXT NOT NULL,
  cliente_id TEXT,
  campo TEXT,
  valor_local TEXT,
  valor_remoto TEXT,
  vencedor TEXT,
  detalhes TEXT,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_synclog_cliente ON sync_log(cliente_id);
CREATE INDEX IF NOT EXISTS idx_synclog_data ON sync_log(criado_em);

CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
