<template>
  <div>
    <validation-provider :name="$t('estate.num')" rules="required" v-slot="{ errors }">
      <v-text-field v-model="estate.num" :disabled="sending" :label="$t('estate.num')"
        :error-messages="errors" required></v-text-field>
    </validation-provider>
    <validation-provider :name="$t('estate.type')" rules="required" v-slot="{ errors }">
      <v-select v-model="estate.type" :label="$t('estate.type')"
        :items="estateTypes" item-text="label" item-value="value" :error-messages="errors"></v-select>
    </validation-provider>
    <validation-provider :name="$t('estate.surface')" rules="required" v-slot="{ errors }">
      <v-text-field type="number" min="0" v-model="estate.area" :disabled="sending" :label="$t('estate.area')"
        :error-messages="errors" required></v-text-field>
    </validation-provider>
    <validation-provider :name="$t('estate.fraction')" rules="required" v-slot="{ errors }">
      <v-text-field type="number" min="0" v-model="estate.fraction" :disabled="sending" :label="$t('estate.fraction')"
        :error-messages="errors" required></v-text-field>
    </validation-provider>
    <validation-provider :name="$t('estate.resident')" rules="required" v-slot="{ errors }">
      <v-text-field type="number" min="0" v-model="estate.resident" :disabled="sending" :label="$t('estate.resident')"
        :error-messages="errors" required></v-text-field>
    </validation-provider>
    <EstatesetSelection :condoid="condoid" :estate="estate" />
  </div>
</template>

<script>
import EstatesetSelection from './EstatesetSelection.vue'

export default {
  name: 'Estate',
  props: ['condoid', 'estate'],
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
