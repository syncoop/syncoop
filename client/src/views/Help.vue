<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('menu.help') }}</h3>
    <p class="mb-4">{{ $t('help.intro') }}</p>
    <v-tabs v-model="kind" class="mb-4">
      <v-tab v-for="(list, name) in steps" :key="name" :value="name">{{ $t('help.' + name) }}</v-tab>
    </v-tabs>
    <v-card v-for="(step, index) in steps[kind]" :key="step" class="mb-4">
      <v-card-title>{{ index + 1 }}. {{ $t('help.' + step + '_title') }}</v-card-title>
      <v-card-text>{{ $t('help.' + step + '_text') }}</v-card-text>
    </v-card>
  </div>
</template>
<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'

export default {
  name: 'Help',
  data: () => ({
    kind: 'condo',
    steps: {
      condo: ['hoa', 'estates', 'finance', 'share', 'follow', 'phone'],
      sci: ['company', 'properties', 'rents', 'operations', 'result', 'associates', 'follow', 'phone'],
      owner: ['owner', 'furnished', 'rents', 'seasonal', 'operations', 'taxes', 'follow', 'phone']
    }
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  created () {
    // Opened from the menu of an SCI
    this.kind = this.condoStore.isOwner ? 'owner' : (this.condoStore.isSCI ? 'sci' : 'condo')
  }
}
</script>
