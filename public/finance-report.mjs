import { financeReportSummary } from './finances.mjs';

export const calcMime = 'application/vnd.oasis.opendocument.spreadsheet-flat-xml';
const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const xml = value => String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g,
  character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]);

function reportRows(report) {
  const rows = [];
  function bookings(group, depth) {
    for (const [row, cents] of group.bookings) {
      rows.push({ depth, label: row.date.split('-').reverse().join('.') + ' · ' + (row.party || row.type || 'Buchung'),
        description: [row.purpose, row.comment].filter(Boolean).join(' · '), cents });
    }
  }
  for (const direction of report) {
    rows.push({ depth: 0, label: direction.name, heading: true });
    for (const group of direction.groups) {
      rows.push({ depth: 1, label: group.name, heading: true });
      bookings(group, 2);
      for (const child of group.children) {
        rows.push({ depth: 2, label: child.name, heading: true });
        bookings(child, 3);
        rows.push({ depth: 2, label: 'Summe ' + child.name, cents: child.cents });
      }
      rows.push({ depth: 1, label: 'Summe ' + group.name, cents: group.cents });
    }
    rows.push({ depth: 0, label: 'Summe ' + direction.name, heading: true, cents: direction.cents });
  }
  rows.push({ depth: 0, label: 'Gesamtübersicht', heading: true });
  rows.push(...financeReportSummary(report).map(entry => ({ ...entry, depth: 0, heading: true })));
  return rows;
}

export function financeCalc(report, title, selection) {
  const textCell = (value, style = '') => '<table:table-cell office:value-type="string"'
    + (style ? ' table:style-name="' + style + '"' : '') + '><text:p>' + xml(value) + '</text:p></table:table-cell>';
  const spreadsheetRow = cells => '<table:table-row>' + cells.join('') + '</table:table-row>';
  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
 xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
 office:mimetype="application/vnd.oasis.opendocument.spreadsheet" office:version="1.3">
<office:automatic-styles>
 <style:style style:name="Heading" style:family="table-cell"><style:text-properties fo:font-weight="bold"/></style:style>
 <style:style style:name="Wrap" style:family="table-cell"><style:table-cell-properties fo:wrap-option="wrap"/></style:style>
 ${['10cm', '13cm', '3cm'].map((width, index) => `<style:style style:name="Col${index}" style:family="table-column">
  <style:table-column-properties style:column-width="${width}"/></style:style>`).join('')}
</office:automatic-styles>
<office:body><office:spreadsheet><table:table table:name="Finanzen">
${[0, 1, 2].map(index => `<table:table-column table:style-name="Col${index}"/>`).join('')}
${spreadsheetRow([textCell(title, 'Heading')])}
${spreadsheetRow([textCell(selection, 'Wrap')])}
${spreadsheetRow(['Kategorie / Buchung', 'Verwendungszweck und Kommentar', 'Betrag (EUR)'].map(value => textCell(value, 'Heading')))}
${reportRows(report).map(row => spreadsheetRow([
  textCell('  '.repeat(row.depth) + row.label, row.heading ? 'Heading' : 'Wrap'),
  textCell(row.description ?? '', 'Wrap'),
  row.cents === undefined ? '<table:table-cell/>' : `<table:table-cell office:value-type="float" office:value="${row.cents / 100}"><text:p>${row.cents / 100}</text:p></table:table-cell>`,
])).join('')}
</table:table></office:spreadsheet></office:body></office:document>`;
}

export async function financePdf(pdfLib, report, title, selection) {
  const document = await pdfLib.PDFDocument.create();
  const regular = await document.embedFont(pdfLib.StandardFonts.Helvetica);
  const bold = await document.embedFont(pdfLib.StandardFonts.HelveticaBold);
  const supported = new Set(regular.getCharacterSet());
  const clean = value => Array.from(value.replace(/\s+/g, ' '), char => supported.has(char.codePointAt(0)) ? char : '?').join('');
  document.setTitle(title);
  const [width, height] = pdfLib.PageSizes.A4;
  const margin = 38;
  let page;
  let y;
  function startPage() {
    page = document.addPage([width, height]);
    y = height - margin;
    page.drawText(clean(title), { x: margin, y, font: bold, size: 15 });
    page.drawText(String(document.getPageCount()), { x: width - margin - 12, y: 22, font: regular, size: 8 });
    y -= 26;
  }
  function line(text, x, font, size, maxWidth, amount = '') {
    const lines = pdfLib.breakTextIntoLines(clean(text), [' ', ''], maxWidth, value => font.widthOfTextAtSize(value, size));
    for (const [index, value] of lines.entries()) {
      if (y < margin) startPage();
      page.drawText(value, { x, y, font, size });
      if (index === 0 && amount) {
        page.drawText(amount, { x: width - margin - font.widthOfTextAtSize(amount, size), y, font, size });
      }
      y -= size + 5;
    }
  }
  startPage();
  line(selection, margin, regular, 9, width - 2 * margin);
  y -= 9;
  for (const row of reportRows(report)) {
    const x = margin + 13 * row.depth;
    line(row.label, x, row.heading ? bold : regular, row.heading ? 11 : 9, width - margin - x - 95,
      row.cents === undefined ? '' : euro.format(row.cents / 100));
    if (row.description) line(row.description, x, regular, 8, width - margin - x - 95);
    if (!row.depth) y -= 4;
  }
  return document.save();
}
