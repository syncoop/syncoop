<template>
  <div>
    <v-select v-model="division.type" :label="$t('expense.division.type')" required
      :items="divisionTypes" item-title="label" item-value="value" :rules="$rules('required', $t('expense.division.type'))"></v-select>
    <v-select v-if="division.type === 'key'" v-model="division.key" :label="$t('sharekey.title')" required
      :items="keys" item-title="label" item-value="_id" :rules="$rules('required', $t('sharekey.title'))"></v-select>
    <v-select v-else v-model="division.estates" :label="$t('expense.division.estates')" multiple chips clearable
      :items="estates" item-title="num" item-value="_id"></v-select>
  </div>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'

export default {
  props: ['condoid', 'division'],
  data: () => ({
    keys: [],
    estates: []
  }),
  computed: {
    divisionTypes () {
      const types = ['fraction', 'equal', 'resident', ...(this.keys.length > 0 || this.division.type === 'key' ? ['key'] : [])]
      return types.map(value => ({ label: this.$t('expense.division.type_' + value), value }))
    }
  },
  mounted: function () {
    CondominiumService.getEstates(this.condoid, undefined, true).then(
      (estates) => {
        this.estates = estates
      },
      UIService.showRestError
    )
    SCIService.getShareKeys(this.condoid).then(
      (keys) => {
        this.keys = keys
      },
      UIService.showRestError
    )
  }
}
</script>
