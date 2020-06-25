const monk = require('monk');
const estates = require('../db/estates');

export default class EstateService {
  constructor(container) {
    this.container = container;
  }

  getById(condoid, estateid) {
    return estates.getById(monk.id(condoid.toString()), monk.id(estateid.toString()));
  }

  update(condoid, estateid, estate) {
    condoid = monk.id(condoid.toString());
    delete estate._id;
    estate.condo = condoid;

    return estates.update(condoid, monk.id(estateid), estate);
  }

  getDefaultEstateType(estatesettype) {
    if (estatesettype === 'parking') {
      return 'parking_space';
    }

    return 'appartment';
  }
}
