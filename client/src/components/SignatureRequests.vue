<template>
  <div v-if="requests.length > 0">
    <h4 class="text-title-large mt-6 mb-2">{{ $t('sign.requests') }}</h4>
    <v-card v-for="request in requests" :key="request._id" class="mb-4" variant="outlined">
      <v-card-title class="d-flex align-center flex-wrap ga-2">
        <v-chip size="small" :color="COLOURS[getState(request)]">{{ $t('sign.states.' + getState(request)) }}</v-chip>
        <v-chip v-if="request.test" size="small" color="orange-darken-4">{{ $t('connector.test') }}</v-chip>
        <span class="text-body-large text-wrap">{{ $t('sign.by', { name: request.channel === 'own' ? 'Syncoop' : services[request.channel] || request.channel, date: $date(request.deadline + 'T00:00') }) }}</span>
      </v-card-title>
      <v-card-text>
        <v-alert v-if="request.error" type="error" variant="tonal" density="compact">{{ $te('error.codes.' + request.error) ? $t('error.codes.' + request.error) : $t('error.codes.signature_failed') }}<template v-if="request.reason"> ({{ request.reason }})</template></v-alert>
        <v-list density="compact">
          <v-list-item v-for="signer in request.signers" :key="signer.key" :prepend-icon="ICONS[signer.state]" lines="two" class="px-0">
            <v-list-item-title class="text-wrap">{{ getName(signer) }}<template v-if="signer.role"> - {{ getRole(signer.role) }}</template></v-list-item-title>
            <v-list-item-subtitle class="text-wrap">
              <template v-if="signer.state === 'signed'">{{ $t('sign.signed_on', { date: $datetime(signer.date) }) }}, {{ $t('sign.methods.' + signer.method, { name: signer.witness }) }}</template>
              <template v-else-if="signer.state === 'refused'">{{ $t('sign.refused_on', { date: $datetime(signer.date) }) }}<template v-if="signer.reason">: {{ signer.reason }}</template></template>
              <template v-else>{{ signer.email }}</template>
            </v-list-item-subtitle>
            <div v-if="isOpen(request) && request.channel === 'own' && signer.state === 'waiting'">
              <v-btn size="small" color="primary" variant="tonal" class="mr-2 mt-1" prepend-icon="mdi-draw" @click="sign(request, signer)">{{ $t('sign.here') }}</v-btn>
              <v-btn v-if="signer.email" size="small" variant="text" class="mt-1" :disabled="sending || reminded === signer.key" @click="remind(request, signer)">{{ $t(reminded === signer.key ? 'sign.reminded' : 'sign.remind') }}</v-btn>
            </div>
          </v-list-item>
        </v-list>
      </v-card-text>
      <v-card-actions>
        <v-btn variant="text" @click="save(request, 'original')">{{ $t('sign.original') }}</v-btn>
        <v-btn v-if="request.record" variant="text" @click="save(request, 'record')">{{ $t('sign.record') }}</v-btn>
        <template v-if="canWrite && request.state === 'waiting'">
          <v-btn v-if="request.channel !== 'own'" variant="text" color="primary" :disabled="sending" @click="run(() => call('put', request, '/refresh'), true)">{{ $t('sign.refresh') }}</v-btn>
          <v-btn variant="text" color="red" :disabled="sending" @click="askCancel(request)">{{ $t('sign.cancel') }}</v-btn>
        </template>
      </v-card-actions>
    </v-card>
    <SignaturePadDialog ref="pad" />
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import FormDialog from '@/components/FormDialog.vue'
import SignaturePadDialog from '@/components/SignaturePadDialog.vue'
import SignatureService from '@/services/SignatureService'
import UIService from '@/services/UIService'

/** Who signed a document, and what can still be done. */
export default {
  name: 'SignatureRequests',
  components: {
    FormDialog,
    SignaturePadDialog
  },
  props: {
    condoid: { type: String, required: true },
    docid: { type: String, required: true }
  },
  emits: ['changed'],
  data: () => ({
    requests: [],
    services: {},
    sending: false,
    reminded: undefined,
    ICONS: { waiting: 'mdi-clock-outline', signed: 'mdi-check-circle', refused: 'mdi-close-circle' },
    COLOURS: { signed: 'success', refused: 'error', failed: 'error', late: 'orange-darken-4', expired: 'orange-darken-4', waiting: 'primary' }
  }),
  computed: {
    ...mapStores(useCondoStore),
    canWrite () {
      return this.condoStore.hasWritePermission
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    getName ({ firstname, lastname }) {
      return [firstname, lastname].filter(Boolean).join(' ')
    },
    getRole (role) {
      return this.$te('sign.roles.' + role) ? this.$t('sign.roles.' + role) : role
    },
    getState ({ state, late }) {
      return late ? 'late' : state
    },
    isOpen ({ state, late }) {
      return this.canWrite && state === 'waiting' && !late
    },
    call (method, { _id }, path, data = undefined) {
      return SignatureService.call(this.condoid, method, '/' + _id + path, data)
    },
    async refresh () {
      try {
        Object.assign(this, await SignatureService.call(this.condoid, 'get', '?document=' + this.docid))
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async run (action, changed = false) {
      this.sending = true
      try {
        await action()
        if (changed) {
          await this.changed()
        }
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    },
    async changed () {
      await this.refresh()
      this.$emit('changed')
    },
    sign (request, signer) {
      const name = this.getName(signer)
      this.$refs.pad.open({
        title: request.name, text: this.$t('sign.here_help', { name }), name, agreement: this.$t('sign.agreed'), save: values => this.call('post', request, '/signer/' + signer.key, values), saved: () => this.changed()
      })
    },
    remind (request, signer) {
      return this.run(async () => {
        await this.call('post', request, '/signer/' + signer.key + '/reminder')
        this.reminded = signer.key
      })
    },
    askCancel (request) {
      this.$refs.dialog.open({ title: this.$t('sign.cancel'), text: this.$t('sign.cancel_help'), confirm: true, save: () => this.call('put', request, '/cancel'), saved: () => this.changed() })
    },
    save (request, type) {
      return this.run(() => SignatureService.save(this.condoid, '/' + request._id + '/' + type, request.name + ' - ' + this.$t('sign.' + type)))
    }
  }
}
</script>
