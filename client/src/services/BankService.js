import config from '../config'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE + '/condominium/'

/** Bank accounts, direct debits, import of a condominium: the same for a condominium and an SCI. */
class BankService extends BaseService {
  constructor () {
    super(API_URL)
  }

  call (condoid, method, path, data = undefined, params = undefined) {
    return this.api.request({ method, url: API_URL + condoid + path, data, params }).then(this.returnResponse)
  }

  upload (condoid, path, file, fields = {}, method = 'post') {
    const data = new FormData()
    Object.entries(fields).forEach(([key, value]) => data.append(key, value))
    data.append('file', Array.isArray(file) ? file[0] : file)
    return this.api.request({ method, url: API_URL + condoid + path, data, headers: { 'Content-Type': 'multipart/form-data' } }).then(this.returnResponse)
  }
}

export default new BankService()
