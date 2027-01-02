<template>
  <Message :key="route.fullPath" :condo="route.params.condoid" :thread="route.params.thread" :anchor="route.hash.slice(1)" @back="back" />
</template>

<script setup>
import { useRoute, useRouter } from 'vue-router'
import Message from '@/components/Message.vue'

const route = useRoute()
const router = useRouter()
function back (privateThread) {
  router.push({ name: 'Condo Message', params: { condoid: route.params.condoid }, query: { tab: privateThread ? 'private' : 'global' } })
}
</script>
