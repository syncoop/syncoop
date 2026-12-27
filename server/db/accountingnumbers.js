import BaseJoi from 'joi';
import joiObjectId from './joi-objectid.js';
import db from './connection.js';

const Joi = BaseJoi.extend(joiObjectId);

const accountclasses = Joi.string().required().valid('advance' /* Class 1 */, 'asset' /* Class 2 */, 'thirdparty' /* Class 4 */, 'financial'  /* Class 5 */, 'expense'  /* Class 6 */, 'income'  /* Class 7 */);
const pubschema = Joi.object().keys({
  label: Joi.string().required(),
  region: Joi.string().required(),
  nclass: accountclasses,
  code: Joi.string(),
  parent: Joi.objectId().mongoid()
});
const schema = pubschema.keys({
  condo: Joi.objectId().mongoid(),
  estate: Joi.objectId().mongoid(),
  balance: Joi.number()
});

const numbers = db.get('accountingnumbers');
numbers.createIndex({ condo: 1, code: 1 });

function getAll(region, nclass, parentid, condoid, estateid) {
  let query = {
    region: region
  };
  if (nclass !== undefined) {
    if (nclass !== null) {
      query.nclass = nclass;
    }
  }
  if (condoid !== undefined) {
    query.condo = (condoid !== null) ? condoid : { $exists: false };
  }
  if (parentid !== undefined) {
    query.parent = (parentid !== null) ? parentid : { $exists: false };
  }
  if (estateid !== undefined) {
    query.estate = (estateid !== null) ? estateid : { $exists: false };
  }
  return numbers.find(query);
}

function getById(numberid, condoid = undefined) {
  return numbers.findOne({ $or: [ {
      condo: condoid
    }, {
      condo : { $exists: false }
    }
  ], _id: numberid });
}

function getByClassCode(region, nclass, code, condoid = undefined, estateid = undefined) {
  let query = {
    region: region,
    nclass: nclass,
    code: code
  };
  if (condoid !== undefined) {
    query.condo = condoid;
  }
  if (estateid !== undefined) {
    query.estate = estateid;
  }
  return numbers.findOne(query);
}

/** The ones of the estates of a condominium. */
function getAllByEstates(region, nclass, condoid, estateids) {
  return numbers.find({ condo: condoid, region, nclass, estate: { $in: estateids } });
}

function create(number) {
  const result = schema.validate(number);
  if (result.error == null) {
      return numbers.insert(number);
  } else {
      return Promise.reject(result.error);
  }
}

function update(numberid, number, condoid = undefined) {
  const result = pubschema.validate(number);
  if (result.error == null) {
    return numbers.update({ condo: (condoid) ? condoid : { $exists: false }, _id: numberid }, { $set: number });
  } else {
    return Promise.reject(result.error);
  }
}

function removeById(numberid, condoid = undefined) {
  return numbers.remove({ condo: (condoid) ? condoid : { $exists: false }, _id: numberid });
}

export {
  schema,
  accountclasses,
  create,
  getAll,
  getById,
  getByClassCode,
  getAllByEstates,
  update,
  removeById
};
