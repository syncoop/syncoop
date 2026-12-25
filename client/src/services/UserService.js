import { useLangStore } from '@/store/lang'
import config from '../config'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE + '/user/'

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
    if (!userid) {
      // Language of the emails
      profile.language = useLangStore().language
    }
    return this.api
      .post(API_URL + 'profile' + (userid ? ('/' + userid) : ''), profile)
      .then(this.returnResponse)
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

  startTwoFactor () {
    return this.api.post(API_URL + 'twofactor').then(this.returnResponse)
  }

  enableTwoFactor (code) {
    return this.api.put(API_URL + 'twofactor', { code }).then(this.returnResponse)
  }

  disableTwoFactor (password, code) {
    return this.api.post(API_URL + 'twofactor/disable', { password, code }).then(this.returnResponse)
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

  getApplications () {
    return this.api.get(API_URL + 'applications').then(this.returnResponse)
  }

  removeApplication (id) {
    return this.api.delete(API_URL + 'application/' + id).then(this.returnResponse)
  }

  /** What an application asks, from the address of its request. */
  describeApplication (request) {
    return this.api.post(config.VITE_API_BASE + '/oauth/request', { request }).then(this.returnResponse)
  }

  answerApplication (request, accepted, scopes) {
    return this.api.post(config.VITE_API_BASE + '/oauth/answer', { request, accepted, scopes }).then(this.returnResponse)
  }

  erase (password) {
    return this.api
      .post(API_URL + 'erase', { password })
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
