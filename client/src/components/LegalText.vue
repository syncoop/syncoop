<template>
  <div class="text-page">
    <h1>{{ $t('menu.' + name) }}</h1>
    <v-alert v-if="!envconfig.VITE_LEGAL_REVIEWED" type="warning" variant="tonal" class="my-4">{{ $t('legal.draft') }}</v-alert>
    <section v-for="([title, ...paragraphs], index) in $tm('legal.' + name)" :key="index" class="my-6">
      <h2>{{ index + 1 }}. {{ $rt(title) }}</h2>
      <p v-for="(paragraph, position) in paragraphs" :key="position" class="mt-2">{{ $rt(paragraph, values) }}</p>
    </section>
    <slot></slot>
    <h2>{{ $t('legal.contact') }}</h2>
    <p class="mt-2">{{ envconfig.VITE_LEGAL_COMPANY }}<br />{{ envconfig.VITE_LEGAL_ADDRESS }}<br />{{ envconfig.VITE_LEGAL_EMAIL }}</p>
    <p class="mt-6"><em>{{ $t('legal.updated') }}</em></p>
  </div>
</template>

<script>
export default {
  name: 'LegalText',
  props: ['name'],
  computed: {
    values () {
      const { VITE_LEGAL_SERVICE, VITE_LEGAL_COMPANY, VITE_LEGAL_JURISDICTION, VITE_LEGAL_HOST, VITE_LEGAL_STORAGE, VITE_TITLE } = this.envconfig
      const service = VITE_LEGAL_SERVICE || VITE_TITLE
      return { service, company: VITE_LEGAL_COMPANY || service, jurisdiction: VITE_LEGAL_JURISDICTION || 'France', providers: [VITE_LEGAL_HOST, VITE_LEGAL_STORAGE].filter(Boolean).join(', ') || '…' }
    }
  }
}
</script>
