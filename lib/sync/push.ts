import {
  appendSyncLog,
  getFieldTimestamps,
  listPendingPush,
  setSyncStatus,
  setTrelloCardIds,
} from '../db';
import type { AppConfig, Cliente } from '../types';
import { createCard, getCard, updateCard, type TrelloCreds } from '../trello';
import { mergeDescription, renderManagedBlock } from './description-parser';

export interface PushResult {
  pushed: number;
  created: number;
  errors: { clienteId: string; mensagem: string }[];
}

export async function pushChanges(config: AppConfig): Promise<PushResult> {
  const creds: TrelloCreds = { apiKey: config.trello.apiKey, token: config.trello.token };
  const result: PushResult = { pushed: 0, created: 0, errors: [] };
  const pendentes = await listPendingPush();

  for (const cliente of pendentes) {
    try {
      const cardId = cliente.trello_caso_card_id ?? cliente.trello_funil_card_id;
      if (!cardId) {
        await criarCardParaCliente(cliente, config, creds);
        result.created++;
      } else {
        await atualizarCard(cliente, cardId, creds);
      }
      await setSyncStatus(cliente.id, 'synced');
      result.pushed++;
      await appendSyncLog({ acao: 'push', cliente_id: cliente.id });
    } catch (err) {
      const mensagem = err instanceof Error ? err.message : String(err);
      result.errors.push({ clienteId: cliente.id, mensagem });
      await appendSyncLog({
        acao: 'error',
        cliente_id: cliente.id,
        detalhes: { etapa: 'push', mensagem },
      });
    }
  }

  return result;
}

async function criarCardParaCliente(cliente: Cliente, config: AppConfig, creds: TrelloCreds): Promise<void> {
  // Define onde criar: se é funil/casos
  const board = (cliente.board_atual ?? 'funil') as 'funil' | 'casos';
  const lists = config.trello.boards[board].lists;

  // Lista alvo: status_atual mapeado pra slug, ou novos_leads/coleta_documentos default
  const fallback = board === 'funil' ? lists.novos_leads : lists.coleta_documentos;
  const idList = resolverListaIdPorStatus(board, cliente.status_atual, config) ?? fallback;
  if (!idList) {
    throw new Error(`mapeamento de listas do board "${board}" incompleto — configure em Settings > Trello`);
  }

  const fts = await getFieldTimestamps(cliente.id);
  const block = renderManagedBlock({ cliente, fieldTimestamps: fts });
  const desc = mergeDescription(null, block);

  const card = await createCard(creds, { idList, name: cliente.nome, desc });
  await setTrelloCardIds(cliente.id, {
    [board === 'funil' ? 'trello_funil_card_id' : 'trello_caso_card_id']: card.id,
    board_atual: board,
    trello_last_activity: card.dateLastActivity,
  } as any);

  // Soft delete: se já estava deletado, fecha o card
  if (cliente.deleted_at) {
    await updateCard(creds, card.id, { closed: true });
  }
}

async function atualizarCard(cliente: Cliente, cardId: string, creds: TrelloCreds): Promise<void> {
  const fts = await getFieldTimestamps(cliente.id);
  const block = renderManagedBlock({ cliente, fieldTimestamps: fts });

  let currentDesc: string | null = null;
  try {
    const current = await getCard(creds, cardId);
    currentDesc = current.desc ?? '';
  } catch {
    currentDesc = null;
  }

  const desc = mergeDescription(currentDesc, block);
  await updateCard(creds, cardId, {
    name: cliente.nome,
    desc,
    closed: cliente.deleted_at ? true : false,
  });
}

export function resolverListaIdPorStatus(
  board: 'funil' | 'casos',
  statusAtual: string | null,
  config: AppConfig
): string | undefined {
  if (!statusAtual) return undefined;
  const slug = slugify(statusAtual);
  const lists = config.trello.boards[board].lists as Record<string, string>;
  return lists[slug] || undefined;
}

function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}
