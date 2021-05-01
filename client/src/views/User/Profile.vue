<template>
  <v-flex xs12>
    <validation-observer v-slot="{ handleSubmit }">
      <form @submit.prevent="handleSubmit(onSubmit)">
        <v-card>
          <v-card-title>{{ $t('user.profile.title') }}</v-card-title>

          <v-card-text>
              <v-text-field v-model="form.username" :disabled="sending" :label="$t('user.username')" readonly></v-text-field>
              <Contact :contact="form.contact" :sending="sending" />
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
  </v-flex>
</template>

<script>
import Contact from '../../components/form/Contact.vue'
import UserService from '../../services/UserService'

export default {
  name: 'UserProfile',
  components: {
    Contact
  },
  data: () => ({
    form: {
      contact: {
        firstname: null,
        lastname: null,
        email: null,
        address: {
          country: process.env.VUE_APP_DEFAULT_COUNTRY
        }
      }
    },
    showSuccess: false,
    showError: false,
    latestError: null,
    sending: false
  }),
  mounted: function () {
    UserService.getProfile().then(
      (user) => {
        this.form = user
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

      UserService.updateProfile(this.form).then(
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
    }
  }
}
</script>
