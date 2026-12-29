<template>
  <div class="my-3">
    <v-btn prepend-icon="mdi-bookshelf" variant="tonal" @click="load">{{ $t('ag.library') }}</v-btn>
    <v-dialog v-model="open" max-width="860">
      <v-card :title="$t('ag.library')">
        <v-card-text>
          <v-form v-if="form" @submit.prevent="save">
            <v-text-field v-model="form.label" :label="$t('docs.name')" required />
            <v-text-field v-model="form.category" :label="$t('docs.category')" />
            <v-select v-model="form.scope" :disabled="!!id" :items="['condo', 'organisation']" :item-title="v => $t('ag.' + v)" />
            <v-select v-model="form.majority" :label="$t('meeting.assembly.majority')" :items="majorities" :item-title="v => $t('meeting.assembly.majority_' + v)" />
            <v-textarea v-model="form.description" :label="$t('ag.text')" required />
            <v-autocomplete :model-value="null" :items="data.variables" :label="$t('ag.insert')" @update:model-value="insert" />
            <v-btn color="primary" type="submit" :loading="busy">{{ $t('form.save') }}</v-btn>
          </v-form>
          <template v-else>
            <v-btn @click="edit()">{{ $t('form.add') }}</v-btn>
            <v-select class="mt-4" :model-value="null" :label="$t('ag.copy')" :items="assembly.agenda" item-title="label" item-value="_id" return-object @update:model-value="edit($event)" />
            <v-select clearable :label="$t('docs.category')" :items="categories" v-model="category" />
            <v-card v-for="row in data.list.filter(r => !category || r.category === category)" :key="row._id" class="my-2 pa-3" variant="outlined">
              <strong>{{ row.label }}</strong> · {{ row.category }} · {{ $t('ag.' + row.scope) }} · {{ $t('meeting.assembly.majority_' + row.majority) }}
              <p class="my-3">{{ row.description }}</p>
              <v-btn v-if="assembly.state === 'draft'" color="primary" :disabled="busy" @click="add(row)">{{ $t('ag.use') }}</v-btn>
              <v-btn icon="mdi-pencil" variant="text" :title="$t('form.properties')" @click="edit(row, row._id)" />
              <v-btn icon="mdi-delete" variant="text" :disabled="busy" :title="$t('form.remove')" @click="remove(row)" />
            </v-card>
          </template>
        </v-card-text>
        <v-card-actions><v-btn @click="form ? form = null : open = false">{{ $t('ag.back') }}</v-btn></v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
<script setup>
import { computed, ref } from 'vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import { useI18n } from 'vue-i18n'
import { useCondoStore } from '@/store/condo'

const props = defineProps({ assembly: Object })
const emit = defineEmits(['changed'])
const { t } = useI18n()
const majorities = ['none', 'simple', 'absolute', 'double', ...(useCondoStore().isSCI ? ['unanimity'] : [])]
const open = ref(false)
const busy = ref(false)
const form = ref()
const id = ref()
const category = ref()
const data = ref({ list: [] })
const categories = computed(() => [...new Set(data.value.list.map(r => r.category).filter(Boolean))])
const request = (method, path, body) => ConnectorService.call(props.assembly.condo, method, '/meeting/' + path, body)
async function run (operation) {
  busy.value = true
  try { await operation() } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}
function load () {
  return run(async () => {
    data.value = await request('get', 'library')
    category.value = form.value = null
    open.value = true
  })
}
function edit (row = {}, key) {
  id.value = key
  const { label = '', description = '', majority = 'simple', scope = 'condo', category = '' } = row
  form.value = { label, description, majority, scope, category }
}
function insert (key) {
  if (key) form.value.description += ' {{' + key + '}}'
}
function save () {
  run(async () => {
    await request(id.value ? 'put' : 'post', 'library' + (id.value ? '/' + id.value : ''), form.value)
    await load()
  })
}
function remove (row) {
  if (window.confirm(t('form.remove') + ' · ' + row.label + ' ?')) run(async () => {
    await request('delete', 'library/' + row._id)
    await load()
  })
}
function add (row) {
  run(async () => {
    await request('post', 'assembly/' + props.assembly._id + '/library/' + row._id, {})
    emit('changed')
    open.value = false
  })
}
</script>
