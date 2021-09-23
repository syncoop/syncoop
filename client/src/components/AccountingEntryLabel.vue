<template>
  <span>
    <strong>{{ entry.label }}</strong>
    <v-tooltip bottom>
     <template v-slot:activator="{ on, attrs }">
       <v-icon small v-bind="attrs" v-on="on">{{ getEntryIcon(entry) }}</v-icon>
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
        icon = 'done'
      } else if (entry.state === 'canceled') {
        icon = 'close'
      } else {
        icon = 'schedule'
      }
      return icon
    }
  }
}
</script>
