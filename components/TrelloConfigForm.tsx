'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ExternalLink, CheckCircle2, AlertCircle } from 'lucide-react';
import { getMyBoards, getBoardLists, pingCreds, type TrelloBoard, type TrelloList } from '@/lib/trello';
import type { AppConfig } from '@/lib/types';

const FUNIL_LIST_KEYS: { key: keyof AppConfig['trello']['boards']['funil']['lists']; label: string; aliases: string[] }[] = [
  { key: 'novos_leads', label: 'Novos Leads', aliases: ['novos leads', 'novos leads (entrada)', 'leads', 'entrada'] },
  { key: 'primeiro_contato', label: 'Primeiro Contato', aliases: ['primeiro contato'] },
  { key: 'analise_documentos', label: 'Análise de Documentos', aliases: ['análise de documentos', 'analise de documentos'] },
  { key: 'proposta_enviada', label: 'Proposta Enviada', aliases: ['proposta enviada'] },
  { key: 'cliente_convertido', label: 'Cliente Convertido', aliases: ['cliente convertido'] },
  { key: 'lead_perdido', label: 'Lead Perdido', aliases: ['lead perdido'] },
];

const CASOS_LIST_KEYS: { key: keyof AppConfig['trello']['boards']['casos']['lists']; label: string; aliases: string[] }[] = [
  { key: 'coleta_documentos', label: 'Coleta de Documentos', aliases: ['coleta de documentos'] },
  { key: 'analise_estrategica', label: 'Análise Estratégica', aliases: ['análise estratégica', 'analise estrategica'] },
  { key: 'elaborar_notificacao', label: 'Elaborar Notificação', aliases: ['elaborar notificação', 'elaborar notificacao'] },
  { key: 'notificacao_enviada', label: 'Notificação Enviada', aliases: ['notificação enviada', 'notificacao enviada'] },
  { key: 'em_negociacao', label: 'Em Negociação', aliases: ['em negociação', 'em negociacao'] },
  { key: 'acordo_homologado', label: 'Acordo Homologado', aliases: ['acordo homologado'] },
  { key: 'acordo_frustrado', label: 'Acordo Frustrado', aliases: ['acordo frustrado'] },
  { key: 'peticao_inicial', label: 'Petição Inicial', aliases: ['petição inicial', 'peticao inicial'] },
  { key: 'processo_distribuido', label: 'Processo Distribuído', aliases: ['processo distribuído', 'processo distribuido'] },
  { key: 'aguardando_citacao', label: 'Aguardando Citação', aliases: ['aguardando citação', 'aguardando citacao'] },
  { key: 'contestacao_recebida', label: 'Contestação Recebida', aliases: ['contestação recebida', 'contestacao recebida'] },
  { key: 'instrucao_probatoria', label: 'Instrução Probatória', aliases: ['instrução probatória', 'instrucao probatoria'] },
  { key: 'sentenca', label: 'Sentença', aliases: ['sentença', 'sentenca'] },
  { key: 'fase_recursal', label: 'Fase Recursal', aliases: ['fase recursal'] },
  { key: 'liquidacao_execucao', label: 'Liquidação/Execução', aliases: ['liquidação/execução', 'liquidacao/execucao', 'liquidação', 'execução'] },
  { key: 'arquivado_baixado', label: 'Arquivado/Baixado', aliases: ['arquivado/baixado', 'arquivado', 'baixado'] },
  { key: 'analise_resultado', label: 'Análise de Resultado', aliases: ['análise de resultado', 'analise de resultado'] },
];

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function autoMapearListas<T extends { key: string; aliases: string[] }>(
  defs: T[],
  lists: TrelloList[]
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const def of defs) {
    const found = lists.find((l) => {
      const ln = normalize(l.name);
      if (def.aliases.some((a) => normalize(a) === ln || ln.includes(normalize(a)))) return true;
      return false;
    });
    if (found) out[def.key] = found.id;
  }
  return out;
}

interface Props {
  config: AppConfig;
  onChange: (cfg: AppConfig) => void;
}

export function TrelloConfigForm({ config, onChange }: Props) {
  const [testing, setTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; message?: string } | null>(null);
  const [boards, setBoards] = useState<TrelloBoard[]>([]);
  const [funilLists, setFunilLists] = useState<TrelloList[]>([]);
  const [casosLists, setCasosLists] = useState<TrelloList[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(false);

  const creds = { apiKey: config.trello.apiKey, token: config.trello.token };

  function updateTrello(patch: Partial<AppConfig['trello']>) {
    onChange({ ...config, trello: { ...config.trello, ...patch } });
  }

  function updateBoard(key: 'funil' | 'casos', patch: Partial<AppConfig['trello']['boards']['funil']>) {
    onChange({
      ...config,
      trello: {
        ...config.trello,
        boards: {
          ...config.trello.boards,
          [key]: { ...config.trello.boards[key], ...patch },
        },
      },
    });
  }

  async function testar() {
    setTesting(true);
    const r = await pingCreds(creds);
    setTestStatus(r);
    setTesting(false);
    if (r.ok) toast.success('Credenciais Trello válidas.');
    else toast.error('Falha: ' + r.message);
  }

  async function carregarBoards() {
    if (!creds.apiKey || !creds.token) {
      toast.error('Preencha API key e token primeiro.');
      return;
    }
    setLoadingBoards(true);
    try {
      const list = await getMyBoards(creds);
      setBoards(list);
      // Se já tem IDs configurados, carrega listas
      if (config.trello.boards.funil.id) {
        const fl = await getBoardLists(creds, config.trello.boards.funil.id);
        setFunilLists(fl);
      }
      if (config.trello.boards.casos.id) {
        const cl = await getBoardLists(creds, config.trello.boards.casos.id);
        setCasosLists(cl);
      }
    } catch (err) {
      toast.error('Erro ao listar boards: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setLoadingBoards(false);
    }
  }

  async function selecionarBoard(key: 'funil' | 'casos', boardId: string) {
    updateBoard(key, { id: boardId, lists: { ...config.trello.boards[key].lists } });
    if (!boardId) return;
    try {
      const lists = await getBoardLists(creds, boardId);
      if (key === 'funil') setFunilLists(lists);
      else setCasosLists(lists);
      // Auto-mapeia
      const defs = key === 'funil' ? FUNIL_LIST_KEYS : CASOS_LIST_KEYS;
      const auto = autoMapearListas(defs, lists);
      onChange({
        ...config,
        trello: {
          ...config.trello,
          boards: {
            ...config.trello.boards,
            [key]: {
              id: boardId,
              lists: { ...config.trello.boards[key].lists, ...auto } as any,
            },
          },
        },
      });
    } catch (err) {
      toast.error('Erro ao carregar listas: ' + (err instanceof Error ? err.message : String(err)));
    }
  }

  function setListaMap(key: 'funil' | 'casos', slot: string, listId: string) {
    onChange({
      ...config,
      trello: {
        ...config.trello,
        boards: {
          ...config.trello.boards,
          [key]: {
            ...config.trello.boards[key],
            lists: { ...config.trello.boards[key].lists, [slot]: listId } as any,
          },
        },
      },
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2">
        <ExternalLink className="h-4 w-4 mt-0.5 shrink-0" />
        <div>
          Gere a API key em <code>https://trello.com/power-ups/admin</code> e o token em{' '}
          <code>https://trello.com/1/authorize?expiration=never&name=JusfySigner&scope=read,write&response_type=token&key=SUA_API_KEY</code>.
          Cole abaixo.
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="field-label">API Key</label>
          <input
            className="field-input"
            value={config.trello.apiKey}
            onChange={(e) => updateTrello({ apiKey: e.target.value })}
            placeholder="32 caracteres hexadecimais"
          />
        </div>
        <div>
          <label className="field-label">Token</label>
          <input
            className="field-input"
            value={config.trello.token}
            onChange={(e) => updateTrello({ token: e.target.value })}
            placeholder="64+ caracteres"
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" className="btn-secondary" onClick={testar} disabled={testing}>
          {testing ? 'Testando…' : 'Testar credenciais'}
        </button>
        <button type="button" className="btn-secondary" onClick={carregarBoards} disabled={loadingBoards}>
          {loadingBoards ? 'Carregando…' : 'Listar meus boards'}
        </button>
        {testStatus && (
          <span className={`text-xs flex items-center gap-1 ${testStatus.ok ? 'text-emerald-700' : 'text-red-700'}`}>
            {testStatus.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {testStatus.ok ? 'Conectado' : testStatus.message}
          </span>
        )}
      </div>

      {boards.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <BoardSelector
              titulo="Board do funil de vendas"
              valor={config.trello.boards.funil.id}
              boards={boards}
              onChange={(id) => selecionarBoard('funil', id)}
            />
            <BoardSelector
              titulo="Board de gestão de casos"
              valor={config.trello.boards.casos.id}
              boards={boards}
              onChange={(id) => selecionarBoard('casos', id)}
            />
          </div>

          {funilLists.length > 0 && (
            <ListaMapeamento
              titulo="Listas do funil"
              defs={FUNIL_LIST_KEYS}
              lists={funilLists}
              valores={config.trello.boards.funil.lists as Record<string, string>}
              onChange={(slot, id) => setListaMap('funil', slot, id)}
            />
          )}

          {casosLists.length > 0 && (
            <ListaMapeamento
              titulo="Listas de casos"
              defs={CASOS_LIST_KEYS}
              lists={casosLists}
              valores={config.trello.boards.casos.lists as Record<string, string>}
              onChange={(slot, id) => setListaMap('casos', slot, id)}
            />
          )}
        </>
      )}
    </div>
  );
}

function BoardSelector({
  titulo, valor, boards, onChange,
}: {
  titulo: string; valor: string; boards: TrelloBoard[]; onChange: (id: string) => void;
}) {
  return (
    <div>
      <label className="field-label">{titulo}</label>
      <select className="field-input" value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="">— escolha —</option>
        {boards.map((b) => (
          <option key={b.id} value={b.id}>{b.name}</option>
        ))}
      </select>
    </div>
  );
}

function ListaMapeamento({
  titulo, defs, lists, valores, onChange,
}: {
  titulo: string;
  defs: { key: string; label: string }[];
  lists: TrelloList[];
  valores: Record<string, string>;
  onChange: (slot: string, id: string) => void;
}) {
  return (
    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
      <h3 className="text-sm font-semibold">{titulo}</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
        {defs.map((def) => (
          <div key={def.key} className="flex items-center gap-2">
            <span className="text-xs w-44 text-slate-600 dark:text-slate-400">{def.label}</span>
            <select
              className="field-input flex-1"
              value={valores[def.key] || ''}
              onChange={(e) => onChange(def.key, e.target.value)}
            >
              <option value="">— escolha —</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}
