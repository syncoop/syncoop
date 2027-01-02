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
      <v-alert v-if="data.readOnly" type="info" class="mb-3">{{ tr('Cabinet en lecture seule. La gestion professionnelle nécessite une offre Pro active.', 'The office is read-only. Professional management requires an active Pro subscription.') }}</v-alert>
      <OfficePlan v-if="data.plan && ['overview', 'workspace', 'portfolio', 'team'].includes(section)" :plan="data.plan" :entities="data.entities" :hoa="hoa" />
      <Agency v-if="['workspace', 'commercial', 'management'].includes(section)" :key="section" :section="section" :office="data" :hoa="hoa" @refresh="refresh" />
      <AgencyInbox v-else-if="section === 'inbox'" :key="hoa" :office="data" :hoa="hoa" />
      <AgencySite v-else-if="section === 'site'" :key="hoa" :office="data" :hoa="hoa" />
      <template v-else>
      <v-row v-if="tab !== 'portfolio'" density="compact">
        <v-col cols="12" sm="6"><v-autocomplete v-model="condo" :items="condos" item-title="name" item-value="id" :label="label('condo')" clearable density="compact" hide-details /></v-col>
        <v-col cols="12" sm="6"><v-select v-model="person" :items="data.members" item-title="name" item-value="id" :label="label('person')" clearable density="compact" hide-details /></v-col>
      </v-row>
      <template v-if="section === 'overview'">
      <v-btn v-if="data.tasks" class="my-3" variant="tonal" :to="{ query: { section: 'workspace', tasks: 'open', condo, person } }">
        {{ tr('Tâches ouvertes', 'Open tasks') }} · {{ tasks.length }}
      </v-btn>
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
        <template v-if="section === 'team'">
          <div class="d-flex flex-wrap ga-2 mb-4">
            <v-btn v-if="data.write" color="primary" prepend-icon="mdi-account-plus" @click="invite">{{ tr('Inviter un collaborateur', 'Invite a team member') }}</v-btn>
            <v-btn variant="tonal" :to="'/hoa/' + hoa + '/settings'">{{ tr('Gérer les collaborateurs', 'Manage team members') }}</v-btn>
          </div>
          <v-alert v-if="invitation" type="info" variant="tonal" closable class="mb-3" @click:close="invitation = null">
            {{ tr('Code à transmettre au collaborateur, valable 7 jours. Aucun e-mail automatique.', 'Share this code with the team member within 7 days. No automatic email.') }}
            <v-text-field readonly hide-details :model-value="invitation.token" @focus="$event.target.select()" />
            <v-btn variant="text" :href="mailLink">{{ tr('Préparer l’e-mail', 'Draft email') }}</v-btn>
          </v-alert>
          <div v-for="item in pending" :key="item._id" class="mb-2 text-break">
            {{ item.email }} · {{ label(item.profile.job) }} · {{ tr('Invitation valable jusqu’au', 'Invitation expires') }} {{ when(item.expires) }}
            <v-btn v-if="data.write" variant="text" size="small" :disabled="busy" @click="revoke(item)">{{ tr('Révoquer', 'Revoke') }}</v-btn>
          </div>
          <h5 class="text-title-medium mb-3">{{ tr('Portefeuilles et habilitations', 'Portfolios and authorisations') }}</h5>
        </template>
        <v-alert variant="tonal" class="mb-3">{{ tr('Le rôle habituel reste défini dans les paramètres. Les profils spécialisés ouvrent uniquement les rubriques indiquées du cabinet. Les droits personnels de copropriétaire sont conservés.', 'Regular roles are defined in settings. Specialists only access the indicated office sections. Personal ownership rights remain unchanged.') }}</v-alert>
        <v-text-field v-if="inviting" v-model.trim="email" type="email" required :label="tr('E-mail du collaborateur', 'Team member email')" />
        <v-select v-else :items="data.members.filter(m => !m.owner)" item-value="id" item-title="name" :label="label('person')" :model-value="profile?.user" @update:model-value="selectProfile" />
        <template v-if="profile">
          <v-select v-model="profile.job" :items="options(jobs, label)" :label="label('job')" />
          <template v-if="profile.job === 'agent'">
            <v-text-field v-model.trim="profile.authority" :label="tr('Titulaire et référence de l’habilitation', 'Principal and authorisation reference')" maxlength="120" />
            <v-text-field v-model="profile.start" type="date" :label="tr('Début de l’habilitation', 'Authorised from')" />
            <v-text-field v-model="profile.expiry" type="date" :label="tr('Fin de l’habilitation', 'Authorised until')" />
          </template>
          <v-checkbox v-if="!commercialJobs.includes(profile.job)" v-model="profile.all" :label="label('all')" />
          <template v-if="!profile.all || commercialJobs.includes(profile.job)">
            <v-autocomplete v-model="profile.entities" multiple chips :items="data.entities" item-title="name" item-value="id" :label="label('portfolio')" />
            <v-autocomplete v-if="!inviting" v-model="profile.cover" multiple chips :items="data.entities" item-title="name" item-value="id" :label="label('cover')" />
            <v-row v-if="profile.cover.length"><v-col v-for="key in ['from', 'until']" :key="key"><v-text-field v-model="profile[key]" type="date" :label="label(key)" /></v-col></v-row>
          </template>
          <p v-if="commercialJobs.includes(profile.job)" class="mb-3">{{ tr('Attribuez ensuite chaque fiche depuis Suivi commercial → Attribuer. Un portefeuille vide ne donne accès à aucun dossier.', 'Then assign each record from the commercial file. An empty portfolio gives no access.') }}</p>
          <v-btn color="primary" :disabled="busy || !data.write || (inviting && !email)" @click="saveProfile">{{ inviting ? tr('Créer l’invitation', 'Create invitation') : label('save') }}</v-btn>
          <v-btn variant="text" @click="profile = null">{{ tr('Annuler', 'Cancel') }}</v-btn>
        </template>
      </div>
      <OfficeFees v-else-if="tab === 'fees'" :data="data" :rows="fees" :billed="billed" :hoa="hoa" @refresh="refresh" />
      <template v-else-if="tab">
        <div class="my-3 d-flex align-center flex-wrap ga-2">
          <strong v-if="section === 'overview'">{{ label(tab) }}</strong>
          <MandateImport v-if="tab === 'mandate' && data.write && !data.example" :hoa="hoa" :condos="condos" @saved="refresh" />
          <v-btn v-if="['lots', 'buildings', 'mandate', 'renew'].includes(tab) && rows.length" variant="text" prepend-icon="mdi-download" @click="exportRows">CSV ({{ chosen.length || rows.length }})</v-btn>
          <v-spacer />
          <v-btn v-if="data.write && data.types.includes(tab)" color="primary" prepend-icon="mdi-plus" :disabled="!condos.length" @click="edit()">{{ label('add') }}</v-btn>
        </div>
        <div v-if="selectable && rows.length" class="d-flex flex-wrap align-center ga-2">
          <v-checkbox-btn :model-value="chosen.length === rows.length" :indeterminate="chosen.length > 0 && chosen.length < rows.length" :label="tr('Tout sélectionner', 'Select all')" @update:model-value="chosen = $event ? rows.map(keyOf) : []" />
          <template v-if="chosen.length && data.write && !data.example">
            <template v-if="!canAssign">
              <v-text-field v-model="visitTitle" :label="label('title')" density="compact" min-width="180" hide-details />
              <v-text-field v-model="visitDate" type="date" :label="label('date')" density="compact" min-width="150" hide-details />
            </template>
            <v-autocomplete v-model="assignee" :items="data.members" item-title="name" item-value="id" :label="tr('Attribuer à', 'Assign to')" density="compact" hide-details min-width="180" />
            <v-btn v-if="canAssign" :disabled="busy || !assignee || chosen.length > 500" @click="submitBatch">{{ tr('Attribuer', 'Assign') }} ({{ chosen.length }})</v-btn>
            <v-btn v-else :disabled="busy || !visitTitle.trim() || !visitDate || visitCount > 500 || chosen.length > 5000" @click="submitBatch">{{ tr('Planifier les visites', 'Schedule visits') }} ({{ visitCount }})</v-btn>
          </template>
        </div>
        <v-list v-if="rows.length" lines="two" max-height="420">
          <v-list-item v-for="row in visibleRows" :key="keyOf(row) + tab" :title="row.title || row.label || row.name || 'Lot ' + row.num"
            :subtitle="subtitle(row)" :to="link(row)" @click="row.kind && edit(row)">
            <template v-if="selectable" #prepend>
              <v-checkbox-btn :model-value="chosen.includes(keyOf(row))" :aria-label="tr('Sélectionner', 'Select')" @click.stop.prevent="toggle(row)" />
            </template>
            <template #append>
              <v-chip v-if="row.kind === 'mandate' && end(row) >= today() && end(row) <= deadline" color="warning">{{ when(end(row)) }}</v-chip>
              <v-chip v-if="row.kind === 'mandate'">{{ visits(row) }} / {{ row.visits }} {{ label('visit') }}</v-chip>
              <v-chip v-if="row.stage">{{ label(row.stage) }}</v-chip>
              <v-icon v-if="row.done">mdi-check</v-icon>
            </template>
          </v-list-item>
        </v-list>
        <p v-else class="text-medium-emphasis">{{ label('empty') }}</p>
        <v-pagination v-if="rows.length > pageSize" v-model="page" :length="Math.ceil(rows.length / pageSize)" :total-visible="5" />
      </template>
      </template>
      <OfficeRecord v-if="selected" :initial="selected" :data="data" :hoa="hoa" @close="selected = null; refresh()" @saved="selected = null; refresh()" />
    </template>

  </v-card>
</template>

<script setup>
import { useRoute } from 'vue-router'
import { ref, computed, inject, onMounted, watch, defineAsyncComponent } from 'vue'
import api from '@/services/HOAService'
import { clean, csv, officeSections, options, today, useOfficeText } from './officeText'
import OfficePlan from './OfficePlan.vue'
import MandateImport from './MandateImport.vue'
import Indicators from '@/components/Indicators.vue'
import OfficeSearch from './OfficeSearch.vue'
import OfficeRecord from './OfficeRecord.vue'
import OfficeFees from './OfficeFees.vue'
import Agency from './Agency.vue'
const AgencyInbox = defineAsyncComponent(() => import('./AgencyInbox.vue'))
const AgencySite = defineAsyncComponent(() => import('./AgencySite.vue'))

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
const commercialJobs = ['salesperson', 'agent']
const pending = ref([])
const invitation = ref()
const email = ref('')
const inviting = computed(() => profile.value && !profile.value.user)
const jobs = computed(() => inviting.value ? commercialJobs : ['standard', 'assistant', 'technical', 'litigation',
  ...(section.value === 'team' || commercialJobs.includes(profile.value?.job) ? commercialJobs : [])])
const mailLink = computed(() => {
  const { email, token } = invitation.value
  const body = tr('Créez ou ouvrez votre compte Syncoop avec cette adresse. Dans le tableau de bord, cliquez sur « Rejoindre mon agence » et entrez ce code sous 7 jours.',
    'Create or open your Syncoop account with this address. On the dashboard choose “Join my agency” and enter this code within 7 days.')
  return 'mailto:' + encodeURIComponent(email) + '?subject=Invitation%20Syncoop&body=' + encodeURIComponent(body + '\n' + location.origin + '\n' + token)
})
function invite () {
  email.value = ''
  invitation.value = null
  profile.value = { job: 'salesperson', entities: [], cover: [], all: false }
}
async function revoke (item) {
  if (!window.confirm(tr('Révoquer cette invitation ?', 'Revoke this invitation?'))) return
  busy.value = true
  try {
    await api.office(props.hoa, '/team', { revoke: item._id })
    if (invitation.value?.email === item.email) invitation.value = null
    await loadTeam()
  } catch { error.value = true } finally { busy.value = false }
}
const condos = computed(() => data.value.entities.filter(c => c.type !== 'sci'))
const tasks = computed(() => data.value.tasks.filter(t => (!condo.value || t.condo === condo.value) && (!person.value || t.person === person.value)))
const assigned = computed(() => new Set(data.value.items.filter(i => i.person === person.value).map(i => i.condo)))
const inScope = id => (!condo.value || id === condo.value) && (!person.value || assigned.value.has(id))
const items = computed(() => data.value.items.filter(r => (!condo.value || condo.value === r.condo) && (!person.value || r.person === person.value)))
const itemIds = computed(() => new Set(items.value.map(i => i._id)))
const filterFees = list => list.filter(r => itemIds.value.has(r.key.split(':')[0]))
const fees = computed(() => filterFees(data.value.fees))
const billed = computed(() => filterFees(data.value.invoices))
const updateOffice = inject('updateOffice')
const route = useRoute()
const section = computed(() => {
  if (!data.value) return
  const sections = officeSections(data.value)
  const key = route.query.section
  const alias = { workspace: 'commercial', portfolio: 'team' }[key]
  return sections.includes(key) ? key : sections.includes(alias) ? alias : sections[0]
})
watch(section, key => {
  selected.value = null
  tab.value = key === 'overview' ? '' : key === 'team' ? 'portfolio' : key
  profile.value = invitation.value = null
  if (key === 'team') loadTeam()
})
const end = m => m.termination || m.end
const visits = m => data.value.items.filter(v => v.kind === 'visit' && v.condo === m.condo && v.done && v.date >= m.date && v.date <= end(m)).length
const deadline = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
const byEnd = (a, b) => end(a).localeCompare(end(b))
const tiles = computed(() => {
  const d = data.value
  const due = fees.value.filter(r => r.approved && r.from <= today())
  const arrears = d.arrears.filter(r => inScope(r.condo))
  const tiles = d.full ? [
    { key: 'arrears', rows: arrears, value: euro(arrears.reduce((sum, r) => sum + r.late, 0)) },
    { key: 'processing', rows: d.processing.filter(r => inScope(r.condo)) },
    { key: 'buildings', rows: condos.value.filter(c => inScope(c.id)) },
    { key: 'lots', rows: d.lots.filter(r => inScope(r.condo)) },
    { key: 'renew', rows: items.value.filter(r => r.kind === 'mandate' && end(r) >= today() && end(r) <= deadline).sort(byEnd) },
    { key: 'meetings', rows: d.assemblies.filter(r => inScope(r.condo) && r.state === 'draft') },
    { key: 'incidents', rows: d.matters.filter(r => inScope(r.condo) && r.type !== 'claim') },
    { key: 'claims', rows: d.matters.filter(r => inScope(r.condo) && r.type === 'claim') },
    { key: 'fees', value: euro(due.reduce((n, r) => n + r.amount, 0)), rows: due }
  ] : []
  tiles.push({ key: 'late', rows: items.value.filter(r => r.stage !== 'closed' && (r.follow < today() || (r.kind === 'visit' && !r.done && r.date < today()) || r.payments?.some(p => !p.paid && p.date < today()))) })
  return tiles
})
const rows = computed(() => {
  const list = tiles.value.find(tile => tile.key === tab.value)?.rows || items.value.filter(r => r.kind === tab.value)
  return tab.value === 'mandate' ? list.sort(byEnd) : list
})
const pageSize = 25
const page = ref(1)
const chosen = ref([])
const assignee = ref()
const visitDate = ref(today())
const visitTitle = ref('')
const keyOf = row => row._id || row.id
const visibleRows = computed(() => rows.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const canAssign = computed(() => data.value.write && !data.value.example && (data.value.types.includes(tab.value) || ['late', 'renew'].includes(tab.value)))
const selectable = computed(() => canAssign.value || ['buildings', 'lots'].includes(tab.value))
watch([tab, person, condo, data], () => {
  page.value = 1
  chosen.value = []
  assignee.value = null
})
function toggle (row) {
  const id = keyOf(row)
  chosen.value = chosen.value.includes(id) ? chosen.value.filter(k => k !== id) : [...chosen.value, id]
}
const selection = computed(() => {
  const ids = new Set(chosen.value)
  return rows.value.filter(r => ids.has(keyOf(r)))
})
const visitCount = computed(() => new Set(selection.value.map(r => r.condo || r.id)).size)
async function submitBatch () {
  busy.value = true
  try {
    const body = canAssign.value
      ? { person: assignee.value, rows: selection.value.map(({ _id, version }) => ({ _id, version })) }
      : clean({ person: assignee.value, [tab.value]: chosen.value, date: visitDate.value, title: visitTitle.value.trim() })
    await api.office(props.hoa, '/batch', body)
    visitTitle.value = ''
    await refresh()
  } catch { error.value = true } finally { busy.value = false }
}
function exportRows () {
  const names = new Map(condos.value.map(c => [c.id, c.name]))
  const list = chosen.value.length ? selection.value : rows.value
  csv([['ID', label('condo'), label(tab.value), label('end')], ...list.map(r => [keyOf(r), names.get(r.condo || r.id), r.num ?? r.title ?? r.name, end(r)])])
}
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
async function loadTeam () {
  try { pending.value = await api.office(props.hoa, '/team') } catch { error.value = true }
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
  profile.value = { user, authority: p?.authority, start: p?.start, expiry: p?.expiry, all: p?.all ?? true, job: p?.job || 'standard', entities: p?.entities || [], cover: p?.cover || [], from: p?.from, until: p?.until }
}
async function saveProfile () {
  busy.value = true
  try {
    const p = { ...profile.value }
    if (commercialJobs.includes(p.job)) p.all = false
    const values = clean(p.all ? { ...p, cover: [], entities: [], from: null, until: null } : p)
    if (inviting.value) {
      const result = await api.office(props.hoa, '/team', { email: email.value, profile: values })
      invitation.value = { ...result, email: email.value.toLowerCase() }
      await loadTeam()
    } else await api.office(props.hoa, '/portfolio', values)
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
