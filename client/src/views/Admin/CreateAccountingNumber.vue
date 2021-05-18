<template>
  <div>
    <AccountingNumberForm :number="number" />
  </div>
</template>

<script>
import AccountingNumberForm from '../../components/form/AccountingNumberForm.vue'

export default {
  name: 'CreateAccountingNumber',
  components: {
    AccountingNumberForm
  },
  data: () => ({
    number: {}
  }),
  mounted: function () {
    if (this.$route.query.nclass) {
      this.number.nclass = this.$route.query.nclass
    }
    if (this.$route.query.parent) {
      this.number.parent = this.$route.query.parent
    }
  }
}
</script>
