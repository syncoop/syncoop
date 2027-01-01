<template>
  <v-dialog v-model="open" max-width="720" :persistent="busy">
    <template #activator="{ props }"><v-btn v-bind="props">{{ tr('Virements SEPA', 'SEPA transfers') }}</v-btn></template>
    <v-card :title="tr('Préparer le fichier bancaire', 'Prepare bank file')" :loading="busy">
      <form autocomplete="off" @submit.prevent="download">
        <v-card-text>
          <v-alert type="warning" class="mb-4">{{ tr('Contrôlez les IBAN et les virements déjà transmis. Le fichier ne confirme aucun paiement. Ne le déposez qu’une fois.', 'Check IBANs and previous transfers. This file does not confirm payments. Submit it only once.') }}</v-alert>
          <v-text-field v-model="date" type="date" :min="today()" required :label="tr('Exécution souhaitée', 'Requested execution')" />
          <v-text-field v-model.trim="iban" required maxlength="48" :label="tr('IBAN français du compte mandants', 'French client funds account IBAN')" />
          <p>{{ tr('Renseignez uniquement les IBAN des bénéficiaires à inclure. Les IBAN ne sont pas mémorisés.', 'Enter French IBANs only for recipients to include. IBANs are not stored.') }}</p>
          <v-text-field v-for="line in pending" :key="line.reservation" v-model.trim="accounts[line.reservation]" maxlength="48" :label="line.title" placeholder="FR…" class="mt-3" />
          <v-alert v-if="error" type="error">{{ tr('Vérifiez les IBAN, la date et les réservations.', 'Check IBANs, date and reservations.') }}</v-alert>
        </v-card-text>
        <v-card-actions>
          <v-btn :disabled="busy" @click="open = false">{{ tr('Fermer', 'Close') }}</v-btn>
          <v-btn type="submit" :disabled="busy || !selected.length || selected.length > 500">{{ tr('Télécharger', 'Download') }} XML · {{ selected.length }}/500 · {{ money(total) }}</v-btn>
        </v-card-actions>
      </form>
    </v-card>
  </v-dialog>
</template>
<script setup>
import { ref, computed, watch } from 'vue'
import api from '@/services/HOAService'
import { today, downloadFile } from './officeText'
import { useAgency } from './agency'
const props = defineProps({ hoa: String, pending: Array })
const { tr, money } = useAgency()
const open = ref(false)
const busy = ref(false)
const error = ref(false)
const date = ref(today())
const iban = ref('')
const accounts = ref({})
const selected = computed(() => props.pending.filter(line => accounts.value[line.reservation]))
const total = computed(() => selected.value.reduce((sum, line) => sum + line.amount, 0))
watch(open, () => {
  accounts.value = {}
  iban.value = ''
  error.value = false
})
async function download () {
  if (busy.value) return
  busy.value = true
  try {
    const lines = selected.value.map(({ reservation }) => ({ reservation, iban: accounts.value[reservation] }))
    const blob = await api.agencyTransfers(props.hoa, { date: date.value, iban: iban.value, lines })
    downloadFile(blob, 'SEPA-' + date.value + '.xml')
    open.value = false
  } catch { error.value = true } finally { busy.value = false }
}
</script>
