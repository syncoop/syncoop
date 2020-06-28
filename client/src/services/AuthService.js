import axios from 'axios'
import config from '@/config.js'
import store from '../store'

const API_URL = config.API_BASE + '/auth/'

class AuthService {
  login (username, password) {
    return axios
      .post(API_URL + 'login', {
        username: username,
        password: password
      })
      .then(response => {
        if (response.data.accessToken) {
          localStorage.setItem('user', JSON.stringify(response.data))
          return true
        }

        return false
      })
  }

  logout () {
    localStorage.removeItem('user')
  }

  register (user) {
    user.language = store.state.language
    return axios.post(API_URL + 'register', user)
  }
}

export default new AuthService()
