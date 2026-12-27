<template>
  <div>
    <div class="signature-pad" :class="{ 'signature-disabled': disabled }">
      <canvas ref="canvas" :width="width" :height="height" role="img" :aria-label="$t('sign.pad')" @pointerdown.prevent="start" @pointermove.prevent="move" @pointerup="stop" @pointercancel="stop"></canvas>
      <span v-if="!modelValue && !drawing" class="signature-hint text-medium-emphasis">{{ $t('sign.pad') }}</span>
    </div>
    <v-btn size="small" variant="text" :disabled="disabled || !modelValue" @click="clear">{{ $t('sign.clear') }}</v-btn>
    <v-btn v-if="name" size="small" variant="text" :disabled="disabled" @click="write">{{ $t('sign.typed') }}</v-btn>
  </div>
</template>

<script>
/** Signature drawn with a finger, a pen or a mouse. The value is a PNG picture, or nothing. */
export default {
  name: 'SignaturePad',
  props: {
    modelValue: { type: String, default: undefined },
    name: { type: String, default: undefined }, // For who cannot draw
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  data: () => ({
    width: 900,
    height: 300,
    drawing: false
  }),
  methods: {
    getPoint ({ clientX, clientY }) {
      const box = this.$refs.canvas.getBoundingClientRect()
      return [(clientX - box.left) * this.width / box.width, (clientY - box.top) * this.height / box.height]
    },
    getPen () {
      const pen = this.$refs.canvas.getContext('2d')
      Object.assign(pen, { lineWidth: 5, lineCap: 'round', lineJoin: 'round', strokeStyle: '#14213d', fillStyle: '#14213d' })
      return pen
    },
    start (event) {
      if (this.disabled || this.drawing) {
        return
      }
      this.$refs.canvas.setPointerCapture(event.pointerId)
      this.drawing = event.pointerId
      this.last = this.getPoint(event)
      this.draw(this.last)
    },
    move (event) {
      if (this.drawing === event.pointerId) {
        // The points between two frames, for a smooth line
        const events = event.getCoalescedEvents?.() || []
        for (const item of events.length > 0 ? events : [event]) {
          this.draw(this.getPoint(item))
        }
      }
    },
    draw (point) {
      const pen = this.getPen()
      pen.beginPath()
      pen.moveTo(...this.last)
      pen.lineTo(...point)
      pen.stroke()
      this.last = point
    },
    stop (event) {
      if (this.drawing === event.pointerId) {
        this.drawing = false
        this.save()
      }
    },
    save () {
      this.$emit('update:modelValue', this.$refs.canvas.toDataURL('image/png'))
    },
    erase () {
      this.$refs.canvas.getContext('2d').clearRect(0, 0, this.width, this.height)
    },
    clear () {
      this.erase()
      this.$emit('update:modelValue', undefined)
    },
    write () {
      this.erase()
      const pen = this.getPen()
      let size = 110
      do {
        pen.font = 'italic ' + size + 'px "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive'
        size -= 6
      } while (size > 20 && pen.measureText(this.name).width > this.width - 80)
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      pen.fillText(this.name, this.width / 2, this.height / 2)
      this.save()
    }
  }
}
</script>
<style scoped>
.signature-pad {
  position: relative;
  max-width: 600px;
  aspect-ratio: 3;
  border: 1px solid rgb(var(--v-theme-primary));
  border-radius: 6px;
  background: white;
}

.signature-pad canvas {
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: crosshair;
}

.signature-hint {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.signature-disabled {
  opacity: 0.5;
  pointer-events: none;
}
</style>
