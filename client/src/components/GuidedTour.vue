<template>
  <v-tooltip :text="$t('tour.replay')" location="bottom">
    <template #activator="{ props: tooltip }">
      <v-btn v-bind="tooltip" class="text-medium-emphasis flex-shrink-0" variant="text" size="small"
        icon="mdi-compass-outline" :aria-label="$t('tour.replay')" aria-haspopup="dialog" @click="start" />
    </template>
  </v-tooltip>
  <dialog ref="dialog" aria-labelledby="tour-title" @cancel.prevent="close" @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)">
    <div ref="spot" class="spot" />
    <v-card ref="card" class="bubble pa-4" rounded="lg" elevation="8">
      <div aria-live="polite">
        <div class="d-flex align-center justify-space-between text-primary">
          <strong id="tour-title">{{ $t('tour.title') }}</strong>
          <span>{{ index + 1 }} / {{ steps.length }}</span>
        </div>
        <v-progress-linear class="my-3" color="primary" rounded :model-value="100 * (index + 1) / steps.length" />
        <p v-if="current" class="text-body-medium">{{ $t('tour.' + current.text) }}</p>
      </div>
      <div class="d-flex flex-wrap align-center ga-1 mt-4">
        <v-btn size="small" variant="text" @click="close">{{ $t('tour.skip') }}</v-btn>
        <v-spacer />
        <v-btn v-if="index" size="small" variant="tonal" @click="move(-1)">{{ $t('tour.back') }}</v-btn>
        <v-btn autofocus size="small" color="primary" @click="move(1)">
          {{ $t(index + 1 === steps.length ? 'tour.finish' : 'tour.next') }}
        </v-btn>
      </div>
    </v-card>
  </dialog>
</template>

<script setup>
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import UserService from '@/services/UserService'
import { profile } from '@/demo'

const props = defineProps({ tour: { type: String, required: true } })
const routes = {
  user: ['spaces', 'new-condominium', 'new-sci', 'new-owner', 'profile', 'security', 'data', 'drive', 'calendar', 'support'],
  condo: ['building', 'balance', 'details', 'task', 'finance', 'management', 'meeting', 'document', 'message', 'notification'],
  sci: ['entity', 'views', 'period', 'partners', 'details', 'rentals', 'seasonal', 'operations', 'deadlines', 'result', 'meeting', 'document'],
  rental: ['entity', 'views', 'period', 'late', 'details', 'rentals', 'seasonal', 'operations', 'document']
}
const drawer = inject('tourDrawer', () => {})
const dialog = ref(null)
const card = ref(null)
const spot = ref(null)
const index = ref(0)
const steps = ref([])
const current = computed(() => steps.value[index.value])
let started = false
let frame
let origin

function target (key) {
  const el = document.querySelector('[data-tour="' + key + '"]')
  if (!el || !el.getClientRects().length) return
  if (el.closest('.v-navigation-drawer')) return el
  const rect = el.getBoundingClientRect()
  if (rect.right > 5 && rect.left < window.innerWidth && getComputedStyle(el).visibility === 'visible') return el
}

function start () {
  steps.value = routes[props.tour].filter(target).map(key => ({
    key, text: key === 'entity' ? props.tour : key === 'details' ? props.tour + 'Details' : key
  }))
  if (!steps.value.length) return
  started = true
  origin = window.scrollY
  index.value = 0
  dialog.value.showModal()
  showStep()
}

async function showStep () {
  await nextTick()
  if (!dialog.value?.open) return
  const el = target(current.value.key)
  drawer(!!el?.closest('.v-navigation-drawer'))
  await nextTick()
  if (!dialog.value?.open) return
  el?.scrollIntoView({ block: 'center', behavior: 'instant' })
  position()
}

// Follow layout changes as the dashboard loads and as the viewport changes.
function position () {
  cancelAnimationFrame(frame)
  const rect = target(current.value.key)?.getBoundingClientRect()
  if (!rect) return close()
  const panel = card.value.$el
  const width = document.documentElement.clientWidth
  const height = window.innerHeight
  const { offsetHeight: h, offsetWidth: w } = panel
  const top = height - rect.bottom >= rect.top ? rect.bottom + 16 : rect.top - h - 16
  const left = (rect.left + rect.right - w) / 2
  Object.assign(spot.value.style, {
    left: rect.left - 4 + 'px', top: rect.top - 4 + 'px',
    width: rect.width + 8 + 'px', height: rect.height + 8 + 'px'
  })
  panel.style.left = Math.max(8, Math.min(left, width - w - 8)) + 'px'
  panel.style.top = Math.max(8, Math.min(top, height - h - 8)) + 'px'
  frame = requestAnimationFrame(position)
}

function move (delta) {
  if (index.value + delta >= steps.value.length) return close()
  index.value = Math.max(0, index.value + delta)
  showStep()
}

function close () {
  cancelAnimationFrame(frame)
  if (!dialog.value?.open) return
  dialog.value.close()
  drawer(false)
  window.scrollTo({ top: origin, behavior: 'instant' })
}

onMounted(async () => {
  if (profile) return
  const result = await UserService.visitTour(props.tour).catch(() => null)
  if (result?.first && !started && dialog.value) start()
})
onBeforeUnmount(close)
</script>

<style scoped>
dialog {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  border: none;
  padding: 0;
  background: transparent;
  overflow: hidden;
  overscroll-behavior: contain;
}
dialog::backdrop { background: transparent; }
.spot {
  position: fixed;
  border-radius: 10px;
  box-shadow: 0 0 0 3px white, 0 0 0 200vmax rgb(10 20 38 / 72%);
}
.bubble {
  position: fixed;
  width: min(390px, 100vw - 16px);
  max-height: calc(100dvh - 16px);
  overflow-y: auto;
}
</style>
