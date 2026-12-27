import config from '../config'
import { download } from '@/utils/download'
import BaseService from './BaseService'

/** Electronic signatures of the documents and of the attendance sheets. */
class SignatureService extends BaseService {
  constructor () {
    super(config.VITE_API_BASE)
  }

  call (condoid, method, path = '', data = undefined) {
    return this.api.request({ method, url: '/condominium/' + condoid + '/signatures' + path, data }).then(this.returnResponse)
  }

  async save (condoid, path, name) {
    const { data } = await this.api.get('/condominium/' + condoid + '/signatures' + path, { responseType: 'arraybuffer' })
    download(name + '.pdf', data, 'application/pdf')
  }

  callAssembly (condoid, assemblyid, method, path, data = undefined) {
    return this.api.request({ method, url: '/condominium/' + condoid + '/meeting/assembly/' + assemblyid + path, data }).then(this.returnResponse)
  }

  /** The token of the link of a representative replaces the session. */
  signSheet (token, image) {
    return this.api.post('/vote/sheet', { image }, { headers: { 'Vote-Token': token } }).then(this.returnResponse)
  }

  /** The token of the link of the signer replaces the session. */
  callLink (token, method = 'get', path = '', data = undefined) {
    return this.api.request({ method, url: '/sign' + path, data, headers: { 'Signature-Token': token } }).then(this.returnResponse)
  }

  async saveLink (token, name) {
    const { data } = await this.api.get('/sign/document', { responseType: 'arraybuffer', headers: { 'Signature-Token': token } })
    download(name + '.pdf', data, 'application/pdf')
  }
}

export default new SignatureService()
