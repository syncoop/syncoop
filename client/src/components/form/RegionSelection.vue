<template>
  <validation-provider :name="$t('condo.region')" rules="" v-slot="{ errors }">
    <v-select v-model="region" :label="$t('condo.region')"
      :items="regions" :error-messages="errors"></v-select>
  </validation-provider>
</template>
<script>
import LangService from '@/services/LangService.js'

export default {
  props: ['region'],
  computed: {
    regions () {
      return LangService.getLanguages()
    }
  }
}
</script>
