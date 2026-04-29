'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { invoke } from '@tauri-apps/api/core';
import { AppShell } from '@/components/AppShell';
import { readManifest } from '@/lib/templates';
import { appInit } from '@/lib/init';
import type { Manifest } from '@/lib/types';

export default function TemplatesPage() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [templatesDir, setTemplatesDir] = useState<string>('');

  useEffect(() => {
    (async () => {
      try {
        await appInit();
        const m = await readManifest();
        setManifest(m);
        const dir = await invoke<string>('get_templates_dir');
        setTemplatesDir(dir);
      } catch (err) {
        toast.error('Falha ao ler templates: ' + String(err));
      }
    })();
  }, []);

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-4">
        <header>
          <h1 className="text-2xl font-bold">Templates</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Os templates são arquivos <code>.txt</code> em{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">{templatesDir || '~/.config/jusfy-signer/templates'}</code>.
            Edite-os direto no editor de texto e relance o app.
          </p>
        </header>

        {!manifest ? (
          <div className="text-sm text-slate-500 dark:text-slate-400">Carregando…</div>
        ) : (
          <div className="space-y-3">
            {manifest.documentos.map((d) => (
              <div key={d.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">{d.nome}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{d.arquivo}</p>
                  </div>
                </div>
                <div className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  <strong>Campos obrigatórios:</strong> {d.campos_obrigatorios.join(', ') || '—'}
                </div>
                {d.variaveis_extras.length > 0 && (
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    <strong>Variáveis extras:</strong>{' '}
                    {d.variaveis_extras.map((v) => v.label).join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="bg-amber-50 border border-amber-200 rounded-md p-4 text-sm">
          <strong>Sintaxe de variáveis:</strong>
          <ul className="list-disc list-inside mt-2 space-y-0.5">
            <li><code>{`{{cliente.nome}}`}</code>, <code>{`{{cliente.cpf_cnpj}}`}</code>, etc.</li>
            <li><code>{`{{advogada.nome}}`}</code>, <code>{`{{advogada.oab}}`}</code>, <code>{`{{advogada.uf}}`}</code></li>
            <li><code>{`{{extras.nome_da_variavel}}`}</code> — definidas no manifest.json</li>
            <li><code>{`{{cidade}}`}</code>, <code>{`{{data_atual}}`}</code>, <code>{`{{data_extenso}}`}</code></li>
          </ul>
        </div>
      </div>
    </AppShell>
  );
}
