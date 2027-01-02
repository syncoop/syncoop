<template>
  <details class="my-2" @toggle="open">
    <summary class="cursor-pointer">{{ tr('Registre des clés', 'Key register') }}</summary>
    <v-alert v-if="error" type="error">{{ tr('Mouvement impossible. Vérifiez le registre.', 'Check the register and try again.') }}</v-alert>
    <div v-for="row in rows" :key="row.tag" class="my-3">
      <strong>{{ row.tag }} · {{ states[row.state] }}</strong>
      <p v-for="(event, i) in row.events" :key="i">{{ new Date(event.at).toLocaleString() }} · {{ actions[event.action] }} · {{ event.holder }}</p>
    </div>
    <form v-if="write" class="my-3" @submit.prevent="save">
      <v-combobox v-model="tag" :items="rows.map(r => r.tag)" maxlength="40" :label="tr('Repère du trousseau, sans code d’accès', 'Key set label, no access codes')" />
      <v-select v-model="action" :items="options" :label="tr('Mouvement', 'Movement')" />
      <v-text-field v-model.trim="holder" maxlength="120" required :label="tr('Remis par / à', 'Handed over by / to')" />
      <v-btn type="submit" :disabled="busy || !tag?.trim() || !holder || !action">{{ tr('Enregistrer', 'Save') }}</v-btn>
    </form>
  </details>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import api from '@/services/HOAService'
import { useOfficeText } from './officeText'

const props = defineProps({ hoa: String, record: Object, write: Boolean, example: Array })
const { tr } = useOfficeText()
const states = { office: tr('En agence', 'At office'), loan: tr('Prêté', 'On loan'), outside: tr('Restitué', 'Returned') }
const actions = { receive: tr('Réception', 'Receive'), lend: tr('Prêt', 'Lend'), recover: tr('Retour du prêt', 'Recover'), return: tr('Restitution', 'Return') }
const rows = ref([])
const tag = ref('')
const action = ref()
const holder = ref('')
const error = ref(false)
const busy = ref(false)
const current = computed(() => rows.value.find(r => r.tag === tag.value?.trim().toUpperCase()))
const options = computed(() => ({ office: ['lend', 'return'], loan: ['recover'], outside: ['receive'] }[current.value?.state || 'outside']
  .map(value => ({ value, title: actions[value] }))))
watch(options, () => { action.value = options.value[0].value }, { immediate: true })
async function run (body) {
  busy.value = true
  error.value = false
  try {
    rows.value = await api.office(props.hoa, '/agency/keys/' + props.record._id, body)
    holder.value = ''
  } catch { error.value = true } finally { busy.value = false }
}
function open (event) {
  if (props.example) rows.value = props.example
  else if (event.target.open) run()
}
function save () {
  run({ tag: tag.value.trim().toUpperCase(), action: action.value, holder: holder.value, version: current.value?.version || 0 })
}
</script>
