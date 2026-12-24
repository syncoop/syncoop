import { id } from '../db/connection.js';
import * as estates from '../db/estates.js';
import * as estatesets from '../db/estatesets.js';

export default class EstatesetService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getById(condoid, estatesetid) {
    return estatesets.getById(id(condoid.toString()), id(estatesetid.toString()));
  }

  getAllEstates(condoid, estatesetid) {
    return estates.getAllByEstateset(id(condoid.toString()), id(estatesetid.toString())).then(async (estateslist) => {
      for (let i = 0; i < estateslist.length; ++i) {
        await this.container.get('estate').getEstateExtendedInfo(estateslist[i]);
      }
      return estateslist;
    })
  }

  create(condoid, estateset) {
    estateset.condo = id(condoid.toString());
    this.logger.info('Creating new estateSet for condominium #' + condoid, estateset);
    return estatesets.create(estateset);
  }

  update(condoid, estatesetid, estateset) {
    condoid = id(condoid.toString());
    delete estateset._id;
    estateset.condo = condoid;

    this.logger.info('Updating estateSet #' + estatesetid, estateset);
    return estatesets.update(condoid, id(estatesetid.toString()), estateset);
  }

  remove(condoid, estatesetid) {
    this.logger.info('Removing estateSet #' + estatesetid);
    return estatesets.removeById(id(condoid.toString()), id(estatesetid.toString()));
  }
}
