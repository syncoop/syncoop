<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('condo.title') }}</v-card-title>

        <v-card-text>
          <v-text-field v-model="form.name" :disabled="sending" :label="$t('condo.name')"
            :rules="$rules('required', $t('condo.name'))" required></v-text-field>
          <RegionSelection :region="form.region" :disabled="sending" @change="regionChanged" />
          <v-switch v-if="!condoStore.isSCI && condoStore.hasWritePermission" v-model="form.ownerBroadcasts"
            :label="$t('message.allowBroadcasts')" color="primary" :disabled="sending" hide-details />
          <v-switch v-if="!condoStore.isSCI && condoStore.hasWritePermission" v-model="form.invoiceReviews"
            :label="$t('expense.enableReviews')" color="primary" :disabled="sending" hide-details />
          <p v-if="form.invoiceReviews" class="text-body-small">{{ $t('expense.reviewHelp') }}</p>
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions>
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <CondoRegister v-if="!condoStore.isSCI && form.region === 'fr'" :condoid="condoid" />
    <SimplifiedAccounts v-if="!condoStore.isSCI" :condoid="condoid" />
    <PrivateBalances v-if="!condoStore.isSCI" :condoid="condoid" />
    <GenericDeleteButton :text="$t('books.archive_text')" @delete="onDelete" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import { useCondoStore } from '@/store/condo'
import CondoRegister from '../CondoRegister.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import PrivateBalances from './PrivateBalances.vue'
import RegionSelection from './RegionSelection.vue'
import SimplifiedAccounts from './SimplifiedAccounts.vue'
import CondominiumService from '../../services/CondominiumService'
import UIService from '@/services/UIService'

export default {
  name: 'CondoProperties',
  props: ['condoid'],
  components: {
    CondoRegister,
    GenericDeleteButton,
    PrivateBalances,
    RegionSelection,
    SimplifiedAccounts
  },
  data: () => ({
    form: {
      name: null,
      users: [],
      region: 'en'
    },
    showSuccess: false,
    sending: false
  }),
  computed: {
    ...mapStores(useCondoStore)
  },
  mounted: function () {
    this.form = this.condoStore.getCondo
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.updateCondo(this.condoid, this.form).then(
        () => {
          if (this.condoStore.id === this.condoid) Object.assign(this.condoStore.properties, { name: this.form.name, invoiceReviews: this.form.invoiceReviews })
          this.showSuccess = true
          this.sending = false
        },
        error => {
          UIService.showRestError(error, this.$t('error.form.update'))
          this.sending = false
        }
      )
    },
    onDelete () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      CondominiumService.deleteCondo(this.condoid).then(
        () => {
          this.$router.push('/user/dashboard')
        },
        error => {
          UIService.showRestError(error)
          this.sending = false
        }
      )
    },
    regionChanged (region) {
      this.form.region = region
    }
  }
}
</script>
