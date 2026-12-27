import readXlsxFile from 'read-excel-file/node';
import { decode, readCsv } from './bankformats.js';
import { RuleError } from './errors.js';

const toText = (cell) => (cell === null || cell === undefined ? '' : (cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell).trim()));

/** Lines of a CSV file, or of the first sheet of an Excel one, as texts. */
export async function readRows(buffer) {
  if (buffer.subarray(0, 2).toString('latin1') !== 'PK') {
    return readCsv(decode(buffer));
  }
  const result = await readXlsxFile(buffer).catch((error) => {
    throw Object.assign(new RuleError('import_file', 'The spreadsheet cannot be read.'), { cause: error });
  });
  const rows = Array.isArray(result[0]) ? result : result[0]?.data || [];
  return rows.map((row) => row.map(toText)).filter((row) => row.some((cell) => cell !== ''));
}
