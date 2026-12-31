<template>
  <div>
    <v-alert v-if="!readOnly && missingShares.length > 0" type="warning" color="orange-darken-4" variant="tonal" class="ma-2">
      {{ $t('estate.shares.missing', { nums: missingShares.slice(0, 12).join(', ') + (missingShares.length > 12 ? '… (' + missingShares.length + ')' : '') }) }}
      <template v-slot:append>
        <v-btn color="primary" size="small" @click="$refs.shares.open()">{{ $t('estate.shares.fill') }}</v-btn>
      </template>
    </v-alert>
    <p v-if="condoStore.properties.privatebalances && !condoStore.canAudit" class="ma-4 text-medium-emphasis">{{ $t('balances.own') }}</p>
    <v-alert v-if="mismatch" type="warning" variant="tonal" class="ma-2">
      {{ $t('error.codes.share_total') }} {{ $t('estate.shares.sum', { sum: total, total: condoStore.properties.shareTotal }) }}
    </v-alert>
    <div v-if="canGroup && selected.length" class="d-flex align-center flex-wrap ga-2 ma-2">
      <strong>{{ $t('estate.shares.selected', { count: selected.length, sum: selectedTotal }) }}</strong>
      <v-btn size="small" variant="text" @click="exportSelection">{{ $t('auditLog.export') }}</v-btn>
      <v-btn size="small" variant="text" @click="selected = []">{{ $t('form.cancel') }}</v-btn>
      <span v-if="balance !== null">{{ $t('accounting.balance.title') }} <MoneyValue :value="balance" /></span>
      <v-spacer />
      <v-btn v-if="selected.length > 1 && !wholeGroup" prepend-icon="mdi-link" :disabled="busy" @click="group(false)">{{ $t('estate.shares.link') }}</v-btn>
      <v-btn v-if="selection.some(row => row.group)" :disabled="busy" prepend-icon="mdi-link-off" @click="group(true)">{{ $t('estate.shares.unlink') }}</v-btn>
      <v-btn color="primary" :disabled="busy" :to="{ path: getEstateLink(selected[0]) + '/owner', query: { lots: selected.join(',') } }">{{ $t('estate.changeowner') }}</v-btn>
    </div>
    <FormDialog ref="confirmGuests" />
    <ListFilter v-model="shown" :items="estates" :texts="estateTexts" :selects="filters" />
    <v-data-table v-model="selected" :show-select="canGroup" item-value="_id" :headers="headers" :items="shown" :items-per-page="25" :sort-by="[{ key: 'fullname' }]">
      <template v-slot:item.num="{ item }">
        {{ item.num }} <span v-if="item.type" class="text-medium-emphasis">({{ $t('estate.type_' + item.type) }})</span>
      </template>
      <template v-slot:item.group="{ item }">
        <v-chip v-if="item.group" size="small" prepend-icon="mdi-link" :disabled="busy" @click="selected = groups[item.group].map(row => row._id)">
          {{ groups[item.group].map(row => row.num).join(', ') }}
        </v-chip>
      </template>
      <template v-slot:item.fullname="{ item }">
        <v-chip v-if="canGroup && holdings[item._id]" size="small" prepend-icon="mdi-account-multiple-outline"
          :title="$t('estate.shares.selectOwner')" @click="selected = [...holdings[item._id]]">
          {{ item.refs.owner?.contact?.firstname }} {{ item.refs.owner?.contact?.lastname }} ({{ holdings[item._id].length }})
        </v-chip>
        <label v-else-if="item.refs.owner && item.refs.owner.contact">{{ item.refs.owner.contact.firstname }} {{ item.refs.owner.contact.lastname }}</label>
      </template>
      <template v-slot:item.balance="{ item }">
        <v-btn v-if="item.refs.account" @click="$router.push('/condominium/' + condoid + '/accounting/exercise/' + item.refs.account.exercise + '/account/' + item.refs.account._id)" variant="text"><MoneyValue :value="item.refs.account.balance.current" /></v-btn>
      </template>
      <template v-slot:item.actions="{ item }">
        <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/estate/' + item._id)" icon variant="text">
          <v-icon class="mr-2">mdi-eye</v-icon>
        </v-btn>
      </template>
      <template v-slot:no-data>
        <label>{{ $t('form.nodata') }}</label>
      </template>
    </v-data-table>
    <div v-if="!readOnly">
      <v-btn color="primary" @click="$router.push('/condominium/' + condoid + '/estate/create')">{{ $t("form.add") }}</v-btn>
      <v-btn class="ml-2" v-if="estates.length > 0" @click="$refs.shares.open()">{{ $t('estate.shares.title') }}</v-btn>
      <v-btn class="ml-2" v-if="estates.length === 0" @click="$refs.import.open()">{{ $t('import.title') }}</v-btn>
      <ImportDialog ref="import" :condoid="condoid" @saved="getEstates" />
      <EstateSharesDialog ref="shares" :condoid="condoid" @saved="getEstates" />
    </div>
  </div>
</template>

<script>
import { getSum } from '@/utils/shares'
import ListFilter from './ListFilter.vue'
import { csv } from '@/views/HOA/officeText'
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import FormDialog from '@/components/FormDialog.vue'
import EstateSharesDialog from '@/components/form/EstateSharesDialog.vue'
import ImportDialog from '@/components/form/ImportDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import CondominiumService from '../services/CondominiumService'
import UIService from '../services/UIService'

export default {
  name: 'Estates',
  components: {
    EstateSharesDialog,
    ListFilter,
    FormDialog,
    ImportDialog,
    MoneyValue
  },
  props: ['condoid', 'estatesetid', 'readOnly'],
  data: () => ({
    estates: [],
    shown: [],
    buildings: [],
    selected: [],
    busy: false,
    headers: []
  }),
  mounted: function () {
    this.headers = [{
      title: this.$t('estate.num'),
      key: 'num',
      sortable: true
    }, {
      title: this.$t('user.name'),
      key: 'fullname',
      sortable: true
    }, {
      title: this.$t('accounting.balance.title'),
      key: 'balance',
      sortable: true
    }, {
      title: this.$t('user.email'),
      key: 'refs.owner.contact.email',
      sortable: true
    }, {
      title: this.$t('user.mobile'),
      key: 'refs.owner.contact.mobile',
      sortable: true
    }, {
      title: this.$t('form.actions'),
      key: 'actions',
      sortable: false
    }]
    if (this.canGroup) this.headers.splice(1, 0, { title: this.$t('estate.shares.group'), key: 'group', sortable: false })
    this.getEstates()
  },
  computed: {
    ...mapStores(useCondoStore),
    canGroup () {
      return !this.readOnly && !this.estatesetid && !this.condoStore.isSCI
    },
    filters () {
      const filters = []
      if (this.buildings.length > 1) filters.push({
        key: 'building', label: this.$t('estateset.title'),
        items: this.buildings.map(({ _id, label, address }, i) => ({
          value: _id, label: [label, address?.street, address?.city].filter(Boolean).join(' · ') || this.$t('estateset.numbered', { number: i + 1 })
        })),
        test: (row, value) => row.estateset === value
      })
      const types = [...new Set(this.estates.map(e => e.type).filter(Boolean))]
      if (types.length > 1) filters.push({
        key: 'type', label: this.$t('estate.type'), items: types.map(value => ({ value, label: this.$t('estate.type_' + value) })),
        test: (row, value) => row.type === value
      })
      const flags = []
      if (this.missingShares.length) flags.push('missingShares')
      if (this.estates.some(row => Number.isFinite(row.refs?.account?.balance?.current))) flags.push('hasDebt', 'settled', 'credit')
      if (flags.length) filters.push({
        key: 'status', label: this.$t('home.status'), items: flags.map(value => ({ value, label: this.$t('home.' + value) })),
        test: (row, value) => {
          if (value === 'missingShares') return !(Number(row.fraction) > 0)
          const balance = row.refs?.account?.balance?.current
          return Number.isFinite(balance) && (value === 'hasDebt' ? balance < 0 : value === 'credit' ? balance > 0 : balance === 0)
        }
      })
      return filters
    },
    groups () {
      const groups = {}
      for (const row of this.estates) {
        if (row.group) (groups[row.group] ||= []).push(row)
      }
      return groups
    },
    holdings () {
      const byOwner = new Map()
      for (const row of this.estates) {
        const owner = row.owners?.at(-1)
        if (!owner || owner.toDate) continue
        const key = [owner, ...(owner.joint || [])].map(person => person.user ? 'user:' + person.user : 'guest:' + person.guest).sort().join('|')
        if (!byOwner.has(key)) byOwner.set(key, [])
        byOwner.get(key).push(row._id)
      }
      const result = {}
      for (const ids of byOwner.values()) {
        if (ids.length > 1) ids.forEach(id => { result[id] = ids })
      }
      return result
    },
    wholeGroup () {
      const group = this.selection[0]?.group
      return group && this.groups[group].length === this.selected.length && this.selection.every(row => row.group === group)
    },
    selection () {
      const keys = new Set(this.selected)
      return this.estates.filter(row => keys.has(row._id))
    },
    selectedTotal () {
      return getSum(this.selection)
    },
    balance () {
      const values = this.selection.map(row => row.refs.account?.balance?.current)
      return values.every(Number.isFinite) ? values.reduce((sum, value) => sum + value, 0) : null
    },
    total () {
      return getSum(this.estates)
    },
    mismatch () {
      const declared = this.condoStore.properties.shareTotal
      return this.canGroup && declared && Math.abs(this.total - declared) > 1e-8
    },
    missingShares () {
      return this.estates.filter(estate => !(Number(estate.fraction) > 0)).map(estate => estate.num).sort((a, b) => a - b)
    }
  },
  methods: {
    estateTexts (row) {
      const owner = row.refs?.owner?.contact
      return [String(row.num), owner?.firstname, owner?.lastname, row.type && this.$t('estate.type_' + row.type)]
    },
    exportSelection () {
      csv([[this.$t('estate.num'), this.$t('estate.owner'), this.$t('accounting.balance.title')], ...this.selection.map(row => {
        const owner = row.refs?.owner?.contact
        return [row.num, [owner?.firstname, owner?.lastname].filter(Boolean).join(' '), row.refs?.account?.balance?.current]
      })])
    },
    async group (unlink) {
      this.busy = true
      const ids = [...this.selected]
      const lots = this.selection.map(row => row.num).join(', ')
      try {
        await CondominiumService.setEstateGroup(this.condoid, ids, unlink)
        await this.getEstates()
      } catch (error) {
        if (error.data?.code === 'group_confirm_guests') {
          const changes = error.data.details
          const names = [...new Set(changes.map(change => change.name))].join(', ')
          this.$refs.confirmGuests.open({
            title: this.$t('estate.shares.link'),
            text: this.$t('estate.shares.confirmGuests', { names, lots }),
            confirm: true,
            save: () => CondominiumService.setEstateGroup(this.condoid, ids, false, changes),
            saved: () => this.getEstates()
          })
          return
        }
        UIService.showRestError(error)
      } finally {
        this.busy = false
      }
    },
    getEstates () {
      return CondominiumService.getEstates(this.condoid, this.estatesetid).then(
        async (estates) => {
          this.selected = []
          this.estates = estates
          if (!this.estatesetid && new Set(estates.map(e => e.estateset).filter(Boolean)).size > 1) {
            this.buildings = await CondominiumService.getEstatesets(this.condoid).catch(() => [])
          }
        },
        UIService.showRestError
      )
    },
    getEstateLink (estateid) {
      return '/condominium/' + this.condoid + '/estate/' + estateid
    }
  }
}
</script>
