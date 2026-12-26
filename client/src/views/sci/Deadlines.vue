<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('sci.deadlines.title') }}</h3>
    <v-card>
      <v-list v-if="deadlines.length > 0" lines="two">
        <v-list-item v-for="(item, index) in deadlines" :key="index" :prepend-icon="isLate(item) ? 'mdi-alert' : 'mdi-calendar'" :base-color="isLate(item) ? 'error' : undefined"
          :title="$t('sci.deadlines.' + item.type, { label: item.label })" :subtitle="formatDay(item.date) + (item.amount ? ' - ' + formatAmount(item.amount) + ' €' : '')"
          :to="item.target ? '/condominium/' + condoid + '/lease/' + item.target : undefined"></v-list-item>
      </v-list>
      <v-card-text>{{ $t('sci.deadlines.help') }}</v-card-text>
    </v-card>
  </div>
</template>

<script>
import { formatAmount } from '@/plugins/format'
import sci, { getToday } from '@/utils/sci'

export default {
  name: 'SCIDeadlines',
  mixins: [sci],
  data: () => ({
    deadlines: []
  }),
  mounted: async function () {
    try {
      this.deadlines = await this.get('/deadlines')
    } catch (error) {
      this.showError(error)
    }
  },
  methods: {
    formatAmount,
    isLate ({ date }) {
      return date.slice(0, 10) < getToday()
    }
  }
}
</script>
