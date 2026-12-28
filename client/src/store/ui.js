import { defineStore } from 'pinia'
import { isImportant } from '@/utils/suggestions'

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
    calm: false, // Nothing important is left to do on this page: the halo of the logo shines
    error: {
      show: false,
      title: null,
      message: null
    }
  }),
  actions: {
    openPage () {
      this.calm = false
      this.navigating = true
      this.opening = true
      this.refreshLoading()
    },
    /**
     * What a page found for somebody who manages: their own tasks, what the application suggests, and `waiting` when an important first step
     * or a payment is missing. What is secondary, or a task which is not due yet, does not count.
     */
    showWork ({ tasks = [], suggestions = [], waiting = false }) {
      const today = new Date().toISOString().slice(0, 10)
      this.calm = !waiting && !suggestions.some(isImportant) && !tasks.some(({ done, duedate }) => !done && duedate && duedate.slice(0, 10) <= today)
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
      if (error?.code === 'SESSION_ENDED') return
      this.error = { show: true, title, message: getMessage(error) }
    },
    closeError () {
      this.error.show = false
    }
  }
})
