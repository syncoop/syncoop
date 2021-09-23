<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>
            {{ $t('fundraising.title') }}
            <v-spacer></v-spacer>
            <v-chip class="ma-2" small>{{ $t('fundraising.state_' + fundraising.state) }}</v-chip>
            <v-btn class="ma-2" v-if="fundraisingid && fundraising.state === 'draft'" @click="changeState('published')" color="primary" small>{{ $t('form.publish') }}</v-btn>
            <v-btn class="ma-2" v-if="fundraisingid && fundraising.state === 'draft'" @click="changeState('canceled')" color="error" small>{{ $t('form.cancel') }}</v-btn>
          </v-card-title>

          <v-card-text>
            <validation-provider :name="$t('fundraising.label')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="fundraising.label" :disabled="checkDisabled" :label="$t('fundraising.label')"
                :error-messages="errors" required></v-text-field>
            </validation-provider>
            <BudgetSelection :condoid="condoid" :budgetid="fundraising.budget" :disabled="checkDisabled" @onSelectionChanged="budgetSelectionChanged" />
            <v-expansion-panels multiple v-model="panel">
              <v-expansion-panel key="0">
                <v-expansion-panel-header>{{ $t('fundraising.splits') }}</v-expansion-panel-header>
                <v-expansion-panel-content>
                  <v-row v-for="(split, index) in fundraising.splits" :key="index">
                    <v-col>
                      <validation-provider :name="$t('fundraising.requestdate')" rules="required" v-slot="{ errors }">
                        <v-menu v-model="showMenuRequestDate[index]" :close-on-content-click="false" :nudge-right="40"
                          transition="scale-transition" offset-y min-width="auto">
                          <template v-slot:activator="{ on, attrs }">
                            <v-text-field v-model="split.requestdate" :disabled="checkDisabled" :label="$t('fundraising.requestdate')"
                              :error-messages="errors" required prepend-icon="mdi-calendar"
                              readonly v-bind="attrs" v-on="on"></v-text-field>
                          </template>
                          <v-date-picker v-model="split.requestdate" @input="showMenuRequestDate[index] = false"></v-date-picker>
                        </v-menu>
                      </validation-provider>
                      <validation-provider :name="$t('fundraising.duedate')" rules="required" v-slot="{ errors }">
                        <v-menu v-model="showMenuDueDate[index]" :close-on-content-click="false" :nudge-right="40"
                          transition="scale-transition" offset-y min-width="auto">
                          <template v-slot:activator="{ on, attrs }">
                            <v-text-field v-model="split.duedate" :disabled="checkDisabled" :label="$t('fundraising.duedate')"
                              :error-messages="errors" required prepend-icon="mdi-calendar"
                              readonly v-bind="attrs" v-on="on"></v-text-field>
                          </template>
                          <v-date-picker v-model="split.duedate" @input="showMenuDueDate[index] = false"></v-date-picker>
                        </v-menu>
                      </validation-provider>
                      <validation-provider :name="$t('fundraising.amount')" rules="required" v-slot="{ errors }">
                        <v-text-field type="number" min="0" v-model="split.amount" :disabled="checkDisabled" :label="$t('fundraising.amount')"
                        :error-messages="errors" required :prefix="locale.unit_money_acronym"></v-text-field>
                      </validation-provider>
                    </v-col>
                    <v-col cols="4">
                      <v-virtual-scroll :bench="benched" :items="split.entries" height="200" item-height="64">
                      <template v-slot:default="{ item }">
                        <FundraisingSplitEntry :condoid="fundraising.condo" :item="item" />

                        <v-divider></v-divider>
                      </template>
                      </v-virtual-scroll>
                    </v-col>
                    <v-col cols="1">
                      <v-btn color="error" class="text--primary" :disabled="checkDisabled" fab small @click="removeSplit(index)">
                        <v-icon>mdi-minus</v-icon>
                      </v-btn>
                    </v-col>
                  </v-row>
                  <v-row>
                    <v-col>
                      <v-btn color="primary" class="text--primary" :disabled="checkDisabled" fab small @click="addSplit">
                        <v-icon>mdi-plus</v-icon>
                      </v-btn>
                    </v-col>
                  </v-row>
                </v-expansion-panel-content>
              </v-expansion-panel>
            </v-expansion-panels>
            <validation-provider :name="$t('budget.amount')" rules="required" v-slot="{ errors }">
              <v-text-field type="number" min="0" v-model="budget.amount" :disabled="checkDisabled" :label="$t('budget.amount')"
                :error-messages="errors" required></v-text-field>
            </validation-provider>
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="checkDisabled" color="primary" v-if="!fundraisingid" text>{{ $t('form.create') }}</v-btn>
            <v-btn type="submit" :disabled="checkDisabled" color="primary" v-if="fundraisingid" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <GenericDeleteButton @delete="onDelete" v-if="fundraisingid" />
  </v-flex>
</template>

<script>
import BudgetSelection from './BudgetSelection.vue'
import FundraisingSplitEntry from './FundraisingSplitEntry.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'Fundraising',
  components: {
    BudgetSelection,
    FundraisingSplitEntry,
    GenericDeleteButton
  },
  props: ['condoid', 'fundraisingid'],
  data: () => ({
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    locale: {},
    fundraising: {},
    showMenuRequestDate: [],
    showMenuDueDate: [],
    panel: [0],
    benched: 0
  }),
  mounted: function () {
    CondominiumService.getLocale(this.condoid).then((locale) => {
      this.locale = locale
    })

    if (this.fundraisingid) {
      CondominiumService.getFundraising(this.condoid, this.fundraisingid).then(
        (fundraising) => {
          this.fundraising = fundraising
        },
        error => {
          this.showError = true
          this.latestError = error
        }
      )
    }
  },
  computed: {
    checkDisabled () {
      return (this.sending || (this.fundraisingid && this.fundraising.state !== 'draft'))
    }
  },
  methods: {
    budgetSelectionChanged (budget) {
      this.fundraising.budget = budget._id
      if (!this.fundraising.label) {
        this.fundraising.label = this.$t('fundraising.title') + ' ' + budget.label
      }
    },
    addSplit () {
      this.fundraising.splits.push({})
    },
    removeSplit (index) {
      this.fundraising.splits.splice(index, 1)
    },
    changeState (state) {
      CondominiumService.updateFundraisingState(this.condoid, this.fundraising._id, state).then(
        () => {
          this.fundraising.state = state
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    },
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.fundraisingid) {
        CondominiumService.updateFundraising(this.condoid, this.fundraisingid, this.fundraising).then(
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
        CondominiumService.createFundraising(this.condoid, this.fundraising).then(
          (fundraising) => {
            this.$router.push('/condominium/' + this.condoid + '/fundraising/' + fundraising._id)
          },
          error => {
            this.showError = true
            this.latestError = error
            this.sending = false
          }
        )
      }
    },
    onDelete () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteFundraising(this.condoid, this.fundraising._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/fundraisings')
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
