<template>
  <v-dialog v-model="shown" max-width="900" :persistent="sending" scrollable>
    <v-card>
      <v-card-title class="text-wrap">{{ building ? $t('sci.building.join') + ' · ' + building.label : $t('sci.building.add') }}</v-card-title>
      <v-form class="overflow-auto" :disabled="sending" @submit.prevent="$validated($event, save)">
        <v-card-text>
          <template v-if="!building">
            <v-text-field v-model="form.label" :label="$t('sci.label')" :rules="$rules('required', $t('sci.label'))" />
            <Address :address="form.address" :optional="true" :sending="sending" />
            <DateField v-model="form.purchasedate" :label="$t('sci.purchasedate')" clearable />
            <v-textarea v-model="form.note" :label="$t('sci.note')" rows="2" auto-grow />
            <PeopleFields v-model="lots" :columns="columns" :label="$t('sci.building.create')" :disabled="sending" empty>
              <template #after-add>
                <v-btn variant="text" size="small" prepend-icon="mdi-home-plus-outline" :disabled="sending" @click="showExisting">
                  {{ $t('sci.building.addExisting') }}
                </v-btn>
              </template>
            </PeopleFields>
          </template>
          <div v-if="selecting" class="mt-4">
            <v-autocomplete v-if="available.length" ref="existing" v-model="chosen" multiple chips closable-chips :items="available" item-title="label" item-value="_id" :label="$t('sci.building.existing')" />
            <v-alert v-else type="info" variant="tonal">{{ $t('sci.building.none') }}</v-alert>
            <p v-if="available.length" class="mb-3">{{ $t('sci.building.keep') }}</p>
            <template v-if="chosen.length && targetAddress">
              <p>{{ $t(explicitAddress ? 'sci.building.address' : 'sci.building.copied', { name: selected[0].label }) }}</p>
              <strong>{{ targetAddress }}</strong>
              <v-checkbox v-model="applyAddress" :label="$t('sci.building.apply')" hide-details />
              <v-alert v-if="applyAddress" type="warning" variant="tonal">{{ $t('sci.building.replace') }}</v-alert>
            </template>
            <p v-else-if="chosen.length">{{ $t('sci.building.unchanged') }}</p>
          </div>
          <template v-if="rows.length">
            <v-divider class="my-4" />
            <h4 class="text-title-medium">{{ $t('sci.building.lots') }}</h4>
            <p class="mb-3">{{ $t('sci.building.distribution') }}</p>
            <v-table density="compact">
              <thead><tr><th>{{ $t('sci.property') }}</th><th>{{ $t('sci.area') }} (m²)</th><th>{{ $t('sci.building.share') }}</th></tr></thead>
              <tbody>
                <tr v-for="(row, i) in rows" :key="row._id || i">
                  <td>{{ row.label || '—' }}</td><td>{{ row.area || '—' }}</td>
                  <td>
                    <v-text-field :model-value="row.manual ?? shares[i]" type="number" step="any" min="0.000001" density="compact" hide-details
                      :aria-label="$t('sci.building.share') + ' ' + (row.label || i + 1)" style="min-width: 100px" @update:model-value="row.manual = $event" />
                  </td>
                </tr>
                <tr class="font-weight-bold"><td>{{ $t('sci.total') }}</td><td>{{ complete ? sum('area') : '—' }}</td><td>{{ sum('share') }}</td></tr>
              </tbody>
            </v-table>
            <v-btn variant="text" size="small" @click="reset">{{ $t('sci.building.reset') }}</v-btn>
            <v-alert v-if="building && current.length" type="warning" variant="tonal" class="mt-3">{{ $t('sci.building.history') }}</v-alert>
          </template>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn :disabled="sending" @click="shown = false">{{ $t('form.cancel') }}</v-btn>
          <v-btn type="submit" color="primary" :loading="sending" :disabled="!valid">{{ $t('form.save') }}</v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>
</template>

<script>
import Address from '@/components/form/Address.vue'
import PeopleFields from '@/components/form/PeopleFields.vue'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'

export default {
  name: 'BuildingLots',
  components: { Address, PeopleFields },
  props: { condoid: String, properties: Array },
  emits: ['saved'],
  data: () => ({
    shown: false, sending: false, form: {}, building: null, selecting: false,
    lots: [], candidates: [], chosen: [], applyAddress: false
  }),
  computed: {
    selected () {
      const byId = new Map(this.available.map(p => [p._id, p]))
      return this.chosen.map(id => byId.get(id))
    },
    explicitAddress () {
      return this.building ? this.building.address : this.form.address?.street ? this.form.address : undefined
    },
    targetAddress () {
      const address = this.explicitAddress || this.selected[0]?.address
      return address?.street && [address.street, address.postalcode, address.city, address.state, address.country].filter(Boolean).join(' ')
    },
    available () { return this.candidates.filter(p => !p.building && !p.saledate) },
    current () { return this.building ? this.candidates.filter(p => p.building === this.building._id) : [] },
    rows () {
      return [...this.current, ...this.selected, ...this.lots]
    },
    complete () { return this.rows.every(row => Number(row.area) > 0) },
    shares () {
      const weights = this.rows.map(row => this.complete ? Number(row.area) : 1)
      const total = weights.reduce((n, weight) => n + weight, 0)
      const assigned = this.current.filter(p => p.manual > 0)
      if (assigned.length) {
        const scale = assigned.reduce((n, p) => n + Number(p.manual), 0) /
          assigned.reduce((n, p) => n + (this.complete ? Number(p.area) : 1), 0)
        return weights.map(weight => Math.round(weight * scale * 100) / 100)
      }
      let cumulative = 0
      // Round cumulative shares so the suggested total stays exactly 1,000.
      return weights.map(weight => {
        const before = Math.round(cumulative * 100000 / total)
        cumulative += weight
        return (Math.round(cumulative * 100000 / total) - before) / 100
      })
    },
    valid () {
      return this.rows.length > this.current.length && this.rows.length <= 200 &&
        this.rows.every((row, i) => Number(row.manual ?? this.shares[i]) > 0)
    },
    columns () {
      const items = ['dwelling', 'commercial', 'parking', 'other'].map(value => ({ value, label: this.$t('sci.type_' + value) }))
      return [
        { key: 'label', label: this.$t('sci.label'), required: true },
        { key: 'type', label: this.$t('sci.type'), items, required: true },
        { key: 'area', label: this.$t('sci.area') + ' (m²)', type: 'number', step: 0.01 }
      ]
    }
  },
  methods: {
    open (building = null) {
      this.building = building
      this.candidates = this.properties.map(p => ({ ...p, manual: p.share || undefined }))
      this.chosen = []
      this.applyAddress = false
      this.selecting = !!building
      this.lots = building ? [] : [{ type: 'dwelling' }]
      this.form = { address: { country: 'FR' } }
      this.shown = true
    },
    async showExisting () {
      this.selecting = true
      await this.$nextTick()
      this.$refs.existing?.focus()
    },
    reset () {
      for (const row of this.rows) delete row.manual
    },
    sum (key) {
      const total = this.rows.reduce((n, row, i) => n + Number(key === 'area' ? row.area : row.manual ?? this.shares[i]), 0)
      return total.toLocaleString(this.$i18n.locale, { maximumFractionDigits: 4 })
    },
    async save () {
      if (!this.valid || this.sending) return
      this.sending = true
      try {
        const existing = []
        const lots = []
        this.rows.forEach((row, i) => {
          const share = Number(row.manual ?? this.shares[i])
          if (row._id) existing.push({ property: row._id, share })
          else lots.push({ label: row.label, type: row.type, area: row.area, share })
        })
        const applyAddress = !!this.targetAddress && this.applyAddress
        if (this.building) {
          await SCIService.put(this.condoid, '/building/' + this.building._id + '/properties', { existing, applyAddress })
        } else {
          const { address, ...values } = this.form
          await SCIService.post(this.condoid, '/building', { ...values, address: address.street ? address : undefined, lots, existing, applyAddress })
        }
        this.shown = false
        this.$emit('saved')
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
