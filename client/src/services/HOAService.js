import axios from 'axios'
import config from '@/config.js'
import authHeader from './auth-header'

const API_URL = config.API_BASE + '/hoa/'

class HOAService {
  getHOAs () {
    return axios
      .get(API_URL + 'list', { headers: authHeader() })
      .then(response => {
        return response.data
      })
  }

  getHOA (hoaid) {
    return axios
      .get(API_URL + hoaid + '/properties', { headers: authHeader() })
      .then(response => {
        return response.data
      })
  }

  updateHOA (hoaid, hoa) {
    return axios
      .post(API_URL + hoaid + '/properties', hoa, { headers: authHeader() })
      .then(response => {
        return response.data
      })
  }

  createHOA (hoa) {
    return axios
      .post(API_URL + 'create', hoa, { headers: authHeader() })
      .then(response => {
        return response.data
      })
  }

  getEstates (hoaid) {
    return axios
      .get(API_URL + hoaid + '/estates', { headers: authHeader() })
      .then(response => {
        return response.data
      })
  }
}

export default new HOAService()
