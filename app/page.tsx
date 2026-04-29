'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus, Search } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ClientesTable } from '@/components/ClientesTable';
import { Modal } from '@/components/ui/Modal';
import { ClienteForm } from '@/components/ClienteForm';
import { listClientes, createCliente, softDeleteCliente } from '@/lib/db';
import { loadConfig } from '@/lib/config';
import { appInit } from '@/lib/init';
import { syncNow, refreshPendentes } from '@/lib/sync';
import type { Cliente, Board } from '@/lib/types';

export default function HomePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busca, setBusca] = useState('');
  const [board, setBoard] = useState<Board | ''>('');
  const [showCreate, setShowCreate] = useState(false);

  const reload = useCallback(async () => {
    const list = await listClientes({ busca, board: board || null });
    setClientes(list);
  }, [busca, board]);

  useEffect(() => {
    (async () => {
      try {
        await appInit();
        const cfg = await loadConfig();
        if (!cfg.app.wizard_completo) {
          router.replace('/setup');
          return;
        }
        await reload();
      } catch (err) {
        console.error(err);
        toast.error('Falha ao inicializar o app: ' + (err instanceof Error ? err.message : String(err)));
      } finally {
        setReady(true);
      }
    })();
  }, [router, reload]);

  useEffect(() => {
    if (ready) reload();
  }, [busca, board, ready, reload]);

  async function handleCreate(values: any) {
    try {
      const c = await createCliente({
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
      toast.success('Cliente criado.');
      setShowCreate(false);
      await reload();
      refreshPendentes().catch(() => undefined);
      syncNow().catch(() => undefined);
      router.push(`/cliente?id=${c.id}`);
    } catch (err) {
      toast.error('Erro ao criar cliente.');
      throw err;
    }
  }

  async function handleDelete(c: Cliente) {
    if (!confirm(`Excluir ${c.nome}? (vai pra Lixeira)`)) return;
    await softDeleteCliente(c.id);
    toast.success('Cliente movido para a Lixeira.');
    await reload();
    refreshPendentes().catch(() => undefined);
    syncNow().catch(() => undefined);
  }

  if (!ready) {
    return <div className="p-6 text-sm text-slate-500 dark:text-slate-400">Carregando…</div>;
  }

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-4">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Clientes</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{clientes.length} cliente(s) na lista</p>
          </div>
          <button className="btn-primary" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" /> Novo cliente
          </button>
        </header>

        <div className="flex gap-3 items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
            <input
              className="field-input pl-9"
              placeholder="Buscar por nome, CPF, telefone ou email…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <select
            className="field-input w-44"
            value={board}
            onChange={(e) => setBoard(e.target.value as Board | '')}
          >
            <option value="">Todos os boards</option>
            <option value="funil">Funil de vendas</option>
            <option value="casos">Casos ativos</option>
          </select>
        </div>

        <ClientesTable clientes={clientes} onDelete={handleDelete} />
      </div>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Novo cliente" size="lg">
        <ClienteForm onSubmit={handleCreate} onCancel={() => setShowCreate(false)} submitLabel="Criar cliente" />
      </Modal>
    </AppShell>
  );
}
