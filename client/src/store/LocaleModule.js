function getMoneyAcronym (money) {
  if (money === 'dollar') {
    return '$'
  }

  return '€'
}

function getCondoState (state, condoid) {
  if (state.condominiums.condoid === undefined) {
    state.condominiums[condoid] = {
      region: 'en',
      unit_surface: 'meter',
      unit_money: 'euro',
      unit_money_acronym: '€'
    }
  }

  return state.condominiums[condoid]
}

export const locale = {
  namespaced: true,
  state: {
    condominiums: { }
  },
  actions: {
    changeRegion ({ commit }, data) {
      commit('regionChanged', data)
    },
    changeSurfaceUnit ({ commit }, data) {
      commit('surfaceUnitChanged', data)
    },
    changeMoneyUnit ({ commit }, data) {
      commit('moneyUnitChanged', data)
    }
  },
  mutations: {
    regionChanged (state, data) {
      const condostate = getCondoState(state, data.condoid)
      condostate.region = data.region
    },
    surfaceUnitChanged (state, data) {
      const condostate = getCondoState(state, data.condoid)
      condostate.unit_surface = data.surface
    },
    moneyUnitChanged (state, data) {
      const condostate = getCondoState(state, data.condoid)
      condostate.unit_money = data.money
      condostate.unit_money_acronym = getMoneyAcronym(data.money)
    }
  }
}
