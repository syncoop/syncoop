<template>
  <v-dialog :model-value="true" max-width="560" @update:model-value="emit('close')">
    <v-card :title="name(kind)">
      <form @submit.prevent="submit">
        <v-card-text>
          <v-alert v-if="error" type="warning" class="mb-3">{{ error }}</v-alert>
          <v-alert v-if="initial.mandate" class="mb-3" type="info" variant="tonal">{{ tr('Saisie manuelle du journal. Aucun ordre bancaire ne sera envoyé.', 'Manual entry. No bank transfer will be sent.') }}</v-alert>
          <v-alert v-if="kind === 'message'" class="mb-3" type="info">{{ tr('Message visible sur le portail client', 'Visible in the client portal') }}</v-alert>
          <template v-for="field in fields" :key="field">
            <v-autocomplete v-if="choices[field]" v-model="draft[field]" :label="name(field)" :items="choices[field]" :multiple="field === 'activities'" />
            <v-textarea v-else-if="field === 'note'" v-model.trim="draft.note" maxlength="3000" :required="kind === 'message'" rows="3" :label="name(field)" />
            <v-text-field v-else v-model.trim="draft[field]" :required="required(field)" :label="field === 'label' ? title : name(field)" :type="type(field)"
              :step="numeric.includes(field) ? 0.01 : undefined" :min="minimum(field)" :max="field === 'basisPoints' ? 100 : undefined" />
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
import { reactive, computed } from 'vue'
import { clean, today, options } from './officeText'
import { useAgency, activities } from './agency'

const props = defineProps({ kind: String, initial: Object, office: Object, rows: Array, properties: Array, error: String, busy: Boolean })
const emit = defineEmits(['save', 'close'])
const { tr, name, label } = useAgency()
const kind = props.kind
const fields = {
  settings: ['activities', 'brand', 'email', 'color'],
  contact: ['label', 'email', 'phone'],
  mandate: ['property', 'contact', 'label', 'date', 'end', 'basisPoints'],
  message: ['contact', 'label', 'note'],
  listing: ['property', 'label', 'rent', 'note'],
  candidate: ['listing', 'contact', 'date'],
  task: ['label', 'person', 'date', 'time', 'note'],
  receipt: ['date', 'label', 'amount', 'charges'],
  ...Object.fromEntries(['collect', 'expense', 'cost', 'opening'].map(k => [k, ['date', 'label', 'amount']])),
  settle: ['date', 'label'], cancel: ['label'], reverse: ['date', 'label']
}[kind]
const numeric = ['rent', 'basisPoints', 'amount', 'charges']
const draft = reactive({ ...(fields.includes('date') && { date: today() }), ...(kind === 'receipt' && { charges: 0 }), ...props.initial })
const title = ['receipt', 'expense', 'settle', 'collect'].includes(kind) ? name('reference') : kind === 'mandate' ? tr('Numéro de mandat', 'Mandate number') : name('label')
const required = f => !['phone', 'time', 'color'].includes(f) && !(kind === 'settings' && f === 'email')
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
  for (const field of numeric) {
    if (field in data) data[field] = Math.round(Number(data[field]) * 100)
  }
  emit('save', [{ kind, data }])
}
</script>
