import { createCanvas } from '@napi-rs/canvas';

/** Page of an invoice, as a picture: [text, x, y, size] */
export function drawInvoice(lines, type = 'image/png') {
  const canvas = createCanvas(1240, 1754);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#111';
  for (const [text, x, y, size = 26] of lines) {
    context.font = size + 'px Arial, "Liberation Sans", sans-serif';
    context.fillText(text, x, y);
  }
  return canvas.toBuffer(type);
}

/** PDF with lines of text, a picture (JPEG, 1240 x 1754) or an attached file. */
export function createInvoicePDF({ lines = [], image, xml, name = 'factur-x.xml' } = {}) {
  const objects = [];
  const add = (header, stream = undefined) => objects.push(stream === undefined ? Buffer.from(header) : Buffer.concat([Buffer.from(header.replace(/>>$/, '/Length ' + stream.length + ' >>') + '\nstream\n'), stream, Buffer.from('\nendstream')]));
  const content = image ? 'q 595 0 0 842 0 0 cm /I Do Q' : lines.map((line, index) => 'BT /F1 12 Tf 50 ' + (780 - 20 * index) + ' Td (' + line.replace(/[()\\]/g, '\\$&') + ') Tj ET').join('\n');
  add('<< /Type /Catalog /Pages 2 0 R ' + (xml ? '/Names << /EmbeddedFiles << /Names [(' + name + ') 7 0 R] >> >> ' : '') + '>>');
  add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /XObject << ' + (image ? '/I 6 0 R ' : '') + '>> >> >>');
  add('<< >>', Buffer.from(content, 'latin1'));
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  if (image) {
    add('<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode >>', image);
  } else {
    add('null');
  }
  if (xml) {
    add('<< /Type /Filespec /F (' + name + ') /UF (' + name + ') /EF << /F 8 0 R >> >>');
    add('<< /Type /EmbeddedFile >>', Buffer.from(xml));
  }
  let pdf = Buffer.from('%PDF-1.7\n');
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf = Buffer.concat([pdf, Buffer.from((index + 1) + ' 0 obj\n'), object, Buffer.from('\nendobj\n')]);
    return offset;
  });
  return Buffer.concat([pdf, Buffer.from('xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n' + offsets.map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF\n')]);
}
