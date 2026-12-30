<template>
  <template v-if="store.hasWritePermission && !profile">
    <v-btn color="primary" variant="tonal" prepend-icon="mdi-file-document-plus-outline" :loading="loading" @click="show">{{ shortcut ? t(shortcut + '.create') : t('poster.generate') }}</v-btn>
    <PosterDialog ref="poster" hidden-trigger />
    <BookletDialog ref="booklet" launcher />
    <v-dialog v-model="visible" scrollable :persistent="busy" :max-width="selected ? 920 : 720">
      <v-card>
        <v-card-title class="d-flex align-center text-wrap">
          <v-btn v-if="selected && !shortcut" icon="mdi-arrow-left" variant="text" :disabled="busy" :aria-label="t('catalog.back')" @click="selected = null" />
          {{ selected ? title(selected) : t('poster.generate') }}
          <v-spacer />
          <v-btn variant="text" icon="mdi-close" :aria-label="t('poster.close')" :disabled="busy" @click="visible = false" />
        </v-card-title>
        <v-text-field v-if="!selected" v-model="search" class="mx-5 mb-2 flex-grow-0" prepend-inner-icon="mdi-magnify" :label="t('catalog.search')" clearable hide-details />
        <v-card-text v-if="visible">
          <v-list v-if="!selected" density="compact">
            <template v-for="group in groups" :key="group.id">
              <v-list-subheader>{{ group.title }}</v-list-subheader>
              <v-list-item v-for="item in group.items" :key="item.id" :title="title(item)" :subtitle="hint(item)" :prepend-icon="item.icon" append-icon="mdi-chevron-right" @click="select(item)" />
            </template>
            <v-list-item v-if="!groups.length" :title="t('catalog.empty')" />
          </v-list>
          <Letters v-else-if="selected.editor === 'letters'" @created="emit('created')" />
          <GenerateFile v-else :key="selected.id" :generator="selected" :title="title(selected)" @busy="busy = $event" @created="emit('created'); visible = false" />
        </v-card-text>
      </v-card>
    </v-dialog>
  </template>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useCondoStore } from '@/store/condo'
import { profile } from '@/demo'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import PosterDialog from '../PosterDialog.vue'
import BookletDialog from '../BookletDialog.vue'
import Letters from '@/views/management/Letters.vue'
import GenerateFile from './GenerateFile.vue'

const props = defineProps({ shortcut: String })
const emit = defineEmits(['created'])
const store = useCondoStore()
const route = useRoute()
const { t, locale, te } = useI18n()
const poster = ref(null)
const booklet = ref(null)
const visible = ref(false)
const busy = ref(false)
const loading = ref(false)
const search = ref('')
const selected = ref(null)
const items = ref([])
const local = labels => labels?.[locale.value.split('-')[0]] || labels?.en
const title = item => local(item.title) || t('catalog.' + item.label)
const hint = item => local(item.hint) || (item.label ? t('catalog.' + item.label + 'Hint') : '')
const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ')
const groups = computed(() => {
  const words = normalize(search.value || '').split(' ')
  const result = new Map()
  for (const item of items.value) {
    const id = item.category
    const name = local(item.categoryTitle) || (te('catalog.' + id) ? t('catalog.' + id) : id)
    const text = normalize([name, title(item), hint(item)].join(' '))
    if (!words.every(word => text.includes(word))) continue
    if (!result.has(id)) result.set(id, { id, title: name, items: [] })
    result.get(id).items.push(item)
  }
  return [...result.values()]
})

watch(() => route.params.condoid, () => {
  visible.value = busy.value = false
})

async function show () {
  const id = route.params.condoid
  loading.value = true
  try {
    const entries = await ConnectorService.call(id, 'get', '/generators')
    if (id !== route.params.condoid) return
    items.value = entries
    search.value = ''
    selected.value = entries.find(item => item.id === props.shortcut)
    visible.value = true
  } catch (error) {
    UIService.showRestError(error)
  } finally {
    loading.value = false
  }
}

function select (item) {
  if (item.editor === 'poster' || item.editor === 'booklet') {
    visible.value = false
    if (item.editor === 'poster') poster.value.open()
    else booklet.value.open(item.id)
  } else selected.value = item
}
</script>
