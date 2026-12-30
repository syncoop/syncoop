<template>
  <div v-if="statements" id="statements" class="bg-white pa-6">
    <h1 class="text-headline-medium mb-1">{{ $t(condoStore.isSCI ? 'books.sheet' : 'books.statements') }}</h1>
    <p class="mb-6">
      <strong>{{ condoStore.properties.name }}</strong><template v-if="condoStore.properties.company?.siren"> - SIREN {{ condoStore.properties.company.siren }}</template><br />
      <template v-for="address in addresses" :key="address">{{ address }}<br /></template>
      {{ $t('accounting.fromdate') }} {{ $date(statements.exercise.fromdate) }} {{ $t('accounting.todate') }} {{ $date(statements.exercise.todate) }}
      <template v-if="statements.exercise.state !== 'closed'"><br /><strong>{{ $t('books.provisional') }}</strong> - {{ $t(condoStore.isSCI ? 'sci.accounts.estimated_help' : 'books.preview') }}</template>
    </p>
    <component :is="condoStore.isSCI ? 'SCIStatements' : 'Statements'" :statements="statements" />
    <p v-if="condoStore.isSCI" class="text-medium-emphasis">{{ $t('sci.accounts.notice') }}</p>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Statements from '@/components/books/Statements.vue'
import SCIStatements from '@/components/sci/SCIStatements.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'AccountingStatementsPDF',
  components: {
    SCIStatements,
    Statements
  },
  data: () => ({
    statements: undefined,
    addresses: []
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    const { condoid, exerciseid } = this.$route.params
    Promise.all([
      CondominiumService.getStatements(condoid, exerciseid),
      this.condoStore.isSCI ? [] : CondominiumService.getEstatesets(condoid)
    ]).then(([statements, sets]) => {
      this.addresses = [...new Set(sets.map(({ address }) => [address?.street, address?.postalcode, address?.city].filter(Boolean).join(' ')).filter(Boolean))]
      this.statements = statements
    }, UIService.showRestError)
  }
}
</script>
