import Vue from 'vue'
import App from './App.vue'
import router from './router'
import store from './store'
import i18n from '@/plugins/i18n'
import LangService from '@/services/LangService.js'

import VueMaterial from 'vue-material' // import all as we endup to use almost all components...
import 'vue-material/dist/vue-material.min.css'
import 'vue-material/dist/theme/default.css'
import './assets/scss/syncoop.scss'
import './assets/scss/brick.scss'

import { ValidationProvider, ValidationObserver, extend } from 'vee-validate'
import { required, email, min, max, numeric, alpha } from 'vee-validate/dist/rules'

extend('required', required)
extend('email', email)
extend('min', min)
extend('max', max)
extend('numeric', numeric)
extend('alpha', alpha)

LangService.loadLanguage(store.state.lang.language)

Vue.use(VueMaterial)

Vue.component('ValidationProvider', ValidationProvider)
Vue.component('ValidationObserver', ValidationObserver)

Vue.config.productionTip = false
if (!process.env.VUE_APP_TITLE) {
  process.env.VUE_APP_TITLE = 'Syncoop'
}
if (!process.env.VUE_APP_API_BASE) {
  process.env.VUE_APP_API_BASE = 'http://localhost:4000'
}
if (!process.env.VUE_APP_DEFAULT_COUNTRY) {
  process.env.VUE_APP_DEFAULT_COUNTRY = 'FR'
}
Vue.mixin({
  data: function () {
    return {
      get envconfig () {
        return process.env
      }
    }
  }
})

new Vue({
  router,
  store,
  i18n,
  render: h => h(App)
}).$mount('#app')
