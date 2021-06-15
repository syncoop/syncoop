<template>
  <span>
    <span v-if="dvalue > 0 && !nomark">+</span>
    <span>{{ dvalue }} {{ locale.unit_money_acronym }}</span>
  </span>
</template>
<script>
import CondominiumService from '@/services/CondominiumService'

export default {
  props: ['value', 'colored', 'nomark'],
  data: () => ({
    dvalue: 0,
    locale: {}
  }),
  mounted: function () {
    if (this.value === undefined) {
      this.dvalue = 0
    } else {
      this.dvalue = parseInt(this.value)
    }

    CondominiumService.getLocale(this.$route.params.condoid).then((locale) => {
      this.locale = locale
    })
  }
}
</script>
