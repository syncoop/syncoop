<template>
  <v-btn v-if="steps.length && !shown" class="mb-4 align-self-start" variant="text" prepend-icon="mdi-school-outline" @click="toggle">{{ $t('guide.title') }}</v-btn>
  <v-card v-else-if="shown" class="mb-6">
    <v-card-title class="d-flex align-center flex-wrap">{{ $t('guide.title') }}<v-spacer></v-spacer><v-btn size="small" variant="text" @click="toggle">{{ $t('guide.hide') }}</v-btn></v-card-title>
    <v-card-text>
      <p class="mb-3">{{ $t(intro) }}</p>
      <v-progress-linear :model-value="done / important.length * 100" color="primary" height="8" rounded class="mb-2"></v-progress-linear>
      {{ $t('guide.progress', { done, total: important.length }) }}
    </v-card-text>
    <v-list v-if="next">
      <v-list-item :overline="$t('guide.next')" :title="label(next)" :to="base + next.link" base-color="primary" append-icon="mdi-arrow-right" />
      <v-list-item v-if="next.key === 'leases'" :title="$t('sci.seasonal.title')" :to="base + 'seasonal'" append-icon="mdi-arrow-right" />
    </v-list>
    <details class="pa-4" :open="!next">
      <summary class="cursor-pointer">{{ $t('guide.all') }}</summary>
      <v-list density="compact">
      <template v-for="step in [...important, ...optional]" :key="step.key">
        <v-list-subheader v-if="step === optional[0]">{{ $t('guide.optional') }}</v-list-subheader>
        <v-list-item :value="step.key" :prepend-icon="step.done ? 'mdi-check-circle' : 'mdi-circle-outline'" :base-color="step.done ? 'green-darken-2' : undefined" :title="label(step)"
          :to="'/condominium/' + condoid + '/' + step.link" append-icon="mdi-chevron-right"></v-list-item>
      </template>
      </v-list>
    </details>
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
    hidden: false,
    expanded: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    base () {
      return '/condominium/' + this.condoid + '/'
    },
    intro () {
      if (this.condoStore.isOwner) return 'guide.ownerIntro'
      return this.condoStore.isSCI ? 'guide.sciIntro' : 'guide.condoIntro'
    },
    next () {
      return this.important.find(step => !step.done)
    },
    important () {
      const steps = this.steps.filter(({ optional }) => !optional)
      if (this.condoStore.isOwner) {
        const order = ['properties', 'leases', 'associates', 'bank']
        steps.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
      }
      return steps
    },
    optional () {
      return this.steps.filter(({ optional }) => optional)
    },
    done () {
      return this.important.filter(({ done }) => done).length
    },
    shown () {
      return !this.hidden && (this.expanded || !!this.next)
    },
    storage () {
      return 'guide-' + this.condoid
    }
  },
  mounted () {
    this.hidden = localStorage.getItem(this.storage) === 'hidden'
    this.refresh()
  },
  methods: {
    async refresh () {
      if (this.condoStore.hasWritePermission) {
        this.steps = await ConnectorService.call(this.condoid, 'get', '/guide').catch(() => [])
      }
    },
    label (step) {
      return this.$t(this.condoStore.isOwner && step.key === 'associates' ? 'guide.landlord' : 'guide.steps.' + step.key)
    },
    toggle () {
      this.hidden = this.shown
      this.expanded = !this.hidden
      if (this.hidden) localStorage.setItem(this.storage, 'hidden')
      else localStorage.removeItem(this.storage)
    }
  }
}
</script>
