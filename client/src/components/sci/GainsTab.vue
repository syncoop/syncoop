<template>
  <v-card>
    <v-card-text v-if="gains">
      <v-alert type="info" variant="tonal" density="compact" class="mb-4">{{ $t('sci.gains.help') }}</v-alert>
      <p v-if="gains.length === 0">{{ $t('sci.gains.empty') }}</p>
      <v-alert v-if="gains.some(({ owners }) => owners?.length > 1)" type="info" variant="tonal" density="compact" class="mb-4">{{ $t('sci.joint.rule_sale') }}</v-alert>
      <v-alert v-if="gains.some(isProfessional)" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.gains.professional') }}</v-alert>
      <template v-if="!gains.some(({ professional }) => professional)">
        <div v-for="(gain, index) in gains" :key="gain.property" :class="{ 'mt-8': index > 0 }">
          <div class="d-flex flex-wrap ga-4 align-center mb-2">
            <h4 class="text-title-large">{{ gain.label }}</h4>
            <v-chip size="small" :color="gain.sold ? 'success' : undefined">{{ gain.sold ? $t('sci.sold', { date: formatDay(gain.values.saledate) }) : $t('sci.gains.estimate') }}</v-chip>
            <v-spacer></v-spacer>
            <v-btn v-if="canWrite" variant="tonal" color="primary" @click="edit(gain)">{{ $t(gain.sold ? 'form.edit' : 'sci.gains.simulate') }}</v-btn>
          </div>
          <p v-if="gain.missing.length > 0" class="text-medium-emphasis">{{ $t('sci.gains.missing', { list: gain.missing.map(key => $t('sci.gains.' + key)).join(', ') }) }}</p>
          <v-row v-else>
            <v-col v-for="{ key, lines } in getTables(gain)" :key="key" cols="12" md="6">
              <v-table density="compact">
                <tbody>
                  <tr v-for="line in lines" :key="line.key" :class="{ 'font-weight-bold': ['gain', 'total'].includes(line.key) }">
                    <td>{{ $t('sci.gains.' + line.key, line.values || {}) }}<span v-if="line.flat" class="text-medium-emphasis"> ({{ $t('sci.gains.flat') }})</span></td><td class="text-right text-no-wrap"><MoneyValue :value="line.value" nomark /></td>
                  </tr>
                </tbody>
              </v-table>
              <template v-if="key === 'taxes'">
                <p v-if="gain.result.exempt" class="mt-2">{{ $t('sci.gains.exempt') }}</p>
                <p v-else-if="gain.result.gain <= 0" class="mt-2">{{ $t('sci.gains.loss') }}</p>
                <p v-if="gain.owners?.length > 1" class="text-medium-emphasis mt-2">{{ gain.owners.map(({ name, total, professional }) => name + ' : ' + (professional ? 'LMP' : formatAmount(total) + ' €')).join(', ') }}</p>
              </template>
            </v-col>
          </v-row>
        </div>
      </template>
    </v-card-text>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import SCIService from '@/services/SCIService'
import { formatAmount } from '@/plugins/format'
import sci from '@/utils/sci'

const AMOUNTS = ['salecosts', 'purchase', 'purchasecosts', 'works', 'depreciation']

/** Taxes on the sale of each property, estimated before it and after it. */
export default {
  name: 'GainsTab',
  mixins: [sci],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    gains: undefined
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    isProfessional ({ professional, owners }) {
      return professional || owners?.some(owner => owner.professional)
    },
    formatAmount,
    async refresh () {
      try {
        this.gains = await this.get('/gains')
      } catch (error) {
        this.showError(error)
      }
    },
    getTables ({ values, result }) {
      const { price, purchase, costs, flatcosts, works, flatworks, depreciation, gain, years, allowances, taxable, socialbase, taxes, total } = result
      const percent = value => value.toLocaleString(this.$i18n.locale)
      return [
        {
          key: 'gain',
          lines: [
            { key: 'price', value: price }, { key: 'salecosts', value: -values.salecosts }, { key: 'purchase', value: -purchase }, { key: 'purchasecosts', value: -costs, flat: flatcosts },
            { key: 'works', value: -works, flat: flatworks }, { key: 'depreciation', value: depreciation }, { key: 'gain', value: gain }
          ].filter(({ key, value }) => value || ['price', 'purchase', 'gain'].includes(key))
        },
        {
          key: 'taxes',
          lines: [
            { key: 'taxable', value: taxable, values: { years, rate: percent(allowances.income) } }, { key: 'income', value: taxes.income },
            { key: 'socialbase', value: socialbase, values: { years, rate: percent(allowances.social) } }, { key: 'social', value: taxes.social },
            { key: 'surtax', value: taxes.surtax }, { key: 'total', value: total }
          ].filter(({ key, value }) => value || key !== 'surtax')
        }
      ]
    },
    /** The amounts which come from the accounts are only hints: they stay up to date while the fields are empty. */
    edit ({ property, sold, proposal, changes }) {
      const money = key => ({ key, label: this.$t('sci.gains.' + key), type: 'money', hint: [proposal[key] > 0 && this.$t('sci.gains.proposal', { amount: formatAmount(proposal[key]) }), this.$te('sci.gains.' + key + '_help') && this.$t('sci.gains.' + key + '_help')].filter(Boolean).join(' ') || undefined })
      this.openForm({
        title: this.$t('sci.gains.simulate'),
        text: this.$t('sci.gains.simulate_help'),
        fields: [
          ...(sold ? [] : [{ ...money('price'), required: true }, { key: 'saledate', label: this.$t('sci.gains.saledate'), type: 'date' }]),
          ...AMOUNTS.filter(key => key !== 'depreciation' || this.isOwner).map(money),
          ...(this.isOwner ? [{ key: 'residence', label: this.$t('sci.gains.residence'), hint: this.$t('sci.gains.residence_help'), type: 'checkbox' }] : [])
        ],
        values: { ...changes, saledate: changes.saledate?.slice(0, 10) },
        save: values => SCIService.put(this.condoid, '/gain/' + property, {
          ...Object.fromEntries(['price', ...AMOUNTS].map(key => [key, key in values ? values[key] : changes[key]]).filter(([, value]) => value !== '' && value !== null && value !== undefined).map(([key, value]) => [key, Number(value)])),
          saledate: values.saledate || undefined, residence: !!values.residence
        })
      })
    }
  }
}
</script>
