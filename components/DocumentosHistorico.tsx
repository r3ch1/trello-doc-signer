'use client';

import { format } from 'date-fns';
import type { DocumentoGerado } from '@/lib/types';

interface Props {
  documentos: DocumentoGerado[];
}

export function DocumentosHistorico({ documentos }: Props) {
  if (documentos.length === 0) {
    return <div className="text-sm text-slate-500 italic">Nenhum documento gerado ainda.</div>;
  }

  return (
    <div className="overflow-x-auto bg-white rounded-md border border-slate-200">
      <table className="table-base">
        <thead>
          <tr>
            <th>Documento</th>
            <th>Gerado em</th>
            <th>Status</th>
            <th>Arquivo</th>
          </tr>
        </thead>
        <tbody>
          {documentos.map((d) => (
            <tr key={d.id}>
              <td>{d.template_nome}</td>
              <td className="text-slate-600">{formatDate(d.criado_em)}</td>
              <td>
                <span className="badge bg-slate-100 text-slate-700">{d.status_assinatura ?? '—'}</span>
              </td>
              <td className="text-xs text-slate-500 truncate max-w-md" title={d.arquivo_path ?? ''}>
                {d.arquivo_path ?? '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatDate(s: string): string {
  try {
    return format(new Date(s), 'dd/MM/yyyy HH:mm');
  } catch {
    return s;
  }
}
