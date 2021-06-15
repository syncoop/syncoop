<template>
  <div>
    <AccountingAccounts
      :condoid="$route.params.condoid"
      :exerciseid="$route.params.exerciseid"
      :numberid="$route.params.numberid"
      :accountid="$route.params.accountid" />
  </div>
</template>
<script>
import AccountingAccounts from '../../components/AccountingAccounts.vue'
export default {
  name: 'AccountingHistory',
  components: {
    AccountingAccounts
  }
}
</script>
