<template>
  <div>
    <v-btn color="success" @click="changeState('opened')" v-if="exercise.state === 'draft'">{{ $t('accounting.exercise.state.opened_button') }}</v-btn>
    <v-btn color="primary" @click="changeState('closed')" v-if="exercise.state === 'opened'">{{ $t('accounting.exercise.state.closed_button') }}</v-btn>
    <v-btn color="error" @click="changeState('canceled')" v-if="exercise.state !== 'canceled'">{{ $t('accounting.exercise.state.canceled_button') }}</v-btn>

    <v-dialog v-model="statediag" width="80vh">
      <v-card>
        <v-card-title>
          <span class="headline">{{ $t('form.update.title') }}</span>
        </v-card-title>
        <v-card-text>
          <p v-html="$t('form.update.description')"></p>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn color="darken-1" text @click="statediag = false">
            {{ $t('form.no') }}
          </v-btn>
          <v-btn color="red" text @click="onChangeState">
            {{ $t('form.yes') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-snackbar v-model="showError">{{ latestError }}</v-snackbar>
  </div>
</template>
<script>
import CondominiumService from '@/services/CondominiumService'

export default {
  props: ['condoid', 'exercise'],
  data: () => ({
    statediag: false,
    showError: false,
    latestError: null,
    newstate: undefined
  }),
  methods: {
    changeState (newstate) {
      this.newstate = newstate
      this.statediag = true
    },
    onChangeState () {
      CondominiumService.updateAccountingExerciseState(this.condoid, this.exercise._id, this.newstate).then(
        () => {
          this.exercise.state = this.newstate
          this.statediag = false
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    }
  }
}
</script>
