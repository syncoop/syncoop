<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('bank.title') }}</h3>
    <v-row>
      <v-col v-for="item in accounts" :key="item._id" cols="12" md="6">
        <v-card height="100%" :variant="item._id === accountid ? 'outlined' : 'elevated'" @click="select(item._id)">
          <v-card-title>{{ item.label }}</v-card-title>
          <v-card-subtitle>{{ item.iban ? formatIban(item.iban) : $t('bank.iban_missing') }}</v-card-subtitle>
          <v-card-subtitle v-if="item.bic">BIC {{ item.bic }}</v-card-subtitle>
          <v-card-text>
            <div>{{ $t('bank.books') }}: <MoneyValue :value="item.books" nomark /></div>
            <div v-if="item.bank">{{ $t('bank.balance', { date: formatDay(item.bank.date) }) }}: <MoneyValue :value="item.bank.balance" nomark /></div>
            <div v-if="item.waiting > 0" class="text-warning">{{ $t('bank.waiting', { count: item.waiting }) }}</div>
            <template v-if="item.sync">
              <div>{{ item.sync.bank }}<template v-if="item.sync.validuntil"> - {{ $t('bank.validuntil', { date: formatDay(item.sync.validuntil) }) }}</template></div>
              <v-alert v-if="item.sync.error" type="warning" variant="tonal" density="compact">{{ $te('error.codes.' + item.sync.error) ? $t('error.codes.' + item.sync.error) : item.sync.error }}</v-alert>
            </template>
          </v-card-text>
          <v-card-actions v-if="canWrite" class="flex-wrap">
            <v-btn color="primary" variant="text" @click.stop="importFile(item)">{{ $t('bank.import') }}</v-btn>
            <v-btn v-if="item.sync && (item.sync.provider || reading)" variant="text" :disabled="sending" @click.stop="synchronize(item)">{{ $t('bank.sync') }}</v-btn>
            <v-btn v-if="!item.sync?.provider && (reading || usable.length > 0)" variant="text" :disabled="sending" @click.stop="connect(item)">{{ $t(item.sync ? 'bank.renew' : 'bank.connect') }}</v-btn>
            <v-btn v-if="item.sync" variant="text" @click.stop="ask('bank.disconnect', 'delete', '/bank/account/' + item._id + '/connection')">{{ $t('bank.disconnect') }}</v-btn>
            <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click.stop="edit(item)"></v-btn>
            <v-btn v-if="!item.main" icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click.stop="ask('bank.remove', 'delete', '/bank/account/' + item._id)"></v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
    <v-btn v-if="canWrite && !condoStore.isSCI" class="mt-4" variant="text" prepend-icon="mdi-plus" @click="edit()">{{ $t('bank.add') }}</v-btn>
    <p class="my-4 text-medium-emphasis">{{ $t('bank.help') }}</p>
    <p v-if="syncing && !allowed" class="my-4">{{ $t('bank.plan') }} <router-link :to="'/condominium/' + condoid + '/plan'">{{ $t('plan.title') }}</router-link></p>
    <v-expansion-panels v-if="canWrite && keys.length > 0" class="mb-6">
      <v-expansion-panel :title="$t('bankaccount.title')">
        <v-expansion-panel-text><ConnectorAccounts :condoid="condoid" kind="bankaccount" @change="reload" /></v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>

    <v-tabs v-model="tab">
      <v-tab value="transactions">{{ $t('bank.transactions') }}</v-tab>
      <v-tab value="reconciliation">{{ $t('bank.reconciliation') }}</v-tab>
    </v-tabs>
    <v-card v-if="tab === 'transactions'" class="mt-4">
      <div class="d-flex flex-wrap ga-4 pa-4 align-center">
        <v-select v-model="state" :items="states" item-title="label" item-value="value" :label="$t('sci.state')" density="compact" hide-details max-width="240" @update:model-value="refresh"></v-select>
        <v-spacer></v-spacer>
        <v-btn v-if="canWrite && sure.length > 0" color="primary" :disabled="sending" @click="confirmAll">{{ $t('bank.confirm_all', { count: sure.length }) }}</v-btn>
      </div>
      <v-table v-if="transactions.length > 0" density="compact">
        <thead><tr><th>{{ $t('sci.date') }}</th><th>{{ $t('sci.label') }}</th><th class="text-right">{{ $t('sci.amount') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="item in transactions" :key="item._id">
            <td class="text-no-wrap">{{ formatDay(item.date) }}</td>
            <td>
              {{ item.label }}<template v-if="item.counterparty"> - {{ item.counterparty }}</template>
              <div v-if="item.suggestion" class="text-medium-emphasis"><v-icon size="small" :icon="item.suggestion.sure ? 'mdi-check-circle-outline' : 'mdi-help-circle-outline'"></v-icon> {{ describe(item.suggestion) }}</div>
              <div v-for="match in item.matches" :key="match._id" class="text-medium-emphasis">→ {{ match.label }} ({{ formatDay(match.date) }})</div>
              <v-chip v-if="item.state === 'ignored'" size="small">{{ $t('bank.state_ignored') }}</v-chip>
            </td>
            <td class="text-right text-no-wrap"><MoneyValue :value="item.amount" colored /></td>
            <td class="text-right text-no-wrap">
              <template v-if="canWrite && item.state === 'new'">
                <v-btn v-if="item.suggestion" icon="mdi-check" size="small" variant="text" color="success" :title="$t('bank.confirm')" :disabled="sending" @click="run(() => match(item, item.suggestion.choice))"></v-btn>
                <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('bank.choose')" :disabled="sending" @click="choose(item)"></v-btn>
                <v-btn icon="mdi-eye-off" size="small" variant="text" :title="$t('bank.ignore')" @click="ask('bank.ignore', 'put', '/bank/transaction/' + item._id + '/ignore')"></v-btn>
              </template>
              <v-btn v-else-if="canWrite" icon="mdi-undo" size="small" variant="text" :title="$t('bank.undo')" @click="ask('bank.undo', 'put', '/bank/transaction/' + item._id + '/undo')"></v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else-if="loaded">{{ $t('bank.empty_' + state) }}</v-card-text>
    </v-card>
    <v-card v-else-if="reconciliation" class="mt-4">
      <v-card-text v-if="!reconciliation.date">{{ $t('bank.nobalance') }}</v-card-text>
      <template v-else>
        <v-table density="compact">
          <tbody>
            <tr><th>{{ $t('bank.balance', { date: formatDay(reconciliation.date) }) }}</th><td class="text-right"><MoneyValue :value="reconciliation.bank" nomark /></td></tr>
            <tr><th>{{ $t('bank.books') }}</th><td class="text-right"><MoneyValue :value="reconciliation.books" nomark /></td></tr>
            <tr><th>{{ $t('bank.difference') }}</th><td class="text-right"><MoneyValue :value="reconciliation.difference" nomark /></td></tr>
          </tbody>
        </v-table>
        <v-card-text>
          <v-alert v-if="reconciliation.difference === 0" type="success" variant="tonal">{{ $t('bank.equal') }}</v-alert>
          <template v-for="key in ['transactions', 'entries']" :key="key">
            <template v-if="reconciliation[key].length > 0">
              <h4 class="text-title-large mt-4">{{ $t('bank.missing_' + key) }}</h4>
              <v-table density="compact"><tbody>
                <tr v-for="line in reconciliation[key]" :key="line._id"><td>{{ formatDay(line.date) }}</td><td>{{ line.label }}</td><td class="text-right"><MoneyValue :value="line.amount" colored /></td></tr>
              </tbody></v-table>
            </template>
          </template>
          <p v-if="reconciliation.ignored" class="mt-4">{{ $t('bank.ignored_total') }} <MoneyValue :value="reconciliation.ignored" /></p>
          <v-alert v-if="reconciliation.unexplained" type="warning" variant="tonal" class="mt-4">{{ $t('bank.unexplained', { amount: formatAmount(reconciliation.unexplained) }) }}</v-alert>
        </v-card-text>
      </template>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import ConnectorAccounts from '@/components/ConnectorAccounts.vue'
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import BankService from '@/services/BankService'
import CondominiumService from '@/services/CondominiumService'
import ExpenseService from '@/services/ExpenseService'
import SCIService from '@/services/SCIService'
import { formatAmount } from '@/plugins/format'
import { getOperationFields, getOperationValues } from '@/utils/operation'
import sci, { isVatLiable } from '@/utils/sci'

export default {
  name: 'BankPage',
  mixins: [sci],
  components: {
    ConnectorAccounts,
    FormDialog,
    MoneyValue
  },
  data: () => ({
    accounts: [],
    accountid: undefined,
    transactions: [],
    reconciliation: undefined,
    syncing: false,
    keys: [], // Banks which give a key to their customer
    online: false,
    allowed: true, // Not when it needs the plan of the service
    tab: 'transactions',
    state: 'new',
    loaded: false,
    targets: [],
    lists: {}
  }),
  computed: {
    reading () {
      return this.syncing && this.allowed
    },
    usable () {
      return this.keys.filter(({ usable }) => usable)
    },
    states () {
      return ['new', 'matched', 'ignored'].map(value => ({ value, label: this.$t('bank.state_' + value) }))
    },
    sure () {
      return this.transactions.filter(({ state, suggestion }) => state === 'new' && suggestion?.sure)
    },
    personType () {
      return this.condoStore.isSCI ? 'lease' : 'owner'
    }
  },
  watch: {
    tab () {
      this.refresh()
    }
  },
  mounted: async function () {
    try {
      const [{ enabled, allowed, keys }, { online }, targets, lists] = await Promise.all([this.call('get', '/bank/sync'), this.call('get', '/payments/options'), this.call('get', '/debits/targets'), this.loadLists()])
      Object.assign(this, { syncing: enabled, allowed, keys, online, targets, lists })
    } catch (error) {
      this.showError(error)
    }
    this.refresh()
  },
  methods: {
    formatAmount,
    call (method, path, data, params) {
      return BankService.call(this.condoid, method, path, data, params)
    },
    /** What the choices of the user need. */
    async loadLists () {
      if (this.condoStore.isSCI) {
        const [categories, properties, associates, leases, loans, keys] = await Promise.all([...['/categories', '/properties', '/associates', '/leases', '/loans'].map(path => this.get(path)), SCIService.getShareKeys(this.condoid)])
        return { categories, properties, associates, leases, loans, keys, vat: isVatLiable(this.condoStore.properties.company) }
      }
      const [categories, budgets, numbers] = await Promise.all([
        ExpenseService.getCategories(this.condoStore.locale.region), CondominiumService.getBudgets(this.condoid), CondominiumService.getAccountingNumbers(this.condoid, undefined, this.condoStore.locale.region)
      ])
      return { categories, budgets, numbers }
    },
    async refresh () {
      try {
        this.accounts = await this.call('get', '/bank')
        const requested = this.$route.query.reconcile
        if (!this.accountid && requested && this.accounts.some(item => item._id === requested)) {
          this.accountid = requested
          this.tab = 'reconciliation'
          return
        }
        this.accountid ??= this.accounts[0]?._id
        if (this.tab === 'reconciliation') {
          this.reconciliation = await this.call('get', '/bank/account/' + this.accountid + '/reconciliation')
        } else {
          this.transactions = await this.call('get', '/bank/account/' + this.accountid + '/transactions', undefined, { state: this.state })
        }
        this.loaded = true
      } catch (error) {
        this.showError(error)
      }
    },
    /** The key of a bank was added or removed: its accounts too. */
    async reload () {
      try {
        this.keys = (await this.call('get', '/bank/sync')).keys
      } catch (error) {
        this.showError(error)
      }
      await this.refresh()
    },
    select (accountid) {
      this.accountid = accountid
      this.refresh()
    },
    formatIban (iban) {
      return iban.replace(/(.{4})/g, '$1 ').trim()
    },
    ask (key, method, path) {
      this.openForm({ title: this.$t(key), text: this.$t(key + '_text'), confirm: true, save: () => this.call(method, path) })
    },
    edit (account = undefined) {
      this.openForm({
        title: this.$t(account ? 'bank.account' : 'bank.add'),
        fields: [{ key: 'label', label: this.$t('sci.label'), required: true }, { key: 'iban', label: 'IBAN' }, { key: 'bic', label: 'BIC' }],
        values: account && { label: account.label, iban: account.iban, bic: account.bic },
        save: ({ label, iban, bic }) => this.call(account ? 'put' : 'post', '/bank/account' + (account ? '/' + account._id : ''), { label, iban: iban || undefined, bic: bic || '' })
      })
    },
    importFile ({ _id }) {
      this.accountid = _id
      this.$refs.dialog.open({
        title: this.$t('bank.import'),
        text: this.$t('bank.import_help'),
        fields: [{ key: 'file', label: this.$t('bank.file'), type: 'file', required: true, accept: '.pdf,.xml,.ofx,.csv,.txt,.cfo,.cfonb,.120' }],
        save: ({ file }) => BankService.upload(this.condoid, '/bank/account/' + _id + '/import', file),
        saved: result => this.showResult(result)
      })
    },
    async showResult ({ created, known, old }) {
      await this.refresh()
      this.$refs.dialog.open({ title: this.$t('bank.import'), text: this.$t('bank.imported', { created, known, old }), save: () => undefined })
    },
    async synchronize ({ _id }) {
      const result = await this.run(() => this.call('post', '/bank/account/' + _id + '/sync'))
      if (result) {
        this.showResult(result)
      }
    },
    async connect ({ _id }) {
      let banks
      try {
        banks = this.reading ? await this.call('get', '/bank/sync/banks') : []
      } catch (error) {
        this.showError(error)
        return
      }
      this.$refs.dialog.open({
        title: this.$t('bank.connect'),
        text: this.reading ? this.$t('bank.connect_help') : undefined,
        fields: [{ key: 'bank', label: this.$t('bank.bank'), type: 'select', required: true, items: [...this.usable.map(({ provider, name }) => ({ value: 'key ' + provider, label: this.$t('bankaccount.known', { name }) })), ...banks.map(bank => ({ value: bank.name ?? bank, label: bank.name ?? bank }))] }],
        save: ({ bank }) => this.call('post', '/bank/account/' + _id + '/connection', bank.startsWith('key ') ? { provider: bank.slice(4) } : { bank }),
        // The bank sends the user back to the callback page, unless its key is already here
        saved: result => result.url ? window.location.assign(result.url) : this.showResult(result)
      })
    },
    getTargetName (target) {
      return this.targets.find(({ _id }) => _id === target)?.label
    },
    describe ({ choice, label }) {
      switch (choice.type) {
        case 'link':
        case 'batch':
          return label
        case 'owner':
        case 'lease':
          return choice.parts.map(({ target, amount }) => this.getTargetName(target) + ' (' + formatAmount(amount) + ')').join(', ')
        case 'payout':
          return this.$t('bank.payout', { name: label })
        case 'income':
          return this.$t('bank.income_' + choice.from)
        case 'expense':
          return this.lists.categories?.find(({ _id }) => _id === choice.category)?.label
        case 'account':
          return this.lists.numbers?.find(({ _id }) => _id === choice.number)?.label
        default:
          return this.$t('sci.category.' + choice.values.category)
      }
    },
    match ({ _id }, choice) {
      return this.call('put', '/bank/transaction/' + _id + '/match', { choice })
    },
    confirmAll () {
      return this.run(() => this.call('post', '/bank/account/' + this.accountid + '/confirm', { transactions: this.sure.map(({ _id }) => _id) }))
    },
    async choose (item) {
      let candidates = []
      try {
        candidates = await this.call('get', '/bank/transaction/' + item._id + '/candidates')
      } catch (error) {
        this.showError(error)
        return
      }
      const isIn = item.amount > 0
      const amount = Math.abs(item.amount)
      const types = this.condoStore.isSCI ? ['link', 'lease', 'operation', 'payout'] : ['link', 'owner', ...(isIn ? ['income'] : ['expense']), 'account', 'payout']
      const items = types.filter(type => ({ link: candidates.length > 0, payout: this.online || item.suggestion?.choice.type === 'payout' })[type] ?? true).map(value => ({ value, label: this.$t('bank.type_' + value) }))
      const lists = { ...this.lists, categories: this.lists.categories?.filter(({ sign }) => !sign || sign === Math.sign(item.amount)) }
      const { choice } = item.suggestion || {}
      this.openForm({
        title: this.$t('bank.choose'),
        text: this.formatDay(item.date) + ' - ' + item.label + '\n' + formatAmount(item.amount) + ' €',
        fields: values => [
          { key: 'type', label: this.$t('bank.type'), type: 'select', required: true, items },
          ...{
            link: () => [{ key: 'links', label: this.$t('bank.links'), type: 'people', columns: [{ key: 'link', label: this.$t('bank.link'), required: true, items: candidates.map(({ _id, date, label, amount, state }) => ({ value: _id, label: [this.formatDay(date), formatAmount(amount) + ' €', label, state === 'draft' && this.$t('sci.draft')].filter(Boolean).join(' - ') })) }] }],
            [this.personType]: () => [{
              key: 'parts', label: this.$t('bank.parts'), type: 'people', columns: [
                { key: 'target', label: this.$t('bank.target_' + this.personType), required: true, items: this.targets.map(({ _id, label }) => ({ value: _id, label })) },
                { key: 'amount', label: this.$t('sci.amount'), type: 'number', step: 0.01, required: true }
              ]
            }],
            income: () => [{ key: 'from', label: this.$t('bank.income'), type: 'select', required: true, items: ['insurance', 'interests', 'other'].map(value => ({ value, label: this.$t('bank.income_' + value) })) }],
            expense: () => [
              { key: 'category', label: this.$t('sci.category.title'), type: 'select', required: true, items: lists.categories.map(({ _id, label }) => ({ value: _id, label })) },
              { key: 'label', label: this.$t('sci.label'), required: true },
              { key: 'budget', label: this.$t('budget.title'), type: 'select', items: lists.budgets.filter(({ finished }) => !finished).map(({ _id, label }) => ({ value: _id, label })) },
              { key: 'division', type: 'division', condoid: this.condoid }
            ],
            account: () => [{ key: 'number', label: this.$t('accounting.number'), type: 'select', required: true, items: lists.numbers.map(({ _id, code, label }) => ({ value: _id, label: code + ' - ' + label })) }],
            payout: () => isIn ? [{ key: 'fee', label: this.$t('bank.payout_fee'), type: 'money', hint: this.$t('bank.payout_fee_help') }] : [],
            operation: () => getOperationFields(this.$t, lists, values).filter(({ key }) => !['date', 'amount'].includes(key))
          }[values.type]?.() || []
        ],
        values: {
          type: choice?.type === 'batch' ? undefined : choice?.type, links: choice?.links?.map(link => ({ link })) || [{}], parts: choice?.parts || [{ amount }], division: choice?.division || { type: 'fraction' },
          from: choice?.from, number: choice?.number, label: item.label, category: choice?.category, ...choice?.values
        },
        save: values => {
          const { type, links, parts, from, category, label, budget, division, number, fee } = values
          return this.match(item, {
            type,
            ...{
              link: () => ({ links: links.map(({ link }) => link) }),
              [this.personType]: () => ({ parts: parts.map(({ target, amount }) => ({ target, amount: Number(amount) })) }),
              income: () => ({ from }),
              expense: () => ({ category, label, division, budget: budget || undefined }),
              account: () => ({ number }),
              payout: () => ({ fee: Number(fee) || 0 }),
              operation: () => ({ values: getOperationValues(this.$t, lists, values) })
            }[type]()
          })
        }
      })
    }
  }
}
</script>
