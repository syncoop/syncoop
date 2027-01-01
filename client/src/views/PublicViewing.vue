<template>
  <v-container style="max-width: 640px">
    <v-card :loading="busy" class="pa-6">
      <h1 class="text-headline-medium mb-3">{{ tr('Réserver une visite', 'Book a viewing') }}</h1>
      <v-alert v-if="error" type="warning">{{ tr('Vérifiez les coordonnées, le code et la disponibilité du créneau.', 'Check your details, code and slot availability.') }}</v-alert>
      <template v-if="offer">
        <h2>{{ offer.title }}</h2>
        <p class="mb-4">{{ offer.brand }} · {{ offer.timeZone }}</p>
        <v-alert v-if="result" type="success">{{ tr('Créneau réservé. L’agence pourra vous contacter pour les détails.', 'Slot booked. The agency may contact you with details.') }} {{ result.date }} · {{ result.time }}
          <p>{{ options.automatic ? tr('Visite confirmée.', 'Viewing confirmed.') : tr('En attente de confirmation par l’agence.', 'Awaiting agency confirmation.') }}</p>
        </v-alert>
        <p v-else-if="!offer.slots.length">{{ tr('Aucun créneau disponible.', 'No available times.') }}</p>
        <form v-else @submit.prevent="book">
          <v-radio-group v-model="slot" :label="tr('Créneaux disponibles', 'Available times')">
            <v-radio v-for="s in offer.slots" :key="s._id" :value="s._id" :label="s.date + ' · ' + s.time + ' · ' + (s.duration || 30) + ' min'" />
          </v-radio-group>
          <v-text-field v-if="options.splitName" v-model.trim="form.firstname" required maxlength="160" autocomplete="given-name" :label="tr('Prénom', 'First name')" />
          <v-text-field v-model.trim="form.name" required maxlength="160" :autocomplete="options.splitName ? 'family-name' : 'name'" :label="tr('Nom', 'Name')" />
          <v-text-field v-model.trim="email" required maxlength="254" type="email" autocomplete="email" label="Email" />
          <v-text-field v-if="options.phone" v-model.trim="form.phone" required maxlength="30" autocomplete="tel" type="tel" :label="tr('Téléphone', 'Phone')" />
          <v-text-field v-for="(q, i) in options.questions" :key="q" v-model.trim="form.answers[i]" required maxlength="500" :label="q" />
          <v-textarea v-if="options.message" v-model.trim="form.message" maxlength="3000" rows="2" :label="tr('Message facultatif', 'Optional message')" />
          <p>{{ tr('Vos réponses sont transmises à l’agence pour organiser la visite.', 'Your answers go to the agency to arrange the viewing.') }}</p>
          <p v-if="matched">{{ tr('Cette visite sera liée à votre compte Syncoop.', 'This viewing will be linked to your Syncoop account.') }}</p>
          <v-checkbox v-else-if="!options.verify" v-model="optIn" :label="tr('Vérifier mon email pour retrouver la visite sur mon compte Syncoop', 'Verify my email to see the viewing in my Syncoop account')" />
          <template v-if="needsCode">
            <p>{{ tr('La vérification associe la visite au compte Syncoop correspondant, s’il existe.', 'Verification links this booking to the matching Syncoop account, if any.') }}</p>
            <v-btn class="my-3" type="button" :disabled="busy || !slot || !email" @click="sendCode">{{ tr('Recevoir un code par email', 'Email me a code') }}</v-btn>
            <v-text-field v-if="challenge" v-model.trim="code" required pattern="[0-9]{6}" inputmode="numeric" autocomplete="one-time-code" :label="tr('Code reçu (6 chiffres)', 'Verification code (6 digits)')" />
          </template>
          <v-btn type="submit" color="primary" :disabled="!slot || busy || (needsCode && !challenge)">{{ tr('Réserver ce créneau', 'Book this time') }}</v-btn>
        </form>
      </template>
    </v-card>
  </v-container>
</template>
<script setup>
import { useAuthStore } from '@/store/auth'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import config from '@/config'
import { useOfficeText } from './HOA/officeText'
const { tr } = useOfficeText()
const route = useRoute()
const offer = ref()
const result = ref()
const slot = ref('')
const email = ref('')
const auth = useAuthStore()
const form = ref({})
const challenge = ref('')
const code = ref('')
const optIn = ref(false)
const options = computed(() => offer.value?.visits || {})
const matched = computed(() => !!email.value && offer.value?.profile?.email?.toLowerCase() === email.value.toLowerCase())
const needsCode = computed(() => !matched.value && (options.value.verify || optIn.value))
watch([slot, email], () => { challenge.value = code.value = '' })
const error = ref(false)
const busy = ref(false)
let current
async function request (body, suffix = '', accessToken = auth.user?.accessToken) {
  const token = route.params.token
  const attempt = current = Symbol()
  error.value = false
  busy.value = true
  try {
    const response = await fetch(config.VITE_API_BASE + '/visits-public/' + encodeURIComponent(token) + suffix, {
      credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: {
        ...(accessToken && (!body || offer.value?.profile) && { Authorization: 'Bearer ' + accessToken }),
        ...(body && { 'Content-Type': 'application/json' })
      },
      ...(body && { method: 'POST', body: JSON.stringify(body) })
    })
    if (!body && accessToken && response.status === 401 && attempt === current) return request(undefined, '', null)
    if (!response.ok) throw new Error()
    const value = await response.json()
    if (attempt === current) {
      if (suffix) {
        if (body.slot === slot.value && body.email === email.value) challenge.value = value.challenge
      } else if (body) result.value = value
      else {
        offer.value = value
        const profile = value.profile || {}
        email.value = profile.email || ''
        form.value = {
          name: options.value.splitName ? profile.name : [profile.firstname, profile.name].filter(Boolean).join(' '),
          ...(options.value.splitName && { firstname: profile.firstname }),
          ...(options.value.phone && { phone: profile.phone }),
          ...(options.value.questions?.length && { answers: [] })
        }
      }
    }
  } catch { if (attempt === current) error.value = true } finally { if (attempt === current) busy.value = false }
}
function sendCode () {
  code.value = challenge.value = ''
  request({ email: email.value, slot: slot.value, language: tr('fr', 'en') }, '/code')
}
function book () {
  if (busy.value || !slot.value || (needsCode.value && !challenge.value)) return
  request({
    ...form.value, message: form.value.message || undefined, slot: slot.value, email: email.value,
    ...(needsCode.value && { challenge: challenge.value, code: code.value })
  })
}
watch(() => route.params.token, () => {
  offer.value = result.value = null
  optIn.value = false
  email.value = slot.value = ''
  request()
}, { immediate: true })
</script>
