<template>
  <div>
    <v-card class="mb-5">
      <v-card-title>{{ $t('privacy.export') }}</v-card-title>
      <v-card-text>{{ $t('privacy.export_text') }}</v-card-text>
      <v-card-actions><v-btn color="primary" variant="text" :loading="sending" @click="download">{{ $t('privacy.export_button') }}</v-btn></v-card-actions>
    </v-card>
    <v-card>
      <v-card-title>{{ $t('privacy.erase') }}</v-card-title>
      <v-card-text>{{ $t('privacy.erase_text') }}</v-card-text>
      <v-card-actions><v-btn color="error" variant="text" :disabled="sending" @click="erase">{{ $t('privacy.erase') }}</v-btn></v-card-actions>
    </v-card>
    <ProofDialog ref="proof" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import ProofDialog from '@/components/ProofDialog.vue'
import UserService from '@/services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'PersonalData',
  components: {
    ProofDialog
  },
  data: () => ({
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore)
  },
  methods: {
    async download () {
      this.sending = true
      try {
        const data = await UserService.exportData()
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
        link.download = 'syncoop-data.json'
        link.click()
        URL.revokeObjectURL(link.href)
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    async erase () {
      try {
        const security = await UserService.call('get', 'security')
        this.$refs.proof.open({
          title: this.$t('privacy.erase'), text: this.$t('privacy.erase_confirm'), security, save: proof => UserService.erase(proof),
          saved: () => {
            this.authStore.logout()
            this.$router.push('/')
          }
        })
      } catch (error) {
        UIService.showRestError(error)
      }
    }
  }
}
</script>
