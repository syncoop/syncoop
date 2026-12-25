<template>
  <v-dialog v-model="shown" max-width="800" :persistent="sending" scrollable>
    <v-card v-if="options">
      <v-card-title class="text-wrap">{{ $t('mail.send') }} - {{ options.document.name }}</v-card-title>
      <v-card-text>
        <v-select v-model="kind" :label="$t('mail.kind')" :items="kinds" item-title="label" item-value="value" :disabled="options.fixed || sending"></v-select>
        <p v-if="options.assembly?.region === 'fr'" class="mb-4">{{ $t('mail.delay_' + kind) }}</p>
        <v-select v-model="way" :label="$t('mail.way')" :items="ways" item-title="label" item-value="value" :disabled="sending"></v-select>
        <p class="mb-2">{{ $t(isProvider ? (channel === 'included' ? 'mail.help_included' : 'mail.help_provider') : 'mail.help_' + channel + (channel === 'manual' ? '' : '_sender'), { left: selectedWay.left, units: selectedWay.units }) }}</p>
        <v-alert v-if="selectedWay.test" type="info" variant="tonal" density="compact" class="mb-2">{{ $t('mail.test_help') }}</v-alert>
        <template v-if="needsWarning">
          <v-alert type="warning" color="orange-darken-4" variant="tonal" density="compact">{{ $t('mail.notregistered') }}</v-alert>
          <v-checkbox v-model="acknowledged" :label="$t('mail.acknowledge')" :disabled="sending" density="compact" hide-details></v-checkbox>
        </template>
        <v-text-field v-if="selectedWay.code" v-model="code" :label="$t('mail.code')" :hint="$t('mail.code_help')" persistent-hint :disabled="sending" autocomplete="one-time-code" class="mb-4"></v-text-field>

        <v-list-subheader>{{ $t('mail.recipients') }} ({{ recipients.length }})</v-list-subheader>
        <v-btn v-if="available.length > 1" size="small" variant="text" :disabled="sending" @click="toggleAll">{{ $t(recipients.length === available.length ? 'mail.none' : 'mail.all') }}</v-btn>
        <v-checkbox v-for="person in shownPeople" :key="person.key" :model-value="recipients.includes(person.key)" @update:model-value="toggle(person.key)" :label="getLabel(person)" :disabled="sending || !!getProblem(person)" :messages="getProblem(person)" density="compact"
          :hide-details="!getProblem(person)"></v-checkbox>
        <p v-if="options.people.length === 0">{{ $t('form.nodata') }}</p>
      </v-card-text>
      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" :disabled="sending" @click="shown = false">{{ $t('form.cancel') }}</v-btn>
        <v-btn color="primary" variant="text" :disabled="!canSend" @click="send">{{ $t(channel === 'manual' ? 'mail.prepare' : 'mail.send_count', { count: recipients.length }) }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
import MailService from '@/services/MailService'
import UIService from '@/services/UIService'

/** Send a document to some people: opened with `open(condoid, docid)`. */
export default {
  name: 'MailDialog',
  data: () => ({
    shown: false,
    sending: false,
    condoid: undefined,
    options: undefined,
    kind: undefined,
    way: undefined,
    chosen: [],
    acknowledged: false,
    code: ''
  }),
  computed: {
    kinds () {
      return this.options.kinds.map(value => ({ value, label: this.$t('mail.kinds.' + value) }))
    },
    ways () {
      return this.options.channels.flatMap(({ channel, name, methods, ...values }) => methods.map(method => ({
        ...values, channel, method, value: channel + ':' + method, label: channel === 'included' ? this.$t('mail.included', { left: values.left }) + ' - ' + this.$t('mail.methods.' + method) : name ? name + ' - ' + this.$t('mail.methods.' + method + (method === 'electronic' && !values.qualified ? '_unsure' : '')) : this.$t(channel === 'tracked' ? 'mail.tracked' : 'mail.manual.' + method)
      })))
    },
    selectedWay () {
      return this.ways.find(({ value }) => value === this.way) || {}
    },
    channel () {
      return this.selectedWay.channel
    },
    isProvider () {
      return !['manual', 'tracked'].includes(this.channel)
    },
    needsWarning () {
      const { method, qualified } = this.selectedWay
      return this.options.registered.includes(this.kind) && !['registered', 'hand'].includes(method) && !(method === 'electronic' && qualified)
    },
    /** The former tenants are only there when the document is for them. */
    shownPeople () {
      return this.options.people.filter(({ ended, key }) => !ended || this.options.selected.includes(key))
    },
    available () {
      return this.shownPeople.filter(person => !this.getProblem(person)).map(({ key }) => key)
    },
    recipients () {
      return this.available.filter(key => this.chosen.includes(key))
    },
    canSend () {
      return !this.sending && this.recipients.length > 0 && (!this.needsWarning || this.acknowledged) && (!this.selectedWay.code || !!this.code)
    }
  },
  methods: {
    async open (condoid, docid) {
      try {
        const options = await MailService.call(condoid, 'get', '/document/' + docid)
        Object.assign(this, { condoid, options, kind: options.kind, chosen: [...options.selected], acknowledged: false, code: '' })
        // What the law asks for first, otherwise the free one
        const needed = options.registered.includes(options.kind)
        this.way = (needed ? undefined : this.ways.find(({ channel }) => channel === 'tracked')?.value) || this.ways[0].value
        this.shown = true
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    getLabel ({ name, group, email }) {
      return name + ' (' + this.$t('mail.groups.' + group) + ')' + (this.selectedWay.method === 'electronic' && email ? ' - ' + email : '')
    },
    /** The server checks the same rules. */
    getProblem ({ email, paper, consent, company, group, address }) {
      const { channel, method } = this.selectedWay
      let problem
      if (method === 'electronic') {
        problem = (!email && 'mail_noemail') || (paper && 'mail_paper') || (channel !== 'tracked' && !company && !consent && group !== 'owner' && 'mail_consent')
      } else if (channel !== 'manual' && !address) {
        problem = 'mail_noaddress'
      }
      return problem ? this.$t('error.codes.' + problem) : undefined
    },
    toggle (key) {
      this.chosen = this.chosen.includes(key) ? this.chosen.filter(other => other !== key) : [...this.chosen, key]
    },
    toggleAll () {
      this.chosen = this.recipients.length === this.available.length ? [] : [...this.available]
    },
    async send () {
      this.sending = true
      try {
        const { channel, method } = this.selectedWay
        await MailService.call(this.condoid, 'post', '', { document: this.options.document._id, kind: this.kind, channel, method, recipients: this.recipients, acknowledged: this.acknowledged, code: this.code || undefined })
        this.shown = false
        this.$router.push('/condominium/' + this.condoid + '/mail')
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
