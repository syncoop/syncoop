<template>
  <div>
    <p class="my-4">{{ $t('mail.providers.help') }}</p>
    <v-card v-for="provider in providers" :key="provider.provider" class="mb-4" variant="outlined">
      <v-card-title>{{ provider.name }}
        <v-chip v-if="provider.connected" size="small" :color="provider.broken ? 'error' : (provider.test ? 'orange-darken-4' : 'success')">{{ $t(provider.broken ? 'mail.providers.broken' : (provider.test ? 'mail.test' : 'mail.providers.connected')) }}</v-chip>
      </v-card-title>
      <v-card-text>
        <p>{{ $t('mail.providers.' + provider.provider + '.help') }}</p>
        <a :href="provider.website" target="_blank" rel="noopener noreferrer">{{ provider.website }}</a>
      </v-card-text>
      <v-card-actions>
        <v-btn color="primary" variant="text" :disabled="sending" @click="edit(provider)">{{ $t(provider.connected ? 'form.edit' : 'mail.providers.connect') }}</v-btn>
        <v-btn v-if="provider.connected" variant="text" :disabled="sending" @click="askRemoval(provider)">{{ $t('form.remove') }}</v-btn>
      </v-card-actions>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import MailService from '@/services/MailService'
import UIService from '@/services/UIService'

/** Accounts of the organisation with the providers of letters. */
export default {
  name: 'MailProviders',
  components: {
    FormDialog
  },
  props: {
    hoaid: { type: String, required: true }
  },
  data: () => ({
    providers: [],
    sending: false
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.providers = await MailService.callProviders(this.hoaid, 'get')
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    edit ({ provider, name, fields, connected, test, values, choice }) {
      this.$refs.dialog.open({
        title: name, text: this.$t('mail.providers.' + provider + '.account'), values: { test: connected ? test : choice, ...values },
        fields: ({ test }) => [
          ...(choice ? [{ key: 'test', type: 'checkbox', label: this.$t('mail.providers.test') }] : []),
          ...fields.filter(({ live }) => !live || !test).map(({ key, secret }) => ({
            key, type: secret ? 'password' : 'text', required: !(secret && connected), label: this.$t('mail.providers.' + provider + '.' + key), hint: secret && connected ? this.$t('mail.providers.keep') : undefined
          }))
        ],
        save: data => MailService.callProviders(this.hoaid, 'put', provider, data), saved: () => this.refresh()
      })
    },
    askRemoval ({ provider, name }) {
      this.$refs.dialog.open({ title: name, text: this.$t('mail.providers.remove'), confirm: true, save: () => MailService.callProviders(this.hoaid, 'delete', provider), saved: () => this.refresh() })
    }
  }
}
</script>
