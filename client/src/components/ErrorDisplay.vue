<template>
  <div>
    <v-snackbar v-model="error.show">
      <div v-if="error.title">{{ error.title }}</div>
      {{ error.message }}
      <template v-slot:actions>
        <v-btn variant="text" @click="close">{{ $t('form.close') }}</v-btn>
      </template>
    </v-snackbar>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useUIStore } from '@/store/ui'

export default {
  computed: {
    ...mapStores(useUIStore),
    error () {
      return this.uiStore.error
    }
  },
  methods: {
    close () {
      this.uiStore.closeError()
    }
  }
}
</script>
