<template>
  <v-dialog v-model="open" max-width="850">
    <template #activator="{ props }">
      <v-btn v-bind="props" variant="tonal" prepend-icon="mdi-file-upload-outline">{{ tr('Importer', 'Import') }}</v-btn>
    </template>
    <v-card :loading="busy" :title="tr('Importer des mandats de syndic', 'Import syndic mandates')">
      <v-card-text>
        <p>{{ tr('Une ligne par mandat, pour une structure existante. Utilisez son identifiant ou son nom unique. Dates au format AAAA-MM-JJ, forfait annuel HT en euros, TVA en %, périodicité de 1 ou 3 mois.', 'One row per mandate. Use the existing entity ID or unique name, YYYY-MM-DD dates, annual fee excluding VAT in euros, VAT percentage and 1 or 3 months per instalment.') }}</p>
        <v-btn class="my-3" variant="text" prepend-icon="mdi-download" @click="template">{{ tr('Modèle CSV du portefeuille', 'Portfolio CSV template') }}</v-btn>
        <v-file-input accept=".csv,.xlsx" :disabled="busy" label="CSV / Excel" @update:model-value="preview" />
        <v-alert v-if="failed" type="warning">{{ tr('Import annulé. Vérifiez le fichier, les périodes et vos accès.', 'Import cancelled. Check file, periods and permissions.') }}</v-alert>
        <v-list v-if="lines.length" max-height="300">
          <v-list-item v-for="line in lines" :key="line.line" :title="[line.line, line.structure, line.title].join(' · ')"
            :subtitle="line.error ? errors[line.error] : [when(line.data.date), when(line.data.end), euro(line.data.annual)].join(' · ')" :class="{ 'text-error': line.error }" />
        </v-list>
        <p>{{ tr('Aucun honoraire validé ni écriture créée. Corrigez toutes les erreurs avant de confirmer.', 'No fees are approved or posted. Resolve all errors before confirming.') }}</p>
      </v-card-text>
      <v-card-actions>
        <v-btn :disabled="busy" @click="open = false">{{ tr('Annuler', 'Cancel') }}</v-btn>
        <v-btn color="primary" :disabled="busy || !lines.length || lines.some(l => l.error)" @click="save">{{ tr('Importer', 'Import') }} ({{ lines.length }})</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import api from '@/services/HOAService'
import { csv, useOfficeText } from './officeText'

const props = defineProps({ hoa: String, condos: Array })
const emit = defineEmits(['saved'])
const { tr, when, euro } = useOfficeText()
const open = ref(false)
const busy = ref(false)
const failed = ref(false)
const lines = ref([])
const errors = {
  structure: tr('Structure inconnue ou ambiguë', 'Unknown or ambiguous entity'),
  overlap: tr('Périodes superposées', 'Overlapping periods'),
  values: tr('Données ou dates invalides', 'Invalid values or dates')
}
function template () {
  csv([['Structure', 'Mandat', 'Début', 'Fin', 'Forfait', 'TVA', 'Mois', 'Visites', 'Nom'], ...props.condos.map(c => [c.id, '', '', '', '', '', '', '', c.name])])
}
watch(open, () => {
  lines.value = []
  failed.value = false
})
async function preview (file) {
  lines.value = []
  failed.value = false
  if (Array.isArray(file)) file = file[0]
  if (!file) return
  const form = new FormData()
  form.append('file', file)
  busy.value = true
  try {
    lines.value = await api.office(props.hoa, '/preview', form)
  } catch { failed.value = true } finally { busy.value = false }
}
async function save () {
  busy.value = true
  try {
    await api.office(props.hoa, '/batch', { rows: lines.value.map(l => l.data) })
    open.value = false
    emit('saved')
  } catch { failed.value = true } finally { busy.value = false }
}
</script>
