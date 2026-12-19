export interface PdfBarItem {
  label: string;
  value: number;
  valueText: string;
  colorRgb?: [number, number, number];
}

export interface PdfLine {
  text: string;
  size?: number;
  bold?: boolean;
  spacingAfter?: number;
  colorRgb?: [number, number, number];
  barChart?: PdfBarItem[];
}

function escapePdfText(input: string): string {
  // Normalize to ASCII-safe printable characters for standard Helvetica Type1 font
  const normalized = input
    .replace(/₹/g, 'INR ')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/•/g, '*')
    .replace(/[^\x20-\x7E]/g, ' ');
  return normalized.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildPdfBuffer(lines: PdfLine[]): Buffer {
  const pageWidth = 595; // A4
  const pageHeight = 842;
  const marginX = 48;
  const topY = 795;
  const bottomY = 52;

  const pages: string[][] = [[]];
  let currentPage = pages[0];
  let cursorY = topY;

  for (const item of lines) {
    if (item.barChart && item.barChart.length > 0) {
      const maxVal = Math.max(...item.barChart.map((b) => Math.abs(b.value)), 1);
      const barAreaX = marginX + 165;
      const barMaxW = 240;
      const rowH = 16;

      if (item.text) {
        if (cursorY - 14 < bottomY) {
          currentPage = [];
          pages.push(currentPage);
          cursorY = topY;
        }
        currentPage.push(
          `BT /F2 10 Tf 0.08 0.33 0.18 rg 1 0 0 1 ${marginX} ${cursorY} Tm (${escapePdfText(item.text)}) Tj 0 0 0 rg ET`
        );
        cursorY -= 15;
      }

      for (const bar of item.barChart) {
        if (cursorY - rowH < bottomY) {
          currentPage = [];
          pages.push(currentPage);
          cursorY = topY;
        }
        const shortLabel = bar.label.length > 26 ? `${bar.label.slice(0, 24)}..` : bar.label;
        const width = Math.max(4, Math.round((Math.abs(bar.value) / maxVal) * barMaxW));
        const [r, g, b] = bar.colorRgb || [0.08, 0.5, 0.24];
        currentPage.push(
          `BT /F1 8.5 Tf 0.15 0.15 0.15 rg 1 0 0 1 ${marginX} ${cursorY} Tm (${escapePdfText(shortLabel)}) Tj ET`
        );
        currentPage.push(`${r} ${g} ${b} rg ${barAreaX} ${cursorY - 1} ${width} 9 re f 0 0 0 rg`);
        currentPage.push(
          `BT /F1 8.5 Tf 0.15 0.15 0.15 rg 1 0 0 1 ${barAreaX + width + 6} ${cursorY} Tm (${escapePdfText(bar.valueText)}) Tj ET`
        );
        cursorY -= rowH;
      }
      cursorY -= item.spacingAfter ?? 6;
      continue;
    }

    const fontSize = item.size ?? 10;
    const lineHeight = Math.round(fontSize * 1.45);
    const maxChars = Math.max(40, Math.floor((pageWidth - marginX * 2) / (fontSize * 0.52)));
    const wrapped = wrapText(item.text, maxChars);

    for (const wLine of wrapped) {
      if (cursorY - lineHeight < bottomY) {
        currentPage = [];
        pages.push(currentPage);
        cursorY = topY;
      }
      const fontName = item.bold ? '/F2' : '/F1';
      const [cr, cg, cb] = item.colorRgb || [0, 0, 0];
      currentPage.push(
        `BT ${fontName} ${fontSize} Tf ${cr} ${cg} ${cb} rg 1 0 0 1 ${marginX} ${cursorY} Tm (${escapePdfText(wLine)}) Tj 0 0 0 rg ET`
      );
      cursorY -= lineHeight;
    }

    cursorY -= item.spacingAfter ?? 2;
  }

  // Build PDF objects:
  // 1 = Catalog, 2 = Pages, 3 = F1 (Helvetica), 4 = F2 (Helvetica-Bold), then page+content pairs
  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageObjIds: number[] = [];
  const startId = 5;
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(startId + i * 2);
  }

  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`
  );
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  pages.forEach((cmds, idx) => {
    const pageId = startId + idx * 2;
    const contentId = pageId + 1;
    const streamBody = cmds.join('\n');
    const streamLen = Buffer.byteLength(streamBody, 'utf8');

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${streamLen} >>\nstream\n${streamBody}\nendstream\nendobj\n`
    );
  });

  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let byteOffset = Buffer.byteLength(chunks[0], 'utf8');

  for (const obj of objects) {
    offsets.push(byteOffset);
    chunks.push(obj);
    byteOffset += Buffer.byteLength(obj, 'utf8');
  }

  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(xref, trailer);

  return Buffer.from(chunks.join(''), 'utf8');
}
