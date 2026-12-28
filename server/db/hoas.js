import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';
import * as models from './models.js';

const Joi = BaseJoi.extend(joiObjectId);

/** To recognise it among several ones: its initials, an icon or a small logo, on a colour. */
export const LOOKS = { colours: ['blue', 'teal', 'green', 'orange', 'red', 'pink', 'purple', 'brown', 'grey'], icons: ['mdi-account-group', 'mdi-home-city', 'mdi-domain', 'mdi-home', 'mdi-sofa', 'mdi-key-variant', 'mdi-briefcase', 'mdi-beach', 'mdi-image-filter-hdr', 'mdi-tree', 'mdi-star', 'mdi-heart'] };
const look = Joi.object().keys({ colour: Joi.string().valid(...LOOKS.colours), icon: Joi.string().valid(...LOOKS.icons), logo: Joi.string().pattern(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).max(100000) });

const schema = Joi.object().keys({
  name: Joi.string().required(),
  address: models.address,
  owner: Joi.objectId().mongoid().required(),
  personal: Joi.boolean(),
  profile: Joi.string().valid('unspecified', 'personal', 'professional', 'volunteer', 'cooperative', 'other'),
  siren: Joi.string().pattern(/^\d{9}$/).when('profile', { is: Joi.valid('professional').required(), then: Joi.required(), otherwise: Joi.forbidden() }),
  users: Joi.array().items(Joi.objectId().mongoid()),
  accountants: Joi.array().items(Joi.objectId().mongoid()), // They see everything, and change nothing
  language: Joi.string().valid('en', 'fr'), // Of its documents, and of the messages to people without account
  twofactor: Joi.boolean(), // The managers and the accountants need the two-step sign-in
  look,
  processing: Joi.object().keys({ version: Joi.string().required(), date: Joi.date().required(), user: Joi.objectId().mongoid().required() }) // Accepted data processing agreement
});

// The owner and the managers are never changed with the properties
const updateschema = schema.fork(['owner', 'personal', 'users', 'accountants', 'processing', 'twofactor', 'look'], (s) => s.forbidden());

const hoas = db.get('hoas');
hoas.createIndex({ owner: 1 });
hoas.createIndex({ owner: 1, personal: 1 }, { unique: true, partialFilterExpression: { personal: true } });
hoas.createIndex({ users: 1 });
hoas.createIndex({ accountants: 1 });

function getById(hoaid) {
  return hoas.findOne({ _id: hoaid});
}

/** A second tab or a retry reuses the first organisation without overwriting its settings. */
export async function ensurePersonal(owner, values) {
  const key = { owner, personal: true };
  const { error } = schema.validate({ ...key, ...values });
  if (error) throw error;
  let inserted = 0;
  try {
    ({ inserted } = await hoas.insertIfMissing(key, { ...values, users: [], created: new Date() }));
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.personal) throw error;
  }
  const hoa = await hoas.findOne(key);
  return { _id: hoa._id, created: !!inserted };
}

function create(userid, hoa) {
  hoa.owner = userid;
  if (!hoa.users) {
    hoa.users = [];
  }
  const result = schema.validate(hoa);
  if (result.error == null) {
      hoa.created = new Date();
      return hoas.insert(hoa);
  } else {
      return Promise.reject(result.error);
  }
}

function update(hoaid, hoa) {
  const result = updateschema.validate(hoa);
  if (result.error == null) {
    return hoas.update({ _id: hoaid }, { $set: hoa, ...(hoa.profile && hoa.profile !== 'professional' && { $unset: { siren: '' } }) }).then((newhoa) => {
      return newhoa;
    });
  } else {
      return Promise.reject(result.error);
  }
}

/** Each user has a single role: `users` for the managers, or `accountants`. */
function addUser(hoaid, userid, role = 'users') {
  return hoas.update({ _id: hoaid, users: { $ne: userid }, accountants: { $ne: userid } }, { $addToSet: { [role]: userid } });
}

function setUserRole(hoaid, userid, role) {
  const previous = role === 'users' ? 'accountants' : 'users';
  return hoas.update({ _id: hoaid, [previous]: userid }, { $pull: { [previous]: userid }, $addToSet: { [role]: userid } });
}

function removeUser(hoaid, userid) {
  return hoas.update({ _id: hoaid }, { $pull: { users: userid, accountants: userid } });
}

function setProcessing(hoaid, processing) {
  return hoas.update({ _id: hoaid }, { $set: { processing } });
}

function setTwoFactor(hoaid, twofactor) {
  return hoas.update({ _id: hoaid }, { $set: { twofactor } });
}

function setLook(hoaid, values) {
  const { error, value } = look.validate(values);
  return error ? Promise.reject(error) : hoas.update({ _id: hoaid }, { $set: { look: value } });
}

function removeById(hoaid) {
  return hoas.remove({ _id: hoaid });
}

export async function listOrganisations() {
  const organisations = await hoas.find({});
  return organisations.map(({ _id, name, personal, address }) => ({ _id, name, personal, city: address?.city }));
}

function getAllByUser(userid) {
  return hoas.find({ $or: [ { 'owner': userid }, { 'users': userid }, { 'accountants': userid } ] });
}

export {
  schema,
  create,
  getById,
  getAllByUser,
  update,
  addUser,
  setUserRole,
  removeUser,
  setProcessing,
  setTwoFactor,
  setLook,
  removeById
};
