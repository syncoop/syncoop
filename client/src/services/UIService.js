import store from '../store'

class UIService {
  showError (error, errorTitle = undefined) {
    store.dispatch('ui/showError', error, errorTitle)
  }

  showRestError (error, errorTitle = undefined) {
    store.dispatch('ui/showError', error, errorTitle)
  }
}

export default new UIService()
