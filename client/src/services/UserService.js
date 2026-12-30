import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { useLangStore } from '@/store/lang'
import config from '../config'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE + '/user/'

class UserService extends BaseService {
  constructor () {
    super(API_URL)
  }

  visitTour (tour) {
    return this.api.post(API_URL + 'tour/' + tour).then(this.returnResponse)
  }

  getProfile (userid = undefined) {
    return this.api
      .get(API_URL + 'profile' + (userid ? ('/' + userid) : ''))
      .then(this.returnResponse)
  }

  updateProfile (profile, userid = undefined) {
    if (!userid) {
      // Language of the emails
      profile.language = useLangStore().language
    }
    return this.api
      .post(API_URL + 'profile' + (userid ? ('/' + userid) : ''), profile)
      .then(this.returnResponse)
  }

  /** The emails follow the language of the application. It is not important enough to tell about an error. */
  saveLanguage () {
    return this.api.post(API_URL + 'profile', { language: useLangStore().language }).catch(() => undefined)
  }

  updatePassword (passwords) {
    return this.api
      .post(API_URL + 'password', passwords)
      .then(this.returnResponse)
  }

  acceptTerms (version) {
    return this.api
      .put(API_URL + 'terms', { version })
      .then(this.returnResponse)
  }

  call (method, path, data = undefined) {
    return this.api.request({ method, url: API_URL + path, data }).then(this.returnResponse)
  }

  /** The user shows that they are here, before a change of their security. */
  async confirmPasskey () {
    return { passkey: await startAuthentication({ optionsJSON: await this.call('post', 'passkey/confirm') }) }
  }

  async addPasskey (proof, name) {
    const response = await startRegistration({ optionsJSON: await this.call('post', 'passkey/options', proof) })
    return this.call('post', 'passkey', { response, name })
  }

  /** `method` is `app` or `email`. */
  startTwoFactor (method, proof) {
    return this.api.post(API_URL + 'twofactor', { method, ...proof }).then(this.returnResponse)
  }

  enableTwoFactor (code) {
    return this.api.put(API_URL + 'twofactor', { code }).then(this.returnResponse)
  }

  disableTwoFactor (proof) {
    return this.api.post(API_URL + 'twofactor/disable', proof).then(this.returnResponse)
  }

  resetTwoFactor (userid) {
    return this.api.delete(API_URL + 'profile/' + userid + '/twofactor').then(this.returnResponse)
  }

  /** Everything known about the user */
  exportData () {
    return this.api
      .get(API_URL + 'export')
      .then(this.returnResponse)
  }

  /** The ones of the user, or of everybody for an administrator. */
  getApplications (all = false) {
    return this.api.get(all ? config.VITE_API_BASE + '/applications' : API_URL + 'applications').then(this.returnResponse)
  }

  removeApplication (id, all = false) {
    return this.api.delete((all ? config.VITE_API_BASE + '/' : API_URL) + 'application/' + id).then(this.returnResponse)
  }

  /** What an application asks, from the address of its request. */
  describeApplication (request) {
    return this.api.post(config.VITE_API_BASE + '/oauth/request', { request }).then(this.returnResponse)
  }

  answerApplication (request, accepted, scopes) {
    return this.api.post(config.VITE_API_BASE + '/oauth/answer', { request, accepted, scopes }).then(this.returnResponse)
  }

  erase (proof) {
    return this.api
      .post(API_URL + 'erase', proof)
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
