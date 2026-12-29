<template>
  <div>
    <v-alert v-if="missing" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mb-4">
      {{ $t(missing.field === 'resident' ? 'estate.shares.missing_resident' : 'estate.shares.missing', { nums: missing.nums }) }}
    </v-alert>
    <p class="mb-4">{{ $t('estate.shares.help') }}</p>

    <v-table density="compact">
      <thead>
        <tr>
          <th class="text-left">{{ $t('estate.num') }}</th>
          <th class="text-left">{{ $t('estate.type') }}</th>
          <th v-if="!creating" class="text-left">{{ $t('estate.owner') }}</th>
          <th class="text-left">{{ $t('estate.area') }}</th>
          <th class="text-left">{{ $t('estate.fraction') }}</th>
          <th class="text-left">{{ $t('estate.resident') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in rows.slice(offset, offset + pageSize)" :key="row._id || row.num">
          <td>{{ row.num }}</td>
          <td v-if="creating">
            <EstateTypeSelection v-model="row.type" automatic density="compact" hide-details min-width="155" :aria-label="$t('estate.type') + ' ' + row.num" />
          </td>
          <td v-else>{{ row.type ? $t('estate.type_' + row.type) : '' }}</td>
          <td v-if="!creating">{{ row.owner }}</td>
          <td>
            <v-text-field v-model="row.area" type="number" min="0" step="any" density="compact" hide-details persistent-placeholder
              :aria-label="$t('estate.area') + ' ' + row.num" :disabled="sending" :placeholder="$t('estate.shares.example', { value: areaExamples[row.type] || 50 })"></v-text-field>
          </td>
          <td>
            <v-text-field v-model="row.fraction" type="number" min="0" step="any" density="compact" hide-details persistent-placeholder
              :aria-label="$t('estate.fraction') + ' ' + row.num" :disabled="sending" :error="isMissing(row, 'fraction')" :placeholder="suggestions[offset + index] ? String(suggestions[offset + index]) : ''"></v-text-field>
          </td>
          <td>
            <v-text-field v-model="row.resident" type="number" min="0" density="compact" hide-details persistent-placeholder
              :aria-label="$t('estate.resident') + ' ' + row.num" :disabled="sending" :error="isMissing(row, 'resident')" :placeholder="$t('estate.shares.example', { value: 2 })"></v-text-field>
          </td>
        </tr>
      </tbody>
    </v-table>
    <v-pagination v-if="rows.length > pageSize" v-model="page" :length="Math.ceil(rows.length / pageSize)" density="compact" />

    <div class="d-flex align-center flex-wrap mt-4">
      <v-text-field v-model="total" type="number" min="0" step="any" :rules="[() => !official || Number(total) > 0 || $t('estate.shares.total')]" density="compact" hide-details max-width="220" :disabled="sending" :label="$t('estate.shares.total')"></v-text-field>
      <span class="mx-4" :class="{ 'text-error': sum > Number(total) }">{{ $t('estate.shares.sum', { sum, total: total || 0 }) }}</span>
      <v-spacer></v-spacer>
      <v-btn :disabled="sending || !hasSuggestions" color="primary" variant="text" @click="applySuggestions">{{ $t('estate.shares.apply') }}</v-btn>
    </div>
    <v-checkbox v-model="official" density="compact" hide-details :disabled="sending" :label="$t('estate.shares.official')" />
    <v-alert v-if="official && Math.abs(sum - Number(total)) > 1e-8" type="warning" variant="tonal" density="compact">
      {{ $t('error.codes.share_total') }}
    </v-alert>
  </div>
</template>

<script>
import EstateTypeSelection from './EstateTypeSelection.vue'
import { getDefaultTotal, getSum, suggestShares } from '@/utils/shares'

export default {
  name: 'EstateSharesEditor',
  components: { EstateTypeSelection },
  props: {
    rows: Array,
    reference: Number,
    missing: Object,
    sending: Boolean,
    creating: Boolean
  },
  data () {
    return {
      page: 1,
      pageSize: 25,
      total: this.reference || getDefaultTotal(this.rows),
      official: !!this.reference,
      areaExamples: { appartment: 60, cellar: 6, parking_space: 12, attic: 20, garden: 100 }
    }
  },
  computed: {
    shareTotal () {
      return this.official ? Number(this.total) : null
    },
    offset () {
      return (this.page - 1) * this.pageSize
    },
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
    isMissing (row, field) {
      return this.missing?.field === field && !(Number(row[field]) > 0)
    },
    applySuggestions () {
      Object.entries(this.suggestions).forEach(([index, value]) => { this.rows[index].fraction = value })
    }
  }
}
</script>
