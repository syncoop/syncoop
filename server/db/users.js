import Joi from 'joi';
import { notificationKeys } from '../services/notificationPreferences.js';
import db from './connection.js';
import * as models from './models.js';
import config from '../config.js';

const users = db.get('users');

// Only the first 72 bytes would be used
const pwdschema = Joi.string().required().min(config.passwordMin).max(72, 'utf8');
const emailschema = Joi.string().email().required();
const stateschema = Joi.string().valid('active', 'unconfirmed', 'blocked').required();
const notificationentry = Joi.object().keys({
  enabled: Joi.boolean().required(),
  email: Joi.boolean()
});
const pubschema = Joi.object().keys({
  username: Joi.string().pattern(/^[\p{L}0-9._-]+$/u).min(3).max(30).required(),
  contact: models.contact.fork(['email'], (s) => s.required()),
  language: Joi.string(),
  notifications: Joi.object().keys(Object.fromEntries(notificationKeys.map(key => [key, notificationentry])))
});
// An administrator can update a user who did not fill the address yet
const restschema = pubschema.keys({
  contact: models.contact.keys({
    address: Joi.alternatives(Joi.object().max(0), models.address)
  }).fork(['email'], (s) => s.required()),
  state: stateschema,
  roles: Joi.array().items(Joi.string().valid('ROLE_USER', 'ROLE_ADMIN')).required()
});
const schema = restschema.keys({
  password: pwdschema,
  created: Joi.date().required(),
  terms: Joi.object().keys({ version: Joi.string().required(), date: Joi.date().required() }), // Accepted terms of use
  salt: Joi.string(),
  confirmcode: Joi.string(),
  confirmexpire: Joi.date()
});

// Never returned unless explicitly requested: the confirmation code allows to reset the password
const adminProjection = {
  visitedTours: 0, password: 0, salt: 0, confirmcode: 0, confirmexpire: 0, 'newemail.code': 0, 'twofactor.secret': 0, 'twofactor.counter': 0, 'twofactor.recovery': 0, 'twofactor.code': 0
};
const secretfields = { ...adminProjection, lastSignIn: 0 };

// Only the first tab to add this tour should open it automatically.
export async function visitTour(userid, tour) {
  const result = await users.update({ _id: userid, visitedTours: { $ne: tour } }, { $addToSet: { visitedTours: tour } });
  return result.modified === 1;
}

export function recordSignIn(userid) {
  return users.update({ _id: userid }, { $currentDate: { lastSignIn: true } });
}

// The sessions opened before are not valid anymore
const closeSessions = { $inc: { sessionversion: 1 } };

users.createIndex('username', { unique: true });
users.createIndex('contact.email', { unique: true });
users.createIndex( { 'contact.email': 'text', 'contact.firstname': 'text', 'contact.lastname': 'text' });

function getAll(offset, limit, criteria) {
  let query = (criteria) ? { $text: { $search: criteria } } : { };
  return users.count(query).then((count) => {
    return users.find(query, { projection: adminProjection, skip: offset, limit: limit }).then((results) => {
      return {
        totalDocs: count,
        docs: results
      };
    });
  });
}

function getByUsernameOrEmail(username, secrets = false) {
  // An object would be a query
  if (typeof username !== 'string') {
    return Promise.resolve(null);
  }
  // This is safe because @ character is not allowed on username
  return users.findOne({ $or: [ { username: username }, { 'contact.email': username } ] }, (!secrets) ? { projection: secretfields } : undefined);
}

function getById(userid, secrets = false) {
  return users.findOne({ _id: userid }, (!secrets) ? { projection: secretfields } : undefined);
}

function getByIds(userids) {
  return users.find({ _id: { $in: userids } }, { projection: secretfields });
}

function create(user) {
  const result = schema.validate(user);
  if (result.error == null) {
    user.contact.address = {};
    return users.insert(user);
  } else {
    return Promise.reject(result.error);
  }
}

// A partial profile update (including one from an older client) must not erase other topics.
function profileFields({ notifications, ...fields }) {
  for (const [key, settings] of Object.entries(notifications || {})) fields['notifications.' + key] = settings;
  return fields;
}

function update (username, user) {
  const result = pubschema.fork(['username', 'contact'], (s) => s.optional()).validate(user);
  if (result.error == null) {
    return users.update({ username: username }, { $set: profileFields(result.value) });
  } else {
    return Promise.reject(result.error);
  }
}

function updateById (userid, user) {
  const result = restschema.validate(user);
  if (result.error == null) {
    // Even an administrator who is already logged in must lose a role at once
    return users.update({ _id: userid }, { $set: profileFields(result.value), ...(user.state !== 'active' && closeSessions) });
  } else {
    return Promise.reject(result.error);
  }
}

/** To be used on the password itself, before it is hashed. */
function validatePassword(password) {
  const result = pwdschema.validate(password);
  return (result.error == null) ? Promise.resolve() : Promise.reject(result.error);
}

/** The password is already hashed. */
function updatePassword(username, password) {
  // A confirmation code, or a new email address, cannot be used anymore once the password changed
  return users.update({ username: username }, { $set: { password }, $unset: { confirmcode: '', confirmexpire: '', newemail: '' }, ...closeSessions });
}

function validateEmail(email) {
  const result = emailschema.validate(email);
  if (result.error) {
    throw result.error;
  }
}

/** { email, code, expires } */
function setNewEmail(userid, newemail) {
  return users.update({ _id: userid }, { $set: { newemail } });
}

function getByNewEmailCode(code) {
  return users.findOne({ 'newemail.code': code, 'newemail.expires': { $gt: new Date() } });
}

function replaceEmail(userid, email) {
  return users.update({ _id: userid }, { $set: { 'contact.email': email }, $unset: { newemail: '', confirmcode: '', confirmexpire: '' } });
}

/** The condominiums and SCI whose members see all the contact details of the user. */
function setSharing(userid, condoid, shared) {
  return users.update({ _id: userid }, { [shared ? '$addToSet' : '$pull']: { sharing: condoid } });
}

/** { secret, enabled, counter, recovery }, or nothing to disable it. */
function setTwoFactor(userid, twofactor = undefined) {
  return users.update({ _id: userid }, twofactor ? { $set: { twofactor } } : { $unset: { twofactor: '' } });
}

/** Returns false when the code was used in the meantime. */
async function useCode(userid, counter) {
  return (await users.update({ _id: userid, 'twofactor.counter': { $lt: counter } }, { $set: { 'twofactor.counter': counter } })).matched > 0;
}

/** { hash, sent, expires, attempts }: the last one sent by email. */
function setEmailCode(userid, code) {
  return users.update({ _id: userid, twofactor: { $exists: true } }, { $set: { 'twofactor.code': code } });
}

/** Used once, after a few attempts at most. */
async function useEmailCode(userid, hash, max) {
  const { matched } = await users.update({ _id: userid, 'twofactor.code.hash': hash, 'twofactor.code.expires': { $gt: new Date() }, 'twofactor.code.attempts': { $lt: max } }, { $unset: { 'twofactor.code': '' } });
  if (!matched) {
    await users.update({ _id: userid, 'twofactor.code': { $exists: true } }, { $inc: { 'twofactor.code.attempts': 1 } });
  }
  return matched > 0;
}

/** The account is then only opened with a passkey. */
function removePassword(userid) {
  return users.update({ _id: userid }, { $unset: { password: '' } });
}

function closeAllSessions(userid) {
  return users.update({ _id: userid }, closeSessions);
}

async function useRecoveryCode(userid, hash) {
  return (await users.update({ _id: userid, 'twofactor.recovery': hash }, { $pull: { 'twofactor.recovery': hash } })).matched > 0;
}

function updateConfirmCode(userid, code, expire) {
  return users.update({ _id: userid }, { $set: { confirmcode: code, confirmexpire: expire } });
}

function updateState (username, state) {
  const result = stateschema.validate(state);
  if (result.error == null) {
    return users.update({ username: username }, { $set: { state: state } });
  } else {
    return Promise.reject(result.error);
  }
}

function setTerms (userid, version) {
  return users.update({ _id: userid }, { $set: { terms: { version, date: new Date() } } });
}

function removeAll () {
  return users.remove({});
}

export {
  schema,
  pubschema,
  create,
  update,
  updateById,
  getAll,
  getByUsernameOrEmail,
  getById,
  getByIds,
  validatePassword,
  updatePassword,
  validateEmail,
  setNewEmail,
  getByNewEmailCode,
  replaceEmail,
  setSharing,
  setTwoFactor,
  useCode,
  setEmailCode,
  useEmailCode,
  removePassword,
  closeAllSessions,
  useRecoveryCode,
  updateConfirmCode,
  updateState,
  setTerms,
  removeAll
};
