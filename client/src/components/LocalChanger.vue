<template>
  <span>
    <v-btn v-for="(lang, i) in langs()" :key="`Lang${i}`" @click="changeLanguage(lang)" variant="text">
      {{ lang }}
    </v-btn>
   </span>
</template>

<script>
import { mapStores } from 'pinia'
import { useLangStore } from '@/store/lang'
import { useAuthStore } from '@/store/auth'
import UserService from '@/services/UserService'
import LangService from '@/services/LangService.js'

export default {
  name: 'locale-changer',
  computed: {
    ...mapStores(useAuthStore, useLangStore)
  },
  methods: {
    langs () {
      const langs = LangService.getLanguages()
      const index = langs.indexOf(this.langStore.language)
      if (index > -1) {
        langs.splice(index, 1)
      }
      return langs
    },
    changeLanguage (language) {
      this.langStore.change(language)
      if (this.authStore.status.loggedIn) {
        UserService.saveLanguage()
      }
      this.$forceUpdate()
    }
  }
}
</script>
