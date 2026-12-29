<template>
  <v-btn v-if="compact" icon="mdi-domain" :title="label('search')" :aria-label="label('search')" @click="searchOpen = true" />
      <v-btn v-else prepend-icon="mdi-magnify" variant="tonal" @click="searchOpen = true">{{ label('search') }} · Ctrl K</v-btn>
    <v-dialog v-model="searchOpen" max-width="720">
      <v-card class="pa-4">
        <v-text-field v-model="query" autofocus clearable :label="label('searchHint')" :loading="searching" @keydown.enter="find(0)" />
        <v-alert v-if="error" type="warning">{{ label('error') }}</v-alert>
        <v-list max-height="420">
          <v-list-item v-for="(item, i) in results.rows" :key="i" :title="item.title" :subtitle="item.name" :to="item.to" @click="searchOpen = false" />
        </v-list>
        <p v-if="results.count === 0">{{ label('empty') }}</p>
        <v-pagination v-if="results.count > 25" :length="Math.ceil(results.count / 25)" :model-value="page + 1" @update:model-value="find($event - 1)" />
        <v-btn variant="text" @click="searchOpen = false">{{ label('close') }}</v-btn>
      </v-card>
    </v-dialog>
</template>
<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import api from '@/services/HOAService'
import { useOfficeText } from './officeText'

const props = defineProps({ hoa: String, compact: Boolean })
const { label } = useOfficeText()
const error = ref(false)
const searchOpen = ref(false)
const query = ref('')
const searching = ref(false)
const results = ref({})
const page = ref(0)
let timer
let sequence = 0
async function find (index) {
  clearTimeout(timer)
  const current = ++sequence
  if (!query.value?.trim() || query.value.trim().length < 2) return
  searching.value = true
  try {
    const response = await api.office(props.hoa, '/search', { query: query.value.trim(), page: index })
    if (current === sequence) {
      results.value = response
      page.value = index
    }
  } catch { error.value = true } finally { searching.value = false }
}
watch(query, () => {
  sequence++
  results.value = {}
  clearTimeout(timer)
  timer = setTimeout(() => find(0), 350)
})
function shortcut (event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchOpen.value = true
  }
}
onMounted(() => {
  window.addEventListener('keydown', shortcut)
})
onUnmounted(() => {
  clearTimeout(timer)
  window.removeEventListener('keydown', shortcut)
})
</script>
