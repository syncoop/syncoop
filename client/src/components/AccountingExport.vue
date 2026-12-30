<template>
  <v-btn variant="text" :loading="loading" :disabled="!exerciseid" @click="exportEntries">
    {{ $t('accounting.fec') }}
  </v-btn>
  <FecImport v-if="condoStore.hasWritePermission" :condoid="condoid" />
  <v-dialog v-model="review" max-width="680" scrollable>
    <v-card v-if="file">
      <v-card-title>{{ $t('accounting.checks.title') }}</v-card-title>
      <v-card-text>
        <p>{{ file.filename }}</p>
        <v-alert type="warning" class="my-3">{{ $t('accounting.checks.summary', { count: file.validation.count }) }}</v-alert>
        <ul class="pl-5">
          <li v-for="(issue, index) in file.validation.issues" :key="index">
            <strong v-if="issue.line">{{ $t('accounting.checks.line', { line: issue.line }) }} · </strong>
            {{ $t('accounting.checks.' + issue.code) }}
            <span v-if="issue.field"> ({{ issue.field }})</span>
          </li>
        </ul>
        <p v-if="!file.validation.openingChecked" class="mt-3">{{ $t('accounting.checks.skipped') }}</p>
      </v-card-text>
      <v-card-actions>
        <v-btn @click="review = false">{{ $t('accounting.checks.cancel') }}</v-btn>
        <v-btn @click="save(file)">{{ $t('accounting.checks.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { download } from '@/utils/download'
import FecImport from './FecImport.vue'
import { useCondoStore } from '@/store/condo'

export default {
  name: 'AccountingExport',
  components: { FecImport },
  computed: { condoStore: () => useCondoStore() },
  props: {
    condoid: { type: String, required: true },
    exerciseid: String
  },
  data: () => ({ loading: false, review: false, file: null }),
  watch: {
    review (open) {
      if (!open) this.file = null
    }
  },
  methods: {
    save ({ filename, content }) {
      download(filename, content)
      this.review = false
    },
    async exportEntries () {
      this.loading = true
      try {
        const file = await CondominiumService.getEntriesFile(this.condoid, this.exerciseid)
        if (file.validation?.valid === false) {
          this.file = file
          this.review = true
        } else {
          this.save(file)
        }
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.loading = false
      }
    }
  }
}
</script>
