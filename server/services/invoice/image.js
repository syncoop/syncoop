import { createCanvas, loadImage } from '@napi-rs/canvas';
import { RuleError } from '../errors.js';

const MAX_PIXELS = 60000000;
const MAX_SIDE = 2400; // Enough to read a page
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

/** What a file really is, whatever its name says. */
export function getType(content) {
  if (content?.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'pdf';
  }
  if (content?.subarray(0, 4).equals(PNG)) {
    return 'png';
  }
  return content?.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'jpeg' : undefined;
}

/** Size written in the file: a small file can hide a picture which would fill the memory. */
export function getSize(content, type = getType(content)) {
  if (type === 'png' && content.length > 24) {
    return { width: content.readUInt32BE(16), height: content.readUInt32BE(20) };
  }
  for (let offset = 2; type === 'jpeg' && offset + 9 < content.length;) {
    const marker = content[offset + 1];
    if (content[offset] !== 0xff) {
      break;
    }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: content.readUInt16BE(offset + 5), width: content.readUInt16BE(offset + 7) };
    }
    offset += marker === 0xff ? 1 : 2 + content.readUInt16BE(offset + 2);
  }
  return undefined;
}

export function checkImage(content) {
  const size = getSize(content);
  if (!size || !(size.width > 0 && size.height > 0) || size.width * size.height > MAX_PIXELS) {
    throw new RuleError('invoice_photo', 'This photo is too large, or damaged.');
  }
}

/** A photo which is ready to be read: the right way up, not larger than needed, and without what the phone wrote in it, such as the place. `turns` are quarters of a turn. */
export async function prepareImage(content, turns = 0, side = MAX_SIDE, type = 'image/jpeg') {
  checkImage(content);
  const image = await loadImage(content).catch(() => {
    throw new RuleError('invoice_photo', 'This photo is too large, or damaged.');
  });
  const scale = Math.min(1, side / Math.max(image.width, image.height));
  const [width, height] = [Math.round(image.width * scale), Math.round(image.height * scale)];
  const canvas = turns % 2 ? createCanvas(height, width) : createCanvas(width, height);
  const context = canvas.getContext('2d');
  if (type === 'image/jpeg') {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(turns * Math.PI / 2);
  context.drawImage(image, -width / 2, -height / 2, width, height);
  return type === 'image/jpeg' ? canvas.toBuffer(type, 90) : canvas.toBuffer(type);
}
