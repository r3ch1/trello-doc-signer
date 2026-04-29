import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { invoke } from '@tauri-apps/api/core';

export async function gerarPdfDeTexto(texto: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const fontBold = await pdf.embedFont(StandardFonts.TimesRomanBold);

  const pageSize: [number, number] = [595.28, 841.89]; // A4
  const margin = 56;
  const fontSize = 12;
  const lineHeight = 16;

  const maxWidth = pageSize[0] - margin * 2;

  function wrapLine(line: string, f = font): string[] {
    if (!line.trim()) return [''];
    const words = line.split(/\s+/);
    const out: string[] = [];
    let current = '';
    for (const w of words) {
      const test = current ? current + ' ' + w : w;
      if (f.widthOfTextAtSize(test, fontSize) > maxWidth) {
        if (current) out.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) out.push(current);
    return out;
  }

  let page = pdf.addPage(pageSize);
  let y = pageSize[1] - margin;

  const rawLines = texto.split('\n');
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    // Linhas inteiramente em maiúsculas tratamos como título (negrito)
    const isTitle = raw.trim().length > 0 && raw === raw.toUpperCase() && /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(raw);
    const f = isTitle ? fontBold : font;

    const wrapped = wrapLine(raw, f);
    for (const segment of wrapped) {
      if (y < margin + lineHeight) {
        page = pdf.addPage(pageSize);
        y = pageSize[1] - margin;
      }
      page.drawText(segment, {
        x: margin,
        y,
        size: fontSize,
        font: f,
        color: rgb(0, 0, 0),
      });
      y -= lineHeight;
    }
  }

  return await pdf.save();
}

export async function salvarPdf(filename: string, bytes: Uint8Array): Promise<string> {
  const arr = Array.from(bytes);
  return await invoke<string>('write_pdf_file', { filename, bytes: arr });
}
