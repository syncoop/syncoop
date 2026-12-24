import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'
import { formatDate } from '@/plugins/format'

/** Current day as YYYY-MM-DD */
export function getToday () {
  const date = new Date()
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-')
}

/** The days are stored at midnight UTC: show the same one everywhere. */
export function formatDay (value) {
  return value ? formatDate(String(value).slice(0, 10) + 'T00:00') : ''
}

export function getTenantName (tenants) {
  return (tenants || []).map(({ firstname, lastname }) => firstname + ' ' + lastname).join(', ')
}

/** Shared by the pages of an SCI, which contain `<FormDialog ref="dialog" />`. */
export default {
  data: () => ({
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    condoid () {
      return this.$route.params.condoid
    },
    regime () {
      return this.condoStore.properties.company?.regime
    },
    canWrite () {
      return this.condoStore.hasWritePermission
    }
  },
  methods: {
    formatDay,
    getTenantName,
    get (path, params) {
      return SCIService.get(this.condoid, path, params)
    },
    showError (error) {
      UIService.showRestError(error)
    },
    /** Run an action, then refresh the page. */
    async run (action) {
      this.sending = true
      try {
        const result = await action()
        await this.refresh()
        return result
      } catch (error) {
        this.showError(error)
      } finally {
        this.sending = false
      }
    },
    openForm (options) {
      this.$refs.dialog.open({ ...options, saved: () => this.refresh() })
    },
    askRemoval (name, path) {
      this.openForm({
        title: this.$t('form.delete.title'), text: this.$t('sci.removal', { name }), confirm: true, save: () => SCIService.remove(this.condoid, path)
      })
    }
  }
}
