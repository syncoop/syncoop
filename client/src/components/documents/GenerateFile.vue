<template>
  <v-progress-linear v-if="busy" indeterminate />
  <iframe v-if="preview" :title="title" :src="preview" style="border:0;width:100%;height:55vh" />
  <template v-else>
    <template v-for="field in inputs" :key="field">
      <v-text-field v-if="field === 'year'" v-model.number="values.year" type="number" min="2000" max="2100" :label="t('catalog.year')" />
      <v-textarea v-else-if="field === 'text'" v-model="values.text" maxlength="4000" :label="t('catalog.text')" />
      <div v-else-if="field === 'dateRange'" class="d-flex flex-wrap ga-2">
        <v-text-field v-model="values.dateRange.from" type="date" :label="t('accounting.fromdate')" />
        <v-text-field v-model="values.dateRange.to" type="date" :min="values.dateRange.from" :label="t('accounting.todate')" />
      </div>
      <v-autocomplete v-else v-model="values[field]" :items="options[field] || []" :disabled="busy || (field === 'period' && !values.lease)" :label="t('catalog.' + field)" @update:model-value="change(field, $event)" />
    </template>
    <v-alert v-if="values.lease && inputs.includes('period') && !busy && !options.period?.length" type="info" variant="tonal">{{ t('catalog.unavailable') }}</v-alert>
    <p v-else-if="!capabilities.preview && generator.category === 'rental'">{{ t('catalog.direct') }}</p>
  </template>
  <v-checkbox v-if="capabilities.share && (preview || !capabilities.preview)" v-model="share" :disabled="busy" :label="t('catalog.share')" hide-details />
  <div class="d-flex flex-wrap justify-end ga-2 mt-4">
    <template v-if="preview">
      <v-btn variant="text" :disabled="busy" @click="reset">{{ t('catalog.back') }}</v-btn>
      <v-btn :href="preview" :download="title + '.pdf'" variant="tonal">{{ t('poster.download') }}</v-btn>
    </template>
    <v-btn v-if="existing" color="primary" @click="open(existing)">{{ t('catalog.open') }}</v-btn>
    <v-btn v-else-if="capabilities.preview && !preview" color="primary" :disabled="!ready" :loading="busy" @click="run(render)">{{ t('poster.preview') }}</v-btn>
    <v-btn v-else-if="capabilities.archive" color="primary" :disabled="!ready" :loading="busy" @click="run(save)">{{ t(share ? 'catalog.publish' : 'catalog.private') }}</v-btn>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

const props = defineProps({ generator: Object, title: String })
const emit = defineEmits(['busy', 'created'])
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const id = route.params.condoid
const { inputs, capabilities } = props.generator
const path = '/generators/' + props.generator.id
const busy = ref(false)
const preview = ref('')
const share = ref(false)
const options = ref({})
const values = ref({})
const existing = computed(() => options.value.period?.find(row => row.value === values.value.period)?.document)
const ready = computed(() => inputs.every(field => {
  const value = values.value[field]
  if (field === 'year') return Number.isInteger(value) && value >= 2000 && value <= 2100
  if (field === 'dateRange') return value?.from && value.from <= value.to
  if (field === 'text') return !!value?.trim()
  return !!value
}))

async function run (action) {
  busy.value = true
  emit('busy', true)
  try {
    await action()
  } catch (error) {
    UIService.showRestError(error)
  } finally {
    busy.value = false
    emit('busy', false)
  }
}

async function load (field, lease) {
  const rows = await ConnectorService.call(id, 'get', path + '/options/' + field, undefined, { lease })
  options.value[field] = rows
  if (field === 'exercise' || field === 'period') values.value[field] = rows[0]?.value
}

function change (field, value) {
  if (field !== 'lease' || !inputs.includes('period')) return
  options.value.period = []
  delete values.value.period
  if (value) run(() => load('period', value))
}

if (inputs.includes('dateRange')) values.value.dateRange = {}
if (inputs.includes('year')) values.value.year = new Date().getFullYear() - 1
onMounted(() => run(() => Promise.all(inputs.filter(key => !['text', 'dateRange', 'year', 'period'].includes(key)).map(key => load(key)))))

let active = true
function reset () {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
  share.value = false
}
onBeforeUnmount(() => {
  active = false
  reset()
})

const body = () => ({ ...values.value, ...(inputs.includes('text') && { text: values.value.text.trim() }) })

async function render () {
  const file = await ConnectorService.previewDocument(id, path, body())
  if (active) preview.value = URL.createObjectURL(file)
}

function open (doc) {
  if (active && id === route.params.condoid) router.push('/condominium/' + id + '/document/' + doc)
}

async function save () {
  const result = await ConnectorService.call(id, 'post', path + '/document', { ...body(), share: share.value })
  open(result.document)
  emit('created')
}
</script>
