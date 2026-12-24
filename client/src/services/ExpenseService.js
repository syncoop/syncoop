import config from '../config'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE + '/expense/'

class ExpenseService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getCategories (region = undefined) {
    let apiurl = API_URL + 'categories'
    if (region !== undefined) {
      apiurl += '?region=' + region
    }

    return this.api
      .get(apiurl)
      .then(this.returnResponse)
  }

  createCategory (category) {
    return this.api
      .post(API_URL + 'category', category)
      .then(this.returnResponse)
  }

  createDefaultCategories (region = undefined) {
    let apiurl = API_URL + 'category/defaults'
    if (region !== undefined) {
      apiurl += '?region=' + region
    }
    return this.api
      .post(apiurl)
      .then(this.returnResponse)
  }

  getCategory (categoryid) {
    return this.api
      .get(API_URL + 'category/' + categoryid)
      .then(this.returnResponse)
  }

  updateCategory (categoryid, category) {
    return this.api
      .put(API_URL + 'category/' + categoryid, category)
      .then(this.returnResponse)
  }

  deleteCategory (categoryid) {
    return this.api
      .delete(API_URL + 'category/' + categoryid)
      .then(this.returnResponse)
  }
}

export default new ExpenseService()
