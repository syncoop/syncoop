<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('sci.rentals') }}</h3>
    <v-card>
      <PortfolioList v-if="leases.length" :items="leases" preference="leases" scope="leases" :columns="['sci.tenants', 'sci.property', 'sci.rent', 'sci.charges', 'sci.late', 'form.actions']" :texts="leaseTexts" :selects="filters">
        <template #tenants="{ item: lease }"><router-link :to="'/condominium/' + condoid + '/lease/' + lease._id">{{ getTenantName(lease) }}</router-link></template>
        <template #property="{ item: lease }">{{ getProperty(lease)?.label }}<div v-if="lease.kind" class="text-medium-emphasis">{{ $t('sci.kind.' + lease.kind) }}</div></template>
        <template #rent="{ item: lease }"><MoneyValue :value="lease.current?.rent" nomark /><div v-if="isRural(lease)" class="text-medium-emphasis">{{ $t('sci.rural.yearly') }}</div></template>
        <template #charges="{ item: lease }"><MoneyValue :value="lease.current?.charges" nomark /></template>
        <template #late="{ item: lease }"><span v-if="lease.late > 0" class="text-red"><MoneyValue :value="lease.late" nomark /></span></template>
        <template #actions="{ item: lease }">
          <v-chip v-if="!lease.active" size="small">{{ $t(isFuture(lease) ? 'sci.lease_future' : 'sci.lease_ended') }}</v-chip>
          <template v-if="canWrite">
            <v-btn v-if="!isRural(lease)" icon="mdi-file-sign" size="small" variant="text" :title="$t('sci.letters.lease_create')" :to="getLink(lease, 'lease')"></v-btn>
            <v-btn v-if="lease.active" icon="mdi-trending-up" size="small" variant="text" :title="$t('sci.adjust.title')" :to="getLink(lease, 'adjust')"></v-btn>
          </template>
        </template>
      </PortfolioList>
      <v-card-text v-else-if="loaded">{{ $t(properties.length > 0 ? 'sci.rentals_empty' : 'sci.rentals_noproperty') }}</v-card-text>
      <v-card-actions v-if="canWrite">
        <v-btn v-if="properties.length > 0" color="primary" variant="text" @click="create()">{{ $t('sci.lease_add') }}</v-btn>
        <v-btn v-else color="primary" variant="text" @click="$router.push('/condominium/' + condoid + '/details?tab=properties')">{{ $t('sci.property_add') }}</v-btn>
      </v-card-actions>
    </v-card>
    <PendingRents :leases="leases" :properties="properties" @saved="refresh" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import PendingRents from '@/components/sci/PendingRents.vue'
import PortfolioList from '@/components/PortfolioList.vue'
import FormDialog from '@/components/FormDialog.vue'
import { createIndexUpdater } from '@/utils/rentIndex'
import MoneyValue from '@/components/MoneyValue.vue'
import SCIService from '@/services/SCIService'
import HOAService from '@/services/HOAService'
import sci, { getToday, isVatLiable } from '@/utils/sci'
import { getLeaseFields, getLeaseKinds, getLeaseValues, getVatField, isLimited, isRural } from '@/utils/lease'

export default {
  name: 'SCIRentals',
  mixins: [sci],
  components: {
    PendingRents,
    PortfolioList,
    FormDialog,
    MoneyValue
  },
  data: () => ({
    leases: [],
    properties: [],
    loaded: false
  }),
  computed: {
    propertyIndex () {
      return new Map(this.properties.map(p => [p._id, p]))
    },
    filters () {
      const kinds = [...new Set(this.leases.map(l => l.kind).filter(Boolean))]
      return [{
        key: 'status', label: this.$t('home.status'),
        items: ['home.active', 'sci.lease_future', 'sci.lease_ended', 'sci.late'].map(value => ({ value, label: this.$t(value) })),
        test: (l, value) => value === 'sci.late' ? l.late > 0 : this.statusKey(l) === value
      }, ...(kinds.length > 1 ? [{
        key: 'kind', label: this.$t('sci.type'), items: kinds.map(value => ({ value, label: this.$t('sci.kind.' + value) })),
        test: (l, value) => l.kind === value
      }] : [])]
    }
  },
  async mounted () {
    await this.refresh()
    const { agency, candidate } = this.$route.query
    if (!this.loaded || ![agency, candidate].every(v => typeof v === 'string' && /^[a-f0-9]{24}$/.test(v))) return
    try {
      const { condo, ...values } = await HOAService.office(agency, '/agency/candidate/' + candidate)
      const property = this.getProperty(values)
      if (condo === this.condoid && property && !property.saledate) this.create(values)
    } catch (error) {
      this.showError(error)
    }
  },
  methods: {
    isRural,
    async refresh () {
      try {
        const [leases, properties] = await Promise.all([this.get('/leases'), this.get('/properties')])
        Object.assign(this, { leases, properties, loaded: true })
      } catch (error) {
        this.showError(error)
      }
    },
    getProperty ({ property }) {
      return this.propertyIndex.get(property)
    },
    statusKey (lease) {
      return lease.active ? 'home.active' : this.isFuture(lease) ? 'sci.lease_future' : 'sci.lease_ended'
    },
    leaseTexts (lease) {
      return [this.getTenantName(lease), this.getProperty(lease)?.label, lease.kind && this.$t('sci.kind.' + lease.kind), this.$t(this.statusKey(lease))]
    },
    getLink ({ _id }, action) {
      return { path: '/condominium/' + this.condoid + '/lease/' + _id, query: { action } }
    },
    isFuture ({ startdate }) {
      return startdate.slice(0, 10) > getToday()
    },
    create (draft = {}) {
      const only = draft.property ? this.getProperty(draft) : this.properties.length === 1 ? this.properties[0] : undefined
      const getType = values => this.getProperty(values)?.type || 'dwelling'
      this.openForm({
        title: this.$t('sci.lease'),
        changed: createIndexUpdater(async () => {
          const [series, buildings] = await Promise.all([this.get('/rentindexes'), this.get('/buildings').catch(() => [])])
          return { series, buildings }
        }, values => this.getProperty(values), getToday()),
        text: this.$t('sci.lease_help'),
        fields: values => [
          { key: 'property', label: this.$t('sci.property'), type: 'select', required: true, items: this.properties.filter(({ saledate }) => !saledate).map(({ _id, label }) => ({ value: _id, label })) },
          { key: 'startdate', label: this.$t('sci.startdate'), type: 'date', required: true },
          ...(isLimited(values) ? [{ key: 'enddate', label: this.$t('sci.enddate'), type: 'date', required: true }] : []),
          { key: 'callsfrom', label: this.$t('sci.callsfrom'), type: 'date' },
          { key: 'rent', label: this.$t(isRural(values) ? 'sci.rural.rent' : 'sci.rent'), type: 'money', required: true, hint: isRural(values) ? this.$t('sci.rural.rent_help') : undefined },
          { key: 'charges', label: this.$t(isRural(values) ? 'sci.rural.charges' : 'sci.charges'), type: 'money', hint: isRural(values) ? this.$t('sci.rural.charges_help') : undefined },
          ...(isVatLiable(this.condoStore.properties.company) && getType(values) !== 'dwelling' ? [getVatField(this.$t)] : []),
          ...getLeaseFields(this.$t, values, { type: getType(values), regime: this.regime })
        ],
        values: { tenants: [{}], aidoffice: 'caf', paymentday: 1, startdate: getToday(), property: only?._id, kind: only && getLeaseKinds(only.type, this.regime)[0], ...draft },
        save: ({ vat, enddate, ...values }) => {
          return SCIService.post(this.condoid, '/lease', { ...getLeaseValues(values), ...(isLimited(values) && { enddate }), ...(vat && getType(values) !== 'dwelling' && { vat }) })
        },
        // Its page writes the contract
        saved: ({ _id }) => this.$router.push('/condominium/' + this.condoid + '/lease/' + _id)
      })
    }
  }
}
</script>
