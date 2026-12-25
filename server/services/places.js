import * as sci from '../db/sci.js';
import { InvalidRequestError } from './errors.js';

/** What a condominium or an SCI manages: its estates with their number, or its properties. */
export async function getPlaces(container, condo) {
  if (condo.type === 'sci') {
    return (await sci.properties.getAll(condo._id)).map(({ _id, label }) => ({ _id, label }));
  }
  const estates = await container.get('condominium').getAllEstates(condo._id);
  return estates.sort((a, b) => a.num - b.num).map(({ _id, num, type }) => ({ _id, num, type }));
}

/** The objects named by a form have to be the ones of the same condominium or SCI. `stores` has the store of each field. */
export async function checkReferences(container, condo, values, stores = {}) {
  if (values.target && !(await getPlaces(container, condo)).some(({ _id }) => String(_id) === String(values.target))) {
    throw new InvalidRequestError('Unknown estate or property.');
  }
  await container.get('invoice').checkDocument(condo._id, values.document);
  for (const [field, store] of Object.entries(stores)) {
    if (values[field] && !await store.getById(condo._id, sci.toId(values[field]))) {
      throw new InvalidRequestError('Unknown ' + field + '.');
    }
  }
}
