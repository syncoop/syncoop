const Joi = require('@hapi/joi').extend(require('@hapi/joi-date')).extend(require('./joi-objectid'));
const db = require('./connection');

const schema = Joi.object().keys({
  hoa: Joi.objectId().mongoid().required(),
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
  }).xor('guest', 'username'))
});

const estates = db.get('estates');

function getAllByHOA(hoaid) {
  return estates.find({ hoa: hoaid }).then((estates));
}

function getAllByEstateSet(estatesetid) {
  return estates.find({ estateset: estatesetid });
}

function getFractionTotal(hoaid) {
  return estates.aggregate({ $group: { hoa: hoaid, total: { $sum: 'fraction' } } }).then((res) => {
    return res.total;
  });
}

function getById(estateid) {
  return estates.findOne({ _id: estateid });
}

function create(estate) {
  const result = schema.validate(estate);
  if (result.error == null) {
      return estates.insert(estate);
  } else {
      return Promise.reject(result.error);
  }
}

function getCurrentlyOwnedEstates(userid, hoaid) {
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
  if (hoaid) {
    criterias.$and.push({'hoa': hoaid});
  }
  return estates.find(criterias);
}

function getDefaultEstateType(estatesettype) {
  if (estatesettype === 'parking') {
    return 'parking_space';
  }

  return 'appartment';
}

module.exports = {
  schema,
  create,
  getAllByHOA,
  getAllByEstateSet,
  getById,
  getCurrentlyOwnedEstates,
  getDefaultEstateType
};
