export const ui = {
  namespaced: true,
  state: { theme: 'blue' },
  actions: {
    changeTheme ({ commit }, theme) {
      commit('themeChanged', theme)
    }
  },
  mutations: {
    themeChanged (state, theme) {
      state.theme = theme
    }
  }
}
