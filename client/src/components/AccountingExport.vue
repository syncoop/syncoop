<template>
  <v-btn variant="text" :loading="loading" :disabled="!exerciseid" @click="exportEntries">
    {{ $t('accounting.fec') }}
  </v-btn>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { download } from '@/utils/download'

export default {
  name: 'AccountingExport',
  props: {
    condoid: { type: String, required: true },
    exerciseid: String
  },
  data: () => ({ loading: false }),
  methods: {
    async exportEntries () {
      this.loading = true
      try {
        const { filename, content } = await CondominiumService.getEntriesFile(this.condoid, this.exerciseid)
        download(filename, content)
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.loading = false
      }
    }
  }
}
</script>
