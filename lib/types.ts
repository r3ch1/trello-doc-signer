export type SyncStatus = 'synced' | 'pending_push' | 'pending_pull' | 'conflict';
export type Board = 'funil' | 'casos';

export interface Cliente {
  id: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  cpf_cnpj: string | null;
  rg: string | null;
  nacionalidade: string | null;
  estado_civil: string | null;
  profissao: string | null;
  endereco_completo: string | null;
  renda_mensal: string | null;
  observacoes: string | null;
  trello_funil_card_id: string | null;
  trello_caso_card_id: string | null;
  status_atual: string | null;
  board_atual: Board | null;
  sync_status: SyncStatus;
  trello_last_activity: string | null;
  deleted_at: string | null;
  criado_em: string;
  atualizado_em: string;
}

export type ClienteCampoEditavel =
  | 'nome' | 'email' | 'telefone' | 'cpf_cnpj' | 'rg'
  | 'nacionalidade' | 'estado_civil' | 'profissao'
  | 'endereco_completo' | 'renda_mensal' | 'observacoes';

export const CAMPOS_EDITAVEIS: ClienteCampoEditavel[] = [
  'nome', 'email', 'telefone', 'cpf_cnpj', 'rg',
  'nacionalidade', 'estado_civil', 'profissao',
  'endereco_completo', 'renda_mensal', 'observacoes',
];

export interface DocumentoGerado {
  id: string;
  cliente_id: string;
  template_id: string;
  template_nome: string;
  variaveis_extras: string | null;
  arquivo_path: string | null;
  jusfy_envelope_id: string | null;
  status_assinatura: string | null;
  criado_em: string;
  assinado_em: string | null;
}

export interface VariavelExtra {
  nome: string;
  tipo: 'texto' | 'moeda' | 'numero' | 'data';
  label: string;
}

export interface TemplateManifestEntry {
  id: string;
  nome: string;
  arquivo: string;
  campos_obrigatorios: string[];
  variaveis_extras: VariavelExtra[];
}

export interface Manifest {
  documentos: TemplateManifestEntry[];
}

export interface AdvogadaConfig {
  nome: string;
  oab: string;
  uf: string;
  cpf: string;
  endereco_escritorio: string;
  telefone_escritorio: string;
  email_escritorio: string;
  logo_path: string;
}

export interface AppConfig {
  device_id: string;
  trello: {
    apiKey: string;
    token: string;
    boards: {
      funil: { id: string; lists: Record<string, string> };
      casos: { id: string; lists: Record<string, string> };
    };
  };
  jusfy: { apiKey: string; enabled: boolean; endpoint: string };
  advogada: AdvogadaConfig;
  app: {
    auto_sync: boolean;
    sync_interval_seconds: number;
    anexar_pdf_no_trello: boolean;
    cidade_padrao: string;
    wizard_completo: boolean;
  };
}
