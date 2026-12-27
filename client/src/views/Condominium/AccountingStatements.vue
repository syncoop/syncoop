<template>
  <div v-if="statements">
    <h3 class="text-headline-large mb-5">{{ $t('books.statements') }} - {{ statements.exercise.label }}</h3>
    <v-alert v-if="statements.exercise.state !== 'closed'" type="info" variant="tonal" class="mb-4">{{ $t('books.preview') }}</v-alert>
    <v-alert v-if="statements.drafts > 0" type="warning" variant="tonal" class="mb-4">{{ $t('books.drafts', { count: statements.drafts }) }}</v-alert>
    <p class="mb-4 text-medium-emphasis">{{ $t('books.sheet_help') }}</p>
    <div class="d-flex flex-wrap ga-2 mb-6">
      <template v-if="condoStore.hasWritePermission">
        <v-btn v-for="year in years" :key="year" variant="outlined" @click="$refs.voted.open(year)">{{ $t('books.votedbudget', { year }) }}</v-btn>
      </template>
      <StatementActions :condoid="$route.params.condoid" :exercise="statements.exercise" />
    </div>
    <Statements :statements="statements" />
    <VotedBudget ref="voted" :condoid="$route.params.condoid" :statements="statements" @saved="load" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import StatementActions from '@/components/books/StatementActions.vue'
import Statements from '@/components/books/Statements.vue'
import VotedBudget from '@/components/books/VotedBudget.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'AccountingStatements',
  components: {
    StatementActions,
    Statements,
    VotedBudget
  },
  data: () => ({
    statements: undefined
  }),
  computed: {
    ...mapStores(useCondoStore),
    years () {
      return Object.keys(this.statements.voted).map(Number)
    }
  },
  mounted: function () {
    this.load()
  },
  methods: {
    async load () {
      const { condoid, exerciseid } = this.$route.params
      try {
        this.statements = await CondominiumService.getStatements(condoid, exerciseid)
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  }
}
</script>
