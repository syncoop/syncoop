const Joi = require('@hapi/joi').extend(require('./joi-objectid'));
const db = require('./connection');
const models = require('./models');

const schema = Joi.object().keys({
  name: Joi.string().required(),
  address: models.address,
  owner: Joi.objectId().mongoid().required(),
  users: Joi.array().items(Joi.objectId().mongoid())
});

const hoas = db.get('hoas');

function getById(hoaid) {
  return hoas.findOne({ _id: hoaid});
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
  const result = schema.validate(hoa);
  if (result.error == null) {
    return hoas.update({ _id: hoaid }, { $set: hoa }).then((newhoa) => {
      return newhoa;
    });
  } else {
      return Promise.reject(result.error);
  }
}

function removeById(hoaid) {
  return hoas.remove({ _id: hoaid });
}

function getAllByUser(userid) {
  return hoas.find({ $or: [ { 'owner': userid }, { 'users': userid } ] });
}

module.exports = {
  schema,
  create,
  getById,
  getAllByUser,
  update,
  removeById
};
