<template>
  <div class="w-100">
    <h3 class="text-display-small mt-5 mb-5">{{ $t('legalrate.title') }}</h3>
    <p class="mb-2">{{ $t('legalrate.help') }}</p>
    <template v-if="rates">
      <p class="mb-4">{{ $t(search ? 'legalrate.search_on' : 'legalrate.search_off') }}</p>
      <div class="d-flex flex-wrap ga-3 mb-6">
        <v-btn v-if="search" color="primary" prepend-icon="mdi-magnify" :loading="searching" @click="find">{{ $t('legalrate.search') }}</v-btn>
        <v-btn variant="tonal" prepend-icon="mdi-open-in-new" :href="source" target="_blank" rel="noopener">{{ $t('legalrate.source') }}</v-btn>
      </div>
      <v-card>
        <v-table>
          <thead><tr><th>{{ $t('legalrate.period') }}</th><th class="text-right">{{ $t('legalrate.rate') }}</th><th>{{ $t('sci.state') }}</th><th></th></tr></thead>
          <tbody>
            <tr v-for="item in rates" :key="item.period">
              <td>{{ formatHalfYear(item.period) }}</td>
              <td class="text-right">{{ item.rate === undefined ? '-' : formatAmount(item.rate) + ' %' }}</td>
              <td><v-chip size="small" :color="colors[item.state]">{{ $t('legalrate.states.' + item.state) }}</v-chip></td>
              <td class="text-right"><v-btn size="small" variant="text" :color="item.state === 'confirmed' ? undefined : 'primary'" @click="confirm(item)">{{ $t('legalrate.' + actions[item.state]) }}</v-btn></td>
            </tr>
          </tbody>
        </v-table>
      </v-card>
    </template>
    <FormDialog ref="dialog" />
    <v-snackbar v-model="showDone" timeout="8000">{{ done }}</v-snackbar>
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import { formatAmount } from '@/plugins/format'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import { formatHalfYear } from '@/utils/rates'

/** Legal interest rate of each half-year: found by the server or entered, then confirmed here. */
export default {
  name: 'AdminLegalRates',
  components: {
    FormDialog
  },
  data: () => ({
    rates: undefined,
    search: false,
    source: '',
    searching: false,
    showDone: false,
    done: '',
    colors: { missing: 'red', proposed: 'orange-darken-4', confirmed: 'green' },
    actions: { missing: 'enter', proposed: 'confirm', confirmed: 'edit' }
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatAmount,
    formatHalfYear,
    async refresh () {
      try {
        Object.assign(this, await ConnectorService.callRates('get'))
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async find () {
      this.searching = true
      try {
        const { found } = await ConnectorService.callRates('post', '/search')
        this.done = found.length > 0 ? this.$t('legalrate.found', { periods: found.map(formatHalfYear).join(', ') }) : this.$t('legalrate.nothing')
        this.showDone = true
        await this.refresh()
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.searching = false
      }
    },
    confirm ({ period, rate }) {
      this.$refs.dialog.open({
        title: this.$t('legalrate.form', { period: formatHalfYear(period) }), text: this.$t('legalrate.form_help'), values: { rate },
        fields: [{ key: 'rate', label: this.$t('legalrate.rate'), type: 'number', suffix: '%', max: 30, required: true }],
        save: values => ConnectorService.callRates('put', '/' + period, values), saved: () => this.refresh()
      })
    }
  }
}
</script>
