function getMoneyAcronym (money) {
  if (money === 'dollar') {
    return '$'
  }

  return '€'
}

const initialState = {
  id: undefined,
  properties: {},
  locale: {
    region: 'en',
    unit_surface: 'meter',
    unit_money: 'euro',
    unit_money_acronym: '€'
  }
}

export const condo = {
  namespaced: true,
  state: initialState,
  actions: {
    changeCondo ({ commit }, data) {
      commit('condoChanged', data)
    },
    changeSurfaceUnit ({ commit }, data) {
      commit('surfaceUnitChanged', data)
    },
    changeMoneyUnit ({ commit }, data) {
      commit('moneyUnitChanged', data)
    }
  },
  getters: {
    getCondo: state => {
      return JSON.parse(JSON.stringify(state.properties))
    },
    hasReadPermission: state => {
      return state.properties.refs.permissions.includes('read')
    },
    hasWritePermission: state => {
      return state.properties.refs.permissions.includes('write')
    }
  },
  mutations: {
    condoChanged (state, data) {
      state.id = data.condo._id
      state.properties = data.condo
      state.locale.region = data.condo.region
    },
    surfaceUnitChanged (state, data) {
      state.locale.unit_surface = data.surface
    },
    moneyUnitChanged (state, data) {
      state.locale.unit_money = data.money
      state.locale.unit_money_acronym = getMoneyAcronym(data.money)
    }
  }
}
