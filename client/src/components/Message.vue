<template>
  <section class="conversation">
    <div class="d-flex align-center justify-space-between mb-3">
      <v-btn variant="text" size="small" prepend-icon="mdi-arrow-left" @click="$emit('back', !!last?.foruser)">{{ $t('message.back') }}</v-btn>
      <v-btn icon="mdi-refresh" variant="text" :disabled="busy" :aria-label="$t('message.refresh')" @click="load()" />
    </div>
    <v-progress-linear v-if="busy" indeterminate />
    <p v-if="!last && !busy">{{ $t('message.missing') }}</p>
    <template v-if="last">
      <h2 class="text-headline-small text-break">{{ last.subject }}</h2>
      <div class="d-flex flex-wrap align-center ga-2 my-3">
        <v-chip size="small" :prepend-icon="last.foruser ? 'mdi-lock-outline' : 'mdi-account-group-outline'">
          {{ last.foruser ? $t('message.private') : $t('message.global') }}
        </v-chip>
        <strong>{{ peerName }}</strong>
        <span v-if="property">· {{ property }}</span>
      </div>
      <div ref="history" class="history border rounded-lg pa-3" role="log">
        <div v-if="more" class="text-center">
          <v-btn variant="text" size="small" :disabled="busy" @click="load(true)">{{ $t('message.older') }}</v-btn>
        </div>
        <article v-for="row in rows" :id="row._id" :key="row._id" class="bubble my-3 px-4 py-2 rounded-lg text-break"
          :class="[mine(row) ? 'ml-auto own' : 'bg-surface border', { target: row._id === anchor }]">
          <div class="d-flex align-center flex-wrap ga-2">
            <strong>{{ mine(row) ? $t('message.me') : row.sender || $t('message.member') }}</strong>
            <time class="text-body-small text-medium-emphasis">{{ $datetime(row.created) }}</time>
            <v-btn v-if="mine(row)" variant="text" size="x-small" icon="mdi-delete-outline" :disabled="busy" :aria-label="$t('form.delete.title')" @click="remove(row)" />
          </div>
          <p class="py-1" style="white-space: pre-wrap">{{ row.text }}</p>
          <v-btn v-if="row.attachment" variant="text" size="small" prepend-icon="mdi-download" @click="api.messageAttachment(row).catch(UIService.showRestError)">{{ $t('message.file') }}</v-btn>
        </article>
      </div>
      <form v-if="canReply" class="mt-4" @submit.prevent="reply">
        <v-textarea v-model="draft" :disabled="sending" rows="2" auto-grow max-rows="8" variant="outlined"
          :label="peer ? $t('message.reply') + ' · ' + peerName : $t('message.replyAll')" hide-details
          @keydown.ctrl.enter.prevent="reply" @keydown.meta.enter.prevent="reply" />
        <v-file-input v-model="file" density="compact" class="mt-2" :disabled="sending" accept="image/jpeg,application/pdf" hide-details :label="$t('message.file')" />
        <div class="d-flex justify-end mt-2">
          <v-btn color="primary" type="submit" prepend-icon="mdi-send-outline" :disabled="busy || !draft.trim()" :loading="sending">
            {{ peer ? $t('message.reply') : $t('message.replyAll') }}
          </v-btn>
        </div>
      </form>
      <p v-else class="mt-3">{{ $t('message.readonly') }}</p>
      <div v-if="canParticipate && !last.foruser && !mine(last)" class="mt-3">
        <v-btn class="direct" variant="tonal" prepend-icon="mdi-lock-outline" @click="direct.showDialog(last.subject)">
          {{ $t('message.direct') }} · {{ last.sender || $t('message.member') }}
        </v-btn>
        <SendMessageDialog ref="direct" :condoid="condo" :userid="last.fromuser" />
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/store/auth'
import api from '@/services/CondominiumService'
import SendMessageDialog from './form/SendMessageDialog.vue'
import UIService from '@/services/UIService'

const props = defineProps({ condo: String, thread: String, property: String, anchor: String })
defineEmits(['back'])
const { t } = useI18n()
const auth = useAuthStore()
const history = ref()
const rows = ref([])
const more = ref(false)
const busy = ref(false)
const sending = ref(false)
const file = ref()
const draft = ref('')
const direct = ref()
const canParticipate = ref(false)
const canReply = ref(false)
const last = computed(() => rows.value.at(-1))
const mine = row => row.fromuser === auth.user._id
const peer = computed(() => last.value?.foruser && (mine(last.value) ? last.value.foruser : last.value.fromuser))
const peerName = computed(() => !peer.value ? t('message.everyone') :
  (mine(last.value) ? last.value.recipient : last.value.sender) || t('message.member'))

async function load (older = false, focus) {
  busy.value = true
  try {
    const page = await api.conversation(props.condo, props.thread, older ? rows.value[0]._id : undefined)
    const previous = history.value?.scrollHeight || 0
    rows.value = older ? [...page.rows, ...rows.value] : page.rows
    more.value = page.more
    canParticipate.value = page.canParticipate
    canReply.value = page.canReply
    await nextTick()
    const box = history.value
    if (!box) return
    const target = focus && document.getElementById(focus)
    if (target && box.contains(target)) box.scrollTop = target.offsetTop
    else if (older) box.scrollTop += box.scrollHeight - previous
    else box.scrollTop = box.scrollHeight
  } catch (error) {
    UIService.showRestError(error)
  } finally { busy.value = false }
}
async function reply () {
  if (busy.value || !canReply.value || !draft.value.trim()) return
  sending.value = busy.value = true
  try {
    await api.sendMessage(props.condo, { thread: props.thread, text: draft.value.trim() }, peer.value, file.value)
    file.value = null
    draft.value = ''
    await load()
  } catch (error) {
    UIService.showRestError(error)
  } finally { sending.value = busy.value = false }
}
async function remove (row) {
  if (!window.confirm(t('message.remove'))) return
  busy.value = true
  try {
    await api.deleteMessage(props.condo, row._id)
    rows.value = rows.value.filter(item => item._id !== row._id)
    if (!rows.value.length && more.value) await load()
  } catch (error) {
    UIService.showRestError(error)
  } finally { busy.value = false }
}
onMounted(() => load(false, props.anchor))
</script>

<style scoped>
.conversation { max-width: 960px; margin: auto; }
.history { position: relative; max-height: 52vh; overflow-y: auto; background: rgba(var(--v-theme-on-surface), .025); overflow-anchor: none; }
.bubble { width: fit-content; max-width: 88%; }
.own { background: rgba(var(--v-theme-primary), .12); }
.direct { max-width: 100%; height: auto; min-height: 36px; white-space: normal; overflow-wrap: anywhere; }
.direct :deep(.v-btn__content) { min-width: 0; }
.target { outline: 2px solid rgb(var(--v-theme-primary)); }
</style>
