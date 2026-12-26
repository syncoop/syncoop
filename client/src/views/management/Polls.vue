<template>
  <div class="w-100">
    <h3 class="text-headline-large mb-5">{{ $t('poll.title') }}</h3>
    <p class="mb-4">{{ $t('poll.help') }}</p>
    <v-btn v-if="canWrite" class="mb-6" color="primary" prepend-icon="mdi-plus" @click="create">{{ $t('poll.add') }}</v-btn>
    <v-card v-for="poll in polls" :key="poll._id" class="mb-6">
      <v-card-title class="text-wrap">{{ poll.question }}</v-card-title>
      <v-card-subtitle class="text-wrap">
        {{ $t('poll.answers', { count: poll.count }) }} - {{ $t(poll.secret ? 'poll.secret' : 'poll.named') }}<template v-if="poll.enddate && poll.open"> - {{ $t('supplier.until', { date: formatDay(poll.enddate) }) }}</template>
        <v-chip v-if="!poll.open" size="small" class="ml-2">{{ $t('poll.over') }}</v-chip>
      </v-card-subtitle>
      <v-card-text>
        <p v-if="poll.description" class="text-pre-line mb-4">{{ poll.description }}</p>
        <div v-for="option in poll.options" :key="option._id" class="mb-2">
          <v-checkbox v-if="poll.open" :model-value="chosen[poll._id].includes(option._id)" :label="option.label" :true-icon="poll.multiple ? undefined : 'mdi-radiobox-marked'" :false-icon="poll.multiple ? undefined : 'mdi-radiobox-blank'" density="compact" hide-details @update:model-value="choose(poll, option, $event)"></v-checkbox>
          <div v-else>{{ option.label }}</div>
          <template v-if="option.count !== undefined">
            <v-progress-linear :model-value="poll.count > 0 ? option.count / poll.count * 100 : 0" color="primary" height="18" rounded><small>{{ option.count }}</small></v-progress-linear>
            <div v-if="option.names?.length" class="text-medium-emphasis">{{ option.names.join(', ') }}</div>
          </template>
        </div>
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <v-btn v-if="poll.open && condoStore.canParticipate" color="primary" variant="text" :disabled="sending || chosen[poll._id].length === 0" @click="run(() => call('post', '/polls/' + poll._id + '/answer', { options: chosen[poll._id] }))">{{ $t(poll.mine.length > 0 ? 'poll.change' : 'poll.answer') }}</v-btn>
        <template v-if="canWrite">
          <v-btn v-if="poll.open" variant="text" @click="askAction($t('poll.close'), $t('poll.close_help'), () => call('put', '/polls/' + poll._id + '/close'))">{{ $t('poll.close') }}</v-btn>
          <v-btn color="error" variant="text" @click="askDelete(poll.question, '/polls/' + poll._id)">{{ $t('form.remove') }}</v-btn>
        </template>
      </v-card-actions>
    </v-card>
    <p v-if="loaded && polls.length === 0">{{ $t('poll.empty') }}</p>
    <FormDialog ref="dialog" />
  </div>
</template>

<script>
import FormDialog from '@/components/FormDialog.vue'
import management from '@/utils/management'

export default {
  name: 'Polls',
  mixins: [management],
  components: {
    FormDialog
  },
  data: () => ({
    polls: [],
    chosen: {}, // By poll
    loaded: false
  }),
  mounted: function () {
    this.refresh()
  },
  methods: {
    async refresh () {
      try {
        const polls = await this.call('get', '/polls')
        this.chosen = Object.fromEntries(polls.map(({ _id, mine }) => [_id, [...mine]]))
        Object.assign(this, { polls, loaded: true })
      } catch (error) {
        this.showError(error)
      }
    },
    choose ({ _id, multiple }, option, checked) {
      const others = this.chosen[_id].filter(value => value !== option._id)
      this.chosen[_id] = multiple ? [...others, ...(checked ? [option._id] : [])] : [option._id]
    },
    create () {
      const text = (key, options = {}) => ({ key, label: this.$t('poll.' + key), ...options })
      this.openForm({
        title: this.$t('poll.add'),
        fields: [
          text('question', { required: true }), { key: 'description', label: this.$t('manage.description'), type: 'textarea' }, text('options', { type: 'textarea', rows: 4, required: true, hint: this.$t('poll.options_help') }),
          text('multiple', { type: 'checkbox' }), text('secret', { type: 'checkbox', hint: this.$t('poll.secret_help') }), text('enddate', { type: 'date' })
        ],
        values: { multiple: false, secret: false }, save: values => this.call('post', '/polls', { ...values, options: values.options.split('\n') })
      })
    }
  }
}
</script>
