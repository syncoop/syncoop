import BaseService from './BaseService'

const API_URL = process.env.VUE_APP_API_BASE + '/hoa/'

class HOAService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getHOAs () {
    return this.api
      .get(API_URL + 'list')
      .then(this.returnResponse)
  }

  getHOA (hoaid) {
    return this.api
      .get(API_URL + hoaid + '/properties')
      .then(this.returnResponse)
  }

  updateHOA (hoaid, hoa) {
    return this.api
      .post(API_URL + hoaid + '/properties', hoa)
      .then(this.returnResponse)
  }

  createHOA (hoa) {
    return this.api
      .post(API_URL, hoa)
      .then(this.returnResponse)
  }

  deleteHOA (hoaid) {
    return this.api
      .delete(API_URL + hoaid)
      .then(this.returnResponse)
  }

  createCondo (hoaid, condo) {
    return this.api
      .post(API_URL + hoaid + '/condominium', condo)
      .then(this.returnResponse)
  }

  getCondos (hoaid) {
    return this.api
      .get(API_URL + hoaid + '/condominiums')
      .then(this.returnResponse)
  }
}

export default new HOAService()
