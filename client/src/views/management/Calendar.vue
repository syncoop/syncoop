<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('calendar.title') }}</h3>
    <div class="d-flex flex-wrap ga-3 mb-6 align-center">
      <v-btn v-if="canWrite" color="primary" prepend-icon="mdi-plus" @click="edit()">{{ $t('calendar.add') }}</v-btn>
      <v-btn variant="tonal" prepend-icon="mdi-calendar-export" :disabled="items.length === 0" @click="save">{{ $t('calendar.save') }}</v-btn>
      <v-switch v-model="past" :label="$t('calendar.past')" color="primary" density="compact" hide-details></v-switch>
    </div>
    <v-card v-for="month in months" :key="month.key" class="mb-6">
      <v-card-title class="text-capitalize">{{ month.label }}</v-card-title>
      <v-list lines="two">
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
    <p v-if="loaded && months.length === 0">{{ $t('calendar.empty') }}</p>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import i18n from '@/plugins/i18n'
import { download } from '@/utils/download'
import management from '@/utils/management'
import { getToday } from '@/utils/sci'

const LINKS = { assembly: ({ target }) => 'meeting/' + target, call: () => 'fundraisings', task: () => 'task', contract: () => 'suppliers', supplier_insurance: () => 'suppliers', log_expired: () => 'logbook', log_planned: () => 'logbook', deadline: () => 'deadlines' }
const pad = value => String(value).padStart(2, '0')
/** The hours are the ones of the user, and the whole days have none. */
const getLocalDay = date => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
const getDay = ({ date, allday }) => allday ? date.slice(0, 10) : getLocalDay(new Date(date))
const getTime = value => pad(new Date(value).getHours()) + ':' + pad(new Date(value).getMinutes())

export default {
  name: 'Calendar',
  mixins: [management],
  components: {
    FormDialog
  },
  data: () => ({
    items: [],
    past: false,
    loaded: false,
    icons: { event: 'mdi-calendar-star', assembly: 'mdi-gavel', call: 'mdi-currency-eur', task: 'mdi-content-paste', contract: 'mdi-file-sign', supplier_insurance: 'mdi-shield-check', log_expired: 'mdi-clipboard-alert', log_planned: 'mdi-hammer-wrench', deadline: 'mdi-calendar-clock' }
  }),
  computed: {
    months () {
      const months = new Map()
      const today = getToday()
      for (const item of this.items.filter(item => this.past || (item.enddate && item.allday ? item.enddate.slice(0, 10) : getDay(item)) >= today)) {
        const key = getDay(item).slice(0, 7)
        if (!months.has(key)) {
          months.set(key, { key, label: new Date(key + '-15T12:00').toLocaleDateString(i18n.global.locale.value, { month: 'long', year: 'numeric' }), items: [] })
        }
        months.get(key).items.push(item)
      }
      return [...months.values()]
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
    getTitle ({ type, kind, label }) {
      return type === 'deadline' ? this.$t('sci.deadlines.' + kind, { label }) : type === 'event' ? label : this.$t('calendar.types.' + type, { label })
    },
    getSubtitle (item) {
      const { date, enddate, allday, place } = item
      const day = formatDate => allday ? this.formatDay(formatDate) : this.$datetime(formatDate)
      return [day(date) + (enddate ? ' → ' + (allday ? this.formatDay(enddate) : getDay(item) === getLocalDay(new Date(enddate)) ? getTime(enddate) : this.$datetime(enddate)) : ''), place].filter(Boolean).join(' - ')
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
          : { allday: true, managers: false, date: getToday() },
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
