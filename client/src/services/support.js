import { shallowRef } from 'vue'

export const support = shallowRef(JSON.parse(globalThis.sessionStorage?.getItem('support') || 'null'))

export function setSupport (value) {
  support.value = value
  if (value) sessionStorage.setItem('support', JSON.stringify(value))
  else globalThis.sessionStorage?.removeItem('support')
}
