// node scripts/oll.js Base_OP_2025_Nationale.csv
// Réseau des Observatoires locaux des loyers, résultats nationaux 2025.
// https://www.data.gouv.fr/datasets/resultats-nationaux-des-observatoires-locaux-des-loyers
import { readFile, writeFile } from 'node:fs/promises';

const file = new TextDecoder('windows-1252').decode(await readFile(process.argv[2]));
const areas = new Map();
for (const line of file.split(/\r?\n/).slice(1)) {
  const [observer, year, name, zone, housing, period, tenure, rooms, , , median] = line.split(';');
  if (!name || zone || period || tenure || rooms || !median) continue;
  const type = { Appartement: 'flat', Maison: 'house', '': 'all' }[housing];
  const value = Number(median.replace(',', '.'));
  if (!type || !(value > 0)) continue;
  const row = areas.get(name) || { name, year, department: observer.slice(1, 3).replace(/^2[AB]$/, '20') };
  row[type] = value;
  areas.set(name, row);
}
if (areas.size < 40 || !areas.get('Eurométropole de Strasbourg')?.flat) throw new Error('Unexpected OLL file');
await writeFile(new URL('../modules/loyers/areas.json', import.meta.url), JSON.stringify([...areas.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr')), null, 2) + '\n');
