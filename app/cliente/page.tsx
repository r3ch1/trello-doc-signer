'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowLeft, FileText, Trash2, RotateCcw } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ClienteForm, type ClienteFormValues } from '@/components/ClienteForm';
import { GerarDocumentoModal } from '@/components/GerarDocumentoModal';
import { DocumentosHistorico } from '@/components/DocumentosHistorico';
import { ConflictBanner } from '@/components/ConflictBanner';
import { syncNow, refreshPendentes } from '@/lib/sync';
import {
  getCliente,
  updateClienteFields,
  softDeleteCliente,
  restoreCliente,
  listDocumentosByCliente,
} from '@/lib/db';
import { appInit } from '@/lib/init';
import type { Cliente, DocumentoGerado } from '@/lib/types';

export default function ClienteDetailPageWrapper() {
  return (
    <Suspense fallback={<AppShell><div className="text-sm text-slate-500 dark:text-slate-400">Carregando…</div></AppShell>}>
      <ClienteDetailPage />
    </Suspense>
  );
}

function ClienteDetailPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = searchParams?.get('id') ?? '';

  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [docs, setDocs] = useState<DocumentoGerado[]>([]);
  const [tab, setTab] = useState<'dados' | 'documentos'>('dados');
  const [showGerar, setShowGerar] = useState(false);

  const reload = useCallback(async () => {
    if (!id) return;
    const c = await getCliente(id);
    setCliente(c);
    if (c) {
      const d = await listDocumentosByCliente(c.id);
      setDocs(d);
    }
  }, [id]);

  useEffect(() => {
    appInit().then(reload).catch((err) => toast.error(String(err)));
  }, [reload]);

  if (!cliente) {
    return <AppShell><div className="text-sm text-slate-500 dark:text-slate-400">Carregando…</div></AppShell>;
  }

  async function handleSave(values: ClienteFormValues) {
    if (!cliente) return;
    await updateClienteFields(cliente.id, {
      nome: values.nome,
      email: values.email || null,
      telefone: values.telefone || null,
      cpf_cnpj: values.cpf_cnpj || null,
      rg: values.rg || null,
      nacionalidade: values.nacionalidade || null,
      estado_civil: values.estado_civil || null,
      profissao: values.profissao || null,
      endereco_completo: values.endereco_completo || null,
      renda_mensal: values.renda_mensal || null,
      observacoes: values.observacoes || null,
    });
    toast.success('Cliente atualizado.');
    await reload();
    refreshPendentes().catch(() => undefined);
    syncNow().catch(() => undefined);
  }

  async function handleDelete() {
    if (!cliente) return;
    if (!confirm(`Excluir ${cliente.nome}? (vai pra Lixeira)`)) return;
    await softDeleteCliente(cliente.id);
    toast.success('Cliente excluído.');
    router.push('/');
  }

  async function handleRestore() {
    if (!cliente) return;
    await restoreCliente(cliente.id);
    toast.success('Cliente restaurado.');
    await reload();
  }

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-4">
        <header className="flex items-start justify-between gap-4">
          <div>
            <Link href="/" className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </Link>
            <h1 className="text-2xl font-bold mt-2">{cliente.nome}</h1>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span>{cliente.board_atual === 'casos' ? 'Caso ativo' : 'Funil'}</span>
              <span>·</span>
              <span>{cliente.status_atual ?? '—'}</span>
              {cliente.deleted_at && (
                <>
                  <span>·</span>
                  <span className="badge bg-red-100 text-red-700">Na Lixeira</span>
                </>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            {!cliente.deleted_at ? (
              <>
                <button className="btn-primary" onClick={() => setShowGerar(true)}>
                  <FileText className="h-4 w-4" /> Gerar documento
                </button>
                <button className="btn-secondary text-red-600" onClick={handleDelete}>
                  <Trash2 className="h-4 w-4" /> Excluir
                </button>
              </>
            ) : (
              <button className="btn-secondary" onClick={handleRestore}>
                <RotateCcw className="h-4 w-4" /> Restaurar
              </button>
            )}
          </div>
        </header>

        <div className="border-b border-slate-200 dark:border-slate-800">
          <nav className="flex gap-1">
            <TabButton active={tab === 'dados'} onClick={() => setTab('dados')}>Dados</TabButton>
            <TabButton active={tab === 'documentos'} onClick={() => setTab('documentos')}>
              Documentos ({docs.length})
            </TabButton>
          </nav>
        </div>

        {tab === 'dados' && (
          <div className="space-y-4">
            <ConflictBanner clienteId={cliente.id} onAfterRevert={reload} />
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4">
              <ClienteForm initial={cliente} onSubmit={handleSave} submitLabel="Salvar alterações" />
            </div>
          </div>
        )}

        {tab === 'documentos' && <DocumentosHistorico documentos={docs} />}
      </div>

      <GerarDocumentoModal
        cliente={cliente}
        open={showGerar}
        onClose={() => setShowGerar(false)}
        onGenerated={reload}
      />
    </AppShell>
  );
}

function TabButton({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
        active ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
      }`}
    >
      {children}
    </button>
  );
}
