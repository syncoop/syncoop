<template>
  <div v-if="matter" class="w-100">
    <h3 class="text-headline-large mb-5">n° {{ matter.num }} - {{ matter.title }}</h3>
    <v-row>
      <v-col cols="12" md="7">
        <v-card class="mb-6">
          <v-card-title class="d-flex flex-wrap ga-2 align-center">
            <v-icon :icon="icons[matter.type]"></v-icon>{{ $t('matter.types.' + matter.type) }}
            <v-chip size="small" :color="colors[matter.state]">{{ $t('matter.states.' + matter.state) }}</v-chip>
            <v-chip v-if="matter.urgent && !isOver(matter)" size="small" color="red">{{ $t('matter.urgent') }}</v-chip>
            <v-chip size="small" variant="outlined">{{ $t(matter.shared ? 'matter.seen_all' : 'matter.seen_some') }}</v-chip>
          </v-card-title>
          <v-card-text>
            <p v-if="matter.description" class="text-pre-line mb-4">{{ matter.description }}</p>
            <div v-if="matter.place || matter.target">{{ $t('matter.place') }}: {{ [matter.place, getPlace(matter.target)].filter(Boolean).join(' - ') }}</div>
            <div v-if="matter.authorname">{{ $t('matter.author') }}: {{ matter.authorname }}</div>
            <div v-if="supplierName">{{ $t('supplier.one') }}: {{ supplierName }}</div>
            <div v-if="matter.cost !== undefined">{{ $t('matter.cost') }}: <MoneyValue :value="matter.cost" nomark /></div>
            <template v-if="matter.insurance">
              <div v-if="matter.insurance.company || matter.insurance.reference">{{ $t('matter.insurance.title') }}: {{ [matter.insurance.company, matter.insurance.reference].filter(Boolean).join(' - ') }}</div>
              <div v-for="key in ['declared', 'expert'].filter(name => matter.insurance[name])" :key="key">{{ $t('matter.insurance.' + key) }}: {{ formatDay(matter.insurance[key]) }}</div>
              <div v-if="matter.insurance.paid !== undefined">{{ $t('matter.insurance.paid') }}: <MoneyValue :value="matter.insurance.paid" nomark /></div>
            </template>
            <v-alert v-if="canWrite && matter.type === 'claim' && !matter.insurance?.declared" type="warning" variant="tonal" density="compact" class="mt-4">{{ $t('matter.claim_help') }}</v-alert>
          </v-card-text>
          <v-card-actions v-if="canWrite" class="flex-wrap">
            <v-btn color="primary" variant="text" @click="changeState">{{ $t('matter.state') }}</v-btn>
            <PosterDialog :matter="matter" :company="supplierName" />
            <v-btn variant="text" @click="edit">{{ $t('form.edit') }}</v-btn>
            <v-btn color="error" variant="text" @click="askDelete(matter.title, '/matters/' + matter._id, () => $router.push(link + 'matters'))">{{ $t('form.remove') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-card class="mb-6">
          <v-card-title>{{ $t('matter.files') }}</v-card-title>
          <v-card-text class="d-flex flex-wrap ga-4">
            <div v-for="file in matter.files" :key="file._id" class="matter-file">
              <v-img v-if="photos[file._id]" :src="photos[file._id]" :alt="file.name" height="120" cover class="rounded cursor-pointer" @click="open(file)"></v-img>
              <v-btn v-else variant="tonal" height="120" block :title="file.name" @click="open(file)"><v-icon size="large">{{ file.filetype === 'pdf' ? 'mdi-file-pdf-box' : 'mdi-image' }}</v-icon></v-btn>
              <div class="d-flex align-center">
                <span class="text-truncate" :title="file.name">{{ file.name }}</span>
                <v-icon v-if="file.managers" size="small" class="ml-1" :title="$t('matter.managers')">mdi-lock</v-icon>
                <v-spacer></v-spacer>
                <v-btn v-if="canWrite || file.mine" icon="mdi-delete" size="x-small" variant="text" :title="$t('form.remove')" @click="askDelete(file.name, '/matters/' + matter._id + '/file/' + file._id)"></v-btn>
              </div>
            </div>
            <span v-if="matter.files.length === 0">{{ $t('matter.nofile') }}</span>
          </v-card-text>
          <v-card-actions v-if="canAnswer"><v-btn variant="text" prepend-icon="mdi-paperclip" @click="addFiles">{{ $t('matter.addfile') }}</v-btn></v-card-actions>
        </v-card>

        <v-card v-if="condoStore.canAudit" class="mb-6">
          <v-card-title>{{ $t('matter.quotes') }}</v-card-title>
          <v-table v-if="matter.quotes.length > 0" density="compact">
            <tbody>
              <tr v-for="quote in matter.quotes" :key="quote._id">
                <td>{{ quote.label }}<div class="text-medium-emphasis">{{ [getSupplier(quote.supplier), formatDay(quote.date)].filter(Boolean).join(' - ') }}</div></td>
                <td class="text-right"><MoneyValue :value="quote.amount" nomark /></td>
                <td class="text-right text-no-wrap">
                  <v-chip v-if="quote.chosen" size="small" color="green-darken-2">{{ $t('matter.chosen') }}</v-chip>
                  <template v-if="canWrite">
                    <v-btn v-if="!quote.chosen" size="small" variant="text" :disabled="sending" @click="run(() => call('put', '/matters/' + matter._id + '/quote/' + quote._id))">{{ $t('matter.choose') }}</v-btn>
                    <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askDelete(quote.label, '/matters/' + matter._id + '/quote/' + quote._id)"></v-btn>
                  </template>
                </td>
              </tr>
            </tbody>
          </v-table>
          <v-card-text v-else>{{ $t('matter.noquote') }}</v-card-text>
          <v-card-actions v-if="canWrite"><v-btn variant="text" prepend-icon="mdi-plus" @click="addQuote">{{ $t('matter.addquote') }}</v-btn></v-card-actions>
        </v-card>
      </v-col>
      <v-col cols="12" md="5">
        <v-card>
          <v-card-title>{{ $t('matter.follow') }}</v-card-title>
          <v-card-text>
            <v-timeline density="compact" side="end" truncate-line="both">
              <v-timeline-item v-for="(event, index) in matter.events" :key="index" size="x-small" :dot-color="event.state ? 'primary' : 'grey'">
                <div class="text-medium-emphasis">{{ $datetime(event.date) }}<template v-if="event.name || event.mine"> - {{ event.name || $t('matter.me') }}</template><v-icon v-if="event.managers" size="small" :title="$t('matter.managers')">mdi-lock</v-icon></div>
                <strong v-if="event.state">{{ $t('matter.states.' + event.state) }}</strong>
                <div v-if="event.text" class="text-pre-line">{{ event.text }}</div>
              </v-timeline-item>
            </v-timeline>
            <v-form v-if="canAnswer" @submit.prevent="comment">
              <v-textarea v-model="text" :label="$t('matter.message')" rows="2" auto-grow maxlength="5000" :disabled="sending" hide-details></v-textarea>
              <v-checkbox v-if="canWrite" v-model="managers" :label="$t('matter.managers')" density="compact" hide-details></v-checkbox>
              <v-btn type="submit" color="primary" class="mt-3" :disabled="sending || !text.trim()">{{ $t('matter.send') }}</v-btn>
            </v-form>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import PosterDialog from '@/components/PosterDialog.vue'
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import ConnectorService from '@/services/ConnectorService'
import { getToday } from '@/utils/sci'
import management from '@/utils/management'
import { MATTER_COLORS, MATTER_FILES, MATTER_ICONS, MATTER_STATES, getMatterFields, isOver, uploadFiles } from '@/utils/matter'

const TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg' }

export default {
  name: 'Matter',
  mixins: [management],
  components: {
    PosterDialog,
    FormDialog,
    MoneyValue
  },
  data: () => ({
    matter: undefined,
    suppliers: [],
    photos: {}, // By file
    text: '',
    managers: false,
    icons: MATTER_ICONS,
    colors: MATTER_COLORS
  }),
  computed: {
    canAnswer () {
      return this.canWrite || (this.matter.mine && this.condoStore.canParticipate)
    },
    supplierName () {
      return this.getSupplier(this.matter.supplier)
    },
    supplierItems () {
      return this.suppliers.map(({ _id, name }) => ({ value: _id, label: name }))
    }
  },
  mounted: function () {
    this.refresh()
  },
  beforeUnmount: function () {
    Object.values(this.photos).forEach(url => URL.revokeObjectURL(url))
  },
  methods: {
    isOver,
    getSupplier (supplier) {
      return this.suppliers.find(({ _id }) => _id === supplier)?.name
    },
    async refresh () {
      try {
        const [matter, suppliers] = await Promise.all([this.call('get', '/matters/' + this.$route.params.matterid), this.condoStore.canAudit ? this.call('get', '/suppliers') : { suppliers: [] }, this.loadPlaces()])
        Object.assign(this, { matter, suppliers: suppliers.suppliers })
        await Promise.all(matter.files.filter(({ _id, filetype }) => filetype === 'jpg' && !this.photos[_id]).map(async (file) => {
          this.photos[file._id] = URL.createObjectURL(await this.load(file))
        }))
      } catch (error) {
        this.showError(error)
      }
    },
    async load ({ _id, filetype }) {
      const { data } = await ConnectorService.api.get('/condominium/' + this.condoid + '/matters/' + this.matter._id + '/file/' + _id, { responseType: 'arraybuffer' })
      return new Blob([data], { type: TYPES[filetype] })
    },
    open (file) {
      const extension = '.' + file.filetype
      ConnectorService.save(this.condoid, '/matters/' + this.matter._id + '/file/' + file._id, file.name.replace(/\.\w{3,4}$/, '') + extension, TYPES[file.filetype]).catch(this.showError)
    },
    changeState () {
      this.openForm({
        title: this.$t('matter.state'),
        fields: values => [
          { key: 'state', label: this.$t('matter.state'), type: 'select', items: this.getItems(MATTER_STATES, 'matter.states.'), required: true },
          { key: 'text', label: this.$t('matter.state_text'), type: 'textarea', hint: this.$t('matter.state_help') },
          ...(values.state === 'done' ? [{ key: 'log', label: this.$t('matter.log'), type: 'checkbox' }] : [])
        ],
        values: { state: this.matter.state, log: true }, save: values => this.call('put', '/matters/' + this.matter._id, values)
      })
    },
    edit () {
      const insurance = ['company', 'reference', 'declared', 'expert', 'paid'].map(key => ({ key: 'insurance.' + key, label: this.$t('matter.insurance.' + key), type: { declared: 'date', expert: 'date', paid: 'money' }[key] }))
      this.editForm({
        title: this.$t('form.edit'), item: this.matter, path: '/matters',
        fields: [
          ...getMatterFields(this, true), { key: 'supplier', label: this.$t('supplier.one'), type: 'select', items: this.supplierItems }, { key: 'cost', label: this.$t('matter.cost'), type: 'money' },
          ...(this.matter.type === 'claim' ? [{ type: 'title', key: 'insurance', label: this.$t('matter.insurance.title') }, ...insurance] : [])
        ]
      })
    },
    addFiles () {
      this.openForm({
        title: this.$t('matter.addfile'),
        fields: [{ key: 'list', label: this.$t('matter.photos'), type: 'file', multiple: true, accept: MATTER_FILES, required: true, hint: this.$t('matter.photos_help') }, ...(this.canWrite ? [{ key: 'managers', label: this.$t('matter.managers'), type: 'checkbox' }] : [])],
        values: { managers: false }, save: ({ list, managers }) => uploadFiles(this.condoid, this.matter._id, list, { managers })
      })
    },
    addQuote () {
      const files = this.matter.files.map(({ _id, name }) => ({ value: _id, label: name }))
      this.editForm({
        title: this.$t('matter.addquote'), path: '/matters/' + this.matter._id + '/quote', values: { date: getToday() },
        fields: [
          { key: 'label', label: this.$t('manage.label'), required: true }, { key: 'supplier', label: this.$t('supplier.one'), type: 'select', items: this.supplierItems, hint: this.$t('matter.supplier_help') },
          { key: 'amount', label: this.$t('sci.amount'), type: 'money', required: true }, { key: 'date', label: this.$t('sci.date'), type: 'date', required: true },
          ...(files.length > 0 ? [{ key: 'file', label: this.$t('docs.file'), type: 'select', items: files }] : [])
        ]
      })
    },
    async comment () {
      const { text, managers } = this
      const sent = await this.run(() => this.call('post', '/matters/' + this.matter._id + '/comment', { text, managers }))
      if (sent) {
        this.text = ''
      }
    }
  }
}
</script>

<style scoped>
.matter-file {
  width: 160px;
}
</style>
