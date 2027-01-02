<template>
  <div>
    <div class="d-flex justify-end">
      <v-btn variant="text" size="small" prepend-icon="mdi-refresh" :disabled="busy" @click="load()">{{ $t('message.refresh') }}</v-btn>
    </div>
    <v-progress-linear v-if="busy" indeterminate />
    <p v-else-if="!rows.length && !failed" class="py-8 text-center">{{ $t('message.empty') }}</p>
    <v-list v-if="rows.length" class="border rounded-lg pa-0">
      <v-list-item v-for="row in rows" :key="row._id" class="py-4 border-b" @click="open(row)">
        <template #prepend>
          <v-avatar color="primary" variant="tonal" class="d-none d-sm-flex">
            <v-icon>{{ row.foruser ? 'mdi-lock-outline' : 'mdi-account-group-outline' }}</v-icon>
          </v-avatar>
        </template>
        <div class="d-flex align-center flex-wrap ga-2 text-body-small">
          <strong v-if="row.property">{{ row.property }}</strong>
          <span>{{ peer(row) }}</span>
          <v-spacer />
          <time>{{ $datetime(row.created) }}</time>
        </div>
        <v-list-item-title class="font-weight-bold my-1">{{ row.subject }}</v-list-item-title>
        <v-list-item-subtitle class="text-truncate">{{ row.fromuser === auth.user._id ? $t('message.me') + ' · ' : '' }}{{ row.text }}</v-list-item-subtitle>
        <template #append>
          <v-chip size="small" variant="tonal" color="primary" prepend-icon="mdi-message-outline">{{ row.count || 1 }}</v-chip>
        </template>
      </v-list-item>
    </v-list>
    <v-btn v-if="more" class="mt-4" variant="outlined" :disabled="busy" @click="load(true)">{{ $t('message.older') }}</v-btn>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useAuthStore } from '@/store/auth'
import { useI18n } from 'vue-i18n'
import UIService from '@/services/UIService'

const props = defineProps({ fetchPage: Function })
const emit = defineEmits(['select'])
const rows = ref([])
const auth = useAuthStore()
const { t } = useI18n()
const busy = ref(false)
const failed = ref(false)
const more = ref(false)
function peer (row) {
  return (row.foruser && row.fromuser === auth.user._id ? row.recipient : row.sender) || t('message.member')
}
function open (row) {
  emit('select', row)
}
async function load (append = false) {
  busy.value = true
  failed.value = false
  try {
    const page = await props.fetchPage(append ? rows.value.at(-1)._id : undefined)
    const items = append ? [...rows.value, ...page] : page
    rows.value = [...new Map(items.map(row => [row.condo + '/' + (row.thread || row._id), row])).values()]
    more.value = page.length === 30
  } catch (error) {
    failed.value = true
    UIService.showRestError(error)
  } finally { busy.value = false }
}
onMounted(() => load())
</script>
