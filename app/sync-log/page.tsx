'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { AppShell } from '@/components/AppShell';
import { listSyncLog, type SyncLogEntry } from '@/lib/db';
import { syncNow } from '@/lib/sync';
import { appInit } from '@/lib/init';
import { toast } from 'sonner';

const ACAO_CORES: Record<string, string> = {
  pull: 'bg-sky-100 text-sky-700',
  push: 'bg-emerald-100 text-emerald-700',
  conflict_resolved: 'bg-amber-100 text-amber-700',
  transition: 'bg-purple-100 text-purple-700',
  error: 'bg-red-100 text-red-700',
};

export default function SyncLogPage() {
  const [log, setLog] = useState<SyncLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  async function reload() {
    const rows = await listSyncLog(300);
    setLog(rows);
  }

  useEffect(() => {
    (async () => {
      try {
        await appInit();
        await reload();
      } catch (err) {
        toast.error(String(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSync() {
    const r = await syncNow({ forçar: true });
    if (r) {
      toast.success(`Pull ${r.pull.cardsExaminados} · Push ${r.push.pushed} · Trans ${r.transicoes.criados}`);
      await reload();
    } else {
      toast.message('Sincronização não foi executada (offline, throttle ou Trello não configurado).');
    }
  }

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-4">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Histórico de sincronização</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Últimas {log.length} entradas</p>
          </div>
          <button className="btn-primary" onClick={handleSync}>Sincronizar agora</button>
        </header>

        {loading ? (
          <div className="text-sm text-slate-500 dark:text-slate-400">Carregando…</div>
        ) : log.length === 0 ? (
          <div className="text-center text-sm text-slate-500 dark:text-slate-400 py-12 border border-dashed border-slate-300 dark:border-slate-700 rounded-md">
            Nenhuma operação de sincronização registrada ainda.
          </div>
        ) : (
          <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-md border border-slate-200 dark:border-slate-800">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Ação</th>
                  <th>Cliente</th>
                  <th>Campo</th>
                  <th>Valor local</th>
                  <th>Valor remoto</th>
                  <th>Vencedor</th>
                  <th>Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {log.map((e) => (
                  <tr key={e.id}>
                    <td className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {format(new Date(e.criado_em), 'dd/MM HH:mm:ss')}
                    </td>
                    <td>
                      <span className={`badge ${ACAO_CORES[e.acao] ?? 'bg-slate-100 text-slate-700 dark:text-slate-300'}`}>{e.acao}</span>
                    </td>
                    <td className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[120px]" title={e.cliente_id ?? ''}>
                      {e.cliente_id ? e.cliente_id.slice(0, 8) : '—'}
                    </td>
                    <td className="text-xs">{e.campo ?? '—'}</td>
                    <td className="text-xs text-slate-600 dark:text-slate-400 truncate max-w-[140px]">{e.valor_local ?? '—'}</td>
                    <td className="text-xs text-slate-600 dark:text-slate-400 truncate max-w-[140px]">{e.valor_remoto ?? '—'}</td>
                    <td className="text-xs">{e.vencedor ?? '—'}</td>
                    <td className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]" title={e.detalhes ?? ''}>
                      {e.detalhes ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
