import LangService from '../services/LangService.js'

const storedlang = localStorage.getItem('lang')
const browserlang = navigator.language || navigator.userLanguage
const initialState = storedlang ? { language: storedlang } : (browserlang
  ? { language: browserlang }
  : { language: 'en' })

export const lang = {
  namespaced: true,
  state: initialState,
  actions: {
    change ({ commit }, language) {
      localStorage.setItem('lang', language)
      LangService.loadLanguage(language)
      commit('langChanged', language)
    }
  },
  mutations: {
    langChanged (state, language) {
      state.language = language
    }
  }
}
