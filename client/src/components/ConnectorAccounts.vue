<template>
  <div>
    <p class="my-4">{{ $t(kind + '.providers.help') }}</p>
    <v-card v-for="provider in providers" :key="provider.provider" class="mb-4" variant="outlined">
      <v-card-title>{{ provider.name }}
        <v-chip v-if="provider.connected" size="small" :color="provider.broken ? 'error' : (provider.test ? 'orange-darken-4' : 'success')">{{ $t('connector.' + (provider.broken ? 'broken' : (provider.test ? 'test' : 'connected'))) }}</v-chip>
      </v-card-title>
      <v-card-text>
        <p>{{ $t(kind + '.providers.' + provider.provider + '.help') }}</p>
        <p v-if="provider.validto">{{ $t('connector.validto', { date: $date(provider.validto) }) }}</p>
        <a :href="provider.website" target="_blank" rel="noopener noreferrer">{{ provider.website }}</a>
      </v-card-text>
      <v-card-actions>
        <v-btn color="primary" variant="text" @click="edit(provider)">{{ $t(provider.connected ? 'form.edit' : 'connector.connect') }}</v-btn>
        <v-btn v-if="provider.connected" variant="text" @click="askRemoval(provider)">{{ $t('form.remove') }}</v-btn>
      </v-card-actions>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

/** Accounts of a condominium or an SCI with external providers. They are always optional. */
export default {
  name: 'ConnectorAccounts',
  components: {
    FormDialog
  },
  props: {
    condoid: { type: String, required: true },
    kind: { type: String, required: true } // Texts: `online`, `einvoice` or `register`
  },
  emits: ['change'],
  data: () => ({
    providers: []
  }),
  computed: {
    path () {
      return { online: '/payments', einvoice: '/einvoices', register: '/register' }[this.kind] + '/accounts'
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.providers = await ConnectorService.call(this.condoid, 'get', this.path)
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async changed () {
      await this.refresh()
      this.$emit('change')
    },
    /** Some accounts tell by themselves whether they are test ones. */
    edit ({ provider, name, fields, connected, test, values, choice }) {
      const hasChoice = choice && provider !== 'superpdp'
      this.$refs.dialog.open({
        title: name, text: this.$t(this.kind + '.providers.' + provider + '.account'), values: { test: connected ? test : hasChoice, ...values },
        fields: [
          ...(hasChoice ? [{ key: 'test', type: 'checkbox', label: this.$t('connector.test_choice') }] : []),
          ...fields.map(({ key, secret, optional }) => ({
            key, type: key === 'pem' ? 'textarea' : (secret ? 'password' : 'text'), required: !optional && !(secret && connected), label: this.$t(this.kind + '.providers.' + provider + '.' + (key === 'account' ? 'account_label' : key)), hint: secret && connected ? this.$t('connector.keep') : undefined
          }))
        ],
        save: data => ConnectorService.call(this.condoid, 'put', this.path + '/' + provider, data), saved: () => this.changed()
      })
    },
    askRemoval ({ provider, name }) {
      this.$refs.dialog.open({ title: name, text: this.$t(this.kind + '.providers.remove'), confirm: true, save: () => ConnectorService.call(this.condoid, 'delete', this.path + '/' + provider), saved: () => this.changed() })
    }
  }
}
</script>
