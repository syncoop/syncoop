import config from '@/config.js'
import BaseService from './BaseService'

const API_URL = config.API_BASE + '/hoa/'

class HOAService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getHOAs () {
    return this.api
      .get(API_URL + 'list')
      .then(response => {
        return response.data
      })
  }

  getHOA (hoaid) {
    return this.api
      .get(API_URL + hoaid + '/properties')
      .then(response => {
        return response.data
      })
  }

  updateHOA (hoaid, hoa) {
    return this.api
      .post(API_URL + hoaid + '/properties', hoa)
      .then(response => {
        return response.data
      })
  }

  createHOA (hoa) {
    return this.api
      .post(API_URL + 'create', hoa)
      .then(response => {
        return response.data
      })
  }

  deleteHOA (hoaid) {
    return this.api
      .delete(API_URL + hoaid)
      .then(response => {
        return response.data
      })
  }

  createCondo (hoaid, condo) {
    return this.api
      .post(API_URL + hoaid + '/condominiums/create', condo)
      .then(response => {
        return response.data
      })
  }

  getCondos (hoaid) {
    return this.api
      .get(API_URL + hoaid + '/condominiums')
      .then(response => {
        return response.data
      })
  }
}

export default new HOAService()
