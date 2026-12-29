<template>
  <v-btn v-for="file in files" :key="file.document" class="ma-1" variant="tonal" size="small" prepend-icon="mdi-paperclip" @click="save(file)">{{ file.label }}</v-btn>
</template>
<script setup>
import { computed } from 'vue'
import ConnectorService from '@/services/ConnectorService'
import VoteService from '@/services/VoteService'
import UIService from '@/services/UIService'
import { download } from '@/utils/download'

const props = defineProps({ assembly: Object, item: Object, token: String })
const files = computed(() => (props.assembly.paperLinks || []).filter(f => f.item === props.item._id || f.item === props.item.secondof))
async function save (file) {
  const name = file.label + '.' + file.filetype
  const path = '/papers/' + file.document
  const mime = 'application/octet-stream'
  try {
    if (props.token) {
      const { data } = await VoteService.api.get(path, { headers: { 'Vote-Token': props.token }, responseType: 'arraybuffer' })
      download(name, data, mime)
    } else await ConnectorService.save(props.assembly.condo, '/meeting/assembly/' + props.assembly._id + path, name, mime)
  } catch (error) { UIService.showRestError(error) }
}
</script>
