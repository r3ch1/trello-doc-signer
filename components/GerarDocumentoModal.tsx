'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Modal } from './ui/Modal';
import type { Cliente, Manifest, TemplateManifestEntry } from '@/lib/types';
import { readManifest, readTemplate, renderTemplate } from '@/lib/templates';
import { gerarPdfDeTexto, salvarPdf, readLogoBytes } from '@/lib/pdf';
import { loadConfig } from '@/lib/config';
import { createDocumento } from '@/lib/db';
import { uploadAttachment } from '@/lib/trello';

interface Props {
  cliente: Cliente;
  open: boolean;
  onClose: () => void;
  onGenerated?: () => void;
}

function camposFaltantes(c: Cliente, obrigatorios: string[]): string[] {
  return obrigatorios.filter((campo) => {
    const v = (c as any)[campo];
    return v === null || v === undefined || String(v).trim() === '';
  });
}

export function GerarDocumentoModal({ cliente, open, onClose, onGenerated }: Props) {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [selecionado, setSelecionado] = useState<TemplateManifestEntry | null>(null);
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [gerando, setGerando] = useState(false);

  useEffect(() => {
    if (!open) return;
    readManifest().then((m) => setManifest(m)).catch((err) => toast.error('Falha ao ler manifest: ' + err));
  }, [open]);

  useEffect(() => {
    if (!open) {
      setSelecionado(null);
      setExtras({});
    }
  }, [open]);

  async function handleGerar() {
    if (!selecionado) return;
    const faltam = camposFaltantes(cliente, selecionado.campos_obrigatorios);
    if (faltam.length > 0) {
      toast.error(`Campos obrigatórios faltando no cadastro: ${faltam.join(', ')}`);
      return;
    }
    for (const v of selecionado.variaveis_extras) {
      if (!extras[v.nome] || !extras[v.nome].trim()) {
        toast.error(`Preencha: ${v.label}`);
        return;
      }
    }

    setGerando(true);
    try {
      const cfg = await loadConfig();
      const texto = await readTemplate(selecionado.arquivo);
      const renderizado = renderTemplate(texto, {
        cliente,
        advogada: cfg.advogada,
        cidade: cfg.app.cidade_padrao || '',
        extras,
      });

      const logoBytes = await readLogoBytes(cfg.advogada.logo_path);
      const bytes = await gerarPdfDeTexto({
        texto: renderizado,
        advogada: cfg.advogada,
        logoBytes,
      });
      const safeNome = cliente.nome.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
      const filename = `${selecionado.id}_${safeNome}_${Date.now()}.pdf`;
      const arquivo_path = await salvarPdf(filename, bytes);

      await createDocumento({
        cliente_id: cliente.id,
        template_id: selecionado.id,
        template_nome: selecionado.nome,
        variaveis_extras: extras,
        arquivo_path,
      });

      toast.success(`PDF gerado em ${arquivo_path}`);

      // Anexa ao Trello se configurado
      const cardId = cliente.trello_caso_card_id || cliente.trello_funil_card_id;
      if (cfg.app.anexar_pdf_no_trello && cardId && cfg.trello.apiKey && cfg.trello.token) {
        try {
          await uploadAttachment(
            { apiKey: cfg.trello.apiKey, token: cfg.trello.token },
            cardId,
            filename,
            bytes
          );
          toast.success('PDF anexado ao card do Trello.');
        } catch (err) {
          toast.error('PDF salvo localmente, mas falhou ao anexar no Trello: ' + String(err));
        }
      }

      onGenerated?.();
      onClose();
    } catch (err) {
      toast.error('Erro ao gerar PDF: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setGerando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Gerar documento"
      size="lg"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={handleGerar} disabled={!selecionado || gerando}>
            {gerando ? 'Gerando…' : 'Gerar PDF'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="field-label">Template</label>
          <select
            className="field-input"
            value={selecionado?.id ?? ''}
            onChange={(e) => {
              const t = manifest?.documentos.find((d) => d.id === e.target.value) ?? null;
              setSelecionado(t);
              setExtras({});
            }}
          >
            <option value="">— escolha um template —</option>
            {manifest?.documentos.map((d) => (
              <option key={d.id} value={d.id}>{d.nome}</option>
            ))}
          </select>
        </div>

        {selecionado && (
          <>
            {(() => {
              const faltam = camposFaltantes(cliente, selecionado.campos_obrigatorios);
              if (faltam.length === 0) return null;
              return (
                <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-800">
                  Faltam preencher no cadastro do cliente: <strong>{faltam.join(', ')}</strong>.
                </div>
              );
            })()}

            {selecionado.variaveis_extras.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Variáveis adicionais</h3>
                {selecionado.variaveis_extras.map((v) => (
                  <div key={v.nome}>
                    <label className="field-label">{v.label}</label>
                    <input
                      className="field-input"
                      value={extras[v.nome] ?? ''}
                      onChange={(e) => setExtras((prev) => ({ ...prev, [v.nome]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
