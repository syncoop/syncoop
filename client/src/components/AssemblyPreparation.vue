<template>
  <v-card v-if="missing || assembly.prepared" variant="tonal" color="primary" class="my-4 pa-4">
    <div class="d-flex align-center flex-wrap ga-3">
      <div>
        <h3>{{ $t('preparation.title') }}</h3>
        <p>{{ missing ? $t('preparation.left', { count: missing }) : $t('preparation.done') }}</p>
      </div>
      <v-spacer />
      <v-btn color="primary" prepend-icon="mdi-text-box-edit-outline" :loading="busy" @click="open">{{ $t('preparation.edit') }}</v-btn>
    </div>
    <v-dialog v-model="visible" max-width="840" scrollable :persistent="busy">
      <v-card>
        <v-card-title class="text-wrap">{{ $t(preview ? 'preparation.preview' : 'preparation.title') }}</v-card-title>
        <v-card-subtitle>{{ $t('preparation.progress', { count: completed, total: fields.length }) }}</v-card-subtitle>
        <v-progress-linear class="mt-3" :model-value="100 * completed / (fields.length || 1)" :indeterminate="busy || loadingAccounts" />
        <v-card-text v-if="options" :key="!!preview">
          <template v-if="preview">
            <v-alert type="info" variant="tonal" density="compact">{{ $t('preparation.review') }}</v-alert>
            <div v-for="(row, index) in preview" :key="row.id" class="mt-5">
              <h3>{{ rows[index].label }}</h3>
              <p style="white-space: pre-line">{{ row.rendered }}</p>
            </div>
          </template>
          <template v-else>
            <p class="mb-4">{{ $t('preparation.help') }}</p>
            <v-select v-if="has('comptes.fin') && closed.length" :model-value="accounts" :items="closed" :item-title="exerciseTitle"
              item-value="id" :label="$t('preparation.accounts')" clearable @update:model-value="selectAccounts" />
            <v-select v-if="has('budget.debut') && future.length" :model-value="budget" :items="future" :item-title="exerciseTitle"
              item-value="id" :label="$t('preparation.budget')" clearable @update:model-value="selectBudget" />
            <v-alert v-if="unavailable" type="warning" variant="tonal" density="compact">{{ $t('preparation.unavailable') }}</v-alert>
            <v-btn v-if="suggested.length" class="mb-2" variant="tonal" :disabled="loadingAccounts" @click="useSuggestions">{{ $t('preparation.fill') }}</v-btn>
            <section v-for="row in rows" :key="row.id" class="mt-4">
              <h3 class="mb-3">{{ row.label }}</h3>
              <v-row dense>
                <v-col v-for="field in row.fields" :key="field.name" cols="12" :sm="row.fields.length > 1 && field.hint.length < 45 ? 6 : 12">
                  <v-text-field v-if="field.net" v-model="rates[row.original]" :label="$t('preparation.vat')" suffix="%" inputmode="decimal"
                    :error-messages="invalid(field) ? [$t('preparation.rateError')] : []" persistent-hint
                    :hint="$t('preparation.gross', { amount: gross(field) })" />
                  <v-text-field v-else-if="field.type === 'date'" v-model="values[field.name]" type="date" :label="field.hint" :readonly="linked(field)" />
                  <v-text-field v-else-if="field.type === 'money'" v-model="values[field.name]" :label="field.hint" suffix="€" inputmode="decimal"
                    :error-messages="invalid(field) ? [$t('preparation.amount')] : []" />
                  <v-combobox v-else-if="choices(field).length" v-model="values[field.name]" :label="field.hint" :items="choices(field)" :return-object="false" />
                  <v-textarea v-else v-model="values[field.name]" :label="field.hint" rows="1" auto-grow maxlength="3000" />
                  <div v-if="suggestion(field) != null" class="mb-3 text-body-small">
                    <p>{{ sources[field.key] }}</p>
                    <p class="text-wrap">{{ display(field) }}</p>
                    <v-btn v-if="!values[field.name]" variant="tonal" size="small" color="primary" @click="values[field.name] = String(suggestion(field))">
                      {{ $t('preparation.accept') }}
                    </v-btn>
                  </div>
                </v-col>
              </v-row>
              <div v-if="row.repeat && row.last" class="d-flex flex-wrap">
                <v-btn variant="text" color="primary" prepend-icon="mdi-plus" :disabled="row.index >= 50" @click="repeat(row, 1)">
                  {{ $t(row.repeat === 'candidate' ? 'preparation.candidate' : 'preparation.quote') }}
                </v-btn>
                <v-btn v-if="row.index" variant="text" @click="repeat(row, -1)">{{ $t('form.remove') }}</v-btn>
              </div>
            </section>
          </template>
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-btn :disabled="busy" @click="visible = false">{{ $t('form.cancel') }}</v-btn>
          <v-spacer />
          <v-btn v-if="preview" :disabled="busy" @click="preview = null">{{ $t('form.edit') }}</v-btn>
          <v-btn color="primary" variant="flat" :loading="busy" :disabled="loadingAccounts || fields.some(invalid)" @click="submit">
            {{ $t(preview ? 'preparation.apply' : 'preparation.preview') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'
import { getName } from '@/utils/assembly'

const props = defineProps({ assembly: { type: Object, required: true } })
const emit = defineEmits(['changed'])
const { t } = useI18n()
const missing = computed(() => props.assembly.agenda.filter(i => i.state === 'opened')
  .reduce((n, item) => n + (item.description.match(/\[À compléter/g)?.length || 0), 0))
const endpoint = computed(() => props.assembly.condo + '/meeting/assembly/' + props.assembly._id + '/preparation')
const busy = ref(false)
const visible = ref(false)
const options = ref()
const values = ref({})
const rates = ref({})
const suggestions = ref({})
const sources = ref({})
const accounts = ref()
const budget = ref()
const preview = ref(null)
const loadingAccounts = ref(false)
const unavailable = ref(false)
const copies = ref({})
const rows = computed(() => (options.value?.rows || []).flatMap(row => {
  const count = copies.value[row.id] || 0
  return Array.from({ length: count + 1 }, (_, index) => ({
    ...row,
    id: row.id + ':' + index,
    original: row.id,
    index,
    last: index === count,
    fields: row.fields.map(field => ({ ...field, name: index ? field.name + ':' + index : field.name }))
  }))
}))
const fields = computed(() => rows.value.flatMap(row => row.fields))

function repeat (row, step) {
  copies.value[row.original] = row.index + step
  if (step > 0 && row.repeat === 'candidate') {
    const end = row.original + ':conseil.fin'
    values.value[end + ':' + (row.index + 1)] = values.value[end]
  }
}
const completed = computed(() => fields.value.filter(f => values.value[f.net || f.name]?.trim() && !invalid(f)).length)
const closed = computed(() => options.value.exercises.filter(e => e.state === 'closed'))
const future = computed(() => options.value.exercises.filter(e => e.state !== 'closed'))
const has = key => fields.value.some(f => f.key === key)
function suggestion (field) {
  if (budget.value && ['budget.debut', 'budget.fin'].includes(field.key)) return
  // A second candidate needs a distinct name.
  if (field.key === 'conseil.candidat' && field.name !== fields.value.find(f => f.key === field.key)?.name) return
  return suggestions.value[field.key]
}

function display (field) {
  const value = suggestion(field)
  if (field.type === 'date') return date(value)
  if (field.type === 'money') return Number(value).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
  return value
}

const suggested = computed(() => fields.value.filter(f => !values.value[f.name] && suggestion(f) != null))
function useSuggestions () {
  const period = options.value.suggestedBudget
  if (!budget.value && period?.id && matchesBudget(period)) selectBudget(period.id, true)
  for (const field of suggested.value) values.value[field.name] = String(suggestions.value[field.key])
}

const owners = computed(() => props.assembly.participants.map(p => getName(p.refs?.owner)).filter(Boolean))
const date = value => value.split('-').reverse().join('/')
const exerciseTitle = e => e.label + ' · ' + date(e.start) + ' – ' + date(e.end)

function linked (field) {
  return !!((accounts.value && field.key === 'comptes.fin') ||
    (budget.value && ['budget.debut', 'budget.fin'].includes(field.key)))
}

function choices (field) {
  if (field.key === 'privatif.demandeur') {
    return props.assembly.participants.flatMap(p => p.estates.filter(id => options.value.lots[id] != null)
      .map(id => getName(p.refs?.owner) + ' · lot ' + options.value.lots[id]))
  }
  return { owner: owners.value, share: options.value.keys, supplier: options.value.suppliers }[field.type] || []
}

function matchesBudget (period) {
  return fields.value.every(field => {
    const value = values.value[field.name]
    if (!value) return true
    if (field.key === 'budget.debut') return value === period.start
    if (field.key === 'budget.fin') return value === period.end
    return true
  })
}

function gross (field) {
  const net = values.value[field.net]?.replace(/\s/g, '').replace(',', '.')
  if (!net || !Number.isFinite(Number(net)) || invalid(field)) return '—'
  const amount = BigInt(Math.round(Number(net) * 100))
  const rate = BigInt(Math.round(Number(rates.value[field.name.split(':')[0]].replace(',', '.')) * 100))
  return (Number(amount + (amount * rate + 5000n) / 10000n) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
}

function invalid (field) {
  if (field.net) {
    const rate = rates.value[field.name.split(':')[0]] || ''
    return !/^\d{1,3}([.,]\d{1,2})?$/.test(rate) || Number(rate.replace(',', '.')) > 100
  }
  const value = values.value[field.name]
  return field.type === 'money' && !!value && !/^\d{1,12}([.,]\d{1,2})?$/.test(value.replace(/\s/g, ''))
}

function fill (key, value, preserve) {
  for (const f of fields.value.filter(f => f.key === key)) {
    if (!preserve || value || !values.value[f.name]) values.value[f.name] = value || ''
  }
}

function selectBudget (id, preserve = false) {
  budget.value = id
  const exercise = future.value.find(e => e.id === id)
  fill('budget.debut', exercise?.start, preserve)
  fill('budget.fin', exercise?.end, preserve)
  const terms = options.value.terms
  if (terms) {
    const term = terms.periods.find(p => p.id === id) || terms.preferred
    const source = term.id ? t('preparation.term', { label: term.label }) : t('preparation.year')
    for (const prefix of ['syndic', 'provisoire', 'benevole', 'conseil']) {
      suggestions.value[prefix + '.debut'] = term.start
      suggestions.value[prefix + '.fin'] = term.end
      sources.value[prefix + '.debut'] = sources.value[prefix + '.fin'] = source
    }
  }
}

let request = 0
async function selectAccounts (id, preserve = false) {
  const current = ++request
  accounts.value = id
  const exercise = closed.value.find(e => e.id === id)
  fill('comptes.fin', exercise?.end, preserve)
  delete suggestions.value['comptes.charges']
  if (!preserve) fill('comptes.charges', '')
  unavailable.value = false
  loadingAccounts.value = false
  if (!exercise || !has('comptes.charges')) return
  loadingAccounts.value = true
  try {
    const { management } = await CondominiumService.getStatements(props.assembly.condo, id)
    if (current !== request) return
    const regular = management.current.expenses.total.actual
    const works = management.works.expenses.total.actual
    suggestions.value['comptes.charges'] = Math.round((regular + works) * 100) / 100
    sources.value['comptes.charges'] = t('preparation.charges', { regular, works })
  } catch {
    if (current === request) unavailable.value = true
  } finally {
    if (current === request) loadingAccounts.value = false
  }
}

async function open () {
  busy.value = true
  try {
    options.value = (await CondominiumService.api.get(endpoint.value)).data
    const data = options.value
    preview.value = null
    copies.value = {}
    values.value = Object.fromEntries(fields.value.map(f => [f.name, f.value]))
    rates.value = Object.fromEntries(data.rows.filter(r => r.fields.some(f => f.net)).map(r => [r.id, String(r.fields.find(f => f.net).rate)]))
    suggestions.value = {}
    sources.value = {}
    for (const [key, proposal] of Object.entries(data.suggestions)) {
      if (typeof proposal === 'number') {
        suggestions.value[key] = proposal
        sources.value[key] = t('preparation.configured')
      } else {
        suggestions.value[key] = proposal.value
        sources.value[key] = proposal.source ? t('preparation.' + proposal.source) : t('preparation.previous', { label: proposal.label, date: date(proposal.date.slice(0, 10)) })
      }
    }
    const last = closed.value[0]
    const selected = data.accounts ?? (last && !last.approved && !values.value['comptes.fin'] ? last.id : null)
    const period = data.suggestedBudget
    const savedBudget = future.value.find(e => e.id === data.budget)
    const automatic = period && matchesBudget(period)
    selectBudget(savedBudget?.id ?? (automatic ? period.id : undefined), true)
    if (!savedBudget && automatic) {
      suggestions.value['budget.debut'] = period.start
      suggestions.value['budget.fin'] = period.end
      sources.value['budget.debut'] = sources.value['budget.fin'] = t(period.id ? 'preparation.budget' : 'preparation.estimated')
    }
    selectAccounts(has('comptes.fin') ? closed.value.find(e => e.id === selected)?.id : null, true)
    visible.value = true
  } catch (error) {
    UIService.showRestError(error)
  } finally {
    busy.value = false
  }
}

async function submit () {
  busy.value = true
  try {
    const { data } = await CondominiumService.api.post(endpoint.value, {
      version: options.value.version, rates: rates.value, copies: copies.value, values: values.value, accounts: accounts.value, budget: budget.value, preview: !preview.value
    })
    if (data.ok) {
      visible.value = false
      emit('changed')
    } else preview.value = data.rows
  } catch (error) {
    UIService.showRestError(error)
  } finally {
    busy.value = false
  }
}
</script>
