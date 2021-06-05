<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('hoa.title') }}</v-card-title>

          <v-card-text>
            <validation-provider :name="$t('hoa.name')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="form.name" :disabled="sending" :label="$t('hoa.name')"
                :error-messages="errors" required></v-text-field>
            </validation-provider>

            <v-subheader>{{ $t("hoa.address") }}</v-subheader>
            <Address :address="form.address" :sending="sending" />
          </v-card-text>

          <v-progress-linear indeterminate color="primary" v-if="sending"></v-progress-linear>

          <v-card-actions>
            <v-btn type="submit" :disabled="sending" color="primary" text>{{ $t('form.update.button') }}</v-btn>
          </v-card-actions>
        </v-card>

        <v-snackbar v-model="showSuccess">{{ $t('form.updated') }}</v-snackbar>
        <v-snackbar v-model="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</v-snackbar>
      </form>
    </validation-observer>
    <GenericDeleteButton @delete="onDelete" />
  </v-flex>
</template>

<script>
import Address from './Address.vue'
import GenericDeleteButton from './GenericDeleteButton.vue'
import HOAService from '../../services/HOAService'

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
        country: process.env.VUE_APP_DEFAULT_COUNTRY
      },
      users: []
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    HOAService.getHOA(this.hoaid).then(
      (hoa) => {
        this.form = hoa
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

      HOAService.updateHOA(this.hoaid, this.form).then(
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
    },
    onDelete () {
      this.showSuccess = false
      this.showError = false
      this.sending = true

      HOAService.deleteHOA(this.hoaid).then(
        () => {
          this.$router.push('/user/dashboard')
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
