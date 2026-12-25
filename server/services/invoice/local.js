import { readText } from './fields.js';
import { prepareImage } from './image.js';
import { recognize } from './ocr.js';
import { drawPages, readPages, usePDF } from './pdf.js';

const count = ({ missing }) => missing.length;

/** The phone does not always know which way is up: the other ones are tried when nothing is found. */
async function readPicture(getImages, own) {
  let best;
  for (const turns of [0, 1, 3, 2]) {
    const fields = readText(await recognize(await getImages(turns)), own);
    if (!best || count(fields) < count(best)) {
      best = fields;
    }
    if (fields.total || fields.number) {
      break;
    }
  }
  return { source: 'photo', fields: best };
}

/** On this server, for free: the text of the document, or the characters of its picture. Nothing is sent. */
export default {
  external: false,
  async read({ content, type }, own) {
    if (type !== 'pdf') {
      return readPicture(async (turns) => [await prepareImage(content, turns)], own);
    }
    return usePDF(content, async (pdf) => {
      const found = { source: 'text', fields: readText(await readPages(pdf), own) };
      // A scan has no text, or only the one of a stamp
      if (found.fields.total || found.fields.number) {
        return found;
      }
      const pages = await drawPages(pdf);
      const seen = await readPicture((turns) => (turns ? Promise.all(pages.map((page) => prepareImage(page, turns))) : pages), own);
      return count(seen.fields) < count(found.fields) ? seen : found;
    });
  }
};
