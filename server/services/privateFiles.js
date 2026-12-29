import db, { id } from '../db/connection.js';
import * as sci from '../db/sci.js';
import * as hoas from '../db/hoas.js';
import * as estates from '../db/estates.js';
import { currentOwner, getPeople } from './owners.js';
import { change } from './lock.js';
import { prepareFile } from './files.js';
import { InvalidRequestError } from './errors.js';

// Separate from shared documents, indexing, notifications and drive synchronisation.
const files = db.get('privateFiles');
files.createIndex({ condo: 1, user: 1, target: 1 });
const categories = { property: ['deed', 'energy', 'other'], loan: ['contract', 'schedule', 'other'] };

export function privateFiles(container) {
  const storage = container.get('document');

  // Never infer ownership from management rights or a share in a company.
  async function targets(condo, user) {
    const allowed = { property: new Map(), loan: new Map() };
    if (condo.type !== 'sci') return allowed;
    const sameUser = person => String(person.user) === String(user);
    const properties = await sci.properties.getAll(condo._id);
    let soleOwner = false;
    if (condo.company.regime === 'bic') {
      const holders = (await container.get('sci').getAssociates(condo._id)).filter(person => person.bare + person.usufruct > 0);
      if (holders.length === 1 && sameUser(holders[0])) soleOwner = true;
      if (holders.length <= 1 && !holders[0]?.user) {
        const hoa = await hoas.getById(condo.hoa);
        soleOwner = hoa?.personal === true && String(hoa.owner) === String(user);
      }
    }
    const lots = properties.some(row => row.link) ? await estates.getCurrentlyOwnedEstates(user) : [];
    const owned = new Set(lots.filter(lot => getPeople(currentOwner(lot)).some(sameUser)).map(lot => lot.condo + '/' + lot._id));
    for (const { _id, link, label } of properties) {
      if (link ? owned.has(link.condo + '/' + link.estate) : soleOwner) allowed.property.set(String(_id), label);
    }
    const owns = key => allowed.property.has(String(key));
    const loans = await sci.loans.getAll(condo._id);
    const keys = loans.some(row => row.key) ? await container.get('sharekey').getAll(condo._id) : [];
    const shares = new Map(keys.map(key => [String(key._id), key.shares]));
    for (const loan of loans) {
      let eligible = loan.property ? owns(loan.property) : soleOwner && properties.every(row => owns(row._id));
      if (loan.key) {
        const parts = shares.get(String(loan.key));
        eligible = parts?.length && parts.every(row => owns(row.item));
      }
      if (eligible) allowed.loan.set(String(loan._id), loan.label);
    }
    return allowed;
  }

  async function scope(condo, { reader, kind, itemid }) {
    if (!Object.hasOwn(categories, kind)) return null;
    const allowed = await targets(condo, reader.user);
    if (!allowed[kind].has(itemid)) return null;
    return { condo: condo._id, user: reader.user, kind, target: sci.toId(itemid) };
  }

  async function removeStored(rows) {
    for (const row of rows) await storage.removeFile(row.condo, row.file, row.filetype);
  }

  return {
    async list(condo, { reader }) {
      const allowed = await targets(condo, reader.user);
      const property = [...allowed.property.keys()];
      const loan = [...allowed.loan.keys()];
      const items = await files.find({ condo: condo._id, user: reader.user, target: { $in: [...property, ...loan].map(value => id(value)) } }, {
        projection: { name: 1, kind: 1, target: 1, category: 1, created: 1, filetype: 1 }, sort: { created: -1 }
      });
      const visible = items.filter(item => allowed[item.kind].has(String(item.target)));
      return { property, loan, items: visible.map(item => ({ ...item, targetLabel: allowed[item.kind].get(String(item.target)) })) };
    },

    async add(condo, params) {
      const match = await scope(condo, params);
      if (!match) return null;
      const name = typeof params.body.name === 'string' && params.body.name.trim();
      const category = params.body.category;
      if (!name || name.length > 150 || !categories[match.kind].includes(category) || !params.file?.buffer) {
        throw new InvalidRequestError('Invalid attachment.');
      }
      const { content, filetype } = await prepareFile(params.file.buffer);
      const file = await storage.writeFile(condo._id, content, filetype);
      try {
        return await change(condo._id, async () => {
          if (!await scope(condo, params)) throw new InvalidRequestError('The attachment target changed.');
          const item = { _id: id(), name, category, filetype, created: new Date(), kind: match.kind, target: match.target };
          await files.insert({ ...item, ...match, file });
          return item;
        });
      } catch (error) {
        await storage.removeFile(condo._id, file, filetype);
        throw error;
      }
    },

    async download(condo, params) {
      const match = await scope(condo, params);
      if (!match) return null;
      const item = await files.findOne({ ...match, _id: sci.toId(params.fileid) });
      return item && { filetype: item.filetype, volatile: true, content: await storage.readFile(condo._id, item.file, item.filetype) };
    },

    async remove(condo, params) {
      const match = await scope(condo, params);
      if (!match) return null;
      const filter = { ...match, _id: sci.toId(params.fileid) };
      const row = await files.findOne(filter);
      if (!row) return null;
      await removeStored([row]);
      return files.remove(filter);
    },

    // Only delete the files after the normal property / loan checks and transaction succeed.
    async removeParent(condo, kind, target, remove) {
      const { result, rows } = await change(condo._id, async () => {
        const result = await remove();
        if (!result.deleted) return { result, rows: [] };
        const filter = { condo: condo._id, kind, target };
        const rows = await files.find(filter);
        await files.remove(filter);
        return { result, rows };
      });
      await removeStored(rows);
      return result;
    }
  };
}
