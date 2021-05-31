<template>
  <span>
    <span v-if="value > 0">+</span>
    <span>{{ value }} €</span>
  </span>
</template>
<script>
export default {
  props: ['value', 'colored'],
  mounted: function () {
    if (this.value === undefined) {
      this.value = 0
    } else {
      this.value = parseInt(this.value)
    }
  },
  methods: {
  }
}
</script>
