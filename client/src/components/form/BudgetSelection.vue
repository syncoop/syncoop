<template>
    <v-select :model-value="budgets" :label="$t('budget.title')" @update:model-value="onSelectionChanged"
      :items="allbudgets" item-title="label" item-value="_id" :disabled="disabled"
      chips multiple :rules="$rules('required', $t('budget.title'))"></v-select>
</template>
<script>
import CondominiumService from '../../services/CondominiumService'
export default {
  name: 'BudgetSelection',
  props: ['condoid', 'budgets', 'disabled'],
  emits: ['onSelectionChanged'],
  data: () => ({
    allbudgets: []
  }),
  mounted: function () {
    CondominiumService.getBudgets(this.condoid).then(
      (budgets) => {
        this.allbudgets = budgets.filter(budget => !budget.finished || this.budgets?.includes(budget._id))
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
