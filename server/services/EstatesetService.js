const monk = require('monk');
const estates = require('../db/estates');
const estatesets = require('../db/estatesets');

export default class EstatesetService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getById(condoid, estatesetid) {
    return estatesets.getById(monk.id(condoid.toString()), monk.id(estatesetid.toString()));
  }

  getAllEstates(condoid, estatesetid) {
    return estates.getAllByEstateset(monk.id(condoid.toString()), monk.id(estatesetid.toString())).then(async (estateslist) => {
      for (let i = 0; i < estateslist.length; ++i) {
        await this.container.get('estate').getEstateExtendedInfo(estateslist[i]);
      }
      return estateslist;
    })
  }

  create(condoid, estateset) {
    estateset.condo = monk.id(condoid.toString());
    return estatesets.create(estateset);
  }

  update(condoid, estatesetid, estateset) {
    condoid = monk.id(condoid.toString());
    delete estateset._id;
    estateset.condo = condoid;

    return estatesets.update(condoid, monk.id(estatesetid.toString()), estateset);
  }

  remove(condoid, estatesetid) {
    return estatesets.removeById(monk.id(condoid.toString()), monk.id(estatesetid.toString()));
  }
}
