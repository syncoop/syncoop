import config from '../config'
import BaseService from './BaseService'

const API_URL = config.VITE_API_BASE + '/notification/'

class NotificationService extends BaseService {
  constructor () {
    super(API_URL)
  }

  getNotifications (readIncluded = false, limit = 50) {
    return this.api
      .get(API_URL + 'user?readIncluded=' + readIncluded + '&limit=' + limit)
      .then(this.returnResponse)
  }

  getCondoNotifications (condoid, readIncluded = false, limit = 50) {
    return this.api
      .get(API_URL + 'condominium/' + condoid + '?readIncluded=' + readIncluded + '&limit=' + limit)
      .then(this.returnResponse)
  }

  markAsRead (notifid) {
    return this.api
      .put(API_URL + notifid + '/read')
      .then(this.returnResponse)
  }

  /** Only the ones of a condominium when it is given. */
  markAllAsRead (condo = undefined) {
    return this.api
      .put(API_URL + 'read', { condo })
      .then(this.returnResponse)
  }

  remove (notifid) {
    return this.api
      .delete(API_URL + notifid)
      .then(this.returnResponse)
  }
}

export default new NotificationService()
