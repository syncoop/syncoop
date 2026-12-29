<template>
  <div class="py-4">
    <v-btn v-if="!readonly" color="primary" @click="editing = !editing">{{ $t('ag.record') }}</v-btn>
    <v-form v-if="editing" class="my-4" @submit.prevent="save">
      <v-select v-model="type" :items="types" :item-title="v => $t('ag.' + v)" @update:model-value="form = {}" />
      <v-text-field v-model="form.start" type="date" :label="$t('ag.start')" required />
      <template v-if="['manager', 'member', 'chair'].includes(type)">
        <v-text-field v-model="form.name" :label="$t('docs.name')" required />
        <v-text-field v-model="form.end" type="date" :label="$t('ag.end')" :min="form.start" required />
      </template>
      <v-text-field v-if="['competition', 'consultation', 'manager'].includes(type)" v-model.number="form.amount" type="number" step="0.01" min="0" :label="$t('ag.amount')" :required="type !== 'manager'" />
      <v-checkbox v-if="type === 'video'" v-model="form.enabled" :label="$t('ag.authorized')" />
      <v-text-field v-model="form.note" :label="$t('ag.note')" />
      <v-btn type="submit" :loading="busy" color="primary">{{ $t('form.save') }}</v-btn>
    </v-form>
    <section v-for="group in ['current', 'history']" :key="group">
      <h3 class="mt-4">{{ $t('ag.' + group) }}</h3>
      <v-list>
        <v-list-item v-for="r in data[group]" :key="r._id" :to="r.assembly ? '/condominium/' + condoid + '/meeting/' + r.assembly : undefined">
          <strong>{{ $t('ag.' + r.type) }} · {{ r.name || r.label }}</strong>
          <span v-if="r.amount != null"> · {{ r.amount }} €</span>
          <span v-if="r.type === 'video'"> · {{ $t(r.enabled ? 'form.yes' : 'form.no') }}</span>
          <div>{{ $date(r.start) }} <span v-if="r.end"> – {{ $date(r.end) }}</span> {{ r.note }}</div>
          <v-chip v-if="group === 'current' && r.end && Date.parse(r.end) - Date.parse(data.today) <= 90 * 86400000" color="warning">{{ $t('ag.expiring') }}</v-chip>
        </v-list-item>
      </v-list>
    </section>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'

const props = defineProps({ condoid: String, readonly: Boolean })
const types = ['manager', 'member', 'chair', 'consultation', 'competition', 'video']
const type = ref('manager')
const form = ref({})
const editing = ref(false)
const busy = ref(false)
const data = ref({})
const request = (method, body) => ConnectorService.call(props.condoid, method, '/meeting/governance', body)
async function load () { data.value = await request('get') }
onMounted(() => load().catch(UIService.showRestError))
async function save () {
  busy.value = true
  try {
    const body = { ...form.value, type: type.value }
    if (body.amount === '') delete body.amount
    if (body.type === 'video') body.enabled = !!body.enabled
    await request('post', body)
    editing.value = false
    form.value = {}
    await load()
  } catch (error) { UIService.showRestError(error) } finally { busy.value = false }
}
</script>
