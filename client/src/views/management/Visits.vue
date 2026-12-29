<template>
  <div class="w-100">
    <div class="d-flex align-center mb-4">
      <h3 class="text-headline-large">{{ label('visit') }}</h3>
      <v-spacer />
      <v-btn v-if="data?.write" color="primary" prepend-icon="mdi-plus" @click="selected = { kind: 'visit', condo: store.id, date: today() }">{{ label('add') }}</v-btn>
      <v-btn icon="mdi-refresh" :aria-label="label('refresh')" variant="text" @click="refresh" />
    </div>
    <v-alert v-if="error" type="warning">{{ label('error') }}</v-alert>
    <template v-else-if="data">
      <v-list v-if="data.items.length" lines="two">
        <v-list-item v-for="visit in data.items" :key="visit._id" :title="visit.title"
          :subtitle="[when(visit.date), data.members.find(m => m.id === visit.person)?.name, visit.follow && label('follow') + ' ' + when(visit.follow)].filter(Boolean).join(' · ')"
          @click="selected = visit">
          <template #append>
            <v-chip v-if="visit.done" color="success">{{ label('done') }}</v-chip>
            <v-icon v-else-if="visit.date < today()" color="warning" :title="label('late')">mdi-clock-alert-outline</v-icon>
          </template>
        </v-list-item>
      </v-list>
      <p v-else>{{ label('empty') }}</p>
      <OfficeRecord v-if="selected" :initial="selected" :data="data" :hoa="parent._id" :building="store.id" @close="refresh" @saved="refresh" />
    </template>
    <v-progress-linear v-else indeterminate />
  </div>
</template>

<script setup>
import { inject, ref, watch } from 'vue'
import { useCondoStore } from '@/store/condo'
import api from '@/services/HOAService'
import OfficeRecord from '../HOA/OfficeRecord.vue'
import { today, useOfficeText } from '../HOA/officeText'

const { label, when } = useOfficeText()
const store = useCondoStore()
const parent = inject('parentHOA')
const data = ref()
const selected = ref()
const error = ref(false)
let request = 0

async function refresh () {
  const current = ++request
  selected.value = data.value = null
  error.value = !store.canAudit || store.isSCI
  if (error.value || !parent.value) return
  try {
    const result = await api.office(parent.value._id, '', null, store.id)
    if (current === request) data.value = result
  } catch {
    if (current === request) error.value = true
  }
}
watch([parent, () => store.id], refresh, { immediate: true })
</script>
