<template>
  <div class="w-100">
    <div class="d-flex flex-wrap align-center ga-3 mb-3">
      <h3 class="text-headline-large">{{ obText('title') }}</h3>
      <v-spacer />
      <v-btn v-if="data?.buildings.length" prepend-icon="mdi-office-building-cog" variant="tonal" @click="configure(data.buildings[0])">{{ obText('configure') }}</v-btn>
    </div>
    <p class="mb-4">{{ obText('help') }}</p>
    <v-progress-linear v-if="busy" indeterminate />
    <template v-if="data">
      <v-alert v-if="!data.configured" type="info" variant="tonal" class="mb-4">{{ obText('start') }}</v-alert>
      <div class="d-flex flex-wrap ga-2 mb-4">
        <v-btn v-for="group in groups" :key="group" size="small" :variant="filter === group ? 'flat' : 'outlined'" :color="filter === group ? 'primary' : undefined"
          @click="filter = group">{{ obText(group) }} · {{ data.rows.filter(row => matches(row, group)).length }}</v-btn>
      </div>
      <v-card>
        <v-expansion-panels v-model="selected" variant="accordion">
          <v-expansion-panel v-for="row in rows" :key="row.key" :value="row.key">
            <v-expansion-panel-title>
              <div class="d-flex align-center flex-wrap ga-2 w-100 me-3">
                <v-chip size="small" :color="colors[row.status]">{{ obText(row.status) }}</v-chip>
                <span>{{ row.label }}</span>
                <v-icon v-if="row.muted" :title="obText('muted')" size="small">mdi-bell-off-outline</v-icon>
                <v-spacer />
                <small v-if="row.due">{{ obText('due') }} · {{ $date(row.due) }}</small>
              </div>
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <p class="text-body-2">{{ obText('rules.' + row.kind) }}</p>
              <p class="text-caption text-medium-emphasis">{{ row.law }}</p>
              <p v-if="row.origin" class="mt-2"><v-icon size="small" class="me-1">mdi-sync</v-icon>{{ obText('origins.' + row.origin) }}</p>
              <p v-if="row.date">{{ obText('date') }} · {{ $date(row.date) }}</p>
              <p v-if="row.kind === 'fund' && data.fund">{{ obText('funds', data.fund) }}</p>
              <p v-if="row.muted" class="text-body-2">{{ obText('muted') }}</p>
              <div class="d-flex flex-wrap ga-2 my-3">
                <v-btn v-if="row.status === 'unknown' && row.building" size="small" variant="tonal" @click="configure(data.buildings.find(b => b.id === row.building))">{{ obText('configure') }}</v-btn>
                <v-btn v-if="write && !row.automatic" size="small" :variant="row.status === 'current' ? 'text' : 'flat'" color="primary" @click="edit(row, 'done')">{{ obText('done') }}</v-btn>
                <v-btn size="small" variant="tonal" :to="base + row.link">{{ obText('open') }}</v-btn>
                <v-btn v-if="row.document" size="small" variant="tonal" :to="base + 'document/' + row.document">{{ obText('document') }}</v-btn>
                <template v-if="write">
                  <v-btn size="small" variant="text" @click="save({ key: row.key, action: row.muted ? 'resume' : 'mute' })" :disabled="busy">{{ obText(row.muted ? 'resume' : 'mute') }}</v-btn>
                  <v-btn v-if="!row.automatic && row.status !== 'excluded'" size="small" variant="text" @click="edit(row, 'exclude')">{{ obText('exclude') }}</v-btn>
                  <v-btn v-if="['done', 'exclude'].includes(row.history.find(e => !['mute', 'resume'].includes(e.action))?.action)" size="small" variant="text" @click="edit(row, 'reset')">{{ obText('reset') }}</v-btn>
                </template>
              </div>
              <details v-if="row.history.length">
                <summary class="cursor-pointer">{{ obText('history') }} ({{ row.history.length }})</summary>
                <div v-for="entry in row.history" :key="entry._id" class="text-body-2 mt-2">
                  {{ $datetime(entry.created) }} · {{ obText(entry.action) }}
                  <span v-if="entry.date"> · {{ $date(entry.date) }}</span>
                  <span v-if="entry.grade"> · {{ entry.grade }}</span>
                  <span v-if="entry.source"> · {{ row.sources?.find(s => s.id === entry.source)?.label || obText('removed') }}</span>
                  <span v-if="entry.note"> · {{ entry.note }}</span>
                  <router-link v-if="entry.document" :to="base + 'document/' + entry.document">{{ obText('document') }}</router-link>
                </div>
              </details>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
        <p v-if="!rows.length" class="pa-4">{{ obText('empty') }}</p>
      </v-card>
      <v-dialog v-model="dialog" max-width="680">
        <v-card v-if="form">
          <v-card-title class="text-wrap">{{ obText(form.action) }}</v-card-title>
          <v-card-text>
            <template v-if="form.action === 'configure'">
              <v-select :model-value="form.building" :items="data.buildings" item-title="label" item-value="id" :label="obText('building')" @update:model-value="configure(data.buildings.find(b => b.id === $event))" />
              <v-row dense>
                <v-col cols="12" sm="6"><v-text-field v-model="form.name" :readonly="!write" :label="obText('name')" /></v-col>
                <v-col cols="12" sm="6"><v-text-field v-model.number="form.lifts" type="number" min="0" max="100" :readonly="!write" :label="obText('lifts')" /></v-col>
                <v-col v-for="field in ['built', 'reception', 'filed', 'issued']" :key="field" cols="12" sm="6">
                  <v-text-field v-model="form[field]" type="date" :readonly="!write" :label="obText(field)" />
                </v-col>
                <v-col v-for="field in ['residential', 'heating', 'water', 'boiler']" :key="field" cols="12" sm="6">
                  <v-select v-model="form[field]" :readonly="!write" :items="choices" clearable :label="obText(field)" />
                </v-col>
              </v-row>
              <p class="text-caption">{{ obText('unknownHelp') }}</p>
            </template>
            <template v-else>
              <p class="mb-4">{{ editing.label }}</p>
              <template v-if="form.action === 'done'">
                <v-autocomplete v-if="editing.sources" v-model="form.source" :items="editing.sources" item-title="label" item-value="id" clearable
                  :label="obText(contract ? 'contract' : 'log')" />
                <v-text-field v-if="!form.source && !contract" v-model="form.date" type="date" :label="obText('date')" />
                <v-select v-if="editing.kind === 'dpe'" v-model="form.grade" clearable :items="'ABCDEFG'.split('')" :label="obText('grade')" />
              </template>
              <v-autocomplete v-if="form.action !== 'reset'" v-model="form.document" :items="data.documents" item-title="label" item-value="id" clearable :label="obText('document')" />
              <v-textarea v-model="form.note" rows="2" :label="obText(form.action === 'exclude' ? 'reason' : 'note')" />
            </template>
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn @click="dialog = false">{{ obText('cancel') }}</v-btn>
            <v-btn v-if="write" color="primary" :loading="busy" :disabled="invalid" @click="save(form)">{{ obText('save') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useCondoStore } from '@/store/condo'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

const { t: translate } = useI18n()
const obText = (key, values) => translate('ob.' + key, values || {})
const route = useRoute()
const store = useCondoStore()
const write = computed(() => store.hasWritePermission)
const base = computed(() => '/condominium/' + route.params.condoid + '/')
const data = ref(null)
const busy = ref(false)
const dialog = ref(false)
const form = ref(null)
const editing = ref(null)
const contract = computed(() => ['insurance', 'maintenance'].includes(editing.value?.kind))
const invalid = computed(() => form.value.action === 'exclude' ? !form.value.note?.trim()
  : form.value.action === 'done' && !form.value.source && (contract.value || !form.value.date))
const choices = computed(() => ['yes', 'no'].map(value => ({ value, title: obText(value) })))
const selected = ref()
const filter = ref('all')
const groups = ['all', 'pending', 'unknown', 'current', 'excluded', 'mutedGroup']
const colors = { late: 'error', soon: 'warning', check: 'warning', unknown: 'info', current: 'success', excluded: 'grey' }
const matches = (row, group) => {
  if (group === 'pending') return !row.muted && ['late', 'soon', 'check'].includes(row.status)
  if (group === 'mutedGroup') return row.muted
  return group === 'all' || group === row.status
}
const rank = row => row.key === route.query.key ? -1 : row.muted ? 9 : Object.keys(colors).indexOf(row.status)
const rows = computed(() => data.value.rows.filter(row => matches(row, filter.value)).sort((a, b) => rank(a) - rank(b)))
function configure (building) {
  form.value = { ...building.values, action: 'configure' }
  dialog.value = true
}
function edit (row, action) {
  editing.value = row
  form.value = { key: row.key, action }
  dialog.value = true
}
async function load () {
  const condo = route.params.condoid
  const result = await ConnectorService.call(condo, 'get', '/obligations')
  if (condo === route.params.condoid) data.value = result
}
async function save (payload) {
  busy.value = true
  try {
    const body = Object.fromEntries(Object.entries(payload).filter(([, value]) => value != null && value !== ''))
    if (body.source) delete body.date
    await ConnectorService.call(route.params.condoid, 'post', '/obligations', body)
    dialog.value = false
    await load()
  } catch (error) {
    UIService.showRestError(error)
  } finally {
    busy.value = false
  }
}
watch(() => route.params.condoid, async () => {
  data.value = null
  dialog.value = false
  selected.value = route.query.key
  busy.value = true
  try { await load() } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}, { immediate: true })
</script>
