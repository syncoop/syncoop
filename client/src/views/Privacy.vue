<template>
  <LegalText name="privacy">
    <section v-if="modules" class="my-6">
      <h2>{{ $t('module.privacy') }}</h2>
      <p class="mt-2">{{ $t(modules.length > 0 ? 'module.privacy_help' : 'module.privacy_none') }}</p>
      <ul class="mt-2 ml-6">
        <li v-for="{ id, kind, name, company, website, data, account } in modules" :key="id">
          {{ $t('module.kinds.' + kind) }} - <a v-if="website" :href="website" target="_blank" rel="noopener noreferrer">{{ company || name }}</a><template v-else>{{ company || name }}</template> -
          {{ data.map(key => $t('module.data.' + key)).join(', ') }}<template v-if="account"> ({{ $t('module.privacy_account') }})</template>
        </li>
      </ul>
    </section>
  </LegalText>
</template>

<script>
import LegalText from '@/components/LegalText.vue'
import ConnectorService from '@/services/ConnectorService'

export default {
  components: {
    LegalText
  },
  data: () => ({
    modules: undefined
  }),
  mounted: async function () {
    try {
      this.modules = await ConnectorService.callModules('get', '/public')
    } catch {
      // The policy can be read without the server
    }
  }
}
</script>
