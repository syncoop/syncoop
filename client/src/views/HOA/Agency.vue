<template>
  <div class="mb-4">
    <div class="d-flex flex-wrap ga-2 align-center">
      <v-btn-toggle v-if="office.owner && section === 'commercial'" v-model="mine" mandatory color="primary" variant="tonal" density="compact">
        <v-btn :value="false">{{ tr('Toute l’équipe', 'Whole team') }}</v-btn>
        <v-btn :value="true">{{ tr('Mon activité', 'My activity') }}</v-btn>
      </v-btn-toggle>
      <strong v-if="office.agent">{{ tr('Mon activité', 'My activity') }}</strong>
      <AgencyApi v-if="office.owner && !office.example" :key="'api-' + hoa" :hoa="hoa" :write="office.write" />
      <AgencyBank v-if="office.owner && tab === 'mandate' && !office.example" :key="hoa" :hoa="hoa" :write="office.write" />
      <v-btn v-if="office.owner" variant="text" prepend-icon="mdi-cog" @click="edit('settings', office.agency)">{{ name('settings') }}</v-btn>
      <template v-if="office.owner && office.write && tab === 'mandate' && office.agency.automation?.length && !office.example">
        <v-text-field v-model="period" type="month" density="compact" hide-details :label="tr('Mois à traiter', 'Month to process')" />
        <v-btn :disabled="busy || !period" @click="run(processPeriod)">{{ tr('Traiter le portefeuille', 'Process portfolio') }}</v-btn>
        <span v-if="processed">{{ processed }}</span>
      </template>
    </div>
    <v-alert v-if="error && !form" type="warning">{{ error }}</v-alert>
    <template v-if="data">
      <template v-if="office.owner && tab === 'listing'">
        <AgencyDistribution v-if="data.channels?.some(c => c.id === 'listingexport')" :key="hoa" :hoa="hoa" :data="data" :error="error" :busy="busy" @execute="fn => run(async () => { await fn(); await load() })" />
        <AgencySocialRules :key="'social-' + hoa" :channels="data.channels" :error="error" :busy="busy" @save="rule => run(async () => { await api.agencySocialSettings(hoa, rule); await load() })" />
        <ConnectorAccounts v-for="kind in ['aiprovider', 'listingfeed']" :key="kind" :kind="kind" :hoaid="hoa" @change="run(load)" />
      </template>
      <CalendarServer v-if="tab === 'contact' && office.write && !office.example" :key="hoa" :hoa="hoa" @client="bookClient = $event" />
      <ConnectorAccounts v-if="tab === 'contact' && office.owner && !office.example && office.agency.activities.some(a => a !== 'syndic')"
        :key="hoa" kind="crmprovider" :hoaid="hoa" @change="run(load)" />
      <v-snackbar v-model="crmNotice">{{ crmResult }}</v-snackbar>
      <v-alert v-if="!office.entities.length" variant="tonal">{{ office.agent ? tr('Aucun dossier accessible. Contactez le responsable de votre agence.', 'No accessible files. Contact your agency manager.') : tr('Ajoutez un premier dossier dans votre organisation.', 'Add a first entity to your organisation.') }}</v-alert>
      <v-alert v-else-if="office.agent && !data.rows.length" variant="tonal">{{ tr('Votre agence ne vous a encore attribué aucune fiche.', 'Your agency has not assigned any records to you yet.') }}</v-alert>
      <v-autocomplete v-model="condo" class="mt-3" :items="office.entities" item-value="id" item-title="name" clearable :label="tr('Dossier du portefeuille', 'Portfolio entity')" />
      <div v-if="alerts.length || onlyOpen" class="d-flex flex-wrap ga-2 mb-3">
        <v-chip v-if="onlyOpen" closable @click:close="onlyOpen = false">{{ tr('Tâches ouvertes', 'Open tasks') }}</v-chip>
        <v-chip v-for="item in alerts" :key="item.kind" tag="button" type="button" :aria-pressed="alertKind === item.kind" color="warning" :variant="alertKind === item.kind ? 'flat' : 'tonal'" @click="focus(item.kind)">{{ item.title }} · {{ item.count }}</v-chip>
      </div>
      <details class="my-3" v-if="active('letting') || (office.owner && active('management')) || active('sales') || byKind('prospect').length">
        <summary>{{ tr('Indicateurs du portefeuille', 'Portfolio metrics') }}</summary>
        <p v-if="office.owner && active('management')">
          {{ tr('Honoraires facturés TTC', 'Gross billed fees') }} {{ money(metrics.billed) }} ·
          {{ tr('Mandats actifs sans bail en cours', 'Active mandates without a current lease') }} {{ metrics.withoutLease }}/{{ metrics.active }} ·
          {{ tr('Marge du journal', 'Journal margin') }} {{ money(metrics.margin) }} ·
          {{ tr('Projection mensuelle sur annonces ouvertes hors déduction des charges', 'Monthly projection on open listings before deducting charges') }} {{ money(metrics.estimate) }}
        </p>
        <p v-if="active('letting')">
          {{ tr('Candidatures acceptées', 'Accepted applications') }} {{ metrics.accepted }}/{{ byKind('candidate').length }} ·
          {{ tr('Ancienneté moyenne des annonces ouvertes (jours)', 'Average open listing age (days)') }} {{ metrics.age }} ·
          {{ tr('Annonces en diffusion', 'Published listings') }} {{ metrics.published }}/{{ metrics.open }}
        </p>
        <p v-if="active('sales')">
          {{ tr('Biens disponibles à la vente', 'Properties for sale') }} {{ metrics.available }} ·
          {{ tr('Dans le flux de vente', 'In the sales feed') }} {{ metrics.inFeed }} ·
          {{ tr('Mandats de vente expirés', 'Expired sales mandates') }} {{ metrics.expired }}
        </p>
        <p v-if="byKind('prospect').length">{{ tr('Prospects convertis', 'Converted leads') }} {{ byKind('prospect').filter(p => p.stage === 'won').length }}/{{ byKind('prospect').length }}</p>
      </details>
      <v-tabs v-model="tab" show-arrows color="primary">
        <v-tab v-for="k in tabs" :key="k" :value="k">{{ name(k) }} · {{ byKind(k).length }}</v-tab>
      </v-tabs>
      <div class="my-3 d-flex align-center flex-wrap ga-2">
        <v-text-field v-model="search" hide-details density="compact" clearable prepend-inner-icon="mdi-magnify" :label="tr('Rechercher', 'Search')" />
        <v-select v-if="assigned && !mine && !office.agent" v-model="person" :items="office.members" item-value="id" item-title="name" :label="name('person')" clearable density="compact" hide-details />
        <v-btn v-if="condo && rental && !office.standalone" :to="'/condominium/' + condo + '/rentals'" variant="tonal">{{ tr('Baux et loyers', 'Leases and rent') }}</v-btn>
        <AgencyMonth v-if="tab === 'mandate' && rental && !office.example" :key="condo" :hoa="hoa" :entity="condo" :mandates="shown" :write="office.write" />
        <v-btn v-if="canImport" variant="tonal" prepend-icon="mdi-file-upload-outline" @click="importing = !importing">{{ tr('Importer', 'Import') }}</v-btn>
        <v-btn v-if="office.write && (!office.agent || ['task', 'contact', 'prospect', 'viewing'].includes(tab)) && (tab !== 'mandate' || office.owner)" color="primary" :disabled="!condo || (needsProperty && !properties.length)" @click="create">{{ label('add') }}</v-btn>
      </div>
      <p v-if="!condo" class="text-medium-emphasis">{{ tr('Sélectionnez un dossier pour ajouter des éléments.', 'Select an entity to add items.') }}</p>
      <p v-else-if="needsProperty && !properties.length">{{ tr('Choisissez un dossier locatif contenant un bien.', 'Choose a rental entity with a property.') }}</p>
      <template v-if="canImport && importing">
        <details v-if="bookClient && tab === 'contact'" class="mb-3">
          <summary>CardDAV</summary>
          <p>{{ tr('Lecture unique du carnet HTTPS, 500 contacts maximum. Identifiants non enregistrés.', 'Read an HTTPS address book once, up to 500 contacts. Credentials are not saved.') }}</p>
          <v-text-field v-model="book.url" :label="tr('URL du carnet', 'Address book URL')" />
          <v-text-field v-model="book.username" :label="$t('agenda.providers.caldav.username')" />
          <v-text-field v-model="book.password" type="password" autocomplete="off" :label="$t('agenda.server.password')" />
          <v-btn :disabled="busy || !book.url || !book.username || !book.password" @click="previewBook">{{ tr('Prévisualiser', 'Preview') }}</v-btn>
        </details>
        <v-file-input :key="condo + tab" accept=".csv,.xlsx" density="compact" :label="tab === 'contact' ? tr('Importer CSV ou Excel · Nom, Email, Téléphone', 'Import CSV or Excel · Nom, Email, Téléphone') : tr('Importer les encaissements', 'Import receipts')" @update:model-value="preview" />
        <p v-if="tab === 'mandate'">CSV / Excel · Mandat, Date (AAAA-MM-JJ), Référence, Montant (€), Charges (€) · {{ tr('Facultatifs', 'Optional') }} · Bail, Opération</p>
        <template v-if="lines.length">
          <v-list max-height="200"><v-list-item v-for="line in lines" :key="line.line" :title="[line.line, line.number, line.data.label, line.data.email, line.data.date, line.data.amount && money(line.data.amount), line.error].filter(Boolean).join(' · ')" :class="{ 'text-error': line.error }" /></v-list>
          <v-btn :disabled="busy || !valid.length || (tab === 'mandate' && valid.length !== lines.length)" @click="save(valid)">{{ tr('Importer les lignes valides', 'Import valid rows') }} · {{ valid.length }}</v-btn>
        </template>
      </template>
      <v-alert v-if="token" closable type="info" @click:close="token = ''">{{ tr('Code personnel à transmettre au client par un canal sécurisé, valable 24 h', 'Share privately with the client, valid for 24 hours') }} <code class="text-break">{{ token }}</code></v-alert>
      <AgencyLedger @refresh="run(load)" v-if="tab === 'mandate'" :hoa="hoa" :example="office.example" :mandates="shown" :movements="data.movements" :owner="office.owner" :describe="describe"
        @edit="edit" @save="save" @report="(m, month) => run(() => statement(m, hoa, month))"
        @draft="m => run(async () => downloadFile(await api.agencyMandate(hoa, m._id), m.label + '.pdf'))" />
      <div v-else-if="assigned && workload.length && !mine && !office.agent" class="d-flex flex-wrap ga-2 my-3">
        <v-chip v-for="item in workload" :key="item.id" :variant="person === item.id ? 'flat' : 'tonal'" @click="person = person === item.id ? null : item.id">
          {{ item.name }} · {{ item.open }} {{ tr('en cours', 'active') }} · {{ item.late }} {{ tr('en retard', 'overdue') }}
        </v-chip>
      </div>
      <template v-if="office.owner && office.write && !office.example && ['listing', 'sale'].includes(tab)">
        <AgencyFeed v-if="tab === 'sale' && data.saleExport" :key="hoa + '-salesexport'" :hoa="hoa"
          :feed="{ name: 'Syncoop', transaction: 'sale', shared: data.saleExport.shared }" @refresh="run(load)" />
        <AgencyFeed v-for="feed in (data.extraFeeds || []).filter(f => f.transaction === (tab === 'sale' ? 'sale' : 'rent'))"
          :key="hoa + feed.provider" :hoa="hoa" :feed="feed" @refresh="run(load)" />
      </template>
      <AgencySales v-if="tab === 'sale' && active('sales') && shown.length" :hoa="hoa" :rows="shown" :write="office.write && office.owner && !office.example" @refresh="run(load)" />
      <v-list v-if="tab !== 'mandate'" max-height="440">
        <v-list-item v-for="r in shown" :key="r._id" :title="[r.label, describe(r)].filter(Boolean).join(' · ')" :subtitle="r.note">
          <template v-if="office.owner && r.application">
            <AgencyDocuments :record="r" :hoa="hoa" />
            <v-btn :disabled="!r.application.sharedAt && !r.application.complete && (!!r.application.dfc || !r.application.received.includes(-1))" @click="intake(r, { share: !r.application.sharedAt })">{{ r.application.sharedAt ? tr('Révoquer le partage', 'Revoke sharing') : tr('Partager avec le bailleur du mandat actif', 'Share with current landlord') }}</v-btn>
            <v-btn @click="intake(r, { purge: true })">{{ tr('Supprimer les pièces', 'Delete documents') }}</v-btn>
          </template>
          <AgencyKeys :example="office.keys" v-if="(!office.example || office.keys) && !office.agent && r.property && ['listing', 'sale', 'mandate'].includes(r.kind)" :key="r._id" :record="r" :hoa="hoa" :write="office.write" />
          <div v-if="office.agency.activities.some(a => a !== 'syndic') && ['task', 'contact', 'prospect', 'sale', 'listing', 'candidate', 'viewing'].includes(tab)">
            <v-btn size="small" variant="tonal" @click="tradeId = r._id">{{ tr('Suivi commercial', 'Commercial file') }}</v-btn>
            <template v-if="tab === 'contact' && office.owner">
              <v-btn v-for="crm in data.crm" :key="crm.provider" size="small" variant="text" :disabled="busy" @click="sendContact(r, crm)">
                {{ tr('Envoyer vers', 'Send to') }} {{ crm.name }}
              </v-btn>
            </template>
            <span v-if="r.contract"> #{{ r.contract.number }} · {{ when(r.contract.end) }}</span>
            <span v-if="r.archived"> · {{ tr('Archivé', 'Archived') }}</span>
            <span v-if="r.handoff === 'pending'"> · {{ tr('À examiner', 'Pending review') }}</span>
            <span v-if="r.matches?.length"> · {{ tr('Biens compatibles', 'Matches') }} ({{ r.matches.length }})</span>
          </div>
          <details v-if="office.owner && tab === 'listing' && r.stage === 'open' && !office.example">
            <summary>{{ tr('Candidatures publiques', 'Public applications') }}</summary>
            <template v-if="r.applyUrl">
              <v-text-field readonly :model-value="r.applyUrl" />
              <p>{{ r.intake.documents.join(' · ') }} · {{ r.intake.days }} j</p>
              <v-btn @click="intake(r, { disable: true })">{{ tr('Désactiver', 'Disable') }}</v-btn>
            </template>
            <form v-else @submit.prevent="intake(r, { documents: documents.split('\n').map(s => s.trim()).filter(Boolean), days })">
              <v-textarea required v-model="documents" :label="tr('Justificatifs, un par ligne (8 maximum)', 'Documents, one per line (up to 8)')" />
              <v-text-field required type="number" min="1" max="90" v-model.number="days" :label="tr('Conservation en jours', 'Retention in days')" />
              <v-btn type="submit">{{ tr('Activer le lien', 'Enable link') }}</v-btn>
            </form>
          </details>
          <details v-if="tab === 'contact'">
            <summary>{{ tr('Historique', 'History') }}</summary>
            <p v-for="e in rows.filter(x => x.contact === r._id || (x.kind === 'viewing' && x.emailVerified && x.email === r.email && r.condo === x.condo)).sort((a, b) => b.at?.localeCompare(a.at))" :key="e._id">
              {{ e.at?.slice(0, 10) }} · {{ name(e.kind) }} · {{ e.label }} {{ e.note }} {{ e.sent ? '✉' : '' }}
            </p>
          </details>
          <template #append>
            <v-btn v-if="tab === 'listing' && office.owner && r.stage === 'open' && !office.example" @click="visitListing = r">{{ tr('Visites publiques', 'Public viewings') }}</v-btn>
            <AgencyPublication v-if="tab === 'listing' && (data.channels?.length || r.social?.length)" :hoa="hoa" :listing="r" :channels="data.channels" @refresh="run(load)" />
            <template v-if="tab === 'contact' && office.owner && condo">
              <v-btn v-for="lease in matchingLeases(r)" :key="lease._id" size="small" variant="text" @click="shareLease(r, lease)">
                {{ name('tenant') }} · {{ lookup.get(lease.property) }} · {{ when(lease.startdate) }}
              </v-btn>
              <v-btn size="small" variant="text" @click="invite(r, false)">{{ tr('Inviter', 'Invite') }}</v-btn>
              <v-btn v-if="r.reader || r.expires" size="small" variant="text" @click="invite(r, true)">{{ tr('Révoquer', 'Revoke') }}</v-btn>
            </template>
            <v-btn v-if="tab === 'message' && r.upload" size="small" :to="'/condominium/' + r.condo + '/document/' + r.upload.document">{{ tr('Justificatif', 'Attachment') }}</v-btn>
            <v-chip v-else-if="tab === 'message' && r.requestFile">{{ tr('Pièce attendue', 'Awaiting document') }}</v-chip>
            <v-btn v-if="tab === 'message' && office.write" size="small" @click="edit('message', { contact: r.contact, condo: r.condo, label: r.label })">{{ tr('Répondre', 'Reply') }}</v-btn>
            <v-btn v-if="tab === 'candidate' && !office.agent && office.write && r.stage === 'accepted'" size="small" :to="{ path: '/condominium/' + r.condo + '/rentals', query: { agency: hoa, candidate: r._id } }">{{ tr('Préparer le bail', 'Prepare lease') }}</v-btn>
            <v-menu v-if="r.stage && (tab !== 'sale' || (office.owner && !['lost', 'deed'].includes(r.stage))) && (!office.agent || ['task', 'viewing', 'prospect'].includes(tab))">
              <template #activator="{ props }"><v-btn v-bind="props" :disabled="!office.write" size="small">{{ name(r.stage === 'available' ? 'availableSlot' : r.stage) }}</v-btn></template>
              <v-list><v-list-item v-for="stage in (r.stage === 'available' ? ['cancelled'] : tab === 'sale' ? (r.contract ? ['lost'] : ['valuation', 'marketed', 'offer', 'lost']) : data.stages?.[tab])" :key="stage" :disabled="stage === r.stage" :title="name(stage)" @click="save([{ kind: 'stage', data: { record: r._id, stage, previous: r.stage } }])" /></v-list>
            </v-menu>
          </template>
        </v-list-item>
      </v-list>
      <p v-if="!shown.length" class="text-medium-emphasis">{{ label('empty') }}</p>
      <v-dialog :model-value="!!visitListing" max-width="570" @update:model-value="visitListing = null">
        <v-card v-if="visitListing" :title="visitListing.label" class="pa-4">
          <p>{{ tr('Toute personne ayant le lien voit le titre, le nom de l’agence et les horaires. Horaires locaux de l’agence.', 'Anyone with the link sees the title, agency and local times.') }}</p>
          <template v-if="visitListing.bookingUrl">
            <v-text-field readonly class="mt-3" :model-value="visitListing.bookingUrl" :label="tr('Lien à partager', 'Share link')" @focus="$event.target.select()" />
            <v-btn :disabled="busy" @click="slots(true)">{{ tr('Révoquer le lien et retirer les créneaux libres', 'Revoke link and remove available slots') }}</v-btn>
          </template>
          <form class="mt-4" @submit.prevent="slots(false)">
            <v-select v-model="personSlot" :items="office.members" item-value="id" item-title="name" :label="name('person')" />
            <v-text-field v-model="dateSlot" type="date" required :min="today()" :label="name('date')" />
            <v-text-field v-model="timeSlot" type="time" required :label="name('time')" />
            <v-alert v-if="error" type="warning">{{ error }}</v-alert>
            <v-btn type="submit" color="primary" :disabled="busy || !personSlot">{{ tr('Ouvrir le créneau', 'Open slot') }}</v-btn>
            <v-btn variant="text" @click="visitListing = null">{{ tr('Fermer', 'Close') }}</v-btn>
          </form>
        </v-card>
      </v-dialog>
      <v-divider class="my-4" />
    </template>
    <AgencyTrade v-if="tradeRecord" :record="tradeRecord" :hoa="hoa" :office="office" :data="data"
      :rows="rows.filter(r => r.condo === tradeRecord.condo)" :properties="properties.filter(p => p.condo === tradeRecord.condo)"
      @refresh="run(load)" @close="tradeId = null" @report="i => run(async () => downloadFile(await api.agencyVisitReport(hoa, tradeId, i), 'visite.pdf'))" />
    <AgencyForm v-if="form" v-bind="form" :office="office" :rows="rows.filter(r => r.condo === (form.initial.condo || condo))" :properties="properties" :error="error" :busy="busy" @close="form = null; error = ''" @save="save" />
  </div>
</template>
<script setup>
import { ref, computed, watch, onMounted, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import api from '@/services/HOAService'
import AgencySocialRules from './AgencySocialRules.vue'
import AgencyDocuments from './AgencyDocuments.vue'
import AgencyApi from './AgencyApi.vue'
import AgencyBank from './AgencyBank.vue'
import AgencyDistribution from './AgencyDistribution.vue'
import { useAgency, statement } from './agency'
import { today, downloadFile } from './officeText'
import AgencyForm from './AgencyForm.vue'
import AgencyLedger from './AgencyLedger.vue'
import AgencyMonth from './AgencyMonth.vue'
import AgencyPublication from './AgencyPublication.vue'
import CalendarServer from '@/components/CalendarServer.vue'
import ConnectorAccounts from '@/components/ConnectorAccounts.vue'
const AgencyKeys = defineAsyncComponent(() => import('./AgencyKeys.vue'))
const AgencyTrade = defineAsyncComponent(() => import('./AgencyTrade.vue'))
const tradeId = ref()
const tradeRecord = computed(() => rows.value.find(r => r._id === tradeId.value))
const AgencyFeed = defineAsyncComponent(() => import('./AgencyFeed.vue'))
const AgencySales = defineAsyncComponent(() => import('./AgencySales.vue'))
const props = defineProps({ office: Object, hoa: String, section: String })
const mine = ref(false)
const emit = defineEmits(['refresh'])
const { tr, name, label, money, when } = useAgency()
const active = key => props.office.agency.activities.includes(key)
const busy = ref(false)
const error = ref('')
const documents = ref('')
const days = ref(30)
const crmNotice = ref(false)
const crmResult = ref('')
function sendContact (contact, crm) {
  const values = [contact.label, contact.email, contact.phone].filter(Boolean).join(' · ')
  if (!window.confirm(tr('Envoyer à ', 'Send to ') + crm.name + ' ? ' + values)) return
  run(async () => {
    const result = await api.sendCrmContact(props.hoa, crm.provider, contact._id)
    crmResult.value = result.created ? tr('Contact créé', 'Contact created') : tr('Adresse déjà présente, aucune modification', 'Existing email, no change')
    crmNotice.value = true
  })
}
function intake (record, body) {
  if (!window.confirm(tr('Confirmer cette action ?', 'Confirm this action?'))) return
  run(async () => { await api.intake(props.hoa, record._id, body); await load() })
}
const tab = ref(props.section === 'management' ? 'mandate' : props.office.example ? (props.office.start || 'mandate') : 'task')
const { query } = useRoute()
const onlyOpen = ref(query.tasks === 'open')
const condo = ref(props.office.entities.find(c => c.id === query.condo)?.id || (props.office.entities.length === 1 ? props.office.entities[0].id : null))
const data = ref()
const form = ref()
const search = ref('')
const token = ref('')
const lines = ref([])
const bookClient = ref(false)
const book = ref({})
const importing = ref(false)
const canImport = computed(() => !props.office.agent && condo.value && ((tab.value === 'contact' && props.office.write) || (tab.value === 'mandate' && props.office.owner)))
const importKind = computed(() => tab.value === 'contact' ? 'contact' : 'receipt')
const valid = computed(() => lines.value.filter(l => !l.error).map(l => ({ kind: importKind.value, data: l.data })))
const person = ref(props.office.members.find(m => m.id === query.person)?.id)
const alertKind = ref()
const deadline = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
const priority = {
  task: r => r.stage === 'open' && r.date <= today(),
  mandate: r => r.end >= today() && r.end <= deadline,
  candidate: r => r.stage === 'new',
  prospect: due, intervention: due, viewing: due, sale: r => r.saleExpired || due(r)
}
function ongoing (r) {
  return !['won', 'lost', 'done', 'cancelled', 'deed'].includes(r.stage)
}
function due (r) {
  return ongoing(r) && r.date <= today()
}
const alerts = computed(() => [
  { kind: 'task', title: tr('À traiter aujourd’hui ou en retard', 'Due or overdue') },
  { kind: 'mandate', title: tr('Échéance sous 90 jours', 'Ending within 90 days') },
  { kind: 'candidate', title: tr('Nouvelles candidatures', 'New applications') },
  ...['prospect', 'intervention', 'viewing', 'sale'].map(kind => ({ kind, title: name(kind) + tr(' à traiter', ' due') }))
].filter(item => tabs.value.includes(item.kind)).map(item => ({ ...item, count: byKind(item.kind).filter(priority[item.kind]).length })).filter(item => item.count))
function focus (kind) {
  alertKind.value = alertKind.value === kind ? null : kind
  person.value = null
  search.value = ''
  tab.value = kind
}
const tabs = computed(() => props.section === 'management' ? ['mandate', 'intervention', 'contact', 'message'] : ['task', 'contact', ...(props.office.agent ? [] : ['message']), ...(active('management') || active('sales') || active('letting') ? ['prospect'] : []),
  ...(props.section !== 'commercial' && active('management') && !props.office.agent ? ['mandate', 'intervention'] : []),
  ...(active('letting') ? ['listing', 'candidate', 'viewing'] : []), ...(active('sales') ? ['sale'] : [])])
const assigned = computed(() => ['task', 'prospect', 'intervention', 'viewing', 'sale'].includes(tab.value))
const rental = computed(() => !props.office.agent && props.office.entities.some(e => e.id === condo.value && e.type === 'sci'))
const needsProperty = computed(() => ['mandate', 'listing', 'intervention'].includes(tab.value))
const matches = r => !condo.value || r.condo === condo.value
const properties = computed(() => data.value?.properties.filter(matches) || [])
const rows = computed(() => data.value?.rows.filter(matches) || [])
const byKind = k => rows.value.filter(r => r.kind === k && (!mine.value || r.person === props.office.members.find(m => m.owner)?.id))
watch(mine, () => {
  person.value = alertKind.value = tradeId.value = null
  search.value = ''
})
const metrics = computed(() => {
  const mandates = byKind('mandate')
  const sales = byKind('sale')
  const listings = byKind('listing').filter(r => r.stage === 'open')
  const date = today()
  const current = new Map(mandates.filter(m => m.date <= date && m.end >= date).map(m => [m.property, m.basisPoints]))
  const occupied = new Set((data.value.rentals || []).filter(r => r.startdate?.slice(0, 10) <= date && (!r.enddate || r.enddate.slice(0, 10) >= date)).map(r => r.property))
  const days = listings.map(l => Math.max(0, Date.now() - Date.parse(l.at)) / 86400000).filter(Number.isFinite)
  return {
    active: current.size,
    available: sales.filter(r => r.saleAvailable).length,
    inFeed: sales.filter(r => r.salePublished).length,
    expired: sales.filter(r => r.saleExpired).length,
    withoutLease: [...current.keys()].filter(property => !occupied.has(property)).length,
    billed: mandates.reduce((n, m) => n + (m.billed || 0), 0),
    margin: mandates.reduce((n, m) => n + (m.balance?.margin || 0), 0),
    estimate: listings.reduce((n, l) => n + Math.round(l.rent * (current.get(l.property) || 0) / 10000), 0),
    accepted: byKind('candidate').filter(r => r.stage === 'accepted').length,
    age: days.length ? Math.round(days.reduce((n, d) => n + d, 0) / days.length) : '—',
    published: listings.filter(l => [...new Map(l.publications?.map(p => [p.provider, p.published])).values()].some(Boolean)).length,
    open: listings.length
  }
})
const workload = computed(() => {
  const counts = new Map()
  for (const r of byKind(tab.value)) {
    if (!ongoing(r)) continue
    if (!counts.has(r.person)) counts.set(r.person, { open: 0, late: 0 })
    const item = counts.get(r.person)
    item.open++
    if (r.date < today()) item.late++
  }
  return props.office.members.filter(m => counts.has(m.id)).map(m => ({ ...m, ...counts.get(m.id) }))
})
const lookup = computed(() => new Map([...rows.value, ...properties.value].map(r => [r._id, r.label])))
function describe (r) {
  return [r.saleExpired && tr('Mandat expiré', 'Expired mandate'), r.contract?.number, props.office.entities.find(e => e.id === r.condo)?.name, lookup.value.get(r.contact), lookup.value.get(r.listing), lookup.value.get(r.property),
    props.office.members.find(m => m.id === r.person)?.name, r.email, r.phone, r.rent && money(r.rent), !r.balance && when(r.date || r.at), r.time,
    r.duration && r.duration + ' min', r.accountLinked && tr('Compte Syncoop lié', 'Linked Syncoop account'),
    r.publicBooking && !r.emailVerified && tr('Email non vérifié', 'Unverified email'), r.origin, r.amount && money(r.amount), r.kind === 'message' && (r.incoming ? '←' : '→')].filter(Boolean).join(' · ')
}
const shown = computed(() => byKind(tab.value)
  .filter(r => !onlyOpen.value || r.kind !== 'task' || r.stage === 'open')
  .filter(r => (!person.value || !assigned.value || r.person === person.value) && (alertKind.value !== r.kind || priority[r.kind](r)))
  .filter(r => [r.label, describe(r), r.note].join(' ').toLowerCase().includes(search.value?.toLowerCase() || ''))
  .sort((a, b) => assigned.value ? (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')) : b.at.localeCompare(a.at)))
const visitListing = ref(null)
const personSlot = ref()
const dateSlot = ref('')
const timeSlot = ref('')
function slots (revoke) {
  const listing = visitListing.value._id
  if (revoke && !window.confirm(tr('Révoquer ce lien ? Les réservations sont conservées.', 'Revoke link? Existing bookings will be kept.'))) return
  run(async () => {
    const action = revoke ? { kind: 'revokeSlots', data: { listing } } : {
      kind: 'openSlot', data: { listing, person: personSlot.value, date: dateSlot.value, time: timeSlot.value }
    }
    await api.agency(props.hoa, [action])
    await load()
    visitListing.value = data.value.rows.find(r => r._id === listing)
    timeSlot.value = ''
  })
}
const period = ref(new Date().toISOString().slice(0, 7))
const processed = ref('')
async function processPeriod () {
  if (!window.confirm(tr('Lancer les traitements activés sur tous les dossiers du mois, y compris les avis sur le portail ?', 'Run enabled routines for all files this month, including portal notices?'))) return
  processed.value = ''
  const result = await api.agencyAutomation(props.hoa, period.value)
  processed.value = [period.value, tr('Quittances', 'Receipts') + ' ' + result.receipts, tr('Avis', 'Notices') + ' ' + result.reports,
    tr('Tâches', 'Tasks') + ' ' + (result.renewals + result.arrears)].join(' · ')
  await load()
}
async function run (fn) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await fn() } catch (e) { error.value = e.response?.data?.message || label('error') } finally { busy.value = false }
}
async function load () {
  data.value = await api.agency(props.hoa)
  if (!alerts.value.some(item => item.kind === alertKind.value)) alertKind.value = null
}
function edit (kind, initial) {
  error.value = ''
  const mandate = rows.value.find(r => r._id === initial.mandate)
  const leases = kind === 'receipt' ? data.value.rentals.filter(l => l.condo === mandate.condo && l.property === mandate.property)
    .map(l => ({ value: l._id, title: [when(l.startdate), ...l.tenants.map(t => t.email), l._id.slice(-6)].filter(Boolean).join(' · ') })) : []
  const original = kind === 'reverse' && data.value.movements.find(e => e._id === initial.original)
  const open = (payments = []) => {
    form.value = { kind, initial: { ...initial }, leases, linked: !!original?.lease, matched: !!original?.matched, payments }
  }
  if (leases.length) return run(async () => open(await api.agencyRents(props.hoa, initial.mandate)))
  open()
}
function create () {
  edit(tab.value, tab.value === 'candidate' ? {} : { condo: condo.value })
}
function save (batch) {
  run(async () => {
    await api.agency(props.hoa, batch)
    form.value = null
    importing.value = false
    book.value = {}
    lines.value = []
    if (batch[0].kind === 'settings') emit('refresh')
    else await load()
  })
}
function previewBook () {
  const target = condo.value
  const agency = props.hoa
  const credentials = book.value
  book.value = {}
  lines.value = []
  run(async () => {
    const result = await api.previewBook(agency, target, credentials)
    if (agency === props.hoa && target === condo.value && tab.value === 'contact') lines.value = result
  })
}
function preview (file) {
  lines.value = []
  const target = condo.value
  const kind = importKind.value
  if (file) run(async () => {
    const result = await api.agencyPreview(props.hoa, target, file, kind)
    if (target === condo.value && kind === importKind.value) lines.value = result
  })
}
function matchingLeases (r) {
  return data.value.rentals.filter(l => l.condo === r.condo && l.tenants.some(t => t.email?.trim().toLowerCase() === r.email) &&
    !rows.value.some(g => g.kind === 'tenant' && g.contact === r._id && g.lease === l._id))
}
function shareLease (r, lease) {
  if (window.confirm(r.label + ' · ' + tr('Partager le solde du bail et les quittances sur ce portail ?', 'Share this lease balance and receipts in this portal?'))) {
    save([{ kind: 'tenant', data: { condo: r.condo, lease: lease._id, contact: r._id } }])
  }
}
function invite (r, revoke) {
  if (!window.confirm(r.label + ' · ' + tr('Remplacer ou révoquer l’accès au portail et aux comptes rendus liés ?', 'Replace or revoke access to this portal and linked statements?'))) return
  run(async () => {
    const result = await api.agencyInvite(props.hoa, { contact: r._id, revoke })
    token.value = result.token || ''
    await load()
  })
}
watch([tab, condo], ([kind, entity], [, previous]) => {
  book.value = {}
  if (kind !== 'task') onlyOpen.value = false
  importing.value = false
  if (entity !== previous || kind !== alertKind.value) alertKind.value = null
  lines.value = []
  token.value = ''
  search.value = ''
})
watch(() => props.office, () => {
  if (!tabs.value.includes(tab.value)) tab.value = 'task'
  run(load)
})
onMounted(() => run(load))
</script>
