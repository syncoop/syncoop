import axios from 'axios'
import config from '../config'
import { useLangStore } from '../store/lang'

const API_URL = config.VITE_API_BASE + '/auth/'

class AuthService {
  login (username, password) {
    return axios
      .post(API_URL + 'login', {
        username: username,
        password: password
      })
      .then(response => {
        if (response && response.data.accessToken) {
          localStorage.setItem('user', JSON.stringify(response.data))
          return response.data
        }

        throw new Error('No access token returned.')
      })
  }

  logout () {
    localStorage.removeItem('user')
  }

  register (user) {
    user.language = useLangStore().language
    return axios.post(API_URL + 'register', user)
  }

  confirm (username, code) {
    return axios
      .put(API_URL + 'confirm/' + encodeURIComponent(username) + '/' + encodeURIComponent(code))
      .then(response => {
        return response.data
      })
  }

  lostPassword (email) {
    return axios
      .put(API_URL + 'lostpassword/' + encodeURIComponent(email))
      .then(response => {
        return response.data
      })
  }

  resetPassword (email, code, newpassword) {
    return axios
      .post(API_URL + 'resetpassword/' + encodeURIComponent(email) + '/' + encodeURIComponent(code), {
        newpassword: newpassword
      })
      .then(response => {
        return response.data
      })
  }
}

export default new AuthService()
