import { defineStore } from 'pinia'

function getMessage (error) {
  if (error && typeof error === 'object') {
    // Error, or rejected axios response
    return error.message || error.data?.message || [error.status, error.statusText].filter(Boolean).join(' ')
  }
  return error
}

const SHOW_DELAY = 200 // Nothing blinks when the answer is fast
const HIDE_DELAY = 100 // A page often asks for something else after a first answer
const OPEN_DELAY = 800 // The new page appears, and asks for its data, once the previous one has faded out
let showTimer
let hideTimer
let openTimer

export const useUIStore = defineStore('ui', {
  state: () => ({
    theme: 'blue',
    navigating: false,
    pending: 0, // Requests without answer
    opening: false, // A page which is not complete yet
    loading: false, // The same or any request, once it is long enough to be shown
    error: {
      show: false,
      title: null,
      message: null
    }
  }),
  actions: {
    openPage () {
      this.navigating = true
      this.opening = true
      this.refreshLoading()
    },
    /** Its code is there: it now asks for its data. */
    pageOpened () {
      this.navigating = false
      this.refreshLoading()
    },
    startRequest () {
      this.pending++
      this.refreshLoading()
    },
    endRequest () {
      this.pending--
      this.refreshLoading()
    },
    refreshLoading () {
      clearTimeout(hideTimer)
      clearTimeout(openTimer)
      if (this.navigating || this.pending > 0) {
        showTimer ??= setTimeout(() => { this.loading = true }, SHOW_DELAY)
      } else {
        hideTimer = setTimeout(() => {
          clearTimeout(showTimer)
          showTimer = undefined
          this.loading = false
        }, HIDE_DELAY)
        openTimer = setTimeout(() => { this.opening = false }, OPEN_DELAY)
      }
    },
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
