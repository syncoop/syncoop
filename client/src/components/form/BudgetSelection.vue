<template>
    <validation-provider :name="$t('budget.title')" rules="required" v-slot="{ errors }">
      <v-select v-model="budgetid" :label="$t('budget.title')" @change="onSelectionChanged"
        :items="budgets" item-text="label" item-value="_id" :disabled="disabled" :error-messages="errors"></v-select>
    </validation-provider>
</template>
<script>
import CondominiumService from '../../services/CondominiumService'
export default {
  name: 'BudgetSelection',
  props: ['condoid', 'budgetid', 'disabled'],
  data: () => ({
    budgets: []
  }),
  mounted: function () {
    CondominiumService.getBudgets(this.condoid).then(
      (budgets) => {
        this.budgets = budgets
      }
    )
  },
  methods: {
    onSelectionChanged (budgetid) {
      this.$emit('onSelectionChanged', this.budgets.find(budget => budget._id === budgetid))
    }
  }
}
</script>
