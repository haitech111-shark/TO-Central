import { overviewColumns } from './planner.mjs';

export async function makeOverviewPdf(pdfLib, plan, collectionTitle) {
  const { PDFDocument, StandardFonts, rgb } = pdfLib;
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(font.getCharacterSet());
  const songs = new Map(plan.songs.map(song => [song.id, song]));
  const colors = {
    singer: rgb(.68, .13, .14),
    other: rgb(.08, .08, .08),
    review: rgb(.47, .29, 0),
  };
  const green = rgb(.13, .27, .20);
  const width = 595.28;
  const height = 841.89;
  const margin = 30;
  const gap = 14;
  const top = collectionTitle ? 94 : 78;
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
      page.drawText('Rot: Sängerin   Schwarz: Keyboard / andere   Braun: Gesang prüfen',
        { x: margin, y: height - 54, font, size: 8, color: green });
      if (collectionTitle) {
        const title = [...collectionTitle].map(char => supported.has(char.codePointAt(0)) ? char : '?').join('');
        page.drawText(title, { x: margin, y: height - 70, font: bold, size: 9, color: green, maxWidth: width - 2 * margin });
      }
    }
    y = height - top;
  }

  function wrap(text, typeface, size, indent = 0) {
    const characters = [...text].map(char => supported.has(char.codePointAt(0)) ? char : '?');
    const lines = [];
    let remaining = characters.join('');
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
    const rows = set.entries.map((entry, index) => {
      const song = songs.get(entry.songId);
      const lines = wrap(`${index + 1}. ${song.title}`, font, 9);
      const comment = wrap(song.comment?.trim().replace(/\s+/g, ' ') ?? '', font, 7, 9);
      return { lines, comment, color: colors[song.vocal], height: lines.length * 12 + comment.length * 10 };
    });
    return {
      set, heading, rows,
      blockHeight: heading.length * 13 + rows.reduce((sum, row) => sum + row.height, 0),
    };
  });
  const columns = overviewColumns(blocks);
  const starts = new Set(columns.slice(1).map(blocks => blocks[0]));
  const fits = columns.every(blocks => blocks.reduce((sum, block) => sum + block.blockHeight + 13, 0)
    <= height - top - margin);

  nextColumn();
  for (const block of blocks) {
    const { set, heading, rows, blockHeight } = block;
    if (fits && starts.has(block)) nextColumn();
    if ((blockHeight <= height - top - margin && y - blockHeight < margin)
      || y - heading.length * 13 - (rows[0]?.height ?? 0) < margin) nextColumn();
    draw(heading, bold, 10, green);
    for (const row of rows) {
      if (y - row.height < margin) {
        nextColumn();
        draw(wrap(set.title + ' (Fortsetzung)', bold, 10), bold, 10, green);
      }
      draw(row.lines, font, 9, row.color);
      draw(row.comment, font, 7, green, 9);
    }
    y -= 13;
  }
  return document.save();
}
