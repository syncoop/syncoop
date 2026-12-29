<template>
  <div class="py-4">
    <v-alert type="info" variant="tonal">{{ $t('ag.review') }}</v-alert>
    <p v-if="plan && !plan.actions.length" class="ma-4">{{ $t('ag.empty') }}</p>
    <v-card v-for="a in plan?.actions" :key="a.item" class="my-3 pa-4" variant="outlined">
      <v-checkbox v-model="selected" :value="a.item" :label="a.label" :disabled="busy || !!a.done || a.blocked || a.type === 'manual'" hide-details />
      <p>{{ a.description }}</p>
      <p v-if="a.mention">{{ a.mention }}</p>
      <v-chip class="mt-2" :color="a.done ? 'success' : a.blocked ? 'warning' : 'primary'">{{ $t('ag.' + a.type) }}</v-chip>
      <span v-if="a.done"> {{ $t('ag.done') }} {{ $date(a.done.created) }} {{ a.done.name }}</span>
      <p v-else-if="a.blocked">{{ $t(a.type === 'fund' ? 'ag.multiple' : 'ag.blocked') }}</p>
      <div v-if="selected.includes(a.item)" class="mt-4">
        <CouncilMandate v-if="a.type === 'member'" v-model="inputs[a.item]" :owners="plan.owners" :election="a" />
        <v-select v-if="a.type === 'fund' && plan.budgets.length" v-model="inputs[a.item].target" :items="plan.budgets" :item-title="b => b.label + ' · ' + b.amount + ' €'" item-value="_id" :label="$t('ag.replace')" />
        <v-select v-if="a.type === 'works'" v-model="inputs[a.item].key" clearable :items="plan.keys" item-title="label" item-value="_id" :label="$t('ag.key')" />
        <template v-if="a.type === 'calls'">
          <v-select v-model="inputs[a.item].works" :items="works" item-title="name" item-value="item" :label="$t('ag.works')" />
          <v-text-field type="number" min="1" max="36" v-model.number="inputs[a.item].splits" :label="$t('ag.splits')" />
        </template>
        <template v-if="a.type === 'budget' && !a.lines.length">
          <div v-for="(line, i) in inputs[a.item].lines" :key="i" class="d-flex flex-wrap ga-2">
            <v-autocomplete min-width="200" v-model="line.number" :items="plan.numbers" item-title="label" item-value="_id" :label="$t('ag.number')" />
            <v-select min-width="180" v-model="line.key" clearable :items="plan.keys" item-title="label" item-value="_id" :label="$t('ag.key')" />
            <v-text-field v-model.number="line.amount" type="number" min="0" step="0.01" suffix="€" />
            <v-btn icon="mdi-delete" :title="$t('form.remove')" @click="inputs[a.item].lines.splice(i, 1)" />
          </div>
          <v-btn @click="inputs[a.item].lines.push({})">{{ $t('form.add') }}</v-btn>
          {{ inputs[a.item].lines.reduce((s, l) => s + Number(l.amount || 0), 0).toFixed(2) }} / {{ a.amount }} €
        </template>
      </div>
    </v-card>
    <v-btn color="primary" :loading="busy" :disabled="!selected.length" @click="apply">{{ $t('ag.apply') }} ({{ selected.length }})</v-btn>
  </div>
</template>
<script setup>
import { computed, ref, onMounted } from 'vue'
import CouncilMandate from './CouncilMandate.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

const props = defineProps({ assembly: Object })
const plan = ref()
const inputs = ref({})
const selected = ref([])
const busy = ref(false)
const works = computed(() => plan.value.actions.filter(a => a.type === 'works' && (a.done || selected.value.includes(a.item))))
const request = (method, body) => ConnectorService.call(props.assembly.condo, method, '/meeting/assembly/' + props.assembly._id + '/decisions', body)
async function load () {
  selected.value = []
  plan.value = await request('get')
  inputs.value = Object.fromEntries(plan.value.actions.map(a => [a.item, a.type === 'budget' ? { lines: [{ amount: a.amount }] } : {}]))
}
onMounted(() => load().catch(UIService.showRestError))
async function apply () {
  busy.value = true
  try {
    const choices = selected.value.map(item => {
      const fields = inputs.value[item]
      return { item, ...fields, previous: plan.value.budgets.find(b => b._id === fields.target)?.amount }
    })
    await request('post', { choices })
    await load()
  } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}
</script>
