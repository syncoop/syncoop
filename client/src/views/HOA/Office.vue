<template>
  <v-card class="mb-6 pa-4" variant="outlined" :loading="busy">
    <div class="d-flex align-center mb-3">
      <h4 class="text-title-large">{{ label(section || 'office') }}</h4>
      <v-spacer />
      <OfficeSearch v-if="data?.full" :hoa="hoa" />
      <v-btn icon="mdi-refresh" :aria-label="label('refresh')" variant="text" @click="refresh" />
    </div>
    <v-alert v-if="error" type="warning">{{ label('error') }}</v-alert>
    <template v-if="data">
      <Agency v-if="section === 'workspace'" :office="data" :hoa="hoa" @refresh="refresh" />
      <template v-else>
      <v-row v-if="section !== 'portfolio'" density="compact">
        <v-col cols="12" sm="6"><v-autocomplete v-model="condo" :items="condos" item-title="name" item-value="id" :label="label('condo')" clearable density="compact" hide-details /></v-col>
        <v-col cols="12" sm="6"><v-select v-model="person" :items="data.members" item-title="name" item-value="id" :label="label('person')" clearable density="compact" hide-details /></v-col>
      </v-row>
      <template v-if="section === 'overview'">
      <Indicators v-if="data.full" :ids="condos.filter(c => inScope(c.id)).map(c => c.id)" />
      <v-row density="compact" class="my-3">
        <v-col v-for="tile in tiles" :key="tile.key" cols="6" md="3">
          <v-card variant="tonal" height="100%" class="pa-3" :color="tab === tile.key ? 'primary' : undefined" @click="tab = tile.key">
            <div class="text-body-small">{{ label(tile.key) }}</div>
            <strong class="text-title-large">{{ tile.value ?? tile.rows.length }}</strong>
          </v-card>
        </v-col>
      </v-row>
      </template>
      <div v-if="tab === 'portfolio'" class="mt-4">
        <v-alert variant="tonal" class="mb-3">{{ tr('Le rôle habituel reste défini dans les paramètres. Les profils spécialisés ouvrent uniquement les rubriques indiquées du cabinet. Les droits personnels de copropriétaire sont conservés.', 'Regular roles are defined in settings. Specialists only access the indicated office sections. Personal ownership rights remain unchanged.') }}</v-alert>
        <v-select :items="data.members.filter(m => !m.owner)" item-value="id" item-title="name" :label="label('person')" :model-value="profile?.user" @update:model-value="selectProfile" />
        <template v-if="profile">
          <v-select v-model="profile.job" :items="options(['standard', 'assistant', 'technical', 'litigation'], label)" :label="label('job')" />
          <v-checkbox v-model="profile.all" :label="label('all')" />
          <template v-if="!profile.all">
            <v-autocomplete v-model="profile.entities" multiple chips :items="data.entities" item-title="name" item-value="id" :label="label('portfolio')" />
            <v-autocomplete v-model="profile.cover" multiple chips :items="data.entities" item-title="name" item-value="id" :label="label('cover')" />
            <v-row v-if="profile.cover.length"><v-col v-for="key in ['from', 'until']" :key="key"><v-text-field v-model="profile[key]" type="date" :label="label(key)" /></v-col></v-row>
          </template>
          <v-btn color="primary" :disabled="busy" @click="saveProfile">{{ label('save') }}</v-btn>
        </template>
      </div>
      <OfficeFees v-else-if="tab === 'fees'" :data="data" :rows="fees" :billed="billed" :hoa="hoa" @refresh="refresh" />
      <template v-else-if="tab">
        <div class="my-3 d-flex align-center flex-wrap ga-2">
          <strong v-if="section === 'overview'">{{ label(tab) }}</strong>
          <v-spacer />
          <v-btn v-if="data.write && data.types.includes(tab)" color="primary" prepend-icon="mdi-plus" :disabled="!condos.length" @click="edit()">{{ label('add') }}</v-btn>
        </div>
        <v-list v-if="rows.length" lines="two" max-height="420">
          <v-list-item v-for="row in rows" :key="(row._id || row.id) + tab" :title="row.title || row.label || row.name || 'Lot ' + row.num"
            :subtitle="subtitle(row)" :to="link(row)" @click="row.kind && edit(row)">
            <template #append>
              <v-chip v-if="row.kind === 'mandate'">{{ visits(row) }} / {{ row.visits }} {{ label('visit') }}</v-chip>
              <v-chip v-if="row.stage">{{ label(row.stage) }}</v-chip>
              <v-icon v-if="row.done">mdi-check</v-icon>
            </template>
          </v-list-item>
        </v-list>
        <p v-else class="text-medium-emphasis">{{ label('empty') }}</p>
      </template>
      </template>
      <OfficeRecord v-if="selected" :initial="selected" :data="data" :hoa="hoa" @close="selected = null; refresh()" @saved="selected = null; refresh()" />
    </template>

  </v-card>
</template>

<script setup>
import { useRoute } from 'vue-router'
import { ref, computed, inject, onMounted, watch } from 'vue'
import api from '@/services/HOAService'
import { clean, officeSections, options, today, useOfficeText } from './officeText'
import Indicators from '@/components/Indicators.vue'
import OfficeSearch from './OfficeSearch.vue'
import OfficeRecord from './OfficeRecord.vue'
import OfficeFees from './OfficeFees.vue'
import Agency from './Agency.vue'

const props = defineProps({ hoa: { type: String, required: true } })
const { label, tr, when, euro } = useOfficeText()
const data = ref(null)
const busy = ref(false)
const error = ref(false)
const tab = ref('')
const condo = ref()
const person = ref()
const selected = ref()
const profile = ref()
const condos = computed(() => data.value.entities.filter(c => c.type !== 'sci'))
const inScope = id => (!condo.value || id === condo.value) && (!person.value || data.value.items.some(i => i.condo === id && i.person === person.value))
const items = computed(() => data.value.items.filter(r => (!condo.value || condo.value === r.condo) && (!person.value || r.person === person.value)))
const filterFees = list => list.filter(r => items.value.some(i => i._id === r.key.split(':')[0]))
const fees = computed(() => filterFees(data.value.fees))
const billed = computed(() => filterFees(data.value.invoices))
const updateOffice = inject('updateOffice')
const route = useRoute()
const section = computed(() => {
  if (!data.value) return
  const sections = officeSections(data.value)
  return sections.includes(route.query.section) ? route.query.section : sections[0]
})
watch(section, key => {
  selected.value = null
  tab.value = key === 'overview' ? '' : key
})
const end = m => m.termination || m.end
const visits = m => data.value.items.filter(v => v.kind === 'visit' && v.condo === m.condo && v.done && v.date >= m.date && v.date <= end(m)).length
const tiles = computed(() => {
  const d = data.value
  const limit = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
  const due = fees.value.filter(r => r.approved && r.from <= today())
  const arrears = d.arrears.filter(r => inScope(r.condo))
  const tiles = d.full ? [
    { key: 'arrears', rows: arrears, value: euro(arrears.reduce((sum, r) => sum + r.late, 0)) },
    { key: 'processing', rows: d.processing.filter(r => inScope(r.condo)) },
    { key: 'buildings', rows: condos.value.filter(c => inScope(c.id)) },
    { key: 'lots', rows: d.lots.filter(r => inScope(r.condo)) },
    { key: 'renew', rows: items.value.filter(r => r.kind === 'mandate' && end(r) >= today() && end(r) <= limit) },
    { key: 'meetings', rows: d.assemblies.filter(r => inScope(r.condo) && r.state === 'draft') },
    { key: 'incidents', rows: d.matters.filter(r => inScope(r.condo) && r.type !== 'claim') },
    { key: 'claims', rows: d.matters.filter(r => inScope(r.condo) && r.type === 'claim') },
    { key: 'fees', value: euro(due.reduce((n, r) => n + r.amount, 0)), rows: due }
  ] : []
  tiles.push({ key: 'late', rows: items.value.filter(r => r.stage !== 'closed' && (r.follow < today() || (r.kind === 'visit' && !r.done && r.date < today()) || r.payments?.some(p => !p.paid && p.date < today()))) })
  return tiles
})
const rows = computed(() => tiles.value.find(tile => tile.key === tab.value)?.rows || items.value.filter(r => r.kind === tab.value))
function subtitle (r) {
  return [r.late && euro(r.late), condos.value.find(c => c.id === r.condo)?.name, when(r.date), when(end(r)), data.value.members.find(m => m.id === r.person)?.name, r.follow && label('follow') + ' ' + when(r.follow)].filter(Boolean).join(' · ')
}
function link (r) {
  if (r.kind) return undefined
  const path = { arrears: 'late', processing: 'einvoices', buildings: 'dashboard', lots: 'estate/', meetings: 'meeting/', incidents: 'matter/', claims: 'matter/' }[tab.value]
  return '/condominium/' + (r.condo || r.id) + '/' + path + (path.endsWith('/') ? r._id : '')
}
function edit (r) {
  selected.value = r || { kind: tab.value, condo: condo.value || condos.value[0].id, person: person.value, date: today() }
}
async function refresh () {
  busy.value = true
  error.value = false
  try {
    data.value = await api.office(props.hoa)
    updateOffice(data.value)
  } catch {
    data.value = null
    error.value = true
  } finally { busy.value = false }
}
function selectProfile (user) {
  const p = data.value.profiles.find(row => row.user === user)
  profile.value = { user, all: p?.all ?? true, job: p?.job || 'standard', entities: p?.entities || [], cover: p?.cover || [], from: p?.from, until: p?.until }
}
async function saveProfile () {
  busy.value = true
  try {
    const p = profile.value
    await api.office(props.hoa, '/portfolio', clean(p.all ? { ...p, cover: [], entities: [], from: null, until: null } : p))
    profile.value = null
    await refresh()
  } catch { error.value = true } finally { busy.value = false }
}
watch([() => route.query.mandate, () => !!data.value], ([key]) => {
  const match = key && data.value?.items.find(row => row.kind === 'mandate' && row._id === key)
  if (match) edit(match)
})
onMounted(refresh)
</script>
