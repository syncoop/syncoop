<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>
            {{ $t('accounting.entry.title') }}
            <v-spacer></v-spacer>
            <v-chip class="ma-2" small>{{ $t('accounting.entry.state.' + entry.state) }}</v-chip>
            <v-btn class="ma-2" v-if="update && entry.state === 'draft'" @click="changeState('confirmed')" color="primary" small>{{ $t('form.confirm') }}</v-btn>
            <v-btn class="ma-2" v-if="update && entry.state === 'draft'" @click="changeState('canceled')" color="error" small>{{ $t('form.cancel') }}</v-btn>
          </v-card-title>
          <v-card-subtitle v-if="update">
            <span class="text-sm-caption">{{ $t('accounting.entry.id') }} {{ entry._id }}</span>
          </v-card-subtitle>

          <v-card-text>
            <validation-provider :name="$t('accounting.label')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="entry.label" :disabled="checkDisabled" :label="$t('accounting.label')"
              :error-messages="errors" required></v-text-field>
            </validation-provider>
            <validation-provider :name="$t('accounting.date')" rules="required" v-slot="{ errors }">
              <v-menu v-model="showMenuDate" :close-on-content-click="false" :nudge-right="40"
                transition="scale-transition" offset-y min-width="auto">
                <template v-slot:activator="{ on, attrs }">
                  <v-text-field v-model="entry.date" :disabled="checkDisabled" :label="$t('accounting.date')"
                    :error-messages="errors" required prepend-icon="mdi-calendar"
                    readonly v-bind="attrs" v-on="on"></v-text-field>
                </template>
                <v-date-picker v-model="entry.date" @input="showMenuDate = false"></v-date-picker>
              </v-menu>
            </validation-provider>
            <v-expansion-panels multiple v-model="panel">
              <v-expansion-panel key="0">
                <v-expansion-panel-header>{{ $t('accounting.splits') }}</v-expansion-panel-header>
                <v-expansion-panel-content>
                  <v-row v-for="(item, index) in entry.splits" :key="index">
                    <v-col>
                      <validation-provider :name="$t('accounting.number')" rules="required" v-slot="{ errors }">
                        <v-select v-model="item.accountnumber" :label="$t('accounting.number')" :disabled="checkDisabled"
                          :items="numbers" item-text="label" item-value="_id" :error-messages="errors"></v-select>
                      </validation-provider>
                    </v-col>
                    <v-col>
                      <validation-provider :name="$t('accounting.debit')" rules="" v-slot="{ errors }">
                        <v-text-field type="number" min="0" v-model="item.debit" :disabled="checkDisabled" :label="$t('accounting.debit')"
                        :error-messages="errors"></v-text-field>
                      </validation-provider>
                    </v-col>
                    <v-col>
                      <validation-provider :name="$t('accounting.credit')" rules="" v-slot="{ errors }">
                        <v-text-field type="number" min="0" v-model="item.credit" :disabled="checkDisabled" :label="$t('accounting.credit')"
                        :error-messages="errors"></v-text-field>
                      </validation-provider>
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
              <v-expansion-panel key="1">
                <v-expansion-panel-header>{{ $t('accounting.note') }}</v-expansion-panel-header>
                <v-expansion-panel-content>
                  <validation-provider :name="$t('accounting.note')" rules="" v-slot="{ errors }">
                    <v-textarea v-model="entry.note" :disabled="checkDisabled" :label="$t('accounting.note')"
                    :error-messages="errors"></v-textarea>
                  </validation-provider>
                </v-expansion-panel-content>
              </v-expansion-panel>
            </v-expansion-panels>
          </v-card-text>

          <v-card-actions>
            <v-btn type="submit" :disabled="checkDisabled" color="primary" v-if="!update" text>{{ $t('form.create') }}</v-btn>
            <v-btn type="submit" :disabled="checkDisabled" color="primary" v-if="update" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <GenericDeleteButton @delete="onDelete" v-if="update" :disabled="checkDisabled" />
  </v-flex>
</template>

<script>
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'

export default {
  name: 'AccountingEntry',
  props: ['condoid', 'exerciseid', 'entry', 'update'],
  components: {
    GenericDeleteButton
  },
  data: () => ({
    showMenuDate: false,
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    numbers: [],
    panel: [0]
  }),
  mounted: function () {
    CondominiumService.getAccountingNumbers(this.condoid).then(
      (numbers) => {
        this.numbers = numbers
      }
    )
  },
  computed: {
    checkDisabled () {
      return (this.sending || (this.update && this.entry.state !== 'draft'))
    }
  },
  methods: {
    addSplit () {
      this.entry.splits.push({})
    },
    removeSplit (index) {
      this.entry.splits.splice(index, 1)
    },
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.update) {
        CondominiumService.updateAccountingEntry(this.condoid, this.entry._id, this.entry).then(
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
        CondominiumService.createAccountingEntry(this.condoid, this.exerciseid, this.entry).then(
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
    changeState (state) {
      CondominiumService.updateAccountingEntryState(this.condoid, this.entry._id, state).then(
        () => {
          this.entry.state = state
        },
        error => {
          this.showError = true
          this.latestError = error
          this.sending = false
        }
      )
    },
    onDelete () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteAccountingEntry(this.condoid, this.entry._id).then(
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
