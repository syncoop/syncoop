<template>
  <section class="w-100">
    <h3 class="text-headline-large mb-4">{{ t('auditLog.title') }}</h3>
    <v-alert v-if="denied" class="mb-4" type="info">{{ t('auditLog.denied') }}</v-alert>
    <form class="d-flex flex-wrap ga-2 mb-3" @submit.prevent="load()">
      <v-text-field v-if="!hoa" v-model="filters.hoa" :label="t('auditLog.organisation')" density="compact" hide-details clearable min-width="180" />
      <v-text-field v-model="filters.actor" :label="t('auditLog.actor')" density="compact" hide-details clearable min-width="180" />
      <v-text-field v-model="filters.day" type="date" :label="t('auditLog.date') + ' (UTC)'" density="compact" hide-details clearable min-width="160" />
      <v-select v-model="filters.action" :items="actions" :label="t('auditLog.action')" density="compact" hide-details clearable min-width="175" />
      <v-btn type="submit" :loading="loading">{{ t('auditLog.refresh') }}</v-btn>
    </form>
    <v-data-table :headers="headers" :items="rows" :loading="loading" density="compact">
      <template v-slot:item.created="{ item }">{{ new Date(item.created).toLocaleString() }}</template>
      <template v-slot:item.action="{ item }">
        <strong>{{ item.action }}</strong>
        <v-chip v-if="item.support" size="small" class="ms-2">Support</v-chip>
        <div>{{ item.method }} {{ item.route }}</div>
        <div class="text-break">{{ item.reason }}</div>
      </template>
      <template v-slot:item.resources="{ item }">
        <div v-for="(value, key) in item.resources" :key="key">{{ key }} · {{ value }}</div>
      </template>
    </v-data-table>
    <div class="d-flex flex-wrap ga-2 mt-2">
      <v-btn v-if="more" :loading="loading" @click="load(true)">{{ t('auditLog.older') }}</v-btn>
      <v-btn variant="text" :disabled="!rows.length" @click="exportRows">{{ t('auditLog.export') }} ({{ rows.length }})</v-btn>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'
import { download } from '@/utils/download'

const props = defineProps({ hoa: String })
const { t } = useI18n()
const filters = reactive({})
const actions = ['http', 'support.open', 'support.read', 'support.denied', 'support.close']
const rows = ref([])
const loading = ref(false)
const denied = ref(false)
const more = ref(false)
const headers = computed(() => Object.entries({
  created: 'date', actor: 'actor', ...(props.hoa ? {} : { hoa: 'organisation' }), action: 'action', resources: 'target', status: 'result'
}).map(([key, label]) => ({ key, title: t('auditLog.' + label) })))

let query
let generation = 0
async function load (append = false) {
  const current = ++generation
  if (!append) {
    query = { ...filters }
    rows.value = []
    more.value = false
  }
  loading.value = true
  denied.value = false
  try {
    const data = await HOAService.audit(props.hoa, { ...query, before: rows.value.at(-1)?._id })
    if (generation !== current) return
    rows.value.push(...data)
    more.value = data.length === 100
  } catch (error) {
    if (error.message === 'Unauthorized request') denied.value = true
    else UIService.showRestError(error)
  } finally {
    if (generation === current) loading.value = false
  }
}
watch(() => props.hoa, () => load(), { immediate: true })

function exportRows () {
  const keys = ['created', 'actor', 'hoa', 'condo', 'action', 'method', 'route', 'resources', 'status', 'support', 'reason', 'expires', 'request']
  function cell (value) {
    const text = typeof value === 'object' && value ? JSON.stringify(value) : String(value ?? '')
    const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const lines = rows.value.map(row => keys.map(key => cell(row[key])).join(';'))
  download('audit.csv', '\uFEFF' + [keys.join(';'), ...lines].join('\r\n'), 'text/csv;charset=utf-8')
}
</script>
