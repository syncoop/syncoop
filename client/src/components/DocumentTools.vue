<template>
  <v-dialog v-model="open" max-width="550" :persistent="busy">
    <v-card v-if="item" :loading="busy" :disabled="busy">
      <v-card-title class="text-wrap">{{ item.name }}</v-card-title>
      <v-card-text v-for="tool in tools" :key="tool.provider">
        <h3>{{ tool.name }}</h3>
        <template v-if="tool.sign && !item.signed && item.filetype === 'pdf'">
          <p class="my-3">{{ $t('pdfsign.help', { name: tool.name }) }}</p>
          <v-alert v-if="tool.test" type="warning" class="mb-3">{{ $t('pdfsign.test') }}</v-alert>
          <v-btn color="primary" @click="save(tool)">{{ $t('pdfsign.sign') }}</v-btn>
        </template>
        <template v-if="tool.portal">
          <h4 class="mt-5">{{ $t('pdfsign.vault') }}</h4>
          <p class="my-3">{{ $t('pdfsign.steps') }}</p>
          <v-btn variant="outlined" @click="save()">{{ $t('pdfsign.original') }}</v-btn>
          <v-btn :href="tool.portal" target="_blank" rel="noopener noreferrer" variant="text" append-icon="mdi-open-in-new">{{ $t('pdfsign.open') }}</v-btn>
        </template>
      </v-card-text>
      <v-card-actions><v-spacer /><v-btn @click="open = false">{{ $t('form.close') }}</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'DocumentTools',
  props: { condoid: String, tools: Array },
  data: () => ({ busy: false, item: null, open: false }),
  methods: {
    show (item) {
      this.item = item
      this.open = true
    },
    async save (tool) {
      if (this.busy) return
      this.busy = true
      try {
        if (tool) await CondominiumService.signCopy(this.condoid, this.item, tool)
        else await CondominiumService.saveDocument(this.condoid, this.item)
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.busy = false
      }
    }
  }
}
</script>
