<template>
  <span :class="{ 'text-red': colored && amount < 0 }">
    <span v-if="amount > 0 && !nomark">+</span>
    <span v-if="!nozero || amount !== 0">{{ text }}<template v-if="!nounit"> {{ condoStore.locale.unit_money_acronym }}</template></span>
  </span>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import { formatAmount } from '@/plugins/format'

export default {
  props: {
    value: { type: [Number, String], default: undefined },
    colored: Boolean,
    nomark: Boolean,
    nozero: Boolean,
    nounit: Boolean
  },
  computed: {
    ...mapStores(useCondoStore),
    amount () {
      return Math.round((Number(this.value) || 0) * 100) / 100
    },
    text () {
      return formatAmount(this.value)
    }
  }
}
</script>
