import { markingId, markings, overviewColumns, setDurationLabel } from './planner.mjs';

export async function makeOverviewPdf(pdfLib, plan, collectionTitle) {
  const { PDFDocument, StandardFonts, rgb } = pdfLib;
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(font.getCharacterSet());
  const songs = new Map(plan.songs.map(song => [song.id, song]));
  const palette = markings(plan);
  const colors = new Map(palette.map(item => [item.id, rgb(...item.color.slice(1).match(/../g)
    .map(channel => Number.parseInt(channel, 16) / 255))]));
  const pdfText = text => [...text].map(char => supported.has(char.codePointAt(0)) ? char : '?').join('');
  const green = rgb(.13, .27, .20);
  const width = 595.28;
  const height = 841.89;
  const margin = 30;
  const gap = 14;
  let legendX = margin;
  let legendY = 54;
  const legend = palette.map(item => {
    const text = pdfText(item.label);
    const space = font.widthOfTextAtSize(text, 8) + 17;
    if (legendX + space > width - margin) {
      legendX = margin;
      legendY += 12;
    }
    const position = { text, x: legendX, y: height - legendY, color: colors.get(item.id) };
    legendX += space;
    return position;
  });
  const top = legendY + (collectionTitle ? 40 : 24);
  const columnCount = Math.max(1, overviewColumns(plan.sets).length);
  const columnWidth = (width - 2 * margin - (columnCount - 1) * gap) / columnCount;
  let page;
  let column = columnCount - 1;
  let y = 0;

  function nextColumn() {
    column = (column + 1) % columnCount;
    if (column === 0) {
      page = document.addPage([width, height]);
      page.drawText('Törn On!  /  Setübersicht', { x: margin, y: height - 38, font: bold, size: 18, color: green });
      for (const { text, x, y, color } of legend) {
        page.drawRectangle({ x, y: y + 1, width: 5, height: 5, color });
        page.drawText(text, { x: x + 8, y, font, size: 8, color });
      }
      if (collectionTitle) {
        page.drawText(pdfText(collectionTitle), { x: margin, y: height - legendY - 16, font: bold, size: 9, color: green, maxWidth: width - 2 * margin });
      }
    }
    y = height - top;
  }

  function wrap(text, typeface, size, indent = 0) {
    const lines = [];
    let remaining = pdfText(text);
    while (remaining) {
      let end = remaining.length;
      while (typeface.widthOfTextAtSize(remaining.slice(0, end), size) > columnWidth - 10 - indent) end--;
      if (end < remaining.length && remaining.lastIndexOf(' ', end) > 0) end = remaining.lastIndexOf(' ', end);
      lines.push(remaining.slice(0, end));
      remaining = remaining.slice(end).trimStart();
    }
    return lines;
  }

  function draw(lines, typeface, size, color, indent = 0) {
    const x = margin + column * (columnWidth + gap) + 4 + indent;
    for (const line of lines) {
      page.drawText(line, { x, y, font: typeface, size, color });
      y -= size + 3;
    }
  }

  const blocks = plan.sets.map(set => {
    const heading = wrap(set.title, bold, 10);
    const duration = wrap(setDurationLabel(set, songs), bold, 8);
    const rows = set.entries.map((entry, index) => {
      const song = songs.get(entry.songId);
      const lines = wrap(`${index + 1}. ${song.title}`, font, 9);
      const comment = wrap(song.comment?.trim().replace(/\s+/g, ' ') ?? '', font, 7, 9);
      return { lines, comment, color: colors.get(markingId(song)), height: lines.length * 12 + comment.length * 10 };
    });
    return {
      set, heading, rows, duration,
      blockHeight: heading.length * 13 + rows.reduce((sum, row) => sum + row.height, 0) + duration.length * 11,
    };
  });
  const columns = overviewColumns(blocks);
  const starts = new Set(columns.slice(1).map(blocks => blocks[0]));
  const fits = columns.every(blocks => blocks.reduce((sum, block) => sum + block.blockHeight + 13, 0)
    <= height - top - margin);

  nextColumn();
  for (const block of blocks) {
    const { set, heading, rows, duration, blockHeight } = block;
    const durationHeight = duration.length * 11;
    if (fits && starts.has(block)) nextColumn();
    if ((blockHeight <= height - top - margin && y - blockHeight < margin)
      || y - heading.length * 13 - (rows[0]?.height ?? 0) - (rows.length <= 1 ? durationHeight : 0) < margin) nextColumn();
    draw(heading, bold, 10, green);
    for (const [index, row] of rows.entries()) {
      if (y - row.height - (index === rows.length - 1 ? durationHeight : 0) < margin) {
        nextColumn();
        draw(wrap(set.title + ' (Fortsetzung)', bold, 10), bold, 10, green);
      }
      draw(row.lines, font, 9, row.color);
      draw(row.comment, font, 7, green, 9);
    }
    draw(duration, bold, 8, green);
    y -= 13;
  }
  return document.save();
}
