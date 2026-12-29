<template>
  <div>
    <v-alert v-if="!readOnly && missingShares.length > 0" type="warning" color="orange-darken-4" variant="tonal" class="ma-2">
      {{ $t('estate.shares.missing', { nums: missingShares.join(', ') }) }}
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
      <span v-if="balance !== null">{{ $t('accounting.balance.title') }} <MoneyValue :value="balance" /></span>
      <v-spacer />
      <v-btn v-if="selected.length > 1 && !wholeGroup" prepend-icon="mdi-link" :disabled="busy" @click="group(false)">{{ $t('estate.shares.link') }}</v-btn>
      <v-btn v-if="selection.some(row => row.group)" :disabled="busy" prepend-icon="mdi-link-off" @click="group(true)">{{ $t('estate.shares.unlink') }}</v-btn>
      <v-btn color="primary" :disabled="busy" :to="{ path: getEstateLink(selected[0]) + '/owner', query: { lots: selected.join(',') } }">{{ $t('estate.changeowner') }}</v-btn>
    </div>
    <FormDialog ref="confirmGuests" />
    <v-data-table v-model="selected" :show-select="canGroup" item-value="_id" :headers="headers" :items="estates" :sort-by="[{ key: 'fullname' }]">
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
    FormDialog,
    ImportDialog,
    MoneyValue
  },
  props: ['condoid', 'estatesetid', 'readOnly'],
  data: () => ({
    estates: [],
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
        (estates) => {
          this.selected = []
          this.estates = estates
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
