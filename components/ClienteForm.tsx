'use client';

import { useState } from 'react';
import type { Cliente } from '@/lib/types';

export interface ClienteFormValues {
  nome: string;
  email: string;
  telefone: string;
  cpf_cnpj: string;
  rg: string;
  nacionalidade: string;
  estado_civil: string;
  profissao: string;
  endereco_completo: string;
  renda_mensal: string;
  observacoes: string;
}

const empty: ClienteFormValues = {
  nome: '', email: '', telefone: '', cpf_cnpj: '', rg: '',
  nacionalidade: 'brasileiro(a)', estado_civil: '', profissao: '',
  endereco_completo: '', renda_mensal: '', observacoes: '',
};

export function clienteToForm(c: Cliente | null): ClienteFormValues {
  if (!c) return empty;
  return {
    nome: c.nome ?? '',
    email: c.email ?? '',
    telefone: c.telefone ?? '',
    cpf_cnpj: c.cpf_cnpj ?? '',
    rg: c.rg ?? '',
    nacionalidade: c.nacionalidade ?? 'brasileiro(a)',
    estado_civil: c.estado_civil ?? '',
    profissao: c.profissao ?? '',
    endereco_completo: c.endereco_completo ?? '',
    renda_mensal: c.renda_mensal ?? '',
    observacoes: c.observacoes ?? '',
  };
}

interface Props {
  initial?: Cliente | null;
  onSubmit: (values: ClienteFormValues) => Promise<void> | void;
  onCancel?: () => void;
  submitLabel?: string;
}

export function ClienteForm({ initial, onSubmit, onCancel, submitLabel = 'Salvar' }: Props) {
  const [values, setValues] = useState<ClienteFormValues>(() => clienteToForm(initial ?? null));
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function update<K extends keyof ClienteFormValues>(k: K, v: ClienteFormValues[K]) {
    setValues((prev) => ({ ...prev, [k]: v }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!values.nome.trim()) {
      setErro('Nome é obrigatório.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {erro && <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{erro}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="md:col-span-2">
          <label className="field-label">Nome completo *</label>
          <input className="field-input" value={values.nome} onChange={(e) => update('nome', e.target.value)} required />
        </div>

        <div>
          <label className="field-label">CPF/CNPJ</label>
          <input className="field-input" value={values.cpf_cnpj} onChange={(e) => update('cpf_cnpj', e.target.value)} />
        </div>
        <div>
          <label className="field-label">RG</label>
          <input className="field-input" value={values.rg} onChange={(e) => update('rg', e.target.value)} />
        </div>

        <div>
          <label className="field-label">Telefone</label>
          <input className="field-input" value={values.telefone} onChange={(e) => update('telefone', e.target.value)} />
        </div>
        <div>
          <label className="field-label">Email</label>
          <input className="field-input" type="email" value={values.email} onChange={(e) => update('email', e.target.value)} />
        </div>

        <div>
          <label className="field-label">Nacionalidade</label>
          <input className="field-input" value={values.nacionalidade} onChange={(e) => update('nacionalidade', e.target.value)} />
        </div>
        <div>
          <label className="field-label">Estado civil</label>
          <input className="field-input" value={values.estado_civil} onChange={(e) => update('estado_civil', e.target.value)} />
        </div>

        <div>
          <label className="field-label">Profissão</label>
          <input className="field-input" value={values.profissao} onChange={(e) => update('profissao', e.target.value)} />
        </div>
        <div>
          <label className="field-label">Renda mensal</label>
          <input className="field-input" value={values.renda_mensal} onChange={(e) => update('renda_mensal', e.target.value)} />
        </div>

        <div className="md:col-span-2">
          <label className="field-label">Endereço completo</label>
          <input className="field-input" value={values.endereco_completo} onChange={(e) => update('endereco_completo', e.target.value)} />
        </div>

        <div className="md:col-span-2">
          <label className="field-label">Observações (privadas, não vão pro Trello)</label>
          <textarea className="field-textarea" value={values.observacoes} onChange={(e) => update('observacoes', e.target.value)} />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>Cancelar</button>}
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando…' : submitLabel}</button>
      </div>
    </form>
  );
}
