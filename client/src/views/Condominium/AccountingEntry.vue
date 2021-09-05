<template>
  <div>
    <AccountingEntryForm :condoid="$route.params.condoid" :exerciseid="$route.params.exerciseid" update="true" :entry="entry" />
    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>

<script>
import AccountingEntryForm from '../../components/form/AccountingEntryForm.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'AccountingEntry',
  components: {
    AccountingEntryForm
  },
  data: () => ({
    entry: {},
    showError: false,
    latestError: null
  }),
  mounted: function () {
    CondominiumService.getAccountingEntry(this.$route.params.condoid, this.$route.params.entryid).then(
      (entry) => {
        this.entry = entry
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
