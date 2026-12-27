<template>
  <v-alert type="info" variant="tonal" class="mb-4">
    {{ $t('meeting.assembly.sheet_sign_help') }}
    <div><v-btn class="mt-2" color="primary" size="small" prepend-icon="mdi-draw" @click="open">{{ $t('meeting.assembly.sheet_sign_own') }}</v-btn></div>
    <SignaturePadDialog ref="pad" />
  </v-alert>
</template>

<script>
import SignaturePadDialog from '@/components/SignaturePadDialog.vue'

/** For a participant, on their own device. `save` sends the drawing. */
export default {
  name: 'SheetSignButton',
  components: {
    SignaturePadDialog
  },
  props: {
    name: { type: String, default: undefined },
    save: { type: Function, required: true }
  },
  emits: ['signed'],
  methods: {
    open () {
      this.$refs.pad.open({ title: this.$t('meeting.assembly.attendancesheet'), text: this.$t('meeting.assembly.sheet_sign_help'), name: this.name, save: ({ image }) => this.save(image), saved: () => this.$emit('signed') })
    }
  }
}
</script>
