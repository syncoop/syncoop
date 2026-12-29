<template>
  <div class="text-page">
    <h1>{{ $t('menu.legalnotice') }}</h1>
    <p class="my-3">{{ $t('legal.reviewers') }} {{ $tm('legal.reviewTeam').map(name => $rt(name)).join(', ') }}</p>
    <v-alert v-if="missing.length > 0" type="warning" variant="tonal" class="my-4">{{ $t('legal.notice.missing', { list: missing.map(key => $t('legal.notice.' + key)).join(', ') }) }}</v-alert>
    <section v-for="[title, keys] in parts" :key="title" class="my-6">
      <h2>{{ $t('legal.notice.' + title) }}</h2>
      <p v-for="key in keys.filter(key => values[key])" :key="key" class="mt-2"><strong>{{ $t('legal.notice.' + key) }}</strong><br />{{ values[key] }}</p>
    </section>
    <p class="mt-6"><em>{{ $t('legal.notice.law') }}</em></p>
  </div>
</template>

<script>
// Only shown when they exist: not everybody has them
const OPTIONAL = ['vat', 'storage', 'mediator']
const PARTS = [
  ['publisher', ['name', 'form', 'address', 'registration', 'vat', 'phone', 'email', 'director', 'mediator']],
  ['host', ['host_name', 'host_address', 'host_phone', 'storage']]
]

/** Identity of the operator and of the hosting provider, from the settings of the client. */
export default {
  name: 'LegalNotice',
  data: () => ({
    parts: PARTS
  }),
  computed: {
    values () {
      const env = this.envconfig
      return {
        name: env.VITE_LEGAL_COMPANY, form: env.VITE_LEGAL_FORM, address: env.VITE_LEGAL_ADDRESS, registration: env.VITE_LEGAL_REGISTRATION, vat: env.VITE_LEGAL_VAT,
        phone: env.VITE_LEGAL_PHONE, email: env.VITE_LEGAL_EMAIL, director: env.VITE_LEGAL_DIRECTOR, mediator: env.VITE_LEGAL_MEDIATOR,
        host_name: env.VITE_LEGAL_HOST, host_address: env.VITE_LEGAL_HOST_ADDRESS, host_phone: env.VITE_LEGAL_HOST_PHONE, storage: env.VITE_LEGAL_STORAGE
      }
    },
    missing () {
      return PARTS.flatMap(([, keys]) => keys).filter(key => !this.values[key] && !OPTIONAL.includes(key))
    }
  }
}
</script>
