'use client';

import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { toast } from 'sonner';
import { Download, Upload, Database } from 'lucide-react';
import { format } from 'date-fns';

export function BackupRestore() {
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  async function exportar() {
    const suggested = `jusfy-signer-backup-${format(new Date(), 'yyyy-MM-dd_HH-mm')}.db`;
    const dest = await save({
      defaultPath: suggested,
      filters: [{ name: 'SQLite', extensions: ['db'] }],
    });
    if (!dest) return;

    setBusy('export');
    try {
      const path = await invoke<string>('export_db', { dest });
      toast.success(`Backup salvo em ${path}`);
    } catch (err) {
      toast.error('Erro ao exportar: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(null);
    }
  }

  async function importar() {
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [{ name: 'SQLite', extensions: ['db'] }],
    });
    if (typeof selected !== 'string') return;

    const ok = window.confirm(
      'Restaurar o banco vai SUBSTITUIR todos os dados atuais (clientes, documentos, log de sync). ' +
        'Um backup automático do banco atual será criado ao lado. Deseja continuar?'
    );
    if (!ok) return;

    setBusy('import');
    try {
      await invoke<string>('import_db', { source: selected });
      toast.success('Banco restaurado. O app será recarregado.');
      // Recarrega a janela pra reabrir o DB do zero
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      toast.error('Erro ao importar: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Database className="h-4 w-4 mt-0.5 shrink-0" />
        <span>
          Exporte um backup do seu banco SQLite (clientes, documentos e histórico de sync). O backup pode ser usado
          pra restaurar em outra máquina ou em caso de problema.
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" onClick={exportar} disabled={busy !== null}>
          <Download className="h-4 w-4" /> {busy === 'export' ? 'Exportando…' : 'Exportar backup'}
        </button>
        <button className="btn-secondary" onClick={importar} disabled={busy !== null}>
          <Upload className="h-4 w-4" /> {busy === 'import' ? 'Importando…' : 'Restaurar backup'}
        </button>
      </div>
    </div>
  );
}
