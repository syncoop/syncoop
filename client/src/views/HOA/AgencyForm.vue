<template>
  <v-dialog :model-value="true" max-width="560" @update:model-value="emit('close')">
    <v-card :title="name(kind)">
      <form @submit.prevent="submit">
        <v-card-text>
          <v-alert v-if="error" type="warning" class="mb-3">{{ error }}</v-alert>
          <v-alert v-if="kind === 'term'" type="info" variant="tonal" class="mb-3">{{ tr('Saisir la date de fin convenue et le motif. Cette modification ne signe aucun avenant.', 'Enter the agreed end date and reason. This does not sign an amendment.') }}</v-alert>
          <v-alert v-else-if="kind === 'serviceFee'" class="mb-3" type="info" variant="tonal">{{ tr('Le montant TTC sera déduit du disponible. Le libellé apparaîtra sur le compte rendu du bailleur.', 'The gross amount reduces available funds. The label appears on the landlord statement.') }}</v-alert>
          <v-alert v-else-if="initial.mandate" class="mb-3" type="info" variant="tonal">{{ tr('Saisie manuelle du journal. Aucun ordre bancaire ne sera envoyé.', 'Manual entry. No bank transfer will be sent.') }}</v-alert>
          <v-alert v-if="kind === 'message'" class="mb-3" type="info">{{ tr('Message visible sur le portail client', 'Visible in the client portal') }}</v-alert>
          <v-checkbox v-if="kind === 'message'" v-model="draft.requestFile" :label="tr('Demander un justificatif sur le portail', 'Request a document through the portal')" />
          <v-autocomplete v-if="payments.length" v-model="draft.operation" clearable :items="available" @update:model-value="match"
            :label="tr('Rapprocher un loyer déjà enregistré', 'Match a recorded rent')"
            :hint="tr('Uniquement pour les fonds reçus par l’agence.', 'Only for funds received by the agency.')" persistent-hint class="mb-3" />
          <v-autocomplete v-if="leases.length && !draft.operation" v-model="draft.lease" clearable :items="leases"
            :label="tr('Enregistrer aussi le paiement sur le bail (facultatif)', 'Also record payment on lease (optional)')"
            :hint="tr('Laisser vide si le loyer est déjà enregistré.', 'Leave blank if rent has already been recorded.')" persistent-hint class="mb-3" />
          <v-alert v-if="matched" type="info">{{ tr('Le rapprochement sera annulé. Le paiement du bail sera conservé.', 'This will unlink the payment and keep it on the lease.') }}</v-alert>
          <v-alert v-else-if="linked" type="warning">{{ tr('Cette extourne annulera aussi le paiement sur le bail.', 'This reversal will also offset the lease payment.') }}</v-alert>
          <template v-if="kind === 'settings'">
            <v-select v-model="draft.notices" multiple chips :items="noticeOptions" :label="tr('E-mails automatiques', 'Automatic emails')" />
            <v-textarea v-for="option in noticeOptions.filter(o => draft.notices?.includes(o.value))" :key="option.value" rows="2" maxlength="800" v-model.trim="templates[option.value]" :label="tr('Texte complémentaire', 'Additional text') + ' · ' + option.title" />
            <v-textarea v-if="draft.notices?.length" rows="2" maxlength="400" v-model.trim="draft.greeting" :label="tr('Introduction des e-mails', 'Email introduction')" />
          </template>
          <v-text-field v-if="kind === 'settings' && draft.activities?.includes('management')" v-model="draft.bankFrom" type="month" clearable :label="tr('Rapprochement obligatoire dès (facultatif)', 'Require reconciliation from (optional)')" />
          <v-select v-if="kind === 'settings' && draft.activities?.includes('management')" v-model="draft.automation" multiple chips clearable
            :items="automation" :label="tr('Traitements quotidiens facultatifs', 'Optional daily processing')" />
          <v-expansion-panels v-if="kind === 'settings' && draft.activities?.includes('letting')" class="mb-4">
            <v-expansion-panel :title="tr('Réservation publique de visites', 'Public viewing bookings')">
              <v-expansion-panel-text>
                <v-checkbox v-for="(label, option) in visitLabels" :key="option" v-model="visits[option]" hide-details :label="label" />
                <v-text-field v-model.number="visits.duration" required type="number" min="5" max="240" :label="tr('Durée des nouvelles visites (min)', 'New viewing duration (min)')" />
                <v-text-field v-model.number="visits.leadHours" required type="number" min="0" max="720" :label="tr('Délai minimum de réservation (h)', 'Minimum notice (hours)')" />
                <v-textarea v-model="questions" rows="3" :label="tr('Questions obligatoires, une par ligne (5 max.)', 'Required questions, one per line (max 5)')" />
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <template v-for="field in fields" :key="field">
            <v-autocomplete v-if="choices[field]" v-model="draft[field]" :label="name(field)" :items="choices[field]" :multiple="field === 'activities'" />
            <v-textarea v-else-if="field === 'note'" v-model.trim="draft.note" maxlength="3000" :required="kind === 'message'" rows="3" :label="name(field)" />
            <v-textarea v-else-if="field === 'clauses'" v-model.trim="draft.clauses" maxlength="30000" rows="5" :label="tr('Clauses du projet de mandat (facultatif)', 'Draft mandate clauses (optional)')" />
            <v-text-field v-else v-model.trim="draft[field]" :required="required(field)" :label="field === 'label' ? title : name(field)" :type="type(field)"
              :readonly="!!draft.operation && ['date', 'amount'].includes(field)" :step="numeric.includes(field) ? 0.01 : undefined" :min="minimum(field)" :max="['basisPoints', 'vatRate'].includes(field) ? 100 : undefined" />
          </template>
        </v-card-text>
        <v-card-actions>
          <v-btn @click="emit('close')">{{ tr('Fermer', 'Close') }}</v-btn>
          <v-btn type="submit" color="primary" :disabled="busy || fields.some(f => choices[f] && !draft[f]?.length)">{{ label('save') }}</v-btn>
        </v-card-actions>
      </form>
    </v-card>
  </v-dialog>
</template>
<script setup>
import { reactive, computed, ref } from 'vue'
import { clean, today, options } from './officeText'
import { useAgency, activities } from './agency'

const props = defineProps({ kind: String, initial: Object, office: Object, rows: Array, properties: Array, error: String, busy: Boolean, leases: Array, linked: Boolean, matched: Boolean, payments: Array })
const emit = defineEmits(['save', 'close'])
const { tr, name, label, when, money } = useAgency()
const available = computed(() => props.payments.map(p => ({
  value: p.operation, title: [when(p.date), money(p.amount), props.leases.find(l => l.value === p.lease)?.title, p.operation.slice(-6)].join(' · ')
})))
function match (id) {
  const payment = props.payments.find(p => p.operation === id)
  Object.assign(draft, { lease: payment?.lease, date: payment?.date || today(), amount: payment ? payment.amount / 100 : '', charges: 0 })
}
const kind = props.kind
const assignment = ['person', 'date', 'note']
const fields = {
  prospect: ['contact', 'label', 'origin', ...assignment],
  viewing: ['listing', 'contact', 'label', 'person', 'date', 'time', 'note'],
  intervention: ['property', 'contact', 'label', ...assignment],
  sale: ['contact', 'label', 'amount', ...assignment],
  settings: ['activities', 'brand', 'email', 'color'],
  contact: ['label', 'email', 'phone'],
  mandate: ['property', 'contact', 'label', 'date', 'end', 'basisPoints', 'vatRate', 'retention', 'clauses'],
  term: ['end', 'label'],
  message: ['contact', 'label', 'note'],
  listing: ['property', 'label', 'rent', 'note'],
  candidate: ['listing', 'contact', 'date'],
  task: ['label', 'person', 'date', 'time', 'note'],
  receipt: ['date', 'label', 'amount', 'charges'],
  serviceFee: ['date', 'label', 'serviceRef', 'amount'],
  ...Object.fromEntries(['collect', 'expense', 'cost', 'opening'].map(k => [k, ['date', 'label', 'amount']])),
  settle: ['date', 'label'], cancel: ['label'], reverse: ['date', 'label']
}[kind]
const automation = computed(() => [
  { value: 'receipts', title: tr('Quittances en GED hors envois du bail', 'File receipts unless sent by lease') },
  { value: 'reports', title: tr('Annoncer les comptes rendus clôturés sur le portail', 'Notify portal users about closed statements') },
  { value: 'arrears', title: tr('Tâches de suivi des retards', 'Arrears follow-up tasks') },
  { value: 'renewals', title: tr('Tâches à 60 jours des échéances de mandat', 'Mandate expiry tasks 60 days ahead') }
])
const numeric = ['rent', 'basisPoints', 'vatRate', 'retention', 'amount', 'charges']
const visits = reactive({ duration: 30, leadHours: 0, ...props.initial?.visits })
const questions = ref(visits.questions?.join('\n') || '')
const visitLabels = {
  splitName: tr('Séparer prénom et nom', 'Separate first and last names'),
  phone: tr('Exiger le téléphone', 'Require phone'),
  verify: tr('Vérifier l’adresse par code hors connexion', 'Verify email by code when signed out'),
  message: tr('Autoriser un message libre', 'Allow an optional message'),
  automatic: tr('Confirmer automatiquement', 'Automatically confirm bookings')
}
const noticeOptions = [
  ['messages', 'Messages du portail', 'Portal messages'], ['reports', 'Comptes rendus en PDF', 'PDF statements'],
  ['visits', 'Confirmations et annulations', 'Confirmations and cancellations'], ['reminders', 'Rappel de visite à 24 h', '24-hour reminder'],
  ['documents', 'Justificatif manquant à 7 jours', 'Missing document after 7 days']
].map(([value, fr, en]) => ({ value, title: tr(fr, en) }))
const templates = reactive({ ...props.initial.templates })
const draft = reactive({ ...(fields.includes('date') && { date: today() }), ...(kind === 'receipt' && { charges: 0 }), ...props.initial })
const title = ['receipt', 'expense', 'settle', 'collect'].includes(kind) ? name('reference') : kind === 'mandate' ? tr('Numéro de mandat', 'Mandate number') : name('label')
const required = f => !['phone', 'color', 'vatRate', 'retention'].includes(f) && (f !== 'time' || kind === 'viewing') && !(kind === 'settings' && f === 'email')
const type = f => numeric.includes(f) ? 'number' : f === 'end' ? 'date' : ['email', 'date', 'time', 'color'].includes(f) ? f : 'text'
const minimum = f => f === 'end' ? draft.date : numeric.includes(f) ? (['rent', 'amount'].includes(f) ? 0.01 : 0) : undefined
const choice = r => ({ title: [r.label, r.email].filter(Boolean).join(' · '), value: r._id })
const choices = computed(() => ({
  activities: options(activities, name),
  person: props.office.members.map(m => ({ title: m.name, value: m.id })),
  contact: props.rows.filter(r => r.kind === 'contact').map(choice),
  property: props.properties.map(choice),
  listing: props.rows.filter(r => r.kind === 'listing' && r.stage === 'open').map(choice)
}))
function submit () {
  const data = clean(draft)
  if (kind === 'settings') data.templates = clean(templates)
  if (kind === 'settings' && draft.activities.includes('letting')) {
    data.visits = { ...visits, questions: questions.value.split('\n').map(q => q.trim()).filter(Boolean) }
  }
  for (const field of numeric) {
    if (field in data) data[field] = Math.round(Number(data[field]) * 100)
  }
  emit('save', [{ kind, data }])
}
</script>
