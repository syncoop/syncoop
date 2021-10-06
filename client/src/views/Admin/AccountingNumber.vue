<template>
  <div>
    <AccountingNumberForm :number="number" />
  </div>
</template>

<script>
import AccountingNumberForm from '@/components/form/AccountingNumberForm.vue'
import AccountingService from '@/services/AccountingService'
import UIService from '@/services/UIService'

export default {
  name: 'AccountingNumber',
  components: {
    AccountingNumberForm
  },
  data: () => ({
    number: {
      refs: {}
    }
  }),
  mounted: function () {
    AccountingService.getAccountingNumber(this.$route.params.numberid, true).then(
      (number) => {
        this.number = number
      },
      UIService.showRestError
    )
  }
}
</script>
