import config from '../config'
import { useLangStore } from '@/store/lang'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE + '/hoa/'

const officeUrl = (hoa, condo) => API_URL + hoa + (condo ? '/visits/' + condo : '/office')

class HOAService extends BaseService {
  constructor () {
    super(API_URL)
  }

  officeReport (hoa, record, condo) {
    return this.api.get(officeUrl(hoa, condo) + '/record/' + record + '/report', { responseType: 'blob' }).then(this.returnResponse)
  }

  agencyStatement (hoa, mandate, month) {
    const url = (hoa ? officeUrl(hoa) + '/agency/' + mandate + '/report' : config.VITE_API_BASE + '/agency-portal/' + mandate) + (month ? '/' + month : '')
    return this.api.get(url, { responseType: 'blob' }).then(this.returnResponse)
  }

  sendCrmContact (hoa, provider, contact) {
    return this.office(hoa, '/agency/crm/' + provider + '/' + contact, { confirm: true })
  }

  agencyTrade (hoa, data) {
    return this.office(hoa, '/agency/trade', data)
  }

  commissionInvoice (hoa, record, data) {
    return this.office(hoa, '/agency/trade/' + record + '/invoice', data)
  }

  agencyVisitReport (hoa, record, index) {
    return this.api.get(officeUrl(hoa) + '/agency/trade/' + record + '/visit/' + index, { responseType: 'blob' }).then(this.returnResponse)
  }

  resoPartners (hoa, transaction) {
    return this.office(hoa, '/agency/reso/' + transaction)
  }

  resoAction (hoa, data) {
    return this.office(hoa, '/agency/reso', data)
  }

  agencyFeed (hoa, provider, format = 'xml') {
    return this.api.get(officeUrl(hoa) + '/agency/export/' + provider + '/' + format, { responseType: 'blob' }).then(this.returnResponse)
  }

  agencyTransfers (hoa, data) {
    return this.api.post(officeUrl(hoa) + '/agency/transfers', data, { responseType: 'blob' }).then(this.returnResponse)
  }

  agencyMandate (hoa, mandate) {
    return this.api.get(officeUrl(hoa) + '/agency/' + mandate + '/draft', { responseType: 'blob' }).then(this.returnResponse)
  }

  joinTeam (token) {
    return this.api.post(config.VITE_API_BASE + '/team/join', { token }).then(this.returnResponse)
  }

  agencyPortal (data) {
    const headers = data instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : {}
    return this.api({ url: config.VITE_API_BASE + '/agency-portal', headers, method: data ? 'post' : 'get', data }).then(this.returnResponse)
  }

  dossierFacile (token, data) {
    return this.api.post(config.VITE_API_BASE + '/applications/' + encodeURIComponent(token), data).then(this.returnResponse)
  }

  apply (token, data) {
    const url = config.VITE_API_BASE + '/applications/' + encodeURIComponent(token)
    return (data ? this.api.post(url, data, { headers: { 'Content-Type': 'multipart/form-data' } }) : this.api.get(url)).then(this.returnResponse)
  }

  socialLogin (hoa, provider, data) {
    return this.office(hoa, '/agency/social-login/' + provider, data)
  }

  leadKey (hoa, provider, enable) {
    return this.office(hoa, '/agency/leads/' + provider, { enable })
  }

  leadUrl () {
    return config.VITE_API_BASE + '/listing-leads'
  }

  intake (hoa, key, data) {
    return this.office(hoa, '/agency/applications/' + key, data)
  }

  applicationDocument (hoa, key, slot) {
    const base = hoa ? officeUrl(hoa) + '/agency/document/' : config.VITE_API_BASE + '/agency-document/'
    return this.api.get(base + key + '/' + slot, { responseType: slot === -1 ? 'json' : 'blob' }).then(this.returnResponse)
  }

  externalApi (hoa, command) {
    return this.office(hoa, '/agency/externalapi', command)
  }

  addressBook (hoa, action) {
    return this.office(hoa, '/addressbook', action ? { action } : undefined)
  }

  previewBook (hoa, condo, credentials) {
    return this.office(hoa, '/addressbook/import', { condo, ...credentials })
  }

  agency (hoa, actions) {
    return this.office(hoa, '/agency', actions)
  }

  agencyRents (hoa, mandate) {
    return this.office(hoa, '/agency/' + mandate + '/rents')
  }

  agencySigned (hoa, mandate, data) {
    return this.office(hoa, '/agency/' + mandate + '/signed', data)
  }

  agencyFees (hoa, month) {
    return this.office(hoa, '/agency/fees/' + month)
  }

  issueAgencyFee (hoa, month, mandate, data) {
    return this.office(hoa, '/agency/fees/' + month + '/' + mandate, data)
  }

  agencyMonth (hoa, entity, month) {
    return this.office(hoa, '/agency/month/' + entity + '/' + month)
  }

  agencyAutomation (hoa, month) {
    return this.office(hoa, '/agency/automation/' + month, {})
  }

  agencyInvite (hoa, data) {
    return this.office(hoa, '/agency/invite', data)
  }

  agencySocialSettings (hoa, data) {
    return this.office(hoa, '/agency/social-settings', data)
  }

  agencySocial (hoa, listing, data) {
    return this.office(hoa, '/agency/social/' + listing, data)
  }

  agencyPublication (hoa, listing, data) {
    return this.office(hoa, '/agency/listing/' + listing, data)
  }

  agencyDestination (hoa, data) {
    return this.office(hoa, '/agency/destinations', data)
  }

  async agencyShare (hoa, feed, data) {
    const result = await this.office(hoa, '/agency/export/' + feed, data)
    return result.path && config.VITE_API_BASE + result.path
  }

  bankReview (hoa, until) {
    return this.office(hoa, '/agency/bank/review/' + until)
  }

  bankMatch (hoa, data) {
    return this.office(hoa, '/agency/bank/match', data)
  }

  bankImport (hoa, file, fields) {
    return this.agencyUpload(hoa, 'bank/import', file, fields)
  }

  agencyUpload (hoa, path, file, fields = {}) {
    const data = new FormData()
    data.append('file', file)
    for (const [k, v] of Object.entries(fields)) data.append(k, v)
    return this.api.post(officeUrl(hoa) + '/agency/' + path, data, { headers: { 'Content-Type': 'multipart/form-data' } }).then(this.returnResponse)
  }

  agencyPreview (hoa, condo, file, kind) {
    return this.agencyUpload(hoa, 'preview', file, { condo, kind })
  }

  officeFile (hoa, record, file, upload, condo) {
    const url = officeUrl(hoa, condo) + '/record/' + record + '/files'
    if (!upload) return this.api.get(url + '/' + file, { responseType: 'blob' }).then(this.returnResponse)
    const form = new FormData()
    form.append('file', upload)
    return this.api.post(url, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then(this.returnResponse)
  }

  office (hoa, path = '', data, condo) {
    const headers = data instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : {}
    return this.api({ url: officeUrl(hoa, condo) + path, method: !data ? 'get' : path === '/portfolio' ? 'put' : 'post', data, headers }).then(this.returnResponse)
  }

  openSupport (hoa, reason, proof = {}) {
    return this.api.post(API_URL + hoa + '/support', { reason, ...proof }).then(this.returnResponse)
  }

  closeSupport (grant) {
    return this.api.delete(API_URL + 'support/current', { headers: { 'X-Support-Grant': grant } })
  }

  audit (hoa, params) {
    return this.api.get(API_URL + (hoa ? hoa + '/' : '') + 'audit/events', { params }).then(this.returnResponse)
  }

  listOrganisations () {
    return this.api.get(API_URL + 'all').then(this.returnResponse)
  }

  getHOAs () {
    return this.api
      .get(API_URL + 'list?options=true')
      .then(this.returnResponse)
  }

  transfers () {
    return this.api.get(API_URL + 'transfers').then(this.returnResponse)
  }

  transfer (hoa, condo, target) {
    return this.api.post(API_URL + hoa + '/transfers', { condo, target }).then(this.returnResponse)
  }

  decideTransfer (hoa, request, state) {
    return this.api.put(API_URL + hoa + '/transfers/' + request, { state }).then(this.returnResponse)
  }

  ensurePersonal (address, processing) {
    return this.api.put(API_URL + 'personal', { address, processing, language: useLangStore().language }).then(this.returnResponse)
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

  /** Its documents are in the language of this page, unless another one is chosen. */
  createHOA (hoa) {
    return this.api
      .post(API_URL, { language: useLangStore().language, ...hoa })
      .then(this.returnResponse)
  }

  acceptProcessing (hoaid, version) {
    return this.api
      .put(API_URL + hoaid + '/processing', { version })
      .then(this.returnResponse)
  }

  /** Only the managers with a two-step sign-in can open it. */
  requireTwoFactor (hoaid, required) {
    return this.api
      .put(API_URL + hoaid + '/twofactor', { required })
      .then(this.returnResponse)
  }

  /** Its colour, and its icon or its logo. */
  setLook (hoaid, values, file = undefined) {
    const form = new FormData()
    Object.entries(values).filter(([, value]) => value !== undefined).forEach(([key, value]) => form.set(key, value))
    if (file) {
      form.set('file', file)
    }
    return this.api
      .put(API_URL + hoaid + '/look', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then(this.returnResponse)
  }

  deleteHOA (hoaid) {
    return this.api
      .delete(API_URL + hoaid)
      .then(this.returnResponse)
  }

  getManagers (hoaid) {
    return this.api
      .get(API_URL + hoaid + '/managers')
      .then(this.returnResponse)
  }

  getOverview (hoaid) {
    return this.api
      .get(API_URL + hoaid + '/overview')
      .then(this.returnResponse)
  }

  addManager (hoaid, email, role, restricted) {
    return this.api
      .post(API_URL + hoaid + '/manager', { email, role, restricted })
      .then(this.returnResponse)
  }

  setManagerRole (hoaid, userid, role) {
    return this.api
      .put(API_URL + hoaid + '/manager/' + userid, { role })
      .then(this.returnResponse)
  }

  removeManager (hoaid, userid) {
    return this.api
      .delete(API_URL + hoaid + '/manager/' + userid)
      .then(this.returnResponse)
  }

  createCondo (hoaid, condo) {
    return this.api
      .post(API_URL + hoaid + '/condominium', condo)
      .then(this.returnResponse)
  }

  getCondos (hoaid, archived = false) {
    return this.api
      .get(API_URL + hoaid + '/condominiums' + (archived ? '?archived=true' : ''))
      .then(this.returnResponse)
  }

  restoreCondo (hoaid, condoid) {
    return this.api
      .put(API_URL + hoaid + '/condominium/' + condoid + '/restore')
      .then(this.returnResponse)
  }
}

export default new HOAService()
