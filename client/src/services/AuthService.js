import axios from 'axios'
import store from '../store'

const API_URL = process.env.VUE_APP_API_BASE + '/auth/'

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
