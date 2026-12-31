<template>
  <v-progress-linear v-if="loading" indeterminate />
  <template v-if="!loading || items.length || failures.length">
    <v-alert v-for="name in failures" :key="name" type="warning">{{ name }} · {{ $t('error.dataloading') }}</v-alert>
    <p v-if="!loading && !items.length && !failures.length">{{ $t('home.noAssets') }}</p>
    <div class="card-grid">
      <v-card v-for="item in items" :key="item.id">
        <v-card-title class="text-wrap"><v-icon v-if="item.members" class="me-2" icon="mdi-office-building" />{{ item.title }}</v-card-title>
        <v-card-text>
          <router-link :to="item.base">{{ item.structure }}</router-link>
          <div>{{ item.address }}</div>
          <div v-if="item.rented !== undefined">{{ $t('sci.building.let', { count: item.rented, total: item.members.length }) }}</div>
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <v-btn v-for="link in item.links" :key="link.to" color="primary" :to="link.to">{{ link.label }}</v-btn>
        </v-card-actions>
        <v-expansion-panels v-if="item.members" variant="accordion" flat>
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
  </template>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/store/auth'
import SCIService from '@/services/SCIService'
import CondominiumService from '@/services/CondominiumService'
import { getTenantName } from '@/utils/sci'
import { groupProperties } from '@/utils/portfolio'

const props = defineProps({ structures: Array, managed: Boolean })
const { t } = useI18n()
const user = useAuthStore().user._id
const loading = ref(true)
const failures = ref([])
const items = ref([])

async function list ({ _id, name, type }) {
  const base = '/condominium/' + _id
  const card = ({ _id: id, label, address }, to) => ({
    base, id, structure: name, title: label || t('sci.building.title'),
    address: [address?.street, address?.postalcode, address?.city].filter(Boolean).join(' '),
    links: [{ to, label: t('sci.building.open') }]
  })
  if (type === 'sci') {
    const [properties, leases, buildings] = await Promise.all(['/properties', '/leases', '/buildings'].map(path => SCIService.get(_id, path)))
    const units = properties.map(({ _id: id, label, address, building, tourism }) => ({
      building,
      base, id, structure: name, title: label, address: [address?.street, address?.city].filter(Boolean).join(', '),
      links: [
        { to: base + '/details?tab=properties&property=' + id, label: t('sci.property') },
        ...leases.filter(l => l.active && l.property === id).map(l => ({ to: base + '/lease/' + l._id, label: getTenantName(l) || t('sci.dashboard.leases') })),
        ...(tourism ? [{ to: base + '/seasonal', label: t('sci.seasonal.title') }] : []),
        { to: base + '/rentals', label: t('sci.dashboard.leases') }
      ]
    }))
    const occupied = new Set(leases.filter(l => l.active).map(l => l.property))
    return groupProperties(units, buildings, building => {
      const path = base + '/building/' + building._id
      const result = card(building, path)
      result.rented = units.filter(unit => unit.building === building._id && occupied.has(unit.id)).length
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
