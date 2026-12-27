<template>
  <v-card>
    <v-card-title>{{ $t('sci.letters.title') }}</v-card-title>
    <v-alert v-if="isFarm" class="mx-4" type="info" variant="tonal">
      {{ $t('sci.rural.contract') }}
      <a href="https://entreprendre.service-public.gouv.fr/vosdroits/F32147" target="_blank" rel="noopener noreferrer">{{ $t('sci.rural.contract_link') }}</a>
    </v-alert>
    <v-alert v-else-if="loaded && !hasContract" class="mx-4" type="info" variant="tonal">
      {{ $t('sci.letters.lease_missing') }}
      <template v-slot:append><v-btn color="primary" :disabled="sending" @click="create('lease')">{{ $t('sci.letters.lease_create') }}</v-btn></template>
    </v-alert>
    <v-alert v-if="loaded && jointRule && !hasContract" class="mx-4 mt-2" type="info" variant="tonal" density="compact">{{ $t('sci.joint.rule_' + jointRule) }}</v-alert>
    <v-table v-if="letters.length > 0" density="compact">
      <tbody>
        <tr v-for="letter in letters" :key="letter._id">
          <td>{{ formatDay(letter.date) }}</td>
          <td>{{ $t('sci.letters.' + letter.kind) }} {{ letter.values.figures?.period }}<div v-if="letter.sent?.length" class="text-medium-emphasis">{{ $t('sci.letters.sent', { date: formatDay(letter.sent.at(-1)) }) }}</div></td>
          <td class="text-right">
            <v-btn v-if="letter.document" icon="mdi-eye" size="small" variant="text" :title="$t('form.view')" @click="open(letter.document)"></v-btn>
            <v-btn v-if="letter.document && hasEmail" icon="mdi-email-fast" size="small" variant="text" :title="$t('sci.letters.send')" @click="send(letter)"></v-btn>
            <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askRemoval($t('sci.letters.' + letter.kind), '/letter/' + letter._id)"></v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>
    <v-card-text>
      <v-btn v-for="kind in kinds" :key="kind" class="mr-2 mb-2" size="small" variant="tonal" :disabled="sending" @click="create(kind)">{{ $t('sci.letters.' + kind) }}</v-btn>
      <p class="mt-2 text-medium-emphasis">{{ $t('sci.letters.help') }}</p>
    </v-card-text>

    <v-card-title>{{ $t('sci.inspections.title') }}</v-card-title>
    <v-table v-if="inspections.length > 0" density="compact">
      <tbody>
        <tr v-for="inspection in inspections" :key="inspection._id">
          <td>{{ formatDay(inspection.date) }}</td><td>{{ $t('sci.inspections.type_' + inspection.type) }}</td>
          <td class="text-right">
            <template v-if="!isUsed(inspection)">
              <v-btn size="small" variant="text" :disabled="sending" @click="createLetter('inspection', { inspection: inspection._id })">{{ $t('sci.inspections.generate') }}</v-btn>
              <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="inspect(inspection)"></v-btn>
              <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askRemoval($t('sci.inspections.type_' + inspection.type), '/inspection/' + inspection._id)"></v-btn>
            </template>
          </td>
        </tr>
      </tbody>
    </v-table>
    <v-card-actions>
      <v-btn v-for="type in ['in', 'out']" :key="type" color="primary" variant="text" @click="inspect({ type })">{{ $t('sci.inspections.add_' + type) }}</v-btn>
    </v-card-actions>
    <FormDialog ref="dialog" />
    <InspectionDialog ref="inspection" @save="saveInspection" />
  </v-card>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import InspectionDialog from '@/components/sci/InspectionDialog.vue'
import SCIService from '@/services/SCIService'
import { getJointRule, isFurnished, isRural } from '@/utils/lease'
import { getFurniture, getInspectionRooms, getLetterFields, getLetterValues } from '@/utils/letters'
import sci, { getToday } from '@/utils/sci'

/** Contract, letters and inspections of a lease. */
export default {
  name: 'LeaseDocuments',
  mixins: [sci],
  components: {
    FormDialog,
    InspectionDialog
  },
  props: {
    lease: { type: Object, required: true }
  },
  data: () => ({
    loaded: false,
    jointRule: undefined, // Agreement needed between several owners
    letters: [],
    inspections: []
  }),
  computed: {
    isFarm () {
      return isRural(this.lease)
    },
    hasEmail () {
      return this.lease.tenants.some(({ email }) => email)
    },
    hasContract () {
      return this.letters.some(({ kind }) => kind === 'lease')
    },
    kinds () {
      return [...(this.isFarm ? [] : ['lease']), 'guarantee', 'insurance', ...(this.lease.index ? ['revision'] : []), ...(this.lease.late > 0 ? ['formalnotice'] : [])]
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        const [letters, inspections] = await Promise.all(['letters', 'inspections'].map(name => this.get('/lease/' + this.lease._id + '/' + name)))
        if (this.isOwner && (await this.get('/associates')).filter(({ usufruct }) => usufruct > 0).length > 1) {
          this.jointRule = getJointRule(this.lease, this.lease.refs.property)
        }
        Object.assign(this, { letters, inspections, loaded: true })
      } catch (error) {
        this.showError(error)
      }
    },
    open (document) {
      this.$router.push('/condominium/' + this.condoid + '/document/' + document)
    },
    isUsed ({ _id }) {
      return this.letters.some(({ inspection, document }) => inspection === _id && document)
    },
    createLetter (kind, values = {}) {
      return this.run(() => SCIService.post(this.condoid, '/lease/' + this.lease._id + '/letter', { kind, ...values }))
    },
    create (kind, call = undefined) {
      const options = { lease: this.lease, property: this.lease.refs.property, regime: this.regime }
      const fields = getLetterFields(this.$t, kind, options)
      if (fields.length === 0) {
        return this.createLetter(kind, { call })
      }
      // What was written for the previous one
      const previous = this.letters.find(letter => letter.kind === kind)?.values
      this.openForm({
        title: this.$t('sci.letters.' + kind), text: this.$t('sci.letters.' + kind + '_help') + (kind === 'lease' && this.lease.kind === 'other' && options.property?.type !== 'dwelling' ? '\n\n' + this.$t('sci.rural.warning') : '') + (kind === 'lease' && this.jointRule ? '\n\n' + this.$t('sci.joint.rule_' + this.jointRule) : ''), fields, width: 900, values: { ...getLetterValues(kind, options), ...previous },
        save: ({ figures, ...values }) => SCIService.post(this.condoid, '/lease/' + this.lease._id + '/letter', { kind, values: Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null && value !== undefined && value !== '')) }),
        // To read and print it
        saved: letter => kind === 'lease' && letter?.document ? this.open(letter.document) : this.refresh()
      })
    },
    send ({ _id, kind }) {
      this.openForm({ title: this.$t('sci.letters.send'), text: this.$t('sci.letters.send_help', { name: this.$t('sci.letters.' + kind) }), confirm: true, save: () => SCIService.post(this.condoid, '/letter/' + _id + '/send') })
    },
    /** The state when the tenant leaves starts from the rooms of their arrival. */
    inspect (inspection) {
      const entry = this.inspections.findLast(({ type }) => type === 'in')
      const base = inspection.type === 'out' && entry ? { rooms: entry.rooms.map(room => ({ ...room, items: room.items.map(item => ({ ...item, comment: '' })) })), meters: entry.meters.map(({ label }) => ({ label })), keys: entry.keys, furniture: entry.furniture?.map(item => ({ ...item, comment: '' })) } : { ...getInspectionRooms(), ...(isFurnished(this.lease) && { furniture: getFurniture() }) }
      this.$refs.inspection.open(inspection._id ? { ...inspection, ...(isFurnished(this.lease) && { furniture: inspection.furniture || [] }) } : { ...base, ...inspection, date: getToday() })
    },
    async saveInspection ({ _id, type, date, address, meters, keys, rooms, furniture, note }) {
      const body = { lease: this.lease._id, type, date, address, meters, keys, rooms, furniture, note }
      if (await this.run(() => _id ? SCIService.put(this.condoid, '/inspection/' + _id, body) : SCIService.post(this.condoid, '/inspection', body))) {
        this.$refs.inspection.close()
      }
    }
  }
}
</script>
