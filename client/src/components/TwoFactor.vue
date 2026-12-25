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
        <p>{{ $t('twofactor.scan') }}</p>
        <!-- eslint-disable-next-line vue/no-v-html -- drawn here from the address of the secret -->
        <div class="code my-4" v-html="picture"></div>
        <p class="mb-4">{{ $t('twofactor.secret') }} <code>{{ setup.secret }}</code></p>
        <v-text-field v-model="code" autocomplete="one-time-code" :label="$t('twofactor.code')" :disabled="sending" :rules="$rules('required', $t('twofactor.code'))"></v-text-field>
        <v-btn type="submit" color="primary" :disabled="sending">{{ $t('twofactor.enable') }}</v-btn>
      </v-form>
      <template v-else-if="loaded">
        <v-chip :color="enabled ? 'success' : undefined" class="mr-4">{{ $t(enabled ? 'twofactor.on' : 'twofactor.off') }}</v-chip>
        <v-btn v-if="enabled" variant="text" @click="disable">{{ $t('twofactor.disable') }}</v-btn>
        <v-btn v-else color="primary" :disabled="sending" @click="start">{{ $t('twofactor.enable') }}</v-btn>
      </template>
    </v-card-text>
    <FormDialog ref="dialog" />
  </v-card>
</template>

<script>
import { renderSVG } from 'uqr'
import FormDialog from '@/components/FormDialog.vue'
import UIService from '@/services/UIService'
import UserService from '@/services/UserService'
import { download } from '@/utils/download'

/** Sign-in with a code of the phone, besides the password. */
export default {
  name: 'TwoFactor',
  components: {
    FormDialog
  },
  data: () => ({
    enabled: false,
    loaded: false,
    sending: false,
    setup: undefined,
    code: null,
    recovery: []
  }),
  computed: {
    picture () {
      return renderSVG(this.setup.uri)
    }
  },
  mounted: function () {
    this.run(async () => {
      this.enabled = !!(await UserService.getProfile()).twofactor?.enabled
      this.loaded = true
    })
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
    start () {
      return this.run(async () => {
        this.setup = await UserService.startTwoFactor()
      })
    },
    enable () {
      return this.run(async () => {
        this.recovery = (await UserService.enableTwoFactor(this.code)).recovery
        Object.assign(this, { enabled: true, setup: undefined, code: null })
      })
    },
    save () {
      download('syncoop-codes.txt', this.recovery.join('\r\n') + '\r\n')
    },
    disable () {
      this.$refs.dialog.open({
        title: this.$t('twofactor.disable'),
        fields: [
          { key: 'password', label: this.$t('user.security.currentpassword'), type: 'password', required: true },
          { key: 'code', label: this.$t('twofactor.code'), required: true }
        ],
        save: ({ password, code }) => UserService.disableTwoFactor(password, code),
        saved: () => {
          this.enabled = false
        }
      })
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
