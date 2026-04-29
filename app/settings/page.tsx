'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { loadConfig, saveConfig } from '@/lib/config';
import { appInit } from '@/lib/init';
import type { AppConfig } from '@/lib/types';
import { TrelloConfigForm } from '@/components/TrelloConfigForm';
import { BackupRestore } from '@/components/BackupRestore';
import { UpdateChecker } from '@/components/UpdateChecker';
import { open } from '@tauri-apps/plugin-dialog';
import { ImageIcon, X } from 'lucide-react';

export default function SettingsPage() {
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      await appInit();
      const c = await loadConfig();
      setCfg(c);
    })().catch((err) => toast.error(String(err)));
  }, []);

  if (!cfg) return <AppShell><div className="text-sm text-slate-500 dark:text-slate-400">Carregando…</div></AppShell>;

  function updateAdvogada<K extends keyof AppConfig['advogada']>(k: K, v: AppConfig['advogada'][K]) {
    setCfg((prev) => (prev ? { ...prev, advogada: { ...prev.advogada, [k]: v } } : prev));
  }
  function updateApp<K extends keyof AppConfig['app']>(k: K, v: AppConfig['app'][K]) {
    setCfg((prev) => (prev ? { ...prev, app: { ...prev.app, [k]: v } } : prev));
  }

  async function escolherLogo() {
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [{ name: 'Imagem', extensions: ['png', 'jpg', 'jpeg'] }],
    });
    if (typeof selected === 'string') {
      updateAdvogada('logo_path', selected);
    }
  }

  async function salvar() {
    if (!cfg) return;
    setSaving(true);
    try {
      await saveConfig(cfg);
      toast.success('Configuração salva.');
    } catch (err) {
      toast.error('Falha ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl font-bold">Configurações</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Device ID: <code className="text-xs">{cfg.device_id}</code></p>
        </header>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3">
          <h2 className="font-semibold">Dados da advogada</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="field-label">Nome completo</label>
              <input className="field-input" value={cfg.advogada.nome} onChange={(e) => updateAdvogada('nome', e.target.value)} />
            </div>
            <div>
              <label className="field-label">OAB</label>
              <input className="field-input" value={cfg.advogada.oab} onChange={(e) => updateAdvogada('oab', e.target.value)} />
            </div>
            <div>
              <label className="field-label">UF</label>
              <input className="field-input" maxLength={2} value={cfg.advogada.uf} onChange={(e) => updateAdvogada('uf', e.target.value.toUpperCase())} />
            </div>
            <div>
              <label className="field-label">CPF</label>
              <input className="field-input" value={cfg.advogada.cpf} onChange={(e) => updateAdvogada('cpf', e.target.value)} />
            </div>
            <div>
              <label className="field-label">Telefone do escritório</label>
              <input className="field-input" value={cfg.advogada.telefone_escritorio} onChange={(e) => updateAdvogada('telefone_escritorio', e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <label className="field-label">Endereço do escritório</label>
              <input className="field-input" value={cfg.advogada.endereco_escritorio} onChange={(e) => updateAdvogada('endereco_escritorio', e.target.value)} />
            </div>
            <div>
              <label className="field-label">Email do escritório</label>
              <input className="field-input" value={cfg.advogada.email_escritorio} onChange={(e) => updateAdvogada('email_escritorio', e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <label className="field-label">Logo / timbrado (PNG ou JPG)</label>
              {cfg.advogada.logo_path ? (
                <div className="flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                  <ImageIcon className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="flex-1 truncate text-slate-700 dark:text-slate-300" title={cfg.advogada.logo_path}>
                    {cfg.advogada.logo_path}
                  </span>
                  <button type="button" className="btn-ghost text-xs" onClick={escolherLogo}>
                    Trocar
                  </button>
                  <button
                    type="button"
                    className="btn-ghost text-xs text-red-600 hover:bg-red-50"
                    onClick={() => updateAdvogada('logo_path', '')}
                    aria-label="Remover logo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button type="button" className="btn-secondary" onClick={escolherLogo}>
                  <ImageIcon className="h-4 w-4" /> Escolher arquivo
                </button>
              )}
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Aparece no topo dos PDFs gerados.</p>
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3">
          <h2 className="font-semibold">App</h2>
          <div>
            <label className="field-label">Cidade padrão (usada nos documentos)</label>
            <input className="field-input" value={cfg.app.cidade_padrao} onChange={(e) => updateApp('cidade_padrao', e.target.value)} />
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3">
          <h2 className="font-semibold">Backup &amp; restauração</h2>
          <BackupRestore />
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3">
          <h2 className="font-semibold">Atualizações</h2>
          <UpdateChecker />
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3">
          <h2 className="font-semibold">Trello</h2>
          <TrelloConfigForm config={cfg} onChange={setCfg} />
          <div className="flex items-center gap-3 pt-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={cfg.app.auto_sync}
                onChange={(e) => setCfg((prev) => prev ? { ...prev, app: { ...prev.app, auto_sync: e.target.checked } } : prev)}
              />
              Sincronizar automaticamente em background
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={cfg.app.anexar_pdf_no_trello}
                onChange={(e) => setCfg((prev) => prev ? { ...prev, app: { ...prev.app, anexar_pdf_no_trello: e.target.checked } } : prev)}
              />
              Anexar PDFs gerados ao card do Trello
            </label>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-2">
          <h2 className="font-semibold">Jusfy</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Integração com Jusfy entra na Fase 4.</p>
        </section>

        <div className="flex justify-end">
          <button className="btn-primary" onClick={salvar} disabled={saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</button>
        </div>
      </div>
    </AppShell>
  );
}
