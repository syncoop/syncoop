<template>
  <div v-if="!['pdfsign', 'listingfeed', 'aiprovider', 'crmprovider'].includes(kind) || providers.length">
    <p class="my-4">{{ $t(kind + '.providers.' + (own ? 'help_user' : 'help')) }}</p>
    <p v-if="isCopy" class="mb-4">{{ $t(kind + '.providers.help_more') }}</p>
    <p v-if="isCopy && loaded && providers.length === 0">{{ $t(kind + '.providers.none') }}</p>
    <v-card v-for="provider in providers" :key="provider.provider" class="mb-4" variant="outlined">
      <v-card-title>{{ provider.name }}
        <v-chip v-if="provider.off" size="small">{{ $t('connector.off') }}</v-chip>
        <v-chip v-else-if="provider.connected" size="small" :color="provider.broken ? 'error' : (provider.test ? 'orange-darken-4' : 'success')">{{ $t('connector.' + (provider.broken ? 'broken' : (provider.test ? 'test' : 'connected'))) }}</v-chip>
      </v-card-title>
      <v-card-text>
        <p>{{ provider.private ? getText(provider.description, locale) : $t(kind + '.providers.' + provider.provider + '.help') }}</p>
        <p v-if="provider.account">{{ $t('drive.account', { account: provider.account }) }}</p>
        <p v-if="provider.validto">{{ $t('connector.validto', { date: $date(provider.validto) }) }}</p>
        <a :href="provider.website" target="_blank" rel="noopener noreferrer">{{ provider.website }}</a>
        <DriveState v-if="provider.drive" :state="provider.drive" :run="() => call('post', provider.provider + '/copy')" @change="provider.drive = $event" />
        <DriveState v-if="provider.state" kind="agenda" :state="provider.state" :run="() => call('post', provider.provider + '/copy')" @change="provider.state = $event" />
      </v-card-text>
      <v-card-actions>
        <v-btn v-if="provider.socialLogin && !provider.off && hoaid" @click="socialLogin(provider)">OAuth · {{ provider.name }}</v-btn>
        <v-btn v-if="provider.connect && !provider.off" color="primary" variant="text" @click="connect(provider)">{{ $t(provider.connected ? 'drive.reconnect' : 'connector.connect') }}</v-btn>
        <v-btn v-if="!provider.off && (!provider.connect || (own && provider.connected))" color="primary" variant="text" @click="edit(provider)">{{ $t(provider.connected ? 'form.edit' : 'connector.connect') }}</v-btn>
        <v-btn v-if="provider.connected" variant="text" @click="askRemoval(provider)">{{ $t('form.remove') }}</v-btn>
      </v-card-actions>
    </v-card>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import HOAService from '@/services/HOAService'
import DriveState from '@/components/DriveState.vue'
import FormDialog from '@/components/FormDialog.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import UserService from '@/services/UserService'
import { getText } from '@/utils/module'

/** Accounts of a condominium, an SCI, an organisation or a user with external providers. They are always optional. */
export default {
  name: 'ConnectorAccounts',
  components: {
    DriveState,
    FormDialog
  },
  props: {
    condoid: { type: String, default: undefined },
    hoaid: { type: String, default: undefined }, // Instead of `condoid`, for the letters, the signatures, the text messages and the drive
    own: { type: Boolean, default: false }, // The ones of the user
    kind: { type: String, required: true } // Texts: `mail`, `sign`, `online`, `einvoice`, `register`, `drive`, `agenda`, `sms` or `bankaccount`
  },
  emits: ['change'],
  data: () => ({
    providers: [],
    loaded: false
  }),
  computed: {
    /** Something is sent there by itself. */
    isCopy () {
      return ['drive', 'agenda'].includes(this.kind)
    },
    locale () {
      return this.$i18n.locale
    },
    path () {
      if (['listingfeed', 'crmprovider'].includes(this.kind)) return '/office/agency/' + this.kind
      if (this.kind === 'aiprovider') return '/aiprovider'
      return { mail: '/mail', sign: '/signature', pdfsign: '/pdfsign', online: '/payments/accounts', einvoice: '/einvoices/accounts', register: '/register/accounts', drive: '/drive', agenda: '/calendar', sms: '/sms', bankaccount: '/bank/providers' }[this.kind]
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    getText,
    call (method, provider = '', data = undefined) {
      const path = this.path + (provider && '/' + provider)
      if (this.own) {
        return UserService.call(method, path.slice(1), data)
      }
      return this.hoaid ? ConnectorService.callOrganisation(this.hoaid, method, path, data) : ConnectorService.call(this.condoid, method, path, data)
    },
    async socialLogin ({ provider, name, values }) {
      const account = window.prompt(name + ' · ID', values?.account || '')
      if (!account) return
      try {
        const { url } = await HOAService.socialLogin(this.hoaid, provider, { account })
        const state = new URL(url).searchParams.get('state')
        sessionStorage.setItem('social-' + state, JSON.stringify({ hoa: this.hoaid, provider, back: location.href }))
        location.assign(url)
      } catch (error) { UIService.showRestError(error) }
    },
    async refresh () {
      try {
        this.providers = await this.call('get')
        this.loaded = true
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    async changed () {
      await this.refresh()
      this.$emit('change')
    },
    /** Which documents a user wants on their own drive. */
    getChoices (drive) {
      return this.own && this.kind === 'drive' ? { shared: drive?.shared ?? true, personal: drive?.personal ?? true } : {}
    },
    getChoiceFields () {
      return this.own && this.kind === 'drive' ? ['shared', 'personal'].map(key => ({ key, type: 'checkbox', label: this.$t(this.kind + '.' + key) })) : []
    },
    /** The access is given on the page of the service, which sends the user back to `DriveCallback`. */
    connect ({ provider, name, private: isPrivate, description, drive }) {
      this.$refs.dialog.open({
        title: name, text: isPrivate ? getText(description, this.locale) : this.$t(this.kind + '.providers.' + provider + '.account'), values: this.getChoices(drive), fields: this.getChoiceFields(), button: this.$t('drive.continue', { name }),
        save: data => this.call('post', provider + '/connection', data), saved: ({ url }) => window.location.assign(url)
      })
    },
    /** Some accounts tell by themselves whether they are test ones. */
    edit ({ provider, name, private: isPrivate, fields, connected, shared, test, values, choice, connect, drive }) {
      const hasChoice = choice && provider !== 'superpdp'
      this.$refs.dialog.open({
        title: name, text: isPrivate || connect ? undefined : this.$t(this.kind + '.providers.' + provider + '.account'), values: { test: connected ? test : hasChoice, ...values, ...this.getChoices(drive) },
        fields: ({ test: isTest }) => [
          ...(hasChoice ? [{ key: 'test', type: 'checkbox', label: this.$t('connector.test_choice') }] : []),
          ...fields.filter(({ live }) => !live || !isTest).map(({ key, label, secret, optional }) => ({
            key, type: key === 'pem' ? 'textarea' : (secret ? 'password' : 'text'), required: !optional && !(secret && (connected || shared)), label: isPrivate ? getText(label, this.locale) || key : this.$t(this.kind + '.providers.' + provider + '.' + (key === 'account' ? 'account_label' : key)), hint: secret && (connected || shared) ? this.$t(connected ? 'connector.keep' : 'connector.shared') : undefined
          })),
          ...this.getChoiceFields()
        ],
        save: data => this.call('put', provider, data), saved: () => this.changed()
      })
    },
    askRemoval ({ provider, name }) {
      this.$refs.dialog.open({ title: name, text: this.$t(this.kind + '.providers.remove'), confirm: true, save: () => this.call('delete', provider), saved: () => this.changed() })
    }
  }
}
</script>
