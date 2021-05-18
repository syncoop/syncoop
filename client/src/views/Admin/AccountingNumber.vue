<template>
  <div>
    <AccountingNumberForm :number="number" />

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>

<script>
import AccountingNumberForm from '../../components/form/AccountingNumberForm.vue'
import AccountingService from '@/services/AccountingService'

export default {
  name: 'AccountingNumber',
  components: {
    AccountingNumberForm
  },
  data: () => ({
    number: {
      refs: {}
    },
    showError: false,
    latestError: null
  }),
  mounted: function () {
    AccountingService.getAccountingNumber(this.$route.params.numberid, true).then(
      (number) => {
        this.number = number
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  }
}
</script>
