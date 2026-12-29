import { defineStore } from 'pinia'

export const useCondoStore = defineStore('condo', {
  state: () => ({
    id: undefined,
    properties: {},
    locale: {
      region: 'en',
      unit_surface: 'meter',
      unit_money: 'euro',
      unit_money_acronym: '€'
    }
  }),
  getters: {
    isSCI: state => state.properties.type === 'sci',
    // With the pages of an SCI, but without company
    isOwner: state => state.properties.company?.regime === 'bic',
    getCondo: state => JSON.parse(JSON.stringify(state.properties)),
    hasReadPermission: state => !!state.properties.refs?.permissions?.includes('read'),
    hasWritePermission: state => !!state.properties.refs?.permissions?.includes('write'),
    // The managers and the members, unlike the accountants
    canParticipate: state => !!state.properties.refs?.permissions?.includes('participate'),
    canBroadcast () {
      return this.canParticipate && (this.hasWritePermission || this.isSCI || this.properties.ownerBroadcasts === true)
    },
    // The managers and the accountants
    canAudit: state => !!state.properties.refs?.permissions?.some(permission => ['write', 'audit'].includes(permission)),
    /** Page with the balance sheet and the result of a year. */
    getStatementsLink: state => exerciseid => '/condominium/' + state.id + (state.properties.type === 'sci' ? '/result?tab=accounts&exercise=' + exerciseid : '/accounting/exercise/' + exerciseid + '/statements')
  },
  actions: {
    changeCondo (condo) {
      this.id = condo._id
      this.properties = condo
      this.locale.region = condo.region
    },
    changeSurfaceUnit (surface) {
      this.locale.unit_surface = surface
    },
    changeMoneyUnit (money) {
      this.locale.unit_money = money
      this.locale.unit_money_acronym = money === 'dollar' ? '$' : '€'
    }
  }
})
