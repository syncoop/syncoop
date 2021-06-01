<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('accounting.exercise.title') }}</v-card-title>

          <v-card-text>
            <validation-provider :name="$t('accounting.label')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="exercise.label" :disabled="sending" :label="$t('accounting.label')"
              :error-messages="errors" required></v-text-field>
            </validation-provider>
            <validation-provider :name="$t('accounting.previousexercise')" rules="" v-slot="{ errors }">
              <v-select v-model="exercise.previousexercise" :label="$t('accounting.exercise.previous')" clearable :readonly="update"
                :items="exercises" item-text="label" item-value="_id" :error-messages="errors" @change="onPreviousExerciseChange"></v-select>
            </validation-provider>
            <validation-provider :name="$t('accounting.fromdate')" rules="required" v-slot="{ errors }">
              <v-menu v-model="showMenuFromDate" :close-on-content-click="false" :nudge-right="40"
                transition="scale-transition" offset-y min-width="auto">
                <template v-slot:activator="{ on, attrs }">
                  <v-text-field v-model="exercise.fromdate" :disabled="sending" :label="$t('accounting.fromdate')"
                    :error-messages="errors" required prepend-icon="mdi-calendar"
                    readonly v-bind="attrs" v-on="on"></v-text-field>
                </template>
                <v-date-picker v-model="exercise.fromdate" @input="showMenuFromDate = false"></v-date-picker>
              </v-menu>
            </validation-provider>
            <validation-provider :name="$t('accounting.todate')" rules="required" v-slot="{ errors }">
              <v-menu v-model="showMenuToDate" :close-on-content-click="false" :nudge-right="40"
                transition="scale-transition" offset-y min-width="auto">
                <template v-slot:activator="{ on, attrs }">
                  <v-text-field v-model="exercise.todate" :disabled="sending" :label="$t('accounting.todate')"
                    :error-messages="errors" required prepend-icon="mdi-calendar"
                    readonly v-bind="attrs" v-on="on"></v-text-field>
                </template>
                <v-date-picker v-model="exercise.todate" @input="showMenuToDate = false"></v-date-picker>
              </v-menu>
            </validation-provider>
          </v-card-text>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="!update" text>{{ $t('form.create') }}</v-btn>
            <v-btn type="submit" :disabled="sending" color="primary" v-if="update" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <div v-if="update">
      <div class="d-flex justify-end ma-5">
        <v-btn right="true" color="error" @click="deldiag = true">{{ $t('form.delete.button') }}</v-btn>
      </div>
      <v-dialog v-model="deldiag" width="80vh">
        <v-card>
          <v-card-title>
            <span class="headline">{{ $t('form.delete.title') }}</span>
          </v-card-title>
          <v-card-text>
            <p v-html="$t('form.delete.description')"></p>
          </v-card-text>
          <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn color="darken-1" text @click="deldiag = false">
              {{ $t('form.no') }}
            </v-btn>
            <v-btn color="red" text @click="onDelete">
              {{ $t('form.yes') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
    </div>
  </v-flex>
</template>

<script>
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'AccountingExercise',
  props: ['condoid', 'exercise', 'update'],
  data: () => ({
    showMenuFromDate: false,
    showMenuToDate: false,
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    deldiag: false,
    exercises: []
  }),
  mounted: function () {
    if (!this.update) {
      if (!this.exercise.label) {
        this.exercise.label = new Date().getFullYear().toString()
      }
      if (!this.exercise.fromdate) {
        const fromdate = new Date()
        fromdate.setMonth(0, 1)
        this.exercise.fromdate = fromdate.toISOString().split('T')[0]
      }
      if (!this.exercise.todate) {
        const todate = new Date()
        todate.setMonth(11, 31)
        this.exercise.todate = todate.toISOString().split('T')[0]
      }
    }
    CondominiumService.getAccountingExercises(this.condoid).then(
      (exercises) => {
        this.exercises = exercises.filter(exercise => exercise.state !== 'canceled')
      },
      error => {
        this.showError = true
        this.latestError = error
      }
    )
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.update) {
        CondominiumService.updateAccountingExercise(this.condoid, this.exercise._id, this.exercise).then(
          () => {
            this.showSuccess = true
            this.sending = false
          },
          error => {
            this.showError = true
            this.latestError = error
            this.sending = false
          }
        )
      } else {
        CondominiumService.createAccountingExercise(this.condoid, this.exercise).then(
          (number) => {
            this.$router.push('/condominium/' + this.condoid + '/accounting')
          },
          error => {
            this.showError = true
            this.latestError = error
            this.sending = false
          }
        )
      }
    },
    onPreviousExerciseChange () {
      if (this.exercise.previousexercise) {
        const prev = this.exercises.find(exercise => exercise._id === this.exercise.previousexercise)
        if (prev) {
          const fromdate = new Date(prev.todate)
          fromdate.setDate(fromdate.getDate() + 1)
          this.exercise.fromdate = fromdate.toISOString().split('T')[0]
          const todate = new Date(prev.todate)
          todate.setFullYear(todate.getFullYear() + 1)
          this.exercise.todate = todate.toISOString().split('T')[0]

          if (!this.exercise.label || this.exercise.label.length === 4) {
            this.exercise.label = fromdate.getFullYear().toString()
          }
        }
      }
    },
    onDelete () {
      this.deldiag = false
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteAccountingExercise(this.condoid, this.exercise._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/accounting')
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    }
  }
}
</script>
