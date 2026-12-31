<template>
  <div class="my-3">
    <v-btn variant="tonal" prepend-icon="mdi-file-document-edit-outline" :disabled="disabled" @click="open">
      {{ tr('Contrat de syndic', 'Management contract') }}
    </v-btn>
    <p v-if="disabled" class="text-body-small">{{ tr('Enregistrez le mandat avant de préparer le contrat.', 'Save the mandate before preparing the contract.') }}</p>
    <v-dialog v-model="opened" max-width="950" scrollable :persistent="busy">
      <v-card :loading="busy">
        <v-card-title>{{ tr('Contrat de syndic', 'Management contract') }} · {{ record.title }}</v-card-title>
        <v-card-text>
          <v-alert v-if="error" type="error" class="mb-3">{{ error }}</v-alert>
          <v-alert v-if="notice" type="success" class="mb-3">{{ notice }}</v-alert>
          <template v-if="data">
            <p><strong>{{ data.company }} · SIREN {{ data.siren }}</strong> · {{ data.model }}</p>
            <p>{{ when(record.date) }} — {{ when(record.end) }} · {{ euro(record.annual) }} HT · {{ euro(record.annual * (1 + record.rate / 100)) }} TTC / an · {{ record.visits }} visites</p>
            <v-alert variant="tonal" type="info" class="my-3">
              Projet pour une société exerçant en France. Vérifiez les mentions et joignez séparément la fiche d’information sur les prix et prestations.
              <a href="https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053191406" target="_blank" rel="noopener">Modèle réglementaire</a>
            </v-alert>
            <v-expansion-panels v-if="data.history.length" class="mb-3">
              <v-expansion-panel :title="tr('Versions archivées et dépôt signé', 'Archives and signed copies')">
                <v-expansion-panel-text>
                  <div v-for="doc in data.history" :key="doc._id" class="my-3">
                    <router-link :to="'/condominium/' + record.condo + '/document/' + doc._id">{{ doc.name }}</router-link>
                    · {{ when(doc.at) }} · {{ doc.model }}
                    <v-file-input v-if="write && !doc.signed && !data.history.some(d => d.signed && d.number === doc.number)"
                      :label="tr('Déposer le PDF signé', 'Upload signed PDF')" accept="application/pdf" density="compact" class="mt-2"
                      :disabled="busy" @update:model-value="file => signed(doc, file)" />
                  </div>
                  <p>Les exemplaires déposés sont déclarés signés par le gestionnaire. Syncoop ne vérifie pas les signatures.</p>
                </v-expansion-panel-text>
              </v-expansion-panel>
            </v-expansion-panels>
            <template v-if="pdf">
              <iframe :src="pdf" title="Aperçu du contrat" width="100%" height="530" />
              <a :href="pdf" download="projet-contrat-syndic.pdf">{{ tr('Télécharger le PDF', 'Download PDF') }}</a>
              <v-checkbox v-model="reviewed" label="J’ai vérifié le projet et les tarifs avant archivage dans la GED réservée aux gestionnaires." hide-details />
            </template>
            <template v-else-if="write">
              <v-alert v-if="invalid" type="warning">{{ invalid }}</v-alert>
              <p class="mb-2">Renseignez les tarifs HT de chaque prestation. Indiquez 0 pour une prestation gratuite. Les montants TTC utilisent le taux du mandat.</p>
              <v-expansion-panels v-model="panel">
                <v-expansion-panel v-for="(group, title) in data.fields" :key="title" :value="title">
                  <v-expansion-panel-title>{{ title }} · {{ Object.keys(group).filter(complete).length }}/{{ Object.keys(group).length }}</v-expansion-panel-title>
                  <v-expansion-panel-text>
                    <v-row dense class="mt-2">
                      <v-col v-for="(label, key) in group" :key="key" cols="12" :md="label.length > 42 ? 12 : 6">
                        <v-text-field v-if="data.numeric.includes(key)" v-model.number="values[key]" :label="label" type="number" min="0" step="0.01"
                          :error="attempted && !complete(key)" :disabled="busy" hide-details="auto" />
                        <v-text-field v-else v-model.trim="values[key]" :type="key === 'meeting' ? 'date' : 'text'" :label="label"
                          :error="attempted && !complete(key)" :disabled="busy" maxlength="500" hide-details="auto" />
                      </v-col>
                    </v-row>
                  </v-expansion-panel-text>
                </v-expansion-panel>
              </v-expansion-panels>
            </template>
          </template>
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-btn :disabled="busy" @click="opened = false">{{ $t('form.close') }}</v-btn>
          <v-spacer />
          <v-btn v-if="pdf" :disabled="busy" @click="reset">{{ tr('Modifier', 'Edit') }}</v-btn>
          <v-btn v-if="data && write" color="primary" variant="tonal" :disabled="busy || (!!pdf && !reviewed)" @click="generate">
            {{ pdf ? tr('Archiver dans la GED', 'Archive PDF') : tr('Générer le contrat', 'Generate contract') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import api from '@/services/HOAService'
import { useOfficeText } from './officeText'

const props = defineProps({ hoa: String, record: Object, disabled: Boolean, write: Boolean })
const { tr, when, euro } = useOfficeText()
const path = '/record/' + props.record._id
const opened = ref(false)
const busy = ref(false)
const data = ref()
const values = ref({})
const panel = ref()
const error = ref('')
const notice = ref('')
const attempted = ref(false)
const pdf = ref('')
const reviewed = ref(false)
let preview
function complete (key) {
  const value = values.value[key]
  return data.value.numeric.includes(key) ? Number.isFinite(value) && value >= 0 && (key !== 'councilHours' || value > 0) : !!value
}
const invalid = computed(() => {
  const record = props.record
  const max = new Date(record.date)
  max.setUTCFullYear(max.getUTCFullYear() + 3)
  if (record.termination || new Date(record.end) >= max) return 'Vérifiez la durée du mandat (trois ans maximum) et la résiliation.'
  if (Math.round(values.value.fee_statement * (100 + record.rate)) > 38000) return 'L’état daté ne peut pas dépasser 380 € TTC.'
  return ''
})
function reset () {
  if (pdf.value) URL.revokeObjectURL(pdf.value)
  pdf.value = ''
  preview = undefined
  reviewed.value = false
  error.value = ''
}
watch(opened, value => { if (!value) reset() })
onUnmounted(reset)
async function run (action) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try { await action() } catch {
    error.value = 'Opération impossible. Vérifiez les données et la version du mandat, puis réessayez.'
  } finally { busy.value = false }
}
async function load () {
  data.value = await api.office(props.hoa, path + '/contract')
}
function open () {
  opened.value = true
  run(async () => {
    await load()
    if (!Object.keys(values.value).length) values.value = data.value.initial
  })
}
function generate () {
  attempted.value = true
  for (const [title, group] of Object.entries(data.value.fields)) {
    if (!Object.keys(group).every(complete)) {
      panel.value = title
      error.value = 'Complétez la rubrique « ' + title + ' ».'
      return
    }
  }
  if (invalid.value) return
  run(async () => {
    const response = await api.office(props.hoa, path + '/contract', { version: props.record.version, values: values.value, preview })
    if (preview) {
      reset()
      await load()
      notice.value = 'Projet archivé dans la GED. Après ajout du mandat à l’ordre du jour, sélectionnez ce projet lors de la génération des convocations.'
      panel.value = undefined
    } else {
      preview = response.preview
      const bytes = Uint8Array.from(atob(response.pdf), c => c.charCodeAt(0))
      pdf.value = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
    }
  })
}
function signed (doc, input) {
  const file = Array.isArray(input) ? input[0] : input
  if (!file || !window.confirm('Confirmez-vous que ce PDF est l’exemplaire signé de la version ' + doc.number + ' ?')) return
  run(async () => {
    const body = new FormData()
    body.append('version', props.record.version)
    body.append('source', doc._id)
    body.append('file', file)
    await api.office(props.hoa, path + '/signed', body)
    await load()
    notice.value = 'Exemplaire signé déposé dans la GED.'
  })
}
</script>
