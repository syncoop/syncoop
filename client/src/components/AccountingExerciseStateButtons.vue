<template>
  <div>
    <v-btn color="success" variant="elevated" class="mr-2" @click="changeState('opened')" v-if="exercise.state === 'draft'">{{ $t('accounting.exercise.state.opened_button') }}</v-btn>
    <v-btn color="primary" variant="elevated" class="mr-2" @click="changeState('closed')" v-if="exercise.state === 'opened'">{{ $t('accounting.exercise.state.closed_button') }}</v-btn>
    <v-btn color="error" variant="elevated" class="mr-2" @click="changeState('canceled')" v-if="['draft', 'opened'].includes(exercise.state)">{{ $t('accounting.exercise.state.canceled_button') }}</v-btn>

    <v-dialog v-model="statediag" max-width="600">
      <v-card>
        <v-card-title>
          <span class="text-headline-small">{{ $t('form.update.title') }}</span>
        </v-card-title>
        <v-card-text>
          <p v-if="newstate === 'closed'">{{ $t('books.close_text') }}</p>
          <p v-else v-html="$t('form.update.description')"></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="statediag = false">
            {{ $t('form.no') }}
          </v-btn>
          <v-btn color="red" variant="text" :loading="sending" @click="onChangeState">
            {{ $t('form.yes') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
<script>
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  props: ['condoid', 'exercise'],
  // The closing also opens the next year
  emits: ['changed'],
  data: () => ({
    statediag: false,
    sending: false,
    newstate: undefined
  }),
  methods: {
    changeState (newstate) {
      this.newstate = newstate
      this.statediag = true
    },
    onChangeState () {
      this.sending = true
      CondominiumService.updateAccountingExerciseState(this.condoid, this.exercise._id, this.newstate).then(
        () => this.$emit('changed'),
        UIService.showRestError
      ).finally(() => {
        this.statediag = false
        this.sending = false
      })
    }
  }
}
</script>
