export const ui = {
  namespaced: true,
  state: {
    theme: 'blue',
    error: {
      show: false,
      title: null,
      message: null
    }
  },
  actions: {
    changeTheme ({ commit }, theme) {
      commit('themeChanged', theme)
    },
    showError ({ commit }, error, errorTitle = undefined) {
      commit('errorChanged', error, errorTitle)
    },
    closeError ({ commit }) {
      commit('errorClosed')
    }
  },
  mutations: {
    themeChanged (state, theme) {
      state.theme = theme
    },
    errorChanged (state, error, errorTitle = undefined) {
      state.error.title = errorTitle
      state.error.message = error
      state.error.show = true
    },
    errorClosed (state) {
      state.error.show = false
    }
  }
}
