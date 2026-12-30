<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('sci.rentals') }}</h3>
    <v-card>
      <v-table v-if="leases.length > 0">
        <thead>
          <tr><th>{{ $t('sci.tenants') }}</th><th>{{ $t('sci.property') }}</th><th class="text-right">{{ $t('sci.rent') }}</th><th class="text-right">{{ $t('sci.charges') }}</th><th class="text-right">{{ $t('sci.late') }}</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="lease in leases" :key="lease._id">
            <td><router-link :to="'/condominium/' + condoid + '/lease/' + lease._id">{{ getTenantName(lease) }}</router-link></td>
            <td>{{ getProperty(lease)?.label }}<div v-if="lease.kind" class="text-medium-emphasis">{{ $t('sci.kind.' + lease.kind) }}</div></td>
            <td class="text-right"><MoneyValue :value="lease.current?.rent" nomark /><div v-if="isRural(lease)" class="text-medium-emphasis">{{ $t('sci.rural.yearly') }}</div></td>
            <td class="text-right"><MoneyValue :value="lease.current?.charges" nomark /></td>
            <td class="text-right"><span v-if="lease.late > 0" class="text-red"><MoneyValue :value="lease.late" nomark /></span></td>
            <td class="text-right text-no-wrap">
              <v-chip v-if="!lease.active" size="small">{{ $t(isFuture(lease) ? 'sci.lease_future' : 'sci.lease_ended') }}</v-chip>
              <template v-if="canWrite">
                <v-btn v-if="!isRural(lease)" icon="mdi-file-sign" size="small" variant="text" :title="$t('sci.letters.lease_create')" :to="getLink(lease, 'lease')"></v-btn>
                <v-btn v-if="lease.active" icon="mdi-trending-up" size="small" variant="text" :title="$t('sci.adjust.title')" :to="getLink(lease, 'adjust')"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else-if="loaded">{{ $t(properties.length > 0 ? 'sci.rentals_empty' : 'sci.rentals_noproperty') }}</v-card-text>
      <v-card-actions v-if="canWrite">
        <v-btn v-if="properties.length > 0" color="primary" variant="text" @click="create">{{ $t('sci.lease_add') }}</v-btn>
        <v-btn v-else color="primary" variant="text" @click="$router.push('/condominium/' + condoid + '/details?tab=properties')">{{ $t('sci.property_add') }}</v-btn>
      </v-card-actions>
    </v-card>
    <PendingRents :leases="leases" :properties="properties" @saved="refresh" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import PendingRents from '@/components/sci/PendingRents.vue'
import FormDialog from '@/components/FormDialog.vue'
import { createIndexUpdater } from '@/utils/rentIndex'
import MoneyValue from '@/components/MoneyValue.vue'
import SCIService from '@/services/SCIService'
import sci, { getToday, isVatLiable } from '@/utils/sci'
import { getLeaseFields, getLeaseKinds, getLeaseValues, getVatField, isLimited, isRural } from '@/utils/lease'

export default {
  name: 'SCIRentals',
  mixins: [sci],
  components: {
    PendingRents,
    FormDialog,
    MoneyValue
  },
  data: () => ({
    leases: [],
    properties: [],
    loaded: false
  }),
  mounted: function () {
    this.refresh()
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
      return this.properties.find(({ _id }) => _id === property)
    },
    getLink ({ _id }, action) {
      return { path: '/condominium/' + this.condoid + '/lease/' + _id, query: { action } }
    },
    isFuture ({ startdate }) {
      return startdate.slice(0, 10) > getToday()
    },
    create () {
      const only = this.properties.length === 1 ? this.properties[0] : undefined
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
        values: { tenants: [{}], aidoffice: 'caf', paymentday: 1, startdate: getToday(), property: only?._id, kind: only && getLeaseKinds(only.type, this.regime)[0] },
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
