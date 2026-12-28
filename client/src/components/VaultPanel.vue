<template>
  <v-card v-if="vault.enabled && vault.emails.length" class="mb-6" :loading="busy" :disabled="busy">
    <v-card-title>{{ vault.name }}</v-card-title>
    <v-card-text>
      <v-select :label="$t('vault.recipient')" :items="vault.emails" :model-value="vault.email" @update:model-value="email => load({ email })" />
      <template v-if="!vault.enrolled">
        <v-checkbox v-model="consent" :label="$t(leaseid ? 'vault.consent' : 'vault.own')" hide-details />
        <v-btn :disabled="!consent" @click="load({ action: 'enrol', consent })">{{ $t('vault.enrol') }}</v-btn>
      </template>
      <template v-else>
        <p>{{ $t(vault.active ? 'vault.active' : 'vault.wait') }}</p>
        <v-btn variant="text" @click="load({ action: 'check' })">{{ $t('vault.check') }}</v-btn>
        <v-alert v-if="vault.error" type="warning">{{ $t('vault.error') }}</v-alert>
        <template v-if="vault.active">
          <p class="my-3">{{ $t('vault.help') }}</p>
          <v-select v-model="rules" multiple clearable :items="types" :label="$t('vault.rules')" />
          <v-btn @click="load({ action: 'rules', types: rules || [] })">{{ $t('vault.save') }}</v-btn>
          <v-autocomplete v-model="document" class="mt-5" :items="available" item-title="name" item-value="_id" :label="$t('docs.document')" />
          <v-btn :disabled="!document" @click="load({ action: 'send', document })">{{ $t('vault.send') }}</v-btn>
        </template>
        <h4 v-if="vault.history.length" class="mt-5">{{ $t('vault.history') }}</h4>
        <v-list-item v-for="item in vault.history" :key="item._id" :title="item.name">
          {{ new Date(item.date).toLocaleString($i18n.locale) }} · {{ $t('vault.' + item.state) }} {{ item.status || '' }}
        </v-list-item>
      </template>
    </v-card-text>
  </v-card>
</template>

<script>
import UserService from '@/services/UserService'
import SCIService from '@/services/SCIService'
import UIService from '@/services/UIService'

export default {
  name: 'VaultPanel',
  props: { condoid: String, leaseid: String },
  data: () => ({ vault: {}, busy: false, consent: false, rules: [], document: null }),
  computed: {
    types () {
      return this.vault.types.map(value => ({ value, title: this.$t(this.leaseid ? 'sci.receipt' : 'docs.categories.' + value) }))
    },
    available () {
      const blocked = new Set(this.vault.history.filter(item => item.state !== 'failed').map(item => item.document))
      return this.vault.files.filter(file => !blocked.has(file._id))
    }
  },
  mounted () {
    this.load()
  },
  methods: {
    async load (values = {}) {
      if (this.busy) return
      this.busy = true
      try {
        const body = { email: this.vault.email, ...values }
        this.vault = this.leaseid
          ? await SCIService.post(this.condoid, '/lease/' + this.leaseid + '/vault', body)
          : await UserService.call(values.action ? 'post' : 'get', 'vault', values.action ? body : undefined)
        this.rules = [...(this.vault.rules || [])]
        this.consent = false
        this.document = null
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.busy = false
      }
    }
  }
}
</script>
