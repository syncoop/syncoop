<template>
  <div v-if="statements" id="statements" class="bg-white pa-6">
    <h1 class="text-headline-medium mb-1">{{ $t('books.statements') }}</h1>
    <p class="mb-6">
      <strong>{{ condoStore.properties.name }}</strong><br />
      {{ $t('accounting.fromdate') }} {{ $date(statements.exercise.fromdate) }} {{ $t('accounting.todate') }} {{ $date(statements.exercise.todate) }}
      <template v-if="statements.exercise.state !== 'closed'"><br />{{ $t('books.preview') }}</template>
    </p>
    <Statements :statements="statements" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import Statements from '@/components/books/Statements.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'AccountingStatementsPDF',
  components: {
    Statements
  },
  data: () => ({
    statements: undefined
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    CondominiumService.getStatements(this.$route.params.condoid, this.$route.params.exerciseid).then((statements) => {
      this.statements = statements
    }, UIService.showRestError)
  }
}
</script>
