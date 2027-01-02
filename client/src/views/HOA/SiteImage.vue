<template>
  <div class="d-flex flex-wrap ga-2 align-center">
    <img v-if="model" :src="model" :alt="label" width="100" height="64" style="object-fit:contain">
    <v-btn tag="label" variant="tonal" :disabled="busy">{{ label }}
      <input hidden type="file" accept="image/jpeg,image/png,image/webp" @change="pick">
    </v-btn>
    <v-btn v-if="model" variant="text" size="small" :disabled="busy" @click="model = undefined">{{ tr('Retirer', 'Remove') }}</v-btn>
    <span v-if="error" class="text-error">{{ tr('Choisissez une image JPEG, PNG ou WebP de moins de 10 Mo.', 'Choose a JPEG, PNG or WebP under 10 MB.') }}</span>
  </div>
</template>
<script setup>
import { ref } from 'vue'
import { useOfficeText } from './officeText'

defineProps({ label: String })
const model = defineModel({ type: String })
const { tr } = useOfficeText()
const busy = ref(false)
const error = ref(false)
async function pick (event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  busy.value = true
  error.value = false
  let image
  try {
    if (file.size > 10000000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error()
    image = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    for (let size = 1200; size >= 200; size -= 100) {
      const ratio = Math.min(1, size / Math.max(image.width, image.height))
      canvas.width = Math.max(1, Math.round(image.width * ratio))
      canvas.height = Math.max(1, Math.round(image.height * ratio))
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', 0.8)
      if (data.length <= 80000) {
        model.value = data
        return
      }
    }
    error.value = true
  } catch { error.value = true } finally {
    image?.close()
    busy.value = false
  }
}
</script>
