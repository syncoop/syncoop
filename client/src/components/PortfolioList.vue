<template>
  <div v-if="items.length">
    <div class="d-flex flex-wrap align-center mb-2">
      <ListFilter v-model="result" :items="items" :texts="texts" :selects="selects" :scope="scope" :remember="!focus" :min="1" />
      <v-spacer />
      <v-btn-toggle :model-value="mode" mandatory density="compact" variant="outlined" color="primary" @update:model-value="choose">
        <v-btn v-for="view in ['cards', 'table']" :key="view" :value="view" :title="$t('home.' + view)" :aria-label="$t('home.' + view)" :icon="view === 'cards' ? 'mdi-view-grid-outline' : 'mdi-table'" />
      </v-btn-toggle>
    </div>
    <p v-if="!rows.length" class="pa-3">{{ $t('form.nodata') }}</p>
    <div v-else-if="mode === 'cards'" class="card-grid">
      <template v-for="item in rows" :key="item._id">
        <slot name="card" :item="item">
          <v-card class="pa-4">
            <div v-for="col in columns" :key="col" class="mb-2 text-break">
              <div v-if="col !== 'form.actions'" class="text-medium-emphasis text-body-small">{{ $t(col) }}</div>
              <slot :name="col.split('.').pop()" :item="item" />
            </div>
          </v-card>
        </slot>
      </template>
    </div>
    <v-table v-else density="compact">
      <thead><tr><th v-for="col in columns" :key="col">{{ $t(col) }}</th><th v-if="$slots.card">{{ $t('form.actions') }}</th></tr></thead>
      <tbody>
        <template v-for="item in rows" :key="item._id">
          <tr>
            <td v-for="col in columns" :key="col"><slot :name="col.split('.').pop()" :item="item" /></td>
            <td v-if="$slots.card">
              <v-btn size="small" variant="text" :aria-expanded="expanded === item._id" @click="expanded = expanded === item._id ? null : item._id">
                {{ $t(expanded === item._id ? 'form.close' : 'form.view') }}
              </v-btn>
            </td>
          </tr>
          <tr v-if="$slots.card && expanded === item._id"><td :colspan="columns.length + 1"><slot name="card" :item="item" /></td></tr>
        </template>
      </tbody>
    </v-table>
    <v-pagination v-if="pages > 1" v-model="page" :length="pages" :total-visible="6" density="compact" class="my-3" />
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { CARD_LIMIT } from '@/utils/portfolio'
import ListFilter from './ListFilter.vue'

const props = defineProps({
  items: { type: Array, required: true }, columns: Array, texts: Function, selects: Array,
  scope: String, preference: String, focus: String
})
const key = 'portfolio-view-' + props.preference
const saved = ref(localStorage.getItem(key))
const mode = computed(() => saved.value || (props.items.length > CARD_LIMIT ? 'table' : 'cards'))
const size = computed(() => mode.value === 'cards' ? CARD_LIMIT : 25)
const result = ref([])
const page = ref(1)
const expanded = ref(props.focus)
const pages = computed(() => Math.ceil(result.value.length / size.value))
const rows = computed(() => result.value.slice((page.value - 1) * size.value, page.value * size.value))
watch([result, () => props.focus], () => {
  const index = props.focus ? result.value.findIndex(item => item._id === props.focus) : -1
  page.value = index < 0 ? 1 : Math.floor(index / size.value) + 1
  expanded.value = props.focus
})
function choose (value) {
  const first = (page.value - 1) * size.value
  saved.value = value
  localStorage.setItem(key, value)
  page.value = Math.floor(first / size.value) + 1
}
</script>
