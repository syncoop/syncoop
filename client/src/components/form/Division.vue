<template>
  <div>
    <validation-provider :name="$t('expense.division.type')" rules="required" v-slot="{ errors }">
      <v-select v-model="division.type" :label="$t('expense.division.type')" required
        :items="divisionTypes" item-text="label" item-value="value" :error-messages="errors"></v-select>
    </validation-provider>
    <validation-provider :name="$t('expense.division.estates')" v-slot="{ errors }">
      <v-select v-model="division.estates" :label="$t('expense.division.estates')" multiple chips clearable
        :items="estates" item-text="num" item-value="_id" :error-messages="errors"></v-select>
    </validation-provider>
    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
export default {
  props: ['condoid', 'division'],
  data: () => ({
    showError: false,
    latestError: null,
    divisionTypes: [],
    estates: []
  }),
  mounted: function () {
    CondominiumService.getEstates(this.condoid, undefined, true).then(
      (estates) => {
        this.estates = estates
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )

    this.divisionTypes = [
      { label: this.$t('expense.division.type_fraction'), value: 'fraction' },
      { label: this.$t('expense.division.type_equal'), value: 'equal' },
      { label: this.$t('expense.division.type_resident'), value: 'resident' }
    ]
  }
}
</script>
