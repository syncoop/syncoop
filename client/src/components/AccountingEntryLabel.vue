<template>
  <span>
    <strong>{{ entry.label }}</strong>
    <v-tooltip location="bottom">
     <template v-slot:activator="{ props }">
       <v-icon size="small" v-bind="props">{{ getEntryIcon(entry) }}</v-icon>
     </template>
     <span>{{ $t('accounting.entry.lastupdate') }} {{ entry.lastupdate }}</span>
    </v-tooltip>
  </span>
</template>
<script>
export default {
  name: 'AccountingEntryLabel',
  props: ['entry'],
  methods: {
    getEntryIcon (entry) {
      let icon
      if (entry.state === 'confirmed') {
        icon = 'mdi-check'
      } else if (entry.state === 'canceled') {
        icon = 'mdi-close'
      } else {
        icon = 'mdi-clock-outline'
      }
      return icon
    }
  }
}
</script>
