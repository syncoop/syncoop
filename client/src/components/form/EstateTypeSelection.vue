<template>
  <v-select :items="items" />
</template>

<script>
export default {
  name: 'EstateTypeSelection',
  props: { automatic: Boolean },
  computed: {
    items () {
      const types = ['appartment', 'cellar', 'parking_space', 'attic', 'garden']
      const items = types.map(value => ({ title: this.$t('estate.type_' + value), value }))
      if (this.automatic) items.unshift({ title: this.$t('estate.shares.auto'), value: '' })
      return items
    }
  }
}
</script>
