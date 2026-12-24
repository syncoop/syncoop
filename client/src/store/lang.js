import { defineStore } from 'pinia'
import LangService from '@/services/LangService'

function getInitialLanguage () {
  const stored = localStorage.getItem('lang')
  if (stored) {
    return stored
  }
  const browser = (navigator.language || '').split('-')[0]
  return LangService.getLanguages().includes(browser) ? browser : 'en'
}

export const useLangStore = defineStore('lang', {
  state: () => ({
    language: getInitialLanguage()
  }),
  actions: {
    change (language) {
      localStorage.setItem('lang', language)
      LangService.loadLanguage(language)
      this.language = language
    }
  }
})
