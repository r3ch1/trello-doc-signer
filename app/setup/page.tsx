'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { loadConfig, saveConfig } from '@/lib/config';
import { appInit } from '@/lib/init';
import type { AppConfig } from '@/lib/types';
import { TrelloConfigForm } from '@/components/TrelloConfigForm';

export default function SetupPage() {
  const router = useRouter();
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      await appInit();
      const c = await loadConfig();
      setCfg(c);
    })().catch((err) => toast.error(String(err)));
  }, []);

  if (!cfg) {
    return <div className="p-6 text-sm text-slate-500 dark:text-slate-400">Carregando…</div>;
  }

  function updateAdvogada<K extends keyof AppConfig['advogada']>(k: K, v: AppConfig['advogada'][K]) {
    setCfg((prev) => (prev ? { ...prev, advogada: { ...prev.advogada, [k]: v } } : prev));
  }

  function updateAppCfg<K extends keyof AppConfig['app']>(k: K, v: AppConfig['app'][K]) {
    setCfg((prev) => (prev ? { ...prev, app: { ...prev.app, [k]: v } } : prev));
  }

  async function finish() {
    if (!cfg) return;
    if (!cfg.advogada.nome.trim()) {
      toast.error('Informe ao menos o nome da advogada.');
      setStep(2);
      return;
    }
    setSaving(true);
    try {
      await saveConfig({ ...cfg, app: { ...cfg.app, wizard_completo: true } });
      toast.success('Configuração concluída.');
      router.replace('/');
    } catch (err) {
      toast.error('Falha ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div>
          <h1 className="text-2xl font-bold">Bem-vinda ao Jusfy Signer</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Vamos configurar seu app. Você pode ajustar tudo depois em Configurações.</p>
        </div>

        <div className="flex gap-2 text-xs">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className={`flex-1 h-1 rounded-full ${step >= n ? 'bg-slate-900 dark:bg-slate-100' : 'bg-slate-200 dark:bg-slate-700'}`} />
          ))}
        </div>

        {step === 1 && (
          <section className="space-y-3">
            <h2 className="font-semibold">Passo 1 — Boas-vindas</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Esse app gerencia seus clientes, gera documentos a partir de templates e (em fases futuras) sincroniza com o
              Trello e envia para assinatura via Jusfy. Tudo é armazenado localmente no seu computador.
            </p>
            <div className="flex justify-end">
              <button className="btn-primary" onClick={() => setStep(2)}>Continuar</button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="space-y-3">
            <h2 className="font-semibold">Passo 2 — Dados profissionais</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="field-label">Nome completo *</label>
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
              <div>
                <label className="field-label">Cidade padrão (para documentos)</label>
                <input className="field-input" value={cfg.app.cidade_padrao} onChange={(e) => updateAppCfg('cidade_padrao', e.target.value)} />
              </div>
            </div>
            <div className="flex justify-between">
              <button className="btn-secondary" onClick={() => setStep(1)}>Voltar</button>
              <button className="btn-primary" onClick={() => setStep(3)}>Continuar</button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="space-y-3">
            <h2 className="font-semibold">Passo 3 — Trello (opcional)</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Conecte sua conta do Trello para sincronizar clientes entre dispositivos. Você pode pular e configurar depois em
              Configurações.
            </p>
            <TrelloConfigForm config={cfg} onChange={setCfg} />
            <div className="flex justify-between">
              <button className="btn-secondary" onClick={() => setStep(2)}>Voltar</button>
              <div className="flex gap-2">
                <button className="btn-secondary" onClick={() => setStep(4)}>Pular</button>
                <button className="btn-primary" onClick={() => setStep(4)}>Continuar</button>
              </div>
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="space-y-3">
            <h2 className="font-semibold">Passo 4 — Pronto!</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Os templates padrão (contrato de honorários, procuração e hipossuficiência) foram instalados em sua pasta de
              configuração. A integração com Jusfy entra em fase futura.
            </p>
            <div className="flex justify-between">
              <button className="btn-secondary" onClick={() => setStep(3)}>Voltar</button>
              <button className="btn-primary" onClick={finish} disabled={saving}>{saving ? 'Salvando…' : 'Finalizar'}</button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
