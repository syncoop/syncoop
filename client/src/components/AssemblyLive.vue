<template>
  <v-card v-if="active" variant="outlined" class="mb-4 pa-4">
    <div class="d-flex flex-wrap align-center ga-2">
      <v-chip :color="connected ? 'success' : 'warning'" prepend-icon="mdi-access-point" role="status">
        {{ $t('live.' + (connected ? live?.phase || 'waiting' : 'connecting')) }}
      </v-chip>
      <v-spacer />
      <v-btn v-if="embeddable" variant="tonal" @click="embedded = !embedded">{{ $t(embedded ? 'live.hide' : 'live.embed') }}</v-btn>
      <v-btn v-if="assembly.conference" prepend-icon="mdi-video" :href="assembly.conference" target="_blank" rel="noopener noreferrer" color="primary">{{ $t('live.join') }}</v-btn>
    </div>
    <p v-if="assembly.conference && assembly.state === 'published' && assembly.remoteDeadline" class="mt-2">{{ $t('live.until', { date: $date(assembly.remoteDeadline + 'T00:00') }) }}</p>
    <iframe v-if="embedded && embeddable" :src="assembly.conference" :title="$t('live.remote')" referrerpolicy="no-referrer"
      allow="camera; microphone; display-capture; fullscreen" style="border: 0; width: 100%; height: 45vh" class="mt-4" />
    <div v-if="current" aria-live="polite" class="my-4">
      <h3>{{ current.label }}</h3>
      <p class="text-medium-emphasis">{{ $t('meeting.assembly.majority_' + current.majority) }}</p>
      <p class="mt-2" style="white-space: pre-line">{{ current.description }}</p>
      <AssemblyAttachments :assembly="assembly" :item="current" :token="token" />
      <v-alert v-if="result" class="mt-3" variant="tonal" :type="result.adopted ? 'success' : 'info'">
        <strong>{{ $t(result.adopted ? 'meeting.assembly.adopted' : 'meeting.assembly.rejected') }}</strong>
        <div>{{ $t('live.tally', { yes: result.for.weight, no: result.against.weight, abstain: result.abstention.weight }) }}</div>
      </v-alert>
    </div>
    <slot v-if="live?.phase === 'voting'" />
    <template v-if="manager && live">
      <div v-if="live.phase === 'voting'" class="my-3">
        {{ $t('live.progress', { received: received.length, expected: expected.length }) }}
        <v-progress-linear class="my-2" rounded :model-value="100 * received.length / (expected.length || 1)" />
        <p>{{ missing }}</p>
      </div>
      <div class="d-flex flex-wrap ga-2 align-center">
        <v-select v-if="!['suspended', 'voting'].includes(live.phase)" :model-value="live.phase === 'discussion' ? current?._id : undefined" :items="available"
          item-title="label" item-value="_id" :label="$t('live.present')" style="min-width: 180px" density="compact" hide-details
          :disabled="busy || !connected" @update:model-value="send('present', $event)" />
        <v-btn v-if="live.phase === 'discussion' && current && isVotable(current)" color="primary" :disabled="busy || !connected" @click="send('open')">{{ $t('live.open') }}</v-btn>
        <v-btn v-if="live.phase === 'voting'" color="primary" :disabled="busy || !connected" @click="closing = true">{{ $t('live.close') }}</v-btn>
        <v-btn variant="tonal" :disabled="busy || !connected" @click="send(pause)">{{ $t('live.' + pause) }}</v-btn>
        <v-btn variant="text" :disabled="busy || !connected" @click="incident = true">{{ $t('live.incident') }}</v-btn>
      </div>
      <v-dialog v-model="closing" max-width="480">
        <v-card :title="$t('live.close')">
          <v-card-text>{{ current?.label }} · {{ $t('live.progress', { received: received.length, expected: expected.length }) }}<p>{{ missing }}</p></v-card-text>
          <v-card-actions>
            <v-btn @click="closing = false">{{ $t('form.no') }}</v-btn>
            <v-btn color="primary" :disabled="busy || !connected" @click="send('close')">{{ $t('live.close') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
      <v-dialog v-model="incident" max-width="520">
        <v-card :title="$t('live.incident')">
          <v-card-text><v-textarea v-model="note" :label="$t('live.note')" maxlength="1000" /></v-card-text>
          <v-card-actions><v-btn @click="incident = false">{{ $t('form.no') }}</v-btn>
            <v-btn :disabled="!note.trim() || busy || !connected" @click="send('incident')">{{ $t('form.save') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
    </template>
  </v-card>
</template>

<script setup>
import AssemblyAttachments from './AssemblyAttachments.vue'
import config from '@/config'
import { computed, ref, watch } from 'vue'
import { useAssemblyLive } from '@/composables/useAssemblyLive'
import { getName, isConfirmed, isVotable } from '@/utils/assembly'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

const props = defineProps({ assembly: Object, manager: Boolean, token: String, refresh: Function })
const emit = defineEmits(['connection'])
const embedded = ref(false)
const embeddable = computed(() => {
  const url = props.assembly.conference
  try {
    return !!url && !!config.VITE_CONFERENCE_ORIGIN && new URL(url).origin === config.VITE_CONFERENCE_ORIGIN
  } catch {
    return false
  }
})
const active = computed(() => (props.assembly.guided || props.assembly.conference) && ['published', 'opened'].includes(props.assembly.state))
const path = computed(() => props.assembly.condo + '/meeting/assembly/' + props.assembly._id + '/live')
const connected = useAssemblyLive(() => active.value && (props.token ? 'token:' + props.token : path.value + '/events'), () => props.refresh(true))
watch(connected, value => emit('connection', value), { immediate: true })
const live = computed(() => props.assembly.live)
const current = computed(() => props.assembly.agenda?.find(item => item._id === live.value?.item))
const available = computed(() => props.assembly.agenda.filter(item => item.state === 'opened' && !item.ended && !item.ballot))
const result = computed(() => current.value?.ballot?.result)
const pause = computed(() => live.value?.phase === 'suspended' ? 'resume' : 'suspend')
const expected = computed(() => props.assembly.participants.filter(p => isConfirmed(p, current.value) || (!p.left && (p.attend || p.procuration || p.correspondence))))
const received = computed(() => expected.value.filter(p => isConfirmed(p, current.value)))
const missing = computed(() => expected.value.filter(p => !isConfirmed(p, current.value)).map(p => getName(p.refs.owner)).join(', '))
const closing = ref(false)
const incident = ref(false)
const note = ref('')
const busy = ref(false)
watch(() => live.value?.revision, () => { closing.value = false })
async function send (action, item = live.value.item) {
  busy.value = true
  try {
    await CondominiumService.updateLiveAssembly(path.value, { action, item, revision: live.value.revision, note: note.value })
    if (action === 'incident') {
      incident.value = false
      note.value = ''
    }
  } catch (error) {
    UIService.showRestError(error)
    await props.refresh()
  } finally {
    busy.value = false
  }
}
</script>
