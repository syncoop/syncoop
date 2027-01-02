<template>
  <v-dialog :model-value="true" max-width="820" @update:model-value="emit('close')">
    <v-card>
      <v-card-title class="text-wrap">{{ record.label }} · {{ name(record.kind) }}</v-card-title>
      <v-card-text>
        <p v-if="record.contract">{{ record.contract.number }} · {{ word(record.contract.mandateType) }} · {{ record.contract.date }} – {{ record.contract.end }}</p>
        <p v-if="record.kind === 'sale'">{{ name(record.stage) }} · {{ money(record.amount) }} · {{ tr('Commission TTC', 'Gross commission') }} {{ record.commission == null ? '—' : money(record.commission) }}</p>
        <v-alert v-if="record.saleExpired" type="warning" class="my-2">{{ tr('Mandat expiré. Le bien est exclu du flux de vente et des suggestions aux prospects.', 'Expired mandate. This property is excluded from the sales feed and lead suggestions.') }}</v-alert>
        <p v-if="record.advert">{{ record.salePublished ? tr('Dans le flux de vente', 'In the sales feed') : tr('Annonce enregistrée hors flux', 'Saved advert outside the feed') }} · {{ record.advert.title }}</p>
        <p v-if="record.criteria">{{ word(record.criteria.intent) }} · {{ money(record.criteria.amount) }}</p>
        <p v-if="home">{{ home.city }} · {{ home.area }} m² · {{ home.rooms }} {{ tr('pièces', 'rooms') }}</p>
        <p v-for="match in matches" :key="match._id">{{ tr('Bien compatible', 'Match') }} · {{ match.label }} · {{ money(match.amount ?? match.rent) }}</p>
        <p v-for="(offer, i) in record.offers" :key="i">#{{ i + 1 }} · {{ lookup(offer.contact) }} · {{ money(offer.amount) }} · {{ offer.date }} – {{ offer.end }} · {{ word(offer.state) }}</p>
        <p v-if="record.agreement">{{ word(record.agreement.form) }} · {{ record.agreement.notary }} · {{ record.agreement.date }} – {{ record.agreement.end }}</p>
        <p v-for="(c, i) in record.conditions" :key="i">{{ c.label }} · {{ c.date }} · {{ word(c.state) }}</p>
        <p v-if="record.finance">{{ tr('Financement', 'Financing') }} · {{ word(record.finance.result) }}</p>
        <p v-if="record.tariff">{{ record.tariff.rate / 100 }} % ≤ {{ money(record.tariff.threshold) }} · {{ record.tariff.upperRate / 100 }} % {{ tr('au-delà', 'above') }}</p>
        <p v-for="s in record.splits" :key="s.beneficiary">{{ lookup(s.beneficiary) }} · {{ s.rate / 100 }} % · {{ s.invoice?.number }} · {{ tr('Réglé', 'Paid') }} {{ money(s.paid || 0) }} / {{ money(due(s)) }}</p>
        <p v-if="office.owner && record.splits?.length">{{ tr('Part réseau', 'Network share') }} · {{ money(record.commission - record.splits.reduce((n, s) => n + due(s), 0)) }}</p>
        <div class="d-flex flex-wrap ga-2 my-4">
          <v-btn v-for="key in actions" :key="key" variant="tonal" size="small" @click="open(key)">{{ word(key) }}</v-btn>
        </div>
        <v-alert v-if="receipt" type="info">{{ receipt }}</v-alert>
        <v-divider />
        <div v-for="{ event, index } in history" :key="index" class="my-2">
          <strong>{{ word(event.action) }}</strong> · {{ event.date || event.at.slice(0, 10) }}
          {{ event.label || event.number }} {{ event.amount && money(event.amount) }} {{ word(event.result) }}
          <p>{{ event.note }}</p>
          <div v-if="event.action === 'visit' && !office.agent && office.write && !office.example">
            <v-btn size="small" variant="tonal" :disabled="busyVisit" @click="follow(index, 'signature')">{{ tr('Document et signature', 'Document and signature') }}</v-btn>
            <p v-if="event.sentReport">{{ tr('Compte rendu transmis le', 'Report shared on') }} {{ new Date(event.sentReport.at).toLocaleDateString() }}</p>
            <details v-else-if="recipient(event)?.reader">
              <summary class="cursor-pointer">{{ tr('Compte rendu au propriétaire', 'Owner report') }} · {{ recipient(event).label }}</summary>
              <v-textarea v-model.trim="reports[index]" rows="3" maxlength="3000" :label="tr('Texte à transmettre sans note interne', 'Client report without private notes')" />
              <v-btn :disabled="busyVisit || !reports[index]" @click="follow(index, 'report', recipient(event)._id)">{{ tr('Envoyer sur le portail', 'Send to portal') }}</v-btn>
            </details>
            <p v-else>{{ tr('Compte rendu disponible avec un vendeur ou bailleur lié au portail.', 'Link the seller or landlord to the portal to send a report.') }}</p>
          </div>
          <v-btn v-if="event.action === 'visit' && !office.example" size="small" variant="text" @click="emit('report', index)">{{ tr('Bon de visite PDF', 'Visit report PDF') }}</v-btn>
        </div>
      </v-card-text>
      <v-card-actions><v-spacer /><v-btn @click="emit('close')">{{ tr('Fermer', 'Close') }}</v-btn></v-card-actions>
    </v-card>
    <FormDialog ref="dialog" />
  </v-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import UIService from '@/services/UIService'
import api from '@/services/HOAService'
import FormDialog from '@/components/FormDialog.vue'
import { today } from './officeText'
import { useAgency } from './agency'

const props = defineProps({ hoa: String, record: Object, rows: Array, properties: Array, office: Object, data: Object })
const emit = defineEmits(['close', 'refresh', 'report'])
const { tr, money, name } = useAgency()
const dialog = ref()
const receipt = ref()
const router = useRouter()
const reports = ref({})
const busyVisit = ref(false)
function recipient (event) {
  const target = props.rows.find(r => r._id === event.target)
  if (!target) return
  const source = target.kind === 'sale' ? target : props.rows.find(r => r.kind === 'mandate' &&
    r.condo === target.condo && r.property === target.property && r.date <= event.date && r.end >= event.date)
  return props.rows.find(r => r.kind === 'contact' && r._id === source?.contact)
}
async function follow (index, action, contact) {
  busyVisit.value = true
  try {
    const result = await api.office(props.hoa, '/agency/trade/' + props.record._id + '/visit/' + index,
      { action, contact, text: reports.value[index] })
    if (result.document) {
      emit('close')
      router.push('/condominium/' + props.record.condo + '/document/' + result.document + '?sign=1')
    } else emit('refresh')
  } catch (error) { UIService.showRestError(error) } finally { busyVisit.value = false }
}
const home = computed(() => props.record.home || props.record.criteria)
const matches = computed(() => props.rows.filter(r => props.record.matches?.includes(r._id)))
const history = computed(() => (props.record.events || []).map((event, index) => ({ event, index })).reverse())
const lookup = id => props.rows.find(r => r._id === id)?.label || props.office.members.find(m => m.id === id)?.name || '—'
const due = split => Math.floor(props.record.commission * split.rate / 10000)
const words = {
  delegate: 'Attribuer', submit: 'Transmettre au réseau', respond: 'Répondre', criteria: 'Critères', describe: 'Décrire le bien',
  valuation: 'Estimation', follow: 'Relance', propose: 'Proposition', visit: 'Visite effectuée', contract: 'Enregistrer un mandat',
  terminate: 'Résiliation', offer: 'Offre', counter: 'Contre-offre', decide: 'Décision', condition: 'Condition suspensive',
  resolve: 'Statuer sur la condition', agreement: 'Avant-contrat signé', finance: 'Financement', deed: 'Acte signé',
  tariff: 'Barème progressif', share: 'Répartir', unshare: 'Retirer une part', invoice: 'Facture reçue', payment: 'Règlement reçu par le bénéficiaire',
  issue: 'Envoyer ma facture au réseau', publish: 'Publier dans le flux de vente', withdraw: 'Retirer du flux', archive: 'Archiver',
  date: 'Date', end: 'Échéance', note: 'Commentaire', number: 'Référence', amount: 'Montant (€)', person: 'Responsable',
  result: 'Résultat', intent: 'Projet', city: 'Ville', rooms: 'Pièces', area: 'Surface (m²)', target: 'Bien proposé',
  property: 'Bien', mandateType: 'Type de mandat', contact: 'Acquéreur', index: 'Élément', label: 'Libellé', form: 'Type',
  notary: 'Notaire', rate: 'Taux (%)', upperRate: 'Taux au-delà du seuil (%)', threshold: 'Seuil (€)', role: 'Rôle',
  beneficiary: 'Bénéficiaire', issuer: 'Organisation émettrice', duedate: 'Échéance', vatRate: 'TVA (%)', title: 'Titre',
  postalCode: 'Code postal', payer: 'Honoraires à la charge de', buyer: 'Acquéreur', seller: 'Vendeur', exclusive: 'Exclusif',
  buy: 'Acheter', rent: 'Louer', sell: 'Vendre', let: 'Mettre en location', agent: 'Mandataire', referrer: 'Apporteur',
  approved: 'Validé', returned: 'À reprendre', pending: 'En attente', accepted: 'Acceptée', rejected: 'Refusée', withdrawn: 'Retirée',
  countered: 'Contre-offre', superseded: 'Remplacée', met: 'Levée', failed: 'Non réalisée', promise: 'Promesse', compromise: 'Compromis',
  cash: 'Comptant', denied: 'Refusé'
}
function word (key) {
  if (!key) return ''
  const en = key.replace(/([A-Z])/g, ' $1').toLowerCase()
  const label = en[0].toUpperCase() + en.slice(1)
  return tr(words[key] || label, key === 'issue' ? 'Send invoice to network' : label)
}
const actions = computed(() => {
  const { record: r, office, data } = props
  if (!office.write || r.archived) return []
  const list = []
  const unpaid = (r.splits || []).filter(s => due(s) > (s.paid || 0))
  if (r.kind === 'sale' && ['deed', 'lost'].includes(r.stage)) {
    if (r.deed) {
      if (office.owner && unpaid.some(s => !s.invoice)) list.push('invoice')
      if (office.owner && unpaid.some(s => s.invoice)) list.push('payment')
      if (!office.owner && unpaid.some(s => !s.invoice) && data.issuers?.length) list.push('issue')
    }
    if (office.owner && (!r.deed || !unpaid.length)) list.push('archive')
    return list
  }
  if (office.owner) list.push('delegate')
  if (r.handoff !== 'pending') list.push('submit')
  else if (office.owner) list.push('respond')
  if (['prospect', 'sale', 'task'].includes(r.kind)) list.push('follow')
  if (['prospect', 'sale'].includes(r.kind)) list.push('valuation')
  if (r.kind === 'prospect') {
    list.push('criteria')
    if (['buy', 'rent'].includes(r.criteria?.intent)) list.push('propose', 'visit')
  }
  if (!r.advert && ['listing', 'sale'].includes(r.kind)) list.push('describe')
  if (r.kind !== 'sale') return list
  if (r.saleAvailable) list.push('offer')
  if (!office.owner) return list
  if (!r.contract) list.push('contract')
  else if (!r.agreement) list.push('terminate')
  if (!r.advert && !r.agreement) list.push('tariff')
  if (r.commission) list.push('share')
  if (r.splits?.length) list.push('unshare')
  if (r.advert) list.push('withdraw')
  else if (list.includes('offer') && r.home && data.saleExport && r.commission != null) list.push('publish')
  if (r.saleAvailable && r.offers?.some(o => o.state === 'pending')) list.push('counter', 'decide')
  if (r.accepted) {
    list.push('condition', 'finance', r.agreement ? 'deed' : 'agreement')
    if (r.conditions?.some(c => c.state === 'pending')) list.push('resolve')
  }
  return list
})

const fields = {
  delegate: 'person', submit: 'note', respond: 'result note', criteria: 'intent city rooms area amount',
  describe: 'city rooms area', valuation: 'date amount note', follow: 'date note', propose: 'target date note', visit: 'target date note',
  contract: 'number property mandateType date end', terminate: 'date note', offer: 'contact amount date end',
  counter: 'index amount date end', decide: 'index result date', condition: 'label date', resolve: 'index result date',
  agreement: 'form notary date end', finance: 'result date', deed: 'number date', tariff: 'rate threshold upperRate',
  share: 'role beneficiary rate', unshare: 'beneficiary', invoice: 'beneficiary number date amount', payment: 'beneficiary number date amount',
  issue: 'issuer number duedate vatRate', publish: 'title description postalCode payer'
}
const results = { respond: 'approved returned', decide: 'accepted rejected withdrawn', resolve: 'met failed', finance: 'cash pending approved denied' }
const scaled = ['amount', 'rate', 'threshold', 'upperRate', 'vatRate']
function open (action) {
  const { record: r, rows, properties, office, data, hoa } = props
  const version = r.version || 0
  const keys = fields[action]?.split(' ') || []
  const options = text => text?.split(' ').map(value => ({ value, label: word(value) }))
  const items = rows => rows.map(row => ({ value: row._id || row.id, label: row.label || row.name }))
  const contacts = rows.filter(row => row.kind === 'contact')
  const targets = rows.filter(row => r.criteria?.intent === 'buy'
    ? row.saleAvailable
    : row.kind === 'listing' && row.stage === 'open')
  const shares = (r.splits || []).filter(s => action === 'unshare' || (due(s) > (s.paid || 0) && !!s.invoice === (action === 'payment')))
  const choices = {
    intent: options('buy rent sell let'), person: items(office.members), property: items(properties), contact: items(contacts.filter(c => c._id !== r.contact)),
    result: options(results[action]), role: options('agent referrer'), form: options('promise compromise'),
    issuer: items(data.issuers || []), mandateType: options('simple exclusive'), payer: options('buyer seller'),
    target: items(targets).map(t => ({ ...t, label: (r.matches?.includes(t.value) ? '✓ ' : '') + t.label })),
    index: (action === 'resolve' ? r.conditions : r.offers)?.flatMap((o, value) => o.state === 'pending'
      ? [{ value, label: '#' + (value + 1) + ' · ' + (o.label || lookup(o.contact) + ' · ' + money(o.amount)) }] : [])
  }
  function field (key, values) {
    let list = choices[key]
    if (key === 'beneficiary') {
      list = action === 'share' ? items(values.role === 'agent' ? office.members.filter(m => !m.owner && !m.accountant &&
        !office.profiles?.some(p => p.user === m.id && p.job === 'salesperson')) : contacts)
        : shares.map(s => ({ value: s.beneficiary, label: lookup(s.beneficiary) + ' · ' + money(due(s) - (s.paid || 0)) }))
    }
    const type = list ? 'select' : ['date', 'end', 'duedate'].includes(key) ? 'date'
      : ['note', 'description'].includes(key) ? 'textarea' : scaled.includes(key) || ['rooms', 'area'].includes(key) ? 'number' : 'text'
    return { key, label: word(key), type, items: list, required: true }
  }
  const defaults = { date: today(), role: 'agent', vatRate: 20, ...(action === 'criteria' ? r.criteria : r.home) }
  if (defaults.amount) defaults.amount /= 100
  const gross = action === 'issue' ? due(shares[0]) : r.amount
  dialog.value.open({
    title: word(action), button: word(action),
    text: action === 'issue' ? tr('Envoi effectif au réseau, TTC', 'Send to network, gross') + ' · ' + money(gross)
      : action === 'publish' ? [r.home.city, money(gross), money(r.commission)].join(' · ') : r.label,
    values: Object.fromEntries(keys.filter(k => defaults[k] != null).map(k => [k, defaults[k]])),
    fields: values => keys.map(k => field(k, values)),
    save: values => {
      for (const key of keys) {
        if (scaled.includes(key)) values[key] = Math.round(Number(values[key]) * 100)
        if (['area', 'rooms'].includes(key)) values[key] = Number(values[key])
      }
      if (action === 'issue') return api.commissionInvoice(hoa, r._id, { ...values, version, amount: gross })
      if (action === 'publish') Object.assign(values, { transaction: 'sale', amount: gross, commission: r.commission })
      return api.agencyTrade(hoa, { record: r._id, version, action, ...values })
    },
    saved: result => {
      if (action === 'issue') receipt.value = [result.number, result.test ? tr('Test', 'Test') : '', result.state].filter(Boolean).join(' · ')
      emit('refresh')
    }
  })
}
</script>
