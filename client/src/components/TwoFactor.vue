<template>
  <v-card>
    <v-card-title>{{ $t('twofactor.title') }}</v-card-title>
    <v-card-text>
      <p class="mb-4">{{ $t('twofactor.help') }}</p>
      <template v-if="recovery.length > 0">
        <v-alert type="warning" variant="tonal" class="mb-4">{{ $t('twofactor.recovery') }}</v-alert>
        <pre class="recovery mb-4">{{ recovery.join('\n') }}</pre>
        <v-btn color="primary" @click="save">{{ $t('twofactor.download') }}</v-btn>
        <v-btn class="ml-2" variant="text" @click="recovery = []">{{ $t('twofactor.saved') }}</v-btn>
      </template>
      <v-form v-else-if="setup" @submit.prevent="$validated($event, enable)">
        <p v-if="setup.method === 'email'" class="mb-4">{{ $t('twofactor.scan_email', { email: setup.email }) }}</p>
        <template v-else>
        <p>{{ $t('twofactor.scan') }}</p>
        <!-- eslint-disable-next-line vue/no-v-html -- drawn here from the address of the secret -->
        <div class="code my-4" v-html="picture"></div>
        <p class="mb-4">{{ $t('twofactor.secret') }} <code>{{ setup.secret }}</code></p>
        </template>
        <v-text-field v-model="code" autocomplete="one-time-code" :label="$t('twofactor.code')" :disabled="sending" :rules="$rules('required', $t('twofactor.code'))"></v-text-field>
        <v-btn type="submit" color="primary" :disabled="sending">{{ $t('twofactor.enable') }}</v-btn>
      </v-form>
      <template v-else>
        <v-chip :color="enabled ? 'success' : undefined" class="mr-4 mb-2">{{ $t(enabled ? 'twofactor.on' : 'twofactor.off') }}<template v-if="enabled"> - {{ $t('twofactor.methods.' + security.twofactor.method) }}</template></v-chip>
        <v-btn v-if="enabled" variant="text" @click="disable">{{ $t('twofactor.disable') }}</v-btn>
        <template v-else>
          <v-btn color="primary" class="mr-2 mb-2" :disabled="sending" @click="start('app')">{{ $t('twofactor.with_app') }}</v-btn>
          <v-btn v-if="security.email" class="mb-2" variant="tonal" :disabled="sending" @click="start('email')">{{ $t('twofactor.with_email') }}</v-btn>
          <p v-if="security.email" class="mt-2">{{ $t('twofactor.email_help') }}</p>
        </template>
      </template>
    </v-card-text>
    <ProofDialog ref="proof" />
  </v-card>
</template>

<script>
import { mapStores } from 'pinia'
import { renderSVG } from 'uqr'
import ProofDialog from '@/components/ProofDialog.vue'
import UIService from '@/services/UIService'
import UserService from '@/services/UserService'
import { useAuthStore } from '@/store/auth'
import { download } from '@/utils/download'

/** Sign-in with a code of the phone or of an email, besides the password. `change` asks to read the security again. */
export default {
  name: 'TwoFactor',
  components: {
    ProofDialog
  },
  props: {
    security: { type: Object, required: true }
  },
  emits: ['change'],
  data: () => ({
    sending: false,
    setup: undefined,
    code: null,
    recovery: []
  }),
  computed: {
    ...mapStores(useAuthStore),
    enabled () {
      return !!this.security.twofactor.enabled
    },
    picture () {
      return renderSVG(this.setup.uri)
    }
  },
  methods: {
    async run (action) {
      this.sending = true
      try {
        await action()
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    },
    start (method) {
      this.$refs.proof.open({
        title: this.$t(method === 'email' ? 'twofactor.with_email' : 'twofactor.with_app'), security: this.security, save: proof => UserService.startTwoFactor(method, proof), saved: setup => { this.setup = setup }
      })
    },
    enable () {
      return this.run(async () => {
        this.recovery = (await UserService.enableTwoFactor(this.code)).recovery
        Object.assign(this, { setup: undefined, code: null })
        this.$emit('change')
      })
    },
    save () {
      download('syncoop-codes.txt', this.recovery.join('\r\n') + '\r\n')
    },
    disable () {
      this.$refs.proof.open({ title: this.$t('twofactor.disable'), security: this.security, save: proof => UserService.disableTwoFactor(proof), saved: ({ session }) => {
        // The previous one is closed
        if (session) {
          this.authStore.replace(session)
        }
        this.$emit('change')
      } })
    }
  }
}
</script>
<style scoped>
.code {
  width: 220px;
  background: white;
}
.recovery {
  font-size: 1.1rem;
}
</style>
