import { defineStore } from 'pinia'

function getMessage (error) {
  if (error && typeof error === 'object') {
    // Error, or rejected axios response
    return error.message || error.data?.message || [error.status, error.statusText].filter(Boolean).join(' ')
  }
  return error
}

export const useUIStore = defineStore('ui', {
  state: () => ({
    theme: 'blue',
    error: {
      show: false,
      title: null,
      message: null
    }
  }),
  actions: {
    changeTheme (theme) {
      this.theme = theme
    },
    showError (error, title = undefined) {
      this.error = { show: true, title, message: getMessage(error) }
    },
    closeError () {
      this.error.show = false
    }
  }
})
