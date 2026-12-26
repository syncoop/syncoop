<template>
  <v-card>
    <div class="d-flex flex-wrap ga-4 pa-4 align-center">
      <v-select v-model="period" :items="periods" item-title="label" item-value="value" :label="$t('sci.period')" density="compact" hide-details max-width="260" @update:model-value="load"></v-select>
      <v-chip v-if="current?.done" size="small" color="success">{{ $t('sci.vat.done') }}</v-chip>
      <v-spacer></v-spacer>
      <template v-if="canWrite && current">
        <v-btn v-if="current.done" variant="text" @click="undo">{{ $t('sci.vat.undo') }}</v-btn>
        <v-btn v-else-if="current.over" color="primary" @click="record">{{ $t('sci.vat.record') }}</v-btn>
      </template>
    </div>
    <v-card-text v-if="current">
      <v-alert type="info" variant="tonal" density="compact" class="mb-4">{{ $t('sci.vat.notice') }}</v-alert>
      <v-alert v-if="late" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.vat.late', late) }}</v-alert>
      <v-table density="compact">
        <tbody>
          <tr v-for="line in lines" :key="line">
            <td>{{ line.replace('t', '') }}</td><td>{{ $t('sci.vat.line_' + line) }}</td><td class="text-right">{{ current.lines[line].toLocaleString($i18n.locale) }} €</td>
          </tr>
        </tbody>
      </v-table>
    </v-card-text>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import SCIService from '@/services/SCIService'
import sci from '@/utils/sci'

const LINES = ['A1', 'A3', '08', '08t', '09', '09t', '9B', '9Bt', '15', '16', '19', '20', '21', '22', '23', '27', '28']

/** VAT return, with the lines of the form 3310-CA3. */
export default {
  name: 'VatTab',
  mixins: [sci],
  components: {
    FormDialog
  },
  data: () => ({
    returns: [],
    period: undefined,
    current: undefined
  }),
  computed: {
    periods () {
      return this.returns.map(({ period, todate, done }) => ({ value: period, label: period + ' → ' + todate.slice(0, 7) + (done ? ' ✓' : '') }))
    },
    /** What was added to the periods already declared, or removed from them. */
    late () {
      const { collected = 0, deductible = 0 } = this.current.late || {}
      const format = amount => amount.toLocaleString(this.$i18n.locale, { style: 'currency', currency: 'EUR' })
      return Math.abs(collected) >= 0.5 || Math.abs(deductible) >= 0.5 ? { collected: format(collected), deductible: format(deductible) } : undefined
    },
    /** The lines which are rarely used are hidden. */
    lines () {
      return LINES.filter(line => !/^(A3|0?9|15|21)/.test(line) || this.current.lines[line])
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.returns = await this.get('/vat')
        this.period ??= (this.returns.findLast(({ done, over }) => !done && over) || this.returns[0])?.period
        await this.load()
      } catch (error) {
        this.showError(error)
      }
    },
    async load () {
      try {
        this.current = this.period && await this.get('/vat/' + this.period)
      } catch (error) {
        this.showError(error)
      }
    },
    record () {
      this.openForm({ title: this.$t('sci.vat.record'), text: this.$t('sci.vat.record_help'), confirm: true, save: () => SCIService.post(this.condoid, '/vat/' + this.period) })
    },
    undo () {
      this.openForm({ title: this.$t('sci.vat.undo'), text: this.$t('sci.vat.undo_help'), confirm: true, save: () => SCIService.remove(this.condoid, '/vat/' + this.current._id) })
    }
  }
}
</script>
