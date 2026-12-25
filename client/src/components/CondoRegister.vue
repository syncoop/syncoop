<template>
  <v-card v-if="state" class="my-4">
    <v-card-title class="text-wrap">{{ $t('register.title') }}</v-card-title>
    <v-card-text>
      <p class="mb-2">{{ $t('register.help') }}</p>
      <p><strong>{{ $t('register.number') }}:</strong> {{ state.number || $t('register.unknown') }}<br /><strong>SIREN:</strong> {{ state.siren || $t('register.unknown') }}</p>
      <template v-if="entry">
        <h4 class="text-title-medium mt-4">{{ $t('register.declared') }}</h4>
        <v-table density="compact"><tbody>
          <tr><th>{{ $t('register.address') }}</th><td>{{ [entry.name, entry.address, entry.postalcode, entry.city].filter(Boolean).join(' - ') }}</td></tr>
          <tr><th>{{ $t('register.syndic') }}</th><td>{{ [entry.syndic, entry.syndictype].filter(Boolean).join(' - ') }}</td></tr>
          <tr><th>{{ $t('register.mandate') }}</th><td>{{ [entry.mandate, entry.mandateend].filter(Boolean).join(' - ') }}</td></tr>
          <tr><th>{{ $t('register.lots') }}</th><td>{{ entry.lots }} ({{ $t('register.lots_help', { main: entry.mainlots ?? '?', parkings: entry.parkings ?? '?' }) }})</td></tr>
          <tr><th>{{ $t('register.updated') }}</th><td>{{ entry.updated }}</td></tr>
        </tbody></v-table>
      </template>
      <template v-if="sheet">
        <h4 class="text-title-medium mt-4">{{ $t('register.sheet') }} {{ sheet.exercise.label }}</h4>
        <v-alert v-if="sheet.exercise.state !== 'closed' || sheet.drafts > 0" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="my-2">{{ $t('register.provisional') }}</v-alert>
        <v-table density="compact"><tbody>
          <tr v-for="line in lines" :key="line.label"><th>{{ line.label }}</th><td class="text-right">{{ line.value }}</td></tr>
        </tbody></v-table>
        <p class="mt-2 text-medium-emphasis">{{ $t('register.sheet_help') }}</p>
        <v-btn v-if="connected && canWrite && !declaration" class="mt-2" color="primary" :disabled="sending || sheet.exercise.state !== 'closed' || sheet.drafts > 0 || !sheet.exercise.approval" @click="prepare()">{{ $t('register.declare') }}</v-btn>
      </template>
      <template v-if="declaration">
        <h4 class="text-title-medium mt-6">{{ $t(declaration.correction ? 'register.correction' : 'register.declaration') }} <v-chip v-if="declaration.test" size="small" color="orange-darken-4">{{ $t('connector.test') }}</v-chip></h4>
        <p class="my-2">{{ $t('register.declaration_help') }}</p>
        <v-table density="compact">
          <thead><tr><th></th><th class="text-right">{{ $t('register.before') }}</th><th class="text-right">{{ $t('register.after') }}</th></tr></thead>
          <tbody><tr v-for="line in figures" :key="line.label"><th>{{ line.label }}</th><td class="text-right">{{ line.before }}</td><td class="text-right">{{ line.after }}</td></tr></tbody>
        </v-table>
        <div class="d-flex flex-wrap ga-4 align-center mt-2">
          <v-text-field v-model.number="late" type="number" min="0" step="1" :label="$t('register.fields.nbDebiteurs')" :disabled="sending" @change="prepare(true)"></v-text-field>
          <v-checkbox v-model="employees" :label="$t('register.fields.presenceEmployes')" :disabled="sending" @update:model-value="prepare(true)"></v-checkbox>
        </div>
        <details class="my-2">
          <summary>{{ $t('register.others') }}</summary>
          <v-table density="compact"><tbody><tr v-for="line in others" :key="line.label"><th>{{ line.label }}</th><td>{{ line.value }}</td></tr></tbody></v-table>
        </details>
        <v-btn color="primary" :disabled="sending" @click="declare">{{ $t('register.send') }}</v-btn> <v-btn variant="text" :disabled="sending" @click="declaration = undefined">{{ $t('form.cancel') }}</v-btn>
      </template>
      <v-alert v-if="declared" type="success" variant="tonal" class="mt-4">{{ $t(declared.test ? 'register.done_test' : 'register.done', { count: declared.saved }) }}</v-alert>
      <details v-if="canWrite" class="mt-4">
        <summary>{{ $t('register.direct') }}</summary>
        <ConnectorAccounts :condoid="condoid" kind="register" @change="refresh" />
      </details>
    </v-card-text>
    <v-card-actions class="flex-wrap">
      <v-btn variant="text" color="primary" @click="edit">{{ $t('form.edit') }}</v-btn>
      <v-btn v-if="state.search" variant="text" :disabled="sending" @click="state.number ? load() : search()">{{ $t(state.number ? 'register.read' : 'register.search') }}</v-btn>
      <v-btn variant="text" :disabled="sending" @click="chooseYear">{{ $t('register.sheet') }}</v-btn>
      <v-btn variant="text" href="https://www.registre-coproprietes.gouv.fr" target="_blank" rel="noopener noreferrer">{{ $t('register.site') }}</v-btn>
    </v-card-actions>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import ConnectorAccounts from '@/components/ConnectorAccounts.vue'
import FormDialog from '@/components/FormDialog.vue'
import CondominiumService from '@/services/CondominiumService'
import ConnectorService from '@/services/ConnectorService'
import { formatAmount } from '@/plugins/format'
import sci from '@/utils/sci'

/** National register of the condominiums: number, what it says, and the figures of the yearly update. */
export default {
  name: 'CondoRegister',
  mixins: [sci],
  components: {
    ConnectorAccounts,
    FormDialog
  },
  data: () => ({
    state: undefined,
    entry: undefined,
    sheet: undefined,
    connected: false,
    declaration: undefined,
    declared: undefined,
    late: undefined,
    employees: undefined
  }),
  computed: {
    lines () {
      const { exercise, current, exceptional, worksfund, debts, unpaid, debtors, late } = this.sheet
      const money = value => formatAmount(value) + ' €'
      return Object.entries({
        year: this.$date(exercise.fromdate) + ' → ' + this.$date(exercise.todate), approval: exercise.approval ? this.$date(exercise.approval) : this.$t('register.unknown'),
        current: money(current), exceptional: money(exceptional), unpaid: money(unpaid), debtors, late, debts: money(debts), worksfund: money(worksfund)
      }).map(([key, value]) => ({ label: this.$t('register.figures.' + key), value }))
    },
    figures () {
      const { figures, before } = this.declaration
      const show = value => ({ true: this.$t('form.yes'), false: this.$t('form.no') }[value] ?? value ?? '')
      return Object.keys(figures).map(key => ({ label: this.$t('register.fields.' + key), before: show(before[key]), after: show(figures[key]) }))
    },
    /** The other data of the register, with its own names. */
    others () {
      const lines = []
      const add = (value, label) => {
        if (value !== null && typeof value === 'object') {
          Object.entries(value).forEach(([key, item]) => add(item, [label, Array.isArray(value) ? Number(key) + 1 : key].filter(part => part !== '').join(' › ')))
        } else {
          lines.push({ label, value: { true: this.$t('form.yes'), false: this.$t('form.no') }[value] ?? value })
        }
      }
      Object.values(this.declaration.others).forEach(part => add(part, ''))
      return lines
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    call (method, path = '', data = undefined, params = undefined) {
      return ConnectorService.call(this.condoid, method, '/register' + path, data, params)
    },
    async refresh () {
      try {
        this.state = await this.call('get')
        if (this.canWrite) {
          const [account] = await this.call('get', '/accounts')
          this.connected = !!account.connected && !account.broken
        }
      } catch (error) {
        this.showError(error)
      }
    },
    edit () {
      this.openForm({
        title: this.$t('register.title'), values: { ...this.state },
        fields: [{ key: 'number', label: this.$t('register.number'), hint: 'AA1234567' }, { key: 'siren', label: 'SIREN', hint: this.$t('register.siren_help') }],
        save: ({ number, siren }) => this.call('put', '', { number, siren })
      })
    },
    load () {
      return this.run(async () => {
        const { list } = await this.call('get', '/search', undefined, { number: this.state.number })
        this.entry = list[0]
        if (!this.entry) {
          this.$refs.dialog.open({ title: this.$t('register.title'), text: this.$t('register.notfound'), save: () => undefined })
        }
      })
    },
    async search () {
      let address
      try {
        ({ address } = (await CondominiumService.getEstatesets(this.condoid)).find(item => item.address) || {})
      } catch {
        // Typed by the user instead
      }
      this.$refs.dialog.open({
        title: this.$t('register.search'), text: this.$t('register.search_help'), values: { postalcode: address?.postalcode, street: address?.street },
        fields: [{ key: 'postalcode', label: this.$t('debits.postalcode'), required: true }, { key: 'street', label: this.$t('register.street'), required: true }],
        save: ({ postalcode, street }) => this.call('get', '/search', undefined, { postalcode, street }), saved: result => this.choose(result)
      })
    },
    choose ({ total, list }) {
      this.$refs.dialog.open({
        title: this.$t('register.search'), text: list.length > 0 ? this.$t('register.found', { total, count: list.length }) : this.$t('register.notfound'),
        fields: list.length > 0 ? [{ key: 'number', type: 'select', required: true, label: this.$t('condo.title'), items: list.map(({ number, name, address, city, lots }) => ({ value: number, label: [number, name, address, city, this.$t('register.lots_count', { count: lots })].filter(Boolean).join(' - ') })) }] : [],
        save: async ({ number }) => number && this.call('put', '', { number, siren: this.state.siren }),
        saved: async () => {
          await this.refresh()
          if (this.state.number) {
            await this.load()
          }
        }
      })
    },
    async chooseYear () {
      let exercises
      try {
        exercises = (await CondominiumService.getAccountingExercises(this.condoid)).filter(({ state }) => ['closed', 'opened'].includes(state)).sort((a, b) => b.fromdate.localeCompare(a.fromdate))
      } catch (error) {
        this.showError(error)
        return
      }
      this.$refs.dialog.open({
        title: this.$t('register.sheet'), values: { exercise: (exercises.find(({ state }) => state === 'closed') || exercises[0])?._id },
        fields: [{ key: 'exercise', type: 'select', required: true, label: this.$t('sci.year'), items: exercises.map(({ _id, label }) => ({ value: _id, label })) }],
        save: ({ exercise }) => this.call('get', '/sheet/' + exercise), saved: sheet => { Object.assign(this, { sheet, declaration: undefined, declared: undefined }) }
      })
    },
    /** What the register would get. The manager can correct what the accounts do not know. */
    async prepare (corrected = false) {
      this.sending = true
      try {
        const declaration = await this.call('post', '/declaration/' + this.sheet.exercise._id, corrected ? { late: Number(this.late) || 0, employees: this.employees === true } : {})
        const { nbDebiteurs, presenceEmployes } = declaration.figures
        Object.assign(this, { declaration, declared: undefined, late: Number(nbDebiteurs || 0), employees: presenceEmployes })
      } catch (error) {
        this.declaration = undefined
        this.showError(error)
      } finally {
        this.sending = false
      }
    },
    async declare () {
      this.sending = true
      try {
        this.declared = await this.call('put', '/declaration/' + this.sheet.exercise._id, { version: this.declaration.version, late: Number(this.late) || 0, employees: this.employees === true })
        this.declaration = undefined
      } catch (error) {
        this.showError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
