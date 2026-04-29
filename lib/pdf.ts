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

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}

interface Token {
  text: string;
  bold: boolean;
  italic: boolean;
  isSpace: boolean;
}

export async function gerarPdfDeTexto(opts: GerarPdfOpts | string): Promise<Uint8Array> {
  const params: GerarPdfOpts = typeof opts === 'string'
    ? { texto: opts, advogada: emptyAdvogada() }
    : opts;

  const pdf = await PDFDocument.create();
  const fonts: Fonts = {
    regular: await pdf.embedFont(StandardFonts.TimesRoman),
    bold: await pdf.embedFont(StandardFonts.TimesRomanBold),
    italic: await pdf.embedFont(StandardFonts.TimesRomanItalic),
    boldItalic: await pdf.embedFont(StandardFonts.TimesRomanBoldItalic),
  };

  let logoImage: PDFImage | null = null;
  if (params.logoBytes && params.logoBytes.byteLength > 0) {
    logoImage = await embedLogo(pdf, params.logoBytes);
  }

  const headerHeight = computeHeaderHeight(params.advogada, logoImage);
  const contentTop = PAGE[1] - MARGIN_TOP - headerHeight;
  const contentBottom = MARGIN_BOTTOM + LINE_HEIGHT;

  let page = pdf.addPage(PAGE);
  let y = contentTop;
  drawHeader(page, params.advogada, fonts, logoImage);

  const maxWidth = PAGE[0] - MARGIN_X * 2;

  function newPage() {
    page = pdf.addPage(PAGE);
    y = contentTop;
    drawHeader(page, params.advogada, fonts, logoImage);
  }

  const rawLines = params.texto.split('\n');
  for (const raw of rawLines) {
    const isTitle = isAllCapsLine(raw);
    const runs = parseInlineRuns(raw);
    const tokens = runsToTokens(runs);
    if (isTitle) tokens.forEach((t) => (t.bold = true));

    const lines = wrapTokens(tokens, fonts, maxWidth);
    if (lines.length === 0) {
      // Linha em branco
      if (y < contentBottom) newPage();
      y -= LINE_HEIGHT;
      continue;
    }
    for (const lineTokens of lines) {
      if (y < contentBottom) newPage();
      drawTokenLine(page, lineTokens, fonts, MARGIN_X, y);
      y -= LINE_HEIGHT;
    }
  }

  // Footer com numeração
  const allPages = pdf.getPages();
  for (let i = 0; i < allPages.length; i++) {
    const p = allPages[i];
    const txt = `Página ${i + 1} de ${allPages.length}`;
    const w = fonts.regular.widthOfTextAtSize(txt, 9);
    p.drawText(txt, {
      x: PAGE[0] - MARGIN_X - w,
      y: MARGIN_BOTTOM - 24,
      size: 9,
      font: fonts.regular,
      color: rgb(0.4, 0.4, 0.4),
    });
  }

  return await pdf.save();
}

// =====================================================
// Markdown leve: **bold**, *italic*, ***bolditalic***
// =====================================================

interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
}

function parseInlineRuns(text: string): Run[] {
  const runs: Run[] = [];
  let bold = false;
  let italic = false;
  let buf = '';

  const flush = () => {
    if (buf) {
      runs.push({ text: buf, bold, italic });
      buf = '';
    }
  };

  let i = 0;
  while (i < text.length) {
    // Escape: \* ou \** mantém literal
    if (text[i] === '\\' && (text[i + 1] === '*' || text[i + 1] === '_')) {
      buf += text[i + 1];
      i += 2;
      continue;
    }
    if (text.slice(i, i + 2) === '**') {
      flush();
      bold = !bold;
      i += 2;
      continue;
    }
    if (text[i] === '*') {
      flush();
      italic = !italic;
      i += 1;
      continue;
    }
    buf += text[i];
    i++;
  }
  flush();
  return runs;
}

function runsToTokens(runs: Run[]): Token[] {
  const out: Token[] = [];
  for (const r of runs) {
    const parts = r.text.split(/(\s+)/);
    for (const p of parts) {
      if (!p) continue;
      out.push({
        text: p,
        bold: r.bold,
        italic: r.italic,
        isSpace: /^\s+$/.test(p),
      });
    }
  }
  return out;
}

function fontOf(t: Token, fonts: Fonts): PDFFont {
  if (t.bold && t.italic) return fonts.boldItalic;
  if (t.bold) return fonts.bold;
  if (t.italic) return fonts.italic;
  return fonts.regular;
}

function wrapTokens(tokens: Token[], fonts: Fonts, maxWidth: number): Token[][] {
  if (tokens.length === 0) return [];
  const lines: Token[][] = [];
  let current: Token[] = [];
  let currentWidth = 0;

  for (const t of tokens) {
    const w = fontOf(t, fonts).widthOfTextAtSize(t.text, FONT_SIZE);

    if (t.isSpace) {
      if (current.length === 0) continue; // omite espaço no início da linha
      if (currentWidth + w > maxWidth) {
        lines.push(current);
        current = [];
        currentWidth = 0;
      } else {
        current.push(t);
        currentWidth += w;
      }
    } else {
      if (currentWidth + w > maxWidth && current.length > 0) {
        // remove trailing space, se houver
        while (current.length && current[current.length - 1].isSpace) {
          const last = current.pop()!;
          currentWidth -= fontOf(last, fonts).widthOfTextAtSize(last.text, FONT_SIZE);
        }
        lines.push(current);
        current = [];
        currentWidth = 0;
      }
      current.push(t);
      currentWidth += w;
    }
  }

  if (current.length > 0) {
    while (current.length && current[current.length - 1].isSpace) current.pop();
    if (current.length) lines.push(current);
  }
  return lines;
}

function drawTokenLine(page: PDFPage, tokens: Token[], fonts: Fonts, startX: number, y: number) {
  let x = startX;
  for (const t of tokens) {
    const f = fontOf(t, fonts);
    page.drawText(t.text, {
      x,
      y,
      size: FONT_SIZE,
      font: f,
      color: rgb(0, 0, 0),
    });
    x += f.widthOfTextAtSize(t.text, FONT_SIZE);
  }
}

function isAllCapsLine(raw: string): boolean {
  const s = raw.trim();
  if (s.length === 0) return false;
  // Precisa ter pelo menos uma letra
  if (!/[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(s)) return false;
  // Se tem qualquer letra minúscula, não é title
  if (/[a-záéíóúâêôãõç]/.test(s)) return false;
  return true;
}

// =====================================================
// Header / logo
// =====================================================

function emptyAdvogada(): AdvogadaConfig {
  return {
    nome: '', oab: '', uf: '', cpf: '',
    endereco_escritorio: '', telefone_escritorio: '',
    email_escritorio: '', logo_path: '',
  };
}

async function embedLogo(pdf: PDFDocument, bytes: Uint8Array): Promise<PDFImage | null> {
  const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  try {
    if (isPng) return await pdf.embedPng(buf);
    if (isJpg) return await pdf.embedJpg(buf);
    return await pdf.embedPng(buf);
  } catch {
    return null;
  }
}

function computeHeaderHeight(advogada: AdvogadaConfig, logo: PDFImage | null): number {
  const hasContent = !!(advogada.nome || advogada.oab || advogada.endereco_escritorio || logo);
  if (!hasContent) return 0;
  return 90;
}

function drawHeader(
  page: PDFPage,
  advogada: AdvogadaConfig,
  fonts: Fonts,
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
      x: textX, y: textY, size: 12, font: fonts.bold, color: rgb(0, 0, 0),
    });
    textY -= 14;
  }
  const oabLine = advogada.oab ? `OAB/${advogada.uf || '—'} ${advogada.oab}` : '';
  if (oabLine) {
    page.drawText(oabLine, { x: textX, y: textY, size: 10, font: fonts.regular, color: rgb(0.2, 0.2, 0.2) });
    textY -= 12;
  }
  if (advogada.endereco_escritorio) {
    page.drawText(advogada.endereco_escritorio, {
      x: textX, y: textY, size: 9, font: fonts.regular, color: rgb(0.3, 0.3, 0.3),
    });
    textY -= 11;
  }
  const contato = [advogada.telefone_escritorio, advogada.email_escritorio].filter(Boolean).join(' · ');
  if (contato) {
    page.drawText(contato, { x: textX, y: textY, size: 9, font: fonts.regular, color: rgb(0.3, 0.3, 0.3) });
  }

  page.drawLine({
    start: { x: MARGIN_X, y: lineY },
    end: { x: PAGE[0] - MARGIN_X, y: lineY },
    thickness: 0.5,
    color: rgb(0.6, 0.6, 0.6),
  });
}

// =====================================================
// I/O helpers
// =====================================================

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
