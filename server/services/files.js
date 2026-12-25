import { RuleError } from './errors.js';
import { getType, prepareImage } from './invoice/image.js';

/** Files that the users can add. The name and the type given by the browser can be anything: only the content counts. */
export const MIME = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet'
};

/** The names of the files of a ZIP archive are not compressed. */
function getOfficeType(content) {
  if (!content?.subarray(0, 4).equals(Buffer.from('PK\x03\x04', 'latin1')) || content.includes('vbaProject.bin')) {
    return undefined;
  }
  const start = content.subarray(30, 130).toString('latin1');
  if (start.startsWith('mimetype')) {
    return ['ods', 'odt'].find((type) => start.startsWith('mimetype' + MIME[type]));
  }
  if (!content.includes('[Content_Types].xml')) {
    return undefined;
  }
  return (content.includes('word/document.xml') && 'docx') || (content.includes('xl/workbook.xml') && 'xlsx') || undefined;
}

/** Returns { content, filetype }. A photo loses what the phone wrote in it, such as the place. */
export async function prepareFile(content, accepted = Object.keys(MIME)) {
  const type = getType(content);
  const filetype = type ? { pdf: 'pdf', png: 'jpg', jpeg: 'jpg' }[type] : getOfficeType(content);
  if (!filetype || !accepted.includes(filetype)) {
    throw new RuleError('file_type', 'This type of file is not accepted.');
  }
  return { content: filetype === 'jpg' ? await prepareImage(content) : content, filetype };
}
