<template>
  <section class="w-100">
    <h3 v-if="!subscription" class="text-headline-large mb-4">{{ t('ops.usage') }}</h3>
    <v-alert v-if="error" type="error" class="mb-3">{{ error }}</v-alert>
    <v-alert v-if="notice" type="success" class="mb-3">{{ notice }}</v-alert>
    <v-alert v-if="subscription && data && !data.enabled" type="info">{{ t('plan.off') }}</v-alert>
    <template v-else>
      <p class="mb-4">{{ t(subscription ? 'ops.planHelp' : 'ops.limitHelp') }}</p>
      <div v-if="!subscription" class="d-flex align-center flex-wrap ga-3 mb-4">
        <v-btn :loading="busy" prepend-icon="mdi-harddisk" @click="measure">{{ t('ops.storage') }}</v-btn>
        <strong v-if="sizes">{{ t('ops.space') }} · {{ mib(sizes.bytes) }}</strong>
      </div>
      <v-text-field v-model="search" :label="t('form.search')" prepend-inner-icon="mdi-magnify" density="compact" clearable />
      <v-data-table :headers="headers" :items="data?.items || []" :search="search" :loading="busy">
        <template v-slot:item.name="{ item }"><strong>{{ item.name }}</strong><div class="text-body-small">{{ item._id }}</div></template>
        <template v-slot:item.active="{ item }">{{ item.active }} / {{ item.entities ?? '∞' }}</template>
        <template v-slot:item.people="{ item }">{{ item.people }} / {{ item.collaborators ?? '∞' }}</template>
        <template v-slot:item.space="{ item }">{{ mib(sizes?.organisations[item._id] || 0) }}</template>
        <template v-slot:item.until="{ item }">{{ date(item.until) }}</template>
        <template v-slot:item.trial="{ item }">{{ item.trial?.slice(0, 10) || '—' }}</template>
        <template v-slot:item.status="{ item }"><v-chip size="small">{{ t('ops.' + status(item)) }}</v-chip></template>
        <template v-slot:item.edit="{ item }"><v-btn variant="text" color="primary" @click="edit(item)">{{ t('form.edit') }}</v-btn></template>
      </v-data-table>
    </template>
    <v-dialog :model-value="!!draft" :persistent="busy" max-width="540" @update:model-value="draft = null">
      <v-card v-if="draft" :title="draft.name">
        <v-card-text>
          <v-alert v-if="error" type="error" class="mb-3">{{ error }}</v-alert>
          <template v-if="subscription">
            <v-text-field v-model="draft.trial" :label="t('ops.trial')" type="date" clearable />
            <v-checkbox v-model="draft.suspended" :label="t('ops.suspended')" />
            <p>{{ t('ops.planHelp') }}</p>
          </template>
          <template v-else>
            <v-text-field v-for="field in ['entities', 'collaborators']" :key="field" v-model="draft[field]" type="number" min="0" step="1" :label="t('ops.' + field)" clearable />
            <p>{{ t('ops.limitHelp') }}</p>
          </template>
        </v-card-text>
        <v-card-actions>
          <v-btn :disabled="busy" @click="draft = null">{{ t('form.cancel') }}</v-btn>
          <v-btn color="primary" :loading="busy" @click="save">{{ t('form.save') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
import { useOperations, date } from '@/services/operations'

const props = defineProps({ subscription: Boolean })
const { t, request, run, error, busy, notice } = useOperations()
const data = ref()
const draft = ref()
const search = ref('')
const sizes = ref()
const mib = bytes => (bytes / 1048576).toLocaleString(undefined, { maximumFractionDigits: 2 })
function measure () {
  run(async () => { sizes.value = await request('/storage') })
}
const headers = computed(() => [
  { title: t('hoa.title'), key: 'name' },
  ...(props.subscription ? ['status', 'until', 'trial', 'paid'] : ['active', 'archived', 'people', 'lots', 'documents'])
    .map(key => ({ key, title: t('ops.' + key), sortable: key !== 'status' })),
  ...(!props.subscription && sizes.value ? [{ title: t('ops.space'), key: 'space', sortable: false }] : []),
  { title: '', key: 'edit', sortable: false }
])
function status (item) {
  if (item.suspended) return 'paused'
  if (Date.parse(item.until) > Date.parse(data.value.today)) return 'subscribed'
  if (Date.parse(item.trial) > Date.now()) return 'testing'
  if (item.paid) return 'individual'
  return item.until || item.trial ? 'expired' : 'none'
}
function edit (item) {
  error.value = ''
  draft.value = { ...item, trial: item.trial?.slice(0, 10) }
}
async function refresh () {
  data.value = await request('/usage')
}
onMounted(() => run(refresh))
const limit = value => value == null || value === '' ? null : Number(value)
function save () {
  run(async () => {
    const { _id, trial, suspended, entities, collaborators } = draft.value
    if (props.subscription) await request('/subscription/' + _id, 'put', { trial: trial || null, suspended })
    else await request('/limits/' + _id, 'put', { entities: limit(entities), collaborators: limit(collaborators) })
    draft.value = null
    await refresh()
    notice.value = t('ops.saved')
  })
}
</script>
