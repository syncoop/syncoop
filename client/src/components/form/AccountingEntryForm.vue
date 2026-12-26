<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title class="d-flex align-center">
          {{ $t('accounting.entry.title') }}
          <v-spacer></v-spacer>
          <v-chip class="ma-2" size="small" color="error" v-if="entry.reversedby">{{ $t('books.reversed') }}</v-chip>
          <v-chip class="ma-2" size="small" v-if="entry.reversal">{{ $t('books.reversal') }}</v-chip>
          <v-chip class="ma-2" size="small" v-if="entry.state">{{ $t('accounting.entry.state.' + entry.state) }}</v-chip>
          <v-btn class="ma-2" v-if="update && entry.state === 'draft'" @click="changeState('confirmed')" color="primary" size="small">{{ $t('form.confirm') }}</v-btn>
          <v-btn class="ma-2" v-if="update && entry.state === 'draft'" @click="changeState('canceled')" color="error" size="small">{{ $t('form.cancel') }}</v-btn>
        </v-card-title>
        <v-card-subtitle v-if="update">
          <span class="text-body-small"><template v-if="entry.num">{{ $t('books.num') }} {{ entry.num }}</template><template v-else>{{ $t('accounting.entry.id') }} {{ entry._id }}</template></span>
        </v-card-subtitle>

        <v-card-text>
          <v-text-field v-model="entry.label" :disabled="checkDisabled" :label="$t('accounting.label')"
          :rules="$rules('required', $t('accounting.label'))" required></v-text-field>
          <DateField v-model="entry.date" :disabled="checkDisabled" :label="$t('accounting.date')" :rules="$rules('required', $t('accounting.date'))"></DateField>
          <v-expansion-panels multiple v-model="panel">
            <v-expansion-panel key="0">
              <v-expansion-panel-title>{{ $t('accounting.splits') }}</v-expansion-panel-title>
              <v-expansion-panel-text>
                <v-row v-for="(item, index) in entry.splits" :key="index">
                  <v-col cols="12" sm="5">
                    <v-select v-model="item.accountnumber" :label="$t('accounting.number')" :disabled="checkDisabled"
                      :items="numbers" item-title="label" item-value="_id" :rules="$rules('required', $t('accounting.number'))"></v-select>
                  </v-col>
                  <v-col>
                    <v-text-field type="number" min="0" v-model="item.debit" :disabled="checkDisabled" :label="$t('accounting.debit')"></v-text-field>
                  </v-col>
                  <v-col>
                    <v-text-field type="number" min="0" v-model="item.credit" :disabled="checkDisabled" :label="$t('accounting.credit')"></v-text-field>
                  </v-col>
                  <v-col cols="2" sm="1">
                    <v-btn color="error" :disabled="checkDisabled" icon size="small" @click="removeSplit(index)">
                      <v-icon>mdi-minus</v-icon>
                    </v-btn>
                  </v-col>
                </v-row>
                <v-row>
                  <v-col>
                    <v-btn color="primary" :disabled="checkDisabled" icon size="small" @click="addSplit">
                      <v-icon>mdi-plus</v-icon>
                    </v-btn>
                  </v-col>
                </v-row>
              </v-expansion-panel-text>
            </v-expansion-panel>
            <v-expansion-panel key="1">
              <v-expansion-panel-title>{{ $t('accounting.note') }}</v-expansion-panel-title>
              <v-expansion-panel-text>
                <v-textarea v-model="entry.note" :disabled="checkDisabled" :label="$t('accounting.note')"></v-textarea>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
        </v-card-text>

        <v-card-actions>
          <v-btn type="submit" :disabled="checkDisabled" color="primary" v-if="!update" variant="text">{{ $t('form.create') }}</v-btn>
          <v-btn type="submit" :disabled="checkDisabled" color="primary" v-if="update" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <GenericDeleteButton @delete="onDelete" v-if="update && entry.state !== 'confirmed'" :disabled="sending" />
    <GenericDeleteButton @delete="onDelete" v-if="canReverse" :disabled="sending" :label="$t('books.reverse')" :text="$t('books.reverse_text')" />
  </div>
</template>

<script>
import GenericDeleteButton from './GenericDeleteButton.vue'
import CondominiumService from '@/services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'AccountingEntry',
  props: ['condoid', 'exerciseid', 'entry', 'update'],
  components: {
    GenericDeleteButton
  },
  data: () => ({
    showSuccess: false,
    sending: false,
    numbers: [],
    panel: [0]
  }),
  mounted: function () {
    CondominiumService.getAccountingNumbers(this.condoid).then(
      (numbers) => {
        this.numbers = numbers
      },
      UIService.showRestError
    )
  },
  computed: {
    // The books keep the confirmed entries: they are canceled by another one
    canReverse () {
      const { state, reversal, reversedby, type } = this.entry
      return this.update && state === 'confirmed' && !reversal && !reversedby && !['opening', 'closing'].includes(type)
    },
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
            UIService.showRestError(error, this.$t('error.form.update'))
            this.sending = false
          }
        )
      } else {
        CondominiumService.createAccountingEntry(this.condoid, this.exerciseid, this.entry).then(
          (number) => {
            this.$router.push('/condominium/' + this.condoid + '/accounting')
          },
          error => {
            UIService.showRestError(error, this.$t('error.form.update'))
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
          UIService.showRestError(error, this.$t('error.form.update'))
          this.sending = false
        }
      )
    },
    onDelete () {
      this.sending = true

      CondominiumService.deleteAccountingEntry(this.condoid, this.entry._id).then(
        () => {
          this.$router.push('/condominium/' + this.condoid + '/accounting')
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    }
  }
}
</script>
