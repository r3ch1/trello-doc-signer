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

// =====================================================
// Helpers de sync
// =====================================================

export interface FieldTimestamp {
  field_name: string;
  updated_at_unix: number;
}

export async function getFieldTimestamps(clienteId: string): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.select<FieldTimestamp[]>(
    'SELECT field_name, updated_at_unix FROM clientes_field_timestamps WHERE cliente_id = ?1',
    [clienteId]
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.field_name] = r.updated_at_unix;
  return out;
}

export async function setFieldTimestamp(
  clienteId: string,
  field: string,
  tsUnix: number
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO clientes_field_timestamps (cliente_id, field_name, updated_at_unix)
     VALUES (?1,?2,?3)
     ON CONFLICT(cliente_id, field_name) DO UPDATE SET updated_at_unix = excluded.updated_at_unix`,
    [clienteId, field, tsUnix]
  );
}

export async function applyRemoteFieldUpdate(
  clienteId: string,
  field: ClienteCampoEditavel,
  valor: string | null,
  tsUnix: number
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE clientes SET ${field} = ?1, atualizado_em = ?2 WHERE id = ?3`,
    [valor, nowIso(), clienteId]
  );
  await setFieldTimestamp(clienteId, field, tsUnix);
}

export async function setSyncStatus(
  clienteId: string,
  status: 'synced' | 'pending_push' | 'pending_pull' | 'conflict'
): Promise<void> {
  const db = await getDb();
  await db.execute(
    'UPDATE clientes SET sync_status = ?1 WHERE id = ?2',
    [status, clienteId]
  );
}

export async function setTrelloCardIds(
  clienteId: string,
  patch: {
    trello_funil_card_id?: string | null;
    trello_caso_card_id?: string | null;
    status_atual?: string | null;
    board_atual?: 'funil' | 'casos' | null;
    trello_last_activity?: string | null;
  }
): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const params: unknown[] = [];
  let i = 1;
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) {
      sets.push(`${k} = ?${i}`);
      params.push(v);
      i++;
    }
  }
  if (sets.length === 0) return;
  sets.push(`atualizado_em = ?${i}`);
  params.push(nowIso());
  i++;
  params.push(clienteId);
  await db.execute(
    `UPDATE clientes SET ${sets.join(', ')} WHERE id = ?${i}`,
    params
  );
}

export async function listPendingPush(): Promise<Cliente[]> {
  const db = await getDb();
  return await db.select<Cliente[]>(
    `SELECT * FROM clientes WHERE sync_status = 'pending_push' ORDER BY atualizado_em ASC`
  );
}

export async function listClientesParaTransicao(): Promise<Cliente[]> {
  const db = await getDb();
  return await db.select<Cliente[]>(
    `SELECT * FROM clientes
     WHERE board_atual = 'funil'
       AND status_atual = 'Cliente Convertido'
       AND trello_caso_card_id IS NULL
       AND deleted_at IS NULL`
  );
}

export interface SyncLogEntry {
  id: number;
  acao: string;
  cliente_id: string | null;
  campo: string | null;
  valor_local: string | null;
  valor_remoto: string | null;
  vencedor: string | null;
  detalhes: string | null;
  criado_em: string;
}

export async function appendSyncLog(entry: {
  acao: string;
  cliente_id?: string | null;
  campo?: string | null;
  valor_local?: string | null;
  valor_remoto?: string | null;
  vencedor?: string | null;
  detalhes?: unknown;
}): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO sync_log (acao, cliente_id, campo, valor_local, valor_remoto, vencedor, detalhes)
     VALUES (?1,?2,?3,?4,?5,?6,?7)`,
    [
      entry.acao,
      entry.cliente_id ?? null,
      entry.campo ?? null,
      entry.valor_local ?? null,
      entry.valor_remoto ?? null,
      entry.vencedor ?? null,
      entry.detalhes ? JSON.stringify(entry.detalhes) : null,
    ]
  );
}

export async function listSyncLog(limit = 200): Promise<SyncLogEntry[]> {
  const db = await getDb();
  return await db.select<SyncLogEntry[]>(
    'SELECT * FROM sync_log ORDER BY id DESC LIMIT ?1',
    [limit]
  );
}

export async function listConflitosRecentesByCliente(
  clienteId: string,
  ultimosDias = 7
): Promise<SyncLogEntry[]> {
  const db = await getDb();
  return await db.select<SyncLogEntry[]>(
    `SELECT * FROM sync_log
     WHERE cliente_id = ?1
       AND vencedor IS NOT NULL
       AND campo IS NOT NULL
       AND criado_em >= datetime('now', ?2)
     ORDER BY id DESC`,
    [clienteId, `-${ultimosDias} days`]
  );
}

export async function clienteByCardId(cardId: string): Promise<Cliente | null> {
  const db = await getDb();
  const rows = await db.select<Cliente[]>(
    'SELECT * FROM clientes WHERE trello_funil_card_id = ?1 OR trello_caso_card_id = ?1 LIMIT 1',
    [cardId]
  );
  return rows[0] ?? null;
}

export async function upsertClienteFromRemote(input: {
  id: string;
  nome: string;
  status_atual: string | null;
  board_atual: 'funil' | 'casos';
  trello_funil_card_id?: string | null;
  trello_caso_card_id?: string | null;
  fields: Partial<Record<ClienteCampoEditavel, { valor: string; ts: number }>>;
  closed: boolean;
  trello_last_activity: string;
}): Promise<void> {
  const db = await getDb();
  const existing = await getCliente(input.id);
  if (!existing) {
    await db.execute(
      `INSERT INTO clientes
        (id, nome, status_atual, board_atual,
         trello_funil_card_id, trello_caso_card_id,
         sync_status, deleted_at, trello_last_activity, criado_em, atualizado_em)
       VALUES (?1,?2,?3,?4,?5,?6,'synced',?7,?8,?9,?9)`,
      [
        input.id,
        input.nome,
        input.status_atual,
        input.board_atual,
        input.trello_funil_card_id ?? null,
        input.trello_caso_card_id ?? null,
        input.closed ? nowIso() : null,
        input.trello_last_activity,
        nowIso(),
      ]
    );
    for (const [campo, data] of Object.entries(input.fields)) {
      if (!data) continue;
      await db.execute(
        `UPDATE clientes SET ${campo} = ?1 WHERE id = ?2`,
        [data.valor, input.id]
      );
      await setFieldTimestamp(input.id, campo, data.ts);
    }
    // nome também tem timestamp implícito pra LWW de título
    await setFieldTimestamp(input.id, 'nome', Math.floor(new Date(input.trello_last_activity).getTime() / 1000));
    return;
  }
  // Cliente já existe — só atualiza meta-dados; campos já vêm via reconcile chamador
  await setTrelloCardIds(existing.id, {
    trello_funil_card_id: input.trello_funil_card_id ?? existing.trello_funil_card_id ?? null,
    trello_caso_card_id: input.trello_caso_card_id ?? existing.trello_caso_card_id ?? null,
    status_atual: input.status_atual,
    board_atual: input.board_atual,
    trello_last_activity: input.trello_last_activity,
  });
}
