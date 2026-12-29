import { profile, readExample } from '../demo'
import { support } from './support'
import axios from 'axios'
import { useAuthStore } from '../store/auth'
import { showLoading } from '../utils/loading'

class BaseService {
  constructor (apiUrl) {
    this.api = axios.create({
      baseURL: apiUrl,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      }
    })

    this.api.interceptors.request.use(
      config => {
        if (profile) return { ...config, adapter: readExample }
        const user = JSON.parse(localStorage.getItem('user'))
        if (user && user.accessToken) {
          config.headers.Authorization = 'Bearer ' + user.accessToken
          const current = support.value
          if (current && current.actor === user._id && /\/(hoa|condominium)\/[a-f0-9]{24}(\/|\?|$)/i.test(config.url)) {
            config.headers['X-Support-Grant'] = current.grant
          }
        }
        return config
      },
      error => {
        return Promise.reject(error)
      }
    )

    this.api.interceptors.response.use(
      response => {
        const token = response?.headers?.['x-session-token']
        if (token) {
          useAuthStore().renew(response.config?.headers?.Authorization, token)
        }
        if (response && (response.status === 200 || response.status === 201)) {
          return Promise.resolve(response)
        } else {
          return Promise.reject(response)
        }
      }, error => {
        if (error.response && error.response.status) {
          switch (error.response.status) {
            case 401:
            case 403:
              // The other ones are about a right: the session goes on
              if (error.response.headers?.['x-session-token'] === 'ended') {
                useAuthStore().expire(error.config?.headers?.Authorization)
                // The sign-in page explains the expiry once, even for concurrent requests.
                return Promise.reject(Object.assign(new Error('Session ended'), { code: 'SESSION_ENDED' }))
              }
              if (error.response.data?.code === 'strong_login_required') return Promise.reject(error.response)
              return Promise.reject(new Error('Unauthorized request'))
            case 404:
              return Promise.reject(new Error('Requested data cannot be found'))
          }
          return Promise.reject(error.response)
        }
        return Promise.reject(error)
      }
    )
    showLoading(this.api)
  }

  returnResponse (response) {
    if (!response) {
      throw new Error('No response returned from the request.')
    }

    return response.data
  }
}

export default BaseService
