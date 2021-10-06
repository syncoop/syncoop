<template>
  <div>
    <AccountingEntryForm :condoid="$route.params.condoid" :exerciseid="$route.params.exerciseid" update="true" :entry="entry" />
  </div>
</template>

<script>
import AccountingEntryForm from '../../components/form/AccountingEntryForm.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'AccountingEntry',
  components: {
    AccountingEntryForm
  },
  data: () => ({
    entry: {}
  }),
  mounted: function () {
    CondominiumService.getAccountingEntry(this.$route.params.condoid, this.$route.params.entryid).then(
      (entry) => {
        this.entry = entry
      },
      UIService.showRestError
    )
  }
}
</script>
