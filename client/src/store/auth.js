import { defineStore } from 'pinia'
import AuthService from '@/services/AuthService'

function getStatus (user) {
  return {
    loggedIn: !!user,
    isAdmin: !!user?.roles?.includes('ROLE_ADMIN')
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => {
    const user = JSON.parse(localStorage.getItem('user'))
    return { user, status: getStatus(user) }
  },
  actions: {
    setUser (user) {
      this.user = user
      this.status = getStatus(user)
    },
    async login ({ username, password }) {
      try {
        this.setUser(await AuthService.login(username, password))
      } catch (error) {
        this.setUser(null)
        throw error
      }
    },
    logout () {
      AuthService.logout()
      this.setUser(null)
    },
    async register (user) {
      const response = await AuthService.register(user)
      return response.data
    }
  }
})
