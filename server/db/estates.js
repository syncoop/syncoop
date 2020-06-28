const Joi = require('@hapi/joi').extend(require('@hapi/joi-date')).extend(require('./joi-objectid'));
const db = require('./connection');

const schema = Joi.object().keys({
  condo: Joi.objectId().mongoid().required(),
  estateset: Joi.objectId().mongoid(),
  type: Joi.string().valid('appartment', 'cellar', 'parking_space', 'attic', 'garden'),
  num: Joi.number().required(),
  area: Joi.number().required(),
  fraction: Joi.number().required(),
  owners: Joi.array().items(Joi.object().keys({
    fromDate: Joi.date().format('YYYY-MM-DD').utc().required(),
    toDate: Joi.date().format('YYYY-MM-DD').utc(),
    guest: Joi.objectId().mongoid(),
    user: Joi.objectId().mongoid()
  }).xor('guest', 'user'))
});

const estates = db.get('estates');

function getAllByCondo(condoid) {
  return estates.find({ condo: condoid }).then((estates));
}

function getAllByEstateset(condoid, estatesetid) {console.log(estatesetid);
  return estates.find({ condo: condoid, estateset: estatesetid });
}

function getFractionTotal(condoid) {
  return estates.aggregate({ $group: { condo: condoid, total: { $sum: 'fraction' } } }).then((res) => {
    return res.total;
  });
}

function getById(condoid, estateid) {
  return estates.findOne({ condo: condoid, _id: estateid });
}

function create(estate) {
  const result = schema.validate(estate);
  if (result.error == null) {
      return estates.insert(estate);
  } else {
      return Promise.reject(result.error);
  }
}

function update(condoid, estateid, estate) {
  const result = schema.validate(estate);
  if (result.error == null) {
    return estates.update({ condo: condoid, _id: estateid }, { $set: estate });
  } else {
      return Promise.reject(result.error);
  }
}

function removeById(condoid, estateid) {
  return estates.remove({ condo: condoid, _id: estateid });
}

function getCurrentlyOwnedEstates(userid, condoid) {
  let criterias = {
    $and: [
      {
        'owners.user': userid
      },
      {
          'owners.fromDate': { $lte: new Date() }
      },
      {
        $or: [
          {
            'owners.toDate': null
          },
          {
            'owners.toDate' : {$gte: new Date() }
          }
        ]
      }
    ]
  };
  if (condoid) {
    criterias.$and.push({'condo': condoid});
  }
  return estates.find(criterias);
}

function changeOwner(condoid, estateid, owner) {
  return estates.update({ condo: condoid, _id: estateid, 'owners.toDate': null }, {
    '$set': {
      'owners.$.toDate': new Date()
    }
  }).then(
    estates.update({ condo: condoid, _id: estateid }, {
        '$push': {
          owners: owner
        }
      }
    )
  );
}

module.exports = {
  schema,
  create,
  getAllByCondo,
  getAllByEstateset,
  getById,
  update,
  removeById,
  getCurrentlyOwnedEstates,
  changeOwner
};
