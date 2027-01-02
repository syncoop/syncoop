<template>
  <div>
    <form class="d-flex flex-wrap align-center ga-2 my-3" @submit.prevent="load()">
      <v-text-field v-model="search" :label="$t('message.search')" clearable density="compact" hide-details />
      <v-select v-if="properties" v-model="property" :items="properties" item-title="name" item-value="id" :label="$t('office.condo')" density="compact" clearable hide-details />
      <v-select v-model="state" density="compact" hide-details clearable :items="states" :label="$t('message.state')" />
      <v-btn type="submit" icon="mdi-magnify" variant="text" :aria-label="$t('message.search')" />
    </form>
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
          <v-chip size="x-small" :color="row.state === 'unread' ? 'primary' : undefined">{{ $t('message.' + row.state) }}</v-chip>
          <strong v-if="row.property">{{ row.property }}</strong>
          <span>{{ peer(row) }}</span>
          <v-spacer />
          <time>{{ $datetime(row.created) }}</time>
        </div>
        <v-list-item-title class="font-weight-bold my-1">{{ row.subject }}</v-list-item-title>
        <v-list-item-subtitle class="text-truncate">{{ row.fromuser === auth.user._id ? $t('message.me') + ' · ' : '' }}{{ row.text }}</v-list-item-subtitle>
        <template #append>
          <v-menu>
            <template #activator="{ props: menu }"><v-btn v-bind="menu" icon="mdi-dots-vertical" :aria-label="$t('message.state')" variant="text" size="small" @click.stop /></template>
            <v-list><v-list-item v-for="item in states" :key="item.value" :title="item.title" @click.stop="mark(row, item.value)" /></v-list>
          </v-menu>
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
import api from '@/services/CondominiumService'
import UIService from '@/services/UIService'

const props = defineProps({ fetchPage: Function, properties: Array })
const emit = defineEmits(['select'])
const search = ref()
const property = ref()
const rows = ref([])
const auth = useAuthStore()
const { t } = useI18n()
const state = ref()
const states = ['unread', 'read', 'done', 'archived'].map(value => ({ value, title: t('message.' + value) }))
const busy = ref(false)
const failed = ref(false)
const more = ref(false)
function peer (row) {
  return (row.foruser && row.fromuser === auth.user._id ? row.recipient : row.sender) || t('message.member')
}
async function mark (row, value) {
  try {
    await api.markMessage(row, value)
    row.state = value
    if (state.value && state.value !== value) rows.value = rows.value.filter(r => r._id !== row._id)
  } catch (error) { UIService.showRestError(error) }
}
function open (row) {
  if (row.state === 'unread') mark(row, 'read')
  emit('select', row)
}
async function load (append = false) {
  busy.value = true
  failed.value = false
  try {
    const page = await props.fetchPage(append ? rows.value.at(-1)._id : undefined, { q: search.value || '', property: property.value || '', state: state.value || '' })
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
