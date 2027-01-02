<template>
  <div>
    <h3 class="text-headline-large mb-5">{{ $t('menu.messages') }}</h3>

    <div v-if="manager" class="mb-4">
      <v-btn color="primary" prepend-icon="mdi-email-outline" @click="$refs.managerDialog.showDialog()">{{ $t('message.manager') }}</v-btn>
      <SendMessageDialog ref="managerDialog" :condoid="$route.params.condoid" :userid="manager" />
    </div>
    <v-tabs v-model="tab">
      <v-tab value="global">
        {{ $t('message.global') }}
      </v-tab>
      <v-tab value="private">
        {{ $t('message.private') }}
      </v-tab>
    </v-tabs>
    <div v-if="tab === 'global' && condoStore.canBroadcast" class="my-4">
      <v-btn color="primary" prepend-icon="mdi-message-plus-outline" @click="$refs.sendDialog.showDialog()">{{ $t('message.sendcondo') }}</v-btn>
      <SendMessageDialog ref="sendDialog" :condoid="condo" />
    </div>
    <Messages :key="condo + tab" :fetch-page="page" @select="open" />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCondoStore } from '@/store/condo'
import Messages from '@/components/Messages.vue'
import SendMessageDialog from '@/components/form/SendMessageDialog.vue'
import api from '@/services/CondominiumService'

const route = useRoute()
const router = useRouter()
const condoStore = useCondoStore()
const condo = computed(() => route.params.condoid)
const manager = computed(() => condoStore.canParticipate && condoStore.properties.refs?.manager)
const tab = computed({
  get: () => route.query.tab === 'private' ? 'private' : 'global',
  set: tab => router.replace({ query: { ...route.query, tab } })
})
function page (before, filters) {
  return api.conversations(condo.value, tab.value === 'private', before, filters)
}
function open (row) {
  router.push({ name: 'Condo Message Thread', params: { condoid: condo.value, thread: row.thread } })
}
</script>
