// node scripts/insee-areas.js <UU2020_au_01-01-2026.xlsx>
// INSEE, Base des unités urbaines 2020, géographie 2026, Licence Ouverte 2.0.
// https://www.insee.fr/fr/information/4802589
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import read from 'read-excel-file/node';
import { cityKey } from '../modules/notairesinsee/area.js';

const sheets = await read(process.argv[2]);
const rows = name => sheets.find(sheet => sheet.sheet === name).data.slice(6);
const sizes = new Map(rows('UU2020').map(([id, , size]) => [id, size]));
const cities = new Map();
for (const [, name, unit, , , status, department] of rows('Composition_communale')) {
  if (!department || department.length !== 2) continue;
  const key = department.replace(/^2[AB]$/, '20') + cityKey(name);
  const large = sizes.get(unit) >= 3;
  const group = !large ? 'small' : status === 'B' ? 'suburb' : status === 'C' ? 'centre' : 'urban';
  const metro = { '00759': 'marseille', '00760': 'lyon', '59702': 'lille' }[unit];
  const value = metro ? metro + '/' + group : group;
  // Never guess between two towns with the same normalized name and different classes.
  cities.set(key, cities.has(key) && cities.get(key) !== value ? null : value);
}
if (cities.size < 30000 || cities.get('67strasbourg') !== 'centre' || cities.get('69lyon') !== 'lyon/centre') {
  throw new Error('Unexpected INSEE workbook structure.');
}
await writeFile(new URL('../modules/notairesinsee/areas.json.gz', import.meta.url), gzipSync(JSON.stringify(Object.fromEntries(cities))));
