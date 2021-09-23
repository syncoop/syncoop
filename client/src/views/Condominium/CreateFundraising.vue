<template>
  <v-flex xs12>
    <v-card>
      <v-card-title>{{ $t('fundraising.create') }}</v-card-title>

      <v-card-text>
        <v-stepper v-model="steppos" vertical>
          <v-stepper-step :complete="steppos > 1" step="1">
            {{ $t('fundraising.budget') }}
          </v-stepper-step>
          <v-stepper-content step="1">
            <validation-observer tag="form" ref="obs_1" @submit.prevent="setDone">
              <BudgetSelection :condoid="$route.params.condoid" :budgetid="fundraising.budget" @onSelectionChanged="budgetSelectionChanged" />
              <v-btn color="primary" type="submit">{{ $t('form.continue') }}</v-btn>
            </validation-observer>
          </v-stepper-content>
          <v-stepper-step :complete="steppos > 2" step="2">
            {{ $t('fundraising.splits') }}
          </v-stepper-step>
          <v-stepper-content step="2">
            <validation-observer tag="form" ref="obs_2" @submit.prevent="setDone">
              <validation-provider :name="$t('fundraising.label')" rules="required" v-slot="{ errors }">
                <v-text-field v-model="fundraising.label" :disabled="sending" :label="$t('fundraising.label')"
                  :error-messages="errors" required></v-text-field>
              </validation-provider>
              <validation-provider :name="$t('fundraising.splits')" rules="required" v-slot="{ errors }">
                <v-text-field type="number" min="1" v-model="fundraising.splits" :disabled="sending" :label="$t('fundraising.splits')"
                  :error-messages="errors" required></v-text-field>
              </validation-provider>
              <v-btn color="primary" type="submit">{{ $t('form.continue') }}</v-btn>
            </validation-observer>
          </v-stepper-content>
          <v-divider></v-divider>
          <v-stepper-step step="3">
            {{ $t('form.finish') }}
          </v-stepper-step>
          <v-stepper-content step="3">
            <validation-observer tag="form" ref="obs_3" @submit.prevent="setDone">
              <div>
                <label>{{ $t('fundraising.create_confirmation') }}</label>
              </div>
              <v-btn color="primary" type="submit">{{ $t('form.finish') }}</v-btn>
            </validation-observer>
          </v-stepper-content>
        </v-stepper>
      </v-card-text>

      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
    </v-card>

    <v-snackbar v-model="showError">{{ $t('error.creation') }}<br />{{ latestError }}</v-snackbar>
  </v-flex>
</template>

<script>
import BudgetSelection from '@/components/form/BudgetSelection.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'CreateFundraising',
  components: {
    BudgetSelection
  },
  data: () => ({
    fundraising: {
      label: '',
      splits: 1
    },
    steppos: 1,
    showError: false,
    latestError: null,
    sending: false
  }),
  methods: {
    budgetSelectionChanged (budget) {
      this.fundraising.budget = budget._id
      if (!this.fundraising.label) {
        this.fundraising.label = this.$t('fundraising.title') + ' ' + budget.label
      }
    },
    async setDone () {
      const obs = this.$refs['obs_' + this.steppos]

      if (await obs.validate()) {
        if (this.steppos === 3) {
          this.showSuccess = false
          this.showError = false
          this.sending = true

          CondominiumService.createFundraising(this.$route.params.condoid, this.fundraising).then(
            (fundraising) => {
              this.$router.push('/condominium/' + this.$route.params.condoid + '/fundraising/' + fundraising._id)
              this.sending = false
            },
            error => {
              this.showError = true
              this.latestError = error
              this.sending = false
            }
          )
        } else {
          this.steppos++
        }
      }
    }
  }
}
</script>
