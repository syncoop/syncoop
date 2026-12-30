<template>
  <div>
    <div class="text-title-small">{{ $t('hoa.org_id') }}</div>
    <div class="d-flex align-center flex-wrap ga-2">
      <code class="identifier">{{ id }}</code>
      <v-btn icon="mdi-content-copy" variant="text" size="small" :title="$t('hoa.copy_id')" :aria-label="$t('hoa.copy_id')" @click="copy" />
    </div>
    <p class="text-body-small text-medium-emphasis">{{ $t('hoa.receive') }}</p>
    <v-snackbar v-model="feedback" :timeout="2500">{{ $t(message) }}</v-snackbar>
  </div>
</template>

<script setup>
import { ref } from 'vue'

const props = defineProps({ id: { type: String, required: true } })
const feedback = ref(false)
const message = ref('hoa.id_copied')
async function copy () {
  try {
    await navigator.clipboard.writeText(props.id)
    message.value = 'hoa.id_copied'
  } catch {
    message.value = 'hoa.copy_manually'
  }
  feedback.value = true
}
</script>

<style scoped>
.identifier {
  user-select: all;
  overflow-wrap: anywhere;
}
</style>
