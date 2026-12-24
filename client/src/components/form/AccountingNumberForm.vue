<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('accounting.number') }}</v-card-title>

        <v-card-text>
          <v-text-field v-model="number.label" :disabled="sending" :label="$t('accounting.label')"
          :rules="$rules('required', $t('accounting.label'))" required></v-text-field>
          <v-select v-model="number.nclass" :label="$t('accounting.class')"
            :items="nclasses" item-title="label" item-value="value" :rules="$rules('required', $t('accounting.class'))" readonly></v-select>
          <v-btn v-if="parent._id !== undefined" @click="$router.push('/admin/accountingnumber/' + parent._id)">{{ $t('form.show') }} {{ $t('accounting.parent') }} `{{ parent.label }}`</v-btn>
          <v-text-field v-model="number.code" :disabled="sending" :label="$t('accounting.code')"></v-text-field>
          <RegionSelection :region="number.region" />
        </v-card-text>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="!update" variant="text">{{ $t('form.create') }}</v-btn>
          <v-btn type="submit" :disabled="sending" color="primary" v-if="update" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <GenericDeleteButton @delete="onDelete" v-if="update" />
  </div>
</template>

<script>
import GenericDeleteButton from './GenericDeleteButton.vue'
import RegionSelection from './RegionSelection.vue'
import AccountingService from '@/services/AccountingService'
import UIService from '@/services/UIService'

export default {
  name: 'AccountingNumber',
  props: ['number'],
  components: {
    GenericDeleteButton,
    RegionSelection
  },
  data: () => ({
    parent: {},
    showSuccess: false,
    sending: false,
    update: false,
    nclasses: []
  }),
  mounted: function () {
    this.nclasses = [
      { label: this.$t('accounting.class_advance'), value: 'advance' },
      { label: this.$t('accounting.class_asset'), value: 'asset' },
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
          UIService.showRestError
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
            UIService.showRestError(error, this.$t('error.form.update'))
            this.sending = false
          }
        )
      } else {
        AccountingService.createAccountingNumber(this.number).then(
          (number) => {
            this.$router.push('/admin/accountingnumbers')
          },
          error => {
            UIService.showRestError(error)
            this.sending = false
          }
        )
      }
    },
    onDelete () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      AccountingService.deleteAccountingNumber(this.number._id).then(
        () => {
          this.$router.push('/admin/accountingnumbers')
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
