<template>
  <div class="w-100">
    <Passkeys v-if="security" class="mb-6" :security="security" @change="refresh" />
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t(hasPassword ? 'user.security.changepassword' : 'passkey.password_new') }}</v-card-title>

        <v-card-text>
          <v-text-field v-model="form.newpassword" autocomplete="new-password" :disabled="sending" :label="$t('user.security.newpassword')"
          :append-inner-icon="showNewPassword ? 'mdi-eye' : 'mdi-eye-off'" @click:append-inner="showNewPassword = !showNewPassword"
          :type="showNewPassword ? 'text' : 'password'" :rules="$rules('required|min:12', $t('user.security.newpassword'))" required></v-text-field>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <TwoFactor v-if="security" class="mt-6" :security="security" @change="refresh" />
    <v-card class="mt-6">
      <v-card-title>{{ $t('passkey.sessions') }}</v-card-title>
      <v-card-text>{{ $t('passkey.sessions_help') }}</v-card-text>
      <v-card-actions><v-btn color="primary" variant="text" :disabled="sending" @click="closeSessions">{{ $t('passkey.sessions_close') }}</v-btn></v-card-actions>
      <v-snackbar v-model="showClosed">{{ $t('passkey.sessions_closed') }}</v-snackbar>
    </v-card>
    <Applications class="mt-6" />
    <ProofDialog ref="proof" />
  </div>
</template>

<script>
import Applications from '@/components/Applications.vue'
import Passkeys from '@/components/Passkeys.vue'
import ProofDialog from '@/components/ProofDialog.vue'
import TwoFactor from '@/components/TwoFactor.vue'
import { mapStores } from 'pinia'
import { useAuthStore } from '@/store/auth'
import UserService from '../../services/UserService'
import UIService from '@/services/UIService'

export default {
  name: 'Security',
  components: {
    Applications,
    Passkeys,
    ProofDialog,
    TwoFactor
  },
  data: () => ({
    form: {
      newpassword: null
    },
    showNewPassword: false,
    showSuccess: false,
    showClosed: false,
    security: undefined,
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore),
    hasPassword () {
      return this.security?.password !== false
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.security = await UserService.call('get', 'security')
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async closeSessions () {
      this.sending = true
      try {
        this.authStore.replace(await UserService.call('post', 'sessions/close'))
        this.showClosed = true
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    onSubmit () {
      this.showSuccess = false
      const { newpassword } = this.form
      this.$refs.proof.open({
        title: this.$t(this.hasPassword ? 'user.security.changepassword' : 'passkey.password_new'), security: this.security, save: proof => UserService.updatePassword({ ...proof, newpassword }),
        saved: ({ session }) => {
          this.authStore.replace(session)
          this.form.newpassword = null
          this.showSuccess = true
          return this.refresh()
        }
      })
    }
  }
}
</script>
