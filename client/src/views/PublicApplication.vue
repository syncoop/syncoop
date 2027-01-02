<template>
  <v-card max-width="640" class="mx-auto my-6 pa-6" :loading="busy" :disabled="busy">
    <h1>{{ tr('Candidature locative', 'Rental application') }}</h1>
    <v-alert v-if="error" type="warning">{{ tr('Lien indisponible ou pièce refusée.', 'Unavailable link or rejected file.') }}</v-alert>
    <template v-if="offer">
      <h2>{{ offer.brand }} · {{ offer.title }}</h2>
      <p>{{ tr('Pièces conservées en jours à compter du premier dépôt', 'Days retained from first upload') }} · {{ offer.days }}</p>
      <p>{{ tr('L’agence peut partager votre dossier complet avec le bailleur.', 'The agency may share your completed application with the landlord.') }}</p>
      <DossierFacileStatus :dfc="offer.dfc" />
      <v-alert v-if="complete" type="success">{{ tr('Dossier transmis', 'Application submitted') }}</v-alert>
      <v-btn v-else-if="!auth.user?.accessToken" :to="{ name: 'Login' }" target="_blank">{{ tr('Se connecter puis revenir ici et actualiser', 'Sign in then return and reload') }}</v-btn>
      <template v-else>
        <section v-if="offer.dossier === 'connect' && !received.length" class="my-4">
          <v-alert v-if="offer.preproduction" type="warning">{{ tr('Préproduction. Utilisez uniquement des données fictives.', 'Test environment. Use fictional data only.') }}</v-alert>
          <p>{{ tr('Partagez le statut et le lien de votre dossier de location vérifié par le service public.', 'Share your application status and link through the public verification service.') }}</p>
          <v-btn color="primary" @click="connect">DossierFacile Connect</v-btn>
        </section>
        <form v-if="offer.dossier === 'link' && !received.length" @submit.prevent="submit($event)">
          <p>{{ tr('Partagez un lien de consultation. L’agence vérifiera son contenu.', 'Provide a viewing link. The agency will check its contents.') }}</p>
          <v-text-field name="url" type="url" required label="DossierFacile" />
          <v-btn type="submit">{{ tr('Transmettre le lien', 'Submit link') }}</v-btn>
        </form>
        <form v-for="(label, i) in offer.documents" :key="i" class="my-4" @submit.prevent="submit($event, i)">
          <strong>{{ label }}</strong>
          <span v-if="received.includes(i)"> ✓</span>
          <template v-else>
            <input type="file" name="file" accept="image/jpeg,image/png,application/pdf" required />
            <v-btn type="submit">{{ tr('Déposer', 'Upload') }} · 5 MB</v-btn>
          </template>
        </form>
      </template>
    </template>
  </v-card>
</template>
<script setup>
import DossierFacileStatus from '@/components/DossierFacileStatus.vue'
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import api from '@/services/HOAService'
import { useAuthStore } from '@/store/auth'
import { useOfficeText } from './HOA/officeText'
const { tr } = useOfficeText()
const auth = useAuthStore()
const route = useRoute()
const offer = ref()
const busy = ref(false)
const error = ref(false)
const complete = ref(false)
const received = ref([])
async function connect () {
  const token = route.params.token
  busy.value = true
  try {
    const { url } = await api.dossierFacile(token, { connect: true })
    if (token !== route.params.token) return
    const state = new URL(url).searchParams.get('state')
    sessionStorage.setItem('dfc-' + state, token)
    location.assign(url)
  } catch { error.value = true } finally { busy.value = false }
}
async function submit (event, i) {
  const token = route.params.token
  error.value = false
  busy.value = true
  try {
    const form = event && new FormData(event.target)
    if (i !== undefined) form.append('slot', i)
    const result = await api.apply(token, form)
    if (token !== route.params.token) return
    if (!form) offer.value = result
    complete.value = result.complete
    received.value = result.received || []
  } catch { error.value = true } finally { busy.value = false }
}
watch(() => route.params.token, () => { offer.value = null; submit() }, { immediate: true })
</script>
