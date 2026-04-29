'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { invoke } from '@tauri-apps/api/core';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/ui/Modal';
import { TemplateEditor } from '@/components/TemplateEditor';
import {
  readManifest,
  writeManifest,
  writeTemplate,
  deleteTemplate,
} from '@/lib/templates';
import { appInit } from '@/lib/init';
import type { Manifest, TemplateManifestEntry } from '@/lib/types';

export default function TemplatesPage() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [templatesDir, setTemplatesDir] = useState<string>('');
  const [editing, setEditing] = useState<TemplateManifestEntry | null>(null);
  const [creating, setCreating] = useState(false);

  const reload = useCallback(async () => {
    const m = await readManifest();
    setManifest(m);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await appInit();
        await reload();
        const dir = await invoke<string>('get_templates_dir');
        setTemplatesDir(dir);
      } catch (err) {
        toast.error('Falha ao ler templates: ' + String(err));
      }
    })();
  }, [reload]);

  async function handleSave(entry: TemplateManifestEntry, conteudo: string) {
    if (!manifest) return;
    await writeTemplate(entry.arquivo, conteudo);
    const others = manifest.documentos.filter((d) => d.id !== entry.id);
    const next: Manifest = { documentos: [...others, entry].sort((a, b) => a.nome.localeCompare(b.nome)) };
    await writeManifest(next);
    setManifest(next);
    setEditing(null);
    setCreating(false);
    toast.success(editing ? 'Template atualizado.' : 'Template criado.');
  }

  async function handleDelete(entry: TemplateManifestEntry) {
    if (!manifest) return;
    if (!confirm(`Excluir o template "${entry.nome}"? Essa ação não pode ser desfeita.`)) return;
    try {
      await deleteTemplate(entry.arquivo);
      const next: Manifest = { documentos: manifest.documentos.filter((d) => d.id !== entry.id) };
      await writeManifest(next);
      setManifest(next);
      toast.success('Template excluído.');
    } catch (err) {
      toast.error('Erro ao excluir: ' + String(err));
    }
  }

  const idsExistentes = manifest?.documentos.map((d) => d.id) ?? [];

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-4">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Templates</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Edite os modelos de documentos. Arquivos ficam em{' '}
              <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-xs">
                {templatesDir || '~/.config/jusfy-signer/templates'}
              </code>
              .
            </p>
          </div>
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> Novo template
          </button>
        </header>

        {!manifest ? (
          <div className="text-sm text-slate-500 dark:text-slate-400">Carregando…</div>
        ) : manifest.documentos.length === 0 ? (
          <div className="text-center text-sm text-slate-500 dark:text-slate-400 py-12 border border-dashed border-slate-300 dark:border-slate-700 rounded-md">
            Nenhum template cadastrado. Clique em &quot;Novo template&quot; pra começar.
          </div>
        ) : (
          <div className="space-y-3">
            {manifest.documentos.map((d) => (
              <div
                key={d.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 flex items-start justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold">{d.nome}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{d.arquivo}</p>
                  <div className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    <strong>Obrigatórios:</strong> {d.campos_obrigatorios.join(', ') || '—'}
                  </div>
                  {d.variaveis_extras.length > 0 && (
                    <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      <strong>Extras:</strong> {d.variaveis_extras.map((v) => v.label).join(', ')}
                    </div>
                  )}
                </div>
                <div className="flex gap-1 shrink-0">
                  <button className="btn-ghost text-xs" onClick={() => setEditing(d)}>
                    <Pencil className="h-3 w-3" /> Editar
                  </button>
                  <button
                    className="btn-ghost text-xs text-red-600 hover:bg-red-50"
                    onClick={() => handleDelete(d)}
                  >
                    <Trash2 className="h-3 w-3" /> Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-md p-4 text-sm">
          <strong>Sintaxe de variáveis:</strong>
          <ul className="list-disc list-inside mt-2 space-y-0.5">
            <li><code>{`{{cliente.nome}}`}</code>, <code>{`{{cliente.cpf_cnpj}}`}</code>, etc.</li>
            <li><code>{`{{advogada.nome}}`}</code>, <code>{`{{advogada.oab}}`}</code>, <code>{`{{advogada.uf}}`}</code></li>
            <li><code>{`{{extras.nome_da_variavel}}`}</code> — definidas como variáveis extras</li>
            <li><code>{`{{cidade}}`}</code>, <code>{`{{data_atual}}`}</code>, <code>{`{{data_extenso}}`}</code></li>
          </ul>
          <p className="mt-3"><strong>Formatação inline:</strong></p>
          <ul className="list-disc list-inside mt-1 space-y-0.5">
            <li><code>**texto**</code> → <strong>texto</strong> (negrito)</li>
            <li><code>*texto*</code> → <em>texto</em> (itálico)</li>
            <li><code>***texto***</code> → <strong><em>texto</em></strong></li>
            <li>Linhas inteiramente em MAIÚSCULAS viram título em negrito.</li>
            <li>Use <code>\*</code> ou <code>\_</code> pra escapar.</li>
          </ul>
        </div>
      </div>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Novo template"
        size="xl"
      >
        <TemplateEditor
          idsExistentes={idsExistentes}
          onSave={handleSave}
          onCancel={() => setCreating(false)}
        />
      </Modal>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `Editar: ${editing.nome}` : 'Editar template'}
        size="xl"
      >
        {editing && (
          <TemplateEditor
            initial={editing}
            idsExistentes={idsExistentes.filter((id) => id !== editing.id)}
            onSave={handleSave}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>
    </AppShell>
  );
}
