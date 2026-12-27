import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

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

function removeById(userid, msgid) {
  return messages.remove({ fromuser: userid, _id: msgid });
}

export {
  schema,
  create,
  getById,
  getAll,
  removeById
};
