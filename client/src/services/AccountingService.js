import BaseService from './BaseService'

const API_URL = process.env.VUE_APP_API_BASE + '/accounting/'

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
      .then(response => {
        // Requires for the treeview
        if (Array.isArray(response.data)) {
          response.data.forEach((item) => {
            item.children = []
          })
        }
        return response.data
      })
  }

  createAccountingNumber (number) {
    return this.api
      .post(API_URL + 'number', number)
      .then(response => {
        return response.data
      })
  }

  createDefaultAccountingNumbers (region = undefined) {
    let apiurl = API_URL + 'number/defaults'
    if (region !== undefined) {
      apiurl += '?region=' + region
    }
    return this.api
      .post(apiurl)
      .then(response => {
        return response.data
      })
  }

  getAccountingNumber (numberid) {
    return this.api
      .get(API_URL + 'number/' + numberid)
      .then(response => {
        return response.data
      })
  }

  updateAccountingNumber (numberid, number) {
    return this.api
      .put(API_URL + 'number/' + numberid, number)
      .then(response => {
        return response.data
      })
  }

  deleteAccountingNumber (numberid) {
    return this.api
      .delete(API_URL + 'number/' + numberid)
      .then(response => {
        return response.data
      })
  }
}

export default new AccountingService()
