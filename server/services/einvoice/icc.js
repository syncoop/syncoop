/**
 * Smallest ICC profile of the sRGB colours, version 2: the PDF/A files need one. The primary colours are adapted to the D50 white, as the format asks.
 */
const GAMMA = 2.2;
const WHITE = [0.9642, 1, 0.8249];
const COLOURS = { rXYZ: [0.4361, 0.2225, 0.0139], gXYZ: [0.3851, 0.7169, 0.0971], bXYZ: [0.1431, 0.0606, 0.7141] };
const HEADER = 128;

const toFixed = (value) => {
  const buffer = Buffer.alloc(4);
  buffer.writeInt32BE(Math.round(value * 65536));
  return buffer;
};
const toXYZ = (values) => Buffer.concat([Buffer.from('XYZ \0\0\0\0', 'latin1'), ...values.map(toFixed)]);
const pad = (buffer) => Buffer.concat([buffer, Buffer.alloc((4 - buffer.length % 4) % 4)]);

function toCurve(gamma) {
  const buffer = Buffer.alloc(14);
  buffer.write('curv', 'latin1');
  buffer.writeUInt32BE(1, 8);
  buffer.writeUInt16BE(Math.round(gamma * 256), 12);
  return buffer;
}

/** Without the names for Unicode and for old Macintosh, which are empty. */
function toDescription(text) {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(text.length + 1);
  return Buffer.concat([Buffer.from('desc\0\0\0\0', 'latin1'), size, Buffer.from(text + '\0', 'latin1'), Buffer.alloc(78)]);
}

export function createProfile() {
  const curve = toCurve(GAMMA);
  const tags = Object.entries({
    desc: toDescription('sRGB'), cprt: Buffer.from('text\0\0\0\0No copyright, use freely\0', 'latin1'), wtpt: toXYZ(WHITE), ...Object.fromEntries(Object.entries(COLOURS).map(([key, values]) => [key, toXYZ(values)])),
    rTRC: curve, gTRC: curve, bTRC: curve
  });
  const table = Buffer.alloc(4 + 12 * tags.length);
  table.writeUInt32BE(tags.length);
  const contents = [];
  let offset = HEADER + table.length;
  tags.forEach(([key, content], index) => {
    table.write(key, 4 + 12 * index, 'latin1');
    table.writeUInt32BE(offset, 8 + 12 * index);
    table.writeUInt32BE(content.length, 12 + 12 * index);
    contents.push(pad(content));
    offset += contents.at(-1).length;
  });
  const header = Buffer.alloc(HEADER);
  header.writeUInt32BE(offset);
  header.writeUInt32BE(0x02100000, 8);
  header.write('mntrRGB XYZ ', 12, 'latin1');
  [2026, 1, 1].forEach((value, index) => header.writeUInt16BE(value, 24 + 2 * index));
  header.write('acsp', 36, 'latin1');
  WHITE.forEach((value, index) => toFixed(value).copy(header, 68 + 4 * index));
  return Buffer.concat([header, table, ...contents]);
}
