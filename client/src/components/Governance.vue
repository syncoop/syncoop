<template>
  <div class="py-4">
    <v-card variant="outlined" class="mb-5 pa-4">
      <div class="d-flex flex-wrap align-center ga-3 mb-3">
        <h3>{{ $t('ag.council') }}</h3>
        <v-spacer />
        <v-btn v-if="!readonly" color="primary" prepend-icon="mdi-account-plus" :disabled="busy" @click="addMember">{{ $t('ag.addMember') }}</v-btn>
      </div>
      <p v-if="!readonly && store.properties.invoiceReviews" class="mb-3 text-body-small">{{ $t('ag.councilAccess') }}</p>
      <v-form v-if="adding" @submit.prevent="saveMember">
        <v-autocomplete v-if="elections.length" v-model="item" :items="elections" item-value="item" clearable
          :label="$t('ag.resolution')" :item-title="a => [$date(a.date), a.meeting, a.label, a.name].filter(Boolean).join(' · ')" @update:model-value="selectElection" />
        <v-alert v-if="source" variant="tonal" class="mb-3">
          {{ source.description }} {{ source.mention }}
          <p v-if="!election">{{ $t('ag.manualElection') }}</p>
        </v-alert>
        <CouncilMandate v-model="member" :owners="owners" :election="election" />
        <v-btn type="submit" color="primary" :loading="busy">{{ $t('form.save') }}</v-btn>
        <v-btn variant="text" @click="adding = false">{{ $t('form.cancel') }}</v-btn>
      </v-form>
      <p v-if="!adding && !seats.length">{{ $t('ag.noMembers') }}</p>
      <div v-for="seat in seats" :key="seat._id" class="mt-4">
        <strong>{{ seat.name }}</strong> · {{ $t('ag.' + seat.type) }}
        <div>{{ $date(seat.start) }} – {{ $date(seat.end) }}</div>
        <router-link v-if="seat.assembly" :to="'/condominium/' + condoid + '/meeting/' + seat.assembly">{{ seat.label }}</router-link>
        <v-chip v-if="Date.parse(seat.end) - Date.parse(data.today) <= 90 * 86400000" color="warning">{{ $t('ag.expiring') }}</v-chip>
        <p v-if="seat.note">{{ seat.note }}</p>
        <v-autocomplete v-if="!readonly" class="mt-2" density="compact" hide-details :model-value="seat.reviewUser || seat.guest"
          :items="owners" :item-title="o => o.name + (o.guest ? ' · ' + $t('ag.guestOwner') : '')" item-value="_id" clearable :disabled="busy"
          :label="$t('ag.councilOwner')" @update:model-value="link(seat, $event)" />
      </div>
    </v-card>
    <v-btn v-if="!readonly" color="primary" @click="editing = !editing; adding = false">{{ $t('ag.record') }}</v-btn>
    <v-form v-if="editing" class="my-4" @submit.prevent="$validated($event, save)">
      <v-select v-model="type" :label="$t('ag.kind')" :items="types" :item-title="v => $t('ag.' + v)" :item-value="v => v" @update:model-value="form = {}" />
      <div :key="type">
        <v-text-field v-model="form.start" type="date" :label="$t('ag.start')" :rules="$rules('required', $t('ag.start'))" required />
        <template v-if="type === 'manager'">
          <v-text-field v-model="form.name" :label="$t('docs.name')" :rules="$rules('required', $t('docs.name'))" maxlength="500" required />
          <v-text-field v-model="form.end" type="date" :label="$t('ag.end')" :min="form.start" :rules="[...$rules('required', $t('ag.end')), end => !form.start || end >= form.start || $t('ag.invalidEnd')]" required />
        </template>
        <v-text-field v-if="['competition', 'consultation', 'manager'].includes(type)" v-model="form.amount" inputmode="decimal" :rules="[validAmount]" :label="$t('ag.amount')" :required="type !== 'manager'" />
        <v-checkbox v-if="type === 'video'" v-model="form.enabled" :label="$t('ag.authorized')" />
        <v-text-field v-model="form.note" :label="$t('ag.note')" maxlength="1000" />
      </div>
      <v-btn type="submit" :loading="busy" color="primary">{{ $t('form.save') }}</v-btn>
    </v-form>
    <section v-for="group in ['current', 'history']" :key="group">
      <h3 class="mt-4">{{ $t('ag.' + group) }}</h3>
      <v-list>
        <v-list-item v-for="r in group === 'current' ? other : data.history" :key="r._id" :to="r.assembly ? '/condominium/' + condoid + '/meeting/' + r.assembly : undefined">
          <strong>{{ $t('ag.' + r.type) }} · {{ r.name || r.label }}</strong>
          <span v-if="r.amount != null"> · {{ r.amount }} €</span>
          <span v-if="r.type === 'video'"> · {{ $t(r.enabled ? 'form.yes' : 'form.no') }}</span>
          <div>{{ $date(r.start) }} <span v-if="r.end"> – {{ $date(r.end) }}</span> {{ r.note }}</div>
          <v-chip v-if="group === 'current' && r.end && Date.parse(r.end) - Date.parse(data.today) <= 90 * 86400000" color="warning">{{ $t('ag.expiring') }}</v-chip>
        </v-list-item>
      </v-list>
    </section>
  </div>
</template>
<script setup>
import { useI18n } from 'vue-i18n'
import { useCondoStore } from '@/store/condo'
import { ref, computed, onMounted } from 'vue'
import CouncilMandate from './CouncilMandate.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

const props = defineProps({ condoid: String, readonly: Boolean })
const types = ['manager', 'consultation', 'competition', 'video']
const type = ref('manager')
const form = ref({})
const editing = ref(false)
const busy = ref(false)
const data = ref({})
const request = (method, body, suffix = '') => ConnectorService.call(props.condoid, method, '/meeting/governance' + suffix, body)
const store = useCondoStore()
const owners = ref([])
const seats = computed(() => (data.value.current || []).filter(r => ['member', 'chair'].includes(r.type)))
const other = computed(() => (data.value.current || []).filter(r => !seats.value.includes(r)))
const adding = ref(false)
const member = ref({})
const elections = ref([])
const item = ref()
const source = computed(() => elections.value.find(a => a.item === item.value))
const election = computed(() => source.value?.type === 'member' ? source.value : undefined)
function selectElection (key) {
  const row = elections.value.find(a => a.item === key)
  member.value = { type: 'member', start: row?.date || data.value.today }
}
async function addMember () {
  busy.value = true
  try {
    elections.value = await request('get', undefined, '/elections')
    item.value = null
    selectElection(null)
    adding.value = true
    editing.value = false
  } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}
async function saveMember () {
  busy.value = true
  try {
    await request('post', { ...member.value, item: item.value, assembly: source.value?.assembly })
    adding.value = false
    await load()
  } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}
async function load () {
  data.value = await request('get')
  if (!props.readonly) {
    owners.value = await request('get', undefined, '/owners')
  }
}
async function link (seat, user) {
  busy.value = true
  try {
    await request('put', { user: user || null }, '/' + seat._id + '/reviewer')
    await load()
  } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}
onMounted(() => load().catch(UIService.showRestError))
const { t } = useI18n()
function amountText (value) {
  return String(value ?? '').trim().replace(/[ \u00a0\u202f]/g, '').replace(',', '.')
}
function validAmount (value) {
  const text = amountText(value)
  if (!text) return type.value === 'manager' || t('validation.required', { field: t('ag.amount') })
  return (/^\d+(?:\.\d{1,2})?$/.test(text) && Number.isSafeInteger(Math.round(Number(text) * 100))) || t('ag.invalidAmount')
}
async function save () {
  busy.value = true
  try {
    const body = { ...form.value, type: type.value }
    const amount = amountText(body.amount)
    if (amount) body.amount = Number(amount)
    else delete body.amount
    if (!body.note?.trim()) delete body.note
    if (body.type === 'video') body.enabled = !!body.enabled
    await request('post', body)
    editing.value = false
    form.value = {}
    await load()
  } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}
</script>
