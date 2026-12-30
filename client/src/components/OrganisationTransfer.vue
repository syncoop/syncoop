<template>
  <section v-if="ready && (entity ? source : owned.length)" class="mt-5">
    <v-expansion-panels v-model="panel">
      <v-expansion-panel :title="$t(entity ? 'hoa.move' : 'hoa.transfers') + (rows.length ? ' (' + rows.length + ')' : '')">
        <v-expansion-panel-text>
          <template v-if="!entity">
            <p>{{ $t('hoa.receive') }}</p>
            <div v-for="hoa in owned" :key="hoa._id">{{ hoa.name }} · <code>{{ hoa._id }}</code></div>
          </template>
          <template v-else-if="!rows.length">
            <v-select v-model="selection" class="mt-3" :items="choices" :label="$t('hoa.destination')" :disabled="busy" />
            <v-text-field v-if="selection === 'external'" v-model.trim="manual" :label="$t('hoa.identifier')" :hint="$t('hoa.find_identifier')" persistent-hint :disabled="busy" />
            <template v-if="valid">
              <p>{{ entity.name }} · {{ source.name }} → {{ label(target) }}</p>
              <v-alert type="warning" variant="tonal" class="my-3">{{ $t('hoa.warning') }} {{ $t(immediate ? 'hoa.immediate' : 'hoa.pending') }}</v-alert>
              <v-btn color="primary" :loading="busy" @click="submit()">{{ $t(immediate ? 'hoa.confirm' : 'hoa.request') }}</v-btn>
            </template>
          </template>
          <div v-for="row in rows" :key="row._id" class="mt-4">
            <strong>{{ row.name }}</strong> · {{ row.from }} → {{ label(row.target) }}
            <template v-if="owns(row.source)">
              <p>{{ $t('hoa.pending') }}</p>
              <v-btn variant="text" :disabled="busy" @click="submit(row, 'cancelled')">{{ $t('hoa.cancel') }}</v-btn>
            </template>
            <template v-else>
              <v-alert type="warning" variant="tonal" class="my-3">{{ $t('hoa.warning') }}</v-alert>
              <v-btn color="primary" :disabled="busy" @click="submit(row, 'accepted')">{{ $t('hoa.accept') }}</v-btn>
              <v-btn variant="text" :disabled="busy" @click="submit(row, 'declined')">{{ $t('hoa.decline') }}</v-btn>
            </template>
          </div>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import HOAService from '@/services/HOAService'
import UIService from '@/services/UIService'
import { useAuthStore } from '@/store/auth'

const props = defineProps({ entity: Object, organisations: Array })
const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const owned = ref([])
const rows = ref([])
const panel = ref()
const ready = ref(false)
const busy = ref(false)
const selection = ref(null)
const manual = ref('')
const owns = id => owned.value.find(hoa => hoa._id === id)
const label = id => owns(id)?.name || id
const source = computed(() => owns(props.entity?.hoa))
const target = computed(() => selection.value === 'external' ? manual.value.toLowerCase() : selection.value)
const valid = computed(() => /^[a-f0-9]{24}$/.test(target.value) && target.value !== props.entity.hoa)
const immediate = computed(() => !!owns(target.value))
const choices = computed(() => [
  ...owned.value.filter(hoa => hoa !== source.value).map(hoa => ({ title: hoa.name + ' · ' + hoa._id, value: hoa._id })),
  { title: t('hoa.external'), value: 'external' }
])

async function refresh () {
  const pending = await HOAService.transfers()
  rows.value = pending.filter(row => !props.entity || row.condo === props.entity._id)
  if (rows.value.length) panel.value = 0
}

onMounted(async () => {
  try {
    const list = props.organisations || (await HOAService.getHOAs()).hoas
    owned.value = list.filter(hoa => hoa.owner === auth.user._id)
    if (owned.value.length) await refresh()
    ready.value = true
  } catch (error) {
    UIService.showRestError(error, t('error.dataloading'))
  }
})

async function submit (row, state) {
  if (busy.value) return
  busy.value = true
  try {
    const result = row
      ? await HOAService.decideTransfer(state === 'cancelled' ? row.source : row.target, row._id, state)
      : await HOAService.transfer(props.entity.hoa, props.entity._id, target.value)
    if (result.state === 'accepted') {
      window.location.replace(router.resolve('/user/dashboard').href)
    } else {
      await refresh()
    }
  } catch (error) {
    UIService.showRestError(error, t('hoa.invalid'))
  } finally {
    busy.value = false
  }
}
</script>
