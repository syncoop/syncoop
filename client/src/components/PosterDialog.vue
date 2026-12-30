<template>
  <v-btn v-if="!profile && !hiddenTrigger" :variant="contextual ? 'text' : 'tonal'" :size="contextual ? 'small' : 'default'" color="primary" prepend-icon="mdi-file-document-plus-outline" :loading="loading" @click="open">
    {{ $t(contextual ? 'poster.create' : 'poster.generate') }}
  </v-btn>
  <v-dialog v-model="dialog" :max-width="preview ? 960 : 760" scrollable :persistent="busy">
    <v-card v-if="form">
      <v-card-title class="d-flex align-center">
        {{ $t(preview ? 'poster.preview' : 'poster.create') }}
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" :disabled="busy" :aria-label="$t('poster.close')" @click="dialog = false" />
      </v-card-title>
      <v-card-text v-if="preview">
        <iframe :src="preview" :title="form.title" class="poster-preview" />
        <v-checkbox v-model="share" :label="$t('poster.share')" :hint="$t('poster.private')" persistent-hint density="compact" />
      </v-card-text>
      <v-card-text v-else>
        <v-row dense>
          <v-col cols="8">
            <v-select :model-value="form.kind" :items="kinds" :label="$t('poster.model')" @update:model-value="initialise" />
          </v-col>
          <v-col cols="4">
            <v-select v-model="form.format" :items="['A4', 'A3']" :label="$t('poster.format')" />
          </v-col>
          <v-col cols="12"><v-text-field v-model="form.title" maxlength="100" :label="$t('poster.title')" /></v-col>
          <v-col v-if="!hall" cols="12" sm="6"><v-text-field v-model="form.when" maxlength="160" :label="$t('poster.when')" /></v-col>
          <v-col cols="12" :sm="hall ? 12 : 6"><v-text-field v-model="form.place" maxlength="160" :label="$t('poster.place')" /></v-col>
          <v-col v-if="!hall" cols="12">
            <v-combobox v-model="form.company" :return-object="false" :items="options.companies" item-title="label" item-value="name" :label="$t('poster.company')" clearable />
          </v-col>
        </v-row>
        <div v-if="hall" class="mb-5">
          <h4>{{ $t('poster.week') }}</h4>
          <p class="text-caption mb-2">{{ $t('poster.daysHelp') }}</p>
          <div v-for="(line, index) in form.schedule" :key="index" class="d-flex align-center flex-wrap ga-2 my-2">
            <v-text-field v-model="line.label" :label="$t('poster.activity')" maxlength="65" class="poster-label" density="compact" hide-details />
            <v-btn-toggle v-model="line.days" multiple color="primary" density="compact" divided>
              <v-btn v-for="(day, i) in days" :key="day" :value="i" size="small" min-width="30" class="px-1">{{ day }}</v-btn>
            </v-btn-toggle>
            <v-btn icon="mdi-close" variant="text" size="small" :aria-label="$t('form.remove')" @click="form.schedule.splice(index, 1)" />
          </div>
          <v-btn v-if="form.schedule.length < 8" variant="text" prepend-icon="mdi-plus" size="small" @click="form.schedule.push({ label: '', days: [] })">{{ $t('poster.add') }}</v-btn>
        </div>
        <v-textarea v-model="form.message" rows="3" counter="900" maxlength="900" :label="$t('poster.message')" />
        <v-textarea v-model="form.contact" rows="2" maxlength="180" :label="$t('poster.contact')" />
        <v-select v-model="form.qr" :items="codes" :label="$t('poster.qr')" />
        <v-text-field v-if="form.qr === 'email'" v-model="form.email" type="email" maxlength="180" :label="$t('poster.email')" />
        <v-alert type="info" density="compact" variant="tonal">{{ $t('poster.help') }}</v-alert>
        <v-alert v-if="saved" type="success" density="compact" class="mt-2">{{ $t('poster.saved') }}</v-alert>
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <template v-if="preview">
          <v-btn :disabled="busy" @click="clearPreview">{{ $t('form.edit') }}</v-btn>
          <v-spacer />
          <v-btn prepend-icon="mdi-download" :href="preview" :download="form.title + '.pdf'">{{ $t('poster.download') }}</v-btn>
          <v-btn variant="flat" color="primary" :loading="busy" @click="submit('document')">{{ $t(share ? 'poster.publish' : 'poster.archive') }}</v-btn>
        </template>
        <template v-else>
          <v-btn v-if="hall" :disabled="invalid || busy" @click="submit('hall')">{{ $t('poster.remember') }}</v-btn>
          <v-spacer />
          <v-btn color="primary" variant="flat" :loading="busy" :disabled="invalid" @click="submit('preview')">{{ $t('poster.preview') }}</v-btn>
        </template>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import { profile } from '@/demo'

defineExpose({ open })
const props = defineProps({ hiddenTrigger: Boolean, matter: Object, assembly: Object, company: String })
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const contextual = computed(() => !!(props.matter || props.assembly))
const options = ref({})
const form = ref(null)
const preview = ref('')
const saved = ref(false)
const loading = ref(false)
const busy = ref(false)
const share = ref(false)
const dialog = ref(false)
const hall = computed(() => form.value?.kind === 'hall')
const kinds = computed(() => ['hall', 'works', 'water', 'visit', 'lift', 'cleaning', 'meeting', 'notice'].map(value => ({ value, title: t('poster.kinds.' + value) })))
const codes = computed(() => ['none', 'portal', 'email'].map(value => ({ value, title: t('poster.codes.' + value) })))
const days = computed(() => t('poster.days').split(' '))
const invalid = computed(() => {
  const f = form.value
  return !f.title?.trim() || (f.qr === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) ||
    (!hall.value && !f.when.trim() && !f.message.trim()) || f.schedule.some(line => line.days.length && !line.label.trim())
})
function initialise (kind) {
  const { matter, assembly } = props
  const { language, contact, email } = options.value
  const local = key => t('poster.' + key, {}, { locale: language })
  const schedule = ['waste', 'recycling', 'glass', 'clean'].map(key => ({ label: local(key), days: [] }))
  const model = { kind, title: local('kinds.' + kind), format: 'A4', qr: 'none', contact, email, schedule: [], company: '', place: '', when: '', message: '' }
  if (kind === 'hall') {
    Object.assign(model, { schedule }, options.value.hall)
    model.schedule = model.schedule.map(line => ({ ...line, days: [...line.days] }))
    model.email ||= email
  } else if (kind === 'meeting' && assembly) {
    model.when = assembly.date ? new Date(assembly.date).toLocaleString(language, { dateStyle: 'full', timeStyle: 'short' }) : ''
    model.place = assembly.place || ''
    model.message = assembly.label
  } else {
    if (matter) {
      model.place = matter.place || ''
      model.company = props.company || ''
      model.message = matter.title
    }
    if (!model.message && ['water', 'works', 'visit', 'cleaning', 'lift'].includes(kind)) model.message = local('messages.' + kind)
  }
  form.value = model
  saved.value = false
}
async function open () {
  const id = route.params.condoid
  loading.value = true
  try {
    options.value = await ConnectorService.call(id, 'get', '/posters')
    if (id !== route.params.condoid) return
    initialise(props.assembly ? 'meeting' : props.matter ? (props.matter.type === 'works' ? 'works' : 'visit') : 'hall')
    dialog.value = true
  } catch (error) {
    UIService.showRestError(error)
  } finally {
    loading.value = false
  }
}
function clearPreview () {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
  share.value = false
}
async function submit (action) {
  const id = route.params.condoid
  const poster = { ...form.value, company: form.value.company || '', schedule: form.value.schedule.filter(line => line.days.length) }
  busy.value = true
  try {
    if (action === 'preview') {
      const file = await ConnectorService.previewDocument(id, '/generators/poster', { poster })
      if (id === route.params.condoid && dialog.value) preview.value = URL.createObjectURL(file)
    } else if (action === 'hall') {
      await ConnectorService.call(id, 'put', '/posters/hall', poster)
      options.value.hall = JSON.parse(JSON.stringify(poster))
      saved.value = true
    } else {
      const result = await ConnectorService.call(id, 'post', '/generators/poster/document', { poster, share: share.value })
      if (id === route.params.condoid) {
        dialog.value = false
        router.push('/condominium/' + id + '/document/' + result.document)
      }
    }
  } catch (error) {
    UIService.showRestError(error)
  } finally {
    busy.value = false
  }
}
watch(form, () => { saved.value = false }, { deep: true })
watch(dialog, value => { if (!value) clearPreview() })
watch(() => route.fullPath, () => { dialog.value = false })
onBeforeUnmount(clearPreview)
</script>

<style scoped>
.poster-preview { width: 100%; height: 58vh; border: 0; background: #edf2f2; }
.poster-label { flex: 1 1 180px; }
</style>
