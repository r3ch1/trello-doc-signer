'use client';

import { useEffect, useState } from 'react';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { toast } from 'sonner';
import { Download } from 'lucide-react';

type UiState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'available'; update: Update }
  | { kind: 'downloading'; progress: number }
  | { kind: 'ready' };

export function UpdateChecker() {
  const [state, setState] = useState<UiState>({ kind: 'idle' });

  useEffect(() => {
    // Checagem automática silenciosa ao subir o app (1x por sessão)
    let cancelled = false;
    (async () => {
      try {
        const u = await check();
        if (cancelled) return;
        if (u) setState({ kind: 'available', update: u });
      } catch {
        // ignora — sem internet, sem release, etc.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function manualCheck() {
    setState({ kind: 'checking' });
    try {
      const u = await check();
      if (!u) {
        toast.success('Você já está na versão mais recente.');
        setState({ kind: 'idle' });
      } else {
        setState({ kind: 'available', update: u });
      }
    } catch (err) {
      toast.error('Erro ao checar atualização: ' + String(err));
      setState({ kind: 'idle' });
    }
  }

  async function instalar(update: Update) {
    setState({ kind: 'downloading', progress: 0 });
    try {
      let downloaded = 0;
      let total = 0;
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          total = event.data.contentLength ?? 0;
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength;
          const pct = total > 0 ? Math.round((downloaded / total) * 100) : 0;
          setState({ kind: 'downloading', progress: pct });
        } else if (event.event === 'Finished') {
          setState({ kind: 'ready' });
        }
      });
      toast.success('Atualização instalada. Reiniciando…');
      setTimeout(() => relaunch().catch(() => undefined), 800);
    } catch (err) {
      toast.error('Falha ao instalar atualização: ' + String(err));
      setState({ kind: 'idle' });
    }
  }

  if (state.kind === 'idle') {
    return (
      <button onClick={manualCheck} className="btn-secondary">
        <Download className="h-4 w-4" /> Verificar atualizações
      </button>
    );
  }

  if (state.kind === 'checking') {
    return <div className="text-sm text-slate-500 dark:text-slate-400">Verificando…</div>;
  }

  if (state.kind === 'available') {
    return (
      <div className="space-y-2">
        <div className="text-sm">
          Nova versão disponível: <strong>{state.update.version}</strong>{' '}
          {state.update.date && <span className="text-xs text-slate-500">({state.update.date})</span>}
        </div>
        {state.update.body && (
          <pre className="text-xs bg-slate-100 dark:bg-slate-800 p-2 rounded max-h-32 overflow-auto whitespace-pre-wrap">
            {state.update.body}
          </pre>
        )}
        <div className="flex gap-2">
          <button className="btn-primary" onClick={() => instalar(state.update)}>
            <Download className="h-4 w-4" /> Baixar e instalar
          </button>
          <button className="btn-secondary" onClick={() => setState({ kind: 'idle' })}>
            Mais tarde
          </button>
        </div>
      </div>
    );
  }

  if (state.kind === 'downloading') {
    return (
      <div className="space-y-2">
        <div className="text-sm">Baixando atualização… {state.progress}%</div>
        <div className="h-2 w-full bg-slate-200 dark:bg-slate-800 rounded">
          <div
            className="h-2 bg-slate-900 dark:bg-slate-100 rounded transition-all"
            style={{ width: `${state.progress}%` }}
          />
        </div>
      </div>
    );
  }

  return <div className="text-sm">Reiniciando o app…</div>;
}
