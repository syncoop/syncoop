export const locale = {
  namespaced: true,
  state: {
    region: 'en',
    unit_surface: 'meter',
    unit_money: 'euro'
  },
  actions: {
    changeRegion ({ commit }, region) {
      commit('regionChanged', region)
    },
    changeSurfaceUnit ({ commit }, surface) {
      commit('surfaceUnitChanged', surface)
    },
    changeMoneyUnit ({ commit }, money) {
      commit('moneyUnitChanged', money)
    }
  },
  mutations: {
    regionChanged (state, region) {
      state.region = region
    },
    surfaceUnitChanged (state, surface) {
      state.unit_surface = surface
    },
    moneyUnitChanged (state, money) {
      state.unit_money = money
    }
  }
}
