import { randomBytes } from 'node:crypto';
import Joi from 'joi';
import { saveRule, socialRules, activeRule, nextSlot, publicMessage } from './socialRules.js';
import db from '../db/connection.js';
import { publicationAccounts, rentalListing } from './agencyProviders.js';
import { ensure, validate } from './agencyRules.js';
import { subscribed } from './subscriptions.js';
import { runAlone } from './lock.js';

const posts = db.get('agencysocial');
posts.createIndex({ hoa: 1, listing: 1, provider: 1 }, { unique: true });
posts.createIndex({ state: 1, due: 1 });
const schema = Joi.object({
  provider: Joi.string().pattern(/^[a-z][a-z0-9]{0,49}$/).required(),
  action: Joi.string().valid('review', 'send', 'schedule', 'approve', 'cancel', 'remove', 'removed').required(),
  text: Joi.string().trim().max(3000), photo: Joi.string().uri({ scheme: ['https'] }).max(1500),
  due: Joi.string().isoDate().pattern(/Z$/), revision: Joi.string().hex().length(32),
  destination: Joi.string().pattern(/^[0-9]{1,32}$/)
});

export async function socialPosts(query) {
  return posts.find(query, { projection: { _id: 0, listing: 1, provider: 1, state: 1, due: 1, revision: 1,
    automatic: 1, history: 1, text: 1, photo: 1, destination: 1, remote: 1, updated: 1 } });
}

function change(state, extra = {}) {
  const updated = new Date();
  const event = { state, updated, ...(extra.remote && { remote: extra.remote }), ...(extra.due && { due: extra.due }) };
  return { $set: { state, updated, ...extra }, $push: { history: event } };
}

export async function socialSettings(ctx, body) {
  ensure(ctx.owner && ctx.write);
  return runAlone('listings:' + ctx.hoa._id, async () => {
    const current = await db.get('agencysettings').findOne({ _id: ctx.hoa._id, 'settings.activities': 'letting' });
    ensure(current);
    const accounts = await publicationAccounts(ctx);
    return db.transaction(async () => {
      const result = await saveRule(ctx, accounts, body);
      await posts.updateAll({ hoa: ctx.hoa._id, provider: result.provider, automatic: true,
        state: { $in: ['review', 'scheduled'] } }, change('cancelled'));
      return result;
    });
  });
}

async function network(ctx, provider) {
  const account = (await publicationAccounts(ctx)).find(a => a.module.id === provider && a.module.social && !a.module.manual);
  ensure(account?.connected);
  return { module: account.module, credentials: await account.credentials(), connected: account.connected };
}

function unchanged(post, target) {
  return target.credentials.account === post.destination && +target.connected === +post.connected;
}

// A timeout after sending can mean the post is already public. Never resend automatically.
async function send(post, target) {
  const query = { hoa: post.hoa, listing: post.listing, provider: post.provider, revision: post.revision };
  ensure((await posts.update({ ...query, state: post.state }, change('sending'))).matched);
  try {
    const result = await target.module.publish(target.credentials, post);
    ensure(result?.id);
    await posts.update(query, change('published', { remote: String(result.id) }));
    return { state: 'published' };
  } catch {
    await posts.update(query, change('verify'));
    return { state: 'verify' };
  }
}

async function removeRemote(post, target) {
  const query = { hoa: post.hoa, listing: post.listing, provider: post.provider, revision: post.revision };
  ensure(post.remote && target.module.remove && post.destination === target.credentials.account);
  ensure((await posts.update({ ...query, state: post.state }, change('removing'))).matched);
  let removed = false;
  try {
    removed = await target.module.remove(target.credentials, post.remote);
  } catch {
    // Deletion can also have an uncertain result. Require human verification.
  }
  const state = removed ? 'removed' : 'manualRemoval';
  await posts.update(query, change(state));
  return { state };
}

export async function socialAction(ctx, listing, body) {
  const { action, provider, due, revision, text, photo, destination } = validate(schema, body);
  const query = { hoa: ctx.hoa._id, listing: listing._id, provider };
  const current = await posts.findOne(query);
  ensure(current?.revision === revision, 'Actualisez la liste des publications.');
  if (action === 'remove' || action === 'removed') {
    ensure(['published', 'manualRemoval', 'retiring'].includes(current?.state));
    if (action === 'remove') return removeRemote(current, await network(ctx, provider));
    await posts.update(query, change('removed'));
    return { state: 'removed' };
  }
  if (action === 'cancel') {
    ensure(['review', 'scheduled', 'verify', 'blocked'].includes(current?.state));
    await posts.update(query, change('cancelled'));
    return { state: 'cancelled' };
  }
  ensure(rentalListing(listing) && listing.stage === 'open');
  const target = await network(ctx, provider);
  const updated = new Date();
  const when = due && new Date(due);
  ensure(!due || when > updated && ['schedule', 'approve'].includes(action));
  ensure(action !== 'schedule' || when);
  const state = action === 'review' ? 'review' : when ? 'scheduled' : 'ready';
  const post = { ...query, condo: listing.condo, owner: ctx.hoa.owner, updated, state, connected: target.connected,
    automatic: false, revision: randomBytes(16).toString('hex'), ...(when && { due: when }) };
  if (action === 'approve') {
    ensure(current?.state === 'review' && unchanged(current, target) && !text && !photo);
    if (current.automatic) ensure(listing.exports?.listingexport && (!current.bookingToken || current.bookingToken === listing.bookingToken));
    Object.assign(post, { text: current.text, photo: current.photo, destination: current.destination,
      automatic: !!current.automatic, bookingToken: current.bookingToken });
  } else {
    ensure(!current || current.state === 'cancelled');
    ensure(destination === target.credentials.account && text && text.length <= target.module.limit);
    if (target.module.image) {
      ensure(photo);
      const url = new URL(photo);
      ensure(url.protocol === 'https:' && !url.username && !url.password);
    } else ensure(!photo);
    Object.assign(post, { text, photo, destination });
  }
  await posts.update(query, { ...change(state, post), ...(!when && { $unset: { due: '' } }) }, { upsert: true });
  return state === 'ready' ? send(post, target) : { state, revision: post.revision };
}

export async function retireListing(listing, closed) {
  const query = { hoa: listing.hoa, listing: listing._id };
  if (!closed) query.automatic = true;
  await posts.updateAll({ ...query, state: { $in: ['review', 'scheduled', 'blocked'] } }, change('cancelled'));
  if (!closed) return;
  const rules = await socialRules({ hoa: { _id: listing.hoa } });
  for (const post of await posts.find({ ...query, state: 'published' })) {
    const rule = rules[post.provider];
    const automatic = rule?.remove && rule.destination === post.destination && +rule.connected === +post.connected &&
      String(rule.owner) === String(post.owner);
    await posts.update({ _id: post._id }, automatic ? change('retiring', { due: new Date() }) : change('manualRemoval'));
  }
}

// Called inside the main feed transaction. Nothing is transmitted until it commits.
export async function stageSocial(ctx, listing, source, channels) {
  const immediate = [];
  for (const account of channels) {
    const { rule, credentials, module, connected } = account;
    const provider = module.id;
    const query = { hoa: listing.hoa, listing: listing._id, provider };
    const previous = await posts.findOne(query);
    if (previous && (!previous.automatic || !['review', 'scheduled', 'cancelled', 'blocked'].includes(previous.state))) continue;
    if (previous?.state === 'cancelled' && listing.exports?.listingexport) continue;
    const message = publicMessage(listing, source, rule, credentials.template);
    ensure(message.text && message.text.length <= module.limit, module.name + ' · Texte trop long ou vide.');
    ensure(!module.image || message.photo, module.name + ' · Photo publique requise.');
    if (message.photo) {
      const url = new URL(message.photo);
      ensure(url.protocol === 'https:' && !url.username && !url.password);
    }
    const now = new Date();
    const due = rule.mode === 'scheduled' ? nextSlot(rule.time, now) : now;
    const state = rule.mode === 'review' ? 'review' : 'scheduled';
    const post = { ...query, ...message, automatic: true, destination: credentials.account, connected,
      owner: ctx.hoa.owner, condo: listing.condo, revision: randomBytes(16).toString('hex'), state, due };
    await posts.update(query, { ...change(state, post), $unset: Object.fromEntries(
      ['bookingToken', 'photo'].filter(k => !post[k]).map(k => [k, ''])) }, { upsert: true });
    if (rule.mode === 'automatic') immediate.push({ post, target: account });
  }
  return immediate;
}

export async function socialTargets(ctx) {
  const rules = await socialRules(ctx);
  if (!Object.values(rules).some(rule => rule.mode !== 'manual')) return [];
  const targets = [];
  for (const account of await publicationAccounts(ctx)) {
    if (!account.module.social || account.module.manual) continue;
    const credentials = await account.credentials();
    const rule = activeRule(ctx, rules, account, credentials.account);
    if (rule.mode !== 'manual') targets.push({ module: account.module, credentials, connected: account.connected, rule });
  }
  return targets;
}

export async function publishStaged(immediate) {
  for (const { post, target } of immediate) await send(post, target);
}

export async function processSocial(container) {
  // A process may have stopped between recording the attempt and receiving a response.
  await posts.updateAll({ state: { $in: ['ready', 'sending'] }, updated: { $lt: new Date(Date.now() - 15 * 60000) } },
    change('verify'));
  await posts.updateAll({ state: 'removing', updated: { $lt: new Date(Date.now() - 15 * 60000) } }, change('manualRemoval'));
  const due = await posts.find({ state: { $in: ['scheduled', 'retiring'] }, due: { $lte: new Date() } }, { sort: { due: 1 }, limit: 100 });
  for (const post of due) {
    await runAlone('listings:' + post.hoa, async () => {
      const query = { _id: post._id, revision: post.revision, state: post.state };
      if (!await posts.findOne(query)) return;
      let target;
      try {
        const hoa = await db.get('hoas').findOne({ _id: post.hoa, profile: 'professional', owner: post.owner });
        ensure(hoa && await subscribed(post.hoa, true));
        if (post.state === 'retiring') {
          const rule = (await socialRules({ hoa }))[post.provider];
          target = await network({ container, hoa }, post.provider);
          ensure(rule?.remove && unchanged(post, target) && +rule.connected === +target.connected);
          return await removeRemote(post, target);
        }
        ensure(await db.get('agencysettings').findOne({ _id: post.hoa, 'settings.activities': 'letting' }));
        ensure(await db.get('condominiums').findOne({ _id: post.condo, hoa: post.hoa, archived: { $exists: false } }));
        const listing = await db.get('agencyrecords').findOne({ _id: post.listing, hoa: post.hoa, condo: post.condo, stage: 'open' });
        ensure(listing && rentalListing(listing));
        if (post.automatic) ensure(listing.exports?.listingexport && (!post.bookingToken || post.bookingToken === listing.bookingToken));
        target = await network({ container, hoa }, post.provider);
        ensure(unchanged(post, target));
      } catch {
        await posts.update(query, change(post.state === 'retiring' ? 'manualRemoval' : 'blocked'));
        return;
      }
      await send(post, target);
    });
  }
}
