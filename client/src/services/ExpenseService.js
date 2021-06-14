import BaseService from './BaseService'

const API_URL = process.env.VUE_APP_API_BASE + '/expense/'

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
      .then(response => {
        return response.data
      })
  }

  createCategory (category) {
    return this.api
      .post(API_URL + 'category', category)
      .then(response => {
        return response.data
      })
  }

  createDefaultCategories (region = undefined) {
    let apiurl = API_URL + 'category/defaults'
    if (region !== undefined) {
      apiurl += '?region=' + region
    }
    return this.api
      .post(apiurl)
      .then(response => {
        return response.data
      })
  }

  getCategory (categoryid) {
    return this.api
      .get(API_URL + 'category/' + categoryid)
      .then(response => {
        return response.data
      })
  }

  updateCategory (categoryid, category) {
    return this.api
      .put(API_URL + 'category/' + categoryid, category)
      .then(response => {
        return response.data
      })
  }

  deleteCategory (categoryid) {
    return this.api
      .delete(API_URL + 'category/' + categoryid)
      .then(response => {
        return response.data
      })
  }
}

export default new ExpenseService()
