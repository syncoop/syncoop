<template>
  <v-table density="compact" class="mb-6 statement">
    <thead>
      <tr>
        <th>{{ title }}</th>
        <th v-for="column in columns" :key="column.key" class="text-right">{{ column.label }}</th>
      </tr>
    </thead>
    <tbody>
      <template v-for="(section, index) in sections" :key="index">
        <tr v-if="section.title"><th :colspan="columns.length + 1" class="font-weight-bold">{{ section.title }}</th></tr>
        <tr v-for="(line, position) in section.lines" :key="position">
          <td>{{ line.label }}</td>
          <td v-for="column in columns" :key="column.key" class="text-right text-no-wrap">
            <template v-if="column.text">{{ line[column.key] }}</template>
            <MoneyValue v-else :value="line[column.key]" nomark :nozero="!zeros" />
          </td>
        </tr>
        <tr v-if="section.total" class="font-weight-bold">
          <td>{{ section.total.label }}</td>
          <td v-for="column in columns" :key="column.key" class="text-right text-no-wrap">
            <MoneyValue v-if="!column.text && section.total[column.key] !== undefined" :value="section.total[column.key]" nomark />
          </td>
        </tr>
      </template>
    </tbody>
  </v-table>
</template>

<script>
import MoneyValue from '@/components/MoneyValue.vue'

/** Table of amounts: `sections` are [{ title, lines: [{ label, ...amounts }], total: { label, ...amounts } }]. */
export default {
  name: 'StatementTable',
  components: {
    MoneyValue
  },
  props: {
    title: String,
    columns: Array,
    sections: Array,
    zeros: Boolean // Written, instead of an empty cell
  }
}
</script>

<style scoped>
.statement tr {
  break-inside: avoid;
}

.statement td:first-child {
  overflow-wrap: anywhere;
}

/* The widest tables have to fit on a printed page */
.pdf .statement :is(th, td) {
  padding: 0 6px;
  font-size: 0.78rem;
}
</style>
