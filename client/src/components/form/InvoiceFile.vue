<template>
  <v-sheet border rounded class="pa-4 mb-6">
    <div class="text-title-medium mb-2">{{ $t('invoice.title') }}</div>
    <div v-if="modelValue && !file" class="d-flex flex-wrap ga-2">
      <v-btn prepend-icon="mdi-paperclip" variant="tonal" @click="$router.push('/condominium/' + condoid + '/document/' + modelValue)">{{ $t('invoice.open') }}</v-btn>
      <v-btn v-if="!readonly" variant="text" :disabled="disabled" @click="$emit('update:modelValue', undefined)">{{ $t('invoice.detach') }}</v-btn>
    </div>
    <template v-else-if="!readonly">
      <v-file-input v-model="file" :label="$t('invoice.file')" :accept="accept" :disabled="disabled || reading" :hint="help" persistent-hint @update:model-value="onSelect"></v-file-input>
      <v-checkbox v-if="file && external" v-model="local" :label="$t('invoice.local')" :disabled="reading" density="compact" hide-details></v-checkbox>
      <v-btn v-if="file" class="mt-3" color="primary" variant="tonal" prepend-icon="mdi-text-recognition" :loading="reading" :disabled="disabled" @click="read">{{ $t('invoice.read') }}</v-btn>
      <template v-if="result">
        <v-alert v-for="text in result.warnings" :key="text" type="warning" variant="tonal" density="compact" class="mt-3">{{ text }}</v-alert>
        <v-alert type="info" variant="tonal" density="compact" class="mt-3"><div v-for="text in result.texts" :key="text">{{ text }}</div></v-alert>
      </template>
    </template>
    <div v-else>{{ $t('invoice.none') }}</div>
  </v-sheet>
</template>

<script>
import InvoiceService from '@/services/InvoiceService'
import UIService from '@/services/UIService'
import { INVOICE_FILES, describeReading, getReaderHelp } from '@/utils/invoice'

/**
 * File of an invoice, whose document is the value. A new file is only sent by `save`, called with the rest of the form. `read` gives what is
 * written on it.
 */
export default {
  name: 'InvoiceFile',
  props: {
    modelValue: { type: String, default: undefined },
    condoid: { type: String, required: true },
    disabled: Boolean,
    readonly: Boolean
  },
  emits: ['update:modelValue', 'read'],
  data: () => ({
    accept: INVOICE_FILES,
    file: null,
    external: undefined,
    local: false,
    reading: false,
    result: undefined
  }),
  computed: {
    help () {
      return getReaderHelp(this.$t, this.external)
    }
  },
  mounted: async function () {
    if (this.readonly) {
      return
    }
    try {
      this.external = (await InvoiceService.getSettings(this.condoid)).external
    } catch (error) {
      UIService.showRestError(error)
    }
  },
  methods: {
    onSelect () {
      this.result = undefined
    },
    async read () {
      this.reading = true
      const { file } = this
      try {
        const reading = await InvoiceService.read(this.condoid, file, this.local)
        // Another file can be chosen in the meantime
        if (file === this.file) {
          this.result = describeReading(this.$t, reading)
          this.$emit('read', reading)
        }
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.reading = false
      }
    },
    /** Returns the document. It is only sent once, even when the form is saved again after an error. */
    async save (name) {
      if (!this.file) {
        return this.modelValue
      }
      const { _id } = await InvoiceService.save(this.condoid, this.file, name)
      this.file = null
      this.$emit('update:modelValue', _id)
      return _id
    }
  }
}
</script>
