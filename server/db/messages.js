const Joi = require('@hapi/joi').extend(require('@hapi/joi-date')).extend(require('./joi-objectid'));
const db = require('./connection');

const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  subject: Joi.string().required(),
  text: Joi.string().required(),
  fromuser: Joi.objectId().mongoid().required(),
  thread: Joi.string(),
  foruser: Joi.objectId().mongoid(),
  created: Joi.date().format('YYYY-MM-DD').utc().required()
});

const messages = db.get('messages');

function getFindFilter(condoid, userid, thread) {
  const filter = {
    $or:
    [
      {
        'condo': condoid,
        'foruser': undefined
      },
      {
        'condo': condoid,
        'foruser': userid
      },
      {
        'condo': condoid,
        'fromuser': userid
      }
    ]
  };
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

function getAll(condoid, userid, thread, limit) {
  return messages.find(getFindFilter(condoid, userid, thread), { limit: limit, sort: { created: (thread ? 1 : -1) } });
}

function removeById(userid, msgid) {
  return messages.remove({ fromuser: userid, _id: msgid });
}

module.exports = {
  schema,
  create,
  getById,
  getAll,
  removeById
};
