import Vue from 'vue'
import Vuex from 'vuex'

import { auth } from './AuthModule'
import { lang } from './LangModule'
import { ui } from './UIModule'
import { locale } from './LocaleModule'

Vue.use(Vuex)

export default new Vuex.Store({
  modules: {
    auth,
    lang,
    locale,
    ui
  }
})
