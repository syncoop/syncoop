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
    getCondo: state => JSON.parse(JSON.stringify(state.properties)),
    hasReadPermission: state => !!state.properties.refs?.permissions?.includes('read'),
    hasWritePermission: state => !!state.properties.refs?.permissions?.includes('write')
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
