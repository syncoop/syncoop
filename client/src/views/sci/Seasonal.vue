<template>
  <div>
    <h3 class="text-headline-large mb-2">{{ $t('sci.seasonal.title') }}</h3>
    <p class="text-medium-emphasis mb-5">{{ $t('sci.seasonal.help') }}</p>
    <v-expansion-panels v-if="canWrite && dwellings.length" class="mb-4">
      <v-expansion-panel>
        <v-expansion-panel-title>
          {{ $t('sci.seasonal.feeds') }} ({{ feeds.length }})
          <v-icon v-if="feeds.some(feed => feed.failed)" color="warning" class="ml-2">mdi-alert</v-icon>
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <v-list-item v-for="feed in feeds" :key="feed._id" :title="feed.source + ' · ' + dwellings.find(p => p._id === feed.property)?.label"
            :subtitle="feed.synced ? $datetime(feed.synced) : 'CSV'">
            <span v-if="feed.failed" class="text-warning">{{ $t('sci.seasonal.failed') }}</span>
            <template #append>
              <v-btn v-if="feed.connected" icon="mdi-sync" :loading="sending" :title="$t('sci.seasonal.sync')" variant="text" @click="sync(feed)"></v-btn>
              <v-btn icon="mdi-delete" :title="$t('form.remove')" variant="text" @click="askRemoval(feed.source, '/seasonfeeds/' + feed._id)"></v-btn>
            </template>
          </v-list-item>
          <v-btn prepend-icon="mdi-calendar-import" variant="tonal" @click="connect">{{ $t('sci.seasonal.connect') }}</v-btn>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
    <v-card class="mb-6">
      <div class="d-flex flex-wrap ga-4 pa-4 align-center">
        <v-select v-model="year" :items="years" :label="$t('sci.year')" density="compact" hide-details max-width="140" @update:model-value="refresh"></v-select>
        <v-spacer></v-spacer>
        <v-btn v-if="canWrite && dwellings.length > 0" color="primary" prepend-icon="mdi-plus" @click="edit()">{{ $t('sci.seasonal.add') }}</v-btn>
      </div>
      <v-card-text v-if="data">
        <v-alert v-if="loaded && dwellings.length === 0" type="info" variant="tonal" density="compact" class="mb-4">{{ $t('sci.seasonal.noproperty') }}</v-alert>
        <v-alert v-for="property in data.properties.filter(({ over }) => over)" :key="property.property" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.seasonal.over', { label: property.label, limit: property.limit }) }}</v-alert>
        <v-alert v-for="property in missing" :key="'number' + property.property" type="info" variant="tonal" density="compact" class="mb-4">{{ $t('sci.seasonal.missing', { label: property.label }) }}</v-alert>
        <v-alert v-if="['over', 'exceeded'].includes(data.vat.state)" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.seasonal.vat_' + data.vat.state, { receipts: money(data.vat.receipts), limit: money(data.vat.limit), higher: money(data.vat.higher) }) }}</v-alert>
        <v-alert v-if="data.vat.commissions > 0 && !data.vat.declared" type="warning" variant="tonal" density="compact" class="mb-4">{{ $t('sci.seasonal.vat_commissions', { amount: money(data.vat.commissions) }) }}</v-alert>
        <div class="figures">
          <div v-for="{ key, value } in figures" :key="key"><div class="text-medium-emphasis">{{ $t('sci.seasonal.' + key) }}</div><div class="text-title-large"><MoneyValue :value="value" nomark /></div></div>
        </div>
      </v-card-text>
    </v-card>

    <template v-if="data">
      <v-card v-for="table in tables" :key="table.key" class="mb-6" :title="$t('sci.seasonal.by_' + table.key)">
        <v-table density="compact">
          <thead>
            <tr>
              <th>{{ $t(table.key === 'property' ? 'sci.property' : 'sci.seasonal.source') }}</th><th class="text-right">{{ $t('sci.seasonal.nights') }}</th>
              <th v-for="key in amounts" :key="key" class="text-right">{{ $t('sci.seasonal.' + key) }}</th>
              <template v-if="table.key === 'property'"><th class="text-right">{{ $t('sci.seasonal.average') }}</th><th class="text-right">{{ $t('sci.seasonal.occupancy') }}</th></template>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in table.rows" :key="row.property || row.source">
              <td>{{ row.label || row.source }}</td><td class="text-right text-no-wrap">{{ row.limit ? row.nights + ' / ' + row.limit : row.nights }}</td>
              <td v-for="key in amounts" :key="key" class="text-right"><MoneyValue :value="row[key]" nomark /></td>
              <template v-if="table.key === 'property'"><td class="text-right"><MoneyValue v-if="row.average" :value="row.average" nomark /></td><td class="text-right">{{ row.occupancy }} %</td></template>
            </tr>
          </tbody>
        </v-table>
      </v-card>

      <v-alert v-if="pending.some(item => item.conflict)" type="warning" variant="tonal" class="mb-3">{{ $t('sci.seasonal.overlap') }}</v-alert>
      <v-list v-if="pending.length" max-height="300" class="mb-4">
        <v-list-item v-for="item in pending" :key="item.booking" :title="item.source + ' · ' + properties.find(p => p._id === item.property)?.label"
          :subtitle="formatDay(item.fromdate) + ' – ' + formatDay(item.todate) + ' · ' + $t('sci.seasonal.' + (item.conflict ? 'conflict' : item.reserved ? 'reserved' : 'blocked'))">
          <template #append>
            <MoneyValue v-if="item.gross !== undefined" :value="item.gross" class="mr-3" />
            <v-btn v-if="canRecord(item)" variant="tonal" size="small" @click="edit(undefined, item)">{{ $t('sci.seasonal.add') }}</v-btn>
          </template>
        </v-list-item>
      </v-list>
      <template v-if="stays.length > 0">
        <div class="d-flex flex-wrap align-center ga-3 mb-3">
          <h4 class="text-title-large">{{ $t('sci.seasonal.calendar') }}</h4>
          <v-btn-toggle v-model="view" mandatory density="compact" color="primary" variant="outlined" divided>
            <v-btn v-for="key in ['month', 'week']" :key="key" :value="key">{{ $t('calendar.views.' + key) }}</v-btn>
          </v-btn-toggle>
          <v-chip v-for="{ _id, label, colour } in legend" :key="_id" :color="colour" size="small" variant="flat">{{ label }}</v-chip>
        </div>
        <CalendarGrid v-model="day" v-slot="{ period }" :items="bars" :view="view" class="mb-6" @open="open">
          <span class="text-medium-emphasis">{{ getFinished(period) }}</span>
        </CalendarGrid>
      </template>

      <v-card :title="$t('sci.seasonal.list')">
        <v-table v-if="data.seasons.length > 0" density="compact">
          <thead>
            <tr><th>{{ $t('sci.period') }}</th><th>{{ $t('sci.property') }}</th><th>{{ $t('sci.seasonal.source') }}</th><th class="text-right">{{ $t('sci.seasonal.nights') }}</th><th v-for="key in amounts" :key="key" class="text-right">{{ $t('sci.seasonal.' + key) }}</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="season in data.seasons" :key="season._id">
              <td>{{ formatDay(season.fromdate) }} - {{ formatDay(season.todate) }}<div v-if="season.note" class="text-medium-emphasis">{{ season.note }}</div></td>
              <td>{{ properties.find(({ _id }) => _id === season.property)?.label }}</td><td>{{ season.source }}</td><td class="text-right">{{ season.nights }}</td>
              <td v-for="key in amounts" :key="key" class="text-right"><MoneyValue :value="season[key]" nomark /></td>
              <td class="text-right text-no-wrap">
                <template v-if="canWrite">
                  <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(season)"></v-btn>
                  <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askRemoval(season.source + ' ' + formatDay(season.todate), '/season/' + season._id)"></v-btn>
                </template>
              </td>
            </tr>
          </tbody>
        </v-table>
        <v-card-text v-else>{{ $t('sci.seasonal.empty') }}</v-card-text>
      </v-card>
    </template>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import { demo } from '@/demo'
import CalendarGrid from '@/components/CalendarGrid.vue'
import FormDialog from '@/components/FormDialog.vue'
import MoneyValue from '@/components/MoneyValue.vue'
import ConnectorService from '@/services/ConnectorService'
import SCIService from '@/services/SCIService'
import { formatAmount } from '@/plugins/format'
import sci, { getToday } from '@/utils/sci'

const COLOURS = ['teal-darken-2', 'indigo', 'deep-orange-darken-3', 'purple', 'brown', 'blue-grey-darken-1', 'green-darken-3', 'pink-darken-2']

const PLATFORMS = [
  { name: 'Airbnb', key: 'airbnb', guide: 'https://www.airbnb.fr/help/article/99' },
  { name: 'Booking.com', key: 'booking', aliases: ['Booking'], guide: 'https://www.issoire-tourisme.com/app/uploads/2025/05/tuto-liens-ical.pdf#page=2' },
  { name: 'Gîtes de France', key: 'gites', guide: 'https://gites-de-france-bfc.com/wp-content/uploads/2024/12/TUTO-CS-Synchroniser-mes-plannings.pdf' },
  { name: 'Abritel / Vrbo', key: 'vrbo', aliases: ['Abritel', 'Vrbo'], guide: 'https://help.vrbo.com/articles/Export-your-reservation-calendar' }
]
const normalize = value => (value || '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const platformFor = source => PLATFORMS.find(({ name, aliases = [] }) => [name, ...aliases].some(label => normalize(label) === normalize(source)))

/** Bookings and income share the calendar, only recorded income counts here. */
export default {
  name: 'SCISeasonal',
  mixins: [sci],
  components: {
    CalendarGrid,
    FormDialog,
    MoneyValue
  },
  data: () => ({
    year: demo.year ?? new Date().getFullYear(),
    data: undefined,
    properties: [],
    stays: [],
    feeds: [],
    pending: [],
    day: getToday(),
    view: 'month',
    loaded: false,
    amounts: ['gross', 'cleaning', 'commission', 'touristtax', 'net']
  }),
  computed: {
    years () {
      if (demo.year) return [demo.year]
      const year = new Date().getFullYear()
      return Array.from({ length: 5 }, (_, index) => year - index)
    },
    dwellings () {
      return this.properties.filter(({ type }) => type === 'dwelling')
    },
    /** One colour for each property. */
    legend () {
      return this.dwellings.filter(({ _id }) => this.stays.some(({ property }) => property === _id)).map(({ _id, label }, index) => ({ _id, label, colour: COLOURS[index % COLOURS.length] }))
    },
    bars () {
      return this.stays.map(stay => ({
        ...stay, key: stay.target, from: stay.date.slice(0, 10), until: stay.enddate.slice(0, 10), title: stay.label, detail: stay.status ? this.$t('sci.seasonal.' + stay.status) : this.$t('calendar.stay', { nights: stay.nights, amount: formatAmount(stay.amount) }),
        colour: this.legend.find(({ _id }) => _id === stay.property)?.colour || COLOURS[0]
      }))
    },
    missing () {
      return this.data.properties.filter(({ tourism, nights }) => nights > 0 && !tourism.number)
    },
    tables () {
      return [{ key: 'property', rows: this.data.properties }, { key: 'source', rows: this.data.sources }].filter(({ rows }) => rows.length > 0)
    },
    figures () {
      const { total, expected, taxdue } = this.data
      const list = [{ key: 'net', value: total.net }, { key: 'commission', value: total.commission }, { key: 'expected', value: expected }, { key: 'taxdue', value: taxdue }]
      return [...list, ...['vat', 'commissionvat'].filter(key => total[key] > 0).map(key => ({ key, value: total[key] }))]
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    money (value) {
      return formatAmount(value) + ' €'
    },
    async refresh () {
      try {
        const [data, properties, dates, { feeds, pending }] = await Promise.all([this.get('/seasons/' + this.year), this.get('/properties'), ConnectorService.call(this.condoid, 'get', '/calendar'), this.get('/seasonfeeds')])
        Object.assign(this, { data, properties, feeds, pending, stays: dates.filter(({ type }) => type === 'stay'), loaded: true })
      } catch (error) {
        this.showError(error)
      }
    },
    /** The income counts for the day of its end, as in the accounts. */
    getFinished ({ from, until }) {
      const ended = this.bars.filter(stay => !stay.status && stay.until >= from && stay.until <= until)
      const sum = key => ended.reduce((total, stay) => total + stay[key], 0)
      return this.$t('sci.seasonal.finished', { nights: sum('nights'), amount: formatAmount(sum('amount')) })
    },
    sync (feed) {
      return this.run(() => SCIService.post(this.condoid, '/seasonfeeds/' + feed._id, {}))
    },
    connect () {
      this.openForm({
        title: this.$t('sci.seasonal.connect'),
        text: this.$t('sci.seasonal.feed_help'),
        fields: ({ source, property }) => {
          const platform = platformFor(source)
          const existing = this.feeds.filter(feed => feed.property === property).map(feed => feed.source)
          const suggestions = PLATFORMS.filter(item => !existing.some(name => platformFor(name) === item)).map(item => item.name)
          return [
            ...this.sourceFields([...existing, ...suggestions]),
            { key: 'url', label: this.$t('sci.seasonal.link'), type: 'password',
              hint: this.$t('sci.seasonal.export_' + (platform?.key || 'other')),
              hintLink: platform && { href: platform.guide, label: this.$t('sci.seasonal.guide') } },
            { key: 'csvHelp', type: 'note', label: this.$t('sci.seasonal.csv_help') },
            { key: 'file', label: 'CSV', type: 'file', accept: '.csv,text/csv' },
            { key: 'csv', label: 'CSV · id;arrivee;depart;brut;menage;commission;taxe', type: 'textarea' }
          ]
        },
        values: { property: this.dwellings.length === 1 ? this.dwellings[0]._id : undefined },
        save: async ({ file, csv, ...values }) => {
          const statement = Array.isArray(file) ? file[0] : file
          return SCIService.post(this.condoid, '/seasonfeeds', { ...values, csv: statement ? await statement.text() : csv })
        }
      })
    },
    sourceFields (items) {
      return [
        { key: 'property', label: this.$t('sci.property'), type: 'select', required: true, items: this.dwellings.map(({ _id, label }) => ({ value: _id, label })) },
        { key: 'source', label: this.$t('sci.seasonal.source'), type: items ? 'combobox' : 'text', items, hint: this.$t(items ? 'sci.seasonal.choose' : 'sci.seasonal.source_help'), required: true }
      ]
    },
    canRecord (item) {
      return this.canWrite && item?.reserved && !item.conflict && item.todate.slice(0, 10) < getToday()
    },
    async open ({ target, until }) {
      const booking = this.pending.find(item => item.booking === target)
      if (booking) {
        if (this.canRecord(booking)) this.edit(undefined, booking)
        return
      }
      const year = Number(until.slice(0, 4))
      if (year !== this.year) {
        this.year = year
        await this.refresh()
      }
      const season = this.data.seasons.find(({ _id }) => _id === target)
      if (season && this.canWrite) {
        this.edit(season)
      }
    },
    edit (season = undefined, booking = undefined) {
      const initial = season || booking
      const money = (key, required = false) => ({ key, label: this.$t('sci.seasonal.' + key), type: 'money', required, hint: ['commission', 'touristtax'].includes(key) ? this.$t('sci.seasonal.' + key + '_help') : undefined })
      const day = value => value?.slice(0, 10)
      this.openForm({
        title: this.$t('sci.seasonal.add'),
        text: this.$t('sci.seasonal.add_help'),
        fields: [
          ...this.sourceFields(),
          { key: 'fromdate', label: this.$t('sci.startdate'), type: 'date', required: true },
          { key: 'todate', label: this.$t('sci.enddate'), type: 'date', required: true },
          { key: 'nights', label: this.$t('sci.seasonal.nights'), type: 'number', step: 1, required: true },
          money('gross', true), money('cleaning'), money('commission'),
          { key: 'foreign', label: this.$t('sci.seasonal.foreign'), hint: this.$t('sci.seasonal.foreign_help'), type: 'checkbox' },
          money('touristtax'),
          { key: 'paydate', label: this.$t('sci.seasonal.paydate'), type: 'date' },
          { key: 'note', label: this.$t('sci.note'), type: 'textarea' }
        ],
        values: initial
          ? { ...initial, fromdate: day(initial.fromdate), todate: day(initial.todate), paydate: day(initial.paydate) }
          : { property: this.dwellings.length === 1 ? this.dwellings[0]._id : undefined, source: this.data.seasons[0]?.source, foreign: !!this.data.seasons[0]?.foreign, fromdate: getToday().slice(0, 8) + '01', todate: getToday() },
        save: ({ property, source, fromdate, todate, nights, gross, cleaning, commission, foreign, touristtax, paydate, note }) => {
          const body = { property, source, fromdate, todate, nights: Number(nights), gross: Number(gross), cleaning: Number(cleaning) || 0, commission: Number(commission) || 0, foreign: !!foreign, touristtax: Number(touristtax) || 0, paydate: paydate || undefined, note }
          if (booking) body.booking = booking.booking
          return season ? SCIService.put(this.condoid, '/season/' + season._id, body) : SCIService.post(this.condoid, '/season', body)
        }
      })
    }
  }
}
</script>

<style scoped>
.figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 16px;
}
</style>
