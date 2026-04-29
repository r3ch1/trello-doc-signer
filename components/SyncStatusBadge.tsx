'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { getSyncState, subscribeSyncState, syncNow, type SyncState } from '@/lib/sync';

export function SyncStatusBadge() {
  const [state, setState] = useState<SyncState>(() => getSyncState());

  useEffect(() => subscribeSyncState(setState), []);

  async function handleClick() {
    if (state.kind === 'syncing') return;
    const result = await syncNow({ forçar: true });
    if (result) {
      toast.success(
        `Sync ok: ${result.pull.cardsExaminados} cards, ${result.push.pushed} push, ${result.transicoes.criados} transições.`
      );
    }
  }

  let icon: React.ReactNode;
  let label: string;
  let color = 'text-slate-700 dark:text-slate-300 bg-slate-100';

  switch (state.kind) {
    case 'syncing':
      icon = <Loader2 className="h-4 w-4 animate-spin" />;
      label = 'Sincronizando…';
      color = 'text-sky-700 bg-sky-100';
      break;
    case 'offline':
      icon = <WifiOff className="h-4 w-4" />;
      label = state.pendentes > 0 ? `Offline · ${state.pendentes} pendente(s)` : 'Offline';
      color = 'text-red-700 bg-red-100';
      break;
    case 'error':
      icon = <AlertCircle className="h-4 w-4" />;
      label = `Erro · ${state.pendentes} pendente(s)`;
      color = 'text-amber-700 bg-amber-100';
      break;
    case 'idle':
    default: {
      if (state.pendentes > 0) {
        icon = <RefreshCw className="h-4 w-4" />;
        label = `${state.pendentes} pendente(s)`;
        color = 'text-amber-700 bg-amber-100';
      } else if (state.lastSyncAt) {
        icon = <CheckCircle2 className="h-4 w-4" />;
        label = `Sincronizado às ${format(new Date(state.lastSyncAt), 'HH:mm')}`;
        color = 'text-emerald-700 bg-emerald-100';
      } else {
        icon = <RefreshCw className="h-4 w-4" />;
        label = 'Nunca sincronizado';
      }
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={state.kind === 'syncing'}
      title={state.kind === 'error' ? state.mensagem : 'Clique para sincronizar agora'}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${color} hover:opacity-80 transition-opacity`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
