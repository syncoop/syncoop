const Joi = require('@hapi/joi').extend(require('./joi-objectid'));
const db = require('./connection');
const models = require('./models');

const schema = Joi.object().keys({
  name: Joi.string().required(),
  address: models.address,
  users: Joi.array().items(Joi.object().keys({
    user: Joi.objectId().mongoid().required(),
    role: Joi.string().required().valid('manager', 'viewer')
  }))
});

const hoas = db.get('hoas');

function getById(hoaid) {
  return hoas.findOne({ _id: hoaid});
}

function create(userid, hoa) {
  const result = schema.validate(hoa);
  if (result.error == null) {
      hoa.users = [
        {
          user: userid,
          role: 'manager'
        }
      ];
      hoa.created = new Date();
      return hoas.insert(hoa);
  } else {
      return Promise.reject(result.error);
  }
}

function update(hoaid, hoa) {
  delete hoa._id;
  delete hoa.created;
  const result = schema.validate(hoa);
  if (result.error == null) {
    return hoas.update({ _id: hoaid }, { $set: hoa }).then((newhoa) => {
      return newhoa;
    });
  } else {
      return Promise.reject(result.error);
  }
}

function getAllByUser(userid) {
  return hoas.find({ 'users.user': userid });
}

module.exports = {
  schema,
  create,
  getById,
  getAllByUser,
  update
};
