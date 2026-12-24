<template>
  <div>
    <h3 class="text-display-small mb-5">{{ $t('menu.tasks') }}</h3>

    <v-card class="mb-6">
      <v-card-title>{{ $t('task.suggestions') }}</v-card-title>
      <v-list v-if="suggestions.length > 0">
        <v-list-item v-for="(suggestion, index) in suggestions" :key="index" :prepend-icon="getType(suggestion).icon"
          :title="$t('task.' + suggestion.type, { count: suggestion.count, label: suggestion.label })" :subtitle="suggestion.date ? $date(suggestion.date) : undefined"
          append-icon="mdi-chevron-right" @click="$router.push(getLink(suggestion))"></v-list-item>
      </v-list>
      <v-card-text v-else-if="loaded">{{ $t('task.nosuggestion') }}</v-card-text>
    </v-card>

    <v-card>
      <v-card-title class="d-flex align-center">
        {{ $t('task.list') }}
        <v-spacer></v-spacer>
        <v-btn v-if="canWrite" color="primary" size="small" @click="open()">{{ $t('form.add') }}</v-btn>
      </v-card-title>
      <v-list v-if="sortedTasks.length > 0" lines="two">
        <v-list-item v-for="task in sortedTasks" :key="task._id">
          <template v-slot:prepend>
            <v-checkbox-btn :model-value="task.done" :disabled="sending || !canWrite" :aria-label="task.label" @update:model-value="save({ ...task, done: $event })"></v-checkbox-btn>
          </template>
          <v-list-item-title :class="{ 'text-decoration-line-through': task.done }">{{ task.label }}</v-list-item-title>
          <v-list-item-subtitle :class="{ 'text-error': isLate(task) }" v-if="task.duedate">{{ $t('task.duedate') }}: {{ $date(task.duedate) }}</v-list-item-subtitle>
          <div v-if="task.note" class="text-body-medium">{{ task.note }}</div>
          <template v-slot:append v-if="canWrite">
            <v-btn icon="mdi-pencil" variant="text" size="small" :title="$t('form.edit')" @click="open(task)"></v-btn>
            <v-btn icon="mdi-delete" variant="text" size="small" :title="$t('form.remove')" :disabled="sending" @click="askRemoval(task)"></v-btn>
          </template>
        </v-list-item>
      </v-list>
      <v-card-text v-else-if="loaded">{{ $t('task.notask') }}</v-card-text>
    </v-card>

    <v-dialog v-model="showForm" max-width="600">
      <v-card>
        <v-card-title>{{ $t('task.title') }}</v-card-title>
        <v-form @submit.prevent="$validated($event, () => save(form))">
          <v-card-text>
            <v-text-field v-model="form.label" :disabled="sending" :label="$t('task.label')" :rules="$rules('required', $t('task.label'))" required></v-text-field>
            <DateField v-model="form.duedate" :disabled="sending" :label="$t('task.duedate')" clearable></DateField>
            <v-textarea v-model="form.note" :disabled="sending" :label="$t('task.note')" rows="3"></v-textarea>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="showForm = false">{{ $t('form.cancel') }}</v-btn>
            <v-btn color="primary" variant="text" type="submit" :disabled="sending">{{ $t('form.save') }}</v-btn>
          </v-card-actions>
        </v-form>
      </v-card>
    </v-dialog>

    <v-dialog v-model="deldiag" max-width="600">
      <v-card>
        <v-card-title>{{ $t('form.delete.title') }}</v-card-title>
        <v-card-text>{{ $t('task.removal', { label: form.label }) }}</v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="deldiag = false">{{ $t('form.no') }}</v-btn>
          <v-btn color="red" variant="text" @click="remove">{{ $t('form.yes') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

const VOTE = ({ target, code }) => 'meeting/' + target + '/participant/' + encodeURIComponent(code) + '/vote'
const ASSEMBLY = ({ target }) => 'meeting/' + target

// Icon and page of the suggestions of the server
const TYPES = {
  vote: { icon: 'mdi-vote', link: VOTE },
  attendance: { icon: 'mdi-account-check', link: VOTE },
  estate_shares: { icon: 'mdi-chart-pie', link: () => 'details' },
  estate_owner: { icon: 'mdi-account-question', link: () => 'details' },
  exercise_open: { icon: 'mdi-calendar-plus', link: () => 'accounting' },
  exercise_close: { icon: 'mdi-calendar-check', link: () => 'accounting' },
  payment: { icon: 'mdi-cash-clock', link: () => 'accounting' },
  fundraising_publish: { icon: 'mdi-currency-eur', link: ({ target }) => 'fundraising/' + target },
  assembly_publish: { icon: 'mdi-gavel', link: ASSEMBLY },
  assembly_open: { icon: 'mdi-gavel', link: ASSEMBLY },
  assembly_close: { icon: 'mdi-gavel', link: ASSEMBLY },
  assembly_minutes: { icon: 'mdi-file-document-plus', link: ASSEMBLY }
}

export default {
  name: 'CondoTasks',
  data: () => ({
    tasks: [],
    suggestions: [],
    form: {},
    loaded: false,
    sending: false,
    showForm: false,
    deldiag: false
  }),
  computed: {
    ...mapStores(useCondoStore),
    canWrite () {
      return this.condoStore.hasWritePermission
    },
    /** The ones to do first, by due date */
    sortedTasks () {
      const key = task => [task.done ? 1 : 0, task.duedate || '9', task.created].join(' ')
      return [...this.tasks].sort((a, b) => key(a).localeCompare(key(b)))
    }
  },
  mounted: function () {
    this.refresh()
  },
  methods: {
    getType ({ type }) {
      return TYPES[type]
    },
    getLink (suggestion) {
      return '/condominium/' + this.$route.params.condoid + '/' + this.getType(suggestion).link(suggestion)
    },
    isLate ({ done, duedate }) {
      return !done && duedate.slice(0, 10) < new Date().toISOString().slice(0, 10)
    },
    refresh () {
      return CondominiumService.getTasks(this.$route.params.condoid).then(
        ({ tasks, suggestions }) => {
          this.tasks = tasks
          this.suggestions = suggestions
          this.loaded = true
        },
        error => UIService.showRestError(error, this.$t('error.dataloading'))
      )
    },
    open (task = {}) {
      this.form = { ...task, duedate: task.duedate?.slice(0, 10) }
      this.showForm = true
    },
    askRemoval (task) {
      this.form = task
      this.deldiag = true
    },
    save (task) {
      const condoid = this.$route.params.condoid
      return this.send(task._id ? CondominiumService.updateTask(condoid, task._id, task) : CondominiumService.createTask(condoid, task))
    },
    remove () {
      return this.send(CondominiumService.deleteTask(this.$route.params.condoid, this.form._id))
    },
    async send (request) {
      this.sending = true
      try {
        await request
        this.showForm = false
        await this.refresh()
      } catch (error) {
        UIService.showRestError(error, this.$t('error.form.update'))
      } finally {
        this.deldiag = false
        this.sending = false
      }
    }
  }
}
</script>
