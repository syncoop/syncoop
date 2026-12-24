import countries from 'i18n-iso-countries'
import countriesEn from 'i18n-iso-countries/langs/en.json'
import countriesFr from 'i18n-iso-countries/langs/fr.json'
import i18n from '../plugins/i18n'
import vuetify from '../plugins/vuetify'

const allowedLangs = ['en', 'fr']

countries.registerLocale(countriesEn)
countries.registerLocale(countriesFr)

class LangService {
  loadLanguage (language) {
    i18n.global.locale.value = language
    vuetify.locale.current.value = language
    document.documentElement.lang = language
  }

  getLanguages () {
    return [...allowedLangs]
  }
}

export default new LangService()
