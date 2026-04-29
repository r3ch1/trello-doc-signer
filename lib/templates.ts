import { invoke } from '@tauri-apps/api/core';
import type { Cliente, Manifest, AdvogadaConfig } from './types';

export async function ensureDefaultTemplates(): Promise<void> {
  await invoke('ensure_default_templates');
}

export async function readManifest(): Promise<Manifest> {
  return await invoke<Manifest>('read_manifest');
}

export async function readTemplate(arquivo: string): Promise<string> {
  return await invoke<string>('read_template', { arquivo });
}

export async function writeTemplate(filename: string, content: string): Promise<void> {
  await invoke('write_template_file', { filename, content });
}

export async function deleteTemplate(filename: string): Promise<void> {
  await invoke('delete_template_file', { filename });
}

export async function writeManifest(value: unknown): Promise<void> {
  await invoke('write_manifest', { value });
}

export function slugifyId(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

const MESES_PT = [
  'janeiro','fevereiro','março','abril','maio','junho',
  'julho','agosto','setembro','outubro','novembro','dezembro',
];

export function formatarDataExtenso(d = new Date()): string {
  return `${d.getDate()} de ${MESES_PT[d.getMonth()]} de ${d.getFullYear()}`;
}

export function formatarDataNumerica(d = new Date()): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export interface RenderContext {
  cliente: Cliente;
  advogada: AdvogadaConfig;
  cidade: string;
  extras?: Record<string, string>;
}

export function renderTemplate(template: string, ctx: RenderContext): string {
  const dataExtenso = formatarDataExtenso();
  const dataNumerica = formatarDataNumerica();

  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_match, expr: string) => {
    const parts = expr.split('.');

    if (parts[0] === 'cliente' && parts.length === 2) {
      const v = (ctx.cliente as any)[parts[1]];
      return (v ?? '').toString();
    }
    if (parts[0] === 'advogada' && parts.length === 2) {
      const v = (ctx.advogada as any)[parts[1]];
      return (v ?? '').toString();
    }
    if (parts[0] === 'extras' && parts.length === 2) {
      return (ctx.extras?.[parts[1]] ?? '').toString();
    }
    if (parts.length === 1) {
      switch (parts[0]) {
        case 'cidade': return ctx.cidade ?? '';
        case 'data_atual': return dataNumerica;
        case 'data_extenso': return dataExtenso;
      }
    }
    return '';
  });
}
