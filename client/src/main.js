import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import config from './config'
import i18n from './plugins/i18n'
import vuetify from './plugins/vuetify'
import validation from './plugins/validation'
import format from './plugins/format'
import DateField from './components/form/DateField.vue'
import LangService from './services/LangService'
import { useLangStore } from './store/lang'

import './assets/scss/syncoop.scss'
import './assets/scss/brick.scss'

document.title = config.VITE_TITLE

const app = createApp(App)
app.config.globalProperties.envconfig = config

app.use(createPinia())
LangService.loadLanguage(useLangStore().language)

app.use(i18n)
app.use(vuetify)
app.use(validation)
app.use(format)
app.use(router)
app.component('DateField', DateField)
app.mount('#app')
