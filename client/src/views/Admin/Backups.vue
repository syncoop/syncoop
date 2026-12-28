<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-4">{{ t('ops.backups') }}</h3>
    <v-alert v-if="error" type="error">{{ error }}</v-alert>
    <v-alert v-if="notice" type="success">{{ notice }}</v-alert>
    <v-progress-linear v-if="busy" indeterminate />
    <v-alert v-if="state && !state.enabled" type="info">{{ t('ops.noBackup') }}</v-alert>
    <template v-if="state?.enabled">
      <v-card class="mb-5">
        <v-card-text class="d-flex flex-wrap align-center ga-3">
          <div>{{ t('ops.retention', state.keep) }}</div>
          <v-spacer />
          <v-btn :loading="busy" prepend-icon="mdi-content-save" color="primary" @click="save">{{ t('ops.backupNow') }}</v-btn>
        </v-card-text>
      </v-card>
      <v-card>
        <v-card-title>{{ t('ops.recovery') }}</v-card-title>
        <v-card-text>
          <p class="mb-4">{{ t('ops.safe') }}</p>
          <v-select :model-value="snapshot" :items="state.items" item-value="name" :item-title="item => date(item.date)" :label="t('ops.backups')" :disabled="busy" @update:model-value="select" />
          <v-autocomplete v-if="snapshot" v-model="hoa" :items="organisations" item-value="_id" :item-title="item => item.name + ' · ' + item._id" :label="t('hoa.title')" :disabled="busy" @update:model-value="preview = null" />
          <v-btn :disabled="!hoa || busy" @click="inspect">{{ t('ops.preview') }}</v-btn>
          <div v-if="preview" class="mt-4">
            <v-alert type="info" variant="tonal">{{ t('ops.counts', preview) }}
              <div v-if="preview.organisation">{{ t('ops.restoreOwner') }}</div>
              <div>{{ preview.entities.join(', ') }}</div>
            </v-alert>
            <template v-if="preview.records || preview.files">
              <p class="my-4">{{ t('ops.confirm') }} <strong>{{ hoa }}</strong></p>
              <v-text-field v-model="confirm" :disabled="busy" :label="t('auditLog.organisation')" autocomplete="off" />
              <v-btn color="warning" :disabled="busy || confirm !== hoa" @click="restore">{{ t('ops.recovery') }}</v-btn>
            </template>
          </div>
        </v-card-text>
      </v-card>
    </template>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { useOperations, date } from '@/services/operations'

const { t, request, run, error, busy, notice } = useOperations('/operations/backups')
const state = ref()
const organisations = ref([])
const snapshot = ref()
const hoa = ref()
const preview = ref()
const confirm = ref('')
async function refresh () {
  state.value = await request('')
}
onMounted(() => run(refresh))
function save () {
  run(async () => {
    await request('', 'post')
    await refresh()
    notice.value = t('ops.saved')
  })
}
function select (name) {
  snapshot.value = name
  hoa.value = preview.value = null
  organisations.value = []
  run(async () => { organisations.value = await request('/' + name) })
}
function inspect () {
  confirm.value = ''
  preview.value = null
  run(async () => { preview.value = await request('/' + snapshot.value + '/' + hoa.value + '/preview', 'post') })
}
function restore () {
  run(async () => {
    await request('/' + snapshot.value + '/' + hoa.value + '/restore', 'post', { digest: preview.value.digest, confirm: confirm.value })
    preview.value = null
    notice.value = t('ops.restored')
  })
}
</script>
