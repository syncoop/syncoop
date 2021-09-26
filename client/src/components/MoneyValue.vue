<template>
  <span :class="getColor()">
    <span v-if="dvalue > 0 && !nomark">+</span>
    <span>{{ dvalue }} {{ locale.unit_money_acronym }}</span>
  </span>
</template>
<script>
export default {
  props: ['value', 'colored', 'nomark'],
  data: () => ({
    dvalue: 0,
    locale: {}
  }),
  mounted: function () {
    this.setDValue(this.value)
    this.locale = this.$store.state.condo.locale
  },
  watch: {
    value: function (newVal, oldVal) {
      this.setDValue(newVal)
    }
  },
  methods: {
    setDValue (value) {
      if (value === undefined) {
        this.dvalue = 0
      } else {
        this.dvalue = parseFloat(value).toFixed(2)
      }
    },
    getColor () {
      if (this.colored && this.dvalue < 0) {
        return 'red--text'
      }
      return ''
    }
  }
}
</script>
