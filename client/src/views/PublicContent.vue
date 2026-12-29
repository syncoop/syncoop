<template>
  <div ref="host"></div>
</template>
<script setup>
import { onMounted, ref } from 'vue'
import { publicContent } from '../public-content'

const host = ref()
onMounted(() => {
  if (publicContent) host.value.append(publicContent)
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
})
</script>
