'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { listConflitosRecentesByCliente, updateClienteField, type SyncLogEntry } from '@/lib/db';
import type { ClienteCampoEditavel } from '@/lib/types';
import { CAMPOS_EDITAVEIS } from '@/lib/types';

interface Props {
  clienteId: string;
  onAfterRevert?: () => void;
}

export function ConflictBanner({ clienteId, onAfterRevert }: Props) {
  const [conflitos, setConflitos] = useState<SyncLogEntry[]>([]);

  useEffect(() => {
    listConflitosRecentesByCliente(clienteId).then(setConflitos).catch(() => undefined);
  }, [clienteId]);

  async function handleReverter(e: SyncLogEntry) {
    if (!e.campo || !CAMPOS_EDITAVEIS.includes(e.campo as ClienteCampoEditavel)) return;
    await updateClienteField(clienteId, e.campo as ClienteCampoEditavel, e.valor_local);
    setConflitos((prev) => prev.filter((c) => c.id !== e.id));
    onAfterRevert?.();
  }

  function dispensar(id: number) {
    setConflitos((prev) => prev.filter((c) => c.id !== id));
  }

  if (conflitos.length === 0) return null;

  return (
    <div className="rounded-md bg-amber-50 border border-amber-200 p-3 space-y-2">
      <div className="flex items-center gap-2 text-amber-800 font-medium text-sm">
        <AlertTriangle className="h-4 w-4" />
        Edições recebidas de outro dispositivo
      </div>
      <ul className="space-y-2 text-sm">
        {conflitos.map((e) => (
          <li key={e.id} className="bg-white dark:bg-slate-900 rounded border border-amber-200 p-2 flex items-start gap-3">
            <div className="flex-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                <code>{e.campo}</code> alterado em{' '}
                {format(new Date(e.criado_em), 'dd/MM HH:mm')}
              </div>
              <div className="text-slate-700 dark:text-slate-300">
                <span className="line-through text-slate-400 dark:text-slate-500">{e.valor_local || '(vazio)'}</span>{' '}
                → <strong>{e.valor_remoto || '(vazio)'}</strong>
              </div>
            </div>
            <div className="flex gap-1">
              <button className="btn-secondary text-xs" onClick={() => handleReverter(e)}>
                Reverter
              </button>
              <button className="btn-ghost text-xs" onClick={() => dispensar(e.id)}>
                Manter
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
