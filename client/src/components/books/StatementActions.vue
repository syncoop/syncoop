<template>
  <v-btn variant="outlined" prepend-icon="mdi-file-pdf-box" :loading="printing" @click="print">{{ $t('books.download') }}</v-btn>
  <v-btn v-if="condoStore.hasWritePermission" variant="outlined" prepend-icon="mdi-share-variant" :loading="sharing" @click="share">{{ $t('books.share_' + kind) }}</v-btn>
  <v-snackbar v-model="shared">{{ $t('books.shared') }}</v-snackbar>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

/** Get the balance sheet and the result of a year as a file, or add it to the documents of everybody. */
export default {
  name: 'StatementActions',
  props: {
    condoid: { type: String, required: true },
    exercise: { type: Object, required: true }
  },
  data: () => ({
    printing: false,
    sharing: false,
    shared: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    /** An owner in their own name has nobody to share it with. */
    kind () {
      return this.condoStore.isOwner ? 'owner' : (this.condoStore.isSCI ? 'sci' : 'condominium')
    }
  },
  methods: {
    async print () {
      this.printing = true
      try {
        await ConnectorService.save(this.condoid, '/accounting/exercise/' + this.exercise._id + '/statements/file', this.$t('books.sheet') + ' ' + this.exercise.label + '.pdf', 'application/pdf')
      } catch (error) {
        UIService.showRestError(error)
      }
      this.printing = false
    },
    async share () {
      this.sharing = true
      try {
        await CondominiumService.generateStatements(this.condoid, this.exercise._id)
        this.shared = true
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sharing = false
    }
  }
}
</script>
