<template>
  <div>
    <v-text-field v-model="estate.num" :disabled="sending" :label="$t('estate.num')"
      :rules="$rules('required', $t('estate.num'))" required></v-text-field>
    <EstateTypeSelection v-model="estate.type" :label="$t('estate.type')"
      :rules="$rules('required', $t('estate.type'))" />
    <v-text-field type="number" min="0" v-model="estate.area" :disabled="sending" :label="$t('estate.area') + ' (' + surfaceUnit + ')'" step="any"
      :rules="$rules('required', $t('estate.surface'))" required></v-text-field>
    <v-text-field type="number" min="0" v-model="estate.fraction" :disabled="sending" :label="$t('estate.fraction')"
      :rules="$rules('required', $t('estate.fraction'))" required></v-text-field>
    <v-text-field type="number" min="0" v-model="estate.resident" :disabled="sending" :label="$t('estate.resident')"
      placeholder="0" :rules="$rules('numeric', $t('estate.resident'))"></v-text-field>
    <EstatesetSelection :condoid="condoid" :estate="estate" />
  </div>
</template>

<script>
import { useCondoStore } from '@/store/condo'
import EstateTypeSelection from './EstateTypeSelection.vue'
import EstatesetSelection from './EstatesetSelection.vue'

export default {
  name: 'Estate',
  computed: {
    surfaceUnit () {
      return useCondoStore().properties.unit_surface === 'feet' ? 'ft²' : 'm²'
    }
  },
  props: ['condoid', 'estate', 'sending'],
  components: {
    EstatesetSelection,
    EstateTypeSelection
  }
}
</script>
