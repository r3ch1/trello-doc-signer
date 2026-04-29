import {
  appendSyncLog,
  getFieldTimestamps,
  listClientesParaTransicao,
  setTrelloCardIds,
} from '../db';
import type { AppConfig } from '../types';
import { createCard, type TrelloCreds } from '../trello';
import { mergeDescription, renderManagedBlock } from './description-parser';

export async function processarTransicoes(config: AppConfig): Promise<{ criados: number }> {
  const creds: TrelloCreds = { apiKey: config.trello.apiKey, token: config.trello.token };
  const novos = await listClientesParaTransicao();
  let criados = 0;

  const idColeta = config.trello.boards.casos.lists.coleta_documentos;
  if (!idColeta) return { criados: 0 };

  for (const cliente of novos) {
    try {
      const fts = await getFieldTimestamps(cliente.id);
      const block = renderManagedBlock({ cliente, fieldTimestamps: fts });
      const desc = mergeDescription(null, block);

      const card = await createCard(creds, {
        idList: idColeta,
        name: cliente.nome,
        desc,
      });

      await setTrelloCardIds(cliente.id, {
        trello_caso_card_id: card.id,
        board_atual: 'casos',
        status_atual: 'Coleta de Documentos',
        trello_last_activity: card.dateLastActivity,
      });

      await appendSyncLog({
        acao: 'transition',
        cliente_id: cliente.id,
        detalhes: { para: 'casos', cardId: card.id },
      });
      criados++;
    } catch (err) {
      await appendSyncLog({
        acao: 'error',
        cliente_id: cliente.id,
        detalhes: { etapa: 'transition', mensagem: err instanceof Error ? err.message : String(err) },
      });
    }
  }

  return { criados };
}
