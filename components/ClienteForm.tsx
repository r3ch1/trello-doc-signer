'use client';

import { useState } from 'react';
import type { Cliente } from '@/lib/types';
import {
  validateCliente,
  formatCPFOrCNPJ,
  formatTelefone,
} from '@/lib/validators';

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

type FieldErrors = Partial<Record<keyof ClienteFormValues, string>>;

export function ClienteForm({ initial, onSubmit, onCancel, submitLabel = 'Salvar' }: Props) {
  const [values, setValues] = useState<ClienteFormValues>(() => clienteToForm(initial ?? null));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [topError, setTopError] = useState<string | null>(null);

  function update<K extends keyof ClienteFormValues>(k: K, v: ClienteFormValues[K]) {
    setValues((prev) => ({ ...prev, [k]: v }));
    if (errors[k]) setErrors((prev) => ({ ...prev, [k]: undefined }));
  }

  function blurFormatCpfCnpj() {
    if (values.cpf_cnpj.trim()) {
      setValues((prev) => ({ ...prev, cpf_cnpj: formatCPFOrCNPJ(prev.cpf_cnpj) }));
    }
  }

  function blurFormatTelefone() {
    if (values.telefone.trim()) {
      setValues((prev) => ({ ...prev, telefone: formatTelefone(prev.telefone) }));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTopError(null);

    const result = validateCliente(values);
    if (!result.ok) {
      setErrors(result.errors as FieldErrors);
      setTopError('Confira os campos destacados.');
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setTopError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {topError && (
        <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {topError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label="Nome completo *" error={errors.nome} className="md:col-span-2">
          <input
            className={inputClass(errors.nome)}
            value={values.nome}
            onChange={(e) => update('nome', e.target.value)}
            required
          />
        </Field>

        <Field label="CPF/CNPJ" error={errors.cpf_cnpj} hint="000.000.000-00 ou 00.000.000/0000-00">
          <input
            className={inputClass(errors.cpf_cnpj)}
            value={values.cpf_cnpj}
            onChange={(e) => update('cpf_cnpj', e.target.value)}
            onBlur={blurFormatCpfCnpj}
            inputMode="numeric"
          />
        </Field>

        <Field label="RG" error={errors.rg}>
          <input
            className={inputClass(errors.rg)}
            value={values.rg}
            onChange={(e) => update('rg', e.target.value)}
          />
        </Field>

        <Field label="Telefone" error={errors.telefone} hint="(00) 00000-0000">
          <input
            className={inputClass(errors.telefone)}
            value={values.telefone}
            onChange={(e) => update('telefone', e.target.value)}
            onBlur={blurFormatTelefone}
            inputMode="tel"
          />
        </Field>

        <Field label="Email" error={errors.email}>
          <input
            className={inputClass(errors.email)}
            type="email"
            value={values.email}
            onChange={(e) => update('email', e.target.value)}
            inputMode="email"
          />
        </Field>

        <Field label="Nacionalidade" error={errors.nacionalidade}>
          <input
            className={inputClass(errors.nacionalidade)}
            value={values.nacionalidade}
            onChange={(e) => update('nacionalidade', e.target.value)}
          />
        </Field>

        <Field label="Estado civil" error={errors.estado_civil}>
          <select
            className={inputClass(errors.estado_civil)}
            value={values.estado_civil}
            onChange={(e) => update('estado_civil', e.target.value)}
          >
            <option value="">— selecione —</option>
            <option value="solteiro(a)">solteiro(a)</option>
            <option value="casado(a)">casado(a)</option>
            <option value="divorciado(a)">divorciado(a)</option>
            <option value="viúvo(a)">viúvo(a)</option>
            <option value="união estável">união estável</option>
          </select>
        </Field>

        <Field label="Profissão" error={errors.profissao}>
          <input
            className={inputClass(errors.profissao)}
            value={values.profissao}
            onChange={(e) => update('profissao', e.target.value)}
          />
        </Field>

        <Field label="Renda mensal" error={errors.renda_mensal} hint="ex: R$ 1.500,00">
          <input
            className={inputClass(errors.renda_mensal)}
            value={values.renda_mensal}
            onChange={(e) => update('renda_mensal', e.target.value)}
          />
        </Field>

        <Field label="Endereço completo" error={errors.endereco_completo} className="md:col-span-2">
          <input
            className={inputClass(errors.endereco_completo)}
            value={values.endereco_completo}
            onChange={(e) => update('endereco_completo', e.target.value)}
          />
        </Field>

        <Field
          label="Observações (privadas, não vão pro Trello)"
          error={errors.observacoes}
          className="md:col-span-2"
        >
          <textarea
            className={`${inputClass(errors.observacoes)} min-h-[88px] resize-y`}
            value={values.observacoes}
            onChange={(e) => update('observacoes', e.target.value)}
          />
        </Field>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>Cancelar</button>}
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando…' : submitLabel}</button>
      </div>
    </form>
  );
}

function Field({
  label, error, hint, children, className = '',
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="field-label">{label}</label>
      {children}
      {error ? (
        <p className="text-xs text-red-600 mt-1">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{hint}</p>
      ) : null}
    </div>
  );
}

function inputClass(error?: string): string {
  return error
    ? 'w-full rounded-md border border-red-400 bg-white dark:bg-slate-900 px-3 py-2 text-sm shadow-sm focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500'
    : 'field-input';
}
