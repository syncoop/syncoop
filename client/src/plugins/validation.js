import i18n from './i18n'

const isEmpty = value => value === undefined || value === null || value === '' ||
  (Array.isArray(value) && value.length === 0)

const validators = {
  required: value => !isEmpty(value) && String(value).trim() !== '',
  email: value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
  min: (value, length) => String(value).length >= Number(length),
  phone: value => /^\+?[\d\s().-]{6,25}$/.test(value),
  numeric: value => /^[0-9]+$/.test(value),
  username: value => value.length >= 3 && value.length <= 30 && /^[\p{L}0-9._-]+$/u.test(value),
  alpha: value => /^\p{L}+$/u.test(value)
}

/**
 * Build Vuetify rules from a short definition, such as `required|alpha|min:3`.
 */
export function rules (definition, field) {
  return definition.split('|').map(rule => {
    const [name, param] = rule.split(':')
    return value => {
      if (name !== 'required' && isEmpty(value)) {
        return true
      }
      return validators[name](value, param) || i18n.global.t('validation.' + name, { field, param })
    }
  })
}

/**
 * Run the callback once the submitted v-form is known to be valid.
 */
export async function validated (event, callback) {
  const { valid } = await event
  if (valid) {
    callback()
  }
}

export default {
  install (app) {
    app.config.globalProperties.$rules = rules
    app.config.globalProperties.$validated = validated
  }
}
