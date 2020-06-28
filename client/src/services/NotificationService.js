import config from '@/config.js'
import BaseService from './BaseService'

const API_URL = config.API_BASE + '/notification/'

class NotificationService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getNotifications (readIncluded = false, limit = 50) {
    return this.api
      .get(API_URL + 'user?readIncluded=' + readIncluded + '&limit=' + limit)
      .then(response => {
        return response.data
      })
  }

  getCondoNotifications (condoid, readIncluded = false, limit = 50) {
    return this.api
      .get(API_URL + 'condominium/' + condoid + '?readIncluded=' + readIncluded + '&limit=' + limit)
      .then(response => {
        return response.data
      })
  }

  markAsRead (notifid) {
    return this.api
      .put(API_URL + notifid + '/read')
      .then(response => {
        return response.data
      })
  }

  remove (notifid) {
    return this.api
      .delete(API_URL + notifid)
      .then(response => {
        return response.data
      })
  }
}

export default new NotificationService()
