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
            <td>{{ getProperty(lease)?.label }}</td>
            <td class="text-right"><MoneyValue :value="lease.current?.rent" nomark /></td>
            <td class="text-right"><MoneyValue :value="lease.current?.charges" nomark /></td>
            <td class="text-right"><span v-if="lease.late > 0" class="text-red"><MoneyValue :value="lease.late" nomark /></span></td>
            <td><v-chip v-if="!lease.active" size="small">{{ $t(isFuture(lease) ? 'sci.lease_future' : 'sci.lease_ended') }}</v-chip></td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else-if="loaded">{{ $t(properties.length > 0 ? 'sci.rentals_empty' : 'sci.rentals_noproperty') }}</v-card-text>
      <v-card-actions v-if="canWrite">
        <v-btn v-if="properties.length > 0" color="primary" variant="text" @click="create">{{ $t('sci.lease_add') }}</v-btn>
        <v-btn v-else color="primary" variant="text" @click="$router.push('/condominium/' + condoid + '/details?tab=properties')">{{ $t('sci.property_add') }}</v-btn>
      </v-card-actions>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import SCIService from '@/services/SCIService'
import sci, { getToday } from '@/utils/sci'
import { getLeaseFields, getIndexValues, getVatField } from '@/utils/lease'

export default {
  name: 'SCIRentals',
  mixins: [sci],
  components: {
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
    isFuture ({ startdate }) {
      return startdate.slice(0, 10) > getToday()
    },
    create () {
      this.openForm({
        title: this.$t('sci.lease'),
        text: this.$t('sci.lease_help'),
        fields: values => [
          { key: 'property', label: this.$t('sci.property'), type: 'select', required: true, items: this.properties.filter(({ saledate }) => !saledate).map(({ _id, label }) => ({ value: _id, label })) },
          { key: 'startdate', label: this.$t('sci.startdate'), type: 'date', required: true },
          { key: 'callsfrom', label: this.$t('sci.callsfrom'), type: 'date' },
          { key: 'rent', label: this.$t('sci.rent'), type: 'money', required: true },
          { key: 'charges', label: this.$t('sci.charges'), type: 'money' },
          ...(this.condoStore.properties.company?.vat && this.properties.some(({ _id, type }) => _id === values.property && type !== 'dwelling') ? [getVatField(this.$t)] : []),
          ...getLeaseFields(this.$t, values, this.properties.some(({ _id, type }) => _id === values.property && type !== 'dwelling'))
        ],
        values: { tenants: [{}], paymentday: 1, startdate: getToday(), property: this.properties.length === 1 ? this.properties[0]._id : undefined },
        save: ({ vat, ...values }) => {
          const taxed = vat && this.properties.some(({ _id, type }) => _id === values.property && type !== 'dwelling')
          return SCIService.post(this.condoid, '/lease', { ...getIndexValues(values), ...(taxed && { vat }) })
        }
      })
    }
  }
}
</script>
