<template>
  <v-card v-if="canWrite && rows.length" class="mt-5 mb-5">
    <div class="d-flex align-center flex-wrap ga-2 pa-4">
      <h4 class="text-title-large">{{ $t('sci.pendingRents') }} ({{ rows.length }})</h4>
      <v-spacer />
      <v-btn color="primary" :disabled="!selected.length" @click="record">{{ title }}</v-btn>
    </div>
    <p class="px-4 pb-2 text-body-small">{{ $t('sci.rentOrder') }}</p>
    <v-table density="compact" max-height="420" fixed-header>
      <thead>
        <tr>
          <th><v-checkbox-btn :aria-label="$t('sci.pendingRents')" :model-value="selected.length === rows.length"
            :indeterminate="selected.length > 0 && selected.length < rows.length" @update:model-value="selectAll" /></th>
          <th>{{ $t('sci.tenants') }}</th>
          <th>{{ $t('sci.period') }}</th>
          <th>{{ $t('sci.duedate') }}</th>
          <th class="text-right">{{ $t('sci.remaining') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows.slice((page - 1) * pageSize, page * pageSize)" :key="row._id">
          <td><v-checkbox-btn :aria-label="row.label" :model-value="row.index < counts[row.lease]" @update:model-value="counts[row.lease] = row.index + Number($event)" /></td>
          <td>{{ row.tenant }}<div class="text-medium-emphasis">{{ row.property }}</div></td>
          <td>{{ row.period }}</td>
          <td>{{ formatDay(row.duedate) }}</td>
          <td class="text-right">{{ money(row.amount) }}</td>
        </tr>
      </tbody>
    </v-table>
    <v-pagination v-if="rows.length > pageSize" v-model="page" :length="Math.ceil(rows.length / pageSize)" :total-visible="6" />
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import sci from '@/utils/sci'
import SCIService from '@/services/SCIService'
import FormDialog from '@/components/FormDialog.vue'
import { formatAmount } from '@/plugins/format'

export default {
  mixins: [sci],
  components: { FormDialog },
  props: { leases: Array, properties: Array },
  emits: ['saved'],
  data: () => ({ counts: {}, page: 1, pageSize: 25 }),
  watch: {
    leases () {
      this.page = 1
      this.counts = {}
    }
  },
  computed: {
    rows () {
      const labels = new Map(this.properties?.map(item => [item._id, item.label]))
      return this.leases.flatMap(lease => {
        const tenant = this.getTenantName(lease)
        const property = labels.get(lease.property)
        return (lease.pendingRents || []).map((rent, index) => ({
          ...rent, index, lease: lease._id, tenant, property,
          label: [this.$t('sci.rent'), rent.period, tenant, property].filter(Boolean).join(' - ')
        }))
      })
    },
    selected () {
      return this.rows.filter(row => row.index < this.counts[row.lease])
    },
    title () {
      const total = this.money(this.selected.reduce((sum, row) => sum + row.amount, 0))
      return this.$t('sci.recordRents', { count: this.selected.length, total })
    }
  },
  methods: {
    money (amount) {
      return formatAmount(amount) + ' €'
    },
    selectAll (checked) {
      this.counts = checked ? Object.fromEntries(this.leases.map(lease => [lease._id, lease.pendingRents?.length || 0])) : {}
    },
    record () {
      const rows = this.selected
      this.openForm({
        title: this.title,
        text: this.$t('sci.rentDates'),
        fields: rows.map(row => ({ key: row._id, type: 'date', required: true, label: row.label + ' · ' + this.money(row.amount) })),
        values: Object.fromEntries(rows.map(row => [row._id, row.duedate.slice(0, 10)])),
        save: dates => SCIService.post(this.condoid, '/rent-payments', {
          payments: rows.map(({ _id, lease, label, amount }) => ({ call: _id, lease, label, amount, date: dates[_id] }))
        }),
        saved: () => {
          this.counts = {}
          this.$emit('saved')
        }
      })
    }
  }
}
</script>
