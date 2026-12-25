<template>
  <v-alert v-for="item in due" :key="item.target" type="info" variant="tonal" class="mb-4">
    <div class="d-flex flex-wrap align-center ga-4">
      <span>{{ $t('estate.title') }} #{{ item.num }}: {{ $t('online.due', { amount: formatAmount(item.due) }) }}</span>
      <v-btn color="primary" size="small" :to="'/pay/' + item.token">{{ $t('online.pay') }}</v-btn>
    </div>
  </v-alert>
</template>

<script>
import ConnectorService from '@/services/ConnectorService'
import { formatAmount } from '@/plugins/format'

/** What a co-owner still has to pay. Nothing is shown when the condominium has neither an IBAN nor a provider. */
export default {
  name: 'PayNow',
  props: {
    condoid: { type: String, required: true }
  },
  data: () => ({
    links: []
  }),
  computed: {
    due () {
      return this.links.filter(({ due }) => due > 0)
    }
  },
  mounted: async function () {
    // Only a shortcut: the page works without it
    this.links = await ConnectorService.call(this.condoid, 'get', '/payments/mine').catch(() => [])
  },
  methods: {
    formatAmount
  }
}
</script>
