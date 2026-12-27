<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('mail.title') }}</h3>
    <p class="mb-4">{{ $t('mail.help') }}</p>
    <v-tabs v-model="tab">
      <v-tab value="letters">{{ $t('mail.title') }}</v-tab>
      <v-tab value="people">{{ $t('mail.people') }}</v-tab>
    </v-tabs>
    <v-tabs-window v-model="tab">
      <v-tabs-window-item value="letters">
        <ListFilter v-model="found" :items="mailings" :texts="getTexts" :selects="selects" />
        <v-data-table :headers="headers" :items="found" :items-per-page="25" :no-data-text="$t('mail.empty')">
          <template v-slot:item.created="{ item }">{{ $date(item.created) }}</template>
          <template v-slot:item.subject="{ item }">
            {{ item.subject }}
            <div class="text-medium-emphasis">{{ $t('mail.kinds.' + item.kind) }}</div>
          </template>
          <template v-slot:item.recipient="{ item }">{{ getName(item.recipient) }}</template>
          <template v-slot:item.way="{ item }">
            {{ getWay(item) }}
            <div v-if="item.number" class="text-medium-emphasis">{{ item.number }}</div>
            <div v-if="item.included" class="text-medium-emphasis">{{ $t('mail.included_letter') }}{{ item.units > 1 ? ' (' + item.units + ')' : '' }}</div>
            <div v-if="item.price !== undefined" class="text-medium-emphasis">{{ $money(item.price) }}</div>
          </template>
          <template v-slot:item.state="{ item }">
            <v-chip size="small" :color="getColor(item)">{{ $t('mail.states.' + item.state) }}</v-chip>
            <v-chip v-if="item.test" size="small" class="ml-1" color="orange-darken-4">{{ $t('mail.test') }}</v-chip>
            <div v-if="item.state === 'notified'" class="text-medium-emphasis">{{ $t('mail.until', { date: formatDay(item.deadline) }) }}</div>
            <div v-else-if="item.state === 'failed' || item.error" class="text-medium-emphasis">{{ $t('error.codes.' + (item.error || 'mail_failed')) }} {{ item.reason }}</div>
          </template>
          <template v-slot:item.actions="{ item }">
            <v-btn icon="mdi-eye" size="small" variant="text" :title="$t('form.view')" @click="show(item)"></v-btn>
            <template v-if="canWrite">
              <v-btn v-if="getNextStates(item).length > 0" icon="mdi-pencil" size="small" variant="text" :title="$t('mail.record')" @click="record(item)"></v-btn>
              <v-btn v-if="item.state === 'failed' && !item.reference && item.events.length === 0" icon="mdi-refresh" size="small" variant="text" :title="$t('mail.retry')" @click="retry(item)"></v-btn>
              <v-btn v-if="['prepared', 'queued', 'failed'].includes(item.state)" icon="mdi-cancel" size="small" variant="text" :title="$t('mail.cancel')" @click="cancel(item)"></v-btn>
            </template>
          </template>
        </v-data-table>
      </v-tabs-window-item>

      <v-tabs-window-item value="people">
        <p class="my-4">{{ $t(condoStore.isSCI ? 'mail.people_help_sci' : 'mail.people_help') }}</p>
        <v-table>
          <thead>
            <tr><th>{{ $t('user.name') }}</th><th>{{ $t('user.email') }}</th><th>{{ $t('mail.choice') }}</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="person in people" :key="person.key">
              <td>{{ person.name }}<div class="text-medium-emphasis">{{ $t('mail.groups.' + person.group) }}</div></td>
              <td>{{ person.email || '-' }}<div v-if="!person.address" class="text-medium-emphasis">{{ $t('error.codes.mail_noaddress') }}</div></td>
              <td>{{ $t('mail.choices.' + getChoice(person)) }}<div v-if="person.choicedate" class="text-medium-emphasis">{{ formatDay(person.choicedate) }} {{ person.note }}</div></td>
              <td class="text-right"><v-btn v-if="canWrite" icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="choose(person)"></v-btn></td>
            </tr>
          </tbody>
        </v-table>
      </v-tabs-window-item>
    </v-tabs-window>

    <v-dialog v-model="shown" max-width="700">
      <v-card v-if="current">
        <v-card-title class="text-wrap">{{ current.subject }} - {{ getName(current.recipient) }}</v-card-title>
        <v-card-text>
          <p v-if="current.channel === 'tracked'" class="mb-4">{{ $t('mail.help_tracked') }}</p>
          <v-table density="compact">
            <tbody>
              <tr v-for="(event, index) in current.events" :key="index">
                <td>{{ event.source === 'user' ? formatDay(event.date) : $datetime(event.date) }}</td>
                <td>{{ $t('mail.states.' + event.state) }}</td>
              </tr>
            </tbody>
          </v-table>
          <v-btn v-if="current.hash" class="ma-1" size="small" variant="tonal" prepend-icon="mdi-file-document" @click="save('/letter', current.subject)">{{ $t('mail.letter') }}</v-btn>
          <v-btn v-for="proof in current.proofs" :key="proof._id" class="ma-1" size="small" variant="tonal" prepend-icon="mdi-certificate" @click="save('/proof/' + proof._id, $t('mail.proofs.' + proof.type) + ' ' + (current.number || ''))">{{ $t('mail.proofs.' + proof.type) }}</v-btn>
        </v-card-text>
        <v-card-actions>
          <v-btn v-if="canWrite && current.channel === 'manual'" variant="text" @click="addProof(current)">{{ $t('mail.addproof') }}</v-btn>
          <v-btn v-if="canWrite && current.reference" variant="text" :disabled="sending" @click="refreshLetter(current)">{{ $t('mail.refresh') }}</v-btn>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="shown = false">{{ $t('form.close') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import ListFilter from '@/components/ListFilter.vue'
import MailService from '@/services/MailService'
import { getYears } from '@/utils/filter'
import sci, { getToday } from '@/utils/sci'

const NEXT = { prepared: ['deposited'], deposited: ['presented', 'received', 'refused', 'unclaimed', 'undeliverable'], presented: ['received', 'refused', 'unclaimed', 'undeliverable'] }
const COLORS = { received: 'success', refused: 'error', unclaimed: 'error', undeliverable: 'error', failed: 'error', canceled: undefined }

/** Letters of a condominium or an SCI: what became of each one, and how people want to be written to. */
export default {
  name: 'MailPage',
  mixins: [sci],
  components: {
    FormDialog,
    ListFilter
  },
  data: () => ({
    tab: 'letters',
    mailings: [],
    found: [],
    people: [],
    channels: [],
    services: {},
    shown: false,
    currentid: undefined,
    timer: undefined
  }),
  computed: {
    headers () {
      return [
        { title: this.$t('mail.date'), key: 'created' }, { title: this.$t('mail.letter'), key: 'subject' }, { title: this.$t('mail.recipient'), key: 'recipient', sortable: false },
        { title: this.$t('mail.way'), key: 'way', sortable: false }, { title: this.$t('mail.state'), key: 'state' }, { title: this.$t('form.actions'), key: 'actions', sortable: false }
      ]
    },
    selects () {
      const states = [...new Set(this.mailings.map(({ state }) => state))]
      return [
        { key: 'state', label: this.$t('mail.state'), items: states.map(value => ({ value, label: this.$t('mail.states.' + value) })), test: ({ state }, value) => state === value },
        { key: 'year', label: this.$t('form.year'), items: getYears(this.mailings.map(({ created }) => created)).map(year => ({ value: year, label: String(year) })), test: ({ created }, value) => new Date(created).getFullYear() === value }
      ]
    },
    current () {
      return this.mailings.find(({ _id }) => _id === this.currentid)
    }
  },
  mounted: function () {
    this.refresh()
  },
  beforeUnmount: function () {
    clearTimeout(this.timer)
    this.timer = null
  },
  methods: {
    async refresh () {
      clearTimeout(this.timer)
      try {
        const { mailings, people, channels, services } = await MailService.call(this.condoid, 'get')
        Object.assign(this, { mailings, people, channels, services })
        // They are sent one after the other
        if (this.timer !== null && mailings.some(({ state, channel }) => ['queued', 'sending'].includes(state) || (channel === 'tracked' && state === 'deposited'))) {
          this.timer = setTimeout(() => this.refresh(), 3000)
        }
      } catch (error) {
        this.showError(error)
      }
    },
    getTexts ({ subject, recipient, number }) {
      return [subject, this.getName(recipient), number]
    },
    getName ({ firstname, lastname, company }) {
      return company || [firstname, lastname].filter(Boolean).join(' ')
    },
    getWay ({ channel, method }) {
      const service = this.services[channel]
      return service ? service.name + ' - ' + this.$t('mail.methods.' + method + (method === 'electronic' && !service.qualified ? '_unsure' : '')) : this.$t(channel === 'tracked' ? 'mail.tracked' : 'mail.manual.' + method)
    },
    getColor ({ state }) {
      return state in COLORS ? COLORS[state] : 'primary'
    },
    getChoice ({ paper, consent }) {
      return paper ? 'paper' : (consent ? 'consent' : 'none')
    },
    getNextStates ({ channel, method, state }) {
      return channel === 'manual' ? [...(NEXT[state] || []), ...(state === 'prepared' && method === 'hand' ? ['received'] : [])] : []
    },
    show ({ _id }) {
      this.currentid = _id
      this.shown = true
    },
    async save (path, name) {
      try {
        await MailService.save(this.condoid, '/' + this.currentid + path, name.trim())
      } catch (error) {
        this.showError(error)
      }
    },
    record (mailing) {
      const states = this.getNextStates(mailing)
      this.openForm({
        title: this.$t('mail.record'), values: { state: mailing.method === 'hand' ? 'received' : states[0], date: getToday(), number: mailing.number, price: mailing.price },
        fields: [
          { key: 'state', type: 'select', label: this.$t('mail.state'), required: true, items: states.map(value => ({ value, label: this.$t('mail.states.' + value) })) },
          { key: 'date', type: 'date', label: this.$t('mail.date'), required: true },
          ...(mailing.method === 'hand' ? [] : [{ key: 'number', label: this.$t('mail.number') }, { key: 'price', type: 'money', label: this.$t('mail.price') }])
        ],
        save: values => MailService.call(this.condoid, 'put', '/' + mailing._id + '/state', values)
      })
    },
    retry (mailing) {
      const code = this.channels.find(({ channel }) => channel === mailing.channel)?.code
      this.openForm({
        title: this.$t('mail.retry'), text: this.$t(mailing.error === 'mail_uncertain' ? 'mail.retry_uncertain' : 'mail.retry_help'), confirm: !code, values: {},
        fields: code ? [{ key: 'code', label: this.$t('mail.code'), hint: this.$t('mail.code_help'), required: true }] : [], save: ({ code }) => MailService.call(this.condoid, 'put', '/' + mailing._id + '/retry', { code })
      })
    },
    cancel ({ _id }) {
      this.openForm({ title: this.$t('mail.cancel'), text: this.$t('mail.cancel_help'), confirm: true, save: () => MailService.call(this.condoid, 'put', '/' + _id + '/cancel') })
    },
    addProof ({ _id }) {
      this.openForm({
        title: this.$t('mail.addproof'), fields: [{ key: 'file', type: 'file', label: this.$t('mail.scan'), accept: 'application/pdf', required: true }], save: ({ file }) => MailService.uploadProof(this.condoid, _id, file)
      })
    },
    refreshLetter ({ _id }) {
      return this.run(() => MailService.call(this.condoid, 'put', '/' + _id + '/refresh'))
    },
    choose (person) {
      this.openForm({
        title: person.name, text: this.$t('mail.choice_help'), values: { choice: this.getChoice(person), date: person.choicedate?.slice(0, 10) || getToday(), note: person.note },
        fields: [
          { key: 'choice', type: 'select', label: this.$t('mail.choice'), required: true, items: ['none', 'consent', 'paper'].map(value => ({ value, label: this.$t('mail.choices.' + value) })) },
          { key: 'date', type: 'date', label: this.$t('mail.choice_date'), required: true }, { key: 'note', label: this.$t('mail.note'), hint: this.$t('mail.note_help') }
        ],
        save: ({ choice, date, note }) => MailService.call(this.condoid, 'put', '/choice', { key: person.key, paper: choice === 'paper', consent: choice === 'consent', date, note: note || '' })
      })
    }
  }
}
</script>
