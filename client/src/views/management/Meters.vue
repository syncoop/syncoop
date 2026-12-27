<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('meter.title') }}</h3>
    <p class="mb-4">{{ $t('meter.help') }}</p>
    <div v-if="canWrite" class="d-flex flex-wrap ga-3 mb-6">
      <v-btn color="primary" prepend-icon="mdi-plus" @click="edit()">{{ $t('meter.add') }}</v-btn>
      <v-btn v-if="meters.length > 0" variant="tonal" prepend-icon="mdi-counter" @click="read">{{ $t('meter.read') }}</v-btn>
      <v-btn variant="tonal" prepend-icon="mdi-file-upload" @click="$refs.import.open()">{{ $t('meter.import') }}</v-btn>
    </div>
    <v-card class="mb-6">
      <v-table v-if="meters.length > 0" density="compact">
        <thead><tr><th>{{ $t('meter.number') }}</th><th>{{ $t('meter.where') }}</th><th class="text-right">{{ $t('meter.last') }}</th><th class="text-right">{{ $t('meter.used') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="item in meters" :key="item._id">
            <td>{{ item.number }}<div class="text-medium-emphasis">{{ $t('meter.types.' + item.type) }}</div>
              <template v-if="getLink(item)">
                <v-chip size="x-small" class="my-1" :color="{ active: 'success', waiting: 'orange-darken-4' }[getLink(item).state]">{{ $t('meter.link_states.' + getLink(item).state) }}</v-chip>
                <div v-if="getLink(item).state === 'active' && getLink(item).next" class="text-medium-emphasis">{{ $t('meter.link_next', { date: formatDay(getLink(item).next) }) }}</div>
                <div v-if="getLink(item).error" class="text-error">{{ $te('error.codes.' + getLink(item).error) ? $t('error.codes.' + getLink(item).error) : getLink(item).error }} {{ getLink(item).reason }}</div>
              </template>
            </td>
            <td>{{ item.target ? getPlace(item.target) : $t('meter.main') }}<div class="text-medium-emphasis">{{ item.place }}</div></td>
            <td class="text-right"><template v-if="item.readings.length > 0">{{ formatNumber(item.readings.at(-1).value) }} {{ item.unit }}<div class="text-medium-emphasis">{{ formatDay(item.readings.at(-1).date) }}<template v-if="item.readings.at(-1).estimated"> ({{ $t('meter.estimated') }})</template></div></template></td>
            <td class="text-right"><template v-if="item.readings.at(-1)?.used !== undefined">{{ formatNumber(item.readings.at(-1).used) }} {{ item.unit }}</template></td>
            <td class="text-right text-no-wrap">
              <template v-if="canWrite">
                <v-btn v-if="isLinked(item) && getLink(item).holder" icon="mdi-file-certificate" size="small" variant="text" :title="$t('meter.link_consent')" @click="openConsent(item)"></v-btn>
                <v-btn v-if="isLinked(item) && getLink(item).state !== 'revoking'" icon="mdi-link-off" size="small" variant="text" :title="$t('meter.link_stop')" @click="disconnect(item)"></v-btn>
                <v-btn v-else-if="!isLinked(item) && getProvider(item)" icon="mdi-cloud-sync" size="small" variant="text" :title="$t('meter.link')" @click="connect(item)"></v-btn>
                <v-btn v-if="item.readings.length > 0" icon="mdi-undo" size="small" variant="text" :title="$t('meter.undo')" @click="askDelete($t('meter.reading', { date: formatDay(item.readings.at(-1).date), number: item.number }), '/meters/readings/' + item.readings.at(-1)._id)"></v-btn>
                <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(item)"></v-btn>
                <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askDelete($t('meter.with_readings', { number: item.number }), '/meters/' + item._id)"></v-btn>
              </template>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-card-text v-else-if="loaded">{{ $t('meter.empty') }}</v-card-text>
    </v-card>
    <v-card v-if="meters.length > 0">
      <v-card-title>{{ $t('meter.divide') }}</v-card-title>
      <v-card-text>
        <p class="mb-4">{{ $t(condoStore.isSCI ? 'meter.divide_help_sci' : 'meter.divide_help') }}</p>
        <v-row>
          <v-col cols="12" md="4"><v-select v-model="period.type" :items="getItems(knownTypes, 'meter.types.')" item-title="label" item-value="value" :label="$t('meter.type')"></v-select></v-col>
          <v-col cols="12" md="4"><DateField v-model="period.from" :label="$t('meter.from')" /></v-col>
          <v-col cols="12" md="4"><DateField v-model="period.to" :label="$t('meter.to')" /></v-col>
          <v-col cols="12" md="4"><v-text-field v-model="period.fixed" type="number" min="0" max="99" suffix="%" :label="$t('meter.fixed')" :hint="$t('meter.fixed_help')" persistent-hint></v-text-field></v-col>
          <v-col v-if="period.fixed > 0" cols="12" md="8"><v-select v-model="period.base" :items="bases" item-title="label" item-value="value" :label="$t('meter.base')" :hint="$t(condoStore.isSCI ? 'meter.base_help_sci' : 'meter.base_help')" persistent-hint></v-select></v-col>
        </v-row>
        <v-btn variant="tonal" :disabled="sending || !period.type || !period.from || !period.to || (period.fixed > 0 && !period.base)" @click="calculate">{{ $t('meter.calculate') }}</v-btn>
      </v-card-text>
      <template v-if="result">
        <v-table density="compact">
          <tbody>
            <tr v-for="item in lines" :key="item.target"><td>{{ getPlace(item.target) }}</td><td class="text-right">{{ formatNumber(item.value) }} {{ result.unit }}</td><td class="text-right">{{ item.share === undefined ? '' : formatNumber(Math.round(item.share * 10) / 10) + ' %' }}</td></tr>
            <tr><th>{{ $t('meter.total') }}</th><th class="text-right">{{ formatNumber(result.total) }} {{ result.unit }}</th><th></th></tr>
            <tr v-if="result.main !== undefined"><td>{{ $t('meter.main') }}</td><td class="text-right">{{ formatNumber(result.main) }} {{ result.unit }}</td><td class="text-right">{{ $t('meter.common', { value: formatNumber(Math.round((result.main - result.total) * 1000) / 1000) + ' ' + result.unit }) }}</td></tr>
          </tbody>
        </v-table>
        <v-card-text v-if="result.missing.length > 0"><v-alert type="warning" variant="tonal" density="compact">{{ $t('error.codes.reading_missing', { number: result.missing.join(', ') }) }}</v-alert></v-card-text>
        <v-card-actions v-else-if="canWrite && result.total > 0"><v-btn color="primary" variant="text" @click="createKey">{{ $t('meter.key') }}</v-btn></v-card-actions>
      </template>
    </v-card>
    <FormDialog ref="dialog" />
    <MeterImportDialog v-if="canWrite" ref="import" :condoid="condoid" :types="getItems(allTypes, 'meter.types.')" :get-place="getPlace" @saved="imported" />
    <v-snackbar :model-value="saved !== undefined" timeout="8000" @update:model-value="saved = undefined">{{ $t('meter.import_done', { saved }) }}</v-snackbar>
    <v-snackbar v-model="showKey" timeout="8000">{{ $t('meter.key_done') }}</v-snackbar>
  </div>
</template>

<script>
import ConnectorService from '@/services/ConnectorService'
import FormDialog from '@/components/FormDialog.vue'
import MeterImportDialog from '@/components/form/MeterImportDialog.vue'
import i18n from '@/plugins/i18n'
import management from '@/utils/management'
import { getToday } from '@/utils/sci'

const TYPES = ['water_cold', 'water_hot', 'heating', 'heating_units', 'electricity', 'gas']

export default {
  name: 'Meters',
  mixins: [management],
  components: {
    FormDialog,
    MeterImportDialog
  },
  data: () => ({
    meters: [],
    keys: [],
    links: [],
    providers: [],
    period: { type: undefined, from: undefined, to: getToday(), fixed: 0, base: undefined },
    result: undefined,
    showKey: false,
    saved: undefined,
    allTypes: TYPES,
    loaded: false
  }),
  computed: {
    knownTypes () {
      return TYPES.filter(type => this.meters.some(meter => meter.type === type))
    },
    bases () {
      return [...(this.condoStore.isSCI ? [] : [{ value: 'fraction', label: this.$t('meter.fractions') }]), ...this.keys.map(({ _id, label }) => ({ value: _id, label }))]
    },
    /** Somebody without meter can have a part of the fixed one. */
    lines () {
      const { items, shares } = this.result
      const targets = [...new Set([...items, ...shares].map(({ target }) => target))]
      const find = (list, target) => list.find(item => item.target === target)?.value
      return targets.map(target => ({ target, value: find(items, target) ?? 0, share: find(shares, target) }))
    }
  },
  watch: {
    // The law keeps a fixed part for the heating
    'period.type' (type) {
      this.period.fixed = type?.startsWith('heating') ? 30 : 0
    },
    period: { deep: true, handler () { this.result = undefined } }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    formatNumber (value) {
      return value.toLocaleString(i18n.global.locale.value)
    },
    async refresh () {
      try {
        const [meters, keys, { links, providers }] = await Promise.all([this.call('get', '/meters'), this.call('get', '/sharekeys'), this.call('get', '/meters/links', undefined, { language: this.$i18n.locale }), this.loadPlaces()])
        this.period.base = this.period.base || (this.condoStore.isSCI ? keys[0]?._id : 'fraction')
        Object.assign(this, { meters, keys, links, providers, loaded: true, result: undefined })
        this.period.type = this.period.type || this.knownTypes[0]
      } catch (error) {
        this.showError(error)
      }
    },
    edit (item = undefined) {
      this.editForm({
        title: this.$t(item ? 'form.edit' : 'meter.add'), item, path: '/meters',
        fields: [
          { key: 'type', label: this.$t('meter.type'), type: 'select', items: this.getItems(TYPES, 'meter.types.'), required: true }, { key: 'number', label: this.$t('meter.number'), required: true }, this.placeField({ hint: this.$t('meter.main_help') }),
          { key: 'place', label: this.$t('meter.place') }, { key: 'factor', label: this.$t('meter.factor'), type: 'number', step: 0.001, required: true, hint: this.$t('meter.factor_help') }, { key: 'removed', label: this.$t('meter.removed'), type: 'date' }
        ],
        values: { type: 'water_cold', factor: 1 }
      })
    },
    getLink ({ _id }) {
      return this.links.find(({ meter }) => meter === _id)
    },
    /** A link which ended only says why. */
    isLinked (item) {
      return ['waiting', 'active', 'revoking'].includes(this.getLink(item)?.state)
    },
    getProvider ({ type, removed }) {
      return removed ? undefined : this.providers.find(({ types }) => types.includes(type))
    },
    /** The consent is shown with what is written in the form, as the server keeps it. */
    connect (item) {
      const { id, name: service, text, years, personal, website } = this.getProvider(item)
      const move = (count) => {
        const day = new Date(getToday() + 'T00:00:00Z')
        day.setUTCFullYear(day.getUTCFullYear() + count)
        return day.toISOString().slice(0, 10)
      }
      const fromField = { key: 'from', type: 'date', label: this.$t('meter.link_from'), required: true }
      const save = values => this.call('post', '/meters/' + item._id + '/link', { ...values, provider: id, language: this.$i18n.locale })
      if (personal) {
        this.openForm({
          title: this.$t('meter.link') + ' - ' + service, text: this.$t('meter.link_token_help', { website }), values: { from: move(-1) }, save,
          fields: [{ key: 'token', type: 'password', label: this.$t('meter.link_token'), required: true }, { key: 'number', label: this.$t('meter.link_prm'), hint: this.$t('meter.link_prm_help') }, fromField]
        })
        return
      }
      if (!text) {
        // The holder agrees on the page of the service, which sends them back to `MeterCallback`
        this.openForm({
          title: this.$t('meter.link') + ' - ' + service, text: this.$t('meter.link_agree_help', { website }), values: { from: move(-1) }, save, button: this.$t('drive.continue', { name: 'Enedis' }), saved: ({ url }) => window.location.assign(url),
          fields: [{ key: 'number', label: this.$t('meter.link_prm'), hint: this.$t('meter.link_prm_where'), required: true }, fromField]
        })
        return
      }
      const show = value => value ? new Date(value).toLocaleDateString(this.$i18n.locale === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }) : '…'
      this.openForm({
        title: this.$t('meter.link'),
        text: values => this.$t('meter.link_help', { name: service }) + '\n\n' + Object.entries({ holder: values.name, postalcode: values.postalcode, number: values.number, from: show(values.from), until: show(values.until) }).reduce((result, [key, value]) => result.replaceAll('{' + key + '}', () => value || '…'), text),
        fields: [
          { key: 'number', label: this.$t('meter.link_number'), hint: this.$t('meter.link_number_help'), required: true }, { key: 'company', type: 'checkbox', label: this.$t('meter.link_company') },
          { key: 'name', label: this.$t('meter.link_name'), required: true }, { key: 'email', label: this.$t('meter.link_email'), required: true }, { key: 'postalcode', label: this.$t('meter.link_postalcode'), required: true },
          fromField, { key: 'until', type: 'date', label: this.$t('meter.link_until', { years }), required: true }, { key: 'agreed', type: 'checkbox', label: this.$t('meter.link_agreed') }
        ],
        values: { company: true, from: move(-1), until: move(years), agreed: false },
        save
      })
    },
    disconnect (item) {
      this.askAction(this.$t('meter.link_stop'), this.$t(this.getLink(item).outside ? 'meter.link_stop_outside' : 'meter.link_stop_text'), () => this.call('delete', '/meters/' + item._id + '/link'))
    },
    async openConsent (item) {
      try {
        await ConnectorService.save(this.condoid, '/meters/' + item._id + '/link/consent', this.$t('meter.link_consent') + ' ' + this.getLink(item).number + '.pdf', 'application/pdf')
      } catch (error) {
        this.showError(error)
      }
    },
    imported ({ saved }) {
      this.saved = saved
      this.refresh()
    },
    /** All the meters on the same day: the ones without value are not read. */
    read () {
      const meters = this.meters.filter(({ removed }) => !removed)
      this.openForm({
        title: this.$t('meter.read'), text: this.$t('meter.read_help'),
        fields: values => [
          { key: 'date', label: this.$t('sci.date'), type: 'date', required: true },
          ...meters.flatMap(({ _id, number, target, unit, readings }) => [
            { key: _id, label: [getLabel(this, target), number].join(' - '), type: 'number', step: 0.001, suffix: unit, hint: readings.length > 0 ? this.$t('meter.previous', { value: this.formatNumber(readings.at(-1).reset ?? readings.at(-1).value) }) : undefined },
            ...(values.replaced ? [{ key: 'reset' + _id, label: this.$t('meter.reset', { number }), type: 'number', step: 0.001 }] : [])
          ]),
          { key: 'estimated', label: this.$t('meter.estimated_long'), type: 'checkbox' }, { key: 'replaced', label: this.$t('meter.replaced'), type: 'checkbox' }
        ],
        values: { date: getToday(), estimated: false, replaced: false },
        save: ({ date, estimated, replaced, ...values }) => this.call('post', '/meters/readings', {
          date, values: meters.filter(({ _id }) => isFilled(values[_id])).map(({ _id }) => ({ meter: _id, value: values[_id], estimated, ...(replaced && isFilled(values['reset' + _id]) && { reset: values['reset' + _id] }) }))
        })
      })
    },
    async calculate () {
      this.sending = true
      try {
        this.result = await this.call('get', '/meters/consumption', undefined, this.period)
      } catch (error) {
        this.showError(error)
      } finally {
        this.sending = false
      }
    },
    createKey () {
      const { type, from, to, fixed, base } = this.period
      this.openForm({
        title: this.$t('meter.key'), text: this.$t('meter.key_help'), fields: [{ key: 'label', label: this.$t('manage.label'), required: true }],
        values: { label: this.$t('meter.types.' + type) + ' ' + this.formatDay(from) + ' - ' + this.formatDay(to) },
        save: ({ label }) => this.call('post', '/meters/key', { label, type, from, to, ...(fixed > 0 && { fixed, base }) }), saved: () => { this.showKey = true }
      })
    }
  }
}

const isFilled = value => value !== undefined && value !== null && value !== ''
const getLabel = (page, target) => target ? page.getPlace(target) : page.$t('meter.main')
</script>
