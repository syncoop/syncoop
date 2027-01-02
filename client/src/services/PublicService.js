import axios from 'axios'
import config from '@/config'

// Public routes must never inherit the signed-in user's credentials or support grants.
export default {
  async demo (profile) {
    const response = await fetch(config.VITE_API_BASE + '/demo/' + profile, { credentials: 'omit' })
    if (!response.ok) throw new Error('Demo unavailable')
    return response.json()
  },

  async copyInvitation (action, key) {
    const { data } = await axios.post(config.VITE_API_BASE + '/copies', { action, key })
    return data
  },

  async viewing (token, body, suffix, accessToken) {
    const response = await fetch(config.VITE_API_BASE + '/visits-public/' + encodeURIComponent(token) + suffix, {
      credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: {
        ...(accessToken && { Authorization: 'Bearer ' + accessToken }),
        ...(body && { 'Content-Type': 'application/json' })
      },
      ...(body && { method: 'POST', body: JSON.stringify(body) })
    })
    if (!response.ok) throw Object.assign(new Error('Viewing unavailable'), { status: response.status })
    return response.json()
  }
}
