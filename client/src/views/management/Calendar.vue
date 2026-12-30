<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('calendar.title') }}</h3>
    <div class="d-flex flex-wrap ga-3 mb-6 align-center">
      <v-btn v-if="canWrite" color="primary" prepend-icon="mdi-plus" @click="edit()">{{ $t('calendar.add') }}</v-btn>
      <v-btn variant="tonal" prepend-icon="mdi-calendar-export" :disabled="items.length === 0" @click="save">{{ $t('calendar.save') }}</v-btn>
      <v-btn variant="tonal" prepend-icon="mdi-calendar-sync" to="/user/calendar">{{ $t('agenda.title') }}</v-btn>
      <v-btn-toggle v-model="view" mandatory density="comfortable" color="primary" variant="outlined" divided>
        <v-btn v-for="(icon, key) in views" :key="key" :value="key" :prepend-icon="icon">{{ $t('calendar.views.' + key) }}</v-btn>
      </v-btn-toggle>
      <v-switch v-if="view === 'list'" v-model="past" :label="$t('calendar.past')" color="primary" density="compact" hide-details></v-switch>
    </div>
    <CalendarGrid v-if="view !== 'list' && loaded" v-model="day" :items="bars" :view="view" class="mb-6" @open="open" />
    <v-card v-for="month in groups" :key="month.key" class="mb-6">
      <v-card-title class="title">{{ month.label }}</v-card-title>
      <v-card-text v-if="month.items.length === 0">{{ $t('calendar.nothing') }}</v-card-text>
      <v-list v-else lines="two">
        <v-list-item v-for="(item, index) in month.items" :key="index" :value="month.key + index" :prepend-icon="icons[item.type] || 'mdi-calendar'" :title="getTitle(item)" :subtitle="getSubtitle(item)" :to="getLink(item)">
          <div v-if="item.description" class="text-pre-line">{{ item.description }}</div>
          <template v-slot:append>
            <v-icon v-if="item.type === 'event' && item.managers" size="small" :title="$t('matter.managers')">mdi-lock</v-icon>
            <template v-if="canWrite && item.type === 'event'">
              <v-btn icon="mdi-pencil" size="small" variant="text" :title="$t('form.edit')" @click="edit(item)"></v-btn>
              <v-btn icon="mdi-delete" size="small" variant="text" :title="$t('form.remove')" @click="askDelete(item.label, '/calendar/' + item.target)"></v-btn>
            </template>
          </template>
        </v-list-item>
      </v-list>
    </v-card>
    <p v-if="loaded && groups.length === 0">{{ $t('calendar.empty') }}</p>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import CalendarGrid from '@/components/CalendarGrid.vue'
import FormDialog from '@/components/FormDialog.vue'
import i18n from '@/plugins/i18n'
import { formatAmount } from '@/plugins/format'
import { download } from '@/utils/download'
import management from '@/utils/management'
import { getToday } from '@/utils/sci'

const LINKS = { obligation: ({ target }) => 'obligations?key=' + encodeURIComponent(target), assembly: ({ target }) => 'meeting/' + target, call: () => 'fundraisings', task: () => 'task', contract: () => 'suppliers', supplier_insurance: () => 'suppliers', log_expired: () => 'logbook', log_planned: () => 'logbook', deadline: () => 'deadlines', stay: () => 'seasonal' }
const COLOURS = { obligation: 'red-darken-2', event: 'indigo', assembly: 'deep-purple', call: 'green-darken-2', task: 'blue-grey', contract: 'brown', supplier_insurance: 'brown', log_expired: 'orange-darken-4', log_planned: 'orange-darken-4', deadline: 'red-darken-2', stay: 'teal-darken-2' }
const VIEW = 'calendar' // Each person keeps their choice in this browser
const pad = value => String(value).padStart(2, '0')
/** The hours are the ones of the user, and the whole days have none. */
const getLocalDay = date => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
const getDay = ({ date, allday }) => allday ? date.slice(0, 10) : getLocalDay(new Date(date))
const getLastDay = item => item.enddate ? (item.allday ? item.enddate.slice(0, 10) : getLocalDay(new Date(item.enddate))) : getDay(item)
const getTime = value => pad(new Date(value).getHours()) + ':' + pad(new Date(value).getMinutes())

export default {
  name: 'Calendar',
  mixins: [management],
  components: {
    CalendarGrid,
    FormDialog
  },
  data: () => ({
    items: [],
    past: false,
    day: getToday(),
    view: ['month', 'week'].find(view => view === localStorage.getItem(VIEW)) || 'list',
    views: { list: 'mdi-format-list-bulleted', month: 'mdi-calendar-month', week: 'mdi-calendar-week' },
    loaded: false,
    icons: { obligation: 'mdi-clipboard-check-outline', event: 'mdi-calendar-star', assembly: 'mdi-gavel', call: 'mdi-currency-eur', task: 'mdi-content-paste', contract: 'mdi-file-sign', supplier_insurance: 'mdi-shield-check', log_expired: 'mdi-clipboard-alert', log_planned: 'mdi-hammer-wrench', deadline: 'mdi-calendar-clock', stay: 'mdi-beach' }
  }),
  computed: {
    bars () {
      return this.items.map((item, index) => ({
        key: item.type + index, item, from: getDay(item), until: getLastDay(item), title: this.getTitle(item), detail: item.type === 'stay' ? this.getStay(item) : item.place, time: item.allday ? undefined : getTime(item.date),
        icon: this.icons[item.type], colour: COLOURS[item.type]
      }))
    },
    /** The list of the months, or of the selected day under the calendar. */
    groups () {
      if (this.view === 'list') {
        return this.months
      }
      const label = new Date(this.day + 'T12:00').toLocaleDateString(i18n.global.locale.value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      return this.loaded ? [{ key: this.day, label, items: this.bars.filter(({ from, until }) => from <= this.day && until >= this.day).map(({ item }) => item) }] : []
    },
    months () {
      const months = new Map()
      const today = getToday()
      for (const item of this.items.filter(item => this.past || getLastDay(item) >= today)) {
        const key = getDay(item).slice(0, 7)
        if (!months.has(key)) {
          months.set(key, { key, label: new Date(key + '-15T12:00').toLocaleDateString(i18n.global.locale.value, { month: 'long', year: 'numeric' }), items: [] })
        }
        months.get(key).items.push(item)
      }
      return [...months.values()]
    }
  },
  watch: {
    view (view) {
      localStorage.setItem(VIEW, view)
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        this.items = await this.call('get', '/calendar')
        this.loaded = true
      } catch (error) {
        this.showError(error)
      }
    },
    getStay ({ nights, amount, status }) {
      if (status) return this.$t('sci.seasonal.' + status)
      return this.$t('calendar.stay', { nights, amount: formatAmount(amount) })
    },
    /** Its page, or its form for what was added here. */
    open ({ item, from }) {
      const link = this.getLink(item)
      if (link) {
        this.$router.push(link)
      } else if (this.canWrite && item.type === 'event') {
        this.edit(item)
      } else {
        this.day = from
      }
    },
    getTitle ({ type, kind, label }) {
      return type === 'deadline' ? this.$t('sci.deadlines.' + kind, { label }) : type === 'event' ? label : this.$t('calendar.types.' + type, { label })
    },
    getSubtitle (item) {
      const { date, enddate, allday, place } = item
      const day = formatDate => allday ? this.formatDay(formatDate) : this.$datetime(formatDate)
      return [day(date) + (enddate ? ' → ' + (allday ? this.formatDay(enddate) : getDay(item) === getLocalDay(new Date(enddate)) ? getTime(enddate) : this.$datetime(enddate)) : ''), place, item.type === 'stay' && this.getStay(item)].filter(Boolean).join(' - ')
    },
    getLink (item) {
      return LINKS[item.type] ? this.link + LINKS[item.type](item) : undefined
    },
    edit (item = undefined) {
      const text = (key, options = {}) => ({ key, label: this.$t('calendar.' + key), ...options })
      this.openForm({
        title: this.$t(item ? 'form.edit' : 'calendar.add'),
        fields: ({ allday }) => [
          { key: 'title', label: this.$t('manage.label'), required: true }, text('allday', { type: 'checkbox' }), text('date', { type: 'date', required: true }), ...(allday ? [] : [text('from', { type: 'time', required: true })]),
          ...(allday ? [text('enddate', { type: 'date' })] : [text('to', { type: 'time' })]), { key: 'place', label: this.$t('matter.place') }, { key: 'description', label: this.$t('manage.description'), type: 'textarea' },
          { key: 'managers', label: this.$t('matter.managers'), type: 'checkbox' }
        ],
        values: item
          ? { title: item.label, allday: item.allday, date: getDay(item), enddate: item.allday ? item.enddate?.slice(0, 10) : undefined, place: item.place, description: item.description, managers: item.managers, ...(!item.allday && { from: getTime(item.date), to: item.enddate && getTime(item.enddate) }) }
          : { allday: true, managers: false, date: this.view === 'list' ? getToday() : this.day },
        save: ({ from, to, ...values }) => {
          const date = values.allday ? values.date : new Date(values.date + 'T' + from).toISOString()
          const enddate = values.allday ? values.enddate : to && new Date(values.date + 'T' + to).toISOString()
          return this.call(item ? 'put' : 'post', '/calendar' + (item ? '/' + item.target : ''), { ...values, date, enddate })
        }
      })
    },
    async save () {
      try {
        const { calendar } = await this.call('get', '/calendar/file')
        download('syncoop.ics', calendar, 'text/calendar;charset=utf-8')
      } catch (error) {
        this.showError(error)
      }
    }
  }
}
</script>

<style scoped>
.title::first-letter {
  text-transform: uppercase;
}
</style>
