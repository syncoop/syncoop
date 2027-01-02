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
  attachment: Joi.string().valid('pdf', 'jpg'),
  foruser: Joi.objectId().mongoid(),
  created: Joi.date().required()
});

const messages = db.get('messages');
const files = db.get('messageattachments');
const flags = db.get('messageflags');
flags.createIndex({ user: 1, message: 1 }, { unique: true });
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

function create(message, file) {
  let result = schema.validate(message);
  if (result.error == null) {
    if (!file) return messages.insert(message);
    return db.transaction(async () => {
      const row = await messages.insert(message);
      await files.insert({ _id: row._id, condo: row.condo, data: file.content });
      return row;
    });
  } else {
    return Promise.reject(result.error);
  }
}

function getAll(condoid, userid, thread, limit, privatemsg, globalmsg) {
  return messages.find(getFindFilter(condoid, userid, thread, privatemsg, globalmsg), { limit: limit, sort: { created: (thread ? 1 : -1) } });
}

function removeById(condo, userid, msgid) {
  return db.transaction(async () => {
    const result = await messages.remove({ condo, fromuser: userid, _id: msgid });
    if (result.deleted) {
      await files.remove({ _id: msgid });
      await flags.remove({ message: msgid });
    }
    return result;
  });
}

export {
  schema,
  create,
  getById,
  getAll,
  removeById
};

export async function conversations(condo, actor, cursor, privatemsg = true, globalmsg = true, search = '', state) {
  const filter = getFindFilter(condo, actor, undefined, privatemsg, globalmsg);
  if (!filter.$or.length) return [];
  const term = typeof search === 'string' && search.trim() && new RegExp(search.trim().slice(0, 80).replace(/[^a-zA-Z0-9À-ÿ ]/g, c => '\\' + c), 'i');
  return messages.aggregate([
    { $match: filter },
    { $sort: { _id: -1 } },
    ...(term ? [
      { $set: { participants: ['$fromuser', '$foruser'] } },
      { $lookup: { from: 'users', localField: 'participants', foreignField: '_id',
        pipeline: [{ $match: { $or: [{ 'contact.firstname': term }, { 'contact.lastname': term }] } },
          { $project: { _id: 1 } }], as: 'matchedUsers' } }
    ] : []),
    { $group: { _id: { condo: '$condo', thread: { $ifNull: ['$thread', '$_id'] } },
      latest: { $first: '$$ROOT' }, count: { $sum: 1 },
      ...(term && { hit: { $max: { $or: [
        { $regexMatch: { input: '$subject', regex: term } }, { $regexMatch: { input: '$text', regex: term } },
        { $gt: [{ $size: '$matchedUsers' }, 0] }
      ] } } }) } },
    ...(term ? [{ $match: { hit: true } }] : []),
    { $replaceRoot: { newRoot: { $mergeObjects: ['$latest', { count: '$count' }] } } },
    { $match: cursor },
    { $lookup: { from: 'messageflags', localField: '_id', foreignField: 'message',
      pipeline: [{ $match: { user: actor } }], as: 'flags' } },
    { $set: { state: { $ifNull: [{ $first: '$flags.state' }, { $cond: [{ $eq: ['$fromuser', actor] }, 'read', 'unread'] }] } } },
    { $unset: ['flags', 'participants', 'matchedUsers'] },
    ...(['read', 'unread', 'done', 'archived'].includes(state) ? [{ $match: { state } }] : []),
    { $sort: { _id: -1 } }, { $limit: 30 }
  ]);
}

export function conversation(condo, actor, thread, cursor = {}, limit = 31) {
  return messages.find({ ...getFindFilter(condo, actor, thread), ...cursor }, { sort: { _id: -1 }, limit });
}

export async function officeMessages(condos, actor, cursor, grouped, search, state) {
  if (!condos.length) return [];
  const names = new Map(condos.map(c => [String(c._id), c.name]));
  const filter = getFindFilter({ $in: condos.map(c => c._id) }, id(String(actor)));
  const rows = grouped ? await conversations({ $in: condos.map(c => c._id) }, id(String(actor)), cursor, true, true, search, state) : await messages.find({ ...filter, ...cursor }, { limit: 30, sort: { _id: -1 } });
  return rows.map(row => ({ ...row, property: names.get(String(row.condo)) }));
}

export async function mark(condo, user, message, state) {
  if (!await getById(condo, user, message)) return false;
  await flags.update({ message, user }, { $set: { state } }, { upsert: true });
  return true;
}

export async function attachment(condo, user, message) {
  const row = await getById(condo, user, message);
  if (!row?.attachment) return;
  const file = await files.findOne({ _id: message, condo });
  if (file) return { type: row.attachment, content: Buffer.from(file.data.buffer) };
}
