<template>
  <v-system-bar v-if="support" color="warning" height="44">
    <span class="text-truncate">{{ t('auditLog.mode') }} · {{ support.name }}</span>
    <v-spacer />
    <strong>{{ Math.floor(remaining / 60) }}:{{ String(remaining % 60).padStart(2, '0') }}</strong>
    <v-btn class="ms-2" size="small" :loading="closing" @click="close">{{ t('auditLog.close') }}</v-btn>
  </v-system-bar>
</template>

<script setup>
import { onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'
import { support, setSupport } from '@/services/support'

const { t } = useI18n()
const router = useRouter()
const remaining = ref(0)
const closing = ref(false)
let timer
function leave () {
  setSupport(null)
  window.location.replace(router.resolve('/admin/organisations').href)
}
function tick () {
  if (!support.value) return
  remaining.value = Math.max(0, Math.ceil((Date.parse(support.value.expires) - Date.now()) / 1000))
  if (!remaining.value) leave()
}
watch(support, value => {
  clearInterval(timer)
  if (value) {
    timer = setInterval(tick, 1000)
    tick()
  }
}, { immediate: true })
onUnmounted(() => clearInterval(timer))
async function close () {
  closing.value = true
  try {
    await HOAService.closeSupport(support.value.grant)
    leave()
  } catch (error) {
    if (error.message === 'Requested data cannot be found') leave()
    else UIService.showRestError(error)
  } finally {
    closing.value = false
  }
}
</script>
