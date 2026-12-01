/** Clinic-branded A4 PDFs: lab reports, consent forms, prescriptions, invoices, summaries. */
import PDFDocument from 'pdfkit';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readFile, fileExists } from './files.js';
import { showDateTime, nowIso } from './dates.js';

const require = createRequire(import.meta.url);
const font = (pkg, rel) => path.join(path.dirname(require.resolve(`@expo-google-fonts/${pkg}/package.json`)), rel);
const FONTS = {
  latin: font('noto-sans', '400Regular/NotoSans_400Regular.ttf'),
  latinB: font('noto-sans', '700Bold/NotoSans_700Bold.ttf'),
  tamil: font('noto-sans-tamil', '400Regular/NotoSansTamil_400Regular.ttf'),
  tamilB: font('noto-sans-tamil', '700Bold/NotoSansTamil_700Bold.ttf')
};
const TAMIL = /[஀-௿]/;

/**
 * Build a PDF and resolve to a Buffer. `blocks` is a list of:
 *  { h: 'Heading' } | { p: 'text' } | { kv: [[k, v]] } | { list: ['..'] } |
 *  { table: { head: [], rows: [[]], widths: [] } } | { signature: { image, caption } } | { lines: ['label'] }
 */
export function renderPdf({ clinic, title, subtitle = '', blocks, footer = '' }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true, info: { Title: title, Author: clinic.name } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const W = doc.page.width - 100;
    const use = (text, bold = false, size = 10.5) => doc.font(FONTS[`${TAMIL.test(String(text)) ? 'tamil' : 'latin'}${bold ? 'B' : ''}`]).fontSize(size);
    const write = (text, { bold, size, color = '#0E1E27', ...opts } = {}) => { use(text, bold, size).fillColor(color).text(String(text), 50, doc.y, { width: W, lineGap: 2, ...opts }); };
    const room = (h) => { if (doc.y + h > doc.page.height - 80) doc.addPage(); };

    let x = 50;
    if (clinic.logo_path && ['image/png', 'image/jpeg'].includes(clinic.logo_mime) && fileExists(clinic.logo_path)) {
      try { doc.image(readFile(clinic.logo_path), 50, 46, { fit: [54, 54] }); x = 116; } catch { /* unreadable logo: skip */ }
    }
    use(clinic.name, true, 17).fillColor('#0E1E27').text(clinic.name, x, 50, { width: W - (x - 50) });
    const contact = [clinic.address, clinic.phone].filter(Boolean).join('  ·  ');
    if (contact) use(contact, false, 9).fillColor('#4A5D67').text(contact, x, doc.y + 2, { width: W - (x - 50) });
    doc.y = Math.max(doc.y, 100) + 8;
    doc.moveTo(50, doc.y).lineTo(50 + W, doc.y).lineWidth(1).strokeColor('#0E1E27').stroke();
    doc.y += 14;
    write(title, { bold: true, size: 15 });
    if (subtitle) write(subtitle, { size: 9.5, color: '#4A5D67' });
    doc.y += 8;

    for (const b of blocks) {
      if (b.h) { room(50); doc.y += 8; write(b.h, { bold: true, size: 11.5 }); doc.y += 2; }
      else if (b.p) { room(30); write(b.p); doc.y += 4; }
      else if (b.list) for (const li of b.list) { room(20); write(`•  ${li}`, { indent: 0 }); }
      else if (b.kv) {
        for (const [k, v] of b.kv) {
          room(20);
          const y = doc.y;
          use(k).fillColor('#4A5D67').text(String(k), 50, y, { width: 150 });
          const kEnd = doc.y;
          use(v).fillColor('#0E1E27').text(String(v ?? ''), 205, y, { width: W - 155 });
          doc.y = Math.max(doc.y, kEnd) + 2;
        }
      } else if (b.table) {
        const { head, rows, widths } = b.table;
        const draw = (cells, bold) => {
          room(24);
          const y = doc.y; let cx = 50; let bottom = y;
          cells.forEach((cell, i) => {
            const w = widths[i] * W;
            use(cell, bold, 9.5).fillColor('#0E1E27').text(String(cell ?? ''), cx, y, { width: w - 8, align: i && i === cells.length - 1 ? 'right' : 'left' });
            bottom = Math.max(bottom, doc.y); cx += w;
          });
          doc.moveTo(50, bottom + 3).lineTo(50 + W, bottom + 3).lineWidth(0.5).strokeColor('#C5D1D6').stroke();
          doc.y = bottom + 7;
        };
        draw(head, true); rows.forEach((r) => draw(r, false));
      } else if (b.signature) {
        room(120); doc.y += 10;
        const y = doc.y;
        doc.image(b.signature.image, 50, y, { fit: [220, 80] });
        doc.y = y + 84;
        doc.moveTo(50, doc.y).lineTo(290, doc.y).lineWidth(0.8).strokeColor('#0E1E27').stroke();
        doc.y += 5; write(b.signature.caption, { size: 9.5 });
      } else if (b.lines) {
        for (const label of b.lines) {
          room(60); doc.y += 30;
          doc.moveTo(50, doc.y).lineTo(310, doc.y).lineWidth(0.8).strokeColor('#0E1E27').stroke();
          doc.y += 5; write(label, { size: 9.5 });
        }
      }
    }

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      const bottom = doc.page.margins.bottom; doc.page.margins.bottom = 0; // footer sits in the margin
      const line = `${footer ? `${footer}  ·  ` : ''}Generated ${showDateTime(nowIso())}  ·  Page ${i + 1} of ${range.count}`;
      use(line, false, 8).fillColor('#4A5D67').text(line, 50, doc.page.height - 42, { width: W, align: 'center', lineBreak: false });
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}
