<template>
  <v-card v-if="shown" class="mb-6">
    <v-card-title class="d-flex align-center flex-wrap">{{ $t('guide.title') }}<v-spacer></v-spacer><v-btn size="small" variant="text" @click="hide">{{ $t('guide.hide') }}</v-btn></v-card-title>
    <v-card-text>
      <v-progress-linear :model-value="done / important.length * 100" color="primary" height="8" rounded class="mb-2"></v-progress-linear>
      {{ $t('guide.progress', { done, total: important.length }) }}
    </v-card-text>
    <v-list density="compact">
      <template v-for="step in [...important, ...optional]" :key="step.key">
        <v-list-subheader v-if="step === optional[0]">{{ $t('guide.optional') }}</v-list-subheader>
        <v-list-item :value="step.key" :prepend-icon="step.done ? 'mdi-check-circle' : 'mdi-circle-outline'" :base-color="step.done ? 'green-darken-2' : undefined" :title="$t('guide.steps.' + step.key)"
          :to="'/condominium/' + condoid + '/' + step.link" append-icon="mdi-chevron-right"></v-list-item>
      </template>
    </v-list>
  </v-card>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import ConnectorService from '@/services/ConnectorService'

/** First steps of a new condominium or SCI, for its managers, until everything important is done or until they hide it. */
export default {
  name: 'GuideCard',
  props: {
    condoid: { type: String, required: true }
  },
  data: () => ({
    steps: [],
    hidden: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    important () {
      return this.steps.filter(({ optional }) => !optional)
    },
    optional () {
      return this.steps.filter(({ optional }) => optional)
    },
    done () {
      return this.important.filter(({ done }) => done).length
    },
    shown () {
      return !this.hidden && this.done < this.important.length
    },
    storage () {
      return 'guide-' + this.condoid
    }
  },
  mounted: async function () {
    this.hidden = localStorage.getItem(this.storage) === 'hidden'
    if (this.condoStore.hasWritePermission && !this.hidden) {
      // Only a help: the page works without it
      this.steps = await ConnectorService.call(this.condoid, 'get', '/guide').catch(() => [])
    }
  },
  methods: {
    hide () {
      localStorage.setItem(this.storage, 'hidden')
      this.hidden = true
    }
  }
}
</script>
