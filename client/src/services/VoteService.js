import config from '@/config'
import BaseService from './BaseService'

/** Votes of a representative who is not a member: the token of their link replaces the session. */
class VoteService extends BaseService {
  constructor () {
    super(config.VITE_API_BASE + '/vote')
  }

  /** From the session of a representative with an account. */
  getToken (assemblyid) {
    return this.api
      .get('/meeting/assembly/' + assemblyid + '/link', { baseURL: config.VITE_API_BASE })
      .then(this.returnResponse)
  }

  paper (path, token) {
    return this.api.get(path, { headers: { 'Vote-Token': token }, responseType: 'arraybuffer' }).then(this.returnResponse)
  }

  getBallot (token) {
    return this.api
      .get('', { headers: { 'Vote-Token': token } })
      .then(this.returnResponse)
  }

  setVote (token, code, agendaitemid, vote) {
    return this.api
      .post('/' + encodeURIComponent(code) + '/item/' + agendaitemid, { vote }, { headers: { 'Vote-Token': token } })
      .then(this.returnResponse)
  }

  confirmVotes (token, code) {
    return this.api
      .post('/' + encodeURIComponent(code), {}, { headers: { 'Vote-Token': token } })
      .then(this.returnResponse)
  }
}

export default new VoteService()
