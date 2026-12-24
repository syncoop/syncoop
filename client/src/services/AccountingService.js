import config from '../config'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE + '/accounting/'

class AccountingService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getAccountingNumbers (parent = undefined, region = undefined) {
    let apiurl = API_URL + 'numbers'
    if (parent === null) {
      apiurl += '/all'
    } else if (parent !== undefined) {
      if (parent.nclass) {
        apiurl += '/' + parent.nclass
        if (!parent.computed && parent._id) {
          apiurl += '/' + parent._id
        }
      }
    }
    if (region !== undefined) {
      apiurl += '?region=' + region
    }
    return this.api
      .get(apiurl)
      .then(this.returnResponse)
      .then(data => {
        // Requires for the treeview
        if (Array.isArray(data)) {
          data.forEach((item) => {
            item.children = []
          })
        }
        return data
      })
  }

  createAccountingNumber (number) {
    return this.api
      .post(API_URL + 'number', number)
      .then(this.returnResponse)
  }

  createDefaultAccountingNumbers (region = undefined) {
    let apiurl = API_URL + 'number/defaults'
    if (region !== undefined) {
      apiurl += '?region=' + region
    }
    return this.api
      .post(apiurl)
      .then(this.returnResponse)
  }

  getAccountingNumber (numberid) {
    return this.api
      .get(API_URL + 'number/' + numberid)
      .then(this.returnResponse)
  }

  updateAccountingNumber (numberid, number) {
    return this.api
      .put(API_URL + 'number/' + numberid, number)
      .then(this.returnResponse)
  }

  deleteAccountingNumber (numberid) {
    return this.api
      .delete(API_URL + 'number/' + numberid)
      .then(this.returnResponse)
  }
}

export default new AccountingService()
