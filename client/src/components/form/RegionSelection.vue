<template>
  <validation-provider :name="$t('condo.region')" rules="" v-slot="{ errors }">
    <v-select v-model="newregion" :label="$t('condo.region')"
      :items="regions" :error-messages="errors" @change="regionChanged"></v-select>
  </validation-provider>
</template>
<script>
import LangService from '@/services/LangService.js'

export default {
  props: ['region'],
  data: () => ({
    newregion: 'en'
  }),
  computed: {
    regions () {
      return LangService.getLanguages()
    }
  },
  mounted: function () {
    this.newregion = this.region
  },
  methods: {
    regionChanged () {
      this.$emit('change', this.newregion)
    }
  }
}
</script>
