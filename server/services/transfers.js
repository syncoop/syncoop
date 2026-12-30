import db, { id } from '../db/connection.js';
import config from '../config.js';
import { RuleError } from './errors.js';
import { allocate, policy } from './subscriptions.js';

const requests = db.get('organisationTransfers');
const entities = db.get('condominiums');
const organisations = db.get('hoas');
requests.createIndex({ condo: 1 }, { unique: true, partialFilterExpression: { state: 'pending' } });
requests.createIndex({ target: 1, state: 1 });

function check(valid) {
  if (!valid) throw new RuleError('transfer_unavailable', 'Check the organisation and transfer status.');
}

export async function pendingTransfers(user) {
  const owned = await organisations.find({ owner: id(user._id), ...(!user.secured && { twofactor: { $ne: true } }) });
  const ids = owned.map(row => row._id);
  const rows = await requests.find({ state: 'pending', $or: [{ source: { $in: ids } }, { target: { $in: ids } }] });
  return rows.map(({ _id, source, target, condo, name, from }) => ({ _id, source, target, condo, name, from }));
}

// Keep the entity id and all its data. Organisation credentials and memberships stay local.
async function move(row, target, user) {
  check(String(target.owner) === String(user._id));
  if (target.twofactor && !user.secured) throw new RuleError('twofactor_required', 'Two-step sign-in required.');
  if (target.processing?.version !== config.legal.processing) throw new RuleError('processing_required', 'Processing agreement required.');
  check(!(await policy(target)).suspended);
  await allocate(target._id, 'entities', async () => {
    const result = await entities.update({ _id: row.condo, hoa: row.source, archived: { $exists: false } }, { $set: { hoa: target._id } });
    check(result.modified);
  });
}

export function requestTransfer(source, user, { condo, target }) {
  return db.transaction(async () => {
    const entity = await entities.findOne({ _id: id(String(condo)), hoa: source._id, archived: { $exists: false } });
    const destination = await organisations.findOne({ _id: id(String(target)) });
    check(entity && destination && !destination._id.equals(source._id));
    check(!await requests.findOne({ condo: entity._id, state: 'pending' }));
    const immediate = String(destination.owner) === String(user._id);
    const row = { condo: entity._id, name: entity.name, source: source._id, from: source.name, target: destination._id,
      actor: source.owner, created: new Date(), state: immediate ? 'accepted' : 'pending' };
    if (immediate) await move(row, destination, user);
    await requests.insert(row);
    return { state: row.state };
  });
}

export function decideTransfer(hoa, user, request, state) {
  return db.transaction(async () => {
    check(['accepted', 'declined', 'cancelled'].includes(state));
    const query = { _id: id(request), state: 'pending', [state === 'cancelled' ? 'source' : 'target']: hoa._id };
    const row = await requests.findOne(query);
    check(row);
    if (state === 'accepted') {
      check(await organisations.findOne({ _id: row.source, owner: row.actor }));
      await move(row, hoa, user);
    }
    check((await requests.update(query, { $set: { state, decided: new Date(), by: hoa.owner } })).modified);
    return { state };
  });
}
