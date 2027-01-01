<template>
  <v-dialog v-model="open" max-width="1140">
    <template #activator="{ props }"><v-btn v-bind="props">{{ tr('Préparer les honoraires', 'Review fees') }}</v-btn></template>
    <v-card :loading="busy" :title="tr('Préparation de la facturation', 'Billing preparation') + ' · ' + month">
      <v-card-text>
        <v-alert v-if="error" type="warning">{{ error }}</v-alert>
        <template v-else-if="!busy">
          <v-alert v-if="notice" type="info" class="mb-3">{{ notice }}</v-alert>
          <p>{{ tr('Montants du mois par mandat. Le reste à prélever est cumulé à fin de mois. Facturation après clôture, avec TVA positive. Particulier : PDF local. Professionnel : envoi à la plateforme.', 'Monthly amounts by mandate. Outstanding fees are cumulative at month end. Invoice closed periods with positive VAT. Individuals get a local PDF. Business invoices go to the platform.') }}</p>
          <v-alert v-if="rows.some(r => r.net === null)" type="warning" variant="tonal" class="my-3">
            {{ tr('Ventilation HT et TVA inconnue pour certains mandats. Vérifiez les taux avant facturation.', 'Missing VAT breakdown for some mandates. Check rates before invoicing.') }}
          </v-alert>
          <v-table density="compact" fixed-header max-height="480">
            <thead><tr><th v-for="header in headers" :key="header">{{ header }}</th></tr></thead>
            <tbody>
              <tr v-for="r in rows" :key="r.mandate">
                <td>{{ names.get(r.mandate) }}</td><td>{{ status(r) }}</td>
                <td v-for="field in amounts" :key="field" class="text-no-wrap">{{ display(r[field]) }}</td>
                <td>
                  <template v-if="r.invoice">
                    <span v-if="r.invoice.state === 'missing'">{{ tr('Réservation sans facture disponible', 'Reserved invoice unavailable') }}</span>
                    <span v-else>{{ r.invoice.number }} · {{ t('einvoice.states.' + r.invoice.state) }}</span>
                    <div class="text-no-wrap">{{ tr('Rapproché', 'Matched') }} · {{ money(matched(r)) }}</div>
                    <v-btn v-if="owner && r.invoice.state === 'issued'" size="small" @click="download(r.invoice)">PDF</v-btn>
                    <template v-if="owner">
                      <v-btn v-if="available(r).length" size="small" @click="match(r, 'link')">{{ tr('Rapprocher', 'Match') }}</v-btn>
                      <v-btn v-if="r.invoice.matches.length" size="small" variant="text" @click="match(r, 'unlink')">{{ tr('Détacher', 'Unlink') }}</v-btn>
                    </template>
                  </template>
                  <template v-else-if="owner && r.billable">
                    <v-btn size="small" @click="issue(r)">{{ tr('Facturer', 'Invoice') }}</v-btn>
                    <v-btn size="small" @click="issue(r, true)">{{ tr('Particulier · PDF', 'Individual · PDF') }}</v-btn>
                  </template>
                  <span v-else-if="!r.billable && r.closed && r.fees > 0">{{ tr('Vérifier la TVA et les arrondis', 'Check VAT and rounding') }}</span>
                </td>
              </tr>
              <tr class="font-weight-bold">
                <td colspan="2">Total · {{ rows.length }}</td>
                <td v-for="field in amounts" :key="field" class="text-no-wrap">{{ display(total(field)) }}</td><td />
              </tr>
            </tbody>
          </v-table>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-btn @click="open = false">{{ tr('Fermer', 'Close') }}</v-btn>
        <v-btn :disabled="busy || !rows.length" @click="exportRows">{{ tr('Exporter en centimes', 'Export in cents') }} · CSV</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
  <FormDialog ref="dialog" />
</template>
<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import FormDialog from '@/components/FormDialog.vue'
import { feeFields } from '../Condominium/feeFields'
import ConnectorService from '@/services/ConnectorService'
import api from '@/services/HOAService'
import { csv } from './officeText'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, mandates: Array, month: String, owner: Boolean, movements: Array })
const { tr, money, label } = useAgency()
const { t } = useI18n()
const dialog = ref()
const notice = ref('')
const open = ref(false)
const busy = ref(false)
const error = ref('')
const results = ref([])
const names = computed(() => new Map(props.mandates.map(m => [m._id, m.label])))
const rows = computed(() => results.value.filter(r => names.value.has(r.mandate)))
const amounts = ['net', 'vat', 'fees', 'collected', 'outstanding', 'costs', 'margin']
const headers = computed(() => [tr('Mandat', 'Mandate'), tr('Période', 'Period'), tr('HT', 'Net'), tr('TVA', 'VAT'), tr('TTC', 'Gross'),
  tr('Prélevé', 'Collected'), tr('Reste à prélever', 'Outstanding'), tr('Coûts', 'Costs'), tr('Marge indicative', 'Indicative margin'), tr('Facture', 'Invoice')])
const status = r => r.closed ? tr('Clôturée', 'Closed') : tr('Ouverte', 'Open')
const display = value => value === null ? '—' : money(value)
const total = field => rows.value.some(r => r[field] === null) ? null : rows.value.reduce((sum, r) => sum + r[field], 0)
const matched = r => r.invoice.matches.reduce((sum, m) => sum + m.amount, 0)
const collections = computed(() => {
  const reversed = new Set(props.movements.map(m => m.original))
  return props.movements.filter(m => m.kind === 'collect' && !reversed.has(m._id))
})
function available (r) {
  return collections.value.filter(m => m.mandate === r.mandate && r.available?.includes(m._id))
}
function match (r, action) {
  const items = (action === 'link' ? available(r) : collections.value.filter(m => r.invoice.matches.some(a => a.collection === m._id)))
    .map(m => ({ value: m._id, label: [m.date, m.label, money(m.amount)].join(' · ') }))
  dialog.value.open({
    title: r.invoice.number + ' · ' + names.value.get(r.mandate),
    button: action === 'link' ? tr('Rapprocher', 'Match') : tr('Détacher', 'Unlink'),
    fields: [{ key: 'collection', label: tr('Prélèvement', 'Collection'), type: 'select', required: true, items }],
    save: ({ collection }) => api.office(props.hoa, '/agency', [{ kind: 'matchFee', data: { mandate: r.mandate, invoice: r.invoice._id, collection, action } }]),
    saved: () => load()
  })
}
function download (invoice) {
  return ConnectorService.save(null, '/einvoices/' + invoice._id + '/file', 'Facture-' + invoice._id + '.pdf', 'application/pdf', props.hoa)
}
function issue (r, individual = false) {
  const confirm = individual ? tr('Émission définitive du PDF sans envoi. Vérifiez le destinataire et le numéro.', 'Issue a final PDF without sending. Check recipient and number.') : t('einvoice.fee.confirm')
  dialog.value.open({
    title: t('einvoice.fee.new'),
    text: [names.value.get(r.mandate), r.month, money(r.net) + ' HT', money(r.vat) + ' TVA', money(r.fees) + ' TTC'].join(' · ') + '\n' + confirm,
    button: individual ? tr('Émettre le PDF', 'Issue PDF') : t('einvoice.fee.send'),
    values: { address: { country: 'FR' } },
    fields: feeFields(t, true).filter(f => !individual || f.key !== 'siren'),
    save: values => api.office(props.hoa, '/agency/fees/' + r.month + '/' + r.mandate, { ...values, individual, fees: r.fees }),
    saved: result => load([result.test && t('connector.test'), result.number, t('einvoice.states.' + result.state)].filter(Boolean).join(' · '))
  })
}
function exportRows () {
  csv([['Mois', ...headers.value, tr('Rapproché', 'Matched')], ...rows.value.map(r => [r.month, names.value.get(r.mandate), status(r), ...amounts.map(field => r[field]), r.invoice?.number, r.invoice && matched(r)])])
}
watch(open, visible => { if (visible) load() })
async function load (message = '') {
  if (busy.value) return
  notice.value = message
  busy.value = true
  results.value = []
  error.value = ''
  try { results.value = await api.office(props.hoa, '/agency/fees/' + props.month) }
  catch { error.value = label('error') } finally { busy.value = false }
}
</script>
