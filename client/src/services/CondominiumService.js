import config from '@/config.js'
import BaseService from './BaseService'

const API_URL = config.API_BASE + '/condominium/'

class CondominiumService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getCondo (condoid) {
    return this.api
      .get(API_URL + condoid + '/properties')
      .then(response => {
        return response.data
      })
  }

  updateCondo (condoid, condo) {
    return this.api
      .post(API_URL + condoid + '/properties', condo)
      .then(response => {
        return response.data
      })
  }

  getEstates (condoid, estatesetid) {
    if (estatesetid) {
      return this.api
        .get(API_URL + condoid + '/estateset/' + estatesetid + '/estates')
        .then(response => {
          return response.data
        })
    } else {
      return this.api
        .get(API_URL + condoid + '/estates')
        .then(response => {
          return response.data
        })
    }
  }

  getEstatesets (condoid) {
    return this.api
      .get(API_URL + condoid + '/estatesets')
      .then(response => {
        return response.data
      })
  }

  getEstateset (condoid, estatesetid) {
    return this.api
      .get(API_URL + condoid + '/estateset/' + estatesetid)
      .then(response => {
        return response.data
      })
  }

  updateEstateset (condoid, estatesetid, estateset) {
    return this.api
      .post(API_URL + condoid + '/estateset/' + estatesetid, estateset)
      .then(response => {
        return response.data
      })
  }

  getEstate (condoid, estateid) {
    return this.api
      .get(API_URL + condoid + '/estate/' + estateid)
      .then(response => {
        return response.data
      })
  }

  updateEstate (condoid, estateid, estate) {
    return this.api
      .post(API_URL + condoid + '/estate/' + estateid, estate)
      .then(response => {
        return response.data
      })
  }

  getDocuments (condoid) {
    return this.api
      .get(API_URL + condoid + '/documents')
      .then(response => {
        return response.data
      })
  }

  uploadDocument (condoid, formData) {
    return this.api
      .post(API_URL + condoid + '/documents/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      })
      .then(response => {
        return response.data
      })
  }

  getDocument (condoid, docid) {
    return this.api
      .get(API_URL + condoid + '/documents/' + docid, {
        responseType: 'arraybuffer'
      })
      .then(response => {
        return response.data
      })
  }

  getDocumentsCategories (condoid) {
    return this.api
      .get(API_URL + condoid + '/documents/categories')
      .then(response => {
        return response.data
      })
  }
}

export default new CondominiumService()
