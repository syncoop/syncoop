import config from '../config'
import { download } from '@/utils/download'
import BaseService from './BaseService'

/** Letters with their proofs, accounts of the providers, and answers of the recipients. */
class MailService extends BaseService {
  constructor () {
    super(config.VITE_API_BASE)
  }

  call (condoid, method, path = '', data = undefined) {
    return this.api.request({ method, url: '/condominium/' + condoid + '/mail' + path, data }).then(this.returnResponse)
  }

  uploadProof (condoid, mailingid, file) {
    const data = new FormData()
    data.append('file', Array.isArray(file) ? file[0] : file)
    return this.api.post('/condominium/' + condoid + '/mail/' + mailingid + '/proof', data, { headers: { 'Content-Type': 'multipart/form-data' } }).then(this.returnResponse)
  }

  async save (condoid, path, name) {
    const { data } = await this.api.get('/condominium/' + condoid + '/mail' + path, { responseType: 'arraybuffer' })
    download(name + '.pdf', data, 'application/pdf')
  }

  callProviders (hoaid, method, provider = '', data = undefined) {
    return this.api.request({ method, url: '/hoa/' + hoaid + '/mail' + (provider && '/' + provider), data }).then(this.returnResponse)
  }

  /** The token of the link of the recipient replaces the session. */
  callDelivery (token, method = 'get', path = '', data = undefined) {
    return this.api.request({ method, url: '/delivery' + path, data, headers: { 'Delivery-Token': token } }).then(this.returnResponse)
  }

  async saveDelivery (token, path, name) {
    const { data } = await this.api.get('/delivery' + path, { responseType: 'arraybuffer', headers: { 'Delivery-Token': token } })
    download(name + '.pdf', data, 'application/pdf')
  }
}

export default new MailService()
