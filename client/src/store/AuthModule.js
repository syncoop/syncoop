import AuthService from '../services/AuthService'

const user = JSON.parse(localStorage.getItem('user'))
function populateState (state, user) {
  if (!state.status) {
    state.status = {}
  }
  state.status.loggedIn = (user !== undefined && user !== null)
  state.status.isAdmin = (user && user.roles) ? user.roles.includes('ROLE_ADMIN') : false
  state.user = user
}
const initialState = {}
populateState(initialState, user)

export const auth = {
  namespaced: true,
  state: initialState,
  actions: {
    login ({ commit }, user) {
      return AuthService.login(user.username, user.password).then(
        user => {
          commit('loginSuccess', user)
          return Promise.resolve(user)
        },
        error => {
          commit('loginFailure')
          return Promise.reject(error)
        }
      )
    },
    logout ({ commit }) {
      AuthService.logout()
      commit('logout')
    },
    register ({ commit }, user) {
      return AuthService.register(user).then(
        response => {
          commit('registerSuccess')
          return Promise.resolve(response.data)
        },
        error => {
          commit('registerFailure')
          return Promise.reject(error)
        }
      )
    }
  },
  mutations: {
    loginSuccess (state, user) {
      populateState(state, user)
    },
    loginFailure (state) {
      state.status.loggedIn = false
      state.status.isAdmin = false
      state.user = null
    },
    logout (state) {
      state.status.loggedIn = false
      state.status.isAdmin = false
      state.user = null
    },
    registerSuccess (state) {
      state.status.loggedIn = false
      state.status.isAdmin = false
    },
    registerFailure (state) {
      state.status.loggedIn = false
      state.status.isAdmin = false
    }
  }
}
