<template>
  <template v-if="store.hasWritePermission && !profile">
    <template v-if="launcher">
      <v-menu>
        <template #activator="{ props: button }">
          <v-btn v-bind="button" color="primary" variant="tonal" prepend-icon="mdi-file-document-plus-outline" append-icon="mdi-menu-down">{{ $t('poster.generate') }}</v-btn>
        </template>
        <v-list>
          <v-list-item prepend-icon="mdi-bulletin-board" :title="$t('poster.create')" @click="poster.open()" />
          <v-list-item prepend-icon="mdi-book-open-page-variant-outline" :title="$t('booklet.welcome')" @click="open('welcome')" />
          <v-list-item v-if="!store.isSCI" prepend-icon="mdi-chart-box-outline" :title="$t('booklet.report')" @click="open('public')" />
        </v-list>
      </v-menu>
      <PosterDialog ref="poster" hidden-trigger />
    </template>
    <v-btn v-else variant="text" color="primary" size="small" prepend-icon="mdi-book-open-page-variant-outline" @click="open('welcome')">{{ $t('booklet.welcome') }}</v-btn>
    <v-dialog v-model="dialog" :max-width="preview ? 960 : 680" :persistent="busy" scrollable>
      <v-card>
        <v-card-title class="d-flex align-center text-wrap">
          {{ title }}
          <v-spacer />
          <v-btn icon="mdi-close" variant="text" :disabled="busy" :aria-label="$t('poster.close')" @click="dialog = false" />
        </v-card-title>
        <v-card-text v-if="preview">
          <iframe :src="preview" :title="title" class="booklet-preview" />
          <p class="text-body-2 mt-2">{{ $t('booklet.private') }}</p>
        </v-card-text>
        <v-card-text v-else-if="welcome">
          <v-alert v-if="!people.length && !busy" type="info" variant="tonal">{{ $t('booklet.empty') }}</v-alert>
          <template v-else>
            <v-autocomplete v-model="form.person" :label="$t('booklet.recipient')" :items="people" item-title="label" item-value="key" />
            <p v-if="recipient" class="text-body-2 mb-4">{{ $t('booklet.help.' + recipient.group) }}</p>
            <v-textarea v-model="form.contact" :label="$t('poster.contact')" rows="2" maxlength="300" />
            <v-textarea v-model="form.message" :label="$t('poster.message')" rows="4" maxlength="1400" counter />
            <v-autocomplete v-model="form.attachments" :items="documents" item-title="name" item-value="_id" multiple chips closable-chips
              :label="$t('booklet.files')" :hint="$t('booklet.filesHelp')" persistent-hint />
          </template>
        </v-card-text>
        <v-card-text v-else>
          <v-radio-group v-model="form.kind">
            <v-radio value="public" :label="$t('booklet.public')" color="primary" />
            <p class="text-body-2 ms-10 mb-4">{{ $t('booklet.publicHelp') }}</p>
            <v-radio value="internal" :label="$t('booklet.internal')" color="primary" />
            <p class="text-body-2 ms-10">{{ $t('booklet.internalHelp') }}</p>
          </v-radio-group>
          <v-alert type="info" variant="tonal" density="compact">{{ $t('booklet.note') }}</v-alert>
        </v-card-text>
        <v-card-actions class="flex-wrap">
          <template v-if="preview">
            <v-btn :disabled="busy" @click="clearPreview">{{ $t('form.edit') }}</v-btn>
            <v-spacer />
            <v-btn :href="preview" :download="filename + '.pdf'" prepend-icon="mdi-download">{{ $t('poster.download') }}</v-btn>
            <v-btn :loading="busy" variant="flat" color="primary" @click="submit(true)">{{ $t('poster.archive') }}</v-btn>
          </template>
          <template v-else>
            <v-spacer />
            <v-btn :loading="busy" :disabled="welcome && (!recipient || form.attachments.length > 8)" variant="flat" color="primary" @click="submit(false)">{{ $t('poster.preview') }}</v-btn>
          </template>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </template>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useCondoStore } from '@/store/condo'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import PosterDialog from './PosterDialog.vue'
import { profile } from '@/demo'

const props = defineProps({ launcher: Boolean, owner: String, lease: String })
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useCondoStore()
const poster = ref(null)
const busy = ref(false)
const dialog = ref(false)
const preview = ref('')
const form = ref({})
const people = ref([])
const defaults = ref({})
const documents = ref([])
const welcome = computed(() => form.value.kind === 'welcome')
const title = computed(() => t(welcome.value ? 'booklet.welcome' : 'booklet.report'))
const recipient = computed(() => people.value.find(p => p.key === form.value.person))
const filename = computed(() => welcome.value ? title.value : title.value + ' - ' + t('booklet.' + form.value.kind))

async function open (kind) {
  const id = route.params.condoid
  form.value = { kind }
  if (kind === 'welcome') {
    busy.value = true
    try {
      const options = await ConnectorService.call(id, 'post', '/booklets/options', {})
      if (id !== route.params.condoid) return
      people.value = options.people.filter(p => props.launcher || (props.owner && p.owner === props.owner) || (props.lease && p.lease === props.lease))
        .map(p => ({ ...p, label: [p.name, t('booklet.roles.' + p.group), p.property].filter(Boolean).join(' · ') }))
      defaults.value = { contact: options.contact, message: options.message }
      documents.value = options.documents
      form.value = { kind, person: people.value.length === 1 ? people.value[0].key : undefined, contact: options.contact, message: options.message, attachments: [] }
    } catch (error) {
      UIService.showRestError(error)
      return
    } finally {
      busy.value = false
    }
  }
  dialog.value = true
}
function clearPreview () {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
}
async function submit (save) {
  const id = route.params.condoid
  busy.value = true
  try {
    if (save) {
      const result = await ConnectorService.call(id, 'post', '/booklets/document', form.value)
      if (id === route.params.condoid) {
        dialog.value = false
        router.push('/condominium/' + id + '/document/' + result.document)
      }
    } else {
      const file = await ConnectorService.previewDocument(id, '/booklets', form.value)
      if (dialog.value && id === route.params.condoid) preview.value = URL.createObjectURL(file)
    }
  } catch (error) {
    UIService.showRestError(error)
  } finally {
    busy.value = false
  }
}
watch(dialog, shown => { if (!shown) clearPreview() })
watch(() => route.fullPath, () => { dialog.value = false })
watch(() => form.value.person, (person, previous) => {
  if (welcome.value && previous && person !== previous) {
    form.value.attachments = []
    form.value.message = defaults.value.message
    form.value.contact = defaults.value.contact
  }
})
onBeforeUnmount(clearPreview)
</script>

<style scoped>
.booklet-preview { width: 100%; height: 58vh; border: 0; background: #edf2f2; }
</style>
