import {
  appendSyncLog,
  applyRemoteFieldUpdate,
  getCliente,
  getFieldTimestamps,
  setSyncStatus,
  setTrelloCardIds,
  upsertClienteFromRemote,
} from '../db';
import type { AppConfig } from '../types';
import { getBoardCards, getBoardLists, type TrelloCreds, type TrelloCard, type TrelloList } from '../trello';
import { parseDescription } from './description-parser';

export interface PullResult {
  cardsExaminados: number;
  clientesCriados: number;
  camposAtualizados: number;
}

export async function pullChanges(config: AppConfig): Promise<PullResult> {
  const creds: TrelloCreds = { apiKey: config.trello.apiKey, token: config.trello.token };
  const result: PullResult = { cardsExaminados: 0, clientesCriados: 0, camposAtualizados: 0 };

  const boards: { key: 'funil' | 'casos'; id: string }[] = [
    { key: 'funil', id: config.trello.boards.funil.id },
    { key: 'casos', id: config.trello.boards.casos.id },
  ];

  for (const b of boards) {
    if (!b.id) continue;
    const lists = await getBoardLists(creds, b.id);
    const listById = new Map<string, TrelloList>();
    for (const l of lists) listById.set(l.id, l);

    const cards = await getBoardCards(creds, b.id, { incluirArquivados: true });
    for (const card of cards) {
      result.cardsExaminados++;
      await reconcileCard(card, b.key, listById, result);
    }
  }

  return result;
}

async function reconcileCard(
  card: TrelloCard,
  boardKey: 'funil' | 'casos',
  listById: Map<string, TrelloList>,
  result: PullResult
): Promise<void> {
  const parsed = parseDescription(card.desc ?? '');
  if (!parsed) {
    // Card sem nosso marcador — ignora silenciosamente (importação assistida fica pra UI)
    return;
  }

  const listName = listById.get(card.idList)?.name ?? null;
  const existing = await getCliente(parsed.id);

  if (!existing) {
    const fields: Record<string, { valor: string; ts: number }> = {};
    for (const f of parsed.fields) {
      fields[f.campo] = { valor: f.valor, ts: f.timestamp };
    }
    await upsertClienteFromRemote({
      id: parsed.id,
      nome: card.name,
      status_atual: listName,
      board_atual: boardKey,
      trello_funil_card_id: boardKey === 'funil' ? card.id : null,
      trello_caso_card_id: boardKey === 'casos' ? card.id : null,
      fields: fields as any,
      closed: card.closed,
      trello_last_activity: card.dateLastActivity,
    });
    result.clientesCriados++;
    await appendSyncLog({
      acao: 'pull',
      cliente_id: parsed.id,
      detalhes: { motivo: 'create_from_card', cardId: card.id, board: boardKey },
    });
    return;
  }

  // Cliente existe — LWW por campo
  const localTs = await getFieldTimestamps(existing.id);

  for (const remote of parsed.fields) {
    const local = localTs[remote.campo] ?? 0;
    const localVal = (existing as any)[remote.campo] as string | null;

    if (remote.timestamp > local) {
      await applyRemoteFieldUpdate(existing.id, remote.campo, remote.valor || null, remote.timestamp);
      result.camposAtualizados++;
      const teveConflito = localVal !== null && localVal !== '' && localVal !== remote.valor;
      await appendSyncLog({
        acao: teveConflito ? 'conflict_resolved' : 'pull',
        cliente_id: existing.id,
        campo: remote.campo,
        valor_local: localVal,
        valor_remoto: remote.valor,
        vencedor: 'remoto',
      });
    }
  }

  // Nome (título do card) — LWW comparando com timestamp do nome local, ou com dateLastActivity como fallback
  const nomeTsLocal = localTs['nome'] ?? 0;
  const remoteActivityUnix = Math.floor(new Date(card.dateLastActivity).getTime() / 1000);
  if (card.name !== existing.nome && remoteActivityUnix > nomeTsLocal) {
    const { getDb } = await import('../db');
    const db = await getDb();
    await db.execute('UPDATE clientes SET nome = ?1 WHERE id = ?2', [card.name, existing.id]);
    await appendSyncLog({
      acao: 'pull',
      cliente_id: existing.id,
      campo: 'nome',
      valor_local: existing.nome,
      valor_remoto: card.name,
      vencedor: 'remoto',
    });
  }

  // Atualiza meta (lista, board, last_activity, vínculo do card)
  const cardIdField = boardKey === 'funil' ? 'trello_funil_card_id' : 'trello_caso_card_id';
  await setTrelloCardIds(existing.id, {
    [cardIdField]: card.id,
    status_atual: listName,
    board_atual: boardKey,
    trello_last_activity: card.dateLastActivity,
  } as any);

  // Soft delete vindo do Trello
  if (card.closed && !existing.deleted_at) {
    const { getDb } = await import('../db');
    const db = await getDb();
    await db.execute(
      `UPDATE clientes SET deleted_at = ?1 WHERE id = ?2`,
      [new Date().toISOString(), existing.id]
    );
    await appendSyncLog({ acao: 'pull', cliente_id: existing.id, detalhes: { motivo: 'closed_remoto' } });
  } else if (!card.closed && existing.deleted_at) {
    const { getDb } = await import('../db');
    const db = await getDb();
    await db.execute(`UPDATE clientes SET deleted_at = NULL WHERE id = ?1`, [existing.id]);
    await appendSyncLog({ acao: 'pull', cliente_id: existing.id, detalhes: { motivo: 'restore_remoto' } });
  }

  // Se nada está pendente, marca synced
  if (existing.sync_status !== 'pending_push') {
    await setSyncStatus(existing.id, 'synced');
  }
}
