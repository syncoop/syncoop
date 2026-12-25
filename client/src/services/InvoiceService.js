import BankService from './BankService'

/** Invoices of the suppliers. A read file is not kept: it is sent again once the manager checked the result. */
class InvoiceService {
  /** { external: { name, company, left } } when a service outside this server can read them. */
  getSettings (condoid) {
    return BankService.call(condoid, 'get', '/invoice')
  }

  read (condoid, file, local = false) {
    return BankService.upload(condoid, '/invoice/read', file, { local })
  }

  /** The invoices which look the same, for what is typed without a file. */
  compare (condoid, values) {
    return BankService.call(condoid, 'post', '/invoice/compare', values)
  }

  async save (condoid, file, name = '') {
    return BankService.upload(condoid, '/invoice', file, { name: name || (Array.isArray(file) ? file[0] : file).name })
  }
}

export default new InvoiceService()
