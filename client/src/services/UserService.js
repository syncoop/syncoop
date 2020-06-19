import axios from 'axios'
import config from '@/config.js'
import authHeader from './auth-header'

const API_URL = config.API_BASE + '/user/'

class UserService {
  getProfile (profile) {
    return axios
      .get(API_URL + 'profile', { headers: authHeader() })
      .then(response => {
        return response.data
      })
  }

  updateProfile (profile) {
    return axios
      .post(API_URL + 'profile', profile, { headers: authHeader() })
      .then(response => {
        return response.data
      })
  }

  updatePassword (passwords) {
    return axios
      .post(API_URL + 'password', passwords, { headers: authHeader() })
      .then(response => {
        return response.data
      })
  }
}

export default new UserService()
