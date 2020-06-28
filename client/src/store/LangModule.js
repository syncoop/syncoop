import LangService from '../services/LangService.js'

const initialState = { language: 'en' }
const storedlang = localStorage.getItem('lang')
if (storedlang) {
  initialState.language = storedlang
} else {
  let browserlang = navigator.language || navigator.userLanguage
  if (browserlang) {
    browserlang = browserlang.split('-')[0]
    if (LangService.getLanguages().includes(browserlang)) {
      initialState.language = browserlang
    }
  }
}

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
