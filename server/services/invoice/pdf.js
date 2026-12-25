import { extractTextItems, getDocumentProxy, renderPageAsImage } from 'unpdf';
import { RuleError } from '../errors.js';

const MAX_PAGES = 10;
const WIDTH = 1700; // Of the picture of a page, in pixels

/** Run a task with a PDF, which is closed at the end. */
export async function usePDF(content, task) {
  const pdf = await getDocumentProxy(new Uint8Array(content)).catch(() => {
    throw new RuleError('invoice_pdf', 'This PDF is damaged, or needs a password.');
  });
  try {
    return await task(pdf);
  } finally {
    await pdf.cleanup().catch(() => {});
  }
}

/** The text of a page, with what is at the same height on the same line. */
function toLines(items) {
  const rows = [];
  for (const item of items.filter(({ str }) => str.trim()).sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && row.y - item.y < Math.max(2, 0.5 * Math.min(row.size, item.fontSize))) {
      row.items.push(item);
    } else {
      rows.push({ y: item.y, size: item.fontSize, items: [item] });
    }
  }
  return rows.map((row) => {
    let end;
    return row.items.sort((a, b) => a.x - b.x).reduce((line, { str, x, width, fontSize }) => {
      const gap = end === undefined ? 0 : x - end;
      end = x + width;
      return line + (gap > 2 * fontSize ? '    ' : (gap > 0.15 * fontSize ? ' ' : '')) + str;
    }, '');
  }).join('\n');
}

export async function readPages(pdf) {
  const { items } = await extractTextItems(pdf, { pages: Array.from({ length: Math.min(pdf.numPages, MAX_PAGES) }, (_, index) => index + 1) });
  return items.map(toLines).join('\n');
}

/** The totals are often on the last page. */
export async function drawPages(pdf) {
  const images = [];
  for (const number of new Set([1, 2, pdf.numPages].filter((page) => page <= pdf.numPages))) {
    const { width, height } = (await pdf.getPage(number)).getViewport({ scale: 1 });
    // A page can have any size
    const scale = Math.min(WIDTH / width, 1.5 * WIDTH / height);
    images.push(Buffer.from(await renderPageAsImage(pdf, number, { canvasImport: () => import('@napi-rs/canvas'), scale })));
  }
  return images;
}
