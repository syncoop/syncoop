<template>
  <div v-if="plan.enabled || quotas.length" class="mb-3">
    <div class="d-flex align-center flex-wrap ga-2">
      <v-chip v-for="quota in quotas" :key="quota.name" :color="quota.used >= quota.max ? 'warning' : undefined">{{ quota.name }} · {{ quota.used }} / {{ quota.max }}</v-chip>
      <template v-if="plan.enabled">
        <v-chip v-if="plan.suspended" color="error">{{ tr('Abonnement suspendu', 'Subscription suspended') }}</v-chip>
        <template v-else>
          <v-chip v-if="plan.trial">{{ tr('Essai jusqu’au', 'Trial until') }} {{ when(plan.trial) }}</v-chip>
          <v-chip v-if="plan.shared" :color="soon(plan.shared) ? 'warning' : 'success'">{{ plan.sharedName || 'Pro' }} · {{ when(plan.shared) }}</v-chip>
          <v-chip v-else-if="!plan.trial && plan.freeUnits != null">{{ tr('Gratuit', 'Free') }} · {{ $t('plan.allowance', { count: plan.freeUnits }) }}</v-chip>
          <v-chip v-else-if="!plan.trial">Premium · {{ plan.individual.length }} / {{ entities.length }}</v-chip>
        </template>
        <v-btn v-if="plan.pro || plan.freeUnits != null" variant="text" size="small" :to="'/hoa/' + hoa + '/plan'">{{ tr('Gérer le plan', 'Manage plan') }}</v-btn>
        <v-btn v-if="plan.individual.length" variant="text" size="small" @click="expanded = !expanded">{{ tr('Échéances Premium', 'Premium expiry dates') }}</v-btn>
      </template>
    </div>
    <v-list v-if="expanded && plan.enabled" max-height="250" density="compact">
      <v-list-item v-for="row in dates" :key="row.id" :title="row.name" :subtitle="when(row.until)" :class="{ 'text-warning': soon(row.until) }" />
    </v-list>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useOfficeText } from './officeText'

const props = defineProps({ hoa: String, plan: Object, entities: Array })
const { tr, when } = useOfficeText()
const expanded = ref(false)
const soon = end => Date.parse(end) <= Date.now() + 30 * 86400000
const quotas = computed(() => [
  { name: tr('Structures', 'Entities'), used: props.entities.length, max: props.plan.limit },
  { name: tr('Collaborateurs', 'Collaborators'), used: props.plan.used, max: props.plan.collaborators }
].filter(q => q.max != null))
const dates = computed(() => props.plan.individual.map(p => ({ ...p, name: props.entities.find(c => c.id === p.id)?.name })).sort((a, b) => a.until.localeCompare(b.until)))
</script>
