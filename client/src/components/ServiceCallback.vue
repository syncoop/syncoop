<template>
  <div>
    <h3 class="text-headline-large my-5">{{ title }}</h3>
    <v-progress-linear v-if="!failed" indeterminate color="primary"></v-progress-linear>
    <template v-else>
      <v-alert type="error" variant="tonal">{{ error }}</v-alert>
      <v-btn v-if="back" class="mt-4" color="primary" :to="back">{{ backLabel }}</v-btn>
    </template>
  </div>
</template>

<script>
import UIService from '@/services/UIService'

/** Page where a service sends the user back, after their agreement. */
export default {
  name: 'ServiceCallback',
  props: {
    title: { type: String, required: true },
    error: { type: String, required: true },
    back: { type: String, default: undefined }, // Also where the user goes once it is done
    backLabel: { type: String, required: true },
    run: { type: Function, default: undefined } // Nothing when the service did not give what is needed
  },
  data: () => ({
    failed: false
  }),
  mounted: async function () {
    if (!this.run || !this.back) {
      this.failed = true
      return
    }
    try {
      await this.run()
      this.$router.replace(this.back)
    } catch (error) {
      this.failed = true
      UIService.showRestError(error)
    }
  }
}
</script>
