<template>
  <div>
    <v-card class="mb-5">
      <v-card-title>{{ $t('privacy.export') }}</v-card-title>
      <v-card-text>{{ $t('privacy.export_text') }}</v-card-text>
      <v-card-actions><v-btn color="primary" variant="text" :loading="sending" @click="download">{{ $t('privacy.export_button') }}</v-btn></v-card-actions>
    </v-card>
    <v-card>
      <v-card-title>{{ $t('privacy.erase') }}</v-card-title>
      <v-form @submit.prevent="$validated($event, () => { confirming = true })">
        <v-card-text>
          <p class="mb-4">{{ $t('privacy.erase_text') }}</p>
          <v-text-field v-model="password" type="password" autocomplete="current-password" :label="$t('user.security.currentpassword')" :rules="$rules('required', $t('user.security.currentpassword'))"></v-text-field>
        </v-card-text>
        <v-card-actions><v-btn color="error" variant="text" type="submit" :disabled="sending">{{ $t('privacy.erase') }}</v-btn></v-card-actions>
      </v-form>
    </v-card>
    <v-dialog v-model="confirming" max-width="600">
      <v-card>
        <v-card-title>{{ $t('privacy.erase') }}</v-card-title>
        <v-card-text>{{ $t('privacy.erase_confirm') }}</v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="confirming = false">{{ $t('form.no') }}</v-btn>
          <v-btn color="red" variant="text" @click="erase">{{ $t('form.yes') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import UserService from '@/services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'PersonalData',
  data: () => ({
    password: null,
    confirming: false,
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
      this.confirming = false
      this.sending = true
      try {
        await UserService.erase(this.password)
        this.authStore.logout()
        this.$router.push('/')
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    }
  }
}
</script>
