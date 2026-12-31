import { profile, startDemo, demoHome, exampleBase } from './demo'
import { publicContent } from './public-content'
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
import { useCondoStore } from './store/condo'
import { useLangStore } from './store/lang'

import './assets/scss/syncoop.scss'
import './assets/scss/brick.scss'

if (!document.querySelector('link[rel="canonical"]')) document.title = config.VITE_TITLE
if (profile) {
  const robots = document.createElement('meta')
  robots.name = 'robots'
  robots.content = 'noindex,nofollow'
  document.head.append(robots)
  try {
    await startDemo()
  } catch {
    location.replace(demoHome)
    throw new Error('Démonstration indisponible')
  }
}

const app = createApp(App)
app.config.globalProperties.envconfig = config

app.use(createPinia())
if (profile) useLangStore().language = 'fr'
LangService.loadLanguage(publicContent ? 'fr' : useLangStore().language)

app.use(i18n)

// The pages shared with the condominiums have some other words for an SCI, and for an owner in their own name
const translate = app.config.globalProperties.$t
app.config.globalProperties.$t = (key, ...parameters) => {
  const { isSCI, isOwner } = useCondoStore()
  const wordings = isSCI && router.currentRoute.value.path.includes('/condominium/') ? [...(isOwner ? ['sci.wording_owner.'] : []), 'sci.wording.'].map(prefix => prefix + key) : []
  return translate(wordings.find(wording => i18n.global.te(wording)) || key, ...parameters)
}
app.use(vuetify)
app.use(validation)
app.use(format)
if (profile) await router.replace(exampleBase() + 'dashboard')
app.use(router)
app.component('DateField', DateField)
app.mount('#app')

// Installed on a phone, the application opens a page which explains that the network is missing
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => undefined)
}
