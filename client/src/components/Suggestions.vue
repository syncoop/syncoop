<template>
  <v-list v-if="suggestions.length > 0" class="bg-transparent">
    <v-list-item v-for="(suggestion, index) in suggestions" :key="index" :prepend-icon="getSuggestionIcon(suggestion)"
      :title="$t('task.' + suggestion.type, { count: suggestion.count, label: suggestion.label })" :subtitle="suggestion.date ? $date(suggestion.date) : undefined"
      append-icon="mdi-chevron-right" @click="$router.push('/condominium/' + condoid + '/' + getSuggestionLink(suggestion))"></v-list-item>
  </v-list>
</template>

<script>
import { getSuggestionIcon, getSuggestionLink } from '@/utils/suggestions'

export default {
  name: 'Suggestions',
  props: {
    condoid: { type: String, required: true },
    suggestions: { type: Array, required: true }
  },
  methods: {
    getSuggestionIcon,
    getSuggestionLink
  }
}
</script>
