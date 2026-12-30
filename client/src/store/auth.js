import { profile, demo } from '../demo'
import { setSupport } from '@/services/support'
import { defineStore } from 'pinia'
import AuthService from '@/services/AuthService'

/** Loaded later, as the services need this store. */
const saveLanguage = () => import('@/services/UserService').then(({ default: service }) => service.saveLanguage())

function getStatus (user) {
  return {
    loggedIn: !!user,
    isAdmin: !!user?.roles?.includes('ROLE_ADMIN')
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => {
    const user = profile ? demo.user : JSON.parse(localStorage.getItem('user'))
    return { user, registration: null, status: getStatus(user), expired: false }
  },
  actions: {
    setUser (user) {
      setSupport(null)
      this.user = user
      this.status = getStatus(user)
      this.expired = false
    },
    /** The server gives a new session to who uses it. The answer of a previous session is ignored. */
    renew (authorization, accessToken) {
      const user = JSON.parse(localStorage.getItem('user'))
      if (user && authorization === 'Bearer ' + user.accessToken) {
        AuthService.saveSession({ data: { ...user, accessToken } })
      }
    },
    /** After a change which closed the other sessions. */
    replace (session) {
      this.setUser(AuthService.saveSession({ data: session }))
    },
    /** Unless a new session replaced the one which ended. */
    expire (authorization) {
      const user = JSON.parse(localStorage.getItem('user'))
      if (user && authorization !== 'Bearer ' + user.accessToken) {
        return
      }
      this.logout()
      this.expired = true
    },
    /** The result has a challenge when a code is needed as well. */
    async login ({ username, password, challenge, code, confirmationCode }) {
      try {
        const result = confirmationCode
          ? await AuthService.confirm(username, confirmationCode, password)
          : challenge ? await AuthService.loginTwoFactor(challenge, code) : await AuthService.login(username, password)
        if (result.twofactor) {
          return result
        }
        this.setUser(result)
        saveLanguage()
      } catch (error) {
        this.setUser(null)
        throw error
      }
    },
    async loginPasskey () {
      this.setUser(await AuthService.loginPasskey())
      saveLanguage()
    },
    logout () {
      AuthService.logout()
      this.setUser(null)
    },
    async register (user) {
      const response = await AuthService.register(user)
      this.registration = response.data.confirmation
      return response.data
    }
  }
})
