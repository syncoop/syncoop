import config from '@/config.js'
import BaseService from './BaseService'

const API_URL = config.API_BASE + '/user/'

class UserService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getProfile () {
    return this.api
      .get(API_URL + 'profile')
      .then(response => {
        return response.data
      })
  }

  updateProfile (profile) {
    return this.api
      .post(API_URL + 'profile', profile)
      .then(response => {
        return response.data
      })
  }

  updatePassword (passwords) {
    return this.api
      .post(API_URL + 'password', passwords)
      .then(response => {
        return response.data
      })
  }
}

export default new UserService()
