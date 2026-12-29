import config from '../config'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE

/** The API of an SCI: every path is below its own address. */
class SCIService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getUrl (condoid, path) {
    return API_URL + '/condominium/' + condoid + '/sci' + path
  }

  get (condoid, path, params = undefined) {
    return this.api.get(this.getUrl(condoid, path), { params }).then(this.returnResponse)
  }

  getFile (condoid, path) {
    return this.api.get(this.getUrl(condoid, path), { responseType: 'blob' }).then(this.returnResponse)
  }

  post (condoid, path, body = {}) {
    const config = body instanceof FormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
    return this.api.post(this.getUrl(condoid, path), body, config).then(this.returnResponse)
  }

  put (condoid, path, body = {}) {
    return this.api.put(this.getUrl(condoid, path), body).then(this.returnResponse)
  }

  remove (condoid, path) {
    return this.api.delete(this.getUrl(condoid, path)).then(this.returnResponse)
  }

  create (hoaid, sci) {
    return this.api.post(API_URL + '/hoa/' + hoaid + '/sci', sci).then(this.returnResponse)
  }

  getShareKeys (condoid) {
    return this.api.get(API_URL + '/condominium/' + condoid + '/sharekeys').then(this.returnResponse)
  }

  saveShareKey (condoid, { _id, ...key }) {
    const url = API_URL + '/condominium/' + condoid + '/sharekey'
    return (_id ? this.api.put(url + '/' + _id, key) : this.api.post(url, key)).then(this.returnResponse)
  }

  removeShareKey (condoid, keyid) {
    return this.api.delete(API_URL + '/condominium/' + condoid + '/sharekey/' + keyid).then(this.returnResponse)
  }
}

export default new SCIService()
