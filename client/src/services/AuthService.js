import { startAuthentication } from '@simplewebauthn/browser'
import axios from 'axios'
import { showLoading } from '@/utils/loading'
import config from '../config'
import { useLangStore } from '../store/lang'

const API_URL = config.VITE_API_BASE + '/auth/'

showLoading(axios)

class AuthService {
  login (username, password) {
    return axios
      .post(API_URL + 'login', {
        username: username,
        password: password
      })
      .then(response => this.startSession(response.data))
  }

  startSession (data) {
    return data.twofactor ? data : this.saveSession({ data })
  }

  loginTwoFactor (challenge, code) {
    return axios.post(API_URL + 'twofactor', { challenge, code }).then(response => this.saveSession(response))
  }

  resendCode (challenge) {
    return axios.post(API_URL + 'twofactor/code', { challenge }).then(({ data }) => data)
  }

  /** The browser proposes the accounts that this device knows. */
  async loginPasskey () {
    const { data } = await axios.post(API_URL + 'passkey/options')
    const response = await startAuthentication({ optionsJSON: data })
    return this.saveSession(await axios.post(API_URL + 'passkey', { response }))
  }

  saveSession (response) {
    if (response && response.data.accessToken) {
      localStorage.setItem('user', JSON.stringify(response.data))
      return response.data
    }

    throw new Error('No access token returned.')
  }

  logout () {
    localStorage.removeItem('user')
  }

  register (user) {
    user.language = useLangStore().language
    return axios.post(API_URL + 'register?confirmation=true', user)
  }

  confirm (username, code, password) {
    return axios
      .put(API_URL + 'confirm/' + encodeURIComponent(username) + '/' + encodeURIComponent(code), { password })
      .then(response => this.startSession(response.data.session))
  }

  confirmEmail (code) {
    return axios.put(API_URL + 'confirmemail/' + encodeURIComponent(code)).then(response => response.data)
  }

  lostPassword (email, captcha) {
    return axios
      .put(API_URL + 'lostpassword/' + encodeURIComponent(email), { captcha })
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
