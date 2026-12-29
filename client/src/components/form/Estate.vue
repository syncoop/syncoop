<template>
  <div>
    <v-text-field v-model="estate.num" :disabled="sending" :label="$t('estate.num')"
      :rules="$rules('required', $t('estate.num'))" required></v-text-field>
    <EstateTypeSelection v-model="estate.type" :label="$t('estate.type')"
      :rules="$rules('required', $t('estate.type'))" />
    <v-text-field type="number" min="0" v-model="estate.area" :disabled="sending" :label="$t('estate.area')"
      :rules="$rules('required', $t('estate.surface'))" required></v-text-field>
    <v-text-field type="number" min="0" v-model="estate.fraction" :disabled="sending" :label="$t('estate.fraction')"
      :rules="$rules('required', $t('estate.fraction'))" required></v-text-field>
    <v-text-field type="number" min="0" v-model="estate.resident" :disabled="sending" :label="$t('estate.resident')"
      :rules="$rules('required', $t('estate.resident'))" required></v-text-field>
    <EstatesetSelection :condoid="condoid" :estate="estate" />
  </div>
</template>

<script>
import EstateTypeSelection from './EstateTypeSelection.vue'
import EstatesetSelection from './EstatesetSelection.vue'

export default {
  name: 'Estate',
  props: ['condoid', 'estate', 'sending'],
  components: {
    EstatesetSelection,
    EstateTypeSelection
  }
}
</script>
