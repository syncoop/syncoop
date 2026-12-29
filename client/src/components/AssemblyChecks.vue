<template>
  <div v-if="issues.length" class="d-flex flex-wrap ga-2 my-3">
    <v-chip v-for="issue in issues" :key="issue.code" :color="issue.block ? 'error' : 'warning'" @click="$emit('go', issue.tab)">
      {{ $t(issue.block ? 'ag.stop' : 'ag.check') }} · {{ $t('ag.' + issue.code) }} ({{ issue.count }})
    </v-chip>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

const props = defineProps({ assembly: Object })
defineEmits(['go'])
const records = ref()
watch(() => props.assembly.condo, async condo => {
  records.value = undefined
  if (props.assembly.region !== 'fr') return
  try { records.value = (await ConnectorService.call(condo, 'get', '/meeting/governance')).current } catch (error) { UIService.showRestError(error) }
}, { immediate: true })
const issues = computed(() => {
  const a = props.assembly
  const agenda = a.agenda.filter(i => i.state === 'opened')
  const people = a.participants
  const list = []
  function add (code, tab, count, block = false) {
    if (count) list.push({ code, tab, count: Number(count), block })
  }
  add('agenda', 'agenda', !a.agenda.length || agenda.filter(i => /\[À compléter[^\]]*\]/.test(i.description) || !i.majority).length, true)
  add('people', 'participants', !people.length, true)
  add('address', 'participants', people.filter(p => p.refs && ['street', 'city', 'postalcode'].some(k => !p.refs.owner?.contact?.address?.[k])).length)
  add('shares', 'participants', people.length && (!a.totalweight || people.some(p => !p.weight) || people.reduce((n, p) => n + p.weight, 0) !== a.totalweight))
  add('papers', 'papers', agenda.filter(i => /désignation.*syndic\b|devis|réalisation.*travaux|choix.*entreprise/i.test(i.label) && !a.paperLinks?.some(l => l.item === i._id)).length)
  add('period', 'agenda', !a.accounts && !a.preparedAccounts && agenda.some(i => /approbation.*comptes/i.test(i.label)))
  if (records.value) {
    add('permission', 'guide', a.conference && !records.value.some(r => r.type === 'video' && r.enabled))
    add('expiring', 'agenda', records.value.filter(r => r.end && Date.parse(r.end) <= Date.parse(a.date) + 90 * 86400000).length)
  }
  return list
})
</script>
