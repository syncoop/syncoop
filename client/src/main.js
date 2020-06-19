import Vue from 'vue'
import App from './App.vue'
import router from './router'
import store from './store'
import i18n from '@/plugins/i18n'

import { MdApp, MdDrawer, MdButton, MdBadge, MdContent, MdTabs, MdCard, MdLayout, MdSnackbar, MdField, MdMenu, MdList, MdProgress, MdAutocomplete, MdToolbar, MdAvatar, MdSteppers, MdEmptyState, MdDivider, MdCheckbox, MdTable, MdRipple } from 'vue-material/dist/components'
import 'vue-material/dist/vue-material.min.css'
import 'vue-material/dist/theme/default.css'
import './assets/scss/syncoop.scss'

import { ValidationProvider, ValidationObserver, extend, localize } from 'vee-validate'
import { required, email, min, max, numeric, alpha } from 'vee-validate/dist/rules'
import en from 'vee-validate/dist/locale/en.json'
import fr from 'vee-validate/dist/locale/fr.json'

extend('required', required)
extend('email', email)
extend('min', min)
extend('max', max)
extend('numeric', numeric)
extend('alpha', alpha)

localize({
  en,
  fr
})

Vue.use(MdApp)
Vue.use(MdDrawer)
Vue.use(MdBadge)
Vue.use(MdButton)
Vue.use(MdContent)
Vue.use(MdTabs)
Vue.use(MdCard)
Vue.use(MdLayout)
Vue.use(MdSnackbar)
Vue.use(MdField)
Vue.use(MdMenu)
Vue.use(MdList)
Vue.use(MdProgress)
Vue.use(MdAutocomplete)
Vue.use(MdToolbar)
Vue.use(MdAvatar)
Vue.use(MdSteppers)
Vue.use(MdEmptyState)
Vue.use(MdDivider)
Vue.use(MdCheckbox)
Vue.use(MdTable)
Vue.use(MdRipple)

Vue.component('ValidationProvider', ValidationProvider)
Vue.component('ValidationObserver', ValidationObserver)

Vue.config.productionTip = false

new Vue({
  router,
  store,
  i18n,
  render: h => h(App)
}).$mount('#app')
