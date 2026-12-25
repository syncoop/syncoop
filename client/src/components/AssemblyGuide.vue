<template>
  <div>
    <v-list v-if="!over" lines="two">
      <v-list-item v-for="step in steps" :key="step.key" :title="$t('guide.assembly.' + step.key)" :subtitle="getSubtitle(step)">
        <template v-slot:prepend>
          <v-checkbox-btn v-if="step.manual" :model-value="step.done" :disabled="sending || !canWrite" :aria-label="$t('guide.assembly.' + step.key)" class="mr-6" @update:model-value="check(step, $event)"></v-checkbox-btn>
          <v-icon v-else :icon="step.done ? 'mdi-check-circle' : step.info ? 'mdi-timer-sand' : 'mdi-circle-outline'" :color="step.late ? 'red' : step.done ? 'green-darken-2' : undefined"></v-icon>
        </template>
        <template v-slot:append>
          <v-chip v-if="step.late" size="small" color="red">{{ $t('guide.late') }}</v-chip>
          <v-btn v-if="step.document && canWrite" size="small" variant="text" @click="$refs.mail.open(assembly.condo, step.document)">{{ $t('mail.send') }}</v-btn>
        </template>
      </v-list-item>
    </v-list>
    <p v-else class="pa-4">{{ $t('guide.over') }}</p>
    <p v-if="assembly.region === 'fr'" class="pa-4 text-medium-emphasis">{{ $t('guide.assembly_help') }}</p>
    <MailDialog ref="mail" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import MailDialog from '@/components/MailDialog.vue'
import ConnectorService from '@/services/ConnectorService'
import UIService from '@/services/UIService'
import { formatDay } from '@/utils/sci'

/** What has to be done for an assembly, with the dates of the law. */
export default {
  name: 'AssemblyGuide',
  components: {
    MailDialog
  },
  props: {
    assembly: { type: Object, required: true }
  },
  data: () => ({
    steps: [],
    over: false,
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    canWrite () {
      return this.condoStore.hasWritePermission
    },
    path () {
      return '/guide/assembly/' + this.assembly._id
    }
  },
  watch: {
    // After each change of the page
    assembly: {
      immediate: true,
      handler () {
        this.load(() => ConnectorService.call(this.assembly.condo, 'get', this.path))
      }
    }
  },
  methods: {
    async load (action) {
      this.sending = true
      try {
        Object.assign(this, await action())
      } catch (error) {
        UIService.showRestError(error)
      } finally {
        this.sending = false
      }
    },
    check ({ key }, done) {
      return this.load(() => ConnectorService.call(this.assembly.condo, 'put', this.path, { key, done }))
    },
    getSubtitle ({ key, date, done }) {
      if (key === 'challenge') {
        return date ? this.$t(done ? 'guide.ended' : 'guide.ends', { date: formatDay(date) }) : this.$t('guide.challenge_wait')
      }
      return date && !done ? this.$t('guide.before', { date: formatDay(date) }) : undefined
    }
  }
}
</script>
