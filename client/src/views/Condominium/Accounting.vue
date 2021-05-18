<template>
  <div>
    <h5 class="v-heading text-h5 mb-5">{{ $t('menu.accounting') }}</h5>
    <v-tabs>
      <v-tab href="#entries">
        {{ $t('accounting.entries') }}
      </v-tab>
      <v-tab-item id="entries" key="entries">
        <AccountingEntries />
      </v-tab-item>
    </v-tabs>
  </div>
</template>

<script>
import AccountingEntries from '../../components/AccountingEntries.vue'

export default {
  name: 'Accounting',
  components: {
    AccountingEntries
  }
}
</script>
