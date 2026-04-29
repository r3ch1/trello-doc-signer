'use client';

import Link from 'next/link';
import type { Cliente } from '@/lib/types';

interface Props {
  clientes: Cliente[];
  onDelete?: (c: Cliente) => void;
}

function statusBadge(c: Cliente) {
  if (c.deleted_at) {
    return <span className="badge bg-red-100 text-red-700">Excluído</span>;
  }
  const board = c.board_atual === 'casos' ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700';
  return (
    <span className={`badge ${board}`}>
      {c.status_atual ?? '—'}
    </span>
  );
}

export function ClientesTable({ clientes, onDelete }: Props) {
  if (clientes.length === 0) {
    return (
      <div className="text-center text-sm text-slate-500 dark:text-slate-400 py-12 border border-dashed border-slate-300 dark:border-slate-700 rounded-md">
        Nenhum cliente encontrado.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-md border border-slate-200 dark:border-slate-800">
      <table className="table-base">
        <thead>
          <tr>
            <th>Nome</th>
            <th>Status</th>
            <th>Telefone</th>
            <th>Email</th>
            <th className="text-right">Ações</th>
          </tr>
        </thead>
        <tbody>
          {clientes.map((c) => (
            <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 dark:bg-slate-950">
              <td>
                <Link href={`/cliente?id=${c.id}`} className="font-medium text-slate-900 dark:text-slate-100 hover:underline">
                  {c.nome}
                </Link>
              </td>
              <td>{statusBadge(c)}</td>
              <td className="text-slate-700 dark:text-slate-300">{c.telefone || '—'}</td>
              <td className="text-slate-700 dark:text-slate-300">{c.email || '—'}</td>
              <td className="text-right">
                <Link href={`/cliente?id=${c.id}`} className="btn-ghost text-xs">Ver</Link>
                {onDelete && !c.deleted_at && (
                  <button onClick={() => onDelete(c)} className="btn-ghost text-xs text-red-600 hover:bg-red-50">
                    Excluir
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
