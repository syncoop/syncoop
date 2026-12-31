<template>
  <v-progress-linear v-if="loading" indeterminate />
  <template v-if="!loading || items.length || failures.length">
    <v-alert v-for="name in failures" :key="name" type="warning">{{ name }} · {{ $t('error.dataloading') }}</v-alert>
    <p v-if="!loading && !items.length && !failures.length">{{ $t('home.noAssets') }}</p>
    <ListFilter v-model="shown" :items="units" :texts="propertyTexts" :min="0" />
    <p v-if="!loading && items.length && !shown.length">{{ $t('home.noMatchingAssets') }}</p>
    <div class="card-grid">
      <v-card v-for="item in visible.slice((page - 1) * pageSize, page * pageSize)" :key="item.id">
        <v-card-title class="text-wrap"><v-icon v-if="item.members" class="me-2" icon="mdi-office-building" />{{ item.title }}</v-card-title>
        <v-card-text>
          <router-link :to="item.base">{{ item.structure }}</router-link>
          <div>{{ item.address }}</div>
          <div v-if="item.members?.length > CARD_LIMIT">
            {{ $t('sci.building.lots') }} · {{ item.members.length }}
            <span v-if="item.matchCount">({{ $t('form.filtered', { count: item.matchCount, total: item.members.length }) }})</span>
          </div>
          <div v-if="item.rented !== undefined">{{ $t('sci.building.let', { count: item.rented, total: item.members.length }) }}</div>
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-btn v-for="link in item.links" :key="link.to" color="primary" :to="link.to">{{ link.label }}</v-btn>
        </v-card-actions>
        <v-expansion-panels v-if="item.members?.length <= CARD_LIMIT" :key="item.partial" :model-value="item.partial ? 0 : undefined" variant="accordion" flat>
          <v-expansion-panel>
            <v-expansion-panel-title>{{ $t('sci.building.lots') }} ({{ item.members.length }})</v-expansion-panel-title>
            <v-expansion-panel-text>
              <div v-for="member in item.members" :key="member.id" class="py-2 border-t">
                <strong>{{ member.title }}</strong>
                <div class="d-flex flex-wrap">
                  <v-btn v-for="link in member.links" :key="link.to" size="small" variant="text" color="primary" :to="link.to">{{ link.label }}</v-btn>
                </div>
              </div>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
      </v-card>
    </div>
    <v-pagination v-if="visible.length > pageSize" v-model="page" :length="Math.ceil(visible.length / pageSize)" />
  </template>
</template>

<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import ListFilter from '@/components/ListFilter.vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/store/auth'
import SCIService from '@/services/SCIService'
import CondominiumService from '@/services/CondominiumService'
import { getTenantName } from '@/utils/sci'
import { CARD_LIMIT, activeLeases, groupProperties } from '@/utils/portfolio'

const props = defineProps({ structures: Array, managed: Boolean })
const { t } = useI18n()
const user = useAuthStore().user._id
const loading = ref(true)
const failures = ref([])
const items = ref([])
const shown = ref([])
const page = ref(1)
const pageSize = 24
watch(shown, () => { page.value = 1 })
// Search each lot with its building, so words cannot match two unrelated lots.
const units = computed(() => items.value.flatMap(card =>
  (card.members || [card]).map(unit => ({ unit, card }))))
const propertyTexts = ({ card, unit }) => [
  card.structure, card.title, card.address, unit.title, unit.address,
  ...unit.links.filter(link => link.to.includes('/lease/')).map(link => link.label)
]
const visible = computed(() => {
  const found = new Set(shown.value.map(row => row.unit))
  return items.value.flatMap(card => {
    if (!card.members) return found.has(card) ? [card] : []
    const members = card.members.filter(unit => found.has(unit))
    if (members.length === card.members.length) return [card]
    if (card.members.length > CARD_LIMIT && members.length) return [{ ...card, matchCount: members.length }]
    return members.length ? [{ ...card, members, partial: true, rented: undefined }] : []
  })
})

async function list ({ _id, name, type }) {
  const base = '/condominium/' + _id
  const card = ({ _id: id, label, address }, to) => ({
    base, id, structure: name, title: label || t('sci.building.title'),
    address: [address?.street, address?.postalcode, address?.city].filter(Boolean).join(' '),
    links: [{ to, label: t('sci.building.open') }]
  })
  if (type === 'sci') {
    const [properties, leases, buildings] = await Promise.all(['/properties', '/leases', '/buildings'].map(path => SCIService.get(_id, path)))
    const active = activeLeases(leases)
    const units = properties.map(({ _id: id, label, address, building, tourism }) => ({
      building,
      base, id, structure: name, title: label, address: [address?.street, address?.postalcode, address?.city].filter(Boolean).join(' '),
      links: [
        { to: base + '/details?tab=properties&property=' + id, label: t('sci.property') },
        ...(active.get(id) || []).map(l => ({ to: base + '/lease/' + l._id, label: getTenantName(l) || t('sci.dashboard.leases') })),
        ...(tourism ? [{ to: base + '/seasonal', label: t('sci.seasonal.title') }] : []),
        { to: base + '/rentals', label: t('sci.dashboard.leases') }
      ]
    }))
    return groupProperties(units, buildings, building => {
      const path = base + '/building/' + building._id
      const result = card(building, path)
      result.rented = units.filter(unit => unit.building === building._id && active.has(unit.id)).length
      result.links.push({ to: path + '?tab=performance', label: t('sci.profitability.title') })
      return result
    })
  }
  if (type !== 'condominium' && type) return []
  const lots = props.managed
    ? await CondominiumService.getEstates(_id)
    : await CondominiumService.getEstates(_id, undefined, false, user, true)
  const units = lots.map(({ _id: id, num, refs, estateset }) => {
    const account = refs?.account
    const links = (refs?.rentals || []).map(r => ({ to: '/condominium/' + r._id, label: r.name }))
    if (account?.exercise && account._id) links.unshift({ to: base + '/accounting/exercise/' + account.exercise + '/account/' + account._id, label: t('accounting.balance.title') })
    if (props.managed) links.unshift({ to: base + '/estate/' + id, label: t('estate.title') })
    return { base, id, building: estateset, structure: name, title: t('estate.numbered', { numbers: String(num) }, 1), links }
  })
  if (units.length < 2) return units
  const sets = await CondominiumService.getEstatesets(_id)
  return groupProperties(units, sets.filter(set => set.type === 'building'), set => card(set, base + '/estateset/' + set._id))
}

let stopped = false
onUnmounted(() => { stopped = true })
onMounted(async () => {
  // Keep the structure order without requesting a whole office's portfolio at once.
  const batchSize = 4
  for (let i = 0; i < props.structures.length; i += batchSize) {
    const batch = props.structures.slice(i, i + batchSize)
    const results = await Promise.allSettled(batch.map(list))
    if (stopped) return
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') items.value.push(...result.value)
      else failures.value.push(batch[index].name)
    })
  }
  loading.value = false
})
</script>
