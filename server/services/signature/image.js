import { createCanvas, loadImage } from '@napi-rs/canvas';
import { RuleError } from '../errors.js';

const PREFIX = 'data:image/png;base64,';
const MAX_BYTES = 70000;
const MAX_SIZE = 1600;
const MIN_DOTS = 40; // Less is a click, not a signature

const invalid = () => new RuleError('signature_image', 'The signature is missing or not valid.');

/** A signature drawn in the browser, drawn again here: nothing else than its dots is kept. Returns a PNG file. */
export async function readSignature(value) {
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) {
    throw invalid();
  }
  const content = Buffer.from(value.slice(PREFIX.length), 'base64');
  // The size is read before the picture is decoded
  if (content.length < 33 || content.length > MAX_BYTES || content.subarray(1, 4).toString('latin1') !== 'PNG' || content.readUInt32BE(16) > MAX_SIZE || content.readUInt32BE(20) > MAX_SIZE) {
    throw invalid();
  }
  const image = await loadImage(content).catch(() => {
    throw invalid();
  });
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  let [left, top, right, bottom, dots] = [image.width, image.height, 0, 0, 0];
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] > 60) {
      const position = (index - 3) / 4;
      const x = position % image.width;
      const y = Math.floor(position / image.width);
      [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
      dots++;
    }
  }
  if (dots < MIN_DOTS) {
    throw invalid();
  }
  // Without the empty space around it
  const result = createCanvas(right - left + 1, bottom - top + 1);
  result.getContext('2d').drawImage(canvas, -left, -top);
  return result.encode('png');
}
