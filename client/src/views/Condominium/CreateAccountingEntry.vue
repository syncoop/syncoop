<template>
  <div>
    <AccountingEntryForm :condoid="$route.params.condoid" :exerciseid="$route.params.exerciseid" :entry="entry" />
  </div>
</template>

<script>
import AccountingEntryForm from '../../components/form/AccountingEntryForm.vue'

export default {
  name: 'CreateAccountingEntry',
  components: {
    AccountingEntryForm
  },
  data: () => ({
    entry: {
      splits: [
        { credit: 0 },
        { debit: 0 }
      ]
    }
  })
}
</script>
