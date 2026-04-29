import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { invoke } from '@tauri-apps/api/core';
import type { AdvogadaConfig } from './types';

interface GerarPdfOpts {
  texto: string;
  advogada: AdvogadaConfig;
  logoBytes?: Uint8Array | null;
}

const PAGE: [number, number] = [595.28, 841.89]; // A4
const MARGIN_X = 56;
const MARGIN_TOP = 56;
const MARGIN_BOTTOM = 56;
const FONT_SIZE = 12;
const LINE_HEIGHT = 16;

export async function gerarPdfDeTexto(opts: GerarPdfOpts | string): Promise<Uint8Array> {
  // Backward-compat: aceita só o texto
  const params: GerarPdfOpts = typeof opts === 'string'
    ? { texto: opts, advogada: emptyAdvogada() }
    : opts;

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const fontBold = await pdf.embedFont(StandardFonts.TimesRomanBold);

  let logoImage: PDFImage | null = null;
  if (params.logoBytes && params.logoBytes.byteLength > 0) {
    logoImage = await embedLogo(pdf, params.logoBytes);
  }

  const headerHeight = computeHeaderHeight(params.advogada, logoImage);
  const contentTop = PAGE[1] - MARGIN_TOP - headerHeight;
  const contentBottom = MARGIN_BOTTOM + LINE_HEIGHT; // reserva pro footer

  let page = pdf.addPage(PAGE);
  let y = contentTop;
  drawHeader(page, params.advogada, font, fontBold, logoImage);

  const maxWidth = PAGE[0] - MARGIN_X * 2;

  function newPage() {
    page = pdf.addPage(PAGE);
    y = contentTop;
    drawHeader(page, params.advogada, font, fontBold, logoImage);
  }

  const rawLines = params.texto.split('\n');
  for (const raw of rawLines) {
    const isTitle = raw.trim().length > 0 && raw === raw.toUpperCase() && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(raw);
    const f = isTitle ? fontBold : font;

    const wrapped = wrapLine(raw, f, maxWidth);
    for (const segment of wrapped) {
      if (y < contentBottom) newPage();
      page.drawText(segment, {
        x: MARGIN_X,
        y,
        size: FONT_SIZE,
        font: f,
        color: rgb(0, 0, 0),
      });
      y -= LINE_HEIGHT;
    }
  }

  // Footer com numeração em todas as páginas
  const allPages = pdf.getPages();
  for (let i = 0; i < allPages.length; i++) {
    const p = allPages[i];
    const txt = `Página ${i + 1} de ${allPages.length}`;
    const w = font.widthOfTextAtSize(txt, 9);
    p.drawText(txt, {
      x: PAGE[0] - MARGIN_X - w,
      y: MARGIN_BOTTOM - 24,
      size: 9,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
  }

  return await pdf.save();
}

function emptyAdvogada(): AdvogadaConfig {
  return {
    nome: '', oab: '', uf: '', cpf: '',
    endereco_escritorio: '', telefone_escritorio: '',
    email_escritorio: '', logo_path: '',
  };
}

async function embedLogo(pdf: PDFDocument, bytes: Uint8Array): Promise<PDFImage | null> {
  // Detecta JPG vs PNG pela assinatura
  const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  try {
    if (isPng) return await pdf.embedPng(buf);
    if (isJpg) return await pdf.embedJpg(buf);
    // Tenta PNG por padrão
    return await pdf.embedPng(buf);
  } catch {
    return null;
  }
}

function computeHeaderHeight(advogada: AdvogadaConfig, logo: PDFImage | null): number {
  const hasContent = !!(advogada.nome || advogada.oab || advogada.endereco_escritorio || logo);
  if (!hasContent) return 0;
  return 90; // logo até 70px + padding + linha
}

function drawHeader(
  page: PDFPage,
  advogada: AdvogadaConfig,
  font: PDFFont,
  fontBold: PDFFont,
  logo: PDFImage | null
) {
  const headerH = computeHeaderHeight(advogada, logo);
  if (headerH === 0) return;

  const top = PAGE[1] - MARGIN_TOP;
  const lineY = top - headerH + 12;

  let textX = MARGIN_X;
  if (logo) {
    const targetH = 60;
    const scale = targetH / logo.height;
    const w = logo.width * scale;
    page.drawImage(logo, {
      x: MARGIN_X,
      y: top - targetH,
      width: w,
      height: targetH,
    });
    textX = MARGIN_X + w + 16;
  }

  let textY = top - 8;
  if (advogada.nome) {
    page.drawText(advogada.nome, {
      x: textX, y: textY, size: 12, font: fontBold, color: rgb(0, 0, 0),
    });
    textY -= 14;
  }
  const oabLine = [advogada.oab && `OAB/${advogada.uf || '—'} ${advogada.oab}`].filter(Boolean).join(' · ');
  if (oabLine) {
    page.drawText(oabLine, { x: textX, y: textY, size: 10, font, color: rgb(0.2, 0.2, 0.2) });
    textY -= 12;
  }
  if (advogada.endereco_escritorio) {
    page.drawText(advogada.endereco_escritorio, {
      x: textX, y: textY, size: 9, font, color: rgb(0.3, 0.3, 0.3),
    });
    textY -= 11;
  }
  const contato = [advogada.telefone_escritorio, advogada.email_escritorio].filter(Boolean).join(' · ');
  if (contato) {
    page.drawText(contato, { x: textX, y: textY, size: 9, font, color: rgb(0.3, 0.3, 0.3) });
  }

  // Linha divisória
  page.drawLine({
    start: { x: MARGIN_X, y: lineY },
    end: { x: PAGE[0] - MARGIN_X, y: lineY },
    thickness: 0.5,
    color: rgb(0.6, 0.6, 0.6),
  });
}

function wrapLine(line: string, f: PDFFont, maxWidth: number): string[] {
  if (!line.trim()) return [''];
  const words = line.split(/\s+/);
  const out: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? current + ' ' + w : w;
    if (f.widthOfTextAtSize(test, FONT_SIZE) > maxWidth) {
      if (current) out.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) out.push(current);
  return out;
}

export async function salvarPdf(filename: string, bytes: Uint8Array): Promise<string> {
  const arr = Array.from(bytes);
  return await invoke<string>('write_pdf_file', { filename, bytes: arr });
}

export async function readLogoBytes(path: string): Promise<Uint8Array | null> {
  if (!path) return null;
  try {
    const arr = await invoke<number[]>('read_file_bytes', { path });
    return new Uint8Array(arr);
  } catch {
    return null;
  }
}
