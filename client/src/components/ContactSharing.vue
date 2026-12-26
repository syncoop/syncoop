<template>
  <v-alert v-if="sharing === false" class="mt-5" type="info" variant="tonal" :title="$t('sharing.title')">
    <p>{{ $t('sharing.ask') }}</p>
    <v-btn class="mt-3" color="primary" size="small" :disabled="sending" @click="change(true)">{{ $t('sharing.accept') }}</v-btn>
  </v-alert>
  <p v-else-if="sharing" class="mt-5 text-medium-emphasis">
    {{ $t('sharing.on') }} <v-btn size="small" variant="text" :disabled="sending" @click="change(false)">{{ $t('sharing.stop') }}</v-btn>
  </p>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

/** Anybody can add an email address to their condominium: its owner decides who sees the rest of their contact details. */
export default {
  name: 'ContactSharing',
  data: () => ({
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    sharing () {
      return this.condoStore.properties.refs?.sharing
    }
  },
  methods: {
    async change (shared) {
      this.sending = true
      try {
        await CondominiumService.setSharing(this.condoStore.id, shared)
        this.condoStore.properties.refs.sharing = shared
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
