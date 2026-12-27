import config from '../config'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE + '/condominium/'

/** Loans and subsidies, sale of an estate, and accounts of the small condominiums. */
class FundingService extends BaseService {
  constructor () {
    super(API_URL)
  }

  call (method, path, data = undefined) {
    return this.api.request({ method, url: API_URL + path, data }).then(this.returnResponse)
  }

  getAll (condoid) {
    return this.call('get', condoid + '/fundings')
  }

  getWorksFund (condoid) {
    return this.call('get', condoid + '/worksfund')
  }

  create (condoid, funding) {
    return this.call('post', condoid + '/funding', funding)
  }

  receive (condoid, fundingid, receipt) {
    return this.call('post', condoid + '/funding/' + fundingid + '/receipt', receipt)
  }

  settle (condoid, fundingid) {
    return this.call('put', condoid + '/funding/' + fundingid + '/settle')
  }

  remove (condoid, fundingid) {
    return this.call('delete', condoid + '/funding/' + fundingid)
  }

  getSales (condoid, estateid) {
    return this.call('get', condoid + '/estate/' + estateid + '/sales')
  }

  createSale (condoid, estateid, sale) {
    return this.call('post', condoid + '/estate/' + estateid + '/sale', sale)
  }

  getSale (condoid, saleid) {
    return this.call('get', condoid + '/sale/' + saleid)
  }

  getSaleClaims (condoid, estateid) {
    return this.call('get', condoid + '/estate/' + estateid + '/sale/claims')
  }

  setSaleSent (condoid, saleid, date) {
    return this.call('put', condoid + '/sale/' + saleid + '/sent', { date })
  }

  chargeSale (condoid, saleid, amount) {
    return this.call('post', condoid + '/sale/' + saleid + '/fee', { amount })
  }

  removeSaleFee (condoid, saleid) {
    return this.call('delete', condoid + '/sale/' + saleid + '/fee')
  }

  removeSale (condoid, saleid) {
    return this.call('delete', condoid + '/sale/' + saleid)
  }

  generateSale (condoid, saleid) {
    return this.call('post', condoid + '/sale/' + saleid + '/document')
  }

  getEligibility (condoid) {
    return this.call('get', condoid + '/simplified')
  }

  setSimplified (condoid, simplified) {
    return this.call('put', condoid + '/simplified', { simplified })
  }

  setPrivateBalances (condoid, enabled) {
    return this.call('put', condoid + '/privatebalances', { enabled })
  }

  recordReceipt (condoid, receipt) {
    return this.call('post', condoid + '/accounting/receipt', receipt)
  }

  getCashBook (condoid, exerciseid) {
    return this.call('get', condoid + '/accounting/exercise/' + exerciseid + '/cashbook')
  }

  generateCashBook (condoid, exerciseid) {
    return this.call('post', condoid + '/accounting/exercise/' + exerciseid + '/cashbook')
  }
}

export default new FundingService()
