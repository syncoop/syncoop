import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db, { id } from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  subject: Joi.string().required(),
  text: Joi.string().required(),
  fromuser: Joi.objectId().mongoid().required(),
  thread: Joi.string(),
  foruser: Joi.objectId().mongoid(),
  created: Joi.date().required()
});

const messages = db.get('messages');
messages.createIndex({ condo: 1, created: -1 });
messages.createIndex({ condo: 1, thread: 1, _id: -1 });

function getFindFilter(condoid, userid, thread, privatemsg = true, globalmsg = true) {
  const filter = {
    $or: []
  };
  if (privatemsg) {
    filter.$or.push({
      'condo': condoid,
      'foruser': userid
    });
    filter.$or.push({
      'condo': condoid,
      'fromuser': userid,
      'foruser': { $ne: undefined }
    });
  }
  if (globalmsg) {
    filter.$or.push({
      'condo': condoid,
      'foruser': undefined
    });
    filter.$or.push({
      'condo': condoid,
      'fromuser': userid,
      'foruser': undefined
    });
  }
  if (thread) {
    filter.thread = thread;
  }
  return filter;
}

function getById(condoid, userid, msgid) {
  const filter = getFindFilter(condoid, userid);
  filter._id = msgid;
  return messages.findOne(filter);
}

function create(message) {
  let result = schema.validate(message);
  if (result.error == null) {
    return messages.insert(message);
  } else {
    return Promise.reject(result.error);
  }
}

function getAll(condoid, userid, thread, limit, privatemsg, globalmsg) {
  return messages.find(getFindFilter(condoid, userid, thread, privatemsg, globalmsg), { limit: limit, sort: { created: (thread ? 1 : -1) } });
}

function removeById(condo, userid, msgid) {
  return messages.remove({ condo, fromuser: userid, _id: msgid });
}

export {
  schema,
  create,
  getById,
  getAll,
  removeById
};

export async function conversations(condo, actor, cursor, privatemsg = true, globalmsg = true) {
  const filter = getFindFilter(condo, actor, undefined, privatemsg, globalmsg);
  if (!filter.$or.length) return [];
  return messages.aggregate([
    { $match: filter },
    { $sort: { _id: -1 } },
    { $group: { _id: { condo: '$condo', thread: { $ifNull: ['$thread', '$_id'] } },
      latest: { $first: '$$ROOT' }, count: { $sum: 1 } } },
    { $replaceRoot: { newRoot: { $mergeObjects: ['$latest', { count: '$count' }] } } },
    { $match: cursor }, { $sort: { _id: -1 } }, { $limit: 30 }
  ]);
}

export function conversation(condo, actor, thread, cursor = {}, limit = 31) {
  return messages.find({ ...getFindFilter(condo, actor, thread), ...cursor }, { sort: { _id: -1 }, limit });
}

export async function officeMessages(condos, actor, cursor, grouped) {
  if (!condos.length) return [];
  const names = new Map(condos.map(c => [String(c._id), c.name]));
  const filter = getFindFilter({ $in: condos.map(c => c._id) }, id(String(actor)));
  const rows = grouped ? await conversations({ $in: condos.map(c => c._id) }, id(String(actor)), cursor) : await messages.find({ ...filter, ...cursor }, { limit: 30, sort: { _id: -1 } });
  return rows.map(row => ({ ...row, property: names.get(String(row.condo)) }));
}
