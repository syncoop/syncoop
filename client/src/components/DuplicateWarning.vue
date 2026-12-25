<template>
  <v-alert v-for="text in texts" :key="text" type="warning" variant="tonal" density="compact" class="my-3">{{ text }}</v-alert>
</template>

<script>
import InvoiceService from '@/services/InvoiceService'
import { describeDuplicates } from '@/utils/invoice'

/** Tells when an expense typed without its file looks like one which is already recorded. */
export default {
  name: 'DuplicateWarning',
  props: {
    condoid: { type: String, required: true },
    values: { type: Object, required: true } // Of the invoice, with `total` and `date`
  },
  data: () => ({
    texts: [],
    timer: undefined
  }),
  computed: {
    key () {
      return JSON.stringify(this.values)
    }
  },
  watch: {
    key: {
      immediate: true,
      handler () {
        clearTimeout(this.timer)
        this.texts = []
        if (this.values.date && this.values.total > 0) {
          this.timer = setTimeout(this.compare, 500)
        }
      }
    }
  },
  beforeUnmount: function () {
    clearTimeout(this.timer)
  },
  methods: {
    async compare () {
      const { key } = this
      // Only a help: the form works without it
      const { duplicates } = await InvoiceService.compare(this.condoid, this.values).catch(() => ({ duplicates: [] }))
      if (key === this.key) {
        this.texts = describeDuplicates(this.$t, duplicates)
      }
    }
  }
}
</script>
