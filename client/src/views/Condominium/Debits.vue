<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('debits.title') }}</h3>
    <p class="mb-4">{{ $t('debits.help') }}</p>
    <v-card class="mb-6">
      <v-card-title>{{ $t('debits.creditor') }}</v-card-title>
      <v-card-text v-if="creditor.ics">{{ creditor.name }} - {{ $t('debits.ics') }} {{ creditor.ics }} - IBAN {{ creditor.iban }}<template v-if="creditor.bic"> · BIC {{ creditor.bic }}</template></v-card-text>
      <v-card-text v-else>{{ $t('debits.creditor_help') }}</v-card-text>
      <v-card-actions v-if="canWrite"><v-btn color="primary" variant="text" @click="editCreditor">{{ $t('form.edit') }}</v-btn></v-card-actions>
    </v-card>

    <v-card class="mb-6">
      <v-card-title>{{ $t('debits.mandates') }}</v-card-title>
      <v-table v-if="mandates.length > 0" density="compact">
        <thead><tr><th>{{ $t('debits.target') }}</th><th>{{ $t('debits.reference') }}</th><th>{{ $t('debits.signed') }}</th><th>IBAN</th><th class="text-right">{{ $t('debits.due') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="mandate in mandates" :key="mandate._id" :class="{ 'text-medium-emphasis': !mandate.usable }">
            <td>{{ mandate.label || mandate.name }}</td><td>{{ mandate.reference }}</td><td>{{ formatDay(mandate.signed) }}</td><td>{{ mandate.iban }}<div v-if="mandate.bic">BIC {{ mandate.bic }}</div></td>
            <td class="text-right"><MoneyValue :value="mandate.due" nomark /></td>
            <td class="text-right text-no-wrap">
              <v-chip v-if="!mandate.usable" size="small">{{ $t(mandate.revoked ? 'debits.revoked' : 'debits.unusable') }}</v-chip>
              <template v-if="canWrite && !mandate.revoked">
                <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="editMandate(mandate)"></v-btn>
                <v-btn icon="mdi-cancel" size="small" variant="text" :title="$t('debits.revoke')" @click="ask('debits.revoke', 'put', '/debits/mandate/' + mandate._id + '/revoke')"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-actions v-if="canWrite"><v-btn color="primary" variant="text" @click="editMandate()">{{ $t('debits.mandate_add') }}</v-btn></v-card-actions>
    </v-card>

    <v-card>
      <v-card-title>{{ $t('debits.files') }}</v-card-title>
      <v-table v-if="batches.length > 0" density="compact">
        <tbody>
          <tr v-for="batch in batches" :key="batch._id">
            <td>{{ batch.num }}</td><td>{{ formatDay(batch.date) }}</td><td>{{ batch.label }} ({{ batch.lines.length }})</td>
            <td class="text-right"><MoneyValue :value="batch.total" nomark /></td>
            <td class="text-right text-no-wrap">
              <v-chip v-if="batch.state === 'collected'" size="small" color="success">{{ $t('debits.collected') }}</v-chip>
              <v-btn icon="mdi-download" size="small" variant="text" :title="$t('debits.download')" @click="downloadFile(batch)"></v-btn>
              <template v-if="canWrite">
                <template v-if="batch.state === 'created'">
                  <v-btn icon="mdi-cash-check" size="small" variant="text" :title="$t('debits.collect')" @click="collect(batch)"></v-btn>
                  <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="ask('debits.remove', 'delete', '/debits/' + batch._id)"></v-btn>
                </template>
                <v-btn v-else icon="mdi-undo" size="small" variant="text" :title="$t('debits.cancel')" @click="ask('debits.cancel', 'put', '/debits/' + batch._id + '/cancel')"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text>{{ $t('debits.files_help') }}</v-card-text>
      <v-card-actions v-if="canWrite"><v-btn color="primary" variant="text" :disabled="!creditor.ics || !mandates.some(({ usable }) => usable)" @click="prepare">{{ $t('debits.prepare') }}</v-btn></v-card-actions>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import BankService from '@/services/BankService'
import { download } from '@/utils/download'
import sci, { getToday } from '@/utils/sci'

export default {
  name: 'DebitsPage',
  mixins: [sci],
  components: {
    FormDialog,
    MoneyValue
  },
  data: () => ({
    creditor: {},
    mandates: [],
    batches: [],
    targets: []
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    call (method, path, data, params) {
      return BankService.call(this.condoid, method, path, data, params)
    },
    async refresh () {
      try {
        const [creditor, mandates, batches, targets] = await Promise.all(['/debits/creditor', '/debits/mandates', '/debits', '/debits/targets'].map(path => this.call('get', path)))
        Object.assign(this, { creditor, mandates, batches, targets })
      } catch (error) {
        this.showError(error)
      }
    },
    ask (key, method, path) {
      this.openForm({ title: this.$t(key), text: this.$t(key + '_text'), confirm: true, save: () => this.call(method, path) })
    },
    getBankFields () {
      return [
        { key: 'name', label: this.$t('debits.name'), required: true },
        { key: 'iban', label: 'IBAN', required: true },
        { key: 'bic', label: 'BIC' },
        { key: 'postalcode', label: this.$t('debits.postalcode') },
        { key: 'city', label: this.$t('debits.city'), required: true },
        { key: 'country', label: this.$t('debits.country'), required: true }
      ]
    },
    editCreditor () {
      this.openForm({
        title: this.$t('debits.creditor'), text: this.$t('debits.creditor_help'),
        fields: [{ key: 'ics', label: this.$t('debits.ics'), required: true }, ...this.getBankFields()],
        values: { country: 'FR', name: this.condoStore.properties.name, ...this.creditor },
        save: ({ name, ics, iban, bic, city, postalcode, country }) => this.call('put', '/debits/creditor', { name, ics, iban, bic, city, postalcode, country })
      })
    },
    editMandate (mandate = undefined) {
      const used = this.mandates.filter(({ revoked }) => !revoked).map(({ target }) => target)
      this.openForm({
        title: this.$t('debits.mandate'), text: this.$t('debits.mandate_help'),
        fields: [
          ...(mandate ? [] : [{ key: 'target', label: this.$t('debits.target'), type: 'select', required: true, items: this.targets.filter(({ _id }) => !used.includes(_id)).map(({ _id, label }) => ({ value: _id, label })) }]),
          { key: 'reference', label: this.$t('debits.reference'), hint: this.$t('debits.reference_help') },
          { key: 'signed', label: this.$t('debits.signed'), type: 'date', required: true },
          ...this.getBankFields()
        ],
        values: { country: 'FR', signed: getToday(), ...mandate },
        save: ({ target, reference, signed, name, iban, bic, city, postalcode, country }) => this.call(mandate ? 'put' : 'post', '/debits/mandate' + (mandate ? '/' + mandate._id : ''), { target, reference, signed, name, iban, bic, city, postalcode, country })
      })
    },
    async prepare () {
      const day = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
      try {
        const lines = await this.call('get', '/debits/proposal', undefined, { date: day })
        this.openForm({
          title: this.$t('debits.prepare'), text: this.$t('debits.prepare_help'),
          fields: [
            { key: 'date', label: this.$t('debits.date'), type: 'date', required: true },
            { key: 'label', label: this.$t('debits.label'), required: true },
            ...lines.map(({ mandate, label, reference }) => ({ key: mandate, label: (label || '') + ' - ' + reference, type: 'money' }))
          ],
          values: { date: day, label: this.condoStore.properties.name, ...Object.fromEntries(lines.map(({ mandate, amount }) => [mandate, amount])) },
          save: ({ date, label, ...amounts }) => this.call('post', '/debits', { date, label, lines: lines.map(({ mandate }) => ({ mandate, amount: Number(amounts[mandate]) || 0 })) })
        })
      } catch (error) {
        this.showError(error)
      }
    },
    async downloadFile ({ _id }) {
      try {
        const { filename, content } = await this.call('get', '/debits/' + _id + '/file')
        download(filename, content, 'application/xml')
      } catch (error) {
        this.showError(error)
      }
    },
    collect ({ _id, date }) {
      this.openForm({
        title: this.$t('debits.collect'), text: this.$t('debits.collect_help'), fields: [{ key: 'date', label: this.$t('debits.date'), type: 'date', required: true }], values: { date },
        save: values => this.call('put', '/debits/' + _id + '/collect', values)
      })
    }
  }
}
</script>
