import { createHash, randomUUID } from 'node:crypto';
import db from '../db/connection.js';
import { leases, rentcalls } from '../db/sci.js';
import { cleanName } from './DriveService.js';
import { InvalidRequestError } from './errors.js';

const accounts = db.get('vaultaccounts');
const deposits = db.get('vaultdeposits');
accounts.createIndex({ owner: 1 });
accounts.createIndex({ lease: 1 });
deposits.createIndex({ account: 1, date: -1 });
const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const invalid = () => { throw new InvalidRequestError('Invalid vault request.'); };

export default class VaultService {
  constructor(container) {
    this.container = container;
  }

  async recipients({ condo, lease, owner }) {
    if (owner) {
      const user = await this.container.get('user').getById(owner);
      return user?.state === 'active' ? [user.contact.email] : [];
    }
    const current = await leases.getById(condo, lease);
    return [...new Set(current?.tenants.map(({ email }) => email).filter(Boolean) || [])];
  }

  async files({ condo, lease, owner }) {
    if (owner) {
      const { documents } = await this.container.get('drive').getDocuments({ condo: owner, level: 'user', shared: true, personal: true }, { filetype: 'pdf' });
      return documents;
    }
    const calls = await rentcalls.getAll(condo, { lease, type: 'rent', receipt: { $exists: true } });
    const docs = await db.get('documents').find({ condo, _id: { $in: calls.map(call => call.receipt) }, filetype: 'pdf' });
    return docs.map(doc => ({ ...doc, category: 'receipt' }));
  }

  async view(scope, body, actor) {
    const provider = await this.container.get('module').getFirst('vault');
    if (!provider) return { enabled: false };
    const emails = await this.recipients(scope);
    const types = scope.lease ? ['receipt'] : ['contracts', 'condominium_rules', 'sketches', 'immatriculation', 'diagnostics', 'general_assemblies', 'rentals', 'taxes', 'misc', 'fundraisings'];
    const result = { enabled: true, emails, types, name: provider.name };
    if (!emails.length) return result;
    if (body?.action && !body.email && scope.lease) invalid();
    const email = body?.email ?? emails[0];
    if (!emails.includes(email)) invalid();
    const partner = provider.account();
    const _id = digest(provider.id, partner, scope.owner, scope.lease, email);
    let account = await accounts.findOne({ _id });
    const action = body?.action;
    if (action === 'enrol' && !account) {
      if (body.consent !== true) invalid();
      const record = { _id, ...scope, partner, provider: provider.id, member: randomUUID(), actor, created: new Date(), rules: [] };
      if (!(await accounts.insertIfMissing({ _id }, record)).inserted) invalid();
      try {
        await provider.enrol(record.member, email);
      } catch (error) {
        await accounts.remove({ _id });
        throw error;
      }
      account = record;
    }
    if (!account) return { ...result, email };
    if (action === 'check') {
      const active = await provider.active(account.member);
      if (!active) account.rules = [];
      await accounts.update({ _id }, { $set: active ? { active } : { active, rules: [] } });
      account.active = active;
    }
    if (action === 'rules') {
      if (!Array.isArray(body.types) || !body.types.every(type => types.includes(type)) || (!account.active && body.types.length)) invalid();
      account.rules = [...new Set(body.types)].map(type => account.rules.find(rule => rule.type === type) || { type, since: new Date() });
      await accounts.update({ _id }, { $set: { rules: account.rules, changedBy: actor } });
    }
    const docs = account.active ? await this.files(scope) : [];
    if (action === 'send') {
      const doc = docs.find(item => String(item._id) === body.document);
      if (!doc || !await provider.active(account.member)) invalid();
      await this.send(provider, account, doc, actor);
    }
    const history = await deposits.find({ account: _id }, { sort: { date: -1 }, projection: { actor: 0, account: 0 } });
    const files = docs.map(({ _id, name, category, created }) => ({ _id, name, category, created }));
    return { ...result, email, enrolled: true, active: !!account.active, rules: account.rules.map(rule => rule.type), history, files, error: account.error };
  }

  async send(provider, account, doc, actor) {
    const _id = digest(account._id, doc._id);
    const entry = { _id, account: account._id, document: doc._id, date: new Date(), name: doc.name, actor, state: 'pending' };
    // Only retry a definite refusal, manually. An interrupted deposit may already have arrived.
    if (!(await deposits.insertIfMissing({ _id }, entry)).inserted) {
      if (!actor || !(await deposits.update({ _id, state: 'failed' }, { $set: { state: 'pending', actor, date: entry.date }, $unset: { status: '' } })).matched) return;
    }
    let started = false;
    let changes;
    try {
      const bytes = await this.container.get('document').readFile(doc.condo, doc._id, 'pdf');
      if (provider.account() !== account.partner) invalid();
      started = true;
      await provider.deposit(account.member, cleanName(doc.name), bytes);
      changes = { state: 'sent' };
    } catch (error) {
      const status = error.httpStatus;
      changes = { state: !started || (status >= 400 && status < 500 && status !== 408) ? 'failed' : 'unknown', status };
    }
    await deposits.update({ _id }, { $set: changes });
  }

  async runAll() {
    const provider = await this.container.get('module').getFirst('vault');
    if (!provider) return;
    for (const account of await accounts.find({ provider: provider.id, partner: provider.account(), active: true, 'rules.0': { $exists: true } })) {
      const { _id, owner, lease, member, partner } = account;
      try {
        const valid = (await this.recipients(account)).some(email => digest(provider.id, partner, owner, lease, email) === _id);
        if (!valid || !await provider.active(member)) {
          await accounts.update({ _id }, { $set: { active: false, rules: [] } });
          continue;
        }
        const sent = new Set((await deposits.find({ account: _id })).map(item => String(item.document)));
        for (const doc of await this.files(account)) {
          if (sent.has(String(doc._id))) continue;
          if (account.rules.some(rule => rule.type === doc.category && doc.created >= rule.since)) {
            if (!await accounts.findOne({ _id, active: true, rules: account.rules })) break;
            await this.send(provider, account, doc);
          }
        }
        await accounts.update({ _id }, { $unset: { error: '' } });
      } catch {
        await accounts.update({ _id }, { $set: { error: true } });
      }
    }
  }

  async forget(scope) {
    for (const account of await accounts.find(scope)) {
      await deposits.remove({ account: account._id });
      await accounts.remove({ _id: account._id });
    }
  }

  async export(owner) {
    const vaults = await accounts.find({ owner }, { projection: { provider: 1, active: 1, rules: 1, created: 1 } });
    return Promise.all(vaults.map(async ({ _id, ...vault }) => ({
      ...vault, history: await deposits.find({ account: _id }, { projection: { account: 0, actor: 0 } })
    })));
  }
}
