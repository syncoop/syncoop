<template>
  <div class="w-100">
    <div class="d-flex align-center flex-wrap ga-3 mb-4">
      <h3 class="text-headline-large">{{ t('ops.monitor') }}</h3>
      <v-chip v-if="state" :color="state.status === 'ok' ? 'success' : 'error'">{{ t(state.status === 'ok' ? 'ops.ok' : 'ops.failure') }}</v-chip>
      <v-spacer />
      <v-btn :loading="busy" prepend-icon="mdi-refresh" @click="refresh">{{ t('auditLog.refresh') }}</v-btn>
    </div>
    <v-alert v-if="error" type="error">{{ error }}</v-alert>
    <v-alert v-if="notice" type="success">{{ notice }}</v-alert>
    <template v-if="state">
      <div class="card-grid my-4">
        <v-card v-for="[label, value] in indicators" :key="label" variant="tonal">
          <v-card-text>{{ label }}<div class="text-title-large">{{ value }}</div></v-card-text>
        </v-card>
      </div>
      <v-card class="mb-4">
        <v-card-title>{{ t('ops.jobs') }}</v-card-title>
        <v-table density="compact">
          <thead><tr><th>{{ t('ops.job') }}</th><th>{{ t('ops.interval') }}</th><th>{{ t('auditLog.result') }}</th><th>{{ t('ops.success') }}</th><th>{{ t('ops.failure') }}</th><th /></tr></thead>
          <tbody><tr v-for="job in state.schedule" :key="job.name">
            <td>{{ job.name }}</td><td>{{ job.hours }} h</td>
            <td><v-chip size="small" :color="job.status === 'ok' ? 'success' : 'error'">{{ t(job.status === 'failed' ? 'ops.failure' : 'ops.' + job.status) }}</v-chip></td>
            <td>{{ date(job.done) }}</td><td>{{ date(job.failed) }}</td>
            <td><v-btn v-if="job.failed" :disabled="busy" variant="text" @click="retry(job.name)">{{ t('ops.retry') }}</v-btn></td>
          </tr></tbody>
        </v-table>
      </v-card>
      <v-card class="mb-4">
        <v-card-title>{{ t('ops.alerts') }}</v-card-title>
        <v-card-text>
          <p>{{ t('ops.alertHelp') }}</p>
          <form class="d-flex align-center flex-wrap ga-3 mt-4" @submit.prevent="save">
            <v-text-field v-model="email" type="email" label="Email" density="compact" hide-details clearable />
            <v-btn :disabled="busy" type="submit">{{ t('form.save') }}</v-btn>
          </form>
        </v-card-text>
      </v-card>
      <h4 class="text-title-large">{{ t('ops.history') }}</h4>
      <v-data-table :items="state.history" :headers="headers" density="compact">
        <template v-slot:item.started="{ item }">{{ date(item.started) }}</template>
        <template v-slot:item.done="{ item }">{{ date(item.done || item.failed) }}</template>
        <template v-slot:item.kind="{ item }">{{ item.kind || t(item.done ? 'ops.ok' : 'ops.pending') }}</template>
      </v-data-table>
      <h4 v-if="state.failures.length" class="text-title-large mt-4">{{ t('ops.errors') }}</h4>
      <v-list v-if="state.failures.length">
        <v-list-item v-for="row in state.failures" :key="row._id" :title="[row.status, row.method, row.route].join(' ')" :subtitle="date(row.created) + ' · ' + row.request" />
      </v-list>
    </template>
  </div>
</template>
<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useOperations, date } from '@/services/operations'

const { t, busy, error, notice, run, request } = useOperations()
const state = ref()
const email = ref('')
const indicators = computed(() => [
  ['MongoDB', t('ops.' + state.value.checks.database)], [t('ops.files'), t('ops.' + state.value.checks.files)],
  ['SMTP', t(state.value.smtp ? 'ops.configured' : 'ops.off')], [t('ops.lastBackup'), date(state.value.backup)],
  [t('ops.errors'), state.value.errors], [t('ops.rejected'), state.value.rejected], [t('ops.sessions'), state.value.active]
])
const headers = computed(() => ['name', 'started', 'done', 'kind'].map((key, index) => ({ key, title: t('ops.' + ['job', 'started', 'ended', 'result'][index]) })))
function refresh () {
  return run(async () => {
    const data = await request('/monitor')
    if (!state.value) email.value = data.email
    state.value = data
  })
}
function retry (name) {
  if (window.confirm(t('ops.retry') + ' · ' + name + ' ?')) run(async () => {
    await request('/retry/' + name, 'post')
    notice.value = t('ops.queued')
  })
}
function save () {
  run(async () => {
    await request('/alerts', 'put', { email: email.value?.trim() || '' })
    notice.value = t('ops.saved')
  })
}
let interval
onMounted(() => {
  refresh()
  interval = setInterval(() => { if (!document.hidden) refresh() }, 60000)
})
onUnmounted(() => clearInterval(interval))
</script>
