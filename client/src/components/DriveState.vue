<template>
  <div class="mt-3">
    <p>{{ $t(kind + '.copied', state) }}<template v-if="state.waiting > 0">, {{ $t('drive.waiting', state) }}</template><template v-if="state.failed > 0">, {{ $t('drive.failed', state) }}</template></p>
    <p v-if="state.done" class="text-medium-emphasis">{{ $t(kind + '.done', { date: $datetime(state.done) }) }}</p>
    <v-alert v-if="state.error" type="error" variant="tonal" density="compact" class="mt-2">{{ $te('error.codes.' + state.error) ? $t('error.codes.' + state.error) : $t('error.codes.' + (kind === 'drive' ? 'drive_failed' : 'calendar_failed')) }}</v-alert>
    <v-btn class="mt-2" variant="tonal" size="small" :prepend-icon="kind === 'drive' ? 'mdi-cloud-upload' : 'mdi-calendar-sync'" :loading="sending" @click="copy">{{ $t(kind + '.now') }}</v-btn>
  </div>
</template>

<script>
import UIService from '@/services/UIService'

/** What was copied to a drive, or to a calendar. */
export default {
  name: 'DriveState',
  props: {
    state: { type: Object, required: true },
    kind: { type: String, default: 'drive' },
    run: { type: Function, required: true }
  },
  emits: ['change'],
  data: () => ({
    sending: false
  }),
  methods: {
    async copy () {
      this.sending = true
      try {
        this.$emit('change', await this.run())
      } catch (error) {
        UIService.showRestError(error)
      }
      this.sending = false
    }
  }
}
</script>
