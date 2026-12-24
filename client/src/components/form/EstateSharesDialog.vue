<template>
  <v-dialog v-model="show" max-width="900" scrollable>
    <v-card>
      <v-card-title>{{ $t('estate.shares.title') }}</v-card-title>
      <v-card-text>
        <v-alert v-if="missing" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mb-4">
          {{ $t(missing.field === 'resident' ? 'estate.shares.missing_resident' : 'estate.shares.missing', { nums: missing.nums }) }}
        </v-alert>
        <p class="mb-4">{{ $t('estate.shares.help') }}</p>

        <v-table density="compact">
          <thead>
            <tr>
              <th class="text-left">{{ $t('estate.num') }}</th>
              <th class="text-left">{{ $t('estate.type') }}</th>
              <th class="text-left">{{ $t('estate.owner') }}</th>
              <th class="text-left">{{ $t('estate.area') }}</th>
              <th class="text-left">{{ $t('estate.fraction') }}</th>
              <th class="text-left">{{ $t('estate.resident') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in rows" :key="row._id">
              <td>{{ row.num }}</td>
              <td>{{ row.type ? $t('estate.type_' + row.type) : '' }}</td>
              <td>{{ row.owner }}</td>
              <td>
                <v-text-field v-model="row.area" type="number" min="0" step="any" density="compact" hide-details persistent-placeholder
                  :aria-label="$t('estate.area') + ' ' + row.num" :disabled="sending" :placeholder="$t('estate.shares.example', { value: areaExamples[row.type] || 50 })"></v-text-field>
              </td>
              <td>
                <v-text-field v-model="row.fraction" type="number" min="0" step="any" density="compact" hide-details persistent-placeholder
                  :aria-label="$t('estate.fraction') + ' ' + row.num" :disabled="sending" :error="isMissing(row, 'fraction')" :placeholder="suggestions[index] ? String(suggestions[index]) : ''"></v-text-field>
              </td>
              <td>
                <v-text-field v-model="row.resident" type="number" min="0" density="compact" hide-details persistent-placeholder
                  :aria-label="$t('estate.resident') + ' ' + row.num" :disabled="sending" :error="isMissing(row, 'resident')" :placeholder="$t('estate.shares.example', { value: 2 })"></v-text-field>
              </td>
            </tr>
          </tbody>
        </v-table>

        <div class="d-flex align-center flex-wrap mt-4">
          <v-text-field v-model="total" type="number" min="0" density="compact" hide-details max-width="220" :disabled="sending" :label="$t('estate.shares.total')"></v-text-field>
          <span class="mx-4" :class="{ 'text-error': sum > Number(total) }">{{ $t('estate.shares.sum', { sum, total: total || 0 }) }}</span>
          <v-spacer></v-spacer>
          <v-btn :disabled="sending || !hasSuggestions" color="primary" variant="text" @click="applySuggestions">{{ $t('estate.shares.apply') }}</v-btn>
        </div>
      </v-card-text>
      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" :disabled="sending" @click="show = false">{{ $t('form.close') }}</v-btn>
        <v-btn color="primary" variant="text" :disabled="sending" @click="save">{{ $t('form.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getDefaultTotal, getSum, suggestShares } from '@/utils/shares'

const fields = ['area', 'fraction', 'resident']

export default {
  name: 'EstateSharesDialog',
  props: ['condoid'],
  emits: ['saved'],
  data: () => ({
    show: false,
    sending: false,
    missing: undefined,
    rows: [],
    total: 1000,
    areaExamples: { appartment: 60, cellar: 6, parking_space: 12, attic: 20, garden: 100 }
  }),
  computed: {
    sum () {
      return Math.round(getSum(this.rows) * 100) / 100
    },
    suggestions () {
      return suggestShares(this.rows, this.total)
    },
    hasSuggestions () {
      return Object.keys(this.suggestions).length > 0
    }
  },
  methods: {
    /**
     * Open the dialog, with the details of the server error when it is the reason to open it.
     */
    open (error = undefined) {
      this.missing = error && { field: error.field, nums: error.estates.map(estate => estate.num).join(', ') }
      CondominiumService.getEstates(this.condoid).then(
        (estates) => {
          this.rows = estates.map(estate => {
            const contact = estate.refs?.owner?.contact
            const row = { _id: estate._id, num: estate.num, type: estate.type, owner: contact ? contact.firstname + ' ' + contact.lastname : '' }
            // Zero means not filled yet: leave the field empty to show its placeholder
            fields.forEach(field => { row[field] = Number(estate[field]) || null })
            return row
          }).sort((a, b) => a.num - b.num)
          this.total = getDefaultTotal(this.rows)
          this.show = true
        },
        UIService.showRestError
      )
    },
    isMissing (row, field) {
      return this.missing?.field === field && !(Number(row[field]) > 0)
    },
    applySuggestions () {
      Object.entries(this.suggestions).forEach(([index, value]) => { this.rows[index].fraction = value })
    },
    save () {
      this.sending = true
      const shares = this.rows.map(row => ({
        _id: row._id,
        ...Object.fromEntries(fields.map(field => [field, Number(row[field]) || 0]))
      }))
      CondominiumService.updateEstateShares(this.condoid, shares).then(
        () => {
          this.sending = false
          this.show = false
          this.$emit('saved')
        },
        error => {
          this.sending = false
          UIService.showRestError(error, this.$t('error.form.update'))
        }
      )
    }
  }
}
</script>
