import Database from '@tauri-apps/plugin-sql';
import { v4 as uuidv4 } from 'uuid';
import type { Cliente, ClienteCampoEditavel, DocumentoGerado } from './types';
import { CAMPOS_EDITAVEIS } from './types';

let dbInstance: Database | null = null;

export async function getDb(): Promise<Database> {
  if (dbInstance) return dbInstance;
  dbInstance = await Database.load('sqlite:jusfy-signer.db');
  return dbInstance;
}

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

function nowIso(): string {
  return new Date().toISOString();
}

export async function listClientes(opts?: {
  busca?: string;
  board?: 'funil' | 'casos' | null;
  incluirExcluidos?: boolean;
}): Promise<Cliente[]> {
  const db = await getDb();
  const where: string[] = [];
  const params: unknown[] = [];

  if (!opts?.incluirExcluidos) where.push('deleted_at IS NULL');

  if (opts?.busca && opts.busca.trim()) {
    where.push('(LOWER(nome) LIKE ?1 OR cpf_cnpj LIKE ?1 OR telefone LIKE ?1 OR LOWER(IFNULL(email,\'\')) LIKE ?1)');
    params.push(`%${opts.busca.trim().toLowerCase()}%`);
  }
  if (opts?.board) {
    where.push(`board_atual = ?${params.length + 1}`);
    params.push(opts.board);
  }

  const sql = `SELECT * FROM clientes ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY nome ASC`;
  return await db.select<Cliente[]>(sql, params);
}

export async function getCliente(id: string): Promise<Cliente | null> {
  const db = await getDb();
  const rows = await db.select<Cliente[]>('SELECT * FROM clientes WHERE id = ?1', [id]);
  return rows[0] ?? null;
}

export async function createCliente(input: Partial<Cliente> & { nome: string }): Promise<Cliente> {
  const db = await getDb();
  const id = input.id ?? uuidv4();
  const now = nowIso();
  const tsUnix = nowUnix();

  await db.execute(
    `INSERT INTO clientes (
      id, nome, email, telefone, cpf_cnpj, rg, nacionalidade, estado_civil,
      profissao, endereco_completo, renda_mensal, observacoes,
      status_atual, board_atual, sync_status, criado_em, atualizado_em
    ) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17)`,
    [
      id,
      input.nome,
      input.email ?? null,
      input.telefone ?? null,
      input.cpf_cnpj ?? null,
      input.rg ?? null,
      input.nacionalidade ?? 'brasileiro(a)',
      input.estado_civil ?? null,
      input.profissao ?? null,
      input.endereco_completo ?? null,
      input.renda_mensal ?? null,
      input.observacoes ?? null,
      input.status_atual ?? 'Novos Leads (Entrada)',
      input.board_atual ?? 'funil',
      'pending_push',
      now,
      now,
    ]
  );

  // Inicializa timestamps por campo (apenas para campos preenchidos)
  for (const campo of CAMPOS_EDITAVEIS) {
    const val = (input as any)[campo];
    if (val !== undefined && val !== null && val !== '') {
      await db.execute(
        `INSERT OR REPLACE INTO clientes_field_timestamps (cliente_id, field_name, updated_at_unix) VALUES (?1,?2,?3)`,
        [id, campo, tsUnix]
      );
    }
  }

  const c = await getCliente(id);
  if (!c) throw new Error('falha ao criar cliente');
  return c;
}

export async function updateClienteField(
  clienteId: string,
  campo: ClienteCampoEditavel,
  valor: string | null
): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  const tsUnix = nowUnix();
  await db.execute(
    `UPDATE clientes SET ${campo} = ?1, atualizado_em = ?2, sync_status = 'pending_push' WHERE id = ?3`,
    [valor, now, clienteId]
  );
  await db.execute(
    `INSERT INTO clientes_field_timestamps (cliente_id, field_name, updated_at_unix)
     VALUES (?1,?2,?3)
     ON CONFLICT(cliente_id, field_name) DO UPDATE SET updated_at_unix = excluded.updated_at_unix`,
    [clienteId, campo, tsUnix]
  );
}

export async function updateClienteFields(
  clienteId: string,
  patch: Partial<Record<ClienteCampoEditavel, string | null>>
): Promise<void> {
  for (const [campo, valor] of Object.entries(patch)) {
    if (CAMPOS_EDITAVEIS.includes(campo as ClienteCampoEditavel)) {
      await updateClienteField(clienteId, campo as ClienteCampoEditavel, valor ?? null);
    }
  }
}

export async function softDeleteCliente(clienteId: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE clientes SET deleted_at = ?1, atualizado_em = ?1, sync_status = 'pending_push' WHERE id = ?2`,
    [nowIso(), clienteId]
  );
}

export async function restoreCliente(clienteId: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE clientes SET deleted_at = NULL, atualizado_em = ?1, sync_status = 'pending_push' WHERE id = ?2`,
    [nowIso(), clienteId]
  );
}

export async function listDocumentosByCliente(clienteId: string): Promise<DocumentoGerado[]> {
  const db = await getDb();
  return await db.select<DocumentoGerado[]>(
    'SELECT * FROM documentos_gerados WHERE cliente_id = ?1 ORDER BY criado_em DESC',
    [clienteId]
  );
}

export async function createDocumento(input: {
  cliente_id: string;
  template_id: string;
  template_nome: string;
  variaveis_extras?: Record<string, string>;
  arquivo_path: string;
}): Promise<DocumentoGerado> {
  const db = await getDb();
  const id = uuidv4();
  await db.execute(
    `INSERT INTO documentos_gerados
      (id, cliente_id, template_id, template_nome, variaveis_extras, arquivo_path, status_assinatura)
     VALUES (?1,?2,?3,?4,?5,?6,?7)`,
    [
      id,
      input.cliente_id,
      input.template_id,
      input.template_nome,
      input.variaveis_extras ? JSON.stringify(input.variaveis_extras) : null,
      input.arquivo_path,
      'local',
    ]
  );
  const rows = await db.select<DocumentoGerado[]>(
    'SELECT * FROM documentos_gerados WHERE id = ?1',
    [id]
  );
  return rows[0];
}

export async function getSyncStateValue(key: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<{ value: string }[]>(
    'SELECT value FROM sync_state WHERE key = ?1',
    [key]
  );
  return rows[0]?.value ?? null;
}

export async function setSyncStateValue(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO sync_state (key, value) VALUES (?1, ?2)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}
