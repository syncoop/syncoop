import { useUIStore } from '../store/ui'
import i18n from '../plugins/i18n'

class UIService {
  /** The server needs the shares of some estates first: they can be completed with EstateSharesDialog. */
  isMissingShares (error) {
    return error?.data?.code === 'estate_shares_missing'
  }

  showError (error, errorTitle = undefined) {
    useUIStore().showError(error, errorTitle)
  }

  /** The errors with a code are the expected ones, they have their own text. */
  showRestError (error, errorTitle = undefined) {
    const key = 'error.codes.' + error?.data?.code
    // What the provider answered
    const reason = error?.data?.details?.reason
    useUIStore().showError(i18n.global.te(key) ? i18n.global.t(key, error.data.details || {}) + (reason ? ' ' + reason : '') : error, errorTitle)
  }
}

export default new UIService()
