import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PDFDocument, rgb, StandardFonts } from '@cantoo/pdf-lib';
import { RuleError } from '../errors.js';

const WIDTH = 595;
const HEIGHT = 842;
const MARGIN = 45;
const BOX = 104;
const FIELD = { width: 220, height: 78 };
const BLUE = rgb(0.098, 0.463, 0.824);
const GREY = rgb(0.38, 0.38, 0.38);
const LINE = rgb(0.78, 0.78, 0.78);
const LOGO = new URL('../../emails/logo.png', import.meta.url);
const LETTERS = { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ı: 'i' };

export const hash = (content) => createHash('sha256').update(content).digest('hex');

/** The fonts which are in every reader do not have all the letters. */
function toKnown(font, value) {
  const known = new Set(font.getCharacterSet());
  const has = (letter) => known.has(letter.codePointAt(0));
  return [...String(value ?? '').replace(/\s+/g, ' ')].map((letter) => {
    if (has(letter)) {
      return letter;
    }
    const plain = LETTERS[letter] || letter.normalize('NFD').replace(/\p{M}/gu, '');
    return plain && [...plain].every(has) ? plain : '?';
  }).join('');
}

export function toLines(font, value, size, width) {
  const lines = [''];
  for (const word of toKnown(font, value).split(' ')) {
    const next = lines.at(-1) ? lines.at(-1) + ' ' + word : word;
    if (font.widthOfTextAtSize(next, size) <= width) {
      lines[lines.length - 1] = next;
      continue;
    }
    if (lines.at(-1)) {
      lines.push('');
    }
    // A word longer than the line, such as a fingerprint
    for (const letter of word) {
      if (font.widthOfTextAtSize(lines.at(-1) + letter, size) > width) {
        lines.push('');
      }
      lines[lines.length - 1] += letter;
    }
  }
  return lines;
}

/** A file which is protected, or already signed by somebody else, cannot have another page. */
export async function openPDF(content) {
  if (content.includes('/ByteRange')) {
    throw new RuleError('signature_signed', 'This document already has a signature.');
  }
  return PDFDocument.load(content).catch(() => {
    throw new RuleError('signature_file', 'This document is protected or not valid: it cannot be signed.');
  });
}

/**
 * Add the page of the signatures at the end of a document. Each signer has { title, lines, image }. Returns the new `content`, and the `places` where
 * the signatures go, from the top left corner of their page: a provider fills them in.
 */
export async function addSignaturePages(content, { title, name, details, signers, notice }) {
  const document = await openPDF(content);
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const logo = await document.embedPng(await readFile(LOGO));
  const places = [];
  let page;
  let top;
  const write = (value, { font = regular, size = 9, x = MARGIN, width = WIDTH - 2 * MARGIN, color = rgb(0.13, 0.13, 0.13), space = 1.35, max = 20 } = {}) => {
    for (const line of toLines(font, value, size, width).slice(0, max)) {
      top += size * space;
      page.drawText(line, { x, y: HEIGHT - top, size, font, color });
    }
  };
  const addPage = () => {
    page = document.addPage([WIDTH, HEIGHT]);
    const scale = logo.scale(30 / logo.height);
    page.drawImage(logo, { x: MARGIN, y: HEIGHT - 32 - scale.height, ...scale });
    page.drawRectangle({ x: MARGIN, y: HEIGHT - 72, width: WIDTH - 2 * MARGIN, height: 1.5, color: BLUE });
    top = 84;
  };
  addPage();
  write(title, { font: bold, size: 18 });
  top += 4;
  write(name, { font: bold, size: 11, max: 3 });
  top += 4;
  details.forEach((line) => write(line, { size: 8.5, color: GREY, max: 3 }));
  top += 12;
  for (const { title: role, lines, image } of signers) {
    if (top + BOX > HEIGHT - 60) {
      addPage();
    }
    const start = top;
    const x = WIDTH - MARGIN - FIELD.width - 8;
    page.drawRectangle({ x: MARGIN, y: HEIGHT - start - BOX + 8, width: WIDTH - 2 * MARGIN, height: BOX - 8, borderColor: LINE, borderWidth: 0.7 });
    page.drawRectangle({ x, y: HEIGHT - start - 9 - FIELD.height, ...FIELD, color: rgb(0.965, 0.965, 0.965) });
    places.push({ page: document.getPageCount(), x: Math.round(x), y: Math.round(start + 9), ...FIELD });
    if (image) {
      const drawn = await document.embedPng(image);
      const scale = drawn.scale(Math.min((FIELD.width - 16) / drawn.width, (FIELD.height - 12) / drawn.height, 1));
      page.drawImage(drawn, { x: x + (FIELD.width - scale.width) / 2, y: HEIGHT - start - 9 - (FIELD.height + scale.height) / 2, ...scale });
    }
    top = start + 6;
    const width = x - MARGIN - 20;
    write(role, { font: bold, size: 10.5, x: MARGIN + 9, width, max: 2 });
    top += 2;
    lines.filter(Boolean).forEach((line) => write(line, { size: 8.5, x: MARGIN + 9, width, max: 2 }));
    top = start + BOX;
  }
  if (top > HEIGHT - 110) {
    addPage();
  }
  top += 6;
  write(notice, { size: 8, color: GREY });
  // Without compressed tables, which the seal does not know
  return { content: Buffer.from(await document.save({ useObjectStreams: false })), places };
}
