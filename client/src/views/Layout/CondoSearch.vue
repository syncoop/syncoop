<template>
  <v-menu v-model="open" location="bottom end" :close-on-content-click="false"
    width="460" max-width="calc(100vw - 24px)" @after-enter="field?.focus()">
    <template #activator="{ props }">
      <v-btn v-bind="props" icon="mdi-magnify" :aria-label="$t('menu.find')" :title="$t('menu.find')" />
    </template>
    <v-card>
      <v-text-field ref="field" v-model="query" autofocus clearable hide-details
        variant="solo" flat prepend-inner-icon="mdi-magnify" :label="$t('menu.find')"
        :loading="loading" @keydown.enter.prevent="selectFirst" @keydown.esc="open = false" />
      <v-divider />
      <div aria-live="polite" class="text-body-small">
        <div v-if="!ready" class="pa-3">{{ $t('menu.minQuery') }}</div>
        <div v-else-if="loading" class="pa-3">{{ $t('form.loading') }}</div>
        <div v-else-if="failed" class="pa-3 text-warning">{{ $t('menu.partial') }}</div>
        <div v-else-if="!results.length" class="pa-3">{{ $t('menu.noMatches') }}</div>
      </div>
      <v-list v-if="results.length" density="compact" max-height="50vh" class="overflow-y-auto">
        <v-list-item v-for="item in results" :key="item.to" :to="item.to"
          :prepend-icon="item.icon" :title="item.title" :subtitle="item.subtitle" @click="open = false" />
      </v-list>
    </v-card>
  </v-menu>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useCondoStore } from '@/store/condo'
import api from '@/services/CondominiumService'
import sci from '@/services/SCIService'
import { getTenantName } from '@/utils/sci'
import { tagsOf } from '@/utils/documentTags'

const condo = useCondoStore()
const router = useRouter()
const { t } = useI18n()
const open = ref(false)
const field = ref(null)
const query = ref('')
const loading = ref(false)
const failed = ref(false)
const records = ref([])
const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const term = computed(() => normalize(query.value || ''))
const ready = computed(() => term.value.length >= 2)

async function loadRecords () {
  const id = condo.id
  function record (path, icon, category, title, detail) {
    const subtitle = [t(category), detail].filter(Boolean).join(' · ')
    return {
      to: '/condominium/' + id + '/' + path,
      icon, title, subtitle, text: normalize([title, subtitle].join(' '))
    }
  }
  const sources = [
    api.getDocuments(id).then(docs => docs.map(doc =>
      record('document/' + doc._id, 'mdi-file-document-outline', 'menu.documents', doc.name,
        [t('docs.categories.' + doc.category), ...tagsOf(doc)].join(' · ')))),
    api.getTasks(id).then(({ tasks }) => tasks.map(task =>
      record('task?task=' + task._id, 'mdi-checkbox-marked-outline', 'menu.tasks', task.label, task.note)))
  ]
  if (!condo.isOwner) {
    sources.push(api.getAssemblies(id).then(items => items.map(item =>
      record('meeting/' + item._id, 'mdi-gavel', 'menu.meetings', item.label, item.date?.slice(0, 10)))))
  }
  if (condo.isSCI) {
    sources.push(Promise.all([sci.get(id, '/leases'), sci.get(id, '/properties')]).then(([leases, properties]) => {
      const labels = new Map(properties.map(p => [p._id, p.label]))
      return leases.map(lease => record('lease/' + lease._id, 'mdi-home-account', 'sci.rentals',
        getTenantName(lease), labels.get(lease.property)))
    }))
  } else if (condo.hasWritePermission) {
    sources.push(api.getExpenses(id).then(items => items.map(item =>
      record('expense/' + item._id, 'mdi-receipt', 'menu.expenses', item.label, item.fromdate?.slice(0, 10)))))
  }
  return Promise.allSettled(sources)
}

// Fetch once per opening, only after the user starts searching.
let pending
watch(open, visible => {
  if (!visible) {
    pending = null
    query.value = ''
    records.value = []
    failed.value = false
    loading.value = false
  }
})
watch(ready, async enough => {
  if (!open.value || !enough || pending) return
  loading.value = true
  const request = loadRecords()
  pending = request
  const groups = await request
  if (pending !== request) return
  failed.value = groups.some(group => group.status === 'rejected')
  records.value = groups.flatMap(group => group.value || [])
  loading.value = false
})

const results = computed(() => {
  if (!ready.value) return []
  const words = term.value.split(/\s+/)
  return records.value.filter(item => words.every(word => item.text.includes(word)))
    .sort((a, b) => Number(b.text.startsWith(term.value)) - Number(a.text.startsWith(term.value)))
})

function selectFirst () {
  if (!results.value.length) return
  router.push(results.value[0].to)
  open.value = false
}
</script>
