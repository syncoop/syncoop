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

/** The end of a plan is stored as the first day without it. */
export function formatLastDay (value) {
  return formatDay(new Date(new Date(value) - 86400000).toISOString())
}

export function getTenantName ({ tenants, business }) {
  return business?.name || (tenants || []).map(({ firstname, lastname }) => firstname + ' ' + lastname).join(', ')
}

/** The name of the owner in the contracts: a company, or the person who rents in their own name. */
export function getLessorName ({ name, company = {} }) {
  return (company.regime === 'bic' && company.manager) || name
}

export function getEntityIcon ({ type, company }) {
  return type === 'sci' ? (company?.regime === 'bic' ? 'mdi-sofa' : 'mdi-domain') : 'mdi-home-city'
}

/** What an entity is, for the lists. */
export function getEntityLabel (t, { type, regime, company, managedRental }, professional = false) {
  if (type !== 'sci') {
    return t('condo.title')
  }
  const tax = regime || company?.regime
  return tax === 'bic' ? t(professional || managedRental ? 'office.landlord' : 'sci.owner.short') : t('sci.short') + (regime ? ' ' + regime.toUpperCase() : '')
}

// Lines of the form 2044, for the ones of the form 2072
const OWNER_LINES = { 1: 211, 2: 212, 3: 213, 4: 214, 5: 215, 6: 221, 7: 222, 8: 223, 9: 224, 10: 225, 11: 226, 12: 227, 13: 229, 14: 230, 15: 228, 16: 240, 17: 250, 18: 261 }

/** Number of a line of the property income, on the form of an SCI (2072) or of an owner (2044). */
export function getFormLine (line, isOwner) {
  return isOwner ? OWNER_LINES[line] : line
}

/** The whole activity declares the VAT, and not only the commissions of the foreign platforms. */
export function isVatLiable ({ vat, vatscope } = {}) {
  return !!vat && vatscope !== 'commissions'
}

/** The VAT number of a French company comes from its SIREN number. */
export function getVatNumber (siren) {
  return 'FR' + String((12 + 3 * (Number(siren) % 97)) % 97).padStart(2, '0') + siren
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
    /** An owner in their own name, without company. */
    isOwner () {
      return this.regime === 'bic'
    },
    canWrite () {
      return this.condoStore.hasWritePermission
    }
  },
  methods: {
    formatDay,
    formatLastDay,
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
      this.$refs.dialog.open({ saved: () => this.refresh(), ...options })
    },
    askRemoval (name, path) {
      this.openForm({
        title: this.$t('form.delete.title'), text: this.$t('sci.removal', { name }), confirm: true, save: () => SCIService.remove(this.condoid, path)
      })
    }
  }
}
