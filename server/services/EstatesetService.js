const monk = require('monk');
const estates = require('../db/estates');
const estatesets = require('../db/estatesets');

export default class EstatesetService {
  constructor(container) {
    this.container = container;
  }

  getById(condoid, estatesetid) {
    return estatesets.getById(monk.id(condoid.toString()), monk.id(estatesetid.toString()));
  }

  getAllEstates(condoid, estatesetid) {
    return estates.getAllByEstateset(monk.id(condoid), monk.id(estatesetid)).then(async (estateslist) => {
      for (let i = 0; i < estateslist.length; ++i) {
        await estates.getEstateExtendedInfo(estateslist[i]);
      }
      return estateslist;
    })
  }

  update(condoid, estatesetid, estateset) {
    condoid = monk.id(condoid.toString());
    delete estateset._id;
    estateset.condo = condoid;

    return estatesets.update(condoid, monk.id(estatesetid.toString()), estateset);
  }
}
