<template>
  <span>
    <span v-if="dvalue > 0 && !nomark">+</span>
    <span>{{ dvalue }} {{ $store.state.locale.unit_money_acronym }}</span>
  </span>
</template>
<script>
export default {
  props: ['value', 'colored', 'nomark'],
  data: () => ({
    dvalue: 0
  }),
  mounted: function () {
    if (this.value === undefined) {
      this.dvalue = 0
    } else {
      this.dvalue = parseInt(this.value)
    }
  },
  methods: {
  }
}
</script>
