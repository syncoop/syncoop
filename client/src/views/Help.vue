<template>
  <div class="w-100">
    <h3 class="text-display-small mb-5">{{ $t('menu.help') }}</h3>
    <p class="mb-4">{{ $t('help.intro') }}</p>
    <v-card v-for="(step, index) in steps" :key="step" class="mb-4">
      <v-card-title>{{ index + 1 }}. {{ $t('help.' + step + '_title') }}</v-card-title>
      <v-card-text>{{ $t('help.' + step + '_text') }}</v-card-text>
    </v-card>
  </div>
</template>
<script>
export default {
  name: 'Help',
  data: () => ({
    steps: ['hoa', 'estates', 'finance', 'share', 'follow', 'phone']
  })
}
</script>
