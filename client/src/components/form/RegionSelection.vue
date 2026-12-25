<template>
  <v-select v-model="newregion" :label="$t('condo.region')"
    :items="regions" @update:model-value="regionChanged"></v-select>
</template>
<script>
import LangService from '@/services/LangService.js'

export default {
  props: ['region'],
  emits: ['change'],
  data: () => ({
    newregion: 'en'
  }),
  computed: {
    regions () {
      return LangService.getLanguages()
    }
  },
  watch: {
    region: {
      immediate: true,
      handler (region) {
        this.newregion = region
      }
    }
  },
  methods: {
    regionChanged () {
      this.$emit('change', this.newregion)
    }
  }
}
</script>
