<template>
  <div class="w-100">
    <v-form @submit.prevent="$validated($event, onSubmit)">
      <v-card>
        <v-card-title>{{ $t('hoa.title') }}</v-card-title>

        <v-card-text>
          <v-text-field v-model="form.name" :disabled="sending || !isOwner" :label="$t('hoa.name')"
            :rules="$rules('required', $t('hoa.name'))" required></v-text-field>

          <v-list-subheader>{{ $t("hoa.address") }}</v-list-subheader>
          <Address :address="form.address" :sending="sending || !isOwner" />
        </v-card-text>

        <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

        <v-card-actions v-if="isOwner">
          <v-btn type="submit" :disabled="sending" color="primary" variant="text">{{ $t('form.update.button') }}</v-btn>
        </v-card-actions>
      </v-card>

      <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
    </v-form>
    <GenericDeleteButton v-if="isOwner" @delete="onDelete" />
  </div>
</template>

<script>
import { mapStores } from 'pinia'
import config from '@/config'
import { useAuthStore } from '@/store/auth'
import Address from './Address.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import HOAService from '../../services/HOAService'
import UIService from '@/services/UIService'

export default {
  name: 'HOAProperties',
  components: {
    Address,
    GenericDeleteButton
  },
  props: ['hoaid'],
  data: () => ({
    form: {
      name: null,
      address: {
        country: config.VITE_DEFAULT_COUNTRY
      }
    },
    showSuccess: false,
    sending: false
  }),
  computed: {
    ...mapStores(useAuthStore),
    // The other managers can only read the properties
    isOwner () {
      return !!this.form.owner && this.form.owner === this.authStore.user?._id
    }
  },
  mounted: function () {
    HOAService.getHOA(this.hoaid).then(
      (hoa) => {
        this.form = hoa
      },
      UIService.showRestError
    )
  },
  methods: {
    onSubmit () {
      this.showSuccess = false
      this.sending = true

      HOAService.updateHOA(this.hoaid, this.form).then(
        () => {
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
      this.sending = true

      HOAService.deleteHOA(this.hoaid).then(
        () => {
          this.$router.push('/user/dashboard')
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
