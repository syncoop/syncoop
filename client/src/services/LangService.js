import i18n from '../plugins/i18n'
import { localize } from 'vee-validate'
import countries from 'i18n-iso-countries'

const allowedLangs = ['en', 'fr']

class LangService {
  loadLanguage (language) {
    i18n.locale = language
    localize(language, require('vee-validate/dist/locale/' + language + '.json'))
    countries.registerLocale(require('i18n-iso-countries/langs/' + language + '.json'))
  }

  getLanguages () {
    return [...allowedLangs]
  }
}

export default new LangService()
