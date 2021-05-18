<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <md-card-header>
            <div class="md-title">{{ $t('accounting.number') }}</div>
          </md-card-header>

          <v-card-text>
            <validation-provider :name="$t('accounting.label')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="number.label" :disabled="sending" :label="$t('accounting.label')"
              :error-messages="errors" required></v-text-field>
            </validation-provider>
            <validation-provider :name="$t('accounting.class')" rules="required" v-slot="{ errors }">
              <v-select v-model="number.nclass" :label="$t('accounting.class')"
                :items="nclasses" item-text="label" item-value="value" :error-messages="errors" readonly></v-select>
            </validation-provider>
            <v-btn v-if="parent._id !== undefined" @click="$router.push('/admin/accountingnumber/' + parent._id)">{{ $t('form.show') }} {{ $t('accounting.parent') }} `{{ parent.label }}`</v-btn>
            <validation-provider :name="$t('accounting.code')" v-slot="{ errors }">
              <v-text-field v-model="number.code" :disabled="sending" :label="$t('accounting.code')"
              :error-messages="errors"></v-text-field>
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
import AccountingService from '@/services/AccountingService'

export default {
  name: 'AccountingNumber',
  props: ['number'],
  data: () => ({
    parent: {},
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false,
    update: false,
    deldiag: false,
    nclasses: []
  }),
  mounted: function () {
    this.nclasses = [
      { label: this.$t('accounting.class_advance'), value: 'advance' },
      { label: this.$t('accounting.class_thirdparty'), value: 'thirdparty' },
      { label: this.$t('accounting.class_financial'), value: 'financial' },
      { label: this.$t('accounting.class_expense'), value: 'expense' },
      { label: this.$t('accounting.class_income'), value: 'income' }
    ]
    this.loadParent()
  },
  watch: {
    'number._id': function () {
      this.update = (this.number._id !== undefined)
    },
    'number.parent': function (s) {
      this.loadParent()
    }
  },
  methods: {
    loadParent () {
      if (this.number.parent !== undefined) {
        AccountingService.getAccountingNumber(this.number.parent).then(
          (number) => {
            this.parent = number
          },
          error => {
            this.showError = true
            this.latestError = error
          }
        )
      }
    },
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      if (this.update) {
        AccountingService.updateAccountingNumber(this.number._id, this.number).then(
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
        AccountingService.createAccountingNumber(this.number).then(
          (number) => {
            this.$router.push('/admin/accountingnumbers')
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
      this.deldiag = false
      this.showSuccess = false
      this.showError = false
      this.sending = true

      AccountingService.deleteAccountingNumber(this.number._id).then(
        () => {
          this.$router.push('/admin/accountingnumbers')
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
