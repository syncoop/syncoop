<template>
  <iframe ref="frame" :key="version" :src="'/captcha/' + purpose + '?lang=' + $i18n.locale" title="CAPTCHA"
    :style="{ display: visible ? 'block' : 'none', width: '100%', height: '164px', border: 0 }" @load="loaded" />
  <p v-if="invalid" role="alert">{{ $i18n.locale === 'fr' ? 'Vérification échouée. Réessayez avec le nouveau code.' : 'Verification failed. Please try again.' }}</p>
</template>

<script setup>
import { ref } from 'vue'

defineProps({ purpose: { type: String, required: true } })
const frame = ref()
const visible = ref(false)
const invalid = ref(false)
const version = ref(0)
function loaded () {
  visible.value = !!frame.value?.contentDocument?.body?.childElementCount
}
function reset (error) {
  invalid.value = (error?.response || error)?.data?.code === 'captcha'
  version.value++
}
defineExpose({ reset, get proof () { return frame.value?.contentWindow?.proof } })
</script>
