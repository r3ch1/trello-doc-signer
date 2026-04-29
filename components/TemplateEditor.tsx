'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { TemplateManifestEntry, VariavelExtra } from '@/lib/types';
import { readTemplate, slugifyId } from '@/lib/templates';

const CAMPOS_CLIENTE = [
  'nome', 'email', 'telefone', 'cpf_cnpj', 'rg',
  'nacionalidade', 'estado_civil', 'profissao',
  'endereco_completo', 'renda_mensal',
];

const TIPOS_VARIAVEL: VariavelExtra['tipo'][] = ['texto', 'moeda', 'numero', 'data'];

interface Props {
  initial?: TemplateManifestEntry | null;
  /** IDs já usados (excluindo o initial.id quando editando), pra evitar colisão. */
  idsExistentes: string[];
  onSave: (entry: TemplateManifestEntry, conteudo: string) => Promise<void> | void;
  onCancel: () => void;
}

export function TemplateEditor({ initial, idsExistentes, onSave, onCancel }: Props) {
  const [nome, setNome] = useState(initial?.nome ?? '');
  const [id, setId] = useState(initial?.id ?? '');
  const [idTouched, setIdTouched] = useState(!!initial);
  const [conteudo, setConteudo] = useState('');
  const [obrigatorios, setObrigatorios] = useState<string[]>(initial?.campos_obrigatorios ?? []);
  const [extras, setExtras] = useState<VariavelExtra[]>(initial?.variaveis_extras ?? []);
  const [erro, setErro] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initial?.arquivo) {
      readTemplate(initial.arquivo).then(setConteudo).catch(() => setConteudo(''));
    }
  }, [initial?.arquivo]);

  // Auto-slug do nome enquanto o id não foi tocado manualmente
  useEffect(() => {
    if (!idTouched && !initial) {
      setId(slugifyId(nome));
    }
  }, [nome, idTouched, initial]);

  function toggleObrigatorio(campo: string) {
    setObrigatorios((prev) =>
      prev.includes(campo) ? prev.filter((c) => c !== campo) : [...prev, campo]
    );
  }

  function addExtra() {
    setExtras((prev) => [...prev, { nome: '', tipo: 'texto', label: '' }]);
  }
  function removeExtra(idx: number) {
    setExtras((prev) => prev.filter((_, i) => i !== idx));
  }
  function updateExtra(idx: number, patch: Partial<VariavelExtra>) {
    setExtras((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  }

  async function handleSave() {
    setErro(null);
    if (!nome.trim()) return setErro('Informe o nome do template.');
    const finalId = (id || slugifyId(nome)).trim();
    if (!finalId) return setErro('Informe um ID válido (apenas letras, números e hífens).');
    if (!/^[a-z0-9-]+$/.test(finalId)) return setErro('ID só pode ter letras minúsculas, números e hífens.');
    if (idsExistentes.includes(finalId)) return setErro('Já existe um template com esse ID.');
    if (!conteudo.trim()) return setErro('Conteúdo do template não pode ficar vazio.');

    for (const v of extras) {
      if (!v.nome.trim() || !v.label.trim()) {
        return setErro('Toda variável extra precisa de nome e label.');
      }
      if (!/^[a-z0-9_]+$/.test(v.nome)) {
        return setErro(`Nome da variável "${v.nome}" inválido (use apenas a-z, 0-9, _).`);
      }
    }

    const entry: TemplateManifestEntry = {
      id: finalId,
      nome: nome.trim(),
      arquivo: `${finalId}.txt`,
      campos_obrigatorios: obrigatorios,
      variaveis_extras: extras,
    };

    setSaving(true);
    try {
      await onSave(entry, conteudo);
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {erro && (
        <div className="rounded-md bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {erro}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="field-label">Nome (exibido no app)</label>
          <input className="field-input" value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>
        <div>
          <label className="field-label">ID (slug do arquivo)</label>
          <input
            className="field-input"
            value={id}
            onChange={(e) => { setId(e.target.value); setIdTouched(true); }}
            disabled={!!initial}
          />
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            {initial ? 'ID não pode ser alterado depois de criado.' : `Vai virar ${id || 'meu-template'}.txt`}
          </p>
        </div>
      </div>

      <div>
        <label className="field-label">Conteúdo do template</label>
        <textarea
          className="field-input min-h-[280px] font-mono text-xs leading-relaxed"
          value={conteudo}
          onChange={(e) => setConteudo(e.target.value)}
          placeholder={'Use {{cliente.nome}}, {{advogada.oab}}, {{extras.valor}}, **negrito**, *itálico*…'}
        />
      </div>

      <div>
        <label className="field-label">Campos obrigatórios do cliente</label>
        <div className="flex flex-wrap gap-2 text-xs">
          {CAMPOS_CLIENTE.map((c) => {
            const active = obrigatorios.includes(c);
            return (
              <button
                key={c}
                type="button"
                onClick={() => toggleObrigatorio(c)}
                className={`px-2 py-1 rounded-md border transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="field-label mb-0">Variáveis extras (preenchidas na geração)</label>
          <button type="button" className="btn-ghost text-xs" onClick={addExtra}>
            <Plus className="h-3 w-3" /> Adicionar
          </button>
        </div>
        {extras.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 italic">Nenhuma. Adicione se o template precisar de campos que não estão no cadastro.</p>
        ) : (
          <div className="space-y-2">
            {extras.map((v, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-3">
                  <label className="field-label text-[10px]">Nome (slug)</label>
                  <input
                    className="field-input text-xs"
                    value={v.nome}
                    onChange={(e) => updateExtra(idx, { nome: e.target.value })}
                    placeholder="valor_honorarios"
                  />
                </div>
                <div className="col-span-3">
                  <label className="field-label text-[10px]">Tipo</label>
                  <select
                    className="field-input text-xs"
                    value={v.tipo}
                    onChange={(e) => updateExtra(idx, { tipo: e.target.value as VariavelExtra['tipo'] })}
                  >
                    {TIPOS_VARIAVEL.map((t) => (<option key={t} value={t}>{t}</option>))}
                  </select>
                </div>
                <div className="col-span-5">
                  <label className="field-label text-[10px]">Label (exibido)</label>
                  <input
                    className="field-input text-xs"
                    value={v.label}
                    onChange={(e) => updateExtra(idx, { label: e.target.value })}
                    placeholder="Valor dos honorários"
                  />
                </div>
                <div className="col-span-1">
                  <button
                    type="button"
                    className="btn-ghost text-red-600 hover:bg-red-50 h-8 w-8 p-0"
                    onClick={() => removeExtra(idx)}
                    aria-label="Remover variável"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>Cancelar</button>
        <button type="button" className="btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Salvando…' : (initial ? 'Salvar alterações' : 'Criar template')}
        </button>
      </div>
    </div>
  );
}
