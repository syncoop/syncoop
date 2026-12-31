<template>
  <v-dialog :model-value="true" max-width="870" scrollable :persistent="busy" @update:model-value="emit('close')">
    <v-card :loading="busy">
      <v-card-title>{{ label(r.kind) }} · {{ name }}</v-card-title>
      <v-card-text>
        <v-form :disabled="!data.write || busy" @submit.prevent>
          <v-row density="compact">
            <v-col cols="12" md="6"><v-select v-model="r.condo" :items="condos" item-title="name" item-value="id" :disabled="!!r._id || !!building" :label="label('condo')" @update:model-value="resetLinks" /></v-col>
            <v-col cols="12" md="6"><v-select v-model="r.person" clearable :items="data.members" item-title="name" item-value="id" :label="label('person')" /></v-col>
            <v-col cols="12" md="8"><v-text-field v-model.trim="r.title" :label="label('title')" maxlength="200" /></v-col>
            <v-col cols="12" md="4"><v-text-field v-model="r.date" type="date" :label="label(r.kind === 'mandate' ? 'from' : 'date')" /></v-col>
            <v-col v-for="field in dates" :key="field" cols="12" sm="4"><v-text-field v-model="r[field]" type="date" :label="label(field)" /></v-col>
            <v-col v-for="field in numbers" :key="field" cols="12" sm="4">
              <v-text-field v-model.number="r[field]" type="number" min="0" :step="field === 'visits' ? 1 : 0.01" :label="field === 'amount' && r.kind === 'extra' ? tr('Montant HT (€)', 'Net amount (€)') : label(field)" />
            </v-col>
            <template v-if="r.kind === 'mandate'">
              <v-col cols="12" sm="6"><v-select v-model="r.interval" :label="label('interval')" :items="[{ value: 1, title: tr('Mensuelle', 'Monthly') }, { value: 3, title: tr('Trimestrielle', 'Quarterly') }]" /></v-col>
              <v-col cols="12" sm="6" class="pa-4"><strong>{{ euro(r.annual * (1 + r.rate / 100)) }} {{ tr('TTC par an', 'incl. VAT per year') }}</strong></v-col>
              <v-col v-if="r.termination" cols="12"><v-textarea v-model.trim="r.handover" :label="label('handover')" rows="2" /></v-col>
            </template>
            <template v-if="r.kind === 'extra'">
              <v-col cols="12" sm="6"><v-select v-model="r.mandate" :items="related(data.items).filter(m => m.kind === 'mandate')" item-value="_id" :label="label('mandate')" /></v-col>
              <v-col cols="12" sm="6"><v-checkbox v-model="r.works" :label="tr('Honoraires sur travaux', 'Works fees')" /></v-col>
            </template>
            <v-col v-if="r.kind === 'mandate' || r.works" cols="12">
              <v-autocomplete v-model="r.decision" clearable :items="related(data.decisions)" item-title="label" item-value="_id" :label="tr('Résolution adoptée en AG', 'Resolution adopted at the meeting')" />
              <v-alert v-if="vote" type="info" variant="tonal" class="mb-3">
                {{ vote.label }} · {{ when(vote.date) }}<p>{{ vote.description }} {{ vote.mention }}</p>
                <router-link :to="base + 'meeting/' + vote.meeting">{{ tr('Voir l’AG', 'Open meeting') }}</router-link>
              </v-alert>
              <template v-if="r.kind === 'mandate' && !r.decision && !vote">
                <v-text-field v-model.trim="r.prior" :label="tr('AG externe · date et référence de la résolution', 'External meeting · date and resolution reference')" :hint="tr('Joignez le PV dans les pièces liées.', 'Attach the minutes under linked documents.')" persistent-hint />
                <div v-if="r._id && !r.prior && data.write" class="my-4">
                  <p class="mb-2">{{ tr('Enregistrez le mandat avant de préparer le vote. Joignez le contrat à la convocation et vérifiez les éventuels doublons à l’ordre du jour.', 'Save the mandate before proposing it. Attach the contract to the notice and check for duplicate agenda items.') }}</p>
                  <router-link v-if="initial.proposal" :to="base + 'meeting/' + initial.proposal.meeting">{{ tr('Voir la proposition', 'View proposal') }}</router-link>
                  <v-select v-model="assembly" :items="related(data.assemblies).filter(a => a.state === 'draft')" item-title="label" item-value="_id" :label="label('assembly')" />
                  <v-btn variant="tonal" :disabled="!assembly || busy || changed" @click="action('/agenda', { assembly, version: r.version })">{{ tr('Proposer le mandat à l’AG', 'Add mandate to agenda') }}</v-btn>
                </div>
              </template>
            </v-col>
            <template v-if="r.kind === 'dispute'">
              <v-col cols="6"><v-select v-model="r.stage" :items="options(['open', 'notice', 'court', 'agreement', 'closed'], label)" :label="label('stage')" /></v-col>
              <v-col cols="6"><v-select v-model="r.lot" :items="related(data.lots)" item-title="num" item-value="_id" clearable :label="label('lot')" /></v-col>
              <v-col cols="12"><v-text-field v-model.trim="r.contact" :label="label('contact')" /></v-col>
              <v-col cols="12"><strong>{{ label('payments') }} · {{ label('remaining') }} {{ euro(balance) }}</strong></v-col>
              <v-col v-for="(p, i) in r.payments" :key="i" cols="12" class="d-flex flex-wrap ga-2">
                <v-text-field v-model="p.date" type="date" :label="label('due')" /><v-text-field v-model.number="p.amount" type="number" step="0.01" :label="label('amount')" />
                <v-checkbox v-model="p.paid" :label="label('paid')" /><v-btn v-if="data.write" icon="mdi-minus" variant="text" @click="r.payments.splice(i, 1)" />
              </v-col>
              <v-col v-if="data.write" cols="12"><v-btn variant="tonal" @click="r.payments.push({ amount: balance, date: today(), paid: false })">+ {{ label('due') }}</v-btn></v-col>
            </template>
            <template v-if="r.kind === 'visit'">
              <v-col cols="12"><v-checkbox v-model="r.done" :label="label('done')" /></v-col>
              <v-col v-for="(point, i) in r.checks" :key="i" cols="12" class="d-flex flex-wrap ga-2">
                <v-checkbox v-model="point.ok" label="OK" /><v-text-field v-model.trim="point.label" :label="label('checks')" />
                <v-text-field v-model.trim="point.comment" :label="label('notes')" /><v-btn v-if="data.write" variant="text" icon="mdi-minus" @click="r.checks.splice(i, 1)" />
              </v-col>
              <v-col cols="12" class="mb-3 d-flex flex-wrap ga-2">
                <v-btn v-if="data.write" variant="tonal" @click="r.checks.push({ label: '', ok: false })">+ {{ label('checks') }}</v-btn>
                <v-btn v-if="data.write && r._id && !initial.matter" :disabled="busy || changed" @click="action('/incident', {})">{{ label('incident') }}</v-btn>
                <router-link v-if="initial.matter && data.full" :to="base + 'matter/' + initial.matter">{{ label('incidents') }}</router-link>
              </v-col>
            </template>
            <v-col cols="12"><v-textarea v-model.trim="r.notes" :label="label('notes')" rows="3" /></v-col>
            <v-col v-if="data.full" cols="12">
              <v-autocomplete v-model="r.documents" multiple chips :items="related(data.docs)" item-title="name" item-value="_id" :label="label('documents')" />
              <v-btn v-for="doc in attached" :key="doc._id" variant="text" :to="base + 'document/' + doc._id">{{ doc.name }}</v-btn>
            </v-col>
          </v-row>
        </v-form>
        <SyndicContract v-if="r.kind === 'mandate' && r._id && data.full && condos.find(c => c.id === r.condo)?.region === 'fr'"
          :record="initial" :hoa="hoa" :disabled="changed || busy" :write="data.write" />
        <div v-if="['visit', 'dispute'].includes(r.kind)">
          <p v-if="!r._id">{{ tr('Enregistrez avant d’ajouter des photos ou des PDF.', 'Save before attaching photos or PDFs.') }}</p>
          <v-file-input v-else-if="data.write" :disabled="busy" accept="image/jpeg,image/png,application/pdf" multiple :label="tr('Photos et PDF internes', 'Internal photos and PDFs')" @update:model-value="upload" />
          <div class="d-flex flex-wrap ga-2">
            <a v-for="file in files" :key="file._id" :href="urls[file._id]" :download="file.name">
              <img v-if="file.filetype === 'jpg' && urls[file._id]" width="150" :src="urls[file._id]" :alt="file.name" />
              <span v-else>{{ file.name }}</span>
            </a>
          </div>
        </div>
        <div v-if="r._id && ['visit', 'dispute'].includes(r.kind)" class="my-4">
          <v-btn variant="tonal" prepend-icon="mdi-file-pdf-box" :disabled="busy || changed" @click="download">{{ r.kind === 'visit' ? tr('Rapport à diffuser', 'Shareable report') : tr('Dossier confidentiel', 'Confidential case file') }}</v-btn>
          <p v-if="r.kind === 'dispute'" class="my-2">{{ tr('Historique et fichiers internes incorporés au PDF. Les pièces liées de la GED se téléchargent séparément.', 'History and internal files are embedded in the PDF. Download linked documents separately.') }}</p>
          <template v-if="r.kind === 'visit' && data.full && data.write && r.done">
            <p class="my-2">{{ tr('Le rapport à diffuser comprend les points de contrôle et leurs commentaires, sans les notes ni les pièces internes. Vérifiez le PDF et choisissez les membres du conseil syndical.', 'The report includes checklist comments but excludes notes and private files. Review the PDF and select the council members.') }}</p>
            <router-link v-if="initial.report" :to="base + 'document/' + initial.report">{{ tr('Dernier rapport partagé', 'Last shared report') }}</router-link>
            <template v-if="initial.sharedVersion !== r.version">
              <v-autocomplete v-model="readers" :items="members" item-title="name" item-value="_id" multiple chips :label="tr('Destinataires du rapport', 'Report recipients')" @focus="loadMembers" />
              <v-btn :disabled="!readers.length || busy || changed || !reviewed" @click="share">{{ tr('Partager le rapport', 'Share report') }}</v-btn>
            </template>
          </template>
        </div>
        <v-expansion-panels v-if="events.length">
          <v-expansion-panel v-for="(e, i) in events" :key="i" :title="when(e.at) + ' · ' + (member(e.actor) || '—') + ' · ' + (i + 1)">
            <v-expansion-panel-text><p v-for="(line, j) in summary(e.data)" :key="j">{{ line }}</p></v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
        <v-alert v-if="error" type="warning">{{ label('error') }}</v-alert>
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <v-btn v-if="r._id" @click="history">{{ label('history') }}</v-btn>
        <v-btn @click="report">{{ label('print') }}</v-btn>
        <v-spacer />
        <v-btn :disabled="busy" @click="emit('close')">{{ label('close') }}</v-btn>
        <v-btn v-if="data.write" variant="flat" color="primary" :disabled="busy || !r.title || !r.date" @click="save">{{ label('save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import BankService from '@/services/BankService'
import SyndicContract from './SyndicContract.vue'
import api from '@/services/HOAService'
import { clean, options, today, useOfficeText } from './officeText'

const props = defineProps({ initial: Object, data: Object, hoa: String, building: String })
const emit = defineEmits(['close', 'saved'])
const { label, tr, when, euro } = useOfficeText()
const defaults = {
  mandate: { annual: 0, rate: 20, visits: 0, interval: 1 },
  extra: { amount: 0, rate: 20, works: false },
  dispute: { costs: 0, amount: 0, stage: 'open', payments: [] },
  visit: { done: false, checks: [tr('Accès', 'Access'), tr('Parties communes', 'Common areas'), tr('Équipements', 'Equipment')].map(label => ({ label, ok: false })) }
}
const r = ref(JSON.parse(JSON.stringify({ ...defaults[props.initial.kind], ...props.initial })))
for (const key of ['proposal', 'automatic', 'approval', 'matter', 'files', 'sharedVersion', 'report']) delete r.value[key]
const original = JSON.stringify(r.value)
const changed = computed(() => original !== JSON.stringify(r.value))
const base = computed(() => '/condominium/' + r.value.condo + '/')
const related = list => list.filter(row => row.condo === r.value.condo)
const attached = computed(() => related(props.data.docs).filter(d => r.value.documents?.includes(d._id)))
const vote = computed(() => related(props.data.decisions).find(d => d._id === (r.value.decision || props.initial.automatic)))
const assembly = ref()
const busy = ref(false)
const error = ref(false)
const events = ref([])
const readers = ref([])
const members = ref([])
const reviewed = ref(false)
async function loadMembers () {
  try {
    members.value = await BankService.call(r.value.condo, 'get', '/document/readers')
  } catch { error.value = true }
}
function share () {
  if (window.confirm(tr('Publier le rapport et avertir les destinataires sélectionnés ?', 'Publish the report and notify the selected recipients?'))) action('/share', { readers: readers.value, version: r.value.version })
}
async function download () {
  try {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(await api.officeReport(props.hoa, r.value._id, props.building))
    link.download = r.value.title + '.pdf'
    link.click()
    reviewed.value = true
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  } catch { error.value = true }
}
const files = ref([...(props.initial.files || [])])
const urls = ref({})
let closed = false
async function loadFile (file) {
  const blob = await api.officeFile(props.hoa, r.value._id, file._id, null, props.building)
  if (!closed) urls.value[file._id] = URL.createObjectURL(blob)
}
onMounted(async () => {
  try {
    for (const file of files.value) await loadFile(file)
  } catch { error.value = true }
})
onUnmounted(() => {
  closed = true
  Object.values(urls.value).forEach(url => URL.revokeObjectURL(url))
})
async function upload (list) {
  busy.value = true
  try {
    for (const input of list || []) {
      const file = await api.officeFile(props.hoa, r.value._id, null, input, props.building)
      files.value.push(file)
      await loadFile(file)
    }
  } catch { error.value = true } finally { busy.value = false }
}
const condos = props.data.entities.filter(c => c.type !== 'sci')
const name = computed(() => condos.find(c => c.id === r.value.condo)?.name)
const member = id => props.data.members.find(m => m.id === id)?.name
const balance = computed(() => Math.round((Number(r.value.amount) + Number(r.value.costs) - r.value.payments.reduce((n, p) => n + (p.paid ? Number(p.amount) : 0), 0)) * 100) / 100)
const dates = { mandate: ['end', 'termination', 'revision'], extra: [], dispute: ['follow'], visit: ['follow'] }[r.value.kind]
const numbers = { mandate: ['annual', 'rate', 'visits', 'revised'], extra: ['amount', 'rate'], dispute: ['amount', 'costs'], visit: [] }[r.value.kind]
function resetLinks () {
  for (const key of ['documents', 'lot', 'decision', 'mandate']) delete r.value[key]
}
async function request (path, body) {
  busy.value = true
  error.value = false
  try {
    const result = await api.office(props.hoa, path, body, props.building)
    if (body) emit('saved')
    else events.value = result
  } catch { error.value = true } finally { busy.value = false }
}
const action = (suffix, body) => request('/record/' + r.value._id + suffix, body)
const history = () => action('')
function save () {
  const values = clean(r.value)
  if (values.checks) values.checks = values.checks.map(clean)
  if (values.kind === 'extra' && !values.works) delete values.decision
  request('/record', values)
}
function summary (row) {
  const lines = [row.title, member(row.person), when(row.date), row.stage && label(row.stage), row.approval?.label, row.proposal?.description]
  for (const key of [...dates, ...numbers, 'contact', 'prior', 'handover']) {
    if (row[key] != null) lines.push(label(key) + ' · ' + row[key])
  }
  for (const point of row.checks || []) lines.push([point.ok ? '✓' : '□', point.label, point.comment].join(' '))
  for (const p of row.payments || []) lines.push([when(p.date), euro(p.amount), p.paid ? label('paid') : label('due')].join(' · '))
  return [...lines, row.notes].filter(Boolean)
}
async function report () {
  const win = window.open('', '_blank')
  if (!win) return
  win.opener = null
  const doc = win.document
  doc.title = name.value + ' · ' + r.value.title
  for (const line of [doc.title, ...summary(r.value), vote.value?.description, ...attached.value.map(d => d.name), ...events.value.flatMap(e => [when(e.at), ...summary(e.data)])].filter(Boolean)) {
    const p = doc.createElement(doc.body.childElementCount ? 'p' : 'h2')
    p.textContent = line
    doc.body.append(p)
  }
  for (const file of files.value) {
    if (file.filetype !== 'jpg' || !urls.value[file._id]) continue
    const img = doc.createElement('img')
    img.width = 300
    img.src = urls.value[file._id]
    doc.body.append(img)
    await img.decode().catch(() => {})
  }
  win.print()
}
</script>
