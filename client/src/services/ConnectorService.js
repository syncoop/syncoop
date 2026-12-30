import config from '../config'
import { download } from '@/utils/download'
import BaseService from './BaseService'

/** Payments, electronic invoices, national register and plan of a condominium or an SCI. */
class ConnectorService extends BaseService {
  constructor () {
    super(config.VITE_API_BASE)
  }

  call (condoid, method, path, data = undefined, params = undefined) {
    return this.api.request({ method, url: '/condominium/' + condoid + path, data, params }).then(this.returnResponse)
  }

  async save (condoid, path, filename, type, hoaid = undefined) {
    const { data } = await this.api.get((hoaid ? '/hoa/' + hoaid : '/condominium/' + condoid) + path, { responseType: 'arraybuffer' })
    download(filename, data, type)
  }

  async previewPoster (condoid, poster) {
    try {
      const response = await this.api.post('/condominium/' + condoid + '/posters/preview', { poster }, { responseType: 'blob' })
      return response.data
    } catch (error) {
      if (error.data instanceof Blob && error.data.type.includes('json')) error.data = JSON.parse(await error.data.text())
      throw error
    }
  }

  getFile (condoid, path) {
    return this.api.get('/condominium/' + condoid + path, { responseType: 'blob' }).then(this.returnResponse)
  }

  /** Plan of an organisation, for everything it manages. */
  callOrganisation (hoaid, method, path, data = undefined) {
    return this.api.request({ method, url: '/hoa/' + hoaid + path, data }).then(this.returnResponse)
  }

  /** Orders of the plan, for the operator of the service. */
  callOperator (method, path, data = undefined) {
    return this.api.request({ method, url: '/plan' + path, data }).then(this.returnResponse)
  }

  /** Legal interest rates, for the administrators. */
  callRates (method, path = '', data = undefined) {
    return this.api.request({ method, url: '/legalrates' + path, data }).then(this.returnResponse)
  }

  /** Outside services, for the administrators. */
  callModules (method, path = '', data = undefined) {
    return this.api.request({ method, url: '/modules' + path, data }).then(this.returnResponse)
  }

  async saveInvoice (order, type, hoaid = undefined) {
    const { data } = await this.api.get((hoaid ? '/hoa/' + hoaid : '') + '/plan/order/' + order._id + '/' + type, { responseType: 'arraybuffer' })
    download(order[type].number + '.pdf', data, 'application/pdf')
  }

  /** The token of the link of the payer replaces the session. */
  callPay (token, method = 'get', path = '', data = undefined) {
    return this.api.request({ method, url: '/pay' + path, data, headers: { 'Payment-Token': token } }).then(this.returnResponse)
  }
}

export default new ConnectorService()
