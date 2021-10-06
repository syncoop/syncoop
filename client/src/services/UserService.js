import BaseService from './BaseService'

const API_URL = process.env.VUE_APP_API_BASE + '/user/'

class UserService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getProfile (userid = undefined) {
    return this.api
      .get(API_URL + 'profile' + (userid ? ('/' + userid) : ''))
      .then(this.returnResponse)
  }

  updateProfile (profile, userid = undefined) {
    return this.api
      .post(API_URL + 'profile' + (userid ? ('/' + userid) : ''), profile)
      .then(this.returnResponse)
  }

  updatePassword (passwords) {
    return this.api
      .post(API_URL + 'password', passwords)
      .then(this.returnResponse)
  }

  getUsers (page, size, criteria) {
    let urlcall = API_URL + 'list'
    if (page === undefined) {
      page = 1
    }
    urlcall += '?page=' + page
    if (size !== undefined) {
      urlcall += '&size=' + size
    }
    if (criteria) {
      urlcall += '&criteria=' + criteria
    }
    return this.api
      .get(urlcall)
      .then(this.returnResponse)
  }
}

export default new UserService()
