<template>
  <div class="w-100">
    <v-alert v-if="invalid" type="warning" color="orange-darken-4" variant="tonal">{{ $t('error.codes.link_invalid') }}</v-alert>
    <v-card v-if="request">
      <v-card-title class="text-wrap">{{ $t('sign.title') }}</v-card-title>
      <v-card-subtitle class="text-wrap">{{ request.name }}</v-card-subtitle>
      <v-card-text>
        <p v-if="canSign" class="mb-4">{{ $t('sign.link.welcome', { name: request.signer.name, sender: request.sender, date: $date(request.deadline + 'T00:00') }) }}</p>
        <v-alert v-else :type="request.state === 'signed' ? 'success' : 'info'" variant="tonal" class="mb-4">{{ $t('sign.link.' + request.state) }}</v-alert>
        <v-btn v-if="request.readable" class="mb-4" color="primary" :variant="canSign ? 'tonal' : 'flat'" prepend-icon="mdi-file-document" :disabled="sending" @click="read">{{ $t('sign.link.read') }}</v-btn>

        <v-list density="compact" class="mb-2">
          <v-list-item v-for="(signer, index) in request.signers" :key="index" class="px-0" :prepend-icon="signer.state === 'signed' ? 'mdi-check-circle' : 'mdi-clock-outline'" :title="signer.name" :subtitle="$te('sign.roles.' + signer.role) ? $t('sign.roles.' + signer.role) : signer.role"></v-list-item>
        </v-list>

        <template v-if="canSign">
          <SignaturePad v-model="image" :name="request.signer.name" :disabled="sending" />
          <v-checkbox v-model="agreed" :label="$t('sign.agreed')" :disabled="sending" hide-details class="mb-2"></v-checkbox>
          <v-btn v-if="!coded" color="primary" :disabled="sending || !image || !agreed" @click="sendCode">{{ $t('sign.link.getcode') }}</v-btn>
          <v-btn v-if="!coded" variant="text" color="red" class="ml-2" :disabled="sending" @click="startRefusal">{{ $t('sign.link.refuse') }}</v-btn>
          <template v-else>
            <p class="mb-2">{{ $t('sign.link.coded', { email: request.signer.email }) }}</p>
            <v-text-field v-model="code" :label="$t('sign.link.code')" :disabled="sending" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="code"></v-text-field>
            <v-textarea v-if="refusing" v-model="reason" :label="$t('sign.link.reason')" :hint="$t('sign.link.refuse_help')" persistent-hint rows="2" maxlength="500" :disabled="sending" class="mb-4"></v-textarea>
            <v-btn v-if="refusing" color="red" class="mr-2" :disabled="!hasCode" @click="refuse">{{ $t('sign.link.refuse') }}</v-btn>
            <v-btn v-else color="primary" class="mr-2" :disabled="!hasCode || !image || !agreed" @click="sign">{{ $t('sign.confirm') }}</v-btn>
            <v-btn variant="text" :disabled="sending" @click="sendCode">{{ $t('sign.link.again') }}</v-btn>
            <v-btn v-if="refusing" variant="text" :disabled="sending" @click="coded = refusing = false">{{ $t('form.cancel') }}</v-btn>
          </template>
          <v-alert type="info" variant="tonal" density="compact" class="mt-6">{{ $t('sign.level') }}</v-alert>
        </template>
        <v-progress-linear indeterminate color="primary" v-if="sending" class="mt-2"></v-progress-linear>
      </v-card-text>
    </v-card>
  </div>
</template>

<script>
import SignaturePad from '@/components/SignaturePad.vue'
import SignatureService from '@/services/SignatureService'
import UIService from '@/services/UIService'

/** Page of somebody who signs a document, without account. */
export default {
  name: 'SignPage',
  components: {
    SignaturePad
  },
  data: () => ({
    request: undefined,
    invalid: false,
    sending: false,
    image: undefined,
    agreed: false,
    coded: false,
    refusing: false,
    code: '',
    reason: ''
  }),
  computed: {
    token () {
      return this.$route.params.token
    },
    canSign () {
      return this.request.state === 'waiting' && this.request.signer.state === 'waiting'
    },
    hasCode () {
      return !this.sending && this.code.trim().length === 6
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.request = await SignatureService.callLink(this.token)
      } catch (error) {
        this.request = undefined
        this.invalid = error?.data?.code === 'link_invalid'
        if (!this.invalid) {
          UIService.showRestError(error)
        }
      }
    },
    async run (action) {
      this.sending = true
      try {
        await action()
      } catch (error) {
        UIService.showRestError(error)
        if (error?.data?.code === 'signature_closed') {
          await this.refresh()
        }
      } finally {
        this.sending = false
      }
    },
    read () {
      return this.run(() => SignatureService.saveLink(this.token, this.request.name))
    },
    sendCode () {
      return this.run(async () => {
        await SignatureService.callLink(this.token, 'post', '/code')
        this.code = ''
        this.coded = true
      })
    },
    startRefusal () {
      this.refusing = true
      return this.sendCode()
    },
    sign () {
      return this.run(async () => {
        this.request = await SignatureService.callLink(this.token, 'post', '', { image: this.image, agreed: this.agreed, code: this.code })
      })
    },
    refuse () {
      return this.run(async () => {
        this.request = await SignatureService.callLink(this.token, 'post', '/refusal', { reason: this.reason, code: this.code })
      })
    }
  }
}
</script>
<style scoped>
.code {
  max-width: 250px;
}
</style>
