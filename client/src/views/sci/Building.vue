<template>
  <div>
    <v-progress-linear v-if="loading" indeterminate />
    <v-alert v-else-if="!building" type="warning">{{ $t('sci.building.missing') }}</v-alert>
    <template v-else>
      <router-link :to="base">{{ condoStore.properties.name }}</router-link>
      <h3 class="text-headline-large my-3">{{ building.label }}</h3>
      <v-card class="mb-5">
        <BuildingPicture :condoid="condoid" :target="building._id" :picture="pictures[building._id]" :search="searchPictures && !!building.address" :can-write="canWrite" :height="220" @change="loadPictures" />
        <v-card-text>
          <div class="text-title-medium">{{ address }}</div>
          <p v-if="building.purchasedate">{{ $t('sci.purchasedate') }} · {{ formatDay(building.purchasedate) }}</p>
          <p v-if="building.note" class="text-pre-line my-2">{{ building.note }}</p>
          <p v-if="units.length" class="mt-2">{{ $t('sci.building.let', { count: occupied, total: units.length }, occupied) }} · {{ Math.round(100 * occupied / units.length) }} %</p>
        </v-card-text>
      </v-card>
      <v-tabs v-model="tab" color="primary" show-arrows class="mb-4">
        <v-tab value="units">{{ $t('sci.properties') }}</v-tab>
        <v-tab value="performance">{{ $t('sci.profitability.title') }}</v-tab>
        <v-tab value="loans">{{ $t('sci.loans') }}</v-tab>
        <v-tab value="documents">{{ $t('menu.documents') }}</v-tab>
        <v-tab value="keys">{{ $t('sharekey.list') }}</v-tab>
      </v-tabs>
      <template v-if="tab === 'units'">
        <PortfolioList :items="units" preference="units" scope="building" :columns="['sci.property', 'sci.type', 'sci.area', 'home.occupancy', 'form.actions']" :texts="unitTexts" :selects="unitFilters">
          <template #property="{ item }">{{ item.label }}</template>
          <template #type="{ item }">{{ $t('sci.type_' + item.type) }}</template>
          <template #area="{ item }">{{ item.area ? item.area + ' m²' : '—' }}</template>
          <template #occupancy="{ item }">{{ $t(item.leases.length ? 'home.occupied' : 'home.vacant') }}</template>
          <template #actions="{ item: unit }">
            <div class="d-flex flex-wrap ga-1">
              <v-btn :to="base + '/details?tab=properties&property=' + unit._id" color="primary">{{ $t('sci.property') }}</v-btn>
              <v-btn v-for="lease in unit.leases" :key="lease._id" :to="base + '/lease/' + lease._id">{{ getTenantName(lease) || $t('sci.lease') }}</v-btn>
              <v-btn v-if="unit.tourism" :to="base + '/seasonal'">{{ $t('sci.seasonal.title') }}</v-btn>
            </div>
          </template>
        </PortfolioList>
        <p v-if="!units.length">{{ $t('sci.building.empty') }}</p>
        <BuildingLots v-if="canWrite" ref="lots" :condoid="condoid" :properties="properties" @saved="load(building._id)" />
        <v-btn v-if="canWrite" class="mt-4 me-2" color="primary" @click="$refs.lots.open(building)">{{ $t('sci.building.join') }}</v-btn>
        <v-btn class="mt-4" variant="tonal" :to="base + '/details?tab=properties&building=' + building._id">{{ $t('sci.building.lots') }}</v-btn>
      </template>
      <InvestorPanel v-else-if="tab === 'performance'" :key="building._id" :building="building._id" />
      <template v-else-if="tab === 'loans'">
        <v-list v-if="loans.length">
          <v-list-item v-for="loan in loans" :key="loan._id" :title="loan.label" :subtitle="formatDay(loan.enddate)">
            {{ $t('sci.remaining') }} · <MoneyValue :value="loan.remaining" nomark />
          </v-list-item>
        </v-list>
        <p v-else>{{ $t('sci.building.noLoans') }}</p>
        <p class="my-3">{{ $t('sci.building.scope') }}</p>
        <v-btn variant="tonal" :to="base + '/details?tab=loans'">{{ $t('sci.loans') }}</v-btn>
      </template>
      <template v-else-if="tab === 'documents'">
        <h4 class="text-title-large">{{ $t('sci.building.shared') }}</h4>
        <v-list v-if="linked.length">
          <v-list-item v-for="doc in linked" :key="doc._id" prepend-icon="mdi-paperclip" :title="doc.name" :to="base + '/document/' + doc._id" />
        </v-list>
        <p v-else class="my-3">{{ $t('sci.building.noDocs') }}</p>
        <template v-if="canWrite && documents.length">
          <v-autocomplete v-model="selected" :items="documents" item-title="name" item-value="_id" multiple chips closable-chips :label="$t('sci.building.attach')" />
          <v-btn color="primary" :loading="sending" :disabled="!changed" @click="save">{{ $t('form.save') }}</v-btn>
        </template>
        <v-btn variant="text" :to="base + '/document'">{{ $t('menu.documents') }}</v-btn>
      </template>
      <template v-else>
        <v-card v-for="key in keys" :key="key._id" class="mb-4">
          <v-card-title class="text-wrap">{{ key.label }}</v-card-title>
          <v-table>
            <thead><tr><th>{{ $t('sci.property') }}</th><th>{{ $t('sci.building.share') }}</th><th>%</th></tr></thead>
            <tbody><tr v-for="share in key.parts" :key="share.item"><td>{{ share.label }}</td><td>{{ share.value }}</td><td>{{ share.percent }}</td></tr></tbody>
          </v-table>
        </v-card>
        <v-btn variant="tonal" :to="base + '/details?tab=keys'">{{ $t('sharekey.list') }}</v-btn>
      </template>
    </template>
  </div>
</template>

<script>
import sci from '@/utils/sci'
import { activeLeases } from '@/utils/portfolio'
import pictures from '@/utils/pictures'
import SCIService from '@/services/SCIService'
import CondominiumService from '@/services/CondominiumService'
import BuildingPicture from '@/components/BuildingPicture.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import BuildingLots from '@/components/sci/BuildingLots.vue'
import PortfolioList from '@/components/PortfolioList.vue'
import InvestorPanel from '@/components/sci/InvestorPanel.vue'

export default {
  name: 'SCIBuilding',
  mixins: [sci, pictures],
  components: { BuildingPicture, MoneyValue, InvestorPanel, BuildingLots, PortfolioList },
  data: () => ({
    loading: true, building: null, properties: [], units: [], loans: [], keys: [], documents: [], selected: [], invoices: []
  }),
  computed: {
    base () { return '/condominium/' + this.condoid },
    tab: {
      get () { return this.$route.query.tab || 'units' },
      set (tab) { this.$router.replace({ query: { tab } }) }
    },
    address () {
      const a = this.building.address
      return [a?.street, a?.postalcode, a?.city].filter(Boolean).join(' ')
    },
    occupied () { return this.units.filter(unit => unit.leases.length).length },
    unitFilters () {
      return [{
        key: 'occupied', label: this.$t('home.occupancy'),
        items: [true, false].map(value => ({ value, label: this.$t(value ? 'home.occupied' : 'home.vacant') })),
        test: (item, value) => !!item.leases.length === value
      }]
    },
    linked () {
      return this.documents.filter(doc => this.building.documents?.includes(doc._id) || this.invoices.includes(doc._id))
    },
    changed () { return JSON.stringify(this.selected) !== JSON.stringify(this.building.documents || []) }
  },
  watch: {
    '$route.params.buildingid': { immediate: true, handler (id) { if (id) this.load(id) } }
  },
  methods: {
    unitTexts (unit) {
      return [unit.label, this.$t('sci.type_' + unit.type), ...unit.leases.map(this.getTenantName)]
    },
    async load (id) {
      this.loading = true
      this.building = null
      this.loadPictures()
      try {
        const [buildings, properties, leases, loans, keys, documents, operations] = await Promise.all([
          ...['/buildings', '/properties', '/leases', '/loans'].map(path => this.get(path)),
          SCIService.getShareKeys(this.condoid), CondominiumService.getDocuments(this.condoid), this.get('/operations', { state: 'confirmed' })
        ])
        if (this.$route.params.buildingid !== id) return
        const building = buildings.find(b => b._id === id)
        if (!building) return
        const active = activeLeases(leases)
        const units = properties.filter(p => p.building === id).map(p => ({ ...p, leases: active.get(p._id) || [] }))
        const labels = new Map(units.map(p => [p._id, p.label]))
        const related = keys.filter(k => k.shares.some(s => labels.has(s.item))).map(k => {
          const total = k.shares.reduce((n, s) => n + s.value, 0)
          const parts = k.shares.filter(s => labels.has(s.item)).map(s => ({
            ...s, label: labels.get(s.item), percent: total ? Math.round(10000 * s.value / total) / 100 : 0
          }))
          return { ...k, parts }
        })
        const matches = item => labels.has(item.property) || related.some(k => k._id === item.key)
        Object.assign(this, {
          building, properties, units, keys: related, loans: loans.filter(matches), documents,
          selected: [...(building.documents || [])], invoices: operations.filter(op => op.document && matches(op)).map(op => op.document)
        })
      } catch (error) {
        this.showError(error)
      } finally {
        if (this.$route.params.buildingid === id) this.loading = false
      }
    },
    async save () {
      this.sending = true
      const building = this.building
      const documents = [...this.selected]
      try {
        await SCIService.put(this.condoid, '/building/' + building._id + '/documents', { documents })
        building.documents = documents
      } catch (error) {
        this.showError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
