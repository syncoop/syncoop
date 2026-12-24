import axios from 'axios'
import { useAuthStore } from '../store/auth'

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
        const user = JSON.parse(localStorage.getItem('user'))
        if (user && user.accessToken) {
          config.headers.Authorization = 'Bearer ' + user.accessToken
        }
        return config
      },
      error => {
        return Promise.reject(error)
      }
    )

    this.api.interceptors.response.use(
      response => {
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
              /* router.replace({
                path: "/login",
                query: { redirect: router.currentRoute.fullPath }
              }); */
              if (error.response.config && !error.response.config.__isRetryRequest) {
                useAuthStore().logout()
              }
              return Promise.reject(new Error('Unauthorized request'))
            case 404:
              return Promise.reject(new Error('Requested data cannot be found'))
          }
          return Promise.reject(error.response)
        }
        return Promise.reject(error)
      }
    )
  }

  returnResponse (response) {
    if (!response) {
      throw new Error('No response returned from the request.')
    }

    return response.data
  }
}

export default BaseService
