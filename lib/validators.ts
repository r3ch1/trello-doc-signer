import { z } from 'zod';

// =====================================================
// CPF
// =====================================================

export function onlyDigits(s: string): string {
  return s.replace(/\D/g, '');
}

export function isValidCPF(raw: string): boolean {
  const cpf = onlyDigits(raw);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  const calc = (slice: number): number => {
    let sum = 0;
    for (let i = 0; i < slice; i++) {
      sum += Number(cpf[i]) * (slice + 1 - i);
    }
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };

  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

export function formatCPF(raw: string): string {
  const d = onlyDigits(raw).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

// =====================================================
// CNPJ
// =====================================================

export function isValidCNPJ(raw: string): boolean {
  const cnpj = onlyDigits(raw);
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const calc = (length: number): number => {
    const weights = length === 12
      ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(cnpj[i]) * weights[i];
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  return calc(12) === Number(cnpj[12]) && calc(13) === Number(cnpj[13]);
}

export function formatCNPJ(raw: string): string {
  const d = onlyDigits(raw).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

// =====================================================
// CPF/CNPJ combinado
// =====================================================

export function isValidCPFOrCNPJ(raw: string): boolean {
  const d = onlyDigits(raw);
  if (d.length === 11) return isValidCPF(d);
  if (d.length === 14) return isValidCNPJ(d);
  return false;
}

export function formatCPFOrCNPJ(raw: string): string {
  const d = onlyDigits(raw);
  if (d.length <= 11) return formatCPF(d);
  return formatCNPJ(d);
}

// =====================================================
// Telefone (BR)
// =====================================================

export function isValidTelefoneBR(raw: string): boolean {
  const d = onlyDigits(raw);
  // 10 dígitos = fixo (DDD + 8), 11 dígitos = celular (DDD + 9 + 8)
  if (d.length !== 10 && d.length !== 11) return false;
  // DDD deve ser 11-99
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99) return false;
  // Celular começa com 9
  if (d.length === 11 && d[2] !== '9') return false;
  return true;
}

export function formatTelefone(raw: string): string {
  const d = onlyDigits(raw).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

// =====================================================
// Email
// =====================================================

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
}

// =====================================================
// Schema zod do cliente
// =====================================================

const optionalString = z
  .string()
  .transform((v) => v.trim())
  .transform((v) => (v === '' ? '' : v));

export const clienteSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(3, 'Nome deve ter pelo menos 3 caracteres')
    .max(200, 'Nome muito longo'),
  email: optionalString.refine(
    (v) => v === '' || isValidEmail(v),
    'Email inválido'
  ),
  telefone: optionalString.refine(
    (v) => v === '' || isValidTelefoneBR(v),
    'Telefone inválido — use DDD + número (10 ou 11 dígitos)'
  ),
  cpf_cnpj: optionalString.refine(
    (v) => v === '' || isValidCPFOrCNPJ(v),
    'CPF/CNPJ inválido'
  ),
  rg: optionalString,
  nacionalidade: optionalString,
  estado_civil: optionalString,
  profissao: optionalString,
  endereco_completo: optionalString,
  renda_mensal: optionalString,
  observacoes: optionalString,
});

export type ClienteSchemaInput = z.infer<typeof clienteSchema>;

export function validateCliente(values: unknown):
  | { ok: true; data: ClienteSchemaInput }
  | { ok: false; errors: Record<string, string> } {
  const result = clienteSchema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.');
    if (!errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}
