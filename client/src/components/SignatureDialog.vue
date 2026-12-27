<template>
  <v-dialog v-model="shown" max-width="900" :persistent="sending" scrollable>
    <v-card v-if="options">
      <v-card-title class="text-wrap">{{ $t('sign.title') }} - {{ options.document.name }}</v-card-title>
      <v-form @submit.prevent="$validated($event, start)" class="signature-form">
        <v-card-text>
          <v-select v-if="ways.length > 1" v-model="channel" :label="$t('sign.way')" :items="ways" item-title="label" item-value="value" :disabled="sending"></v-select>
          <template v-if="isOwn">
            <p class="mb-3">{{ $t('sign.help') }}</p>
            <v-alert type="info" variant="tonal" density="compact" class="mb-3">{{ $t('sign.level') }}</v-alert>
            <v-alert v-if="!way.email" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mb-3">{{ $t('sign.noemail') }}</v-alert>
          </template>
          <template v-else>
            <p class="mb-3">{{ $t('sign.provider_help', { name: way.name }) }}<template v-if="way.channel === 'included'"> {{ $t('sign.included_help', { units: Math.ceil(signers.length / way.people), left: way.left }) }}</template></p>
            <v-alert v-if="way.test" type="warning" color="orange-darken-4" variant="tonal" density="compact" class="mb-3">{{ $t('sign.test_help') }}</v-alert>
          </template>
          <PeopleFields v-model="signers" :label="$t('sign.signers')" :columns="columns" :disabled="sending" />
          <v-autocomplete v-if="people.length > 0" v-model="person" :items="people" item-title="label" item-value="key" :label="$t('sign.add_person')" :disabled="sending" density="compact" class="mt-2" hide-details @update:model-value="add"></v-autocomplete>
        </v-card-text>
        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" :disabled="sending" @click="shown = false">{{ $t('form.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" type="submit" :disabled="sending">{{ $t('sign.start') }}</v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>
</template>

<script>
import PeopleFields from '@/components/form/PeopleFields.vue'
import SignatureService from '@/services/SignatureService'
import UIService from '@/services/UIService'

const ROLES = ['president', 'secretary', 'scrutineers', 'lessor', 'tenant']

/** Ask some people to sign a document: opened with `open(condoid, docid)`. */
export default {
  name: 'SignatureDialog',
  components: {
    PeopleFields
  },
  emits: ['started'],
  data: () => ({
    shown: false,
    sending: false,
    condoid: undefined,
    options: undefined,
    channel: 'own',
    person: undefined,
    signers: []
  }),
  computed: {
    ways () {
      return this.options.channels.map(({ channel, name, test, left }) => ({ value: channel, label: channel === 'own' ? this.$t('sign.own') : name + (channel === 'included' ? ' - ' + this.$t('mail.included', { left }) : '') + (test ? ' (' + this.$t('connector.test') + ')' : '') }))
    },
    way () {
      return this.options.channels.find(({ channel }) => channel === this.channel)
    },
    isOwn () {
      return this.channel === 'own'
    },
    columns () {
      return [
        { key: 'role', label: this.$t('sign.role') },
        { key: 'firstname', label: this.$t('sign.firstname'), required: true },
        { key: 'lastname', label: this.$t('sign.lastname'), required: !this.isOwn },
        { key: 'email', label: this.$t('sign.email'), type: 'email', required: !this.isOwn }
      ]
    },
    people () {
      return this.options.people.map(person => ({ ...person, label: this.getName(person) + (person.email ? ' (' + person.email + ')' : '') }))
    }
  },
  methods: {
    getName ({ company, firstname, lastname }) {
      return [firstname, lastname].filter(Boolean).join(' ') || company
    },
    async open (condoid, docid) {
      try {
        const options = await SignatureService.call(condoid, 'get', '/document/' + docid)
        const signers = options.signers.map(({ role, ...signer }) => ({ ...signer, role: this.$t('sign.roles.' + role) }))
        Object.assign(this, { condoid, options, signers: signers.length > 0 ? signers : [{}], channel: 'own', person: undefined, shown: true })
      } catch (error) {
        UIService.showRestError(error)
      }
    },
    add (key) {
      const person = this.options.people.find(item => item.key === key)
      if (person) {
        const { firstname, lastname, company, email } = person
        const signer = { firstname: firstname || company, lastname, email }
        const isEmpty = ({ firstname, lastname, email }) => !firstname && !lastname && !email
        this.signers = [...this.signers.filter(item => !isEmpty(item)), signer]
      }
      this.$nextTick(() => { this.person = undefined })
    },
    async start () {
      this.sending = true
      try {
        // The known roles are written in the language of the document
        const signers = this.signers.map(({ role, ...signer }) => ({ ...signer, role: ROLES.find(key => this.$t('sign.roles.' + key) === role) || role }))
        await SignatureService.call(this.condoid, 'post', '', { document: this.options.document._id, channel: this.channel, signers })
        this.shown = false
        this.$emit('started', this.options.document._id)
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    }
  }
}
</script>
<style scoped>
.signature-form {
  overflow-y: auto;
}
</style>
