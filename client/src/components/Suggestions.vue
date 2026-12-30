<template>
  <v-list v-if="suggestions.length > 0" class="bg-transparent">
    <v-list-item v-for="(suggestion, index) in suggestions" :key="index" :prepend-icon="getSuggestionIcon(suggestion)"
      :title="$t('task.' + suggestion.type, { count: suggestion.count, label: suggestion.label })" :subtitle="suggestion.date ? $date(suggestion.date) : undefined"
      @click="$router.push('/condominium/' + condoid + '/' + getSuggestionLink(suggestion))">
      <template #append>
        <v-btn v-if="canWrite && suggestion.type === 'rent_revision'" variant="text" size="small" color="primary"
          @click.stop="skipRevision(suggestion)">{{ $t('task.skip_revision') }}</v-btn>
        <v-icon icon="mdi-chevron-right" />
      </template>
    </v-list-item>
  </v-list>
  <FormDialog ref="dialog" />
</template>

<script>
import { getSuggestionIcon, getSuggestionLink } from '@/utils/suggestions'
import FormDialog from '@/components/FormDialog.vue'
import SCIService from '@/services/SCIService'

export default {
  name: 'Suggestions',
  components: { FormDialog },
  emits: ['changed'],
  props: {
    canWrite: Boolean,
    condoid: { type: String, required: true },
    suggestions: { type: Array, required: true }
  },
  methods: {
    getSuggestionIcon,
    getSuggestionLink,
    skipRevision ({ target, date, label }) {
      const condoid = this.condoid
      this.$refs.dialog.open({
        title: this.$t('task.rent_revision', { label }),
        text: this.$t('task.skip_revision_help', { date: this.$date(date) }),
        button: this.$t('task.skip_revision'),
        save: () => SCIService.put(condoid, '/lease/' + target + '/skip-revision', { date }),
        saved: () => this.$emit('changed')
      })
    }
  }
}
</script>
