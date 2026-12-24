<template>
  <div>
    <v-text-field v-model="estate.num" :disabled="sending" :label="$t('estate.num')"
      :rules="$rules('required', $t('estate.num'))" required></v-text-field>
    <v-select v-model="estate.type" :label="$t('estate.type')"
      :items="estateTypes" item-title="label" item-value="value" :rules="$rules('required', $t('estate.type'))"></v-select>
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
import EstatesetSelection from './EstatesetSelection.vue'

export default {
  name: 'Estate',
  props: ['condoid', 'estate', 'sending'],
  components: {
    EstatesetSelection
  },
  data: () => ({
    estateTypes: []
  }),
  mounted: function () {
    this.estateTypes = [
      { label: this.$t('estate.type_appartment'), value: 'appartment' },
      { label: this.$t('estate.type_cellar'), value: 'cellar' },
      { label: this.$t('estate.type_parking_space'), value: 'parking_space' },
      { label: this.$t('estate.type_attic'), value: 'attic' },
      { label: this.$t('estate.type_garden'), value: 'garden' }
    ]
  }
}
</script>
