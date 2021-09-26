<template>
    <validation-provider :name="$t('budget.title')" rules="required" v-slot="{ errors }">
      <v-select v-model="budgets" :label="$t('budget.title')" @change="onSelectionChanged"
        :items="allbudgets" item-text="label" item-value="_id" :disabled="disabled"
        chips multiple :error-messages="errors"></v-select>
    </validation-provider>
</template>
<script>
import CondominiumService from '../../services/CondominiumService'
export default {
  name: 'BudgetSelection',
  props: ['condoid', 'budgets', 'disabled'],
  data: () => ({
    allbudgets: []
  }),
  mounted: function () {
    CondominiumService.getBudgets(this.condoid).then(
      (budgets) => {
        this.allbudgets = budgets
      }
    )
  },
  methods: {
    onSelectionChanged (budgets) {
      this.$emit('onSelectionChanged', budgets)
    }
  }
}
</script>
