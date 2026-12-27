<template>
  <v-card>
    <div class="d-flex flex-wrap align-center ga-2 pa-3">
      <v-btn variant="tonal" size="small" @click="day = today">{{ $t('calendar.today') }}</v-btn>
      <v-btn icon="mdi-chevron-left" size="small" variant="text" :title="$t('calendar.previous')" @click="move(-1)"></v-btn>
      <v-btn icon="mdi-chevron-right" size="small" variant="text" :title="$t('calendar.next')" @click="move(1)"></v-btn>
      <span class="text-title-large period">{{ title }}</span>
      <v-spacer></v-spacer>
      <slot :period="period"></slot>
    </div>
    <div class="days">
      <div v-for="name in names" :key="name" class="text-center text-medium-emphasis text-body-small py-1">{{ name }}</div>
    </div>
    <div v-for="week in weeks" :key="week.days[0]" class="days row" :class="{ tall: view === 'week' }" :style="{ gridTemplateRows: '30px repeat(' + week.lines + ', auto) 1fr' }">
      <button v-for="(date, index) in week.days" :key="date" type="button" class="day" :class="{ outside: view === 'month' && date.slice(0, 7) !== day.slice(0, 7), selected: date === day }"
        :style="{ gridColumn: index + 1 }" :aria-label="getLabel(date)" :aria-pressed="date === day" @click="day = date">
        <span class="number" :class="{ today: date === today }">{{ Number(date.slice(8)) }}</span>
        <span v-if="week.more[index] > 0" class="more text-medium-emphasis">+{{ week.more[index] }}</span>
      </button>
      <button v-for="bar in week.bars" :key="bar.item.key" type="button" class="bar" :class="['bg-' + bar.item.colour, { before: bar.before, after: bar.after }]"
        :style="{ gridColumn: bar.column + ' / span ' + bar.width, gridRow: bar.line + 2 }" :title="[bar.item.title, bar.item.detail].filter(Boolean).join(' - ')" @click="open(bar.item)">
        <v-icon v-if="bar.item.icon" :icon="bar.item.icon" size="x-small" class="mr-1 icon"></v-icon><span v-if="bar.item.time" class="mr-1">{{ bar.item.time }}</span>{{ bar.item.title }}<span v-if="bar.item.detail" class="detail">{{ bar.item.detail }}</span>
      </button>
    </div>
  </v-card>
</template>

<script>
import { getLocale } from '@/plugins/format'
import { getPeriod, getWeeks, movePeriod, placeItems } from '@/utils/calendar'
import { getToday } from '@/utils/sci'

const LINES = 4 // Of a month, the other ones are counted

/**
 * A month or a week, with `items` ({ key, from, until, title, detail, time, icon, colour }) which can last several days. The model is the selected
 * day, whose items can be listed by the page: it is the only way to read them on a phone.
 */
export default {
  name: 'CalendarGrid',
  props: {
    items: { type: Array, required: true },
    view: { type: String, default: 'month' },
    modelValue: { type: String, required: true }
  },
  emits: ['update:modelValue', 'open'],
  computed: {
    day: {
      get () {
        return this.modelValue
      },
      set (value) {
        this.$emit('update:modelValue', value)
      }
    },
    today () {
      return getToday()
    },
    period () {
      return getPeriod(this.day, this.view)
    },
    weeks () {
      return getWeeks(this.day, this.view).map(days => ({ days, ...placeItems(this.items, days, this.view === 'week' ? undefined : LINES) }))
    },
    names () {
      return this.weeks[0].days.map(date => this.format(date, { weekday: 'short' }))
    },
    title () {
      return this.view === 'week'
        ? this.format(this.period.from, { day: 'numeric', month: 'short' }) + ' - ' + this.format(this.period.until, { day: 'numeric', month: 'short', year: 'numeric' })
        : this.format(this.day, { month: 'long', year: 'numeric' })
    }
  },
  methods: {
    format (date, options) {
      return new Date(date + 'T12:00').toLocaleDateString(getLocale(), options)
    },
    getLabel (date) {
      return this.format(date, { weekday: 'long', day: 'numeric', month: 'long' })
    },
    move (count) {
      this.day = movePeriod(this.day, this.view, count)
    },
    /** The bars are too small to be read on a phone: their day is selected first. */
    open (item) {
      if (this.$vuetify.display.xs) {
        this.day = item.from < this.period.from ? this.period.from : item.from
      } else {
        this.$emit('open', item)
      }
    }
  }
}
</script>

<style scoped>
.period::first-letter {
  text-transform: uppercase;
}
.period {
  display: inline-block;
}
.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}
.row {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  min-height: 112px;
  row-gap: 2px;
  padding-bottom: 0;
}
.tall {
  min-height: 320px;
}
.tall .bar {
  white-space: normal;
  overflow-wrap: anywhere;
  padding: 4px 6px;
}
.tall .detail {
  display: block;
  margin-left: 0;
}
.day, .bar {
  border: 0;
  font: inherit;
  cursor: pointer;
}
.day {
  grid-row: 1 / -1;
  background: none;
  color: inherit;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-start;
  padding: 4px;
  text-align: left;
}
.day + .day {
  border-left: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.day:hover, .day.selected {
  background: rgba(var(--v-theme-primary), 0.08);
}
.day.outside .number {
  opacity: 0.45;
}
.number {
  display: inline-block;
  min-width: 24px;
  height: 24px;
  line-height: 24px;
  border-radius: 12px;
  text-align: center;
  font-size: 0.8rem;
}
.number.today {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
}
.more {
  align-self: flex-end;
  font-size: 0.7rem;
}
/* The first line is the one of the numbers */
.bar {
  z-index: 1;
  margin: 0 3px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 0.75rem;
  line-height: 1.35;
  text-align: left;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  align-self: start;
}
.bar.before {
  margin-left: 0;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}
.bar.after {
  margin-right: 0;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}
.detail {
  margin-left: 6px;
  opacity: 0.85;
}
@media (max-width: 599px) {
  .row {
    min-height: 72px;
  }
  .bar {
    margin: 0 1px;
    padding: 0 2px;
    font-size: 0.65rem;
  }
  .icon {
    display: none;
  }
}
</style>
