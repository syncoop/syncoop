<template>
  <div class="Register">
    <ValidationObserver v-slot="{ handleSubmit }">
      <form class="md-layout" @submit.prevent="handleSubmit(onSubmit)">
        <md-card class="md-layout-item md-size-50 md-small-size-100">
          <md-card-header>
            <div class="md-title">{{ $t('user.profile.title') }}</div>
          </md-card-header>

          <md-card-content>
            <md-field>
              <label for="username">{{ $t('user.username') }}</label>
              <md-input name="username" id="username" v-model="form.username" :disabled="sending" readonly />
            </md-field>
            <Contact :contact="form.contact" />
          </md-card-content>

          <md-progress-bar class="md-progress-bar md-progress-bar-form" md-mode="indeterminate" v-if="sending" />

          <md-card-actions>
            <md-button type="submit" class="md-primary" :disabled="sending">{{ $t('form.update.button') }}</md-button>
          </md-card-actions>
        </md-card>

        <md-snackbar :md-active.sync="showSuccess">{{ $t('form.updated') }}</md-snackbar>
        <md-snackbar :md-active.sync="showError">{{ $t('error.form.update') }}<br />{{ latestError }}</md-snackbar>
      </form>
    </ValidationObserver>
  </div>
</template>

<script>
import Contact from '../../components/form/Contact.vue'
import UserService from '../../services/UserService'
import config from '@/config'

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
          country: config.DEFAULT_COUNTRY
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
