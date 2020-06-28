<template>
  <span>
    <md-button class="md-dense" v-for="(lang, i) in langs()" :key="`Lang${i}`" @click="changeLanguage(lang)">
      {{ lang }}
    </md-button>
   </span>
</template>

<script>
import LangService from '@/services/LangService.js'

export default {
  name: 'locale-changer',
  methods: {
    langs () {
      const langs = LangService.getLanguages()
      const index = langs.indexOf(this.$store.state.lang.language)
      if (index > -1) {
        langs.splice(index, 1)
      }
      return langs
    },
    changeLanguage (language) {
      this.$store.dispatch('lang/change', language)
      this.$forceUpdate()
    }
  }
}
</script>
