import type { Cliente, ClienteCampoEditavel } from '../types';

export const DESCRIPTION_VERSION = 2;

const START_RE = /<!--\s*jusfy-signer:start\s+id=([0-9a-f-]+)(?:\s+v=(\d+))?\s*-->/i;
const END_RE = /<!--\s*jusfy-signer:end\s*-->/i;

export interface FieldEntry {
  campo: TrelloFieldName;
  valor: string;
  timestamp: number;
}

export interface ParsedDescription {
  id: string;
  version: number;
  fields: FieldEntry[];
  before: string;
  after: string;
}

export type TrelloFieldName = Exclude<ClienteCampoEditavel, 'observacoes'>;

interface FieldDef {
  campo: TrelloFieldName;
  emoji: string;
  label: string;
}

const FIELD_DEFS: FieldDef[] = [
  { campo: 'telefone', emoji: '📞', label: 'Telefone' },
  { campo: 'email', emoji: '📧', label: 'Email' },
  { campo: 'cpf_cnpj', emoji: '🆔', label: 'CPF/CNPJ' },
  { campo: 'rg', emoji: '📄', label: 'RG' },
  { campo: 'nacionalidade', emoji: '🌎', label: 'Nacionalidade' },
  { campo: 'estado_civil', emoji: '💍', label: 'Estado Civil' },
  { campo: 'profissao', emoji: '👔', label: 'Profissão' },
  { campo: 'endereco_completo', emoji: '📍', label: 'Endereço' },
  { campo: 'renda_mensal', emoji: '💰', label: 'Renda Mensal' },
  // 'nome' não vai na descrição (é o título do card)
  // 'observacoes' nunca vai pro Trello (sigilo profissional)
];

export const TRELLO_CAMPOS: TrelloFieldName[] = FIELD_DEFS.map((d) => d.campo);

const FIELD_BY_LABEL = new Map<string, FieldDef>();
for (const d of FIELD_DEFS) {
  FIELD_BY_LABEL.set(d.label.toLowerCase(), d);
}

export function parseDescription(desc: string): ParsedDescription | null {
  if (!desc) return null;
  const startMatch = desc.match(START_RE);
  const endMatch = desc.match(END_RE);
  if (!startMatch || !endMatch || typeof startMatch.index !== 'number' || typeof endMatch.index !== 'number') {
    return null;
  }

  const id = startMatch[1];
  const version = startMatch[2] ? Number(startMatch[2]) : 1;
  const before = desc.slice(0, startMatch.index);
  const after = desc.slice(endMatch.index + endMatch[0].length);
  const inner = desc.slice(startMatch.index + startMatch[0].length, endMatch.index);

  const fields: FieldEntry[] = [];
  const lines = inner.split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // Formato: **EMOJI Label:** valor <!-- t=UNIX -->
    // Aceitamos com ou sem emoji.
    const m = line.match(/^\*\*\s*(?:[^\s*]+\s+)?([^:*]+?)\s*:\s*\*\*\s*(.*?)\s*<!--\s*t=(\d+)\s*-->\s*$/);
    if (!m) continue;
    const labelLower = m[1].trim().toLowerCase();
    const def = FIELD_BY_LABEL.get(labelLower);
    if (!def) continue;
    fields.push({
      campo: def.campo,
      valor: m[2].trim(),
      timestamp: Number(m[3]),
    });
  }

  return { id, version, fields, before, after };
}

export interface RenderInput {
  cliente: Cliente;
  fieldTimestamps: Record<string, number>;
}

export function renderManagedBlock(input: RenderInput): string {
  const { cliente, fieldTimestamps } = input;
  const linhas: string[] = [];
  linhas.push(`<!-- jusfy-signer:start id=${cliente.id} v=${DESCRIPTION_VERSION} -->`);
  for (const def of FIELD_DEFS) {
    const valor = (cliente as any)[def.campo];
    if (valor === null || valor === undefined || String(valor).trim() === '') continue;
    const ts = fieldTimestamps[def.campo] ?? Math.floor(Date.now() / 1000);
    linhas.push(`**${def.emoji} ${def.label}:** ${String(valor)} <!-- t=${ts} -->`);
  }
  linhas.push(`<!-- jusfy-signer:end -->`);
  return linhas.join('\n');
}

const HINT_LINE = '*Edite os dados acima usando o Jusfy Signer. Texto adicionado abaixo desta linha é preservado.*';

export function mergeDescription(currentDesc: string | null, newManagedBlock: string): string {
  const current = currentDesc ?? '';
  const startMatch = current.match(START_RE);
  const endMatch = current.match(END_RE);

  if (startMatch && endMatch && typeof startMatch.index === 'number' && typeof endMatch.index === 'number') {
    const before = current.slice(0, startMatch.index).trimEnd();
    const after = current.slice(endMatch.index + endMatch[0].length).trimStart();
    const parts: string[] = [];
    if (before) parts.push(before);
    parts.push(newManagedBlock);
    parts.push('');
    parts.push(HINT_LINE);
    if (after && !after.includes(HINT_LINE)) parts.push(after);
    else if (after) {
      // remove o hint duplicado e mantém o resto
      parts[parts.length - 1] = after;
    }
    return parts.join('\n').trim() + '\n';
  }

  // Sem marcadores ainda — preserva texto atual antes do bloco
  const parts: string[] = [];
  if (current.trim()) parts.push(current.trim());
  parts.push(newManagedBlock);
  parts.push('');
  parts.push(HINT_LINE);
  return parts.join('\n') + '\n';
}
