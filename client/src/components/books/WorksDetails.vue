<template>
  <div v-if="rows.length" class="mb-6">
    <h3 class="text-title-medium">{{ $t('books.worksDetail') }}</h3>
    <p class="text-body-small mb-2">{{ $t(annual ? 'books.annualDates' : 'books.worksDates') }}</p>
    <v-table class="works-details" density="compact">
      <thead>
        <tr>
          <th>{{ $t('books.work') }}</th>
          <th>{{ $t('books.workDate') }}</th>
          <th>{{ $t('books.account') }}</th>
          <th>{{ $t('books.workKey') }}</th>
          <th class="text-right">{{ $t('books.workAmount') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in rows" :key="index">
          <td>{{ row.project }}</td>
          <td :class="{ 'text-no-wrap': row.date }">{{ row.date ? $date(row.date) : $t('books.noDate') }}</td>
          <td>
            <strong>{{ $t('books.work_' + row.field) }}</strong>
            <div v-if="row.label">{{ row.code }} {{ row.label }}</div>
          </td>
          <td>{{ row.division }}</td>
          <td class="text-right text-no-wrap"><MoneyValue :value="row.amount" nomark /></td>
        </tr>
      </tbody>
    </v-table>
  </div>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'

export default {
  name: 'WorksDetails',
  components: { MoneyValue },
  props: { lines: Array, keys: Array, annual: Boolean },
  computed: {
    rows () {
      const names = new Map(this.keys.map(key => [key._id, key.label]))
      return this.lines.flatMap(line => (line.details || [])
        .filter(row => !this.annual || ['voted', 'done', 'called'].includes(row.field))
        .map(row => ({
          ...row,
          project: line.label || this.$t('books.otherworks'),
          division: (names.get(row.group) || this.$t('books.group_' + row.type)) +
            (row.nums?.length ? ' (' + this.$t('books.estates', { list: row.nums.join(', ') }) + ')' : '')
        })))
    }
  }
}
</script>

<style scoped>
.works-details tr {
  break-inside: avoid;
}
.works-details td:not(.text-no-wrap) {
  overflow-wrap: anywhere;
}
@media print {
  h3, p {
    break-after: avoid;
  }
  .works-details :deep(.v-table__wrapper) {
    overflow: visible;
  }
  .works-details :is(th, td) {
    padding: 3px 6px;
    font-size: 0.78rem;
  }
}
</style>
