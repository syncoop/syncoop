<template>
  <div class="w-100">
    <v-card>
      <v-card-title>{{ $t('fundraising.create') }}</v-card-title>

      <v-card-text>
        <v-stepper-vertical v-model="steppos" hide-actions>
          <v-stepper-vertical-item :value="1" :complete="steppos > 1" :title="$t('fundraising.budget')" hide-actions>
            <v-form ref="obs_1" @submit.prevent="setDone">
              <BudgetSelection :condoid="$route.params.condoid" :budgets="fundraising.budgets" @onSelectionChanged="budgetSelectionChanged" />
              <v-btn color="primary" type="submit">{{ $t('form.continue') }}</v-btn>
            </v-form>
          </v-stepper-vertical-item>
          <v-stepper-vertical-item :value="2" :complete="steppos > 2" :title="$t('fundraising.splits')" hide-actions>
            <v-form ref="obs_2" @submit.prevent="setDone">
              <v-text-field v-model="fundraising.label" :disabled="sending" :label="$t('fundraising.label')"
                :rules="$rules('required', $t('fundraising.label'))" required></v-text-field>
              <v-text-field type="number" min="1" v-model="fundraising.splits" :disabled="sending" :label="$t('fundraising.splits')"
                :rules="$rules('required', $t('fundraising.splits'))" :hint="$t('fundraising.splits_hint')" persistent-hint required></v-text-field>
              <DateField v-model="fundraising.duedate" :disabled="sending" :label="$t('fundraising.lastduedate')" clearable></DateField>
              <v-btn color="primary" type="submit">{{ $t('form.continue') }}</v-btn>
            </v-form>
          </v-stepper-vertical-item>
          <v-stepper-vertical-item :value="3" :title="$t('form.finish')" hide-actions>
            <v-form ref="obs_3" @submit.prevent="setDone">
              <div>
                <label>{{ $t('fundraising.create_confirmation') }}</label>
              </div>
              <v-btn color="primary" type="submit">{{ $t('form.finish') }}</v-btn>
            </v-form>
          </v-stepper-vertical-item>
        </v-stepper-vertical>
      </v-card-text>

      <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>
    </v-card>
  </div>
</template>

<script>
import BudgetSelection from '@/components/form/BudgetSelection.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CreateFundraising',
  components: {
    BudgetSelection
  },
  data: () => ({
    fundraising: {
      label: '',
      splits: 1,
      duedate: undefined
    },
    steppos: 1,
    sending: false
  }),
  mounted: function () {
    this.fundraising.title = this.$t('fundraising.title')
  },
  methods: {
    budgetSelectionChanged (budgets) {
      this.fundraising.budgets = budgets
    },
    async setDone () {
      const obs = this.$refs['obs_' + this.steppos]

      if ((await obs.validate()).valid) {
        if (this.steppos === 3) {
          this.showSuccess = false
          this.sending = true

          CondominiumService.createFundraising(this.$route.params.condoid, this.fundraising).then(
            (fundraising) => {
              this.$router.push('/condominium/' + this.$route.params.condoid + '/fundraising/' + fundraising._id)
              this.sending = false
            },
            error => {
              UIService.showRestError(error, this.$t('error.creation'))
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
