<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('condo.title') }}</v-card-title>

          <v-card-text>
            <validation-provider :name="$t('condo.name')" rules="required" v-slot="{ errors }">
              <v-text-field v-model="form.name" :disabled="sending" :label="$t('condo.name')"
                :error-messages="errors" required></v-text-field>
            </validation-provider>
            <RegionSelection :region="form.region" :disabled="sending" @change="regionChanged" />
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
import GenericDeleteButton from './GenericDeleteButton.vue'
import RegionSelection from './RegionSelection.vue'
import CondominiumService from '../../services/CondominiumService'

export default {
  name: 'CondoProperties',
  props: ['condoid'],
  components: {
    GenericDeleteButton,
    RegionSelection
  },
  data: () => ({
    form: {
      name: null,
      users: [],
      region: 'en'
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    CondominiumService.getCondo(this.condoid).then(
      (condo) => {
        this.form = condo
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

      CondominiumService.updateCondo(this.condoid, this.form).then(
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

      CondominiumService.deleteCondo(this.condoid).then(
        () => {
          this.$router.push('/user/dashboard')
        },
        error => {
          this.showError = true
          this.latestError = error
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
