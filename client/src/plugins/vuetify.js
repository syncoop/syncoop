import 'roboto-fontface/css/roboto/roboto-fontface.css'
import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { en, fr } from 'vuetify/locale'

export default createVuetify({
  locale: {
    locale: 'en',
    fallback: 'en',
    messages: { en, fr }
  },
  theme: {
    defaultTheme: 'light',
    themes: {
      light: {
        colors: {
          primary: '#1976D2',
          link: '#1565C0',
          secondary: '#424242',
          accent: '#82B1FF',
          error: '#FF5252',
          info: '#1976D2',
          success: '#4CAF50',
          warning: '#FFC107'
        }
      }
    }
  }
})
